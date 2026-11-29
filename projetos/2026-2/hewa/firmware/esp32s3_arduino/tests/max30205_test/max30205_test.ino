#include <Arduino.h>
#include <Wire.h>
#include <math.h>

static const uint8_t SDA_PIN = 8;
static const uint8_t SCL_PIN = 9;
static const uint8_t MAX30205_ADDRESS = 0x48;
static const uint8_t TEMPERATURE_REGISTER = 0x00;
static const uint8_t CONFIGURATION_REGISTER = 0x01;
static const uint8_t CONFIG_SHUTDOWN = 0x01;
static const uint8_t CONFIG_ONE_SHOT = 0x80;
static const uint32_t CONVERSION_TIME_MS = 55;

static float initial_temperature = NAN;
static float maximum_temperature = NAN;

static bool device_present(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

static bool sensor_present() {
  return device_present(MAX30205_ADDRESS);
}

static bool write_register(uint8_t register_address, uint8_t value) {
  Wire.beginTransmission(MAX30205_ADDRESS);
  Wire.write(register_address);
  Wire.write(value);
  return Wire.endTransmission() == 0;
}

static bool read_register(uint8_t register_address, uint8_t &value) {
  Wire.beginTransmission(MAX30205_ADDRESS);
  Wire.write(register_address);
  if (Wire.endTransmission(false) != 0) return false;

  if (Wire.requestFrom(MAX30205_ADDRESS, (uint8_t)1) != 1) return false;
  value = Wire.read();
  return true;
}

static float read_temperature_one_shot() {
  // D7 inicia uma conversao e D0 mantem o sensor em shutdown depois dela.
  // Assim, cada valor lido foi convertido imediatamente antes da leitura.
  if (!write_register(
        CONFIGURATION_REGISTER,
        CONFIG_ONE_SHOT | CONFIG_SHUTDOWN
      )) {
    return NAN;
  }

  delay(CONVERSION_TIME_MS);

  Wire.beginTransmission(MAX30205_ADDRESS);
  Wire.write(TEMPERATURE_REGISTER);
  if (Wire.endTransmission(false) != 0) return NAN;

  if (Wire.requestFrom(MAX30205_ADDRESS, (uint8_t)2) != 2) return NAN;

  const int16_t raw = (int16_t)((Wire.read() << 8) | Wire.read());
  return raw * 0.00390625f;
}

void setup() {
  Serial.begin(115200);
  delay(2000);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);

  if (sensor_present()) {
    // Comeca em shutdown. Cada leitura posterior dispara um one-shot novo.
    if (!write_register(CONFIGURATION_REGISTER, CONFIG_SHUTDOWN)) {
      Serial.println("[MAX30205] Falha ao configurar o sensor.");
      while (true) delay(1000);
    }

    uint8_t configuration = 0;
    if (!read_register(CONFIGURATION_REGISTER, configuration)) {
      Serial.println("[MAX30205] Falha ao conferir a configuracao.");
      while (true) delay(1000);
    }

    Serial.println("[MAX30205] Sensor pronto no endereco 0x48.");
    Serial.printf("[MAX30205] Configuracao: 0x%02X (esperado: 0x01).\n", configuration);
    Serial.println("[MAX30205] Cada leitura usa uma conversao one-shot nova.");
    Serial.println("[MAX30205] Toque diretamente a regiao onde esta o CI.");
  } else {
    Serial.println("[MAX30205] Sensor nao encontrado em 0x48.");
    Serial.println("[MAX30205] Ligue A0, A1 e A2 ao GND e verifique VCC, GND, SDA=8 e SCL=9.");
  }
}

void loop() {
  if (!sensor_present()) {
    Serial.println("[MAX30205] Sem resposta do sensor.");
    delay(2000);
    return;
  }

  const float temperature = read_temperature_one_shot();
  if (isnan(temperature)) {
    Serial.println("[MAX30205] Falha durante a leitura.");
  } else {
    if (isnan(initial_temperature)) initial_temperature = temperature;
    if (isnan(maximum_temperature) || temperature > maximum_temperature) {
      maximum_temperature = temperature;
    }

    Serial.printf(
      "[MAX30205] Sensor: %.3f C | Inicial: %.3f C | Delta: %+.3f C | Maxima: %.3f C\n",
      temperature,
      initial_temperature,
      temperature - initial_temperature,
      maximum_temperature
    );
  }

  delay(1000);
}
