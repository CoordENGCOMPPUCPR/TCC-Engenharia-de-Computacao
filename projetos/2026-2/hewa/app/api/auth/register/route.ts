import type { NextRequest } from 'next/server'
import { createClient } from '@/utils/supabase/server'
import { ensureEmpresaForUser } from '@/utils/supabase/ensure-empresa'

export async function POST(request: NextRequest) {
  const { email, password, nome, cnpj } = await request.json()

  if (!email || !password || !nome) {
    return Response.json({ error: 'Campos obrigatórios faltando' }, { status: 400 })
  }

  // Validação de senha no backend
  const hasMinLength = password.length >= 8
  const hasUppercase = /[A-Z]/.test(password)
  const hasNumber = /\d/.test(password)

  if (!hasMinLength || !hasUppercase || !hasNumber) {
    return Response.json(
      { error: 'A senha deve ter no mínimo 8 caracteres, uma letra maiúscula e um número.' },
      { status: 400 },
    )
  }

  // Cria o usuário e passa os dados para o trigger no banco
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password: password,
    options: {
      data: {
        nome: nome.trim(),
        cnpj: cnpj?.trim() || null,
      },
    },
  })

  if (error) {
    console.error('[API Auth Register ERRO]', error.message)
    return Response.json(
      { error: 'Não foi possível processar o registro no momento.' },
      { status: 400 },
    )
  }

  if (data.session && data.user) {
    const { error: empresaError } = await ensureEmpresaForUser(data.user)

    if (empresaError) {
      console.error('[API Auth Register Empresa ERRO]', empresaError)
      return Response.json(
        { error: 'Conta criada, mas nao foi possivel preparar a empresa.' },
        { status: 500 },
      )
    }
  }

  return Response.json(data, { status: 201 })
}
