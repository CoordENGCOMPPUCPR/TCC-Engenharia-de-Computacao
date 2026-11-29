import { randomBytes } from 'node:crypto'
import type { GatewayRouteContext, GatewayUpdateRequestBody } from '@/types/gateways'
import { createServiceRoleClient } from '@/utils/supabase/admin'
import { createClient } from '@/utils/supabase/server'

/** Atualiza o nome de um gateway da empresa autenticada. */
export async function PATCH(request: Request, context: GatewayRouteContext) {
  const { id } = await context.params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  let body: GatewayUpdateRequestBody
  try {
    body = (await request.json()) as GatewayUpdateRequestBody
  } catch {
    return Response.json({ error: 'Dados do gateway invalidos.' }, { status: 400 })
  }

  const nome = typeof body.nome === 'string' ? body.nome.trim() : ''

  if (!nome) {
    return Response.json({ error: 'Informe um nome valido.' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('gateways')
    .update({ nome })
    .eq('id', id)
    .eq('id_empresa', user.id)
    .select('id, nome, mac_address, provisionado, ativo, criado_em, ultimo_contato')
    .maybeSingle()

  if (error) {
    console.error('[API Gateways PATCH ERRO]', error.message)
    return Response.json({ error: 'Nao foi possivel atualizar o gateway.' }, { status: 500 })
  }

  if (!data) {
    return Response.json({ error: 'Gateway nao encontrado.' }, { status: 404 })
  }

  return Response.json(data)
}

/** Remove o vinculo com a empresa sem apagar as telemetrias historicas. */
export async function DELETE(_request: Request, context: GatewayRouteContext) {
  const { id } = await context.params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  const supabaseAdmin = createServiceRoleClient()
  const gateway_secret = `hewa_gw_${randomBytes(24).toString('hex')}`
  const { data, error } = await supabaseAdmin
    .from('gateways')
    .update({
      id_empresa: null,
      nome: 'Gateway detectado',
      gateway_secret,
      provisionado: false,
      ativo: true,
      ultimo_contato: null,
    })
    .eq('id', id)
    .eq('id_empresa', user.id)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('[API Gateways DELETE ERRO]', error.message)
    return Response.json({ error: 'Nao foi possivel excluir o gateway.' }, { status: 500 })
  }

  if (!data) {
    return Response.json({ error: 'Gateway nao encontrado.' }, { status: 404 })
  }

  return new Response(null, { status: 204 })
}
