#include <Arduino.h>
#include <math.h>

#include "../../../common/hewa_risk.h"
#include "../../../common/hewa_demo.h"
#include "../../../common/hewa_protocol.h"

static int passed = 0;
static int failed = 0;

static void check_true(const char *name, bool condition) {
  Serial.printf("[%s] %s\n", condition ? "OK" : "FALHA", name);
  if (condition) {
    passed++;
  } else {
    failed++;
  }
}

static HewaRiskInput make_input(
  uint32_t now_ms,
  int heart_rate,
  float skin_temperature_c,
  float ambient_temperature_c,
  float humidity_percent
) {
  HewaRiskInput input = {};
  input.now_ms = now_ms;
  input.heart_rate_bpm = heart_rate;
  input.skin_temperature_c = skin_temperature_c;
  input.ambient_temperature_c = ambient_temperature_c;
  input.relative_humidity_percent = humidity_percent;
  input.heart_rate_valid = heart_rate > 0;
  input.skin_temperature_valid = isfinite(skin_temperature_c);
  input.environment_valid =
    isfinite(ambient_temperature_c) && isfinite(humidity_percent);
  return input;
}

static void test_heat_index() {
  const float dry_heat_index_c = hewa_heat_index_celsius(32.2f, 40.0f);
  const float humid_heat_index_c = hewa_heat_index_celsius(32.2f, 70.0f);

  Serial.printf(
    "[TESTE] 32,2 C com 40%% UR -> HI %.2f C | com 70%% UR -> HI %.2f C\n",
    dry_heat_index_c,
    humid_heat_index_c
  );
  check_true(
    "A umidade eleva o Heat Index nas condicoes do teste",
    humid_heat_index_c > dry_heat_index_c
  );
  check_true(
    "Heat Index umido e exibido em Celsius",
    humid_heat_index_c > 40.0f && humid_heat_index_c < 43.0f
  );
  check_true(
    "Heat Index umido chega ao nivel critico",
    hewa_heat_index_level(humid_heat_index_c) == HEWA_ALERT_CRITICAL
  );
}

static void test_integrated_risk() {
  HewaRiskState state = {};
  hewa_risk_init(&state);

  // Adaptacao curta apenas porque o relogio deste teste e simulado.
  const HewaRiskConfig config = {
    30,
    3,
    3,
    60000,
    10000,
    15000,
    0.3f,
  };

  HewaRiskResult result = {};
  uint32_t simulated_ms = 5000;

  // Forma a linha de base: pele estavel em 33 C e FC em 70 BPM.
  for (; simulated_ms <= 65000; simulated_ms += 5000) {
    const HewaRiskInput input = make_input(
      simulated_ms,
      70,
      33.0f,
      25.0f,
      50.0f
    );
    result = hewa_risk_update(&state, &config, &input);
  }

  check_true("Linha de base fisiologica formada", result.physiological_available);
  check_true(
    "Estado basal permanece normal",
    result.physiological_level == HEWA_ALERT_NORMAL
  );

  // Eleva temperatura de pele e FC para exercitar o pseudo-PSI.
  for (uint8_t i = 0; i < 12; i++, simulated_ms += 5000) {
    const HewaRiskInput input = make_input(
      simulated_ms,
      150,
      35.0f,
      25.0f,
      50.0f
    );
    result = hewa_risk_update(&state, &config, &input);
  }

  Serial.printf("[TESTE] pseudo-PSI calculado: %.2f\n", result.pseudo_psi);
  check_true("MAX30205 participa do pseudo-PSI", result.pseudo_psi > 0.0f);
  check_true(
    "Pseudo-PSI elevado produz ao menos atencao",
    result.physiological_level >= HEWA_ALERT_ATTENTION
  );

  // Mantem FC acima de 180 - 30 = 150 BPM por tres janelas simuladas.
  for (uint8_t i = 0; i < 9; i++, simulated_ms += 5000) {
    const HewaRiskInput input = make_input(
      simulated_ms,
      160,
      35.0f,
      25.0f,
      50.0f
    );
    result = hewa_risk_update(&state, &config, &input);
  }

  check_true("Limite individual calculado como 180 - idade", result.heart_rate_limit_bpm == 150);
  check_true(
    "FC sustentada por tres janelas produz nivel critico",
    result.sustained_heart_rate_level == HEWA_ALERT_CRITICAL
  );
  check_true("Nivel final preserva o maior risco", result.level == HEWA_ALERT_CRITICAL);
}

