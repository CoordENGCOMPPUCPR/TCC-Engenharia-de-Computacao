# Firmware HeWa

Esta pasta concentra o firmware do sistema embarcado do HeWa. A divisao segue a ideia vista em Sistemas Embarcados: manter a regra de negocio longe do hardware, usando uma HAL para facilitar uma futura troca de microcontrolador.

## Estrutura

```text
firmware/
  common/
    sm.h                  # framework de estados do Prof. Afonso Miguel
    behavior.h/.cpp       # inicializa e executa a maquina do alvo
    wearable_sm.h/.cpp    # estados do wearable
    gateway_sm.h/.cpp     # estados do gateway
    hal.h            # contrato da abstracao de hardware
    hewa_types.h     # pacotes e tipos compartilhados
    hewa_protocol.h  # preenchimento e JSON da telemetria
    hewa_risk.h      # Heat Index, pseudo-PSI e FC sustentada
  esp32s3_arduino/
    wearable/        # sketch e HAL do wearable ESP32-S3
    gateway/         # sketch e HAL do gateway ESP32-S3
    tests/           # sketches isolados e integrados dos sensores
    tools/get_mac/   # sketch auxiliar para descobrir MAC da placa
```

## Como o sm.h entra no projeto

O `sm.h` nao sabe nada sobre ESP32, sensores, Wi-Fi ou API. Ele so fornece a mecanica da maquina de estados:

- `STATE(nome)` declara um estado.
- `NEXT_STATE(nome)` agenda a transicao.
- `INIT(sm, estado_inicial)` inicializa a maquina.
- `EXEC(sm)` executa um passo no `loop()`.
- `ENTRY` indica a primeira execucao depois de entrar no estado.

No HeWa, o `behavior.cpp` cria uma instancia de `StateMachine` e executa a
maquina correspondente ao alvo. Os estados ficam separados em arquivos
proprios, como nos exemplos da disciplina.

No wearable, os estados atuais sao:

- `wearable_init`: prepara a HAL e os dados da maquina.
- `wearable_sensors_init`: inicializa e valida os tres sensores.
- `wearable_storage_init`: monta a LittleFS e recupera a fila persistente.
- `wearable_radio_init`: inicializa o radio e o ESP-NOW.
- `wearable_monitoring`: atualiza os sensores, procura o gateway, gera telemetria e
  insere cada pacote na fila persistente em flash.
- `wearable_wait_ack`: aguarda a confirmacao do pacote mais antigo sem interromper
  a coleta; remove o registro da flash somente depois do ACK do gateway.
- `wearable_error`: registra falhas de sensores, flash, fila ou ESP-NOW e retorna
  ao estado responsavel pela recuperacao, preservando a fila sempre que possivel.

No gateway, os estados atuais sao:

- `gateway_init`: prepara a HAL e os dados da maquina.
- `gateway_wifi_setup`: conecta usando a NVS ou aguarda a configuracao Serial;
  nenhum estado operacional e alcancado sem Wi-Fi.
- `gateway_activation`: carrega ou solicita o `gateway_secret`.
- `gateway_time_sync`: inicia e acompanha o NTP sem um `while` bloqueante.
- `gateway_esp_now_init`: inicializa o ESP-NOW somente depois do Wi-Fi e horario.
- `gateway_wait_telemetry`: aguarda telemetria na fila.
- `gateway_send_telemetry`: tenta enviar o primeiro pacote para a API.
- `gateway_error`: centraliza falhas de Wi-Fi, ativacao, NTP, ESP-NOW,
  autenticacao e HTTP, aplicando o intervalo e o destino de recuperacao adequados.

Falhas esperadas, como gateway ocupado ou ACK temporariamente ausente, continuam
no fluxo normal de retentativa. Falhas de subsistema passam pelos estados de erro.
Um pacote recusado pela API permanece no inicio da FIFO para nao haver descarte
silencioso de telemetria.

## Como a HAL entra no projeto

