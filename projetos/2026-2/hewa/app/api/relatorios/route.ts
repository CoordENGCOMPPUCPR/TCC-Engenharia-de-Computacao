import type { NextRequest } from 'next/server'
import { buildHistoricalReport } from '@/lib/relatorio/build-report'
import { createClient } from '@/utils/supabase/server'
import type {
  ReportCollaboratorSource,
  ReportPeriod,
  ReportPeriodDays,
  ReportTelemetryReading,
} from '@/types/relatorios'

const PAGE_SIZE = 1000

function isReportPeriodDays(value: number): value is ReportPeriodDays {
  return value === 7 || value === 14 || value === 30
}

function createPeriod(days: ReportPeriodDays): ReportPeriod {
  const end = new Date()
  const start = new Date(end)
  start.setUTCHours(0, 0, 0, 0)
  start.setUTCDate(start.getUTCDate() - (days - 1))

  return {
    start: start.toISOString(),
    end: end.toISOString(),
    days,
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return Response.json({ error: 'Usuário não autenticado.' }, { status: 401 })
    }

    const requestedDays = Number(request.nextUrl.searchParams.get('periodo') ?? '7')
    const selectedCollaboratorId = request.nextUrl.searchParams.get('colaborador') || null

    if (!isReportPeriodDays(requestedDays)) {
      return Response.json({ error: 'Período inválido. Use 7, 14 ou 30 dias.' }, { status: 400 })
    }

    const { data: collaboratorData, error: collaboratorError } = await supabase
      .from('colaboradores')
      .select('id, nome, idade, cargo, setor')
      .order('nome', { ascending: true })

    if (collaboratorError) {
      console.error('[API Relatórios - Colaboradores]', collaboratorError.message)
      return Response.json(
        { error: 'Não foi possível consultar os colaboradores.' },
        { status: 500 },
      )
    }

    const collaborators = (collaboratorData ?? []) as ReportCollaboratorSource[]

    if (
      selectedCollaboratorId &&
      !collaborators.some((collaborator) => collaborator.id === selectedCollaboratorId)
    ) {
      return Response.json(
        { error: 'Colaborador não encontrado para esta empresa.' },
        { status: 404 },
      )
    }

    const period = createPeriod(requestedDays)
    const readings: ReportTelemetryReading[] = []
    let page = 0
    let hasMoreRows = true

    while (hasMoreRows) {
      const firstRow = page * PAGE_SIZE
      const lastRow = firstRow + PAGE_SIZE - 1
      let query = supabase
        .from('telemetria')
        .select(
          'timestamp_coleta, nivel_alerta, status_alerta, frequencia_cardiaca, temperatura_corporal, temperatura_ambiente, umidade_relativa, frequencia_cardiaca_valida, temperatura_contato_valida, ambiente_valido, risco_fisiologico_disponivel, id_colaborador',
        )
        .gte('timestamp_coleta', period.start)
        .lte('timestamp_coleta', period.end)
        .order('timestamp_coleta', { ascending: true })

      if (selectedCollaboratorId) {
        query = query.eq('id_colaborador', selectedCollaboratorId)
      }

      const { data, error } = await query.range(firstRow, lastRow)

      if (error) {
        console.error('[API Relatórios - Telemetria]', error.message)
        return Response.json({ error: 'Não foi possível consultar o histórico.' }, { status: 500 })
      }

      const currentRows = (data ?? []) as ReportTelemetryReading[]
      readings.push(...currentRows)
      hasMoreRows = currentRows.length === PAGE_SIZE
      page += 1
    }

    return Response.json(
      buildHistoricalReport(readings, collaborators, period, selectedCollaboratorId),
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[API Relatórios - Erro fatal]', message)
    return Response.json({ error: 'Erro interno ao gerar o relatório.' }, { status: 500 })
  }
}
