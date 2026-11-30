#include "wearable_sm.h"

#include <stdio.h>

#include "hal.h"
#include "hewa_log.h"
#include "hewa_protocol.h"
#include "hewa_risk.h"
#include "hewa_demo.h"
#include "hewa_types.h"

typedef enum {
  WEARABLE_ERROR_NONE = 0,
  WEARABLE_ERROR_SENSORS,
  WEARABLE_ERROR_STORAGE,
  WEARABLE_ERROR_RADIO,
  WEARABLE_ERROR_QUEUE_WRITE,
  WEARABLE_ERROR_QUEUE_READ,
  WEARABLE_ERROR_QUEUE_REMOVE,
  WEARABLE_ERROR_SEND,
} WearableErrorCode;

static uint32_t sequence = 1;
static uint32_t last_sync_request_ms = 0;
static uint32_t last_telemetry_ms = 0;
static uint32_t last_send_attempt_ms = 0;
static uint32_t send_retry_interval_ms = HEWA_TELEMETRY_ACK_TIMEOUT_MS;
static uint32_t ack_wait_started_ms = 0;
static uint32_t pending_ack_sequence = 0;
static uint32_t error_started_ms = 0;
static uint32_t last_queue_capacity_log_ms = 0;
static uint8_t consecutive_ack_timeouts = 0;
static bool sensors_initialized = false;
static WearableErrorCode wearable_error_code = WEARABLE_ERROR_NONE;
static HewaRiskState risk_state = {};
static HewaDemoState demo_state = {};

static_assert(
  HEWA_RISK_WINDOW_SAMPLE_COUNT <= HEWA_RISK_MAX_WINDOW_SAMPLES,
  "A janela de risco excede a capacidade reservada."
);
static_assert(
  HEWA_RISK_WINDOW_SAMPLE_COUNT * HEWA_TELEMETRY_INTERVAL_MS ==
    HEWA_RISK_HEART_RATE_WINDOW_MS,
  "A quantidade de amostras deve representar uma janela completa de FC."
);

static HewaRiskConfig risk_config = {
  HEWA_WORKER_AGE_YEARS,
  HEWA_RISK_WINDOW_SAMPLE_COUNT,
  HEWA_RISK_HEART_RATE_CRITICAL_WINDOWS,
  HEWA_RISK_ADAPTATION_MS,
  HEWA_RISK_CONTACT_LOST_MS,
  HEWA_RISK_HEART_RATE_WINDOW_MS,
  HEWA_RISK_MAX_SKIN_RANGE_C,
};

static void set_wearable_error(WearableErrorCode code) {
  wearable_error_code = code;
}

static const char *wearable_error_message(WearableErrorCode code) {
  switch (code) {
    case WEARABLE_ERROR_SENSORS: return "falha ao inicializar sensores";
    case WEARABLE_ERROR_STORAGE: return "falha ao inicializar a fila persistente";
    case WEARABLE_ERROR_RADIO: return "falha ao inicializar ESP-NOW";
    case WEARABLE_ERROR_QUEUE_WRITE: return "falha ao gravar telemetria na flash";
    case WEARABLE_ERROR_QUEUE_READ: return "falha ao ler telemetria da flash";
    case WEARABLE_ERROR_QUEUE_REMOVE: return "falha ao remover pacote confirmado da flash";
    case WEARABLE_ERROR_SEND: return "falha ao iniciar envio ESP-NOW";
    default: return "erro desconhecido";
  }
}

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
static const char *risk_level_name(int level) {
  return hewa_status_do_alerta(level);
}

