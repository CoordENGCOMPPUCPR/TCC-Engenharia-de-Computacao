#include "config.h"
#include "../../common/behavior.h"

// A Arduino IDE compila o sketch; a logica comum e incluida aqui.
#include "../../common/wearable_sm.cpp"
#include "../../common/behavior.cpp"

void setup() {
  behavior_init();
}

void loop() {
  behavior();
  // Permite que as tarefas internas do ESP32 processem a comunicacao por radio.
  delay(1);
}
