# HeWa (HeatWatch) — Monitoramento Vestível de Estresse Térmico Ocupacional

## Informações Gerais

| Item | Informação |
| :--- | :--- |
| **Curso** | Engenharia de Computação |
| **Instituição** | PUCPR — Escola Politécnica |
| **Ano / Semestre** | 2026/2 |
| **Disciplina** | IOPT (Implementação e Operação de Projeto Transformador) |
| **Estudante(s)** | Daniel de Almeida Santos Bina, Eduardo Ferreira de Melo |
| **Orientador(a)** | Prof. Me. Afonso Ferreira Miguel |
| **Banca Avaliadora** | Prof. Ivan Chueiri, Prof. Voldi Zambenedetti |
| **Área Técnica** | Sistemas Embarcados / IoT / Engenharia de Software |

> **Nota Institucional:** Este diretório armazena **exclusivamente os códigos-fonte e scripts de teste** do projeto. Os documentos formais do TCC (*Proposta, Plano de Projeto, Especificação Física Inicial/Revisada e Relatório Técnico Final*) e as *Apresentações das Defesas* encontram-se arquivados no **Canvas PUCPR**.

---

## Resumo Técnico do Software / Firmware

O HeWa é um sistema embarcado vestível para monitoramento contínuo e preventivo do estresse térmico de trabalhadores. A solução é composta por três blocos:

1. **Wearable (ESP32-S3-SuperMini):** lê temperatura e umidade do ambiente (BME280), frequência cardíaca (MAX30102) e temperatura de contato com a pele (MAX30205); calcula localmente o risco (Heat Index, pseudo-PSI e FC sustentada), classifica-o em *normal*, *atenção* ou *crítico* e aciona alertas visuais e sonoros mesmo sem internet. As leituras ficam em uma fila persistente na flash (LittleFS) até serem confirmadas pelo gateway.
2. **Gateway (ESP32-S3):** recebe a telemetria por **ESP-NOW**, confirma cada pacote (ACK) e a encaminha por **HTTPS** à API da plataforma web, autenticado por um `gateway_secret`.
3. **Plataforma web (Next.js + Supabase):** API REST que recebe a telemetria e dashboard para cadastro de empresas, colaboradores, wearables e gateways, monitoramento em tempo real, histórico e geração de relatórios em PDF.

Ambos os firmwares usam uma máquina de estados (`sm.h`) e uma camada de abstração de hardware (HAL), separando a regra de negócio do microcontrolador.

---

## Tecnologias e Ferramentas Utilizadas
- **Linguagens de Programação:** TypeScript, C/C++ (Arduino), SQL (PostgreSQL), PowerShell
- **Frameworks e Bibliotecas:** Next.js 16 (App Router), React 19, Tailwind CSS 4, SWR, jsPDF, Supabase JS; Arduino-ESP32 (ESP-NOW, Wi-Fi, LittleFS, NVS), Adafruit BME280, SparkFun MAX3010x
- **Banco de Dados / Mensageria:** Supabase (PostgreSQL com RLS), ESP-NOW, HTTPS/REST
- **Plataforma Alvo / Hardware:** ESP32-S3-SuperMini, BME280, MAX30102, MAX30205, buzzer e LED; PCI projetada no KiCad
- **Ferramentas de Compilação e Depuração:** Node.js 24, npm, Vitest, ESLint, Prettier, Arduino IDE / `arduino-cli`, g++, KiCad, Vercel

---

## Estrutura do Código

O projeto web foi mantido na estrutura padrão do Next.js para que possa ser executado diretamente a partir desta pasta.

```text
.
├── app/                      # Frontend (páginas do dashboard e login) e backend (rotas em app/api/)
│   ├── api/                  # API REST: telemetria, gateways, wearables, colaboradores, relatórios...
│   ├── dashboard/            # Monitoramento, colaboradores, relatórios e configurações
│   └── login/
├── components/, hooks/       # Componentes e hooks React do dashboard
├── lib/, utils/, types/      # Regras de negócio, cliente Supabase e tipos compartilhados
├── proxy.ts                  # Proteção de rotas autenticadas
├── database/                 # Esquema, políticas RLS, índices, triggers e seeds (SQL do Supabase)
├── firmware/                 # Código embarcado
│   ├── common/               # Máquina de estados, HAL, protocolo e cálculo de risco
│   ├── esp32s3_arduino/      # Sketches do wearable, do gateway, testes de sensores e ferramentas
│   └── tests/                # Testes nativos (host) do estimador de frequência cardíaca
├── diagrama_eletrico_hewa_supermini_v1.1/   # Projeto KiCad do esquemático e da PCI
├── __tests__/                # Testes unitários e de integração (Vitest) da API e da interface
├── scripts/                  # Gravação do firmware, monitor serial e simulador de telemetria
├── public/                   # Imagens estáticas
├── .env.example              # Variáveis de ambiente necessárias (sem valores)
└── package.json
```

