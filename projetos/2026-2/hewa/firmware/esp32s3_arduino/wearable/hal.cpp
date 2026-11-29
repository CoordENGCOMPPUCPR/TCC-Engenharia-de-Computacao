#include <Arduino.h>
#include <Preferences.h>
#include <esp_err.h>
#include <esp_event.h>
#include <esp_idf_version.h>
#include <esp_netif.h>
#include <esp_now.h>
#include <esp_system.h>
#include <esp_wifi.h>
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include <sys/time.h>
#include <time.h>

#include "config.h"
#include "../../common/hal.h"
#include "../../common/hewa_log.h"
#include "../../common/hewa_protocol.h"

static const uint8_t esp_now_broadcast_mac[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
static uint8_t gateway_mac[6] = {0};
static volatile bool clock_synced = false;
static volatile bool gateway_connected = false;
static volatile bool ack_received = false;
static volatile bool ack_accepted = false;
static volatile uint32_t ack_sequence = 0;
static volatile uint8_t worker_age_years = HEWA_WORKER_AGE_YEARS;
static volatile bool worker_age_needs_persistence = false;
static uint8_t current_channel = HEWA_ESPNOW_FIRST_CHANNEL;
static uint8_t next_search_channel = HEWA_ESPNOW_FIRST_CHANNEL;
static uint32_t current_boot_id = 0;
static bool wearable_radio_ready = false;

// Liga apenas o radio necessario ao ESP-NOW, sem conectar a uma rede.
static bool start_esp_now_radio()
{
  esp_err_t result = esp_netif_init();
  if (result != ESP_OK && result != ESP_ERR_INVALID_STATE)
  {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao inicializar a interface do radio.");
    return false;
  }

  result = esp_event_loop_create_default();
  if (result != ESP_OK && result != ESP_ERR_INVALID_STATE)
  {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao inicializar os eventos do radio.");
    return false;
  }

  wifi_init_config_t radio_config = WIFI_INIT_CONFIG_DEFAULT();
  if (esp_wifi_init(&radio_config) != ESP_OK ||
      esp_wifi_set_storage(WIFI_STORAGE_RAM) != ESP_OK ||
      esp_wifi_set_mode(WIFI_MODE_STA) != ESP_OK ||
      esp_wifi_start() != ESP_OK)
  {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao ligar o radio do ESP-NOW.");
    return false;
  }

  return true;
}

static bool select_esp_now_channel(uint8_t channel)
{
  if (esp_wifi_set_channel(channel, WIFI_SECOND_CHAN_NONE) != ESP_OK)
  {
    HEWA_LOG_PRODUCTIONF("[ERRO] Nao foi possivel usar o canal %u.\n", channel);
    return false;
  }

  current_channel = channel;
  return true;
}

static void on_data_sent(const uint8_t *mac_addr, esp_now_send_status_t status)
{
  (void)mac_addr;

  // As buscas por gateway sao silenciosas. A sincronizacao e confirmada apenas
  // quando a resposta valida chega em on_data_recv().
  if (!gateway_connected)
    return;

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  const char *delivery_status = status == ESP_NOW_SEND_SUCCESS ? "sucesso" : "falha";
  HEWA_LOG_FULLF("[ESP-NOW] Entrega no canal %u: %s\n", current_channel, delivery_status);
#else
  (void)status;
#endif
}

#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
static void on_data_recv(const esp_now_recv_info_t *info, const uint8_t *incoming_data, int len)
{
  const uint8_t *source_mac = info->src_addr;
#else
static void on_data_recv(const uint8_t *mac, const uint8_t *incoming_data, int len)
{
  const uint8_t *source_mac = mac;
#endif
  if (len == sizeof(TelemetryAckPacket))
  {
    TelemetryAckPacket ack;
    memcpy(&ack, incoming_data, sizeof(ack));

    if (ack.type == HEWA_MSG_TYPE_TELEMETRY_ACK &&
        gateway_connected &&
        memcmp(source_mac, gateway_mac, sizeof(gateway_mac)) == 0)
    {
      ack_sequence = ack.sequencia;
      ack_accepted = ack.aceito;
      ack_received = true;
    }
    return;
  }

  if (len == sizeof(WorkerConfigPacket))
  {
    WorkerConfigPacket config;
    memcpy(&config, incoming_data, sizeof(config));

    if (config.type == HEWA_MSG_TYPE_WORKER_CONFIG &&
        config.worker_age_years > 0 &&
        config.worker_age_years < 120 &&
        gateway_connected &&
        memcmp(source_mac, gateway_mac, sizeof(gateway_mac)) == 0)
    {
      if (worker_age_years != config.worker_age_years)
      {
        worker_age_years = config.worker_age_years;
        worker_age_needs_persistence = true;
        HEWA_LOG_FULLF("[CONFIG] Idade do colaborador recebida: %u anos.\n", worker_age_years);
      }
    }
    return;
  }

  if (len != sizeof(TimeSyncPacket))
    return;

  TimeSyncPacket sync_pkt;
  memcpy(&sync_pkt, incoming_data, sizeof(sync_pkt));

  if (sync_pkt.type != HEWA_MSG_TYPE_SYNC_RES || gateway_connected)
    return;

  if (!esp_now_is_peer_exist(source_mac))
  {
    esp_now_peer_info_t gateway_peer = {};
    memcpy(gateway_peer.peer_addr, source_mac, sizeof(gateway_mac));
    gateway_peer.channel = 0;
    gateway_peer.ifidx = WIFI_IF_STA;
    gateway_peer.encrypt = false;

    if (esp_now_add_peer(&gateway_peer) != ESP_OK)
    {
      HEWA_LOG_PRODUCTION("[ERRO] Falha ao guardar o gateway encontrado.");
      return;
    }
  }

  memcpy(gateway_mac, source_mac, sizeof(gateway_mac));

  struct timeval tv;
  tv.tv_sec = sync_pkt.epoch_time;
  tv.tv_usec = 0;
  settimeofday(&tv, NULL);

  clock_synced = true;
  gateway_connected = true;
  HEWA_LOG_FULLF(
      "[SYNC] Gateway encontrado no canal %u. Epoch: %lu\n",
      current_channel,
      (unsigned long)sync_pkt.epoch_time);
}

void init_hal()
{
  init_risk_alerts();
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_PRODUCTION
  Serial.begin(115200);
#if ARDUINO_USB_CDC_ON_BOOT && ARDUINO_USB_MODE
  // Nao interrompa a coleta nem o ESP-NOW esperando um leitor USB de logs.
  Serial.setTxTimeoutMs(0);
#endif
#endif

#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  delay(2000);

  Serial.println();
  Serial.println("+==============================================+");
  Serial.println("| HeWa Wearable - ESP-NOW                      |");
  Serial.println("+==============================================+");
#endif

  Preferences preferences;
  if (preferences.begin("hewa-worker", true))
  {
    worker_age_years = preferences.getUChar("age", HEWA_WORKER_AGE_YEARS);
    preferences.end();
  }

  randomSeed(esp_random());
  current_boot_id = esp_random();
  if (current_boot_id == 0) current_boot_id = 1;
}

bool init_wearable_radio()
{
  if (wearable_radio_ready) return true;

  // Nao chame esp_now_deinit() antes de esp_now_init(): no core ESP32 3.3.11
  // isso pode acessar uma estrutura nula e causar LoadProhibited no primeiro boot.
  // As falhas posteriores a esp_now_init() ja fazem a desinicializacao localmente.
  (void)esp_wifi_stop();
  (void)esp_wifi_deinit();

  if (!start_esp_now_radio() ||
      !select_esp_now_channel(HEWA_ESPNOW_FIRST_CHANNEL))
    return false;

  if (esp_now_init() != ESP_OK)
  {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao inicializar ESP-NOW.");
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    return false;
  }

  esp_now_register_send_cb(reinterpret_cast<esp_now_send_cb_t>(on_data_sent));
  esp_now_register_recv_cb(reinterpret_cast<esp_now_recv_cb_t>(on_data_recv));

  esp_now_peer_info_t broadcast_peer = {};
  memcpy(broadcast_peer.peer_addr, esp_now_broadcast_mac, sizeof(esp_now_broadcast_mac));
  // Canal zero faz o peer acompanhar o canal atual do radio.
  broadcast_peer.channel = 0;
  broadcast_peer.ifidx = WIFI_IF_STA;
  broadcast_peer.encrypt = false;

  if (esp_now_add_peer(&broadcast_peer) != ESP_OK)
  {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao preparar a busca por gateways.");
    esp_now_deinit();
    (void)esp_wifi_stop();
    (void)esp_wifi_deinit();
    return false;
  }

  wearable_radio_ready = true;
  HEWA_LOG_FULL("[SETUP] Wearable pronto. Busca automatica por gateway iniciada.");
  return true;
}

uint32_t now()
{
  return millis();
}

void log_message(const char *message)
{
  Serial.println(message);
}

void hewa_log_printf(const char *format, ...)
{
  va_list arguments;
  va_start(arguments, format);
  Serial.vprintf(format, arguments);
  va_end(arguments);
}

bool is_time_synced()
{
  return clock_synced;
}

bool is_gateway_connected()
{
  return gateway_connected;
}

void request_time_sync()
{
  // Envia uma busca geral em cada canal, sem procurar redes Wi-Fi.
  if (!select_esp_now_channel(next_search_channel))
    return;

  TimeSyncPacket req;
  req.type = HEWA_MSG_TYPE_SYNC_REQ;
  req.epoch_time = 0;

  (void)esp_now_send(esp_now_broadcast_mac, (uint8_t *)&req, sizeof(req));

  next_search_channel =
      next_search_channel >= HEWA_ESPNOW_LAST_CHANNEL
          ? HEWA_ESPNOW_FIRST_CHANNEL
          : next_search_channel + 1;
}

void reset_gateway_connection()
{
  gateway_connected = false;
  ack_received = false;
  ack_accepted = false;
  ack_sequence = 0;
  next_search_channel = HEWA_ESPNOW_FIRST_CHANNEL;
  HEWA_LOG_PRODUCTION("[SYNC] Gateway indisponivel. Nova busca iniciada.");
}

void get_timestamp_iso(char *buffer, size_t buffer_size)
{
  if (buffer_size == 0)
    return;

  // Nao use getLocalTime() aqui: antes do sincronismo ele pode bloquear o loop
  // por varios segundos e impedir o processamento continuo dos sensores.
  if (!clock_synced)
  {
    strncpy(buffer, "sem-sincronizacao", buffer_size - 1);
    buffer[buffer_size - 1] = '\0';
    return;
  }

  time_t current_time;
  time(&current_time);
  struct tm timeinfo;
  gmtime_r(&current_time, &timeinfo);
  strftime(buffer, buffer_size, "%Y-%m-%dT%H:%M:%SZ", &timeinfo);
}

void mark_telemetry_collection(TelemetriaPacket *pkt)
{
  if (pkt == NULL) return;
  pkt->coleta_uptime_ms = millis();
  pkt->coleta_boot_id = current_boot_id;
}

void prepare_telemetry_for_send(TelemetriaPacket *pkt)
{
  if (pkt == NULL)
    return;

  bool corrected = false;
  if (pkt->frequencia_cardiaca != 0 &&
      (pkt->frequencia_cardiaca < HEWA_MAX30102_MIN_VALID_BPM ||
       pkt->frequencia_cardiaca > HEWA_MAX30102_MAX_VALID_BPM))
  {
    pkt->frequencia_cardiaca = 0;
    pkt->validity_flags &= ~HEWA_VALID_HEART_RATE;
    corrected = true;
  }
  if (!isfinite(pkt->temperatura_corporal) ||
      (pkt->temperatura_corporal != 0.0f &&
       (pkt->temperatura_corporal < HEWA_MAX30205_MIN_VALID_TEMPERATURE_C ||
        pkt->temperatura_corporal > HEWA_MAX30205_MAX_VALID_TEMPERATURE_C)))
  {
    pkt->temperatura_corporal = 0.0f;
    pkt->validity_flags &= ~(HEWA_VALID_SKIN_TEMPERATURE | HEWA_VALID_PHYSIOLOGICAL_RISK);
    corrected = true;
  }
  if (!isfinite(pkt->temperatura_ambiente) ||
      pkt->temperatura_ambiente < HEWA_BME280_MIN_TEMPERATURE_C ||
      pkt->temperatura_ambiente > HEWA_BME280_MAX_TEMPERATURE_C)
  {
    pkt->temperatura_ambiente = 0.0f;
    pkt->validity_flags &= ~HEWA_VALID_ENVIRONMENT;
    corrected = true;
  }
  if (!isfinite(pkt->umidade_relativa) ||
      pkt->umidade_relativa < HEWA_BME280_MIN_HUMIDITY_PERCENT)
  {
    pkt->umidade_relativa = 0.0f;
    pkt->validity_flags &= ~HEWA_VALID_ENVIRONMENT;
    corrected = true;
  }
  else if (pkt->umidade_relativa > HEWA_BME280_MAX_PAYLOAD_HUMIDITY_PERCENT)
  {
    pkt->umidade_relativa = HEWA_BME280_MAX_PAYLOAD_HUMIDITY_PERCENT;
    corrected = true;
  }

  if (corrected)
  {
    // O nivel foi calculado no instante da coleta usando janelas e linha de base.
    // Nao e possivel recalcula-lo aqui apenas com uma amostra antiga.
    HEWA_LOG_PRODUCTIONF(
      "[FILA] Pacote #%lu continha dados de sensores invalidos e foi saneado antes do envio.\n",
      (unsigned long)pkt->sequencia
    );
  }

  if (strcmp(pkt->timestamp_coleta, "sem-sincronizacao") != 0)
    return;

  time_t collection_time;
  time(&collection_time);

  // No mesmo boot, recupera o instante original pelo tempo decorrido.
  // Sem RTC, pacotes restaurados de outro boot usam o primeiro horario valido.
  if (pkt->coleta_boot_id == current_boot_id)
  {
    const uint32_t age_seconds = (millis() - pkt->coleta_uptime_ms) / 1000;
    collection_time -= age_seconds;
  }

  struct tm timeinfo;
  gmtime_r(&collection_time, &timeinfo);
  strftime(
    pkt->timestamp_coleta,
    sizeof(pkt->timestamp_coleta),
    "%Y-%m-%dT%H:%M:%SZ",
    &timeinfo
  );
}

void log_telemetry(const TelemetriaPacket *pkt)
{
  HEWA_LOG_FULL("---------------------------------------------");
  HEWA_LOG_FULLF(
      "[TELEMETRIA #%lu] Pacote pronto para o gateway:\n",
      (unsigned long)pkt->sequencia
  );
  HEWA_LOG_FULLF(
      "  sequencia: %lu\n"
      "  mac_address: %s\n"
      "  timestamp_coleta: %s\n"
      "  coleta_uptime_ms: %lu\n"
      "  coleta_boot_id: %lu\n"
      "  nivel_alerta: %d\n"
      "  status_alerta: %s\n"
      "  frequencia_cardiaca: %d\n"
      "  temperatura_contato: %.1f C\n"
      "  temperatura_ambiente: %.1f\n"
      "  umidade_relativa: %.1f\n"
      "  validade: FC=%s | contato=%s | ambiente=%s | pseudo-PSI=%s\n"
      "  tentativas: %d\n"
      "  recuperado: %s\n",
      (unsigned long)pkt->sequencia,
      pkt->mac_address[0] != '\0' ? pkt->mac_address : "(preenchido pelo gateway)",
      pkt->timestamp_coleta,
      (unsigned long)pkt->coleta_uptime_ms,
      (unsigned long)pkt->coleta_boot_id,
      (int)pkt->nivel_alerta,
      pkt->status_alerta,
      (int)pkt->frequencia_cardiaca,
      pkt->temperatura_corporal,
      pkt->temperatura_ambiente,
      pkt->umidade_relativa,
      (pkt->validity_flags & HEWA_VALID_HEART_RATE) != 0 ? "valida" : "invalida",
      (pkt->validity_flags & HEWA_VALID_SKIN_TEMPERATURE) != 0 ? "valida" : "invalida",
      (pkt->validity_flags & HEWA_VALID_ENVIRONMENT) != 0 ? "valido" : "invalido",
      (pkt->validity_flags & HEWA_VALID_PHYSIOLOGICAL_RISK) != 0 ? "disponivel" : "indisponivel",
      (int)pkt->tentativas,
      pkt->recuperado ? "true" : "false");
}

bool send_telemetry(const TelemetriaPacket *pkt)
{
  if (!gateway_connected)
    return false;

  HEWA_LOG_FULLF("[ESP-NOW] Enviando pacote #%lu para o Gateway...\n", (unsigned long)pkt->sequencia);

  return esp_now_send(gateway_mac, (const uint8_t *)pkt, sizeof(*pkt)) == ESP_OK;
}

void reset_telemetry_ack()
{
  ack_received = false;
  ack_accepted = false;
  ack_sequence = 0;
}

bool telemetry_ack_received(uint32_t sequence)
{
  return ack_received && ack_accepted && ack_sequence == sequence;
}

bool telemetry_ack_rejected(uint32_t sequence)
{
  return ack_received && !ack_accepted && ack_sequence == sequence;
}

uint8_t get_worker_age_years()
{
  if (worker_age_needs_persistence)
  {
    const uint8_t age_to_store = worker_age_years;
    Preferences preferences;
    if (preferences.begin("hewa-worker", false))
    {
      preferences.putUChar("age", age_to_store);
      preferences.end();
      worker_age_needs_persistence = false;
    }
  }
  return worker_age_years;
}
