import type { NextRequest } from 'next/server'
import type { ProfileMetadata } from '@/types/dashboard'
import { createClient } from '@/utils/supabase/server'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const isValidPassword = (password: string) =>
  password.length >= 8 && /[A-Z]/.test(password) && /\d/.test(password)

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user?.email) {
    return Response.json({ error: 'Sessao invalida.' }, { status: 401 })
  }

  const { data: empresa, error: empresaError } = await supabase
    .from('empresas')
    .select('id, nome, cnpj, email')
    .eq('id', user.id)
    .single()

  if (empresaError || !empresa) {
    return Response.json({ error: 'Empresa nao encontrada.' }, { status: 404 })
  }

  let profileEmpresa = empresa
  if (empresa.email !== user.email) {
    const { data: syncedEmpresa } = await supabase
      .from('empresas')
      .update({ email: user.email })
      .eq('id', user.id)
      .select('id, nome, cnpj, email')
      .single()

    if (syncedEmpresa) profileEmpresa = syncedEmpresa
  }

  const metadata = user.user_metadata as ProfileMetadata | undefined
  const avatarUrl = typeof metadata?.avatar_url === 'string' ? metadata.avatar_url : null

  return Response.json({
    id: profileEmpresa.id,
    nome: profileEmpresa.nome,
    cnpj: profileEmpresa.cnpj,
    email: user.email,
    avatarUrl,
  })
}

export async function PATCH(request: NextRequest) {
  const body = await request.json()
  const nome = typeof body.nome === 'string' ? body.nome.trim() : ''
  const cnpj = typeof body.cnpj === 'string' && body.cnpj.trim() ? body.cnpj.trim() : null
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (nome.length < 2 || !emailPattern.test(email)) {
    return Response.json({ error: 'Informe um nome e e-mail validos.' }, { status: 400 })
  }

  if (password && !isValidPassword(password)) {
    return Response.json(
      { error: 'A senha deve ter 8 caracteres, uma letra maiuscula e um numero.' },
      { status: 400 },
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user?.email) {
    return Response.json({ error: 'Sessao invalida.' }, { status: 401 })
  }

  const emailChanged = user.email !== email
  const { data: authData, error: authError } = await supabase.auth.updateUser({
    data: { ...user.user_metadata, nome },
    ...(emailChanged ? { email } : {}),
    ...(password ? { password } : {}),
  })

  if (authError) {
    console.error('[API Perfil Auth ERRO]', authError.message)
    return Response.json(
      { error: 'Nao foi possivel atualizar os dados de acesso.' },
      { status: 400 },
    )
  }

  const emailUpdatedImmediately = !emailChanged || authData.user.email === email
  const { error: empresaError } = await supabase
    .from('empresas')
    .update({
      nome,
      cnpj,
      ...(emailUpdatedImmediately ? { email } : {}),
    })
    .eq('id', user.id)

  if (empresaError) {
    console.error('[API Perfil Empresa ERRO]', empresaError.message)
    return Response.json(
      { error: 'Dados de acesso atualizados, mas a empresa nao foi salva.' },
      { status: 500 },
    )
  }

  const metadata = authData.user.user_metadata as ProfileMetadata | undefined
  const avatarUrl = typeof metadata?.avatar_url === 'string' ? metadata.avatar_url : null

  return Response.json({
    profile: {
      id: user.id,
      nome,
      cnpj,
      email: authData.user.email ?? user.email,
      avatarUrl,
    },
    requiresEmailConfirmation: emailChanged && !emailUpdatedImmediately,
  })
}
