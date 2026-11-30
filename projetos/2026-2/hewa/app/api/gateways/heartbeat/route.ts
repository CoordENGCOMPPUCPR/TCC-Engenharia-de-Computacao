import { isValidMacAddress, normalizeMacAddress } from '@/lib/mac-address'
import { createServiceRoleClient } from '@/utils/supabase/admin'

/** Registra presenca autenticada, mesmo sem telemetria de wearables. */
export async function POST(request: Request) {
  const authorization = request.headers.get('Authorization') ?? ''
  const secret = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  const mac = normalizeMacAddress(request.headers.get('X-Gateway-MAC') ?? '')

  if (!secret || !isValidMacAddress(mac)) {
    return Response.json({ error: 'Credenciais do gateway invalidas.' }, { status: 401 })
  }

  try {
    const supabase = createServiceRoleClient()
    const { data: gateway, error } = await supabase
      .from('gateways')
      .select('id, id_empresa, ativo, provisionado')
      .eq('gateway_secret', secret)
      .eq('mac_address', mac)
      .maybeSingle()

    if (error) {
      return Response.json({ error: 'Nao foi possivel consultar o gateway.' }, { status: 500 })
    }
    if (!gateway) {
      return Response.json({ error: 'Gateway nao autorizado.' }, { status: 401 })
    }
    if (!gateway.ativo || !gateway.id_empresa || !gateway.provisionado) {
      return Response.json({ error: 'Gateway indisponivel para operacao.' }, { status: 403 })
    }

    const { data: updated, error: updateError } = await supabase
      .from('gateways')
      .update({ ultimo_contato: new Date().toISOString() })
      .eq('id', gateway.id)
      .eq('ativo', true)
      .eq('provisionado', true)
      .eq('id_empresa', gateway.id_empresa)
      .select('id')
      .maybeSingle()

    if (updateError) {
      return Response.json({ error: 'Nao foi possivel registrar o contato.' }, { status: 500 })
    }
    if (!updated) {
      return Response.json({ error: 'Gateway indisponivel para operacao.' }, { status: 403 })
    }
    return new Response(null, { status: 204 })
  } catch {
    return Response.json({ error: 'Nao foi possivel registrar o contato.' }, { status: 500 })
  }
}
