# Scripts

Scripts utilitários do projeto HeWa.

---

## `flash-firmware.ps1`

Compila e grava o firmware principal do wearable ou gateway com um perfil de
log escolhido em tempo de compilacao. O upload normal pela Arduino IDE continua
usando todos os logs. A compilacao por este script habilita o USB CDC do
ESP32-S3, direcionando `Serial` para a mesma USB-C usada por `npm run monitor`.

Para abrir o assistente interativo, conecte o ESP e execute na raiz do projeto:

```powershell
npm run compilar
```

O assistente detecta as portas seriais, permite escolher a porta quando houver
mais de uma e mostra as seis combinacoes de wearable/gateway com os perfis
`silent`, `production` e `full`. Depois da escolha, ele compila e grava a placa.
Digite `Q` para cancelar um prompt; apos tres respostas invalidas, o assistente
encerra em vez de repetir indefinidamente.

Para uso automatizado, os parametros continuam disponiveis:

```powershell
.\scripts\flash-firmware.ps1 wearable production -Port COM9
.\scripts\flash-firmware.ps1 gateway silent -Port COM9
.\scripts\flash-firmware.ps1 wearable full -CompileOnly
```

Os perfis sao `full`, `production` e `silent`. Se houver somente uma porta
serial conectada, o parametro `-Port` pode ser omitido. Consulte
`firmware/README.md` para a descricao de cada perfil.

---

## `serial-monitor.ps1`

Abre o monitor serial do ESP em `115200 baud`, detectando automaticamente a
porta USB e ignorando portas seriais Bluetooth:

```powershell
npm run monitor
```

Para escolher outra porta ou velocidade manualmente:

```powershell
npm run monitor -- -Port COM9
npm run monitor -- -Port COM9 -BaudRate 115200
```

Pressione `Ctrl+C` para fechar o monitor antes de gravar um novo firmware.
O comando mantem DTR e RTS desligados para nao prender o ESP32-S3 no bootloader.
Se o upload foi feito segurando `BOOT`, pressione `RESET/EN` uma vez, sem segurar
`BOOT`, para iniciar o firmware.

---

## `simulate-telemetria.mjs`

Simulador interativo de telemetria para testes e demonstrações. Conecta no Supabase
para buscar os dados reais da empresa (gateways, wearables e colaboradores) e injeta
telemetria via `POST /api/telemetria` — a mesma rota usada pelo ESP32 em produção.

Wearables cujo MAC começa com `AC:` são considerados reais e excluídos da simulação,
inclusive da seleção individual. A verificação também aceita `ac:` em minúsculas.

**Pré-requisitos:**

- Node.js 22+
- Servidor Next.js rodando (`npm run dev`)
- Arquivo `.env.local` configurado na raiz do projeto

**Uso:**

```bash
node --env-file=.env.local scripts/simulate-telemetria.mjs
```

**Comandos disponíveis no terminal interativo:**

| Comando          | Descrição                                       |
| ---------------- | ----------------------------------------------- |
| `telemetria on`  | Inicia a simulação (todos ou 1 colaborador)     |
| `telemetria off` | Para a simulação                                |
| `limpar`         | Apaga todas as telemetrias geradas nesta sessão |
| `help`           | Mostra os comandos disponíveis                  |
| `sair` / `exit`  | Para a simulação, oferece limpeza e encerra     |

**Dados gerados:**

O script gera valores realistas de:

- Frequência cardíaca (60–115 bpm)
- Temperatura corporal (36.0–38.5 °C)
- Temperatura ambiente (28.0–40.0 °C)
- Umidade relativa (40–80%)

O nível de alerta é calculado automaticamente:

| Nível | Status  | Condição                      |
| ----- | ------- | ----------------------------- |
| 0     | Normal  | T.Corp < 37.0 **e** FC < 90   |
| 1     | Atenção | T.Corp ≥ 37.0 **ou** FC ≥ 90  |
| 2     | Crítico | T.Corp ≥ 37.8 **ou** FC ≥ 105 |

> **Nota:** Todas as telemetrias inseridas são rastreadas por ID. Ao encerrar, o script oferece a opção de apagá-las para não poluir o banco de dados.

---

## `check-env.mjs`

Verifica se todas as variáveis de ambiente obrigatórias estão definidas antes do build.
Utilizado na pipeline de CI (GitHub Actions) para garantir que o deploy não falhe por falta de configuração.

**Variáveis verificadas:**

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_PUBLISHABLE_KEY`
- `BYPASS_SUPABASE_KEY`

**Uso (executado automaticamente pela CI):**

```bash
node scripts/check-env.mjs
```
