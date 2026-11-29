#include "behavior.h"

#include "hal.h"
#include "hewa_types.h"
#include "sm.h"

#ifndef HEWA_FIRMWARE_ROLE
#error "Defina HEWA_FIRMWARE_ROLE no config.h do alvo antes de compilar behavior.cpp."
#endif

#if HEWA_FIRMWARE_ROLE == HEWA_ROLE_WEARABLE

#include "wearable_sm.h"

static StateMachine wearable_machine;

void behavior_init() {
  INIT(wearable_machine, wearable_init);
}

#elif HEWA_FIRMWARE_ROLE == HEWA_ROLE_GATEWAY

#include "gateway_sm.h"

static StateMachine gateway_machine;

void behavior_init() {
  INIT(gateway_machine, gateway_init);
}

#else
#error "HEWA_FIRMWARE_ROLE invalido."
#endif

void behavior() {
  // Cada placa executa somente a sua propria maquina.
#if HEWA_FIRMWARE_ROLE == HEWA_ROLE_WEARABLE
  EXEC(wearable_machine);
  update_risk_alerts();
#elif HEWA_FIRMWARE_ROLE == HEWA_ROLE_GATEWAY
  EXEC(gateway_machine);
#endif
}
