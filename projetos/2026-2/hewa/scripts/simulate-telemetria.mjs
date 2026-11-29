#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * ============================================================
 *  HeWa — Simulador de Telemetria Interativo
 * ============================================================
 *
 * Conecta no Supabase para buscar empresa, gateways, wearables
 * e colaboradores, depois injeta telemetria via POST /api/telemetria
 * (mesma rota que o ESP32 usa).
 *
 * Uso:
 *   node --env-file=.env.local scripts/simulate-telemetria.mjs
 *
 * Comandos no terminal:
 *   telemetria on   → inicia a simulação (escolha todos ou 1)
 *   telemetria off  → para a simulação
 *   limpar          → apaga TODAS as telemetrias geradas nesta sessão
 *   sair / exit     → para, limpa e encerra
 *
 * Variáveis de ambiente (carregadas via --env-file do .env.local):
 *   NEXT_PUBLIC_SUPABASE_URL  — URL do projeto Supabase
 *   BYPASS_SUPABASE_KEY       — Service Role Key (admin)
 *
 * ============================================================
 */

import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'readline'

// 1. CONFIGURAÇÃO
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_KEY = process.env.BYPASS_SUPABASE_KEY

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ NEXT_PUBLIC_SUPABASE_URL e/ou BYPASS_SUPABASE_KEY não definidas.')
  console.error('   Execute com: node --env-file=.env.local scripts/simulate-telemetria.mjs')
  process.exit(1)
}

const API_BASE = 'http://localhost:3000'
const EMPRESA_NOME = 'HeWa Engenharia'
const INTERVALO_MS = 5_000 // 5 segundos entre cada envio

// 2. ESTADO GLOBAL
let running = false
let timers = []
let sequenceCounters = {}
const insertedIds = []

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const rl = createInterface({ input: process.stdin, output: process.stdout })
const ask = (q) => new Promise((res) => rl.question(q, res))

// 3. GERAÇÃO DE DADOS SIMULADOS
const EMOJI = { critico: '🔴', atencao: '🟡', normal: '🟢' }

function isRealWearable(wearable) {
  return /^AC:/i.test(wearable.mac_address.trim())
}

function randomBetween(min, max, decimals = 1) {
  return Number((Math.random() * (max - min) + min).toFixed(decimals))
}

/**
 * Classifica o nível de alerta com base nos sinais vitais.
 *
 * Escala do HeWa (inteira):
 *   0 = Normal (Monitorado)
 *   1 = Em Atenção
 *   2 = Estado Crítico
 */
function classifyAlert(tempCorporal, frequenciaCardiaca) {
  if (tempCorporal >= 37.8 || frequenciaCardiaca >= 105) return { nivel: 2, status: 'critico' }
  if (tempCorporal >= 37.0 || frequenciaCardiaca >= 90) return { nivel: 1, status: 'atencao' }
  return { nivel: 0, status: 'normal' }
}

function generatePayload(wearableMac) {
  const tempCorporal = randomBetween(36.0, 38.5)
  const fc = Math.floor(randomBetween(60, 115, 0))
  const alerta = classifyAlert(tempCorporal, fc)

  return {
    mac_address: wearableMac,
    numero_sequencia: 0,
    timestamp_coleta: new Date().toISOString(),
    nivel_alerta: alerta.nivel,
    status_alerta: alerta.status,
    frequencia_cardiaca: fc,
    temperatura_corporal: tempCorporal,
    temperatura_ambiente: randomBetween(28.0, 40.0),
    umidade_relativa: randomBetween(40.0, 80.0),
  }
}

// 4. COMUNICAÇÃO COM A API

