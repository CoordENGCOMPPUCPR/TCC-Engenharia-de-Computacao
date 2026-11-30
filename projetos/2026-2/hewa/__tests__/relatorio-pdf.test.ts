import { describe, expect, it, vi } from 'vitest'
import { jsPDF } from 'jspdf'
import { buildHistoricalReport } from '@/lib/relatorio/build-report'
import { buildHistoricalReportPdf, createHistoricalReportPdfBlob } from '@/lib/relatorio/pdf'
import { addDailyEvolution } from '@/lib/relatorio/pdf/tabelas'
import type {
  ReportCollaboratorSource,
  ReportPeriod,
  ReportTelemetryReading,
} from '@/types/relatorios'

const period: ReportPeriod = {
  start: '2026-08-10T00:00:00.000Z',
  end: '2026-08-16T23:59:59.999Z',
  days: 7,
}

const collaborators: ReportCollaboratorSource[] = [
  { id: 'maria', nome: 'Maria Silva', idade: 34, cargo: 'Operadora', setor: 'Forja' },
]

const readings: ReportTelemetryReading[] = [
  {
    id_colaborador: 'maria',
    timestamp_coleta: '2026-08-12T10:00:00.000Z',
    nivel_alerta: 1,
    status_alerta: 'atencao',
    frequencia_cardiaca: 105,
    temperatura_corporal: 37.4,
    temperatura_ambiente: 36,
    umidade_relativa: 62,
  },
  {
    id_colaborador: 'maria',
    timestamp_coleta: '2026-08-12T10:00:10.000Z',
    nivel_alerta: 2,
    status_alerta: 'critico',
    frequencia_cardiaca: 118,
    temperatura_corporal: 38.1,
    temperatura_ambiente: 38,
    umidade_relativa: 65,
  },
]

describe('Exportação do relatório em PDF', () => {
  it('omite dias vazios da tabela e informa os intervalos sem leituras', () => {
    const report = buildHistoricalReport(readings, collaborators, period, 'maria')
    const document = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
    const text = vi.spyOn(document, 'text')

    addDailyEvolution(document, report)

    expect(
      text.mock.calls.some(([content]) =>
        JSON.stringify(content).includes(
          'Sem leituras: de 10/08/2026 a 11/08/2026; de 13/08/2026 a 16/08/2026.',
        ),
      ),
    ).toBe(true)
    expect(document.output()).toContain('(12/08/2026)')
    expect(document.output()).not.toContain('(10/08/2026)')
  })

  it('compacta o relatório individual em duas páginas com o detalhamento dos episódios', () => {
    const report = buildHistoricalReport(readings, collaborators, period, 'maria')
    const document = buildHistoricalReportPdf(report)

    expect(document.getNumberOfPages()).toBe(2)
    expect(document.output('arraybuffer').byteLength).toBeGreaterThan(1_000)
    expect(document.output()).toContain('/Subtype /Image')
  })

  it('gera um Blob para a pré-visualização e download do mesmo arquivo', () => {
    const report = buildHistoricalReport(readings, collaborators, period, 'maria')
    const blob = createHistoricalReportPdfBlob(report)

    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(1_000)
  })
})
