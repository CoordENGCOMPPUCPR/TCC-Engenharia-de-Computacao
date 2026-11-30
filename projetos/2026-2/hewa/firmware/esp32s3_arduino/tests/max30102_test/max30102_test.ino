#include <Arduino.h>
#include <MAX30105.h>
#include <Wire.h>
#include <heartRate.h>
#include <math.h>

static const uint8_t SDA_PIN = 8;
static const uint8_t SCL_PIN = 9;

// Limiares diferentes evitam que pequenas oscilacoes apaguem a leitura.
static const long FINGER_ENTER_THRESHOLD = 50000;
static const long FINGER_EXIT_THRESHOLD = 40000;
static const uint32_t FINGER_LOST_DELAY_MS = 300;
static const uint32_t SIGNAL_WARMUP_MS = 2000;
static const uint32_t FIFO_SAMPLE_PERIOD_MS = 10; // 400 SPS / media de 4

// Cinco intervalos permitem rejeitar valores extremos usando a mediana.
static const uint8_t RATE_SIZE = 5;
static const float MIN_VALID_BPM = 35.0f;
static const float MAX_VALID_BPM = 220.0f;
static const float MAX_BPM_CHANGE = 15.0f;
static const float HAMPEL_SIGMA_FACTOR = 1.4826f;
static const float HAMPEL_THRESHOLD = 3.0f;
static const float MIN_OUTLIER_THRESHOLD = 5.0f;
static const uint32_t MIN_VALID_INTERVAL_MS =
  (uint32_t)(60000.0f / MAX_VALID_BPM);
static const uint32_t MAX_VALID_INTERVAL_MS =
  (uint32_t)(60000.0f / MIN_VALID_BPM);

static MAX30105 max30102;
static uint16_t beat_intervals[RATE_SIZE] = {0};
static uint8_t rate_index = 0;
static uint8_t rate_count = 0;
static uint32_t last_beat_ms = 0;
static uint32_t last_print_ms = 0;
static uint32_t finger_detected_ms = 0;
static uint32_t finger_below_threshold_ms = 0;
static uint32_t detected_peaks = 0;
static uint32_t rejected_peaks = 0;
static long latest_infrared = 0;
static float current_bpm = 0.0f;
static float smoothed_bpm = 0.0f;
static int average_bpm = 0;
static bool finger_present = false;

static void reset_heart_rate() {
  for (uint8_t i = 0; i < RATE_SIZE; i++) beat_intervals[i] = 0;

  rate_index = 0;
  rate_count = 0;
  last_beat_ms = 0;
  detected_peaks = 0;
  rejected_peaks = 0;
  current_bpm = 0.0f;
  smoothed_bpm = 0.0f;
  average_bpm = 0;
}

static void update_finger_state(long infrared, uint32_t current_ms) {
  if (!finger_present) {
    if (infrared >= FINGER_ENTER_THRESHOLD) {
      finger_present = true;
      finger_detected_ms = current_ms;
      finger_below_threshold_ms = 0;
      reset_heart_rate();
    }
    return;
  }

  if (infrared >= FINGER_EXIT_THRESHOLD) {
    finger_below_threshold_ms = 0;
    return;
  }

  if (finger_below_threshold_ms == 0) {
    finger_below_threshold_ms = current_ms;
    return;
  }

  if (current_ms - finger_below_threshold_ms >= FINGER_LOST_DELAY_MS) {
    finger_present = false;
    finger_detected_ms = 0;
    finger_below_threshold_ms = 0;
    reset_heart_rate();
  }
}

static uint16_t median_interval() {
  uint16_t sorted[RATE_SIZE];
  for (uint8_t i = 0; i < rate_count; i++) sorted[i] = beat_intervals[i];

  for (uint8_t i = 1; i < rate_count; i++) {
    const uint16_t value = sorted[i];
    int8_t position = i - 1;

    while (position >= 0 && sorted[position] > value) {
      sorted[position + 1] = sorted[position];
      position--;
    }
    sorted[position + 1] = value;
  }

  if ((rate_count & 1U) != 0) return sorted[rate_count / 2];
  return (uint16_t)((sorted[rate_count / 2 - 1] + sorted[rate_count / 2]) / 2);
}

static float median_float(float values[], uint8_t count) {
  for (uint8_t i = 1; i < count; i++) {
    const float value = values[i];
    int8_t position = i - 1;

    while (position >= 0 && values[position] > value) {
      values[position + 1] = values[position];
      position--;
    }
    values[position + 1] = value;
  }

  if ((count & 1U) != 0) return values[count / 2];
  return (values[count / 2 - 1] + values[count / 2]) * 0.5f;
}

static bool is_bpm_outlier(uint32_t interval_ms) {
  // Antes de formar uma janela minima, ainda nao existe uma referencia robusta.
  if (rate_count < 3) return false;

  const float candidate_bpm = 60000.0f / (float)interval_ms;
  const float baseline_bpm = 60000.0f / (float)median_interval();
  float deviations[RATE_SIZE];

  for (uint8_t i = 0; i < rate_count; i++) {
    const float stored_bpm = 60000.0f / (float)beat_intervals[i];
    deviations[i] = fabsf(stored_bpm - baseline_bpm);
  }

  const float mad = median_float(deviations, rate_count);
  float allowed_change = HAMPEL_THRESHOLD * HAMPEL_SIGMA_FACTOR * mad;

  // O piso evita rejeitar variacoes pequenas quando o MAD for zero. O teto
  // aplica a regra solicitada: nunca aceitar salto maior que 15 BPM.
  if (allowed_change < MIN_OUTLIER_THRESHOLD) {
    allowed_change = MIN_OUTLIER_THRESHOLD;
  }
  if (allowed_change > MAX_BPM_CHANGE) {
    allowed_change = MAX_BPM_CHANGE;
  }

  return fabsf(candidate_bpm - baseline_bpm) > allowed_change;
}