/** Envia um pacote de telemetria para POST /api/telemetria */
async function sendTelemetry(gateway, wearable) {
  if (isRealWearable(wearable)) return

  if (!sequenceCounters[wearable.id]) sequenceCounters[wearable.id] = 1

  const payload = generatePayload(wearable.mac_address)
  payload.numero_sequencia = sequenceCounters[wearable.id]++

  try {
    const res = await fetch(`${API_BASE}/api/telemetria`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gateway.gateway_secret}`,
        'X-Gateway-MAC': gateway.mac_address,
      },
      body: JSON.stringify(payload),
    })

    const data = await res.json()

    if (res.ok) {
      if (data.id) insertedIds.push(data.id)

      const nome = wearable._colaborador_nome || wearable.mac_address
      const emoji = EMOJI[payload.status_alerta] || '⚪'

      console.log(
        `  ${emoji} [#${payload.numero_sequencia}] ${nome} → ` +
          `FC: ${payload.frequencia_cardiaca}bpm | ` +
          `T.Corp: ${payload.temperatura_corporal}°C | ` +
          `T.Amb: ${payload.temperatura_ambiente}°C | ` +
          `Umid: ${payload.umidade_relativa}% | ` +
          `Alerta: ${payload.status_alerta} (${payload.nivel_alerta})`,
      )
    } else {
      console.error(`  ❌ Erro (${res.status}): ${JSON.stringify(data)}`)
    }
  } catch (err) {
    console.error(`  ❌ Falha na conexão: ${err.message}`)
    console.error('     Certifique-se de que o servidor Next.js está rodando (npm run dev)')
  }
}

// 5. CONSULTA AO SUPABASE

/** Busca empresa, gateways, colaboradores e wearables no Supabase */
async function fetchEmpresaData() {
  console.log(`\n🔍 Buscando empresa "${EMPRESA_NOME}"...`)

  // Empresa
  const { data: empresas, error: empErr } = await supabase
    .from('empresas')
    .select('id, nome')
    .ilike('nome', `%${EMPRESA_NOME}%`)

  if (empErr || !empresas?.length) {
    console.error(`❌ Empresa "${EMPRESA_NOME}" não encontrada.`)
    if (empErr) console.error('   Erro:', empErr.message)
    return null
  }

  const empresa = empresas[0]
  console.log(`✅ Empresa: ${empresa.nome} (${empresa.id})`)

  // Gateways ativos e provisionados
  const { data: gateways } = await supabase
    .from('gateways')
    .select('id, nome, mac_address, gateway_secret, ativo, provisionado')
    .eq('id_empresa', empresa.id)
    .eq('ativo', true)
    .eq('provisionado', true)

  if (!gateways?.length) {
    console.error('❌ Nenhum gateway ativo/provisionado encontrado.')
    return null
  }

  console.log(`📡 Gateways (${gateways.length}):`)
  gateways.forEach((g) => console.log(`   • ${g.nome} (MAC: ${g.mac_address})`))

  // Colaboradores
  const { data: colaboradores } = await supabase
    .from('colaboradores')
    .select('id, nome, cargo, setor')
    .eq('id_empresa', empresa.id)

  // Wearables vinculados a colaboradores
  const { data: linkedWearables } = await supabase
    .from('wearables')
    .select('id, mac_address, id_colaborador, ativo')
    .eq('id_empresa', empresa.id)
    .eq('ativo', true)
    .not('id_colaborador', 'is', null)

  const wearables = (linkedWearables ?? []).filter((wearable) => !isRealWearable(wearable))
  const realWearableCount = (linkedWearables?.length ?? 0) - wearables.length

  if (realWearableCount > 0) {
    console.log(
      `🔒 ${realWearableCount} wearable(s) real(is) com MAC AC: excluído(s) da simulação.`,
    )
  }

  if (!wearables.length) {
    console.error('❌ Nenhum wearable de simulação ativo vinculado a colaboradores encontrado.')
    return null
  }

  // Enriquecer wearables com dados do colaborador
  const colabMap = {}
  colaboradores?.forEach((c) => (colabMap[c.id] = c))

  wearables.forEach((w) => {
    const colab = colabMap[w.id_colaborador]
    w._colaborador_nome = colab ? colab.nome : '(sem vínculo)'
    w._colaborador = colab || null
  })

  console.log(`👷 Colaboradores com wearable (${wearables.length}):`)
  wearables.forEach((w, i) =>
    console.log(`   ${i + 1}. ${w._colaborador_nome} (Wearable MAC: ${w.mac_address})`),
  )

  return { empresa, gateways, wearables, colaboradores }
}

// 6. CONTROLE DA SIMULAÇÃO

function startTelemetry(gateway, wearables) {
  if (running) {
    console.log('⚠️  Telemetria já está rodando. Digite "telemetria off" primeiro.')
    return
  }

  running = true
  sequenceCounters = {}

  console.log(`\n🚀 Telemetria ON — ${wearables.length} wearable(s) a cada ${INTERVALO_MS / 1000}s`)
  console.log('   Digite "telemetria off" para parar.\n')

  // Disparo imediato + intervalo
  const send = () => wearables.forEach((w) => sendTelemetry(gateway, w))
  send()
  timers.push(setInterval(send, INTERVALO_MS))
}

