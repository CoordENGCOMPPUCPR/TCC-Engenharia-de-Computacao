import { createClient } from '@/utils/supabase/server'
import {
  createHistoryAccumulator,
  HISTORY_DURATION_MS,
  MAX_CHART_COLLABORATORS,
} from '@/lib/dashboard-history'

export async function GET(request: Request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll('colaborador'))]
  if (
    ids.length === 0 ||
    ids.length > MAX_CHART_COLLABORATORS ||
    ids.some((id) => !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
  ) {
    return Response.json({ error: 'Selecione de 1 a 10 colaboradores válidos.' }, { status: 400 })
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Não autorizado.' }, { status: 401 })

  // O cliente da sessão mantém o RLS: IDs enviados pelo navegador nunca contornam o isolamento entre empresas.
  const to = Date.now()
  const from = to - HISTORY_DURATION_MS
  const accumulator = createHistoryAccumulator()
  const readingIds: string[] = []
  const pageSize = 1000
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('telemetria')
      .select(
        'id,id_colaborador,timestamp_coleta,nivel_alerta,frequencia_cardiaca,temperatura_corporal,temperatura_ambiente,umidade_relativa,frequencia_cardiaca_valida,temperatura_contato_valida,ambiente_valido',
      )
      .in('id_colaborador', ids)
      .gte('timestamp_coleta', new Date(from).toISOString())
      .lte('timestamp_coleta', new Date(to).toISOString())
      .order('timestamp_coleta', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)
    if (error) {
      console.error('[API Histórico]', error.message)
      return Response.json({ error: 'Não foi possível carregar o histórico.' }, { status: 500 })
    }
    accumulator.add(data ?? [])
    for (const reading of data ?? []) readingIds.push(reading.id)
    if (!data || data.length < pageSize) break
  }
  return Response.json({ from, to, points: accumulator.points(), readingIds })
}
