#pragma once

#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>

#include "hewa_types.h"

#define HEWA_RISK_MAX_WINDOW_SAMPLES 12

typedef struct {
  uint8_t worker_age_years;
  uint8_t required_window_samples;
  uint8_t heart_rate_critical_windows;
  uint32_t adaptation_ms;
  uint32_t contact_lost_ms;
  uint32_t heart_rate_window_ms;
  float maximum_skin_range_c;
} HewaRiskConfig;

typedef struct {
  uint32_t now_ms;
  int heart_rate_bpm;
  float skin_temperature_c;
  float ambient_temperature_c;
  float relative_humidity_percent;
  bool heart_rate_valid;
  bool skin_temperature_valid;
  bool environment_valid;
} HewaRiskInput;

typedef struct {
  int level;
  int environment_level;
  int physiological_level;
  int sustained_heart_rate_level;
  float heat_index_c;
  float pseudo_psi;
  float physiological_median_heart_rate_bpm;
  float sustained_median_heart_rate_bpm;
  float median_skin_temperature_c;
  float baseline_heart_rate_bpm;
  float baseline_skin_temperature_c;
  int heart_rate_limit_bpm;
  bool environment_available;
  bool physiological_available;
  bool sustained_heart_rate_available;
  bool physiological_stabilizing;
  bool data_sufficient;
} HewaRiskResult;

typedef struct {
  int heart_rate_samples[HEWA_RISK_MAX_WINDOW_SAMPLES];
  uint8_t heart_rate_sample_count;
  uint8_t heart_rate_sample_index;
  uint32_t last_valid_heart_rate_ms;
  uint32_t last_heart_rate_window_ms;
  uint8_t consecutive_high_heart_rate_windows;
  int sustained_heart_rate_level;
  bool heart_rate_window_evaluated;

  float paired_skin_samples[HEWA_RISK_MAX_WINDOW_SAMPLES];
  int paired_heart_rate_samples[HEWA_RISK_MAX_WINDOW_SAMPLES];
  uint8_t paired_sample_count;
  uint8_t paired_sample_index;
  uint32_t physiological_contact_started_ms;
  uint32_t last_valid_physiological_contact_ms;
  float baseline_skin_temperature_c;
  float baseline_heart_rate_bpm;
  bool physiological_contact_active;
  bool physiological_baseline_ready;
} HewaRiskState;

static inline float hewa_risk_clamp(float value, float minimum, float maximum) {
  if (value < minimum) return minimum;
  if (value > maximum) return maximum;
  return value;
}

static inline int hewa_risk_max_level(int first, int second) {
  return first > second ? first : second;
}

static inline float hewa_risk_median_float(const float *values, uint8_t count) {
  float sorted[HEWA_RISK_MAX_WINDOW_SAMPLES];
  if (count == 0 || count > HEWA_RISK_MAX_WINDOW_SAMPLES) return NAN;

  for (uint8_t i = 0; i < count; i++) sorted[i] = values[i];
  for (uint8_t i = 1; i < count; i++) {
    const float value = sorted[i];
    int8_t position = (int8_t)i - 1;
    while (position >= 0 && sorted[position] > value) {
      sorted[position + 1] = sorted[position];
      position--;
    }
    sorted[position + 1] = value;
  }

  if ((count & 1U) != 0) return sorted[count / 2];
  return (sorted[count / 2 - 1] + sorted[count / 2]) * 0.5f;
}

static inline float hewa_risk_median_int(const int *values, uint8_t count) {
  int sorted[HEWA_RISK_MAX_WINDOW_SAMPLES];
  if (count == 0 || count > HEWA_RISK_MAX_WINDOW_SAMPLES) return NAN;

  for (uint8_t i = 0; i < count; i++) sorted[i] = values[i];
  for (uint8_t i = 1; i < count; i++) {
    const int value = sorted[i];
    int8_t position = (int8_t)i - 1;
    while (position >= 0 && sorted[position] > value) {
      sorted[position + 1] = sorted[position];
      position--;
    }
    sorted[position + 1] = value;
  }

  if ((count & 1U) != 0) return (float)sorted[count / 2];
  return (sorted[count / 2 - 1] + sorted[count / 2]) * 0.5f;
}

