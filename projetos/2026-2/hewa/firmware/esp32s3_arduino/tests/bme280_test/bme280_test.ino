#include <Arduino.h>
#include <Adafruit_BME280.h>
#include <Adafruit_Sensor.h>
#include <Wire.h>

static const uint8_t SDA_PIN = 8;
static const uint8_t SCL_PIN = 9;

static Adafruit_BME280 bme280;
static bool sensor_ready = false;
static uint8_t sensor_address = 0x76;

void setup() {
  Serial.begin(115200);
  delay(2000);

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);

  sensor_ready = bme280.begin(0x76, &Wire);
  if (!sensor_ready) {
    sensor_address = 0x77;
    sensor_ready = bme280.begin(0x77, &Wire);
  }

  if (!sensor_ready) {
    Serial.println("[BME280] Sensor nao encontrado em 0x76 nem 0x77.");
    Serial.println("[BME280] Verifique 3V3, GND, SDA=8 e SCL=9.");
    return;
  }

  Serial.printf("[BME280] Sensor pronto no endereco 0x%02X.\n", sensor_address);
}

void loop() {
  if (!sensor_ready) {
    delay(2000);
    return;
  }

  Serial.printf(
    "[BME280] Temperatura: %.2f C | Umidade: %.2f %% | Pressao: %.2f hPa\n",
    bme280.readTemperature(),
    bme280.readHumidity(),
    bme280.readPressure() / 100.0f
  );
  delay(2000);
}
