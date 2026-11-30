#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <heartRate.h>
#include "../common/hewa_heart_rate.h"

int main() {
  HewaHeartRateEstimator estimator({273, 1714, 8000});
  double phase = 0;
  // Usa o detector PBA real da biblioteca instalada, com entrada sintetica a 100 Hz.
  // Isto verifica integracao/tempo; nao representa validacao do sinal no peito.
  for (uint32_t time = 10; time <= 45000; time += 10) {
    const int expected = time <= 20000 ? 75 : 120;
    phase += 2.0 * 3.141592653589793 * expected / 60.0 / 100.0;
    const int32_t infrared = (int32_t)(60000 + 150 * sin(phase));
    const bool peak = checkForBeat(infrared);
    if (time >= 2000 && peak) estimator.add_peak(time);
    if (time >= 10000 && time % 5000 == 0) {
      const int bpm = estimator.estimate(time).bpm;
      printf("synthetic PPG at %u ms: %d BPM (expected %d)\n", time, bpm, expected);
      assert(bpm >= expected - 2 && bpm <= expected + 2);
    }
  }
  // IR alto mas constante nao deve manter um BPM como se houvesse pulsacao.
  for (uint32_t time = 45010; time <= 55000; time += 10) {
    if (checkForBeat(60000)) estimator.add_peak(time);
  }
  assert(estimator.estimate(55000).bpm == 0);
  puts("heart_rate_waveform_test: all scenarios passed");
}
