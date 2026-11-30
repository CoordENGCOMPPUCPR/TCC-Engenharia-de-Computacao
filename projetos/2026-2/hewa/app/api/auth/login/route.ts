import type { NextRequest } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { ensureEmpresaForUser } from '@/utils/supabase/ensure-empresa'

export async function POST(request: NextRequest) {
  const { email, password } = await request.json()

  if (!email || !password) {
    return Response.json({ error: 'E-mail e senha são obrigatórios' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    console.error('[API Auth Login ERRO]', error.message)
    return Response.json({ error: 'Credenciais inválidas ou erro na requisição.' }, { status: 401 })
  }

  if (data.user) {
    const { error: empresaError } = await ensureEmpresaForUser(data.user)

    if (empresaError) {
      console.error('[API Auth Login Empresa ERRO]', empresaError)
      return Response.json(
        { error: 'Nao foi possivel preparar os dados da empresa.' },
        { status: 500 },
      )
    }
  }

  return Response.json(data)
}
