#include <Arduino.h>

// Reutiliza somente os sensores do wearable, sem radio, fila ou gateway.
#define HEWA_LOG_PROFILE 0
#include "../../wearable/sensors.cpp"
#include "../../../common/hewa_risk.h"

static const uint8_t BUZZER_PIN = 12;
static const uint8_t LED_PIN = 13;
// Ajuste para a idade da pessoa antes de gravar este teste independente.
static const uint8_t TEST_WORKER_AGE_YEARS = 21;
static const uint32_t LED_BLINK_INTERVAL_MS = 500;
static const uint32_t REAL_RISK_DURATION_MS = 10000;
static const uint32_t FORCED_ALERT_DURATION_MS = 3000;

static const HewaRiskConfig risk_config = {
  TEST_WORKER_AGE_YEARS,
  HEWA_RISK_WINDOW_SAMPLE_COUNT,
  HEWA_RISK_HEART_RATE_CRITICAL_WINDOWS,
  HEWA_RISK_ADAPTATION_MS,
  HEWA_RISK_CONTACT_LOST_MS,
  HEWA_RISK_HEART_RATE_WINDOW_MS,
  HEWA_RISK_MAX_SKIN_RANGE_C,
};

static HewaRiskState risk_state = {};
static HewaRiskResult risk_result = {};
static uint32_t last_measurement_ms = 0;
static uint32_t last_blink_ms = 0;
static uint32_t attention_beep_started_ms = 0;
static bool attention_beep_active = false;
static int previous_level = -1;
static bool led_on = false;
static bool all_sensors_present = false;
static bool alert_cycle_active = false;
static uint32_t alert_cycle_started_ms = 0;
static int previous_phase = -1;

static void update_alerts(uint32_t current_ms) {
  int level = -1;
  int phase = -1;
  if (all_sensors_present) {
    if (!alert_cycle_active) {
      alert_cycle_active = true;
      alert_cycle_started_ms = current_ms;
    }
    const uint32_t cycle_duration_ms =
      2 * (REAL_RISK_DURATION_MS + FORCED_ALERT_DURATION_MS);
    const uint32_t elapsed_ms = current_ms - alert_cycle_started_ms;
    // Reinicia o relogio a cada ciclo, inclusive apos o rollover de millis().
    alert_cycle_started_ms += (elapsed_ms / cycle_duration_ms) * cycle_duration_ms;
    const uint32_t cycle_ms = elapsed_ms % cycle_duration_ms;
    if (cycle_ms < REAL_RISK_DURATION_MS) {
      phase = 0;
    } else if (cycle_ms < REAL_RISK_DURATION_MS + FORCED_ALERT_DURATION_MS) {
      phase = 1;
    } else if (cycle_ms < 2 * REAL_RISK_DURATION_MS + FORCED_ALERT_DURATION_MS) {
      phase = 2;
    } else {
      phase = 3;
    }
    level = phase == 1 ? HEWA_ALERT_ATTENTION :
      phase == 3 ? HEWA_ALERT_CRITICAL :
      risk_result.data_sufficient ? risk_result.level : -1;
  } else {
    alert_cycle_active = false;
  }
  if (phase != previous_phase) {
    previous_phase = phase;
    if (phase == 1 || phase == 3) {
      Serial.printf("[SIMULACAO] Nivel %d forcado por 3 segundos.\n", level);
    } else if (phase >= 0) {
      Serial.println("[SENSORES] Alertas seguem o risco real por 10 segundos.");
    }
  }
  if (level != previous_level) {
    previous_level = level;
    last_blink_ms = current_ms;
    led_on = level == HEWA_ALERT_NORMAL || level == HEWA_ALERT_ATTENTION;
    attention_beep_started_ms = current_ms;
    attention_beep_active = level == HEWA_ALERT_ATTENTION;
  }

  if (level == HEWA_ALERT_ATTENTION &&
      current_ms - last_blink_ms >= LED_BLINK_INTERVAL_MS) {
    last_blink_ms = current_ms;
    led_on = !led_on;
  }

  if (attention_beep_active &&
      current_ms - attention_beep_started_ms >= HEWA_ATTENTION_BEEP_DURATION_MS) {
    attention_beep_active = false;
  }
  digitalWrite(LED_PIN, led_on ? HIGH : LOW);
  // Buzzer ativo: um apito ao entrar no nivel 1; continuo no nivel 2.
  digitalWrite(BUZZER_PIN,
    level == HEWA_ALERT_CRITICAL || attention_beep_active ? HIGH : LOW);
}

