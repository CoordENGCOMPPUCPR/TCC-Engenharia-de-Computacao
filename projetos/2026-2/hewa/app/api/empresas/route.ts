import type { NextRequest } from 'next/server'
import { createClient } from '@/utils/supabase/server'

/**
 * GET /api/empresas
 * Retorna todas as empresas cadastradas.
 */
export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('empresas')
    .select('id, nome, cnpj, email')
    .order('nome', { ascending: true })

  if (error) {
    console.error('[API Empresas GET ERRO]', error.message)
    return Response.json({ error: 'Erro interno ao buscar empresas.' }, { status: 500 })
  }

  return Response.json(data)
}

/**
 * POST /api/empresas
 * Cria uma nova empresa.
 * Body: { nome: string, cnpj?: string }
 */
export async function POST(request: NextRequest) {
  const body = await request.json()

  const { nome, cnpj, email } = body

  if (!nome || !email) {
    return Response.json({ error: 'Os campos "nome" e "email" são obrigatórios.' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('empresas')
    .insert({ nome, cnpj, email })
    .select('id, nome, cnpj, email')
    .single()

  if (error) {
    console.error('[API Empresas POST ERRO]', error.message)
    return Response.json(
      { error: 'Erro interno ao processar o cadastro da empresa.' },
      { status: 500 },
    )
  }

  return Response.json(data, { status: 201 })
}