static inline float hewa_heat_index_fahrenheit(
  float temperature_f,
  float relative_humidity_percent
) {
  // Triagem de Steadman usada pelo NWS antes da regressao de Rothfusz.
  float heat_index_f = 0.5f * (
    temperature_f + 61.0f +
    (temperature_f - 68.0f) * 1.2f +
    relative_humidity_percent * 0.094f
  );
  heat_index_f = (heat_index_f + temperature_f) * 0.5f;

  if (heat_index_f < 80.0f) return heat_index_f;

  const float temperature_squared = temperature_f * temperature_f;
  const float humidity_squared =
    relative_humidity_percent * relative_humidity_percent;

  heat_index_f =
    -42.379f +
    2.04901523f * temperature_f +
    10.14333127f * relative_humidity_percent -
    0.22475541f * temperature_f * relative_humidity_percent -
    0.00683783f * temperature_squared -
    0.05481717f * humidity_squared +
    0.00122874f * temperature_squared * relative_humidity_percent +
    0.00085282f * temperature_f * humidity_squared -
    0.00000199f * temperature_squared * humidity_squared;

  if (relative_humidity_percent < 13.0f &&
      temperature_f >= 80.0f && temperature_f <= 112.0f) {
    const float adjustment =
      ((13.0f - relative_humidity_percent) * 0.25f) *
      sqrtf((17.0f - fabsf(temperature_f - 95.0f)) / 17.0f);
    heat_index_f -= adjustment;
  } else if (relative_humidity_percent > 85.0f &&
             temperature_f >= 80.0f && temperature_f <= 87.0f) {
    const float adjustment =
      ((relative_humidity_percent - 85.0f) * 0.1f) *
      ((87.0f - temperature_f) * 0.2f);
    heat_index_f += adjustment;
  }

  return heat_index_f;
}

static inline float hewa_heat_index_celsius(
  float ambient_temperature_c,
  float relative_humidity_percent
) {
  const float temperature_f = ambient_temperature_c * 1.8f + 32.0f;
  const float heat_index_f = hewa_heat_index_fahrenheit(
    temperature_f,
    relative_humidity_percent
  );
  return (heat_index_f - 32.0f) / 1.8f;
}

static inline int hewa_heat_index_level(float heat_index_c) {
  // 80 F e 103 F convertidos para Celsius. O valor exibido permanece em C.
  if (heat_index_c >= 39.444444f) return HEWA_ALERT_CRITICAL;
  if (heat_index_c >= 26.666667f) return HEWA_ALERT_ATTENTION;
  return HEWA_ALERT_NORMAL;
}

static inline int hewa_pseudo_psi_level(float pseudo_psi) {
  if (pseudo_psi >= 7.0f) return HEWA_ALERT_CRITICAL;
  if (pseudo_psi >= 3.0f) return HEWA_ALERT_ATTENTION;
  return HEWA_ALERT_NORMAL;
}

static inline void hewa_risk_reset_physiological(HewaRiskState *state) {
  state->paired_sample_count = 0;
  state->paired_sample_index = 0;
  state->physiological_contact_started_ms = 0;
  state->last_valid_physiological_contact_ms = 0;
  state->baseline_skin_temperature_c = 0.0f;
  state->baseline_heart_rate_bpm = 0.0f;
  state->physiological_contact_active = false;
  state->physiological_baseline_ready = false;
}

static inline void hewa_risk_reset_heart_rate(HewaRiskState *state) {
  state->heart_rate_sample_count = 0;
  state->heart_rate_sample_index = 0;
  state->last_valid_heart_rate_ms = 0;
  state->last_heart_rate_window_ms = 0;
  state->consecutive_high_heart_rate_windows = 0;
  state->sustained_heart_rate_level = HEWA_ALERT_NORMAL;
  state->heart_rate_window_evaluated = false;
}

static inline void hewa_risk_init(HewaRiskState *state) {
  if (state == NULL) return;
  memset(state, 0, sizeof(*state));
  state->sustained_heart_rate_level = HEWA_ALERT_NORMAL;
}

static inline void hewa_risk_push_heart_rate(HewaRiskState *state, int heart_rate) {
  state->heart_rate_samples[state->heart_rate_sample_index] = heart_rate;
  state->heart_rate_sample_index =
    (state->heart_rate_sample_index + 1) % HEWA_RISK_MAX_WINDOW_SAMPLES;
  if (state->heart_rate_sample_count < HEWA_RISK_MAX_WINDOW_SAMPLES) {
    state->heart_rate_sample_count++;
  }
}