`common/hal.h` e o contrato. Seguindo o padrao dos TDEs, as funcoes recebem
nomes que descrevem a operacao, sem o prefixo `hal_`, como
`send_telemetry()`, `has_pending_telemetry()` e `print_queue()`.

Cada plataforma implementa esse contrato no seu proprio `hal.cpp`. Hoje existe implementacao para ESP32-S3 com Arduino:

- `esp32s3_arduino/wearable/hal.cpp`: ESP-NOW e sincronizacao de horario.
- `esp32s3_arduino/wearable/sensors.cpp`: BME280, MAX30102 e MAX30205 reais.
- `esp32s3_arduino/gateway/hal.cpp`: Wi-Fi, NTP, ESP-NOW, fila FIFO e POST HTTP para `/api/telemetria`.

Se no futuro o grupo migrar para outro microcontrolador, a tendencia e reaproveitar `common/` e reescrever apenas a HAL da nova plataforma.

## Configuracao antes de gravar

Atualize os arquivos `config.h` dos alvos:

- `wearable/config.h`: tempos iniciais de risco, faixa de canais
  e intervalos usados pelo ESP-NOW.
- `gateway/config.h`: URL da API e intervalos do gateway. SSID e senha nao
  ficam no codigo: sao configurados pelo Monitor Serial e persistidos na NVS.

Antes de gravar o gateway, substitua `API_URL` em `gateway/config.h` pela URL
da sua implantacao (`https://<seu-dominio>/api/telemetria`).
A ativacao usa o mesmo dominio, na rota `/api/gateways/activate`. O gateway
precisa de Wi-Fi com acesso a internet, sem depender de um servidor local ou
do IP do computador. Mudar SSID e senha nao altera a URL da API; para placas
gravadas com a URL local antiga, recompile e grave o firmware atualizado.

No primeiro boot do gateway, ou quando a rede salva nao puder ser acessada, abra
o Monitor Serial em `115200` e use `wifi configurar`. Tambem ficam disponiveis
os comandos `wifi conectar`, `wifi status`, `wifi limpar` e `wifi ajuda`. O
comando `wifi limpar` apaga somente SSID e senha; ele preserva o
`gateway_secret` usado para autenticar a placa na API.

Antes de gravar o wearable completo, siga os testes descritos em
`esp32s3_arduino/tests/README.md`. O firmware usa SDA no GPIO 8 e SCL no GPIO 9.
Instale pela Arduino IDE as bibliotecas `Adafruit BME280 Library`,
`Adafruit Unified Sensor` e `SparkFun MAX3010x Pulse and Proximity Sensor Library`.

## Perfis de log e gravacao

O gateway envia `POST /api/gateways/heartbeat` autenticado com seu Bearer secret
e `X-Gateway-MAC` a cada 10 segundos sem telemetria pendente. A telemetria aceita
tambem renova o contato, evitando heartbeats extras durante o envio de medicoes.
A API registra `ultimo_contato` com o horario do servidor, sem criar medicoes.
O dashboard consulta os gateways a cada 5 segundos e exibe Online enquanto o
ultimo contato estiver dentro de 35 segundos; depois, exibe Offline.
Publique a rota da API antes de gravar o novo firmware no gateway.

O wearable usa LED no GPIO 13 (com resistor em serie) e buzzer ativo no GPIO 12.
Fora dos blocos de demonstracao, o risco real determina as saidas: nivel 0 deixa somente o LED aceso, nivel 1
deixa o LED piscando a cada 500 ms e emite um unico apito de 200 ms ao entrar
nesse nivel; nivel 2 deixa somente o buzzer
ligado. Sem dados suficientes, ambos ficam desligados. O piscar acompanha o
loop da maquina de estados, inclusive durante ACK e retentativas, sem bloquear
a leitura dos sensores. A fila cheia nao interrompe o calculo do risco local.

### Frequencia cardiaca com coleta a cada 5 segundos

