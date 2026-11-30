#pragma once

#include "../../common/hewa_types.h"

#define HEWA_FIRMWARE_ROLE HEWA_ROLE_WEARABLE

static const uint8_t HEWA_I2C_SDA_PIN = 8;
static const uint8_t HEWA_I2C_SCL_PIN = 9;
static const uint8_t HEWA_BME280_ADDRESS = 0x76;
static const uint8_t HEWA_MAX30102_ADDRESS = 0x57;
static const uint8_t HEWA_MAX30205_ADDRESS = 0x48;
static const uint8_t HEWA_BUZZER_PIN = 12;
static const uint8_t HEWA_LED_PIN = 13;
static const uint32_t HEWA_LED_BLINK_INTERVAL_MS = 500;
static const uint32_t HEWA_ATTENTION_BEEP_DURATION_MS = 200;
// Demonstracao: 6 coletas reais, 2 em atencao, 6 reais, 2 em critico.
static const bool HEWA_DEMO_ALERTS_ENABLED = true;

// Um barramento mais lento e mais tolerante a fios e multiplos sensores.
static const uint32_t HEWA_I2C_CLOCK_HZ = 100000;

// Limites fisicos e protecoes contra leituras corrompidas do BME280.
static const float HEWA_BME280_MIN_TEMPERATURE_C = -40.0f;
static const float HEWA_BME280_MAX_TEMPERATURE_C = 85.0f;
static const float HEWA_BME280_MIN_HUMIDITY_PERCENT = 0.0f;
static const float HEWA_BME280_MAX_HUMIDITY_PERCENT = 100.0f;
// O banco atual nao representa 100,0 sem overflow; 99,9 preserva a saturacao.
static const float HEWA_BME280_MAX_PAYLOAD_HUMIDITY_PERCENT = 99.9f;
static const uint8_t HEWA_BME280_MAX_CONSECUTIVE_ERRORS = 3;
static const uint32_t HEWA_BME280_SAMPLE_CACHE_MS = 250;
static const uint32_t HEWA_BME280_VALID_SAMPLE_STALE_MS = 60000;
static const uint32_t HEWA_BME280_RECOVERY_INTERVAL_MS = 5000;

// Faixa aceita para a medicao corporal do MAX30205.
static const float HEWA_MAX30205_MIN_VALID_TEMPERATURE_C = 20.0f;
static const float HEWA_MAX30205_MAX_VALID_TEMPERATURE_C = 50.0f;

// Parametros iniciais do calculo de risco termico do prototipo.
// A idade chega da API pelo gateway e e persistida pelo wearable. Zero significa
// que o criterio 180 - idade aguardara a configuracao do colaborador.
static const uint8_t HEWA_WORKER_AGE_YEARS = 0;
// Tres leituras a cada 5 s formam a janela nominal de 15 segundos do prototipo.
static const uint8_t HEWA_RISK_WINDOW_SAMPLE_COUNT = 3;
// Adaptacao reduzida para 1 minuto durante os ensaios do prototipo.
static const uint32_t HEWA_RISK_ADAPTATION_MS = 60000;
static const uint32_t HEWA_RISK_CONTACT_LOST_MS = 10000;
static const uint32_t HEWA_RISK_HEART_RATE_WINDOW_MS = 15000;
static const uint8_t HEWA_RISK_HEART_RATE_CRITICAL_WINDOWS = 3;
// Valor experimental: ajustar apos medir a estabilizacao no peito.
static const float HEWA_RISK_MAX_SKIN_RANGE_C = 0.3f;

// Configuracao e filtros do MAX30102.
static const long HEWA_MAX30102_FINGER_ENTER_THRESHOLD = 50000;
static const long HEWA_MAX30102_FINGER_EXIT_THRESHOLD = 40000;
// Tolera quedas opticas curtas causadas por respiracao ou pequenos movimentos.
// Os limiares de IR ainda precisam ser medidos novamente na PCI/cinta peitoral.
static const uint32_t HEWA_MAX30102_FINGER_LOST_DELAY_MS = 1500;
static const uint32_t HEWA_MAX30102_SIGNAL_WARMUP_MS = 2000;
// 400 SPS com media de 4 produz uma amostra nova aproximadamente a cada 10 ms.
static const uint32_t HEWA_MAX30102_FIFO_SAMPLE_PERIOD_MS = 10;
static const float HEWA_MAX30102_MIN_VALID_BPM = 35.0f;
static const float HEWA_MAX30102_MAX_VALID_BPM = 220.0f;
// Tolerancia da versao anterior; a telemetria continua sendo enviada a cada 5 s.
static const uint32_t HEWA_HEART_RATE_STALE_MS = 8000;

// O wearable procura gateways disponiveis nestes canais do ESP-NOW.
static const uint8_t HEWA_ESPNOW_FIRST_CHANNEL = 1;
static const uint8_t HEWA_ESPNOW_LAST_CHANNEL = 13;

static const uint32_t HEWA_SYNC_REQUEST_INTERVAL_MS = 1000;
// Realiza uma nova leitura do usuario a cada 5 segundos.
static const uint32_t HEWA_TELEMETRY_INTERVAL_MS = 5000;

// Fila FIFO persistente na particao LittleFS. Com telemetria a cada 5 segundos,
// 4096 posicoes preservam aproximadamente 5 horas e 40 minutos de historico.
static const uint32_t HEWA_WEARABLE_QUEUE_CAPACITY = 4096;
static const uint32_t HEWA_TELEMETRY_ACK_TIMEOUT_MS = 1000;
static const uint32_t HEWA_GATEWAY_BUSY_RETRY_MS = 2000;
static const uint8_t HEWA_GATEWAY_MAX_ACK_TIMEOUTS = 3;
static const uint32_t HEWA_WEARABLE_ERROR_RETRY_MS = 5000;
