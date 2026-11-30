import type { NextRequest } from 'next/server'
import { isValidMacAddress, normalizeMacAddress } from '@/lib/mac-address'
import { createClient } from '@/utils/supabase/server'
import { createServiceRoleClient } from '@/utils/supabase/admin'
import { isRiskDetails } from '@/lib/risk-details'

const ALERT_STATUS_BY_LEVEL = {
  0: 'normal',
  1: 'atencao',
  2: 'critico',
} as const

type AlertLevel = keyof typeof ALERT_STATUS_BY_LEVEL

function isAlertLevel(value: unknown): value is AlertLevel {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    Object.prototype.hasOwnProperty.call(ALERT_STATUS_BY_LEVEL, value)
  )
}

/**
 * GET /api/telemetria
 * Retorna os registros de telemetria para o painel.
 * Protegido pelo RLS nativo (requer usuário autenticado na mesma empresa).
 * Query params opcionais:
 *   - limit: limita o número de resultados (padrão: 100)
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const { searchParams } = new URL(request.url)
  const limit = Number(searchParams.get('limit') ?? '100')

  const { data, error } = await supabase
    .from('telemetria')
    .select('*, colaboradores(id, nome, cargo, setor)')
    .order('timestamp_coleta', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('[API Telemetria GET ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao buscar telemetria.' }, { status: 500 })
  }

  return Response.json(data)
}

/**
 * POST /api/telemetria
 * Recebe pacotes HTTP do Gateway e grava no Supabase com validação rígida.
 * Utiliza Service Role Key para ignorar o RLS e garantir imutabilidade.
 *
 * Header:
 *   Authorization: Bearer <gateway_secret>
 *
 * Body: {
 *   mac_address: string
 *   numero_sequencia: number
 *   timestamp_coleta: string (ISO 8601)
 *   nivel_alerta: number
 *   status_alerta: string
 *   frequencia_cardiaca: number
 *   temperatura_corporal: number
 *   temperatura_ambiente: number
 *   umidade_relativa: number
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Lê o Authorization Header (Gateway Secret)
    const authHeader = request.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return Response.json({ error: 'Missing or invalid Authorization header' }, { status: 401 })
    }
    const gatewaySecret = authHeader.split(' ')[1]
    const receivedGatewayMac = request.headers.get('X-Gateway-MAC') ?? ''
    const gatewayMac = normalizeMacAddress(receivedGatewayMac)

    if (!gatewaySecret || !isValidMacAddress(gatewayMac)) {
      return Response.json({ error: 'Missing or invalid gateway credentials' }, { status: 401 })
    }

    // 2. Inicializa o cliente Service Role
    const supabaseService = createServiceRoleClient()

    // 3. Autentica e valida o Gateway no banco de dados
    const { data: gateway, error: gatewayError } = await supabaseService
      .from('gateways')
      .select('id, id_empresa, ativo')
      .eq('gateway_secret', gatewaySecret)
      .eq('mac_address', gatewayMac)
      .single()

    if (gatewayError || !gateway) {
      return Response.json({ error: 'Unauthorized Gateway. Invalid secret.' }, { status: 401 })
    }
    if (!gateway.ativo) {
      return Response.json({ error: 'Gateway is disabled.' }, { status: 403 })
    }
    if (!gateway.id_empresa) {
      return Response.json({ error: 'Gateway sem empresa vinculada.' }, { status: 403 })
    }
    const gatewayEmpresaId = gateway.id_empresa

    const { error: gatewayContactError } = await supabaseService
      .from('gateways')
      .update({ ultimo_contato: new Date().toISOString() })
      .eq('id', gateway.id)

    if (gatewayContactError) {
      console.error('[API Telemetria POST ERRO - Contato gateway]', gatewayContactError.message)
    }

    // 4. Lê o Payload (Enviado pelo ESP32/Gateway)
    const body = await request.json()
    const {
      mac_address: receivedMac,
      numero_sequencia,
      timestamp_coleta,
      nivel_alerta,
      frequencia_cardiaca,
      temperatura_corporal,
      temperatura_ambiente,
      umidade_relativa,
      frequencia_cardiaca_valida,
      temperatura_contato_valida,
      ambiente_valido,
      risco_fisiologico_disponivel,
      simulacao,
      criterio_simulado,
      detalhes_risco,
    } = body

    if (!isAlertLevel(nivel_alerta)) {
      return Response.json(
        { error: 'Invalid nivel_alerta. Expected an integer between 0 and 2.' },
        { status: 400 },
      )
    }

    // Preserva a origem ficticia no campo textual existente, inclusive no historico.
    // O nivel numerico continua sendo a referencia para cores e classificacao.
    if (simulacao === true && !['hi', 'psi', 'fc'].includes(criterio_simulado)) {
      return Response.json({ error: 'Criterio simulado invalido.' }, { status: 400 })
    }
    const status_alerta =
      simulacao === true
        ? `sim_${ALERT_STATUS_BY_LEVEL[nivel_alerta]}_${criterio_simulado}`
        : ALERT_STATUS_BY_LEVEL[nivel_alerta]

    if (detalhes_risco !== undefined && detalhes_risco !== null) {
      if (!isRiskDetails(detalhes_risco)) {
        return Response.json({ error: 'Detalhes de risco invalidos.' }, { status: 400 })
      }
      const levels = [
        detalhes_risco.heat_index,
        detalhes_risco.pseudo_psi,
        detalhes_risco.fc_sustentada,
      ].flatMap((calculation) => (calculation ? [calculation.nivel] : []))
      if (Math.max(0, ...levels) !== nivel_alerta) {
        return Response.json(
          { error: 'Detalhes de risco divergem do nivel de alerta.' },
          { status: 400 },
        )
      }
    }

    if (!receivedMac) {
      return Response.json({ error: 'Missing mac_address in payload' }, { status: 400 })
    }

    const mac_address = normalizeMacAddress(String(receivedMac))

    if (!isValidMacAddress(mac_address)) {
      return Response.json({ error: 'Invalid wearable mac_address' }, { status: 400 })
    }

    // 5. Valida o Wearable (Placa ESP-NOW)
    const { data: wearable, error: wearableError } = await supabaseService
      .from('wearables')
      .select('id, id_empresa, id_colaborador, ativo')
      .eq('mac_address', mac_address)
      .maybeSingle()

    if (wearableError) {
      console.error('[API Telemetria POST ERRO - Wearable]', wearableError.message)
      return Response.json({ error: 'Erro ao consultar o wearable.' }, { status: 500 })
    }

    if (!wearable) {
      const { error: discoveryError } = await supabaseService.from('wearables').insert({
        id_empresa: gatewayEmpresaId,
        mac_address,
        ativo: true,
        ultimo_contato: new Date().toISOString(),
      })

      if (discoveryError) {
        console.error('[API Telemetria POST ERRO - Descoberta]', discoveryError.message)
        return Response.json({ error: 'Nao foi possivel registrar o wearable.' }, { status: 500 })
      }

      return Response.json({ status: 'aguardando_vinculo', mac_address }, { status: 202 })
    }

    if (wearable.id_empresa !== gatewayEmpresaId) {
      return Response.json({ error: 'Wearable pertence a outra empresa.' }, { status: 403 })
    }

    const { error: contactError } = await supabaseService
      .from('wearables')
      .update({ ultimo_contato: new Date().toISOString() })
      .eq('id', wearable.id)

    if (contactError) {
      console.error('[API Telemetria POST ERRO - Ultimo contato]', contactError.message)
    }

    if (!wearable.ativo) {
      return Response.json({ error: 'Wearable is disabled.' }, { status: 403 })
    }
    if (!wearable.id_colaborador) {
      return Response.json({ status: 'aguardando_vinculo', mac_address }, { status: 202 })
    }

    const { data: colaborador, error: colaboradorError } = await supabaseService
      .from('colaboradores')
      .select('idade')
      .eq('id', wearable.id_colaborador)
      .eq('id_empresa', gatewayEmpresaId)
      .single()

    if (colaboradorError || !colaborador) {
      console.error(
        '[API Telemetria POST ERRO - Colaborador]',
        colaboradorError?.message ?? 'Colaborador nao encontrado.',
      )
      return Response.json({ error: 'Nao foi possivel consultar o colaborador.' }, { status: 500 })
    }

    // 6. Insere a telemetria com as chaves estrangeiras perfeitamente amarradas
    const { data: telemetria, error: insertError } = await supabaseService
      .from('telemetria')
      .insert({
        id_gateway: gateway.id,
        id_wearable: wearable.id,
        id_colaborador: wearable.id_colaborador,
        numero_sequencia,
        timestamp_coleta,
        nivel_alerta,
        status_alerta,
        ...(detalhes_risco !== undefined ? { detalhes_risco } : {}),
        frequencia_cardiaca,
        temperatura_corporal,
        temperatura_ambiente,
        umidade_relativa,
        frequencia_cardiaca_valida:
          typeof frequencia_cardiaca_valida === 'boolean'
            ? frequencia_cardiaca_valida
            : Number(frequencia_cardiaca) > 0,
        temperatura_contato_valida:
          typeof temperatura_contato_valida === 'boolean'
            ? temperatura_contato_valida
            : Number(temperatura_corporal) > 0,
        ambiente_valido:
          typeof ambiente_valido === 'boolean'
            ? ambiente_valido
            : Number.isFinite(Number(temperatura_ambiente)) && Number(temperatura_ambiente) !== 0,
        risco_fisiologico_disponivel: risco_fisiologico_disponivel === true,
      })
      .select(
        'id, numero_sequencia, timestamp_coleta, nivel_alerta, status_alerta, frequencia_cardiaca, temperatura_corporal, temperatura_ambiente, umidade_relativa, frequencia_cardiaca_valida, temperatura_contato_valida, ambiente_valido, risco_fisiologico_disponivel, detalhes_risco, id_colaborador, id_wearable, id_gateway, criado_em',
      )
      .single()

    if (insertError) {
      console.error('[API Telemetria POST ERRO - Banco]', insertError.message)
      return Response.json({ error: 'Erro interno ao processar a telemetria.' }, { status: 500 })
    }

    const response = Response.json(telemetria, { status: 201 })
    if (colaborador.idade && colaborador.idade > 0 && colaborador.idade < 120) {
      response.headers.set('X-Worker-Age', String(colaborador.idade))
    }
    return response
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[API Telemetria POST ERRO FATAL]', message)
    return Response.json({ error: 'Erro interno do servidor.' }, { status: 500 })
  }
}
