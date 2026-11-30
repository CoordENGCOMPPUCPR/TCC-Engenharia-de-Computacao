#include <Arduino.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_err.h>
#include <esp_idf_version.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <stdarg.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

#include "config.h"
#include "../../common/hal.h"
#include "../../common/hewa_log.h"
#include "../../common/hewa_protocol.h"

// Fila circular recebida dos wearables.
static TelemetriaPacket queue_buffer[HEWA_GATEWAY_QUEUE_SIZE];
static int queue_start = 0;
static int queue_end = 0;
static int queue_count = 0;
static portMUX_TYPE queue_mux = portMUX_INITIALIZER_UNLOCKED;
static String gateway_secret;
static uint32_t last_queue_full_log_ms = 0;
static String serial_command_buffer;
static String pending_wifi_ssid;
static bool gateway_esp_now_ready = false;
static bool wifi_connection_in_progress = false;
static bool wifi_connection_attempt_failed = false;
static uint32_t wifi_connection_started_ms = 0;

typedef enum {
  WIFI_SERIAL_WAIT_COMMAND = 0,
  WIFI_SERIAL_WAIT_SSID,
  WIFI_SERIAL_WAIT_PASSWORD,
} WifiSerialPhase;

static WifiSerialPhase wifi_serial_phase = WIFI_SERIAL_WAIT_COMMAND;

typedef struct {
  uint8_t mac[6];
  uint32_t sequence;
  bool used;
} RecentPacket;

static RecentPacket recent_packets[HEWA_GATEWAY_DEDUP_SIZE] = {};
static int recent_packet_index = 0;

static bool load_wifi_credentials(String *ssid, String *password) {
  if (ssid == NULL || password == NULL) return false;

  Preferences preferences;
  if (!preferences.begin(HEWA_WIFI_NVS_NAMESPACE, true)) return false;

  *ssid = preferences.getString("ssid", "");
  *password = preferences.getString("password", "");
  preferences.end();
  return ssid->length() > 0;
}

static bool store_wifi_credentials(const String &ssid, const String &password) {
  Preferences preferences;
  if (!preferences.begin(HEWA_WIFI_NVS_NAMESPACE, false)) return false;

  const size_t saved_ssid_length = preferences.putString("ssid", ssid);
  preferences.putString("password", password);
  preferences.end();
  return saved_ssid_length > 0;
}

static void clear_wifi_credentials() {
  Preferences preferences;
  if (preferences.begin(HEWA_WIFI_NVS_NAMESPACE, false)) {
    preferences.clear();
    preferences.end();
  }

  wifi_connection_in_progress = false;
  WiFi.disconnect();
  Serial.println("[WiFi] Credenciais removidas. O gateway_secret foi preservado.");
}

static void print_wifi_status() {
  String saved_ssid;
  String saved_password;
  const bool has_saved_credentials = load_wifi_credentials(&saved_ssid, &saved_password);

  Serial.println();
  Serial.println("+----------------------------------------------+");
  Serial.println("| STATUS DO WI-FI                              |");
  Serial.println("+----------------------------------------------+");
  Serial.printf("  Credencial salva: %s\n", has_saved_credentials ? "sim" : "nao");
  if (has_saved_credentials) Serial.printf("  SSID salvo: %s\n", saved_ssid.c_str());
  Serial.printf(
    "  Conexao: %s\n",
    WiFi.status() == WL_CONNECTED
      ? "conectado"
      : (wifi_connection_in_progress ? "conectando" : "desconectado")
  );
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("  SSID atual: %s\n", WiFi.SSID().c_str());
    Serial.printf("  IP: %s\n", WiFi.localIP().toString().c_str());
    Serial.printf("  Sinal: %d dBm\n", WiFi.RSSI());
  }
  Serial.println("+----------------------------------------------+");
}

