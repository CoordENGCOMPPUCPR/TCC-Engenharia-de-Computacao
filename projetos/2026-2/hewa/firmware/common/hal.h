#pragma once

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#include "hewa_types.h"

void init_hal();
uint32_t now();

// gateway - wifi
void service_gateway_serial();
bool gateway_wifi_connected();
bool gateway_wifi_connection_failed();
void gateway_service_wifi_connection();
bool gateway_connect_saved_wifi();
void gateway_print_wifi_help();

// gateway - sync
bool gateway_has_secret();
HewaActivationResult gateway_activate();
HewaHttpResult send_gateway_heartbeat_http();
void gateway_start_time_sync();
bool gateway_time_synced();
bool init_gateway_esp_now();

// gateway - espnow
bool has_pending_telemetry();
bool peek_telemetry(TelemetriaPacket *pkt);
HewaHttpResult send_telemetry_http(const TelemetriaPacket *pkt);
void remove_current_telemetry();
void update_current_attempts(int attempts);
void recover_current_packet();
void print_queue();

// wearable - espnow
bool init_wearable_radio();
bool is_time_synced();
bool is_gateway_connected();
void request_time_sync();
void reset_gateway_connection();
void get_timestamp_iso(char *buffer, size_t buffer_size);
void mark_telemetry_collection(TelemetriaPacket *pkt);
void prepare_telemetry_for_send(TelemetriaPacket *pkt);
bool send_telemetry(const TelemetriaPacket *pkt);
void reset_telemetry_ack();
bool telemetry_ack_received(uint32_t sequence);
bool telemetry_ack_rejected(uint32_t sequence);
uint8_t get_worker_age_years();

// wearable-sensor
bool init_sensors();
void init_risk_alerts();
void set_risk_alert_level(int level, bool data_sufficient);
void update_risk_alerts();
void update_sensors();
int get_heart_rate();
float get_body_temperature();
float get_ambient_temperature();
float get_humidity();
bool has_valid_heart_rate_measurement();
bool has_valid_body_temperature_measurement();
bool has_valid_environment_measurement();
void log_telemetry(const TelemetriaPacket *pkt);

// wearable - persistent queue
bool init_persistent_telemetry_queue();
uint32_t next_telemetry_sequence();
bool enqueue_persistent_telemetry(const TelemetriaPacket *pkt);
bool has_persistent_telemetry();
bool peek_persistent_telemetry(TelemetriaPacket *pkt);
bool remove_persistent_telemetry();
size_t persistent_telemetry_count();


