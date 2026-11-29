import { createClient } from '@/utils/supabase/server'

/** Retorna os wearables detectados que ainda nao possuem colaborador. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  const { data, error } = await supabase
    .from('wearables')
    .select('id, mac_address, ultimo_contato, ativo')
    .eq('id_empresa', user.id)
    .is('id_colaborador', null)
    .eq('ativo', true)
    .order('ultimo_contato', { ascending: false, nullsFirst: false })

  if (error) {
    console.error('[API Wearables GET ERRO]', error.message)
    return Response.json({ error: 'Nao foi possivel buscar os wearables.' }, { status: 500 })
  }

  return Response.json(data)
}