void gateway_print_wifi_help() {
  Serial.println();
  Serial.println("[WiFi] Comandos disponiveis no Monitor Serial (115200):");
  Serial.println("  wifi configurar  - informa e salva uma nova rede");
  Serial.println("  wifi conectar    - tenta novamente a rede salva");
  Serial.println("  wifi status      - mostra conexao, SSID e IP");
  Serial.println("  wifi limpar      - remove somente SSID e senha");
  Serial.println("  wifi ajuda       - mostra estes comandos");
  Serial.println();
}

static bool connect_wifi(const String &ssid, const String &password) {
  if (ssid.length() == 0) {
    Serial.println("[WiFi] Nenhum SSID configurado.");
    return false;
  }

  WiFi.disconnect();
  Serial.printf("[WiFi] Conectando em '%s'...\n", ssid.c_str());
  WiFi.begin(ssid.c_str(), password.c_str());
  wifi_connection_started_ms = millis();
  wifi_connection_in_progress = true;
  wifi_connection_attempt_failed = false;
  return true;
}

bool gateway_connect_saved_wifi() {
  String ssid;
  String password;
  if (!load_wifi_credentials(&ssid, &password)) {
    Serial.println("[WiFi] Nenhuma rede salva na NVS.");
    return false;
  }

  return connect_wifi(ssid, password);
}

static bool handle_serial_line(String command) {
  if (wifi_serial_phase == WIFI_SERIAL_WAIT_SSID) {
    command.trim();
    if (command.length() == 0 || command.length() > HEWA_WIFI_MAX_SSID_LENGTH) {
      Serial.println("[WiFi] SSID invalido. Digite novamente:");
      Serial.print("SSID: ");
      return false;
    }

    pending_wifi_ssid = command;
    wifi_serial_phase = WIFI_SERIAL_WAIT_PASSWORD;
    Serial.print("Senha (vazia para rede aberta): ");
    return false;
  }

  if (wifi_serial_phase == WIFI_SERIAL_WAIT_PASSWORD) {
    if (command.length() > HEWA_WIFI_MAX_PASSWORD_LENGTH) {
      Serial.println("[WiFi] Senha muito longa. Digite novamente:");
      Serial.print("Senha: ");
      return false;
    }

    wifi_serial_phase = WIFI_SERIAL_WAIT_COMMAND;
    if (!store_wifi_credentials(pending_wifi_ssid, command)) {
      pending_wifi_ssid = "";
      Serial.println("[WiFi] Falha ao salvar as credenciais na NVS.");
      return false;
    }

    const String ssid = pending_wifi_ssid;
    pending_wifi_ssid = "";
    Serial.println("[WiFi] Credenciais salvas na NVS.");
    return connect_wifi(ssid, command);
  }

  command.trim();
  command.toLowerCase();
  if (command.length() == 0) return WiFi.status() == WL_CONNECTED;

  if (command == "wifi configurar") {
    wifi_connection_in_progress = false;
    WiFi.disconnect();
    pending_wifi_ssid = "";
    wifi_serial_phase = WIFI_SERIAL_WAIT_SSID;
    Serial.println("[WiFi] Configuracao iniciada. A senha nao sera exibida nos logs.");
    Serial.print("SSID: ");
    return false;
  }
  if (command == "wifi conectar") return gateway_connect_saved_wifi();
  if (command == "wifi status") {
    print_wifi_status();
    return WiFi.status() == WL_CONNECTED;
  }
  if (command == "wifi limpar") {
    clear_wifi_credentials();
    return false;
  }
  if (command == "wifi ajuda" || command == "ajuda" || command == "help") {
    gateway_print_wifi_help();
    return WiFi.status() == WL_CONNECTED;
  }

  Serial.printf("[SERIAL] Comando desconhecido: %s\n", command.c_str());
  gateway_print_wifi_help();
  return WiFi.status() == WL_CONNECTED;
}

void service_gateway_serial() {
  while (Serial.available() > 0) {
    const char character = (char)Serial.read();
    if (character == '\r') continue;
    if (character == '\n') {
      const String command = serial_command_buffer;
      serial_command_buffer = "";
      handle_serial_line(command);
      continue;
    }
    if (serial_command_buffer.length() < HEWA_WIFI_MAX_SERIAL_LINE_LENGTH) {
      serial_command_buffer += character;
    }
  }
}

