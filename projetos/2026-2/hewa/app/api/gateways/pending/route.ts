import { createServiceRoleClient } from '@/utils/supabase/admin'
import { createClient } from '@/utils/supabase/server'

const RECENT_GATEWAY_WINDOW_MS = 2 * 60 * 1000

/** Lista gateways sem empresa que anunciaram presenca recentemente. */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return Response.json({ error: 'Nao autorizado.' }, { status: 401 })
  }

  const detectedAfter = new Date(Date.now() - RECENT_GATEWAY_WINDOW_MS).toISOString()
  const supabaseAdmin = createServiceRoleClient()
  const { data, error } = await supabaseAdmin
    .from('gateways')
    .select('id, mac_address, ultimo_contato')
    .is('id_empresa', null)
    .eq('ativo', true)
    .eq('provisionado', false)
    .gte('ultimo_contato', detectedAfter)
    .order('ultimo_contato', { ascending: false })

  if (error) {
    console.error('[API Gateways Pendentes GET ERRO]', error.message)
    return Response.json({ error: 'Nao foi possivel buscar gateways detectados.' }, { status: 500 })
  }

  return Response.json(data, { headers: { 'Cache-Control': 'no-store' } })
}
