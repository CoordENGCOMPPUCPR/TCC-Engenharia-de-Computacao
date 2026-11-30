import type { GatewayRequestBody } from '@/types/gateways'
import { createServiceRoleClient } from '@/utils/supabase/admin'
import { createClient } from '@/utils/supabase/server'

/** Lista somente os gateways pertencentes a empresa autenticada. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('gateways')
    .select('id, nome, mac_address, provisionado, ativo, criado_em, ultimo_contato')
    .eq('id_empresa', user.id)
    .order('criado_em', { ascending: false })

  if (error) {
    console.error('[API Gateways GET ERRO]', error.message)
    return Response.json({ error: 'Nao foi possivel buscar os gateways.' }, { status: 500 })
  }

  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
}

/** Vincula um gateway detectado a empresa autenticada. */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  let body: GatewayRequestBody
  try {
    body = (await request.json()) as GatewayRequestBody
  } catch {
    return Response.json({ error: 'Dados do gateway invalidos.' }, { status: 400 })
  }

  const nome = typeof body.nome === 'string' ? body.nome.trim() : ''
  const gateway_id = typeof body.gateway_id === 'string' ? body.gateway_id.trim() : ''

  if (!nome) {
    return Response.json({ error: 'Informe o nome do gateway.' }, { status: 400 })
  }

  if (!gateway_id) {
    return Response.json({ error: 'Selecione um gateway detectado.' }, { status: 400 })
  }

  const supabaseAdmin = createServiceRoleClient()
  const { data, error } = await supabaseAdmin
    .from('gateways')
    .update({ id_empresa: user.id, nome })
    .eq('id', gateway_id)
    .is('id_empresa', null)
    .eq('ativo', true)
    .select('id, nome, mac_address, provisionado, ativo, criado_em, ultimo_contato')
    .maybeSingle()

  if (error) {
    console.error('[API Gateways POST ERRO - Vinculo]', error.message)
    return Response.json({ error: 'Nao foi possivel vincular o gateway.' }, { status: 500 })
  }

  if (!data) {
    return Response.json(
      { error: 'Este gateway nao esta mais disponivel. Atualize a lista.' },
      { status: 409 },
    )
  }

  return Response.json(data, { status: 201 })
}