bool gateway_wifi_connected() {
  return WiFi.status() == WL_CONNECTED;
}

bool gateway_wifi_connection_failed() {
  const bool failed = wifi_connection_attempt_failed;
  wifi_connection_attempt_failed = false;
  return failed;
}

void gateway_service_wifi_connection() {
  if (!wifi_connection_in_progress) return;

  if (gateway_wifi_connected()) {
    wifi_connection_in_progress = false;
    Serial.printf("[WiFi] Conectado. IP: %s\n", WiFi.localIP().toString().c_str());
    return;
  }

  if (millis() - wifi_connection_started_ms >= HEWA_WIFI_CONNECT_TIMEOUT_MS) {
    wifi_connection_in_progress = false;
    wifi_connection_attempt_failed = true;
    Serial.printf("[WiFi] Nao foi possivel conectar (status %d).\n", WiFi.status());
    gateway_print_wifi_help();
  }
}

static String get_activation_url() {
  String activation_url = HEWA_API_URL;
  const int route_position = activation_url.indexOf("/api/telemetria");

  if (route_position >= 0) {
    activation_url.remove(route_position);
  }

  return activation_url + "/api/gateways/activate";
}

static bool load_gateway_secret() {
  Preferences preferences;
  if (!preferences.begin("hewa", true)) {
    return false;
  }

  gateway_secret = preferences.getString("gateway_secret", "");
  preferences.end();
  return gateway_secret.length() > 0;
}

static bool store_gateway_secret(const String &secret) {
  Preferences preferences;
  if (!preferences.begin("hewa", false)) {
    return false;
  }

  const size_t saved_length = preferences.putString("gateway_secret", secret);
  preferences.end();

  if (saved_length == 0) {
    return false;
  }

  gateway_secret = secret;
  return true;
}

static void clear_gateway_secret() {
  Preferences preferences;
  if (preferences.begin("hewa", false)) {
    preferences.remove("gateway_secret");
    preferences.end();
  }
  gateway_secret = "";
}

HewaActivationResult gateway_activate() {
  if (!gateway_wifi_connected()) return HEWA_ACTIVATION_RETRYABLE_ERROR;

  HTTPClient http;
  http.begin(get_activation_url());
  http.setConnectTimeout(HEWA_HTTP_CONNECT_TIMEOUT_MS);
  http.setTimeout(HEWA_HTTP_RESPONSE_TIMEOUT_MS);
  http.addHeader("X-Gateway-MAC", WiFi.macAddress());

  HEWA_LOG_FULL("[ATIVACAO] Buscando credencial do gateway...");
  const int http_code = http.POST("");

  if (http_code == 202) {
    HEWA_LOG_FULL("[ATIVACAO] Gateway detectado. Aguardando vinculo no dashboard.");
    http.end();
    return HEWA_ACTIVATION_PENDING;
  }

  if (http_code != 200) {
    const String response = http.getString();
    HEWA_LOG_PRODUCTIONF("[ATIVACAO] Falha ao consultar cadastro (%d): %s\n", http_code, response.c_str());
    http.end();
    if (http_code == 403 || http_code == 409) return HEWA_ACTIVATION_FATAL_ERROR;
    return HEWA_ACTIVATION_RETRYABLE_ERROR;
  }

  String received_secret = http.getString();
  received_secret.trim();
  http.end();

  if (received_secret.length() == 0 || !store_gateway_secret(received_secret)) {
    HEWA_LOG_PRODUCTION("[ATIVACAO] Nao foi possivel guardar a credencial.");
    return HEWA_ACTIVATION_FATAL_ERROR;
  }

  HEWA_LOG_FULL("[ATIVACAO] Gateway ativado e credencial salva na memoria.");
  return HEWA_ACTIVATION_SUCCESS;
}

