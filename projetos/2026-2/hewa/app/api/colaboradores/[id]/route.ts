import type { NextRequest } from 'next/server'
import type { ColaboradorRequestBody, ColaboradorRouteContext } from '@/types/colaboradores'
import { createClient } from '@/utils/supabase/server'

/**
 * PATCH /api/colaboradores/[id]
 * Atualiza o colaborador e, quando solicitado, substitui sua placa fisica.
 */
export async function PATCH(request: NextRequest, ctx: ColaboradorRouteContext) {
  const { id } = await ctx.params
  let body: ColaboradorRequestBody

  try {
    body = (await request.json()) as ColaboradorRequestBody
  } catch {
    return Response.json({ error: 'Dados do colaborador invalidos.' }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 })

  const nome = typeof body.nome === 'string' ? body.nome.trim() : ''
  const idade = Number(body.idade)
  const cargo = typeof body.cargo === 'string' ? body.cargo.trim() : null
  const setor = typeof body.setor === 'string' ? body.setor.trim() : null
  const wearableId = typeof body.wearable_id === 'string' ? body.wearable_id || null : null

  if (!nome) {
    return Response.json({ error: 'Informe o nome do colaborador.' }, { status: 400 })
  }

  if (!Number.isInteger(idade) || idade < 18 || idade > 100) {
    return Response.json(
      { error: 'Informe uma idade valida entre 18 e 100 anos.' },
      { status: 400 },
    )
  }

  const { data, error } = await supabase.rpc('atualizar_colaborador_com_wearable', {
    p_colaborador_id: id,
    p_nome: nome,
    p_idade: idade,
    p_cargo: cargo,
    p_setor: setor,
    p_novo_wearable_id: wearableId,
  })

  if (error) {
    console.error('[API Colaboradores PATCH ERRO]', error.message)
    const status = error.code === 'P0002' ? 404 : error.code === '23505' ? 409 : 500
    return Response.json(
      {
        error:
          status === 404
            ? 'Colaborador ou wearable nao encontrado para esta empresa.'
            : status === 409
              ? 'Este wearable nao esta mais disponivel.'
              : 'Erro interno ao atualizar colaborador.',
      },
      { status },
    )
  }

  return Response.json({ id: data })
}

/**
 * DELETE /api/colaboradores/[id]
 * Remove um colaborador pelo ID.
 */
export async function DELETE(request: NextRequest, ctx: ColaboradorRouteContext) {
  const { id } = await ctx.params

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return Response.json({ error: 'Não autorizado' }, { status: 401 })

  const { error } = await supabase
    .from('colaboradores')
    .delete()
    .eq('id', id)
    .eq('id_empresa', user.id)

  if (error) {
    console.error('[API Colaboradores DELETE ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao excluir colaborador.' }, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
