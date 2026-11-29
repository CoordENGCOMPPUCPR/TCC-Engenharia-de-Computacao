#include <Arduino.h>
#include <Adafruit_BME280.h>
#include <MAX30105.h>
#include <Wire.h>
#include <heartRate.h>
#include <math.h>

static const uint8_t SDA_PIN = 8;
static const uint8_t SCL_PIN = 9;
static const uint8_t BME280_I2C_ADDRESS = 0x76;
static const uint8_t MAX30102_ADDRESS = 0x57;
static const uint8_t MAX30205_ADDRESS = 0x48;
static const long FINGER_THRESHOLD = 50000;
static const uint8_t RATE_SIZE = 4;

static Adafruit_BME280 bme280;
static MAX30105 max30102;

static bool bme280_ready = false;
static bool max30102_ready = false;
static bool max30205_ready = false;

static uint8_t rates[RATE_SIZE] = {0};
static uint8_t rate_index = 0;
static uint8_t rate_count = 0;
static uint32_t last_beat_ms = 0;
static uint32_t last_print_ms = 0;
static int average_bpm = 0;
static long infrared = 0;

static bool device_present(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

static float read_body_temperature() {
  if (!max30205_ready) return NAN;

  Wire.beginTransmission(MAX30205_ADDRESS);
  Wire.write(0x00);
  if (Wire.endTransmission(false) != 0) return NAN;

  if (Wire.requestFrom(MAX30205_ADDRESS, (uint8_t)2) != 2) return NAN;

  const int16_t raw = (int16_t)((Wire.read() << 8) | Wire.read());
  return raw * 0.00390625f;
}

static void update_heart_rate() {
  if (!max30102_ready) return;

  const uint32_t current_ms = millis();
  infrared = max30102.getIR();

  if (infrared < FINGER_THRESHOLD) {
    average_bpm = 0;
    rate_count = 0;
    rate_index = 0;
    last_beat_ms = 0;
    return;
  }

  if (!checkForBeat(infrared)) return;

  if (last_beat_ms != 0) {
    const float bpm = 60000.0f / (current_ms - last_beat_ms);

    if (bpm > 20.0f && bpm < 255.0f) {
      rates[rate_index] = (uint8_t)bpm;
      rate_index = (rate_index + 1) % RATE_SIZE;
      if (rate_count < RATE_SIZE) rate_count++;

      int total = 0;
      for (uint8_t i = 0; i < rate_count; i++) total += rates[i];
      average_bpm = total / rate_count;
    }
  }

  last_beat_ms = current_ms;
}

void setup() {
  Serial.begin(115200);
  delay(2000);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);

  bme280_ready = bme280.begin(BME280_I2C_ADDRESS, &Wire);
  max30205_ready = device_present(MAX30205_ADDRESS);
  max30102_ready = max30102.begin(Wire, I2C_SPEED_FAST);

  if (max30102_ready) {
    max30102.setup();
    max30102.setPulseAmplitudeRed(0x0A);
    max30102.setPulseAmplitudeGreen(0);
  }

  Serial.println("+==============================================+");
  Serial.println("| HeWa - Teste integrado dos sensores          |");
  Serial.println("+==============================================+");
  Serial.printf(
    "[BME280 0x%02X] %s\n",
    BME280_I2C_ADDRESS,
    bme280_ready ? "OK" : "FALHA"
  );
  Serial.printf("[MAX30102 0x%02X] %s\n", MAX30102_ADDRESS, max30102_ready ? "OK" : "FALHA");
  Serial.printf("[MAX30205 0x%02X] %s\n", MAX30205_ADDRESS, max30205_ready ? "OK" : "FALHA");
  Serial.println("[TESTE] As leituras serao exibidas a cada 2 segundos.");
}

void loop() {
  update_heart_rate();

  const uint32_t current_ms = millis();
  if (current_ms - last_print_ms < 2000) return;
  last_print_ms = current_ms;

  const float ambient_temperature = bme280_ready ? bme280.readTemperature() : NAN;
  const float humidity = bme280_ready ? bme280.readHumidity() : NAN;
  const float body_temperature = read_body_temperature();

  Serial.println("---------------------------------------------");
  Serial.printf(
    "FC: %d bpm | IR: %ld | Dedo: %s\n",
    average_bpm,
    infrared,
    infrared >= FINGER_THRESHOLD ? "sim" : "nao"
  );

  if (isnan(body_temperature)) {
    Serial.println("Temperatura corporal: indisponivel");
  } else {
    Serial.printf("Temperatura corporal: %.3f C\n", body_temperature);
  }

  if (isnan(ambient_temperature) || isnan(humidity)) {
    Serial.println("Dados ambientais: indisponiveis");
  } else {
    Serial.printf(
      "Temperatura ambiente: %.2f C | Umidade: %.2f %%\n",
      ambient_temperature,
      humidity
    );
  }
}
