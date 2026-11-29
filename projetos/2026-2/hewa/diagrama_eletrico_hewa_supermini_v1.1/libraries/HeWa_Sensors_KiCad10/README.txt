HeWa Sensors - KiCad 10 - v2
================================

Correção:
- MAX30102_Module atualizado para a versão GY-MAX30102 de 5 pinos.
- Footprint do MAX30102 agora é 1x05, passo 2,54 mm.

Símbolos:
BME280_Module
  1 VCC
  2 GND
  3 SCL
  4 SDA
  5 CSB
  6 SDO
  Footprint: PinHeader_1x06_P2.54mm_Vertical

MAX30102_Module
  1 VIN
  2 GND
  3 SCL
  4 SDA
  5 INT
  Footprint: PinHeader_1x05_P2.54mm_Vertical

MAX30205_Module
  1 VCC
  2 GND
  3 SDA
  4 SCL
  5 OS
  6 A0
  7 A1
  8 A2
  Footprint: PinHeader_1x08_P2.54mm_Vertical

Firmware HeWa:
- SDA -> GPIO8
- SCL -> GPIO9

Antes de fabricar a PCB, confirme a ordem impressa na serigrafia dos módulos físicos
e o passo de 2,54 mm dos headers.
