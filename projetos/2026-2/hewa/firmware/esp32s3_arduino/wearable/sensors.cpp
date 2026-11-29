#include <Arduino.h>
#include <Adafruit_BME280.h>
#include <MAX30105.h>
#include <Wire.h>
#include <heartRate.h>
#include <math.h>

#include "config.h"
#include "../../common/hal.h"
#include "../../common/hewa_log.h"
#include "../../common/hewa_heart_rate.h"

static Adafruit_BME280 bme280;
// A biblioteca usa o nome MAX30105, mas tambem oferece suporte ao MAX30102.
static MAX30105 max30102;

static bool bme280_ready = false;
static bool max30102_ready = false;
static bool max30205_ready = false;
static bool last_body_temperature_valid = false;

static float last_valid_ambient_temperature = 0.0f;
static float last_valid_humidity = 0.0f;
static uint32_t last_bme280_read_ms = 0;
static uint32_t last_valid_bme280_read_ms = 0;
static uint32_t last_bme280_recovery_ms = 0;
static uint8_t consecutive_bme280_errors = 0;
static bool has_valid_bme280_sample = false;

static HewaHeartRateEstimator heart_rate_estimator({
  (uint32_t)ceilf(60000.0f / HEWA_MAX30102_MAX_VALID_BPM),
  (uint32_t)(60000.0f / HEWA_MAX30102_MIN_VALID_BPM),
  HEWA_HEART_RATE_STALE_MS
});
static uint32_t finger_detected_ms = 0;
static uint32_t finger_below_threshold_ms = 0;
static bool finger_present = false;
static long latest_infrared = 0;

static void reset_heart_rate_contact() {
  heart_rate_estimator.reset();
  finger_present = false;
  finger_detected_ms = 0;
  finger_below_threshold_ms = 0;
}

static void process_infrared_sample(long infrared, uint32_t sample_ms) {
  const bool beat_detected = checkForBeat(infrared);
  latest_infrared = infrared;
  if (!finger_present) {
    if (infrared < HEWA_MAX30102_FINGER_ENTER_THRESHOLD) return;
    finger_present = true;
    finger_detected_ms = sample_ms;
    heart_rate_estimator.reset();
  }
  // Mesma histerese de contato da versao anterior. Quedas breves nao zeram BPM.
  if (infrared >= HEWA_MAX30102_FINGER_EXIT_THRESHOLD) {
    finger_below_threshold_ms = 0;
  } else {
    if (finger_below_threshold_ms == 0) finger_below_threshold_ms = sample_ms;
    if (sample_ms - finger_below_threshold_ms >= HEWA_MAX30102_FINGER_LOST_DELAY_MS) {
      reset_heart_rate_contact();
    }
  }
  if (finger_present &&
      sample_ms - finger_detected_ms >= HEWA_MAX30102_SIGNAL_WARMUP_MS && beat_detected) {
    heart_rate_estimator.add_peak(sample_ms);
  }
}

static void acquire_heart_rate() {
  // Retoma a aquisicao da biblioteca usada na versao que ja fornecia leituras.
  max30102.check();
  const uint8_t available_samples = max30102.available();
  if (available_samples == 0) return;
  uint32_t sample_ms = millis() -
    (uint32_t)(available_samples - 1) * HEWA_MAX30102_FIFO_SAMPLE_PERIOD_MS;
  while (max30102.available()) {
    process_infrared_sample((long)max30102.getFIFOIR(), sample_ms);
    max30102.nextSample();
    sample_ms += HEWA_MAX30102_FIFO_SAMPLE_PERIOD_MS;
  }
}

