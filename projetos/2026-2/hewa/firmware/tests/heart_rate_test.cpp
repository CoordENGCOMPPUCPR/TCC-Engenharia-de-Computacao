#include <assert.h>
#include <stdio.h>
#include <initializer_list>
#include "../common/hewa_heart_rate.h"

static const HewaHeartRateConfig config = {273, 1714, 8000};

static void expect_bpm(const HewaHeartRateEstimator &estimator, uint32_t now, int bpm) {
  const int actual = estimator.estimate(now).bpm;
  if (actual < bpm - 1 || actual > bpm + 1) {
    fprintf(stderr, "at %u ms: expected %d BPM, got %d\n", now, bpm, actual);
    assert(false);
  }
}

int main() {
  HewaHeartRateEstimator estimator(config);
  uint32_t now = 1000;
  // Um unico intervalo ja fornece BPM; nao exige tres batimentos coerentes.
  assert(estimator.estimate(now).bpm == 0);
  estimator.add_peak(now);
  estimator.add_peak(now += 800);
  expect_bpm(estimator, now, 75);
  assert(estimator.estimate(now).intervals == 1);
  for (int i = 0; i < 10; ++i) estimator.add_peak(now += 800);
  expect_bpm(estimator, now, 75);

  // O problema original: mudanca sustentada > 15 BPM nao pode travar o filtro.
  const uint32_t changed_at = now;
  for (int i = 0; i < 8; ++i) estimator.add_peak(now += 500);
  assert(now - changed_at < 5000);
  expect_bpm(estimator, now, 120);
  // Tambem acompanha queda da FC dentro de uma atualizacao de 5 segundos.
  for (int i = 0; i < 5; ++i) estimator.add_peak(now += 1000);
  expect_bpm(estimator, now, 60);

  // Pico duplo curto nao muda o relogio do batimento verdadeiro.
  estimator.add_peak(now + 100);
  estimator.add_peak(now += 1000);
  expect_bpm(estimator, now, 60);

  // Um batimento perdido nao deve publicar metade do BPM.
  estimator.reset();
  estimator.add_peak(now);
  for (int i = 0; i < 8; ++i) estimator.add_peak(now += 600);
  estimator.add_peak(now += 1200);
  expect_bpm(estimator, now, 100);
  estimator.add_peak(now += 600);
  expect_bpm(estimator, now, 100);

  // Sem batimentos novos, nao repete um BPM antigo como medicao atual.
  expect_bpm(estimator, now + 300, 100); // Uma pausa de 250 ms nao zera tudo.
  expect_bpm(estimator, now + 7999, 100);
  assert(estimator.estimate(now + 8001).bpm == 0);
  estimator.add_peak(now += 9000); // Lacuna longa so resincroniza o relogio.
  estimator.add_peak(now += 800);
  expect_bpm(estimator, now, 75); // Historico expirado nao entra na nova mediana.
  estimator.reset(); // Perda de contato limpa o historico.
  estimator.add_peak(now += 100);
  estimator.add_peak(now += 600);
  expect_bpm(estimator, now, 100);

  // Extremos da faixa e aritmetica de millis() ao completar 49 dias.
  for (const uint32_t interval : {273U, 1714U}) {
    estimator.reset();
    now = UINT32_MAX - 3000U;
    estimator.add_peak(now);
    for (int i = 0; i < 20; ++i) estimator.add_peak(now += interval);
    expect_bpm(estimator, now, interval == 273 ? 220 : 35);
  }

  // Mudanca real nao e descartada por diferir mais de 5 ou 15 BPM do passado.
  estimator.reset();
  now = 1000;
  estimator.add_peak(now);
  for (int i = 0; i < 3; ++i) estimator.add_peak(now += 1000);
  expect_bpm(estimator, now, 60);
  estimator.add_peak(now += 500);
  assert(estimator.estimate(now).instantaneous_bpm == 120);
  estimator.add_peak(now += 500);
  expect_bpm(estimator, now, 120);
  puts("heart_rate_test: all scenarios passed");
}
