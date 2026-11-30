# Testes dos sensores do wearable

Estes sketches validam o hardware antes de executar o firmware completo do HeWa.
Eles nao usam Wi-Fi, ESP-NOW, gateway ou API.

## Ligacao I2C

Todos os sensores compartilham o mesmo barramento:

| ESP32-S3-SuperMini | BME280 | MAX30102 | MAX30205 |
| --- | --- | --- | --- |
| 3V3 | VCC/VIN | VCC/VIN | VCC/VIN |
| GND | GND | GND | GND |
| GPIO 8 | SDA | SDA | SDA |
| GPIO 9 | SCL | SCL | SCL |

Use 3,3 V durante os testes. Todos os GND devem estar conectados. Os enderecos
esperados sao BME280 `0x76`, MAX30102 `0x57` e MAX30205 `0x48`.

## Bibliotecas da Arduino IDE

Abra `Ferramentas > Gerenciar Bibliotecas` e instale:

- `Adafruit BME280 Library`, da Adafruit.
- `Adafruit Unified Sensor`, da Adafruit.
- `SparkFun MAX3010x Pulse and Proximity Sensor Library`, da SparkFun.

O MAX30205 e lido diretamente pelo protocolo I2C e nao exige biblioteca externa.

## Ordem recomendada

1. Grave `i2c_scanner/i2c_scanner.ino` e confirme os tres enderecos.
2. Grave `bme280_test/bme280_test.ino` e observe temperatura, umidade e pressao.
3. Grave `max30205_test/max30205_test.ino` e mantenha contato estavel com a pele.
4. Grave `max30102_test/max30102_test.ino` e apoie o dedo sem movimentar.
5. Grave `thermal_risk_test/thermal_risk_test.ino` para validar as formulas sem sensores.
6. Grave `sensors_integrated_test/sensors_integrated_test.ino` com os tres conectados.
7. Grave `buzzer_led_test/buzzer_led_test.ino` para testar o buzzer no GPIO 12 e o LED no GPIO 13.
8. Grave `sensors_risk_alert_test/sensors_risk_alert_test.ino` para testar os tres sensores, o calculo atual de risco e os alertas locais.
9. Por ultimo, grave `../wearable/wearable.ino` para testar sensores, risco e ESP-NOW.

Selecione `ESP32S3 Dev Module`, escolha a porta correta e abra o Monitor Serial em
`115200 baud`. Cada sketch deve ser aberto a partir de sua propria pasta.

## Teste do buzzer e do LED

O teste `buzzer_led_test` liga um buzzer ativo no GPIO 12 e um LED no GPIO 13
durante 500 ms, desliga os dois durante 500 ms e repete o ciclo. Ligue o terminal
positivo de cada componente ao GPIO correspondente e o negativo ao GND. Use um
resistor em serie com o LED.

## Resultados esperados

O teste `sensors_risk_alert_test` reutiliza as leituras do wearable e o calculo
de `firmware/common/hewa_risk.h`, sem comunicacao. Ajuste
`TEST_WORKER_AGE_YEARS` no sketch para a idade da pessoa.
As leituras e o risco aparecem no Monitor Serial a cada 5 segundos; a adaptacao
fisiologica permanece em 1 minuto, como no firmware atual.

| Nivel de risco | LED (GPIO 13) | Buzzer ativo (GPIO 12) |
| --- | --- | --- |
| 0 | Aceso continuamente | Desligado |
| 1 | Alterna a cada 500 ms | Um apito de 200 ms ao entrar no nivel |
| 2 | Apagado | Apito continuo |

As leituras e o risco aparecem assim que os tres enderecos respondem no I2C,
como no scanner, sem exigir BPM, temperatura ou umidade validos para exibir.
O teste usa o endereco `0x76` para o BME280, como no firmware principal.
O teste informa no serial o endereco usado na inicializacao.
Enquanto algum endereco nao responder, o serial mostra apenas o estado I2C de
cada sensor e o LED e o buzzer ficam desligados. O calculo e reiniciado nesse caso.
As verificacoes de validade das leituras continuam no calculo atual de risco;
fora da simulacao, os alertas ficam desligados se ele ainda nao tiver dados suficientes.

Depois de reconhecer os tres sensores no I2C, o teste repete este ciclo:
risco real por 10 segundos, nivel 1 forcado por 3 segundos, risco real por
10 segundos e nivel 2 forcado por 3 segundos. As leituras e o calculo real
continuam durante toda a simulacao. O serial identifica cada troca de modo e
sempre mostra o risco real nas leituras, sem substituir o resultado calculado.
Se algum sensor deixar de responder, a simulacao para e o ciclo recomeca
quando os tres forem reconhecidos novamente.

O scanner deve encontrar:

```text
0x48 (MAX30205)
0x57 (MAX30102)
0x76 (BME280)
```

O MAX30102 precisa de alguns batimentos para formar a media. `BPM 0` acompanhado
de um valor IR baixo normalmente indica dedo ausente. Prenda o sensor de forma
leve e constante; movimentos e luz externa prejudicam a leitura.

O MAX30205 mede a temperatura do ponto de contato. Aguarde a estabilizacao antes
de comparar com um termometro de referencia. As leituras do prototipo nao devem
ser tratadas como diagnostico medico sem a calibracao e validacao descritas no TCC.

O teste `thermal_risk_test` usa tempo e leituras simuladas. No resultado esperado,
a maior umidade eleva o Heat Index, o MAX30205 participa do pseudo-PSI depois da
linha de base e uma FC sustentada acima de `180 - idade` chega ao nivel critico.
Todos os valores de temperatura e de Heat Index sao impressos em Celsius.
O mesmo sketch verifica o ciclo demonstrativo 6-2-6-2, os niveis produzidos
pelas formulas, o sorteio dos tres criterios, a preservacao das coletas reais
e a identificacao da simulacao no JSON encaminhado pelo gateway.

No firmware completo, o prototipo usa 1 minuto de adaptacao para a temperatura de
contato e uma janela nominal de 15 segundos para a FC. A idade cadastrada no painel
e encaminhada pela API ao gateway e pelo ESP-NOW ao wearable; o segredo do gateway
nao sai do gateway.

## Firmware completo sem gateway

O `wearable.ino` nao fica mais bloqueado aguardando o estado de sincronizacao.
Ele atualiza os sensores continuamente e gera uma leitura a cada 5 segundos.
Enquanto isso, procura o gateway por ESP-NOW. Quando o gateway responde, as novas
leituras passam a ser transmitidas. As leituras geradas durante a desconexao ficam
na fila persistente e sao reenviadas depois da confirmacao por ACK.