static void log_risk_result(const HewaRiskResult *result) {
  char message[280];

  if (result->environment_available) {
    snprintf(
      message,
      sizeof(message),
      "[RISCO] Heat Index: %.1f C (%s). Umidade e temperatura participam do calculo.",
      result->heat_index_c,
      risk_level_name(result->environment_level)
    );
    log_message(message);
  } else {
    log_message("[RISCO] Heat Index indisponivel: aguardando dados validos.");
  }

  if (result->physiological_available) {
    snprintf(
      message,
      sizeof(message),
      "[RISCO] pseudo-PSI: %.2f (%s) | pele mediana: %.2f C (basal %.2f C) | FC mediana: %.1f (basal %.1f).",
      result->pseudo_psi,
      risk_level_name(result->physiological_level),
      result->median_skin_temperature_c,
      result->baseline_skin_temperature_c,
      result->physiological_median_heart_rate_bpm,
      result->baseline_heart_rate_bpm
    );
    log_message(message);
  } else {
    log_message("[RISCO] pseudo-PSI indisponivel: aguardando dados validos.");
  }

  if (result->sustained_heart_rate_available) {
    snprintf(
      message,
      sizeof(message),
      "[RISCO] FC sustentada: mediana %.1f BPM | limite %d BPM | nivel %s.",
      result->sustained_median_heart_rate_bpm,
      result->heart_rate_limit_bpm,
      risk_level_name(result->sustained_heart_rate_level)
    );
    log_message(message);
  } else if (risk_config.worker_age_years == 0) {
    log_message("[RISCO] FC sustentada indisponivel: aguardando idade do colaborador.");
  } else {
    snprintf(
      message,
      sizeof(message),
      "[RISCO] FC sustentada aguardando uma janela valida de %lu segundos.",
      (unsigned long)(risk_config.heart_rate_window_ms / 1000)
    );
    log_message(message);
  }

  // Todos os criterios disponiveis que atingiram o maximo participam do
  // resultado; em caso de empate, nao atribua o alerta a apenas um deles.
  const bool environment_determines_level =
    result->environment_available && result->environment_level == result->level;
  const bool physiological_determines_level =
    result->physiological_available && result->physiological_level == result->level;
  const bool heart_rate_determines_level =
    result->sustained_heart_rate_available &&
    result->sustained_heart_rate_level == result->level;
  char environment_description[48] = "";
  char physiological_description[48] = "";
  char heart_rate_description[80] = "";
  if (environment_determines_level) {
    snprintf(environment_description, sizeof(environment_description),
      "Heat Index: %.1f C", result->heat_index_c);
  }
  if (physiological_determines_level) {
    snprintf(physiological_description, sizeof(physiological_description),
      "pseudo-PSI: %.2f", result->pseudo_psi);
  }
  if (heart_rate_determines_level) {
    snprintf(heart_rate_description, sizeof(heart_rate_description),
      "FC sustentada: %.1f BPM (limite: %d BPM)",
      result->sustained_median_heart_rate_bpm, result->heart_rate_limit_bpm);
  }
  char determining_criteria[180];
  snprintf(
    determining_criteria,
    sizeof(determining_criteria),
    "%s%s%s%s%s",
    environment_description,
    physiological_determines_level && environment_determines_level ? " + " : "",
    physiological_description,
    heart_rate_determines_level &&
      (environment_determines_level || physiological_determines_level) ? " + " : "",
    heart_rate_description
  );
  snprintf(
    message,
    sizeof(message),
    "[RISCO] Nivel final: %s (%d). Criterios determinantes: %s.",
    risk_level_name(result->level),
    result->level,
    result->data_sufficient ? determining_criteria : "nenhum (dados insuficientes)"
  );
  log_message(message);
}
#endif