bool gateway_has_secret() {
  return load_gateway_secret();
}

HewaHttpResult send_gateway_heartbeat_http() {
  if (!gateway_wifi_connected()) return HEWA_HTTP_RETRYABLE_ERROR;

  String heartbeat_url = get_activation_url();
  heartbeat_url.replace("/activate", "/heartbeat");
  HTTPClient http;
  http.begin(heartbeat_url);
  http.setConnectTimeout(HEWA_HTTP_CONNECT_TIMEOUT_MS);
  http.setTimeout(HEWA_HTTP_RESPONSE_TIMEOUT_MS);
  http.addHeader("Authorization", String("Bearer ") + gateway_secret);
  http.addHeader("X-Gateway-MAC", WiFi.macAddress());
  const int http_code = http.POST("");
  http.end();

  if (http_code == 204) {
    HEWA_LOG_FULL("[HEARTBEAT] Presenca confirmada pela API.");
    return HEWA_HTTP_SUCCESS;
  }
  HEWA_LOG_PRODUCTIONF("[HEARTBEAT] Falha ao registrar presenca (%d).\n", http_code);
  if (http_code == 401) {
    clear_gateway_secret();
    return HEWA_HTTP_AUTH_ERROR;
  }
  return http_code == 403 ? HEWA_HTTP_PERMANENT_ERROR : HEWA_HTTP_RETRYABLE_ERROR;
}

static void format_mac_address(const uint8_t *mac, char *buffer, size_t buffer_size) {
  snprintf(
    buffer,
    buffer_size,
    "%02X:%02X:%02X:%02X:%02X:%02X",
    mac[0],
    mac[1],
    mac[2],
    mac[3],
    mac[4],
    mac[5]
  );
}

static bool enqueue_packet(const TelemetriaPacket *pkt) {
  portENTER_CRITICAL(&queue_mux);

  if (queue_count >= HEWA_GATEWAY_QUEUE_SIZE) {
    portEXIT_CRITICAL(&queue_mux);
    const uint32_t current_ms = millis();
    if (last_queue_full_log_ms == 0 || current_ms - last_queue_full_log_ms >= 2000) {
      last_queue_full_log_ms = current_ms;
      HEWA_LOG_PRODUCTION("[FILA] Gateway ocupado: fila cheia. Pacote mantido no wearable.");
    }
    return false;
  }

  queue_buffer[queue_end] = *pkt;
  queue_end = (queue_end + 1) % HEWA_GATEWAY_QUEUE_SIZE;
  queue_count++;

  portEXIT_CRITICAL(&queue_mux);
  return true;
}

static bool was_packet_accepted(const uint8_t *mac, uint32_t sequence) {
  for (int i = 0; i < HEWA_GATEWAY_DEDUP_SIZE; i++) {
    if (recent_packets[i].used &&
        recent_packets[i].sequence == sequence &&
        memcmp(recent_packets[i].mac, mac, sizeof(recent_packets[i].mac)) == 0) {
      return true;
    }
  }
  return false;
}

static void remember_accepted_packet(const uint8_t *mac, uint32_t sequence) {
  RecentPacket *recent = &recent_packets[recent_packet_index];
  memcpy(recent->mac, mac, sizeof(recent->mac));
  recent->sequence = sequence;
  recent->used = true;
  recent_packet_index = (recent_packet_index + 1) % HEWA_GATEWAY_DEDUP_SIZE;
}

static void ensure_esp_now_peer(const uint8_t *mac) {
  if (esp_now_is_peer_exist(mac)) return;

  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, mac, 6);
  peer.channel = 0;
  peer.ifidx = WIFI_IF_STA;
  peer.encrypt = false;
  esp_now_add_peer(&peer);
}

