#pragma once

#include "../../common/hewa_types.h"

#define HEWA_FIRMWARE_ROLE HEWA_ROLE_GATEWAY

// URL da API de telemetria da plataforma web. Substitua API_URL pelo endereco da
// sua implantacao, no formato "https://<seu-dominio>/api/telemetria".
static const char HEWA_API_URL[] = "API_URL";
static const char HEWA_WIFI_NVS_NAMESPACE[] = "hewa_wifi";
static const uint32_t HEWA_WIFI_CONNECT_TIMEOUT_MS = 15000;
static const size_t HEWA_WIFI_MAX_SSID_LENGTH = 32;
static const size_t HEWA_WIFI_MAX_PASSWORD_LENGTH = 63;
static const size_t HEWA_WIFI_MAX_SERIAL_LINE_LENGTH = 96;
static const uint32_t HEWA_GATEWAY_ACTIVATION_RETRY_MS = 5000;
static const uint32_t HEWA_GATEWAY_HEARTBEAT_INTERVAL_MS = 10000;
static const uint32_t HEWA_GATEWAY_NTP_TIMEOUT_MS = 10000;
static const uint32_t HEWA_GATEWAY_ERROR_RETRY_MS = 5000;
static const uint32_t HEWA_HTTP_CONNECT_TIMEOUT_MS = 3000;
static const uint32_t HEWA_HTTP_RESPONSE_TIMEOUT_MS = 5000;
static const int HEWA_GATEWAY_QUEUE_SIZE = 100;
static const int HEWA_GATEWAY_QUEUE_PRINT_LIMIT = 10;
static const int HEWA_GATEWAY_DEDUP_SIZE = 128;
// Escoa rapidamente o backlog, mas reduz o ritmo quando a API esta falhando.
static const uint32_t HEWA_GATEWAY_POST_INTERVAL_MS = 250;
static const uint32_t HEWA_GATEWAY_RETRY_INTERVAL_MS = 2000;
static const int HEWA_GATEWAY_RECOVERY_ATTEMPTS = 3;