// Monta a leitura real ou demonstrativa no formato enviado para a API.
static void build_packet(TelemetriaPacket *pkt, uint32_t current_ms) {
  char timestamp[30];
  get_timestamp_iso(timestamp, sizeof(timestamp));

  const int heart_rate = get_heart_rate();
  const float skin_temperature = get_body_temperature();
  const float ambient_temperature = get_ambient_temperature();
  const float humidity = get_humidity();

  HewaRiskInput risk_input = {};
  risk_input.now_ms = current_ms;
  risk_input.heart_rate_bpm = heart_rate;
  risk_input.skin_temperature_c = skin_temperature;
  risk_input.ambient_temperature_c = ambient_temperature;
  risk_input.relative_humidity_percent = humidity;
  // get_heart_rate() devolve zero quando a captura de FC e invalida.
  risk_input.heart_rate_valid = heart_rate > 0;
  risk_input.skin_temperature_valid = has_valid_body_temperature_measurement();
  risk_input.environment_valid = has_valid_environment_measurement();

  const uint8_t received_age = get_worker_age_years();
  if (received_age != risk_config.worker_age_years) {
    risk_config.worker_age_years = received_age;
    hewa_risk_reset_heart_rate(&risk_state);
  }

  HewaRiskResult risk_result = hewa_risk_update(
    &risk_state,
    &risk_config,
    &risk_input
  );

  HewaRiskInput packet_input = risk_input;
  // O calculo acima alimenta o estado real mesmo durante a demonstracao.
  memset(pkt, 0, sizeof(*pkt));
  mark_telemetry_collection(pkt);
  const bool simulated = HEWA_DEMO_ALERTS_ENABLED && hewa_demo_next(
    &demo_state, &risk_config, pkt->coleta_boot_id, &packet_input, &risk_result
  );
  if (simulated) {
    HEWA_LOG_PRODUCTIONF(
      "[SIMULACAO] Telemetria ficticia: %s | criterio: %s.\n",
      hewa_status_do_alerta(risk_result.level), hewa_demo_source_name(demo_state.source)
    );
  } else {
    HEWA_LOG_FULL("[SENSORES] Telemetria real.");
  }
  set_risk_alert_level(risk_result.level, risk_result.data_sufficient);
  hewa_preencher_telemetria(
    pkt,
    sequence,
    NULL,
    timestamp,
    packet_input.heart_rate_bpm,
    packet_input.skin_temperature_c,
    packet_input.ambient_temperature_c,
    packet_input.relative_humidity_percent,
    risk_result.level,
    false
  );
  if (simulated) {
    pkt->validity_flags |= HEWA_SIMULATED_TELEMETRY |
      (demo_state.source << HEWA_SIMULATED_SOURCE_SHIFT);
  }
  if (packet_input.heart_rate_valid) {
    pkt->validity_flags |= HEWA_VALID_HEART_RATE;
  }
  if (packet_input.skin_temperature_valid) {
    pkt->validity_flags |= HEWA_VALID_SKIN_TEMPERATURE;
  }
  if (packet_input.environment_valid) {
    pkt->validity_flags |= HEWA_VALID_ENVIRONMENT;
  }
  if (risk_result.physiological_available) {
    pkt->validity_flags |= HEWA_VALID_PHYSIOLOGICAL_RISK;
  }
  pkt->risk_details.heat_index_c = risk_result.environment_available ? risk_result.heat_index_c : 0;
  pkt->risk_details.pseudo_psi = risk_result.physiological_available ? risk_result.pseudo_psi : 0;
  pkt->risk_details.heart_rate_bpm = risk_result.sustained_heart_rate_available
    ? risk_result.sustained_median_heart_rate_bpm : 0;
  pkt->risk_details.heart_rate_limit_bpm = risk_result.heart_rate_limit_bpm;
  pkt->risk_details.environment_level = risk_result.environment_available ? risk_result.environment_level : -1;
  pkt->risk_details.physiological_level = risk_result.physiological_available ? risk_result.physiological_level : -1;
  pkt->risk_details.heart_rate_level = risk_result.sustained_heart_rate_available ? risk_result.sustained_heart_rate_level : -1;
  mark_telemetry_collection(pkt);
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  log_risk_result(&risk_result);
#endif
}

static bool update_measurement_and_queue(uint32_t current_ms) {
  // O MAX30102 precisa ser processado continuamente para nao perder a FIFO.
  update_sensors();

  if (last_telemetry_ms != 0 &&
      current_ms - last_telemetry_ms < HEWA_TELEMETRY_INTERVAL_MS) {
    return true;
  }

  last_telemetry_ms = current_ms;

  // Atualiza o risco e o alerta local mesmo quando a fila estiver cheia.
  TelemetriaPacket pkt;
  build_packet(&pkt, current_ms);
  if (persistent_telemetry_count() >= HEWA_WEARABLE_QUEUE_CAPACITY) {
    if (last_queue_capacity_log_ms == 0 ||
        current_ms - last_queue_capacity_log_ms >= 5000) {
      last_queue_capacity_log_ms = current_ms;
      HEWA_LOG_PRODUCTION("[FLASH] Fila no limite; coleta descartada enquanto o envio libera espaco.");
    }
    return true;
  }

  log_telemetry(&pkt);

  if (!enqueue_persistent_telemetry(&pkt)) return false;
  sequence = next_telemetry_sequence();
  return true;
}