static inline void hewa_risk_push_paired_sample(
  HewaRiskState *state,
  float skin_temperature_c,
  int heart_rate
) {
  state->paired_skin_samples[state->paired_sample_index] = skin_temperature_c;
  state->paired_heart_rate_samples[state->paired_sample_index] = heart_rate;
  state->paired_sample_index =
    (state->paired_sample_index + 1) % HEWA_RISK_MAX_WINDOW_SAMPLES;
  if (state->paired_sample_count < HEWA_RISK_MAX_WINDOW_SAMPLES) {
    state->paired_sample_count++;
  }
}

static inline float hewa_risk_skin_range(const HewaRiskState *state) {
  if (state->paired_sample_count == 0) return INFINITY;

  float minimum = state->paired_skin_samples[0];
  float maximum = state->paired_skin_samples[0];
  for (uint8_t i = 1; i < state->paired_sample_count; i++) {
    if (state->paired_skin_samples[i] < minimum) minimum = state->paired_skin_samples[i];
    if (state->paired_skin_samples[i] > maximum) maximum = state->paired_skin_samples[i];
  }
  return maximum - minimum;
}

static inline bool hewa_risk_valid_config(const HewaRiskConfig *config) {
  return config != NULL &&
         config->required_window_samples > 0 &&
         config->required_window_samples <= HEWA_RISK_MAX_WINDOW_SAMPLES &&
         config->heart_rate_critical_windows > 0;
}