function stopTelemetry() {
  if (!running) {
    console.log('⚠️  Telemetria não está rodando.')
    return
  }

  timers.forEach(clearInterval)
  timers = []
  running = false
  console.log(`\n⛔ Telemetria OFF — ${insertedIds.length} registros inseridos nesta sessão.\n`)
}

// 7. LIMPEZA DE DADOS

/** Apaga todas as telemetrias inseridas nesta sessão (em lotes de 50) */
async function cleanupTelemetry() {
  if (insertedIds.length === 0) {
    console.log('🧹 Nenhuma telemetria para limpar nesta sessão.')
    return
  }

  const total = insertedIds.length
  console.log(`\n🧹 Apagando ${total} telemetria(s) inserida(s) nesta sessão...`)

  const BATCH_SIZE = 50
  let deleted = 0

  for (let i = 0; i < total; i += BATCH_SIZE) {
    const batch = insertedIds.slice(i, i + BATCH_SIZE)
    const { error } = await supabase.from('telemetria').delete().in('id', batch)

    if (error) {
      console.error(`  ❌ Erro ao apagar lote: ${error.message}`)
    } else {
      deleted += batch.length
    }
  }

  console.log(`✅ ${deleted}/${total} telemetria(s) apagada(s) com sucesso.`)
  insertedIds.length = 0
}

// 8. INTERFACE DO TERMINAL
async function showMenu(data) {
  const gateway = data.gateways[0]
  const { wearables } = data

  console.log('\n─────────────────────────────────────────────')
  console.log('  Escolha o modo de simulação:')
  console.log('─────────────────────────────────────────────')
  console.log('  1. Todos os colaboradores elegíveis para simulação')
  console.log('  2. Um colaborador específico')
  console.log('─────────────────────────────────────────────')

  const choice = (await ask('  Opção (1 ou 2): ')).trim()

  if (choice === '1') {
    startTelemetry(gateway, wearables)
    return
  }

  if (choice === '2') {
    console.log('\n  Selecione o colaborador:')
    wearables.forEach((w, i) => {
      console.log(`    ${i + 1}. ${w._colaborador_nome} (${w._colaborador?.cargo || 'N/A'})`)
    })

    const num = parseInt((await ask(`  Número (1-${wearables.length}): `)).trim(), 10)

    if (num >= 1 && num <= wearables.length) {
      startTelemetry(gateway, [wearables[num - 1]])
    } else {
      console.log('  ❌ Opção inválida.')
    }
    return
  }

  console.log('  ❌ Opção inválida.')
}

function printHelp() {
  console.log('\n📋 Comandos disponíveis:')
  console.log('   telemetria on   → iniciar simulação')
  console.log('   telemetria off  → parar simulação')
  console.log('   limpar          → apagar telemetrias desta sessão')
  console.log('   sair / exit     → parar, limpar e encerrar\n')
}

async function handleCommand(cmd, data) {
  switch (cmd) {
    case 'telemetria on':
      await showMenu(data)
      break
    case 'telemetria off':
      stopTelemetry()
      break
    case 'limpar':
      if (running) stopTelemetry()
      await cleanupTelemetry()
      break
    case 'sair':
    case 'exit':
      if (running) stopTelemetry()
      if (insertedIds.length > 0) {
        const resp = await ask(
          `🗑️  Deseja apagar as ${insertedIds.length} telemetrias inseridas? (s/n): `,
        )
        if (resp.trim().toLowerCase() === 's') await cleanupTelemetry()
      }
      console.log('👋 Encerrando simulador.')
      rl.close()
      process.exit(0)
      break
    case 'help':
      printHelp()
      break
    default:
      if (cmd) console.log('❓ Comando não reconhecido. Digite "help" para ver os comandos.')
  }
}

// 9. PONTO DE ENTRADA

async function main() {
  console.log('╔══════════════════════════════════════════════╗')
  console.log('║     🌡️  HeWa — Simulador de Telemetria       ║')
  console.log('╚══════════════════════════════════════════════╝')

  const data = await fetchEmpresaData()
  if (!data) {
    rl.close()
    process.exit(1)
  }

  printHelp()

  rl.on('line', (input) => handleCommand(input.trim().toLowerCase(), data))
}

main()
