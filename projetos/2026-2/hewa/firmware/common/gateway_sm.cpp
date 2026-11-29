#include "gateway_sm.h"

#include <stdio.h>

#include "hal.h"
#include "hewa_log.h"
#include "hewa_types.h"

typedef enum {
  GATEWAY_ERROR_NONE = 0,
  GATEWAY_ERROR_WIFI,
  GATEWAY_ERROR_ACTIVATION,
  GATEWAY_ERROR_NTP,
  GATEWAY_ERROR_ESPNOW,
  GATEWAY_ERROR_HTTP_RETRYABLE,
  GATEWAY_ERROR_HTTP_AUTH,
  GATEWAY_ERROR_HTTP_PERMANENT,
} GatewayErrorCode;

static uint32_t last_attempt_ms = 0;
static uint32_t state_started_ms = 0;
static uint32_t last_activation_attempt_ms = 0;
static uint32_t last_presence_attempt_ms = 0;
static bool presence_attempted = false;
static GatewayErrorCode gateway_error_code = GATEWAY_ERROR_NONE;

static void set_gateway_error(GatewayErrorCode code) {
  gateway_error_code = code;
}

static const char *gateway_error_message(GatewayErrorCode code) {
  switch (code) {
    case GATEWAY_ERROR_WIFI: return "Wi-Fi desconectado";
    case GATEWAY_ERROR_ACTIVATION: return "falha na ativacao do gateway";
    case GATEWAY_ERROR_NTP: return "falha ao sincronizar horario por NTP";
    case GATEWAY_ERROR_ESPNOW: return "falha ao inicializar ESP-NOW";
    case GATEWAY_ERROR_HTTP_RETRYABLE: return "falha temporaria no POST de telemetria";
    case GATEWAY_ERROR_HTTP_AUTH: return "credencial do gateway recusada";
    case GATEWAY_ERROR_HTTP_PERMANENT: return "pacote rejeitado permanentemente pela API";
    default: return "erro desconhecido";
  }
}

STATE(gateway_init) {
  if (ENTRY) {
    init_hal();
    last_attempt_ms = 0;
    state_started_ms = now();
    last_activation_attempt_ms = 0;
    presence_attempted = false;
    gateway_error_code = GATEWAY_ERROR_NONE;
    HEWA_LOG_FULL("[ESTADO] gateway_init -> gateway_wifi_setup");
  }

  NEXT_STATE(gateway_wifi_setup);
}

STATE(gateway_wifi_setup) {
  if (ENTRY) {
    HEWA_LOG_FULL("[ESTADO] gateway_wifi_setup: nenhuma etapa operacional sera iniciada sem Wi-Fi.");
    if (!gateway_wifi_connected() && !gateway_connect_saved_wifi()) {
      HEWA_LOG_FULL("[WiFi] Configure a rede pelo Monitor Serial.");
      gateway_print_wifi_help();
    }
  }

  service_gateway_serial();
  gateway_service_wifi_connection();
  if (gateway_wifi_connection_failed()) {
    set_gateway_error(GATEWAY_ERROR_WIFI);
    NEXT_STATE(gateway_error);
    return;
  }
  if (!gateway_wifi_connected()) return;

  HEWA_LOG_FULL("[ESTADO] Wi-Fi conectado -> gateway_activation");
  NEXT_STATE(gateway_activation);
}

STATE(gateway_activation) {
  const uint32_t current_ms = now();

  if (ENTRY) {
    last_activation_attempt_ms = 0;
    HEWA_LOG_FULL("[ESTADO] gateway_activation");
    if (gateway_has_secret()) {
      HEWA_LOG_FULL("[ATIVACAO] Credencial carregada da memoria.");
      NEXT_STATE(gateway_time_sync);
      return;
    }
  }

  if (!gateway_wifi_connected()) {
    set_gateway_error(GATEWAY_ERROR_WIFI);
    NEXT_STATE(gateway_error);
    return;
  }

  if (last_activation_attempt_ms != 0 &&
      current_ms - last_activation_attempt_ms < HEWA_GATEWAY_ACTIVATION_RETRY_MS) {
    return;
  }
  last_activation_attempt_ms = current_ms;

  const HewaActivationResult result = gateway_activate();
  if (result == HEWA_ACTIVATION_SUCCESS) {
    NEXT_STATE(gateway_time_sync);
  } else if (result == HEWA_ACTIVATION_RETRYABLE_ERROR ||
             result == HEWA_ACTIVATION_FATAL_ERROR) {
    set_gateway_error(GATEWAY_ERROR_ACTIVATION);
    NEXT_STATE(gateway_error);
  }
  // HEWA_ACTIVATION_PENDING permanece neste estado aguardando o dashboard.
}