static bool parse_mac_address(const char *value, uint8_t *mac) {
  if (value == NULL || mac == NULL) return false;

  unsigned int bytes[6];
  if (sscanf(
        value,
        "%02x:%02x:%02x:%02x:%02x:%02x",
        &bytes[0],
        &bytes[1],
        &bytes[2],
        &bytes[3],
        &bytes[4],
        &bytes[5]
      ) != 6) {
    return false;
  }

  for (uint8_t i = 0; i < 6; i++) mac[i] = (uint8_t)bytes[i];
  return true;
}

static void send_worker_config(const char *wearable_mac, uint8_t worker_age_years) {
  if (worker_age_years == 0 || worker_age_years >= 120) return;

  uint8_t mac[6];
  if (!parse_mac_address(wearable_mac, mac)) {
    HEWA_LOG_PRODUCTION("[CONFIG] Nao foi possivel interpretar o MAC do wearable.");
    return;
  }

  ensure_esp_now_peer(mac);

  WorkerConfigPacket config = {};
  config.type = HEWA_MSG_TYPE_WORKER_CONFIG;
  config.worker_age_years = worker_age_years;

  const esp_err_t result = esp_now_send(mac, (const uint8_t *)&config, sizeof(config));
  if (result != ESP_OK) {
    HEWA_LOG_PRODUCTIONF("[CONFIG] Falha ao enviar idade ao wearable: %s.\n", esp_err_to_name(result));
  }
}

static void send_telemetry_ack(const uint8_t *mac, uint32_t sequence, bool accepted) {
  ensure_esp_now_peer(mac);

  TelemetryAckPacket ack;
  ack.type = HEWA_MSG_TYPE_TELEMETRY_ACK;
  ack.sequencia = sequence;
  ack.aceito = accepted;

  const esp_err_t result = esp_now_send(mac, (const uint8_t *)&ack, sizeof(ack));
  HEWA_LOG_ACKF(
    "[ACK] Pacote #%lu: %s (%s).\n",
    (unsigned long)sequence,
    accepted ? "aceito" : "gateway ocupado",
    result == ESP_OK ? "confirmacao iniciada" : esp_err_to_name(result)
  );
}

static void send_time_response(const uint8_t *mac) {
  // O gateway fornece ao wearable o horario obtido por NTP.
  ensure_esp_now_peer(mac);

  TimeSyncPacket res;
  res.type = HEWA_MSG_TYPE_SYNC_RES;

  time_t current_time;
  time(&current_time);
  res.epoch_time = (uint32_t)current_time;

  const esp_err_t result = esp_now_send(mac, (uint8_t *)&res, sizeof(res));
  HEWA_LOG_FULLF(
    "[SYNC] Respondendo horario Epoch: %lu (%s)\n",
    (unsigned long)res.epoch_time,
    result == ESP_OK ? "envio iniciado" : esp_err_to_name(result)
  );
}

static void on_data_sent(const uint8_t *mac_addr, esp_now_send_status_t status) {
  (void)mac_addr;
  (void)status;
}

