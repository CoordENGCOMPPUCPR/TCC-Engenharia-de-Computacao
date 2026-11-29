#pragma once

#include "hewa_risk.h"

typedef struct {
  uint8_t step;
  uint8_t source;
  uint8_t remaining_sources;
  uint32_t random_state;
} HewaDemoState;

static inline uint32_t hewa_demo_random(HewaDemoState *state) {
  uint32_t value = state->random_state;
  value ^= value << 13;
  value ^= value >> 17;
  value ^= value << 5;
  return state->random_state = value;
}

static inline const char *hewa_demo_source_name(uint8_t source) {
  return source == 0 ? "Heat Index" : source == 1 ? "pseudo-PSI" : "FC sustentada";
}

// Conta coletas novas, nunca ACKs ou reenvios da fila persistente.
static inline bool hewa_demo_next(HewaDemoState *state, const HewaRiskConfig *real_config,
  uint32_t seed, HewaRiskInput *input, HewaRiskResult *result) {
  const uint8_t step = state->step;
  state->step = (step + 1) % 16;
  if (step != 6 && step != 7 && step != 14 && step != 15) return false;
  if (state->random_state == 0) state->random_state = seed != 0 ? seed : 1;
  if (step == 6 || step == 14) {
    // Sem reposicao: os tres criterios aparecem a cada tres blocos sorteados.
    if (state->remaining_sources == 0) state->remaining_sources = 7;
    uint8_t candidates[3];
    uint8_t count = 0;
    for (uint8_t source = 0; source < 3; source++) {
      if ((state->remaining_sources & (1U << source)) != 0) candidates[count++] = source;
    }
    state->source = candidates[hewa_demo_random(state) % count];
    state->remaining_sources &= ~(1U << state->source);
  }
  const bool critical = step >= 14;
  HewaRiskConfig config = *real_config;
  // Idade ficticia de 30 anos somente quando a demonstracao de FC nao tem idade.
  config.worker_age_years = state->source == 2
    ? (real_config->worker_age_years > 0 && real_config->worker_age_years < 120
      ? real_config->worker_age_years : 30) : 0;
  config.required_window_samples = 3;
  const uint32_t real_now_ms = input->now_ms;
  *input = {};
  input->now_ms = 100000;
  input->heart_rate_bpm = 70;
  input->skin_temperature_c = 34.0f;
  input->ambient_temperature_c = 20.0f;
  input->relative_humidity_percent = 50.0f;
  input->heart_rate_valid = true;
  input->skin_temperature_valid = true;
  input->environment_valid = true;
  if (state->source == 0) {
    input->ambient_temperature_c = critical ? 35.0f : 30.0f;
    input->relative_humidity_percent = critical ? 70.0f : 50.0f;
  } else if (state->source == 1) {
    input->skin_temperature_c = critical ? 39.0f : 37.0f;
    input->heart_rate_bpm = critical ? 140 : 100;
  } else {
    input->heart_rate_bpm = 180 - config.worker_age_years + 10;
  }
  // Historico ficticio adaptado, isolado do estado de risco dos sensores reais.
  HewaRiskState simulated_state = {};
  hewa_risk_init(&simulated_state);
  simulated_state.physiological_contact_active = true;
  simulated_state.physiological_baseline_ready = true;
  simulated_state.baseline_skin_temperature_c = 34.0f;
  simulated_state.baseline_heart_rate_bpm = state->source == 2 ? input->heart_rate_bpm : 70;
  for (uint8_t i = 0; i < config.required_window_samples; i++) {
    hewa_risk_push_heart_rate(&simulated_state, input->heart_rate_bpm);
    hewa_risk_push_paired_sample(&simulated_state, input->skin_temperature_c, input->heart_rate_bpm);
  }
  const uint8_t windows = state->source == 2 && critical ? config.heart_rate_critical_windows : 1;
  for (uint8_t i = 0; i < windows; i++) {
    *result = hewa_risk_update(&simulated_state, &config, input);
    input->now_ms += config.heart_rate_window_ms;
  }
  input->now_ms = real_now_ms;
  return true;
}
