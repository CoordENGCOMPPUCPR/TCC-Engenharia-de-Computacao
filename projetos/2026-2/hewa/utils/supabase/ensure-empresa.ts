import type { AuthenticatedUser } from '@/types/auth'
import { createServiceRoleClient } from '@/utils/supabase/admin'

export async function ensureEmpresaForUser(user: AuthenticatedUser) {
  if (!user.email) {
    return { error: 'A conta autenticada não possui e-mail.' }
  }

  const supabase = createServiceRoleClient()
  const { data: empresa, error: buscaError } = await supabase
    .from('empresas')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()

  if (buscaError) {
    return { error: buscaError.message }
  }

  if (empresa) {
    return { error: null }
  }

  const nomeMetadata = user.user_metadata.nome
  const cnpjMetadata = user.user_metadata.cnpj
  const nome =
    typeof nomeMetadata === 'string' && nomeMetadata.trim()
      ? nomeMetadata.trim()
      : user.email.split('@')[0]
  const cnpj = typeof cnpjMetadata === 'string' && cnpjMetadata.trim() ? cnpjMetadata.trim() : null

  const { error: criaError } = await supabase
    .from('empresas')
    .insert({ id: user.id, email: user.email, nome, cnpj })

  return { error: criaError?.message ?? null }
}