STATE(gateway_time_sync) {
  if (ENTRY) {
    state_started_ms = now();
    gateway_start_time_sync();
    HEWA_LOG_FULL("[ESTADO] gateway_time_sync");
  }

  if (!gateway_wifi_connected()) {
    set_gateway_error(GATEWAY_ERROR_WIFI);
    NEXT_STATE(gateway_error);
    return;
  }

  if (gateway_time_synced()) {
    HEWA_LOG_FULL("[NTP] Horario sincronizado.");
    NEXT_STATE(gateway_esp_now_init);
    return;
  }

  if (now() - state_started_ms >= HEWA_GATEWAY_NTP_TIMEOUT_MS) {
    set_gateway_error(GATEWAY_ERROR_NTP);
    NEXT_STATE(gateway_error);
  }
}

STATE(gateway_esp_now_init) {
  if (!ENTRY) return;

  HEWA_LOG_FULL("[ESTADO] gateway_esp_now_init");
  if (init_gateway_esp_now()) {
    NEXT_STATE(gateway_wait_telemetry);
  } else {
    set_gateway_error(GATEWAY_ERROR_ESPNOW);
    NEXT_STATE(gateway_error);
  }
}

STATE(gateway_wait_telemetry) {
  if (!gateway_wifi_connected()) {
    presence_attempted = false;
    set_gateway_error(GATEWAY_ERROR_WIFI);
    NEXT_STATE(gateway_error);
    return;
  }

  if (has_pending_telemetry()) {
    NEXT_STATE(gateway_send_telemetry);
    return;
  }

  const uint32_t current_ms = now();
  if (presence_attempted &&
      current_ms - last_presence_attempt_ms < HEWA_GATEWAY_HEARTBEAT_INTERVAL_MS) return;
  presence_attempted = true;
  last_presence_attempt_ms = current_ms;
  if (send_gateway_heartbeat_http() == HEWA_HTTP_AUTH_ERROR) {
    set_gateway_error(GATEWAY_ERROR_HTTP_AUTH);
    NEXT_STATE(gateway_error);
  }
}

STATE(gateway_send_telemetry) {
  const uint32_t current_ms = now();

  if (!gateway_wifi_connected()) {
    set_gateway_error(GATEWAY_ERROR_WIFI);
    NEXT_STATE(gateway_error);
    return;
  }

  if (last_attempt_ms != 0 &&
      current_ms - last_attempt_ms < HEWA_GATEWAY_POST_INTERVAL_MS) {
    return;
  }
  last_attempt_ms = current_ms;

  TelemetriaPacket pkt;
  if (!peek_telemetry(&pkt)) {
    NEXT_STATE(gateway_wait_telemetry);
    return;
  }

  const HewaHttpResult result = send_telemetry_http(&pkt);
  if (result == HEWA_HTTP_SUCCESS) {
    presence_attempted = true;
    last_presence_attempt_ms = now();
    remove_current_telemetry();
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
    print_queue();
#endif
    NEXT_STATE(gateway_wait_telemetry);
    return;
  }

  const int attempts = pkt.tentativas + 1;
  update_current_attempts(attempts);
  if (attempts >= HEWA_GATEWAY_RECOVERY_ATTEMPTS && !pkt.recuperado) {
    recover_current_packet();
  }

  if (result == HEWA_HTTP_AUTH_ERROR) {
    set_gateway_error(GATEWAY_ERROR_HTTP_AUTH);
  } else if (result == HEWA_HTTP_PERMANENT_ERROR) {
    set_gateway_error(GATEWAY_ERROR_HTTP_PERMANENT);
  } else {
    set_gateway_error(GATEWAY_ERROR_HTTP_RETRYABLE);
  }
  NEXT_STATE(gateway_error);
}

STATE(gateway_error) {
  if (ENTRY) {
    state_started_ms = now();
    HEWA_LOG_PRODUCTIONF(
      "[ESTADO] gateway_error: %s.\n",
      gateway_error_message(gateway_error_code)
    );
  }

  service_gateway_serial();

  const uint32_t retry_interval =
    gateway_error_code == GATEWAY_ERROR_HTTP_RETRYABLE
      ? HEWA_GATEWAY_RETRY_INTERVAL_MS
      : HEWA_GATEWAY_ERROR_RETRY_MS;
  if (now() - state_started_ms < retry_interval) return;

  const GatewayErrorCode handled_error = gateway_error_code;
  gateway_error_code = GATEWAY_ERROR_NONE;

  if (handled_error == GATEWAY_ERROR_WIFI) {
    presence_attempted = false;
    NEXT_STATE(gateway_wifi_setup);
  } else if (handled_error == GATEWAY_ERROR_ACTIVATION ||
             handled_error == GATEWAY_ERROR_HTTP_AUTH) {
    NEXT_STATE(gateway_activation);
  } else if (handled_error == GATEWAY_ERROR_NTP) {
    NEXT_STATE(gateway_time_sync);
  } else if (handled_error == GATEWAY_ERROR_ESPNOW) {
    NEXT_STATE(gateway_esp_now_init);
  } else {
    // O pacote permanece no inicio da FIFO e sera tentado novamente.
    NEXT_STATE(gateway_send_telemetry);
  }
}