static void test_demo_cycle() {
  bool valid_cycle = true;
  bool valid_levels = true;
  bool all_sources = true;
  bool stable_source = true;
  bool real_unchanged = true;
  const uint8_t ages[] = {0, 21, 60, 100};
  for (uint8_t age : ages) {
    for (uint32_t seed = 1; seed <= 64; seed++) {
      HewaDemoState demo = {};
      const HewaRiskConfig config = {age, 3, 3, 60000, 10000, 15000, 0.3f};
      uint8_t sources = 0;
      uint8_t previous_source = 0;
      // Tres blocos sorteados devem cobrir os tres criterios, sem repeticao.
      for (uint8_t i = 0; i < 24; i++) {
        HewaRiskInput input = make_input(5000 * (i + 1), 75, 33, 20, 50);
        HewaRiskResult result = {};
        result.level = HEWA_ALERT_NORMAL;
        const bool simulated = hewa_demo_next(&demo, &config, seed, &input, &result);
        const uint8_t phase = i % 16;
        const bool expected = phase == 6 || phase == 7 || phase == 14 || phase == 15;
        valid_cycle &= simulated == expected;
        if (!simulated) {
          real_unchanged &= input.heart_rate_bpm == 75 && input.skin_temperature_c == 33 &&
            result.level == HEWA_ALERT_NORMAL;
          continue;
        }
        const int expected_level = phase >= 14 ? HEWA_ALERT_CRITICAL : HEWA_ALERT_ATTENTION;
        const int source_level = demo.source == 0 ? result.environment_level :
          demo.source == 1 ? result.physiological_level : result.sustained_heart_rate_level;
        valid_levels &= result.level == expected_level && source_level == expected_level &&
          result.data_sufficient && input.now_ms == (uint32_t)(5000 * (i + 1));
        if (phase == 6 || phase == 14) {
          all_sources &= (sources & (1U << demo.source)) == 0;
          sources |= 1U << demo.source;
          previous_source = demo.source;
        } else {
          stable_source &= demo.source == previous_source;
        }
      }
      all_sources &= sources == 7;
    }
  }
  check_true("Demonstracao repete 6 reais / 2 atencao / 6 reais / 2 critico", valid_cycle);
  check_true("Formulas simuladas atingem os niveis esperados em todas as idades", valid_levels);
  check_true("Sorteio cobre os tres criterios sem reposicao", all_sources);
  check_true("Duas coletas do bloco usam o mesmo criterio", stable_source);
  check_true("Coletas reais nao sao alteradas pelo simulador", real_unchanged);

  TelemetriaPacket packet = {};
  hewa_preencher_telemetria(&packet, UINT32_MAX, "AA:BB:CC:DD:EE:FF",
    "2026-10-04T12:34:56.000Z", 160, 39, 35, 70, HEWA_ALERT_CRITICAL, false);
  packet.validity_flags = HEWA_VALID_HEART_RATE | HEWA_VALID_SKIN_TEMPERATURE |
    HEWA_VALID_ENVIRONMENT | HEWA_VALID_PHYSIOLOGICAL_RISK |
    HEWA_SIMULATED_TELEMETRY | (2U << HEWA_SIMULATED_SOURCE_SHIFT);
  packet.risk_details.environment_level = 0;
  packet.risk_details.heat_index_c = 20;
  packet.risk_details.physiological_level = 0;
  packet.risk_details.pseudo_psi = 0;
  packet.risk_details.heart_rate_level = 2;
  packet.risk_details.heart_rate_bpm = 160;
  packet.risk_details.heart_rate_limit_bpm = 150;
  char payload[1024];
  hewa_montar_payload_json(&packet, payload, sizeof(payload));
  check_true("JSON simulado identifica origem e cabe no buffer do gateway",
    strstr(payload, "\"simulacao\":true") != NULL &&
    strstr(payload, "\"criterio_simulado\":\"fc\"") != NULL &&
    strstr(payload, "\"fc_sustentada\":{\"nivel\":2,\"valor\":160.0,\"limite\":150}}}") != NULL);
}

void setup() {
  Serial.begin(115200);
  delay(2000);

  Serial.println("+==============================================+");
  Serial.println("| HeWa - Teste do calculo de risco termico v2 |");
  Serial.println("+==============================================+");

  test_heat_index();
  test_integrated_risk();
  test_demo_cycle();

  Serial.println("-----------------------------------------------");
  Serial.printf("Resultado: %d teste(s) OK, %d falha(s).\n", passed, failed);
}

void loop() {
  delay(1000);
}
