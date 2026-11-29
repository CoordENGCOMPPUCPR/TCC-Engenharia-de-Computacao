#include <Arduino.h>
#include <Wire.h>

static const uint8_t SDA_PIN = 8;
static const uint8_t SCL_PIN = 9;

static void print_sensor_name(uint8_t address) {
  switch (address) {
    case 0x48:
      Serial.print(" (MAX30205 esperado)");
      break;
    case 0x57:
      Serial.print(" (MAX30102 esperado)");
      break;
    case 0x76:
    case 0x77:
      Serial.print(" (BME280 esperado)");
      break;
  }
}

static void scan_bus() {
  int found = 0;
  Serial.println("\n[I2C] Iniciando varredura...");

  for (uint8_t address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    const uint8_t error = Wire.endTransmission();

    if (error == 0) {
      Serial.printf("[I2C] Encontrado em 0x%02X", address);
      print_sensor_name(address);
      Serial.println();
      found++;
    }
  }

  if (found == 0) {
    Serial.println("[I2C] Nenhum dispositivo encontrado.");
  } else {
    Serial.printf("[I2C] Total encontrado: %d\n", found);
  }
}

void setup() {
  Serial.begin(115200);
  delay(2000);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(100000);
  Serial.printf("[SETUP] Scanner pronto. SDA=%u, SCL=%u.\n", SDA_PIN, SCL_PIN);
}

void loop() {
  scan_bus();
  delay(5000);
}