static bool i2c_device_present(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
static void scan_i2c_bus() {
  int found = 0;
  Serial.println("[I2C] Dispositivos encontrados:");

  for (uint8_t address = 1; address < 127; address++) {
    if (!i2c_device_present(address)) continue;

    Serial.printf("  - 0x%02X\n", address);
    found++;
  }

  if (found == 0) {
    Serial.println("  Nenhum dispositivo respondeu. Verifique alimentacao, SDA e SCL.");
  }
}
#endif

static float read_max30205_temperature() {
  if (!max30205_ready) return 0.0f;

  Wire.beginTransmission(HEWA_MAX30205_ADDRESS);
  Wire.write(0x00);
  if (Wire.endTransmission(false) != 0) return 0.0f;

  if (Wire.requestFrom(HEWA_MAX30205_ADDRESS, (uint8_t)2) != 2) return 0.0f;

  const int16_t raw = (int16_t)((Wire.read() << 8) | Wire.read());
  return raw * 0.00390625f;
}

static bool bme280_value_in_range(float value, float minimum, float maximum) {
  return isfinite(value) && value >= minimum && value <= maximum;
}

static void configure_bme280() {
  bme280.setSampling(
    Adafruit_BME280::MODE_NORMAL,
    Adafruit_BME280::SAMPLING_X2,
    Adafruit_BME280::SAMPLING_X16,
    Adafruit_BME280::SAMPLING_X1,
    Adafruit_BME280::FILTER_X16,
    Adafruit_BME280::STANDBY_MS_500
  );
}

static void try_recover_bme280(uint32_t current_ms) {
  if (last_bme280_recovery_ms != 0 &&
      current_ms - last_bme280_recovery_ms < HEWA_BME280_RECOVERY_INTERVAL_MS) {
    return;
  }

  last_bme280_recovery_ms = current_ms;
  bme280_ready = bme280.begin(HEWA_BME280_ADDRESS, &Wire);
  if (bme280_ready) {
    configure_bme280();
    consecutive_bme280_errors = 0;
    HEWA_LOG_FULL("[BME280] Sensor reinicializado apos leituras invalidas.");
  } else {
    HEWA_LOG_PRODUCTION("[BME280] Falha ao reinicializar o sensor.");
  }

  // Algumas bibliotecas alteram a velocidade durante begin().
  Wire.setClock(HEWA_I2C_CLOCK_HZ);
}

static void refresh_bme280_measurement() {
  const uint32_t current_ms = millis();
  if (last_bme280_read_ms != 0 &&
      current_ms - last_bme280_read_ms < HEWA_BME280_SAMPLE_CACHE_MS) {
    return;
  }
  last_bme280_read_ms = current_ms;

  if (!bme280_ready) {
    try_recover_bme280(current_ms);
    if (!bme280_ready) return;
  }

  const float temperature = bme280.readTemperature();
  const float humidity = bme280.readHumidity();
  const bool temperature_valid = bme280_value_in_range(
    temperature,
    HEWA_BME280_MIN_TEMPERATURE_C,
    HEWA_BME280_MAX_TEMPERATURE_C
  );
  const bool humidity_valid = bme280_value_in_range(
    humidity,
    HEWA_BME280_MIN_HUMIDITY_PERCENT,
    HEWA_BME280_MAX_HUMIDITY_PERCENT
  );

  if (temperature_valid && humidity_valid) {
    last_valid_ambient_temperature = temperature;
    last_valid_humidity = humidity > HEWA_BME280_MAX_PAYLOAD_HUMIDITY_PERCENT
      ? HEWA_BME280_MAX_PAYLOAD_HUMIDITY_PERCENT
      : humidity;
    last_valid_bme280_read_ms = current_ms;
    has_valid_bme280_sample = true;
    consecutive_bme280_errors = 0;
    return;
  }

  if (consecutive_bme280_errors < UINT8_MAX) consecutive_bme280_errors++;
  HEWA_LOG_FULLF(
    "[BME280] Leitura invalida: temperatura=%.1f C, umidade=%.1f%% (%u/%u).\n",
    temperature,
    humidity,
    consecutive_bme280_errors,
    HEWA_BME280_MAX_CONSECUTIVE_ERRORS
  );

  if (consecutive_bme280_errors >= HEWA_BME280_MAX_CONSECUTIVE_ERRORS) {
    bme280_ready = false;
    try_recover_bme280(current_ms);
  }
}

static bool has_fresh_bme280_sample() {
  return has_valid_bme280_sample &&
         millis() - last_valid_bme280_read_ms <= HEWA_BME280_VALID_SAMPLE_STALE_MS;
}

bool init_sensors() {
  Wire.begin(HEWA_I2C_SDA_PIN, HEWA_I2C_SCL_PIN);
  Wire.setClock(HEWA_I2C_CLOCK_HZ);

  HEWA_LOG_FULLF(
    "[I2C] Barramento iniciado. SDA=%u, SCL=%u.\n",
    HEWA_I2C_SDA_PIN,
    HEWA_I2C_SCL_PIN
  );
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  scan_i2c_bus();
#endif

  bme280_ready = bme280.begin(HEWA_BME280_ADDRESS, &Wire);
  if (bme280_ready) configure_bme280();
  HEWA_LOG_FULLF(
    "[BME280] %s no endereco 0x%02X.\n",
    bme280_ready ? "Pronto" : "Nao encontrado",
    HEWA_BME280_ADDRESS
  );

  max30205_ready = i2c_device_present(HEWA_MAX30205_ADDRESS);
  HEWA_LOG_FULLF(
    "[MAX30205] %s no endereco 0x%02X.\n",
    max30205_ready ? "Pronto" : "Nao encontrado",
    HEWA_MAX30205_ADDRESS
  );

  max30102_ready = max30102.begin(Wire, I2C_SPEED_STANDARD);
  if (max30102_ready) {
    // powerLevel=0x1F, sampleAverage=4, ledMode=2 (vermelho + IR),
    // sampleRate=400, pulseWidth=411 us (18 bits), adcRange=4096.
    max30102.setup(0x1F, 4, 2, 400, 411, 4096);
    max30102.setPulseAmplitudeRed(0x0A);
    max30102.setPulseAmplitudeIR(0x1F);
    max30102.clearFIFO();
  }
  HEWA_LOG_FULLF(
    "[MAX30102] %s no endereco 0x%02X.\n",
    max30102_ready ? "Pronto" : "Nao encontrado",
    HEWA_MAX30102_ADDRESS
  );

  // Garante 100 kHz mesmo que alguma biblioteca tenha reconfigurado o Wire.
  Wire.setClock(HEWA_I2C_CLOCK_HZ);

  return bme280_ready && max30102_ready && max30205_ready;
}

void update_sensors() {
  if (!max30102_ready) return;
  acquire_heart_rate();
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  static uint32_t last_log_ms = 0;
  const uint32_t current_ms = millis();
  if (current_ms - last_log_ms < HEWA_TELEMETRY_INTERVAL_MS) return;
  last_log_ms = current_ms;
  const HewaHeartRateResult result = heart_rate_estimator.estimate(current_ms);
  const char *status = !finger_present ? "sem contato" :
    current_ms - finger_detected_ms < HEWA_MAX30102_SIGNAL_WARMUP_MS ? "estabilizando" :
    result.bpm > 0 ? "valido" : "aguardando batimentos";
  HEWA_LOG_FULLF(
    "[MAX30102] IR=%ld | BPM instantaneo=%d | BPM enviado=%d | intervalos=%u | %s.\n",
    latest_infrared, result.instantaneous_bpm, result.bpm, result.intervals, status
  );
#endif
}

int get_heart_rate() {
  if (!finger_present) return 0;
  return heart_rate_estimator.estimate(millis()).bpm;
}

bool has_valid_heart_rate_measurement() {
  return get_heart_rate() > 0;
}

float get_body_temperature() {
  const float value = read_max30205_temperature();
  if (!isfinite(value) ||
      value < HEWA_MAX30205_MIN_VALID_TEMPERATURE_C ||
      value > HEWA_MAX30205_MAX_VALID_TEMPERATURE_C) {
    last_body_temperature_valid = false;
    HEWA_LOG_FULLF("[MAX30205] Leitura invalida descartada: %.1f C.\n", value);
    return 0.0f;
  }

  last_body_temperature_valid = true;
  return value;
}

bool has_valid_body_temperature_measurement() {
  return last_body_temperature_valid;
}

float get_ambient_temperature() {
  refresh_bme280_measurement();
  return has_fresh_bme280_sample() ? last_valid_ambient_temperature : 0.0f;
}

float get_humidity() {
  refresh_bme280_measurement();
  return has_fresh_bme280_sample() ? last_valid_humidity : 0.0f;
}

bool has_valid_environment_measurement() {
  return has_fresh_bme280_sample();
}
