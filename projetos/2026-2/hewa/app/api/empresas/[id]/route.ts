import type { NextRequest } from 'next/server'
import { createClient } from '@/utils/supabase/server'

/**
 * PATCH /api/empresas/[id]
 * Atualiza parcialmente uma empresa.
 * Body: { nome?: string, cnpj?: string }
 */
export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const body = await request.json()

  const { nome, cnpj } = body

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('empresas')
    .update({ nome, cnpj })
    .eq('id', id)
    .select('id, nome, cnpj, email')
    .single()

  if (error) {
    console.error('[API Empresas PATCH ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao atualizar empresa.' }, { status: 500 })
  }

  return Response.json(data)
}

/**
 * DELETE /api/empresas/[id]
 * Remove uma empresa pelo ID.
 */
export async function DELETE(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  const supabase = await createClient()
  const { error } = await supabase.from('empresas').delete().eq('id', id)

  if (error) {
    console.error('[API Empresas DELETE ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao excluir empresa.' }, { status: 500 })
  }

  return new Response(null, { status: 204 })
}