static void measure_risk(uint32_t current_ms) {
  // Mesma verificacao do scanner: basta o endereco responder no I2C.
  const bool heart_rate_present = i2c_device_present(HEWA_MAX30102_ADDRESS);
  const bool skin_temperature_present = i2c_device_present(HEWA_MAX30205_ADDRESS);
  const bool environment_present = i2c_device_present(HEWA_BME280_ADDRESS);
  all_sensors_present = heart_rate_present && skin_temperature_present && environment_present;
  if (!all_sensors_present) {
    risk_result = {};
    hewa_risk_init(&risk_state);
    Serial.printf(
      "[AGUARDANDO I2C] MAX30102: %s | MAX30205: %s | BME280: %s\n",
      heart_rate_present ? "OK" : "nao encontrado",
      skin_temperature_present ? "OK" : "nao encontrado",
      environment_present ? "OK" : "nao encontrado"
    );
    return;
  }

  HewaRiskInput input = {};
  input.now_ms = current_ms;
  input.heart_rate_bpm = get_heart_rate();
  input.skin_temperature_c = get_body_temperature();
  input.ambient_temperature_c = get_ambient_temperature();
  input.relative_humidity_percent = get_humidity();
  input.heart_rate_valid = has_valid_heart_rate_measurement();
  input.skin_temperature_valid = has_valid_body_temperature_measurement();
  input.environment_valid = has_valid_environment_measurement();

  risk_result = hewa_risk_update(&risk_state, &risk_config, &input);

  Serial.printf(
    "FC: %d bpm (%s) | Pele: %.2f C (%s) | Ambiente: %.2f C | UR: %.1f %% (%s)\n",
    input.heart_rate_bpm, input.heart_rate_valid ? "OK" : "indisponivel",
    input.skin_temperature_c, input.skin_temperature_valid ? "OK" : "indisponivel",
    input.ambient_temperature_c, input.relative_humidity_percent,
    input.environment_valid ? "OK" : "indisponivel"
  );
  Serial.printf(
    "Risco real dos sensores: %d | Dados suficientes: %s | Heat Index: %.2f C | pseudo-PSI: %.2f | Adaptando: %s\n",
    risk_result.level, risk_result.data_sufficient ? "sim" : "nao",
    risk_result.heat_index_c, risk_result.pseudo_psi,
    risk_result.physiological_stabilizing ? "sim" : "nao"
  );
}

void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);
  Serial.begin(115200);
  delay(2000);

  hewa_risk_init(&risk_state);
  const bool sensors_ready = init_sensors();
  Serial.println("HeWa - Teste dos tres sensores, risco e alertas locais");
  Serial.printf("Sensores: %s | Idade do teste: %u anos\n",
    sensors_ready ? "todos prontos" : "verifique as conexoes", TEST_WORKER_AGE_YEARS);
  if (bme280_ready) {
    Serial.printf("BME280 reconhecido em 0x%02X.\n", HEWA_BME280_ADDRESS);
  }
  Serial.println("0: somente LED aceso | 1: LED piscando e um apito ao entrar | 2: somente buzzer");
  Serial.println("Ciclo: sensores 10 s -> nivel 1 por 3 s -> sensores 10 s -> nivel 2 por 3 s.");
}

void loop() {
  update_sensors();
  const uint32_t current_ms = millis();
  if (current_ms - last_measurement_ms >= HEWA_TELEMETRY_INTERVAL_MS) {
    last_measurement_ms = current_ms;
    measure_risk(current_ms);
  }
  // Sem delay: preserva a leitura dos batimentos enquanto o LED pisca.
  update_alerts(current_ms);
}