static void search_gateway_if_needed(uint32_t current_ms) {
  if (is_gateway_connected()) return;

  if (last_sync_request_ms == 0 ||
      current_ms - last_sync_request_ms >= HEWA_SYNC_REQUEST_INTERVAL_MS) {
    last_sync_request_ms = current_ms;
    request_time_sync();
  }
}

STATE(wearable_init) {
  if (ENTRY) {
    init_hal();
    sequence = 1;
    last_sync_request_ms = 0;
    last_telemetry_ms = 0;
    last_send_attempt_ms = 0;
    send_retry_interval_ms = HEWA_TELEMETRY_ACK_TIMEOUT_MS;
    ack_wait_started_ms = 0;
    pending_ack_sequence = 0;
    consecutive_ack_timeouts = 0;
    last_queue_capacity_log_ms = 0;
    sensors_initialized = false;
    wearable_error_code = WEARABLE_ERROR_NONE;
    hewa_risk_init(&risk_state);
    demo_state = {};
    HEWA_LOG_FULL("[ESTADO] wearable_init -> wearable_sensors_init");
  }

  NEXT_STATE(wearable_sensors_init);
}

STATE(wearable_sensors_init) {
  if (!ENTRY) return;

  HEWA_LOG_FULL("[ESTADO] wearable_sensors_init");
  sensors_initialized = init_sensors();
  if (sensors_initialized) {
    NEXT_STATE(wearable_storage_init);
  } else {
    set_wearable_error(WEARABLE_ERROR_SENSORS);
    set_risk_alert_level(HEWA_ALERT_NORMAL, false);
    NEXT_STATE(wearable_error);
  }
}

STATE(wearable_storage_init) {
  if (!ENTRY) return;

  HEWA_LOG_FULL("[ESTADO] wearable_storage_init");
  if (init_persistent_telemetry_queue()) {
    sequence = next_telemetry_sequence();
    NEXT_STATE(wearable_radio_init);
  } else {
    set_wearable_error(WEARABLE_ERROR_STORAGE);
    NEXT_STATE(wearable_error);
  }
}

STATE(wearable_radio_init) {
  if (!ENTRY) return;

  HEWA_LOG_FULL("[ESTADO] wearable_radio_init");
  if (init_wearable_radio()) {
    // Aguarda o primeiro intervalo para o MAX30102 formar a media inicial.
    last_telemetry_ms = now();
    NEXT_STATE(wearable_monitoring);
  } else {
    set_wearable_error(WEARABLE_ERROR_RADIO);
    NEXT_STATE(wearable_error);
  }
}

STATE(wearable_monitoring) {
  const uint32_t current_ms = now();

  if (!update_measurement_and_queue(current_ms)) {
    set_wearable_error(WEARABLE_ERROR_QUEUE_WRITE);
    NEXT_STATE(wearable_error);
    return;
  }
  search_gateway_if_needed(current_ms);

  if (!is_gateway_connected() || !has_persistent_telemetry()) return;

  if (last_send_attempt_ms != 0 &&
      current_ms - last_send_attempt_ms < send_retry_interval_ms) {
    return;
  }

  TelemetriaPacket pkt;
  if (!peek_persistent_telemetry(&pkt)) {
    set_wearable_error(WEARABLE_ERROR_QUEUE_READ);
    NEXT_STATE(wearable_error);
    return;
  }

  prepare_telemetry_for_send(&pkt);
  reset_telemetry_ack();
  last_send_attempt_ms = current_ms;
  send_retry_interval_ms = HEWA_TELEMETRY_ACK_TIMEOUT_MS;

  if (!send_telemetry(&pkt)) {
    reset_gateway_connection();
    set_wearable_error(WEARABLE_ERROR_SEND);
    NEXT_STATE(wearable_error);
    return;
  }

  pending_ack_sequence = pkt.sequencia;
  ack_wait_started_ms = current_ms;
  NEXT_STATE(wearable_wait_ack);
}