#if ESP_IDF_VERSION >= ESP_IDF_VERSION_VAL(5, 0, 0)
static void on_data_recv(const esp_now_recv_info_t *info, const uint8_t *incoming_data, int len) {
  const uint8_t *mac = info->src_addr;
#else
static void on_data_recv(const uint8_t *mac, const uint8_t *incoming_data, int len) {
#endif
  if (len == sizeof(TimeSyncPacket)) {
    TimeSyncPacket req;
    memcpy(&req, incoming_data, sizeof(req));

    if (req.type == HEWA_MSG_TYPE_SYNC_REQ) {
      HEWA_LOG_FULLF(
        "[SYNC] MAC %02X:%02X:%02X:%02X:%02X:%02X pediu horario.\n",
        mac[0],
        mac[1],
        mac[2],
        mac[3],
        mac[4],
        mac[5]
      );
      send_time_response(mac);
    }

    return;
  }

  if (len == sizeof(TelemetriaPacket)) {
    TelemetriaPacket pkt;
    memcpy(&pkt, incoming_data, sizeof(pkt));

    if (pkt.sequencia == 0) {
      HEWA_LOG_PRODUCTION("[ESP-NOW] Pacote de telemetria invalido: sequencia zero.");
      return;
    }

    if (was_packet_accepted(mac, pkt.sequencia)) {
      HEWA_LOG_FULLF(
        "[ESP-NOW] Pacote #%lu repetido; reenviando ACK sem duplicar a fila.\n",
        (unsigned long)pkt.sequencia
      );
      send_telemetry_ack(mac, pkt.sequencia, true);
      return;
    }

    // O MAC confiavel e o endereco fisico informado pelo proprio ESP-NOW.
    format_mac_address(mac, pkt.mac_address, sizeof(pkt.mac_address));

    HEWA_LOG_FULLF(
      "[ESP-NOW] Pacote #%lu recebido de %02X:%02X:%02X:%02X:%02X:%02X\n",
      (unsigned long)pkt.sequencia,
      mac[0],
      mac[1],
      mac[2],
      mac[3],
      mac[4],
      mac[5]
    );

    if (enqueue_packet(&pkt)) {
      remember_accepted_packet(mac, pkt.sequencia);
      // O wearable so apaga a flash depois desta confirmacao.
      send_telemetry_ack(mac, pkt.sequencia, true);
    } else {
      // NACK explicito aplica backpressure sem fazer o wearable apagar a flash.
      send_telemetry_ack(mac, pkt.sequencia, false);
    }
    return;
  }

  HEWA_LOG_PRODUCTIONF("[ESP-NOW] Tamanho de pacote desconhecido: %d bytes.\n", len);
}

void init_hal() {
  Serial.begin(115200);
#if ARDUINO_USB_CDC_ON_BOOT && ARDUINO_USB_MODE
  // Logs nao podem bloquear HTTP/ACK quando o monitor USB deixa de consumir.
  // Com o buffer cheio, descarta a saida de diagnostico em vez de esperar.
  Serial.setTxTimeoutMs(0);
#endif
#if HEWA_LOG_PROFILE >= HEWA_LOG_PROFILE_FULL
  delay(2000);

  Serial.println();
  Serial.println("+==============================================+");
  Serial.println("| HeWa Gateway - ESP-NOW + HTTP                |");
  Serial.println("+==============================================+");
#endif

  // Somente o gateway se conecta a rede Wi-Fi. SSID e senha ficam na NVS,
  // separados do gateway_secret, e podem ser trocados pelo Monitor Serial.
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
}

void gateway_start_time_sync() {
  HEWA_LOG_FULL("[NTP] Sincronizando horario UTC...");
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
}

bool gateway_time_synced() {
  time_t current_time;
  time(&current_time);
  return current_time >= 1700000000;
}

bool init_gateway_esp_now() {
  if (gateway_esp_now_ready) return true;

  if (!gateway_wifi_connected()) {
    HEWA_LOG_PRODUCTION("[ESP-NOW] Wi-Fi precisa estar conectado antes da inicializacao.");
    return false;
  }

  uint8_t primary_channel = 0;
  wifi_second_chan_t secondary_channel = WIFI_SECOND_CHAN_NONE;
  if (esp_wifi_get_channel(&primary_channel, &secondary_channel) == ESP_OK) {
    HEWA_LOG_FULLF(
      "[ESP-NOW] MAC STA: %s | Canal Wi-Fi: %u\n",
      WiFi.macAddress().c_str(),
      primary_channel
    );
  }

  if (esp_now_init() != ESP_OK) {
    HEWA_LOG_PRODUCTION("[ERRO] Falha ao inicializar ESP-NOW.");
    (void)esp_now_deinit();
    return false;
  }

  esp_now_register_send_cb(reinterpret_cast<esp_now_send_cb_t>(on_data_sent));
  esp_now_register_recv_cb(reinterpret_cast<esp_now_recv_cb_t>(on_data_recv));

  gateway_esp_now_ready = true;
  HEWA_LOG_FULL("[HeWa] Gateway pronto.");
  return true;
}

uint32_t now() {
  return millis();
}

void log_message(const char *message) {
  Serial.println(message);
}

void hewa_log_printf(const char *format, ...) {
  va_list arguments;
  va_start(arguments, format);
  Serial.vprintf(format, arguments);
  va_end(arguments);
}

bool has_pending_telemetry() {
  portENTER_CRITICAL(&queue_mux);
  const bool has_pending = queue_count > 0;
  portEXIT_CRITICAL(&queue_mux);
  return has_pending;
}

bool peek_telemetry(TelemetriaPacket *pkt) {
  portENTER_CRITICAL(&queue_mux);

  if (queue_count <= 0) {
    portEXIT_CRITICAL(&queue_mux);
    return false;
  }

  *pkt = queue_buffer[queue_start];
  portEXIT_CRITICAL(&queue_mux);
  return true;
}

HewaHttpResult send_telemetry_http(const TelemetriaPacket *pkt) {
  if (WiFi.status() != WL_CONNECTED) {
    HEWA_LOG_PRODUCTION("[HTTP] Wi-Fi desconectado.");
    return HEWA_HTTP_RETRYABLE_ERROR;
  }

  char payload[1024];
  // Converte o pacote recebido para o formato esperado pela API.
  hewa_montar_payload_json(pkt, payload, sizeof(payload));

  HEWA_LOG_FULL("---------------------------------------------");
  HEWA_LOG_FULLF(
    "[HTTP #%lu] Enviando para API (tentativa %d)...\n",
    (unsigned long)pkt->sequencia,
    pkt->tentativas + 1
  );

  HTTPClient http;
  http.begin(HEWA_API_URL);
  http.setConnectTimeout(HEWA_HTTP_CONNECT_TIMEOUT_MS);
  http.setTimeout(HEWA_HTTP_RESPONSE_TIMEOUT_MS);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + gateway_secret);
  // Confirma que a chave pertence a esta placa fisica.
  http.addHeader("X-Gateway-MAC", WiFi.macAddress());
  const char *response_headers[] = {"X-Worker-Age"};
  http.collectHeaders(response_headers, 1);

  const int http_code = http.POST(payload);
  HewaHttpResult result = HEWA_HTTP_RETRYABLE_ERROR;

  if (http_code > 0) {
    const String response = http.getString();
    if (http_code == 201 || http_code == 200) {
      HEWA_LOG_FULLF("[HTTP #%lu] OK %d.\n", (unsigned long)pkt->sequencia, http_code);
      const int worker_age_years = http.header("X-Worker-Age").toInt();
      if (worker_age_years > 0 && worker_age_years < 120) {
        send_worker_config(pkt->mac_address, (uint8_t)worker_age_years);
      }
      result = HEWA_HTTP_SUCCESS;
    } else if (http_code == 202) {
      HEWA_LOG_FULLF(
        "[HTTP #%lu] Wearable detectado; aguardando vinculo no dashboard.\n",
        (unsigned long)pkt->sequencia
      );
      result = HEWA_HTTP_SUCCESS;
    } else if (http_code == 401) {
      HEWA_LOG_PRODUCTIONF(
        "[HTTP #%lu] Credencial recusada. Solicitando nova ativacao.\n",
        (unsigned long)pkt->sequencia
      );
      clear_gateway_secret();
      result = HEWA_HTTP_AUTH_ERROR;
    } else {
      HEWA_LOG_PRODUCTIONF(
        "[HTTP #%lu] Erro %d: %s\n",
        (unsigned long)pkt->sequencia,
        http_code,
        response.c_str()
      );
      result =
        (http_code == 400 || http_code == 403 || http_code == 404 ||
         http_code == 409 || http_code == 422)
          ? HEWA_HTTP_PERMANENT_ERROR
          : HEWA_HTTP_RETRYABLE_ERROR;
    }
  } else {
    HEWA_LOG_PRODUCTIONF(
      "[HTTP #%lu] Falha: %s\n",
      (unsigned long)pkt->sequencia,
      http.errorToString(http_code).c_str()
    );
  }

  http.end();
  return result;
}