static void save_valid_interval(uint32_t interval_ms) {
  beat_intervals[rate_index] = (uint16_t)interval_ms;
  rate_index = (rate_index + 1) % RATE_SIZE;
  if (rate_count < RATE_SIZE) rate_count++;

  current_bpm = 60000.0f / (float)median_interval();

  if (smoothed_bpm == 0.0f) {
    smoothed_bpm = current_bpm;
  } else {
    smoothed_bpm = smoothed_bpm * 0.8f + current_bpm * 0.2f;
  }

  average_bpm = (int)(smoothed_bpm + 0.5f);
}

static void process_infrared_sample(long infrared, uint32_t sample_ms) {
  latest_infrared = infrared;

  // checkForBeat deve receber cada amostra da FIFO, sem saltos.
  const bool beat_detected = checkForBeat(infrared);
  update_finger_state(infrared, sample_ms);

  const bool signal_ready =
    finger_present && sample_ms - finger_detected_ms >= SIGNAL_WARMUP_MS;
  if (!beat_detected || !signal_ready) return;

  detected_peaks++;

  if (last_beat_ms == 0) {
    last_beat_ms = sample_ms;
    return;
  }

  const uint32_t interval_ms = sample_ms - last_beat_ms;

  if (interval_ms < MIN_VALID_INTERVAL_MS) {
    // Provavel pico duplo: ignore sem deslocar a referencia anterior.
    rejected_peaks++;
    return;
  }

  if (interval_ms > MAX_VALID_INTERVAL_MS) {
    // Houve perda de batimento. Use este pico apenas para resincronizar.
    rejected_peaks++;
    last_beat_ms = sample_ms;
    return;
  }

  if (is_bpm_outlier(interval_ms)) {
    // Nao atualize last_beat_ms: o proximo pico real continuara sendo medido
    // a partir do ultimo batimento aceito.
    rejected_peaks++;
    return;
  }

  last_beat_ms = sample_ms;
  save_valid_interval(interval_ms);
}

void setup() {
  Serial.begin(115200);
  delay(2000);

  // Este teste usa apenas SDA, SCL, VCC e GND. O pino INT e opcional.
  // setPins() deve vir antes de begin(), chamado internamente pela biblioteca.
  if (!Wire.setPins(SDA_PIN, SCL_PIN)) {
    Serial.println("[I2C] Nao foi possivel configurar SDA=8 e SCL=9.");
    while (true) delay(1000);
  }

  if (!max30102.begin(Wire, I2C_SPEED_FAST)) {
    Serial.println("[MAX30102] Sensor nao encontrado em 0x57.");
    Serial.println("[MAX30102] Verifique VCC=3V3, GND, SDA=8 e SCL=9.");
    while (true) delay(1000);
  }

  // powerLevel=0x1F, sampleAverage=4, ledMode=2 (vermelho + IR),
  // sampleRate=400, pulseWidth=411 us (18 bits), adcRange=4096.
  // ledMode=2 e essencial porque o MAX30102 nao possui LED verde.
  max30102.setup(0x1F, 4, 2, 400, 411, 4096);
  max30102.setPulseAmplitudeRed(0x0A);
  max30102.setPulseAmplitudeIR(0x1F);
  max30102.clearFIFO();

  Serial.println("[MAX30102] Sensor pronto em modo vermelho + IR.");
  Serial.println("[MAX30102] Apoie a polpa do dedo com pressao leve e constante.");
  Serial.println("[MAX30102] Mantenha o sensor protegido da luz externa.");
  Serial.println("[MAX30102] Aguarde o filtro estabilizar e detectar dois batimentos.");
}

void loop() {
  // Segue o exemplo FIFO da SparkFun: le e processa todas as amostras.
  max30102.check();
  const uint8_t available_samples = max30102.available();

  if (available_samples > 0) {
    const uint32_t batch_ms = millis();
    uint32_t sample_ms =
      batch_ms - (uint32_t)(available_samples - 1) * FIFO_SAMPLE_PERIOD_MS;

    while (max30102.available()) {
      process_infrared_sample((long)max30102.getFIFOIR(), sample_ms);
      max30102.nextSample();
      sample_ms += FIFO_SAMPLE_PERIOD_MS;
    }
  }

  const uint32_t current_ms = millis();
  if (current_ms - last_print_ms >= 500) {
    last_print_ms = current_ms;

    const bool signal_ready =
      finger_present && current_ms - finger_detected_ms >= SIGNAL_WARMUP_MS;

    const char *status = "sem dedo";
    if (finger_present && !signal_ready) {
      status = "estabilizando sinal";
    } else if (finger_present && rate_count < 3) {
      status = "coletando intervalos";
    } else if (finger_present) {
      status = "medindo";
    }

    Serial.printf(
      "[MAX30102] IR: %ld | BPM mediano: %.1f | Media filtrada: %d | Intervalos: %u/%u | Picos: %lu | Rejeitados: %lu | %s\n",
      latest_infrared,
      current_bpm,
      average_bpm,
      rate_count,
      RATE_SIZE,
      (unsigned long)detected_peaks,
      (unsigned long)rejected_peaks,
      status
    );
  }
}
