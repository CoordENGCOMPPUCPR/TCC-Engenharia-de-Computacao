#pragma once

#include <stdbool.h>
#include <stdint.h>

#define HEWA_ROLE_WEARABLE 1
#define HEWA_ROLE_GATEWAY 2

#define HEWA_MSG_TYPE_SYNC_REQ 2
#define HEWA_MSG_TYPE_SYNC_RES 3
#define HEWA_MSG_TYPE_TELEMETRY_ACK 4
#define HEWA_MSG_TYPE_WORKER_CONFIG 5

#define HEWA_VALID_HEART_RATE (1U << 0)
#define HEWA_VALID_SKIN_TEMPERATURE (1U << 1)
#define HEWA_VALID_ENVIRONMENT (1U << 2)
#define HEWA_VALID_PHYSIOLOGICAL_RISK (1U << 3)
#define HEWA_SIMULATED_TELEMETRY (1U << 4)
#define HEWA_SIMULATED_SOURCE_SHIFT 5

#if defined(__GNUC__)
#define HEWA_PACKED __attribute__((packed))
#else
#define HEWA_PACKED
#endif

typedef enum {
  HEWA_ALERT_NORMAL = 0,
  HEWA_ALERT_ATTENTION = 1,
  HEWA_ALERT_CRITICAL = 2,
} HewaAlertLevel;

typedef enum {
  HEWA_ACTIVATION_SUCCESS = 0,
  HEWA_ACTIVATION_PENDING,
  HEWA_ACTIVATION_RETRYABLE_ERROR,
  HEWA_ACTIVATION_FATAL_ERROR,
} HewaActivationResult;

typedef enum {
  HEWA_HTTP_SUCCESS = 0,
  HEWA_HTTP_RETRYABLE_ERROR,
  HEWA_HTTP_AUTH_ERROR,
  HEWA_HTTP_PERMANENT_ERROR,
} HewaHttpResult;

typedef struct HEWA_PACKED {
  uint8_t type;
  uint32_t epoch_time;
} TimeSyncPacket;

typedef struct HEWA_PACKED {
  uint8_t type;
  uint32_t sequencia;
  bool aceito;
} TelemetryAckPacket;

typedef struct HEWA_PACKED {
  uint8_t type;
  uint8_t worker_age_years;
} WorkerConfigPacket;

typedef struct HEWA_PACKED {
  float heat_index_c;
  float pseudo_psi;
  float heart_rate_bpm;
  int16_t heart_rate_limit_bpm;
  // -1 identifica um criterio indisponivel.
  int8_t environment_level;
  int8_t physiological_level;
  int8_t heart_rate_level;
} HewaRiskTelemetry;

typedef struct HEWA_PACKED {
  uint32_t sequencia;
  char mac_address[18];
  char timestamp_coleta[30];
  uint32_t coleta_uptime_ms;
  uint32_t coleta_boot_id;
  int32_t nivel_alerta;
  char status_alerta[20];
  int32_t frequencia_cardiaca;
  // Nome preservado no protocolo; contem a temperatura de pele/contato.
  float temperatura_corporal;
  float temperatura_ambiente;
  float umidade_relativa;
  uint8_t validity_flags;
  int32_t tentativas;
  bool recuperado;
  HewaRiskTelemetry risk_details;
} TelemetriaPacket;

static_assert(sizeof(TelemetriaPacket) <= 250, "Telemetria excede o limite ESP-NOW.");