void remove_current_telemetry() {
  bool removed = false;
  uint32_t sequence = 0;

  portENTER_CRITICAL(&queue_mux);

  if (queue_count > 0) {
    sequence = queue_buffer[queue_start].sequencia;
    queue_start = (queue_start + 1) % HEWA_GATEWAY_QUEUE_SIZE;
    queue_count--;
    removed = true;
  }

  portEXIT_CRITICAL(&queue_mux);

  if (removed) {
    HEWA_LOG_FULLF("[FILA] Pacote #%lu enviado. Espaco liberado.\n", (unsigned long)sequence);
  }
}

void update_current_attempts(int attempts) {
  bool updated = false;
  uint32_t sequence = 0;

  portENTER_CRITICAL(&queue_mux);

  if (queue_count > 0) {
    queue_buffer[queue_start].tentativas = attempts;
    sequence = queue_buffer[queue_start].sequencia;
    updated = true;
  }

  portEXIT_CRITICAL(&queue_mux);

  if (updated) {
    HEWA_LOG_PRODUCTIONF("[FILA] Pacote #%lu falhou. Tentativa %d.\n", (unsigned long)sequence, attempts);
  }
}

void recover_current_packet() {
  bool recovered = false;
  uint32_t sequence = 0;

  portENTER_CRITICAL(&queue_mux);

  if (queue_count > 0) {
    sequence = queue_buffer[queue_start].sequencia;
    queue_buffer[queue_start].recuperado = true;
    recovered = true;
  }

  portEXIT_CRITICAL(&queue_mux);

  if (recovered) {
    HEWA_LOG_PRODUCTIONF(
      "[RECUPERACAO] Pacote #%lu mantido para uma nova tentativa.\n",
      (unsigned long)sequence
    );
  }
}

