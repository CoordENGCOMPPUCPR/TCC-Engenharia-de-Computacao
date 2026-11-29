#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>
#include <string.h>

#include "hewa_types.h"

static inline const char *hewa_status_do_alerta(int nivel) {
  switch (nivel) {
    case HEWA_ALERT_NORMAL:
      return "normal";
    case HEWA_ALERT_ATTENTION:
      return "atencao";
    case HEWA_ALERT_CRITICAL:
      return "critico";
    default:
      return "desconhecido";
  }
}

static inline bool hewa_mac_preenchido(const char *mac) {
  return mac != NULL && mac[0] != '\0';
}

static inline void hewa_preencher_telemetria(
  TelemetriaPacket *pkt,
  uint32_t sequencia,
  const char *mac_address,
  const char *timestamp_coleta,
  int frequencia_cardiaca,
  float temperatura_corporal,
  float temperatura_ambiente,
  float umidade_relativa,
  int nivel_alerta,
  bool corromper_mac
) {
  memset(pkt, 0, sizeof(*pkt));
  pkt->risk_details.environment_level = -1;
  pkt->risk_details.physiological_level = -1;
  pkt->risk_details.heart_rate_level = -1;

  pkt->sequencia = sequencia;
  pkt->tentativas = 0;
  pkt->recuperado = false;

  if (!corromper_mac && mac_address != NULL) {
    strncpy(pkt->mac_address, mac_address, sizeof(pkt->mac_address) - 1);
  }

  if (timestamp_coleta != NULL) {
    strncpy(pkt->timestamp_coleta, timestamp_coleta, sizeof(pkt->timestamp_coleta) - 1);
  }

  pkt->frequencia_cardiaca = frequencia_cardiaca;
  pkt->temperatura_corporal = temperatura_corporal;
  pkt->temperatura_ambiente = temperatura_ambiente;
  pkt->umidade_relativa = umidade_relativa;
  pkt->nivel_alerta = nivel_alerta;

  strncpy(
    pkt->status_alerta,
    hewa_status_do_alerta(pkt->nivel_alerta),
    sizeof(pkt->status_alerta) - 1
  );
}

static inline void hewa_montar_payload_json(
  const TelemetriaPacket *pkt,
  char *payload,
  size_t payload_size
) {
  // Payload HTTP produzido somente pelo gateway.
  char environment[80] = "null";
  char physiological[80] = "null";
  char heart_rate[100] = "null";
  if (pkt->risk_details.environment_level >= 0) {
    snprintf(environment, sizeof(environment), "{\"nivel\":%d,\"valor\":%.2f}",
      pkt->risk_details.environment_level, pkt->risk_details.heat_index_c);
  }
  if (pkt->risk_details.physiological_level >= 0) {
    snprintf(physiological, sizeof(physiological), "{\"nivel\":%d,\"valor\":%.2f}",
      pkt->risk_details.physiological_level, pkt->risk_details.pseudo_psi);
  }
  if (pkt->risk_details.heart_rate_level >= 0) {
    snprintf(heart_rate, sizeof(heart_rate), "{\"nivel\":%d,\"valor\":%.1f,\"limite\":%d}",
      pkt->risk_details.heart_rate_level, pkt->risk_details.heart_rate_bpm,
      pkt->risk_details.heart_rate_limit_bpm);
  }
  char risk_details[300] = "null";
  if (pkt->risk_details.environment_level >= 0 || pkt->risk_details.physiological_level >= 0 ||
      pkt->risk_details.heart_rate_level >= 0) {
    snprintf(risk_details, sizeof(risk_details),
      "{\"heat_index\":%s,\"pseudo_psi\":%s,\"fc_sustentada\":%s}",
      environment, physiological, heart_rate);
  }
  snprintf(
    payload,
    payload_size,
    "{\"mac_address\":\"%s\","
    "\"numero_sequencia\":%lu,"
    "\"timestamp_coleta\":\"%s\","
    "\"nivel_alerta\":%d,"
    "\"status_alerta\":\"%s\","
    "\"frequencia_cardiaca\":%d,"
    "\"temperatura_corporal\":%.1f,"
    "\"temperatura_ambiente\":%.1f,"
    "\"umidade_relativa\":%.1f,"
    "\"frequencia_cardiaca_valida\":%s,"
    "\"temperatura_contato_valida\":%s,"
    "\"ambiente_valido\":%s,"
    "\"risco_fisiologico_disponivel\":%s,"
    "\"simulacao\":%s,\"criterio_simulado\":\"%s\","
    "\"detalhes_risco\":%s}",
    pkt->mac_address,
    (unsigned long)pkt->sequencia,
    pkt->timestamp_coleta,
    (int)pkt->nivel_alerta,
    pkt->status_alerta,
    (int)pkt->frequencia_cardiaca,
    pkt->temperatura_corporal,
    pkt->temperatura_ambiente,
    pkt->umidade_relativa,
    (pkt->validity_flags & HEWA_VALID_HEART_RATE) != 0 ? "true" : "false",
    (pkt->validity_flags & HEWA_VALID_SKIN_TEMPERATURE) != 0 ? "true" : "false",
    (pkt->validity_flags & HEWA_VALID_ENVIRONMENT) != 0 ? "true" : "false",
    (pkt->validity_flags & HEWA_VALID_PHYSIOLOGICAL_RISK) != 0 ? "true" : "false",
    (pkt->validity_flags & HEWA_SIMULATED_TELEMETRY) != 0 ? "true" : "false",
    (pkt->validity_flags & HEWA_SIMULATED_TELEMETRY) == 0 ? "" :
      ((pkt->validity_flags >> HEWA_SIMULATED_SOURCE_SHIFT) & 3) == 0 ? "hi" :
      ((pkt->validity_flags >> HEWA_SIMULATED_SOURCE_SHIFT) & 3) == 1 ? "psi" : "fc",
    risk_details
  );
}
