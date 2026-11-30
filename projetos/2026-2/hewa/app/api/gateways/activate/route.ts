import { randomBytes } from 'node:crypto'
import { isValidMacAddress, normalizeMacAddress } from '@/lib/mac-address'
import { createServiceRoleClient } from '@/utils/supabase/admin'

const pendingResponse = (mac_address: string) =>
  Response.json({ status: 'aguardando_vinculo', mac_address }, { status: 202 })

/** Detecta a placa e entrega sua credencial depois do vinculo com uma empresa. */
export async function POST(request: Request) {
  const mac_address = normalizeMacAddress(request.headers.get('X-Gateway-MAC') ?? '')

  if (!isValidMacAddress(mac_address)) {
    return Response.json({ error: 'MAC do gateway invalido.' }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const { data: gateway, error: gatewayError } = await supabase
    .from('gateways')
    .select('id, id_empresa, gateway_secret, ativo, provisionado')
    .eq('mac_address', mac_address)
    .maybeSingle()

  if (gatewayError) {
    console.error('[API Gateway Activate ERRO]', gatewayError.message)
    return Response.json({ error: 'Nao foi possivel ativar o gateway.' }, { status: 500 })
  }

  if (!gateway) {
    const gateway_secret = `hewa_gw_${randomBytes(24).toString('hex')}`
    const { error: discoveryError } = await supabase.from('gateways').insert({
      id_empresa: null,
      nome: 'Gateway detectado',
      mac_address,
      gateway_secret,
      provisionado: false,
      ativo: true,
      ultimo_contato: new Date().toISOString(),
    })

    if (discoveryError && discoveryError.code !== '23505') {
      console.error('[API Gateway Activate DESCOBERTA ERRO]', discoveryError.message)
      return Response.json({ error: 'Nao foi possivel detectar o gateway.' }, { status: 500 })
    }

    return pendingResponse(mac_address)
  }

  if (!gateway.ativo) {
    return Response.json({ error: 'Gateway desativado.' }, { status: 403 })
  }

  if (!gateway.id_empresa) {
    const { error: contactError } = await supabase
      .from('gateways')
      .update({ ultimo_contato: new Date().toISOString() })
      .eq('id', gateway.id)
      .is('id_empresa', null)

    if (contactError) {
      console.error('[API Gateway Activate CONTATO ERRO]', contactError.message)
      return Response.json({ error: 'Nao foi possivel atualizar o gateway.' }, { status: 500 })
    }

    return pendingResponse(mac_address)
  }

  if (gateway.provisionado) {
    return Response.json({ error: 'Gateway ja provisionado.' }, { status: 409 })
  }

  const { data: activated, error: activationError } = await supabase
    .from('gateways')
    .update({ provisionado: true, ultimo_contato: new Date().toISOString() })
    .eq('id', gateway.id)
    .eq('provisionado', false)
    .select('id')
    .maybeSingle()

  if (activationError) {
    console.error('[API Gateway Activate UPDATE ERRO]', activationError.message)
    return Response.json({ error: 'Nao foi possivel concluir a ativacao.' }, { status: 500 })
  }

  if (!activated) {
    return Response.json({ error: 'Gateway ja provisionado.' }, { status: 409 })
  }

  return new Response(gateway.gateway_secret, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