void print_queue() {
  TelemetriaPacket snapshot[HEWA_GATEWAY_QUEUE_PRINT_LIMIT];

  // Copia rapidamente a fila para nao bloquear o recebimento ESP-NOW.
  portENTER_CRITICAL(&queue_mux);
  const int count_copy = queue_count;
  const int shown_count =
    count_copy < HEWA_GATEWAY_QUEUE_PRINT_LIMIT
      ? count_copy
      : HEWA_GATEWAY_QUEUE_PRINT_LIMIT;
  for (int i = 0; i < shown_count; i++) {
    const int idx = (queue_start + i) % HEWA_GATEWAY_QUEUE_SIZE;
    snapshot[i] = queue_buffer[idx];
  }
  portEXIT_CRITICAL(&queue_mux);

  Serial.println();
  Serial.println("+----+--------+-------------------+-----------+-------------+");
  Serial.printf("| FILA FIFO - %2d pacote(s) pendente(s)                      |\n", count_copy);
  Serial.println("+----+--------+-------------------+-----------+-------------+");
  Serial.println("| #  | Seq    | MAC Address       | Tentativa | Status      |");
  Serial.println("+----+--------+-------------------+-----------+-------------+");

  if (count_copy == 0) {
    Serial.println("|              FILA VAZIA - Todos enviados!                 |");
  } else {
    for (int i = 0; i < shown_count; i++) {
      const TelemetriaPacket pkt = snapshot[i];
      const char *status = i == 0 ? ">> Proximo" : "Aguardando";

      Serial.printf(
        "| %2d | #%-5lu | %-17s |     %d     | %-11s |\n",
        i + 1,
        (unsigned long)pkt.sequencia,
        hewa_mac_preenchido(pkt.mac_address) ? pkt.mac_address : "(VAZIO)",
        pkt.tentativas,
        status
      );
    }
    if (count_copy > shown_count) {
      Serial.printf("|       ... e mais %d pacote(s) aguardando ...               |\n", count_copy - shown_count);
    }
  }

  Serial.println("+----+--------+-------------------+-----------+-------------+");
  Serial.println();
}
