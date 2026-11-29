#pragma once

#include <stdint.h>

struct HewaHeartRateConfig {
  uint32_t min_interval_ms;
  uint32_t max_interval_ms;
  uint32_t fresh_ms;
};

struct HewaHeartRateResult {
  int bpm;
  int instantaneous_bpm;
  uint8_t intervals;
};

// Aceita cada intervalo na faixa. A mediana dos ultimos tres reduz picos
// isolados sem rejeitar mudancas sustentadas ou exigir tres intervalos iniciais.
class HewaHeartRateEstimator {
 public:
  explicit HewaHeartRateEstimator(HewaHeartRateConfig config) : config_(config) {}

  void reset() {
    count_ = 0;
    index_ = 0;
    has_peak_ = false;
  }

  void add_peak(uint32_t time_ms) {
    if (!has_peak_) {
      last_peak_ms_ = time_ms;
      has_peak_ = true;
      return;
    }
    const uint32_t interval = time_ms - last_peak_ms_;
    if (interval < config_.min_interval_ms) return; // Pico duplo.
    last_peak_ms_ = time_ms;
    if (interval > config_.max_interval_ms) return; // Resincroniza sem zerar tudo.
    if (count_ > 0 && time_ms - last_valid_ms_ > config_.fresh_ms) {
      count_ = 0;
      index_ = 0;
    }
    intervals_[index_] = (uint16_t)interval;
    index_ = (index_ + 1) % CAPACITY;
    if (count_ < CAPACITY) ++count_;
    latest_interval_ms_ = interval;
    last_valid_ms_ = time_ms;
  }

  HewaHeartRateResult estimate(uint32_t now_ms) const {
    HewaHeartRateResult result = {};
    result.intervals = count_;
    if (count_ == 0 || now_ms - last_valid_ms_ > config_.fresh_ms) return result;
    uint16_t values[CAPACITY];
    for (uint8_t i = 0; i < count_; ++i) values[i] = intervals_[i];
    for (uint8_t i = 1; i < count_; ++i) {
      const uint16_t value = values[i];
      uint8_t j = i;
      while (j > 0 && values[j - 1] > value) {
        values[j] = values[j - 1];
        --j;
      }
      values[j] = value;
    }
    const uint32_t median = count_ & 1U ? values[count_ / 2] :
      ((uint32_t)values[count_ / 2 - 1] + values[count_ / 2]) / 2U;
    result.bpm = (int)((60000U + median / 2U) / median);
    result.instantaneous_bpm = (int)((60000U + latest_interval_ms_ / 2U) / latest_interval_ms_);
    return result;
  }

 private:
  static const uint8_t CAPACITY = 3;
  HewaHeartRateConfig config_;
  uint16_t intervals_[CAPACITY] = {};
  uint8_t count_ = 0;
  uint8_t index_ = 0;
  bool has_peak_ = false;
  uint32_t last_peak_ms_ = 0;
  uint32_t last_valid_ms_ = 0;
  uint32_t latest_interval_ms_ = 0;
};
