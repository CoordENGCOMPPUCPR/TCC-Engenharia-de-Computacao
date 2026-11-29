#include "config.h"
#include "../../common/behavior.h"
#include "../../common/hal.h"

// A Arduino IDE compila o sketch; a logica comum e incluida aqui.
#include "../../common/gateway_sm.cpp"
#include "../../common/behavior.cpp"

void setup() {
  behavior_init();
}

void loop() {
  behavior();
  service_gateway_serial();
  // Cede tempo para Wi-Fi, ESP-NOW e demais tarefas do ESP32.
  delay(1);
}