STATE(wearable_wait_ack) {
  const uint32_t current_ms = now();

  if (!update_measurement_and_queue(current_ms)) {
    pending_ack_sequence = 0;
    set_wearable_error(WEARABLE_ERROR_QUEUE_WRITE);
    NEXT_STATE(wearable_error);
    return;
  }

  if (telemetry_ack_received(pending_ack_sequence)) {
    if (!remove_persistent_telemetry()) {
      pending_ack_sequence = 0;
      set_wearable_error(WEARABLE_ERROR_QUEUE_REMOVE);
      NEXT_STATE(wearable_error);
      return;
    }

    HEWA_LOG_ACKF(
      "[FLASH] ACK do pacote #%lu recebido. Removido da fila; restam %u.\n",
      (unsigned long)pending_ack_sequence,
      (unsigned int)persistent_telemetry_count()
    );

    consecutive_ack_timeouts = 0;
    last_send_attempt_ms = 0;
    send_retry_interval_ms = HEWA_TELEMETRY_ACK_TIMEOUT_MS;
    pending_ack_sequence = 0;
    NEXT_STATE(wearable_monitoring);
    return;
  }

  if (telemetry_ack_rejected(pending_ack_sequence)) {
    HEWA_LOG_PRODUCTION("[ESP-NOW] Gateway ocupado; pacote mantido na flash para nova tentativa.");
    consecutive_ack_timeouts = 0;
    last_send_attempt_ms = current_ms;
    send_retry_interval_ms = HEWA_GATEWAY_BUSY_RETRY_MS;
    pending_ack_sequence = 0;
    NEXT_STATE(wearable_monitoring);
    return;
  }

  if (current_ms - ack_wait_started_ms < HEWA_TELEMETRY_ACK_TIMEOUT_MS) return;

  consecutive_ack_timeouts++;
  HEWA_LOG_PRODUCTIONF(
    "[ESP-NOW] ACK do pacote #%lu nao recebido (%u/%u).\n",
    (unsigned long)pending_ack_sequence,
    consecutive_ack_timeouts,
    HEWA_GATEWAY_MAX_ACK_TIMEOUTS
  );

  if (consecutive_ack_timeouts >= HEWA_GATEWAY_MAX_ACK_TIMEOUTS) {
    consecutive_ack_timeouts = 0;
    last_sync_request_ms = 0;
    reset_gateway_connection();
  }

  pending_ack_sequence = 0;
  NEXT_STATE(wearable_monitoring);
}

STATE(wearable_error) {
  if (ENTRY) {
    error_started_ms = now();
    HEWA_LOG_PRODUCTIONF(
      "[ESTADO] wearable_error: %s.\n",
      wearable_error_message(wearable_error_code)
    );
  }

  // Mesmo em erro, mantenha a FIFO do MAX30102 sendo drenada quando possivel.
  if (sensors_initialized) update_sensors();
  if (now() - error_started_ms < HEWA_WEARABLE_ERROR_RETRY_MS) return;

  const WearableErrorCode handled_error = wearable_error_code;
  wearable_error_code = WEARABLE_ERROR_NONE;

  if (handled_error == WEARABLE_ERROR_SENSORS) {
    NEXT_STATE(wearable_sensors_init);
  } else if (handled_error == WEARABLE_ERROR_STORAGE) {
    NEXT_STATE(wearable_storage_init);
  } else if (handled_error == WEARABLE_ERROR_RADIO) {
    NEXT_STATE(wearable_radio_init);
  } else {
    // Erros operacionais preservam a fila e voltam ao monitoramento.
    NEXT_STATE(wearable_monitoring);
  }
}