O wearable processa o PPG pela biblioteca SparkFun no loop existente. Um unico
intervalo entre pulsos dentro de 35-220 BPM ja fornece leitura; a mediana dos
ultimos tres intervalos reduz picos isolados sem bloquear mudancas de FC.
Mantem a tolerancia anterior de 8 segundos sem intervalo aceito, a estabilizacao
de contato de 2 segundos e a telemetria a cada 5 segundos. O perfil full mostra
BPM instantaneo e enviado no diagnostico `[MAX30102]`. Os testes nativos do
estimador estao em `tests/`.

### Demonstracao de alertas no firmware principal

O wearable esta com `HEWA_DEMO_ALERTS_ENABLED = true` em `wearable/config.h`.
O ciclo por coletas novas e: 6 reais, 2 simuladas em atencao, 6 reais, 2 simuladas
em critico, repetindo. Com coleta a cada 5 segundos, cada bloco simulado dura
10 segundos. Reiniciar a placa reinicia o ciclo; ACKs e reenvios nao o avancam.
Os blocos reais seguem o risco medido, podendo tambem gerar alertas.

Cada bloco simulado sorteia um criterio sem reposicao entre Heat Index,
pseudo-PSI e FC sustentada, mantendo-o nas duas coletas. A simulacao cria
leituras e historico ficticios e usa as mesmas formulas de risco, sem alterar
o estado dos sensores reais. A FC simulada usa a idade recebida; antes dela,
usa uma idade ficticia de 30 anos somente na demonstracao.

LED e buzzer acompanham o risco enviado. O gateway encaminha `simulacao` e
`criterio_simulado` no JSON. A API atualizada guarda a origem em `status_alerta`
(por exemplo `sim_critico_fc`); o dashboard identifica o alerta como simulacao.
Publique as alteracoes da API/dashboard e regrave gateway e wearable para
preservar essa identificacao em toda a cadeia. Para voltar ao monitoramento
inteiramente real, defina `HEWA_DEMO_ALERTS_ENABLED = false` e regrave o wearable.

### Criterios determinantes no modal de tempo real

Execute `database/telemetria/detalhes_risco.sql` no Supabase antes de publicar a
API atualizada. A coluna JSON `detalhes_risco` guarda nivel e valor de cada
criterio disponivel; a FC sustentada inclui seu limite em BPM. O modal exibe
no topo centralizado todos os criterios que empataram no maior nivel, com os
valores enviados pelo wearable, acompanhando as atualizacoes da telemetria.
Registros antigos nao recebem valores inferidos: o modal informa a ausencia
de detalhes. Cada criterio indisponivel e enviado como `null`.

O pacote ESP-NOW foi ampliado; regrave wearable e gateway. A fila persistente
v3 copia os registros v2 pendentes para arquivos novos antes de confirmar a
migracao, mantendo a origem intacta. Esses pacotes antigos conservam os dados
e o nivel original, com detalhes de risco indisponiveis. Em caso de falha na
copia, o wearable permanece em recuperacao sem apagar os registros antigos.

O upload pela Arduino IDE continua com o comportamento original e compila todos
os logs. Nenhuma alteracao em `config.h` e necessaria.

Para gerar uma versao com menos saida Serial, use o script na raiz do projeto:

```powershell
npm run compilar
```

Esse comando abre um menu, detecta as portas seriais e permite escolher uma das
seis combinacoes de alvo e perfil antes de compilar e gravar a placa. O modo por
parametros tambem continua disponivel:

```powershell
.\scripts\flash-firmware.ps1 wearable production -Port COM9
.\scripts\flash-firmware.ps1 wearable silent -Port COM9
.\scripts\flash-firmware.ps1 gateway production -Port COM9
.\scripts\flash-firmware.ps1 gateway silent -Port COM9
```

Na USB Serial/JTAG do ESP32-S3, ambos os alvos configuram timeout de escrita
zero: se o computador nao estiver consumindo logs e o buffer encher, a saida
de diagnostico pode ser descartada em vez de atrasar coleta, HTTP ou ACKs.
Nao e necessario manter o Monitor Serial aberto para escoar os logs.

Os perfis disponiveis sao:

