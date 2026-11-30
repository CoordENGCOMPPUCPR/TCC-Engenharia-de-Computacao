#include <Arduino.h>

#include "config.h"
#include "../../common/hal.h"

static int alert_level = -1;
static bool alert_led_on = false;
static uint32_t last_alert_blink_ms = 0;
static uint32_t attention_beep_started_ms = 0;
static bool attention_beep_active = false;

void init_risk_alerts() {
  pinMode(HEWA_LED_PIN, OUTPUT);
  pinMode(HEWA_BUZZER_PIN, OUTPUT);
  alert_level = -1;
  alert_led_on = false;
  attention_beep_active = false;
  last_alert_blink_ms = millis();
  digitalWrite(HEWA_LED_PIN, LOW);
  digitalWrite(HEWA_BUZZER_PIN, LOW);
}

void set_risk_alert_level(int level, bool data_sufficient) {
  const int next_level = data_sufficient ? level : -1;
  if (next_level != alert_level) {
    alert_level = next_level;
    last_alert_blink_ms = millis();
    attention_beep_started_ms = last_alert_blink_ms;
    attention_beep_active = next_level == HEWA_ALERT_ATTENTION;
    alert_led_on = next_level == HEWA_ALERT_NORMAL || next_level == HEWA_ALERT_ATTENTION;
  }
  update_risk_alerts();
}

void update_risk_alerts() {
  const uint32_t current_ms = millis();
  if (attention_beep_active &&
      current_ms - attention_beep_started_ms >= HEWA_ATTENTION_BEEP_DURATION_MS) {
    attention_beep_active = false;
  }
  if (alert_level == HEWA_ALERT_ATTENTION &&
      current_ms - last_alert_blink_ms >= HEWA_LED_BLINK_INTERVAL_MS) {
    last_alert_blink_ms = current_ms;
    alert_led_on = !alert_led_on;
  }
  digitalWrite(HEWA_LED_PIN, alert_led_on ? HIGH : LOW);
  digitalWrite(HEWA_BUZZER_PIN,
    alert_level == HEWA_ALERT_CRITICAL || attention_beep_active ? HIGH : LOW);
}