static inline HewaRiskResult hewa_risk_update(
  HewaRiskState *state,
  const HewaRiskConfig *config,
  const HewaRiskInput *input
) {
  HewaRiskResult result = {};
  result.level = HEWA_ALERT_NORMAL;
  result.environment_level = HEWA_ALERT_NORMAL;
  result.physiological_level = HEWA_ALERT_NORMAL;
  result.sustained_heart_rate_level = HEWA_ALERT_NORMAL;
  result.heat_index_c = NAN;
  result.pseudo_psi = NAN;
  result.physiological_median_heart_rate_bpm = NAN;
  result.sustained_median_heart_rate_bpm = NAN;
  result.median_skin_temperature_c = NAN;
  result.baseline_heart_rate_bpm = NAN;
  result.baseline_skin_temperature_c = NAN;
  result.heart_rate_limit_bpm = 0;

  if (state == NULL || input == NULL || !hewa_risk_valid_config(config)) {
    return result;
  }

  if (input->environment_valid &&
      isfinite(input->ambient_temperature_c) &&
      isfinite(input->relative_humidity_percent) &&
      input->relative_humidity_percent >= 0.0f &&
      input->relative_humidity_percent <= 100.0f) {
    result.heat_index_c = hewa_heat_index_celsius(
      input->ambient_temperature_c,
      input->relative_humidity_percent
    );
    result.environment_level = hewa_heat_index_level(result.heat_index_c);
    result.environment_available = true;
  }

  if (input->heart_rate_valid && input->heart_rate_bpm > 0) {
    hewa_risk_push_heart_rate(state, input->heart_rate_bpm);
    state->last_valid_heart_rate_ms = input->now_ms;
  } else if (state->last_valid_heart_rate_ms != 0 &&
             input->now_ms - state->last_valid_heart_rate_ms > config->contact_lost_ms) {
    hewa_risk_reset_heart_rate(state);
  }

  const bool paired_measurement_valid =
    input->heart_rate_valid && input->heart_rate_bpm > 0 &&
    input->skin_temperature_valid && isfinite(input->skin_temperature_c);

  if (paired_measurement_valid) {
    if (!state->physiological_contact_active) {
      hewa_risk_reset_physiological(state);
      state->physiological_contact_active = true;
      state->physiological_contact_started_ms = input->now_ms;
    }

    state->last_valid_physiological_contact_ms = input->now_ms;
    hewa_risk_push_paired_sample(
      state,
      input->skin_temperature_c,
      input->heart_rate_bpm
    );

    const bool adaptation_complete =
      input->now_ms - state->physiological_contact_started_ms >= config->adaptation_ms;
    const bool window_complete =
      state->paired_sample_count >= config->required_window_samples;
    const bool skin_stable =
      hewa_risk_skin_range(state) <= config->maximum_skin_range_c;

    if (!state->physiological_baseline_ready &&
        adaptation_complete && window_complete && skin_stable) {
      state->baseline_skin_temperature_c = hewa_risk_median_float(
        state->paired_skin_samples,
        state->paired_sample_count
      );
      state->baseline_heart_rate_bpm = hewa_risk_median_int(
        state->paired_heart_rate_samples,
        state->paired_sample_count
      );
      state->physiological_baseline_ready = true;
    }
  } else if (state->physiological_contact_active &&
             input->now_ms - state->last_valid_physiological_contact_ms >
               config->contact_lost_ms) {
    hewa_risk_reset_physiological(state);
  }

  result.physiological_stabilizing =
    state->physiological_contact_active && !state->physiological_baseline_ready;

  if (state->physiological_baseline_ready && paired_measurement_valid &&
      state->paired_sample_count >= config->required_window_samples) {
    result.median_skin_temperature_c = hewa_risk_median_float(
      state->paired_skin_samples,
      state->paired_sample_count
    );
    result.physiological_median_heart_rate_bpm = hewa_risk_median_int(
      state->paired_heart_rate_samples,
      state->paired_sample_count
    );
    result.baseline_skin_temperature_c = state->baseline_skin_temperature_c;
    result.baseline_heart_rate_bpm = state->baseline_heart_rate_bpm;

    const float temperature_denominator =
      39.5f - state->baseline_skin_temperature_c;
    const float heart_rate_denominator =
      180.0f - state->baseline_heart_rate_bpm;

    if (temperature_denominator > 0.0f && heart_rate_denominator > 0.0f) {
      const float temperature_component = hewa_risk_clamp(
        5.0f *
          (result.median_skin_temperature_c - state->baseline_skin_temperature_c) /
          temperature_denominator,
        0.0f,
        5.0f
      );
      const float heart_rate_component = hewa_risk_clamp(
        5.0f *
          (result.physiological_median_heart_rate_bpm -
           state->baseline_heart_rate_bpm) /
          heart_rate_denominator,
        0.0f,
        5.0f
      );

      result.pseudo_psi = temperature_component + heart_rate_component;
      result.physiological_level = hewa_pseudo_psi_level(result.pseudo_psi);
      result.physiological_available = true;
    }
  }

  const bool age_valid =
    config->worker_age_years > 0 && config->worker_age_years < 120;
  const bool heart_rate_window_complete =
    state->heart_rate_sample_count >= config->required_window_samples;

  if (age_valid && heart_rate_window_complete) {
    result.sustained_median_heart_rate_bpm = hewa_risk_median_int(
      state->heart_rate_samples,
      state->heart_rate_sample_count
    );
    result.heart_rate_limit_bpm = 180 - config->worker_age_years;

    const bool evaluate_window =
      !state->heart_rate_window_evaluated ||
      input->now_ms - state->last_heart_rate_window_ms >= config->heart_rate_window_ms;

    if (evaluate_window) {
      state->last_heart_rate_window_ms = input->now_ms;
      state->heart_rate_window_evaluated = true;

      if (result.sustained_median_heart_rate_bpm > result.heart_rate_limit_bpm) {
        if (state->consecutive_high_heart_rate_windows < UINT8_MAX) {
          state->consecutive_high_heart_rate_windows++;
        }
        state->sustained_heart_rate_level =
          state->consecutive_high_heart_rate_windows >=
            config->heart_rate_critical_windows
            ? HEWA_ALERT_CRITICAL
            : HEWA_ALERT_ATTENTION;
      } else {
        state->consecutive_high_heart_rate_windows = 0;
        state->sustained_heart_rate_level = HEWA_ALERT_NORMAL;
      }
    }

    result.sustained_heart_rate_level = state->sustained_heart_rate_level;
    result.sustained_heart_rate_available = state->heart_rate_window_evaluated;
  }

  if (result.environment_available) {
    result.level = hewa_risk_max_level(result.level, result.environment_level);
  }
  if (result.physiological_available) {
    result.level = hewa_risk_max_level(result.level, result.physiological_level);
  }
  if (result.sustained_heart_rate_available) {
    result.level = hewa_risk_max_level(
      result.level,
      result.sustained_heart_rate_level
    );
  }

  result.data_sufficient =
    result.environment_available ||
    result.physiological_available ||
    result.sustained_heart_rate_available;
  return result;
}