- `full`: todos os logs; tambem e o padrao quando a Arduino IDE faz o upload;
- `production`: ACKs, indisponibilidade, retentativas e erros operacionais;
- `silent`: remove os logs tecnicos em compilacao. No gateway, a interface de
  configuracao Wi-Fi pelo Monitor Serial permanece disponivel.

No perfil `full`, o log `[RISCO] Nivel final` tambem identifica os criterios
disponiveis que determinaram esse nivel: Heat Index, pseudo-PSI e/ou FC sustentada.
Cada criterio inclui seu valor calculado; a FC sustentada tambem mostra o limite
em BPM definido pela idade do colaborador.
Se varios criterios atingirem o maior nivel, todos aparecem no log. Sem dados
suficientes, o log informa que nenhum criterio esta disponivel.

No assistente, uma porta unica e selecionada automaticamente; quando houver
varias, o menu pergunta qual deve ser usada. No modo por parametros, `-Port` pode
ser omitido somente quando houver uma porta. Use `-CompileOnly` para validar um
alvo sem fazer upload:

```powershell
.\scripts\flash-firmware.ps1 wearable production -CompileOnly
```

O script procura primeiro um `arduino-cli` instalado no `PATH` e depois a copia
incluida na Arduino IDE 2. A placa usada e `ESP32S3 Dev Module`
(`esp32:esp32:esp32s3`). Nas gravacoes pelo CLI, o `Core Debug Level` do ESP32
tambem e fixado como `None`, e o USB CDC e habilitado para que `Serial` use a
USB-C. Os numeros de porta nos exemplos sao apenas ilustrativos; no Windows, o
assistente detecta a porta USB automaticamente. Os sketches isolados em `tests/`
nao usam esses perfis e continuam inalterados.

A idade e informada no cadastro do colaborador. A API a devolve ao gateway depois
de uma telemetria autenticada, e o gateway a encaminha ao wearable por ESP-NOW. O
wearable salva a idade na NVS para manter o calculo offline. Ate receber uma idade,
somente o criterio de FC sustentada `180 - idade` fica indisponivel; o Heat Index e
o pseudo-PSI continuam ativos.

Ao ligar, o gateway envia sozinho seu MAC STA para a API e aparece como pendente
em `Configuracoes`. O usuario seleciona o dispositivo detectado e informa apenas
um nome. A API gera um `gateway_secret` exclusivo sem exibi-lo ao usuario. A
placa recebe essa credencial depois do vinculo e a salva na NVS do ESP32. Durante
cada POST, o firmware envia o MAC fisico no header `X-Gateway-MAC`; a API valida
MAC e segredo em conjunto.

O wearable nao procura SSID e nao se conecta a uma rede. Durante a
sincronizacao, ele envia uma busca ESP-NOW por broadcast em cada canal. Ao
receber a primeira resposta valida, guarda o MAC do gateway em memoria e passa a
escoar a fila FIFO diretamente para ele. A fila usa LittleFS e sobrevive a
reinicializacoes. Cada registro so e removido depois do ACK emitido pelo gateway.
Se a fila RAM do gateway estiver cheia, ele responde que esta ocupado; o wearable
mantem o pacote na flash e aguarda antes de tentar novamente. Assim, uma rajada de
historico nao sobrescreve nem descarta telemetria.
O uso de `esp_wifi_*` no wearable serve apenas para controlar o radio 2.4 GHz
exigido pelo ESP-NOW.

O MAC do wearable nao e configurado manualmente. Ao receber a telemetria, o
gateway usa o endereco fisico informado pelo ESP-NOW e o envia para a API. Um
dispositivo desconhecido fica aguardando vinculo com um colaborador no painel.

## Observacoes

Os sketches `.ino` incluem a maquina do alvo e o `common/behavior.cpp` de forma
explicita porque a Arduino IDE normalmente compila apenas os arquivos do
sketch. Assim, a logica comum continua em `common/`, mas cada alvo injeta seu
`config.h` antes de compilar os estados.