---

## Pré-requisitos e Instalação

### 1. Clonar o repositório
```bash
git clone https://github.com/CoordENGCOMPPUCPR/TCC-Engenharia-de-Computacao.git
cd TCC-Engenharia-de-Computacao/projetos/2026-2/hewa
```

### 2. Banco de dados (Supabase)
1. Crie um projeto no [Supabase](https://supabase.com).
2. No SQL Editor, crie as tabelas com base em `database/skeleton.sql` e aplique os scripts das subpastas de `database/` (`*/rls.sql`, `*/indexes.sql`, `trigger/` e os demais scripts de `colaboradores/` e `telemetria/`).

### 3. Plataforma web (frontend + API)
Requer **Node.js 24** (veja `.nvmrc`).

Copie o `.env.example` para `.env.local` e preencha as variáveis abaixo com os dados do seu projeto Supabase (*Project Settings > API*):

| Variável | Descrição |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_PUBLISHABLE_KEY` | Chave pública (*publishable*), usada no navegador |
| `BYPASS_SUPABASE_KEY` | Chave secreta, usada somente nas rotas de API do servidor |

```bash
npm install
cp .env.example .env.local   # depois preencha os valores
npm run dev                  # http://localhost:3000
```

Build de produção:
```bash
npm run build
npm start
```

### 4. Firmware (wearable e gateway)
Requer Arduino IDE ou `arduino-cli` com o core **esp32** (placa `esp32:esp32:esp32s3`) e as bibliotecas *Adafruit BME280* e *SparkFun MAX3010x Pulse and Proximity Sensor*.

1. Em `firmware/esp32s3_arduino/gateway/config.h`, substitua `API_URL` pela URL da sua implantação da plataforma web (`https://<seu-dominio>/api/telemetria`). Ajuste também `firmware/esp32s3_arduino/wearable/config.h` (parâmetros de risco e ESP-NOW).
2. Grave pelo assistente (Windows/PowerShell):
   ```powershell
   npm run compilar                                   # assistente interativo
   .\scripts\flash-firmware.ps1 wearable production -Port COM9
   .\scripts\flash-firmware.ps1 gateway production -Port COM9
   npm run monitor                                    # monitor serial
   ```
   Ou abra `wearable/wearable.ino` e `gateway/gateway.ino` na Arduino IDE.
3. No primeiro boot do gateway, abra o Monitor Serial (115200) e use `wifi configurar` para informar SSID e senha (salvos na NVS, não no código).

Detalhes em `firmware/README.md`, `firmware/esp32s3_arduino/tests/README.md` e `scripts/README.md`.

---

## Procedimentos de Teste e Validação (Plano de Testes)

**Plataforma web — testes unitários e de integração (Vitest):**
```bash
npm test             # executa __tests__/ (rotas da API, componentes, hooks, relatórios, cálculo de risco)
npm run lint         # ESLint
npm run type-check   # TypeScript
npm run format:check # Prettier
```

**Firmware — testes nativos no computador (sem placa):**
```bash
# Estimador de frequência cardíaca
g++ -std=c++17 -I firmware/tests/native firmware/tests/heart_rate_test.cpp -o hr_test && ./hr_test

# Integração com o detector de batimentos da biblioteca SparkFun MAX3010x (sinal PPG sintético)
SPARKFUN=<caminho>/SparkFun_MAX3010x_Pulse_and_Proximity_Sensor_Library/src
g++ -std=c++17 -DARDUINO=200 -I firmware/tests/native -I "$SPARKFUN" \
    firmware/tests/heart_rate_waveform_test.cpp "$SPARKFUN/heartRate.cpp" -o hr_wave_test && ./hr_wave_test
```

**Firmware — testes de hardware (gravar na placa):** sketches isolados e integrados em `firmware/esp32s3_arduino/tests/` (`i2c_scanner`, `bme280_test`, `max30102_test`, `max30205_test`, `buzzer_led_test`, `sensors_integrated_test`, `thermal_risk_test`, `sensors_risk_alert_test`).

**Ponta a ponta sem hardware:** com o servidor rodando, simule o envio de telemetria de um gateway:
```bash
node --env-file=.env.local scripts/simulate-telemetria.mjs
```

---

## Histórico de Versões (Marcos CDPT / IOPT)

| Versão | Etapa | Data | Descrição |
| :--- | :--- | :--- | :--- |
| `v0.5.0` | IOPT — 3º Bim (Protótipo) | 2026 | Protótipo funcional do wearable, gateway e dashboard com roteiro de testes |
| `v1.0.0` | IOPT — 4º Bim (Implementação Final) | 19/11/2026 | Versão final: PCI dedicada, fila persistente com ACK, relatórios em PDF e testes automatizados |
