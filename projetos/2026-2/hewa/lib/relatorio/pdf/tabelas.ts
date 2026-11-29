import { autoTable } from 'jspdf-autotable'
import type { jsPDF } from 'jspdf'
import type { HistoricalReport, ReportPdfDocument } from '@/types/relatorios'
import {
  colors,
  drawHeader,
  drawSectionTitle,
  formatDate,
  formatMetric,
  percentage,
  riskLabels,
  setText,
} from './theme'

const tableStyles = {
  font: 'helvetica',
  fontSize: 7,
  cellPadding: 2.1,
  textColor: colors.navy,
  lineWidth: 0,
  valign: 'middle' as const,
}

function missingDayRanges(report: HistoricalReport) {
  const dates = report.dailyMetrics
    .filter((day) => day.readings === 0)
    .map((day) => day.date)
    .sort()
  const ranges: { start: string; end: string }[] = []

  for (const date of dates) {
    const last = ranges[ranges.length - 1]
    if (
      last &&
      Date.parse(`${date}T00:00:00Z`) - Date.parse(`${last.end}T00:00:00Z`) === 86_400_000
    ) {
      last.end = date
    } else {
      ranges.push({ start: date, end: date })
    }
  }

  return ranges
    .map(({ start, end }) => {
      const first = formatDate(`${start}T12:00:00Z`)
      return start === end ? first : `de ${first} a ${formatDate(`${end}T12:00:00Z`)}`
    })
    .join('; ')
}

export function addCollaboratorOverview(document: jsPDF, report: HistoricalReport) {
  document.addPage()
  drawHeader(
    document,
    'Visão por colaborador',
    'Médias válidas, distribuição das leituras e maior risco observado no período.',
  )

  autoTable(document, {
    startY: 36,
    margin: { left: 10, right: 10, top: 18, bottom: 14 },
    head: [
      [
        'Colaborador',
        'Idade',
        'Leituras',
        'Pele méd./máx.',
        'FC méd./máx.',
        'Ambiente méd./máx.',
        'Normal',
        'Atenção',
        'Crítico',
        'Episódios',
        'Maior risco',
      ],
    ],
    body: report.collaborators.map((collaborator) => [
      `${collaborator.name}\n${collaborator.sector || 'Setor não informado'}`,
      collaborator.age === null ? '—' : `${collaborator.age} anos`,
      collaborator.readings.toLocaleString('pt-BR'),
      `${formatMetric(collaborator.averageBodyTemperature, '°C')} / ${formatMetric(collaborator.maximumBodyTemperature, '°C')}`,
      `${formatMetric(collaborator.averageHeartRate, 'bpm')} / ${formatMetric(collaborator.maximumHeartRate, 'bpm')}`,
      `${formatMetric(collaborator.averageAmbientTemperature, '°C')} / ${formatMetric(collaborator.maximumAmbientTemperature, '°C')}`,
      collaborator.normalReadings.toLocaleString('pt-BR'),
      collaborator.attentionReadings.toLocaleString('pt-BR'),
      collaborator.criticalReadings.toLocaleString('pt-BR'),
      collaborator.alertEpisodes.toLocaleString('pt-BR'),
      riskLabels[collaborator.riskLevel],
    ]),
    theme: 'plain',
    styles: tableStyles,
    headStyles: { fillColor: colors.orangeDark, textColor: colors.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: colors.orangeSoft },
  })
}

export function addDailyEvolution(
  document: jsPDF,
  report: HistoricalReport,
  options: { newPage?: boolean; startY?: number } = {},
) {
  if (options.newPage !== false) {
    document.addPage()
    drawHeader(
      document,
      report.selectedCollaboratorId ? 'Histórico individual' : 'Evolução diária',
      'Distribuição das leituras e dos alertas nos dias com dados do período selecionado.',
    )
  }

  const startY = options.startY ?? 36
  if (report.selectedCollaboratorId) drawSectionTitle(document, 'Evolução diária', startY)
  const daysWithReadings = report.dailyMetrics.filter((day) => day.readings > 0)
  let tableY = report.selectedCollaboratorId ? startY + 5 : startY
  const missingDays = missingDayRanges(report)

  if (missingDays) {
    setText(document, colors.slate, 7.5)
    const lines = document.splitTextToSize(
      `Sem leituras: ${missingDays}.`,
      document.internal.pageSize.getWidth() - 44,
    )
    document.text(lines, 22, tableY + 3)
    tableY += lines.length * 3.5 + 7
  }

  if (daysWithReadings.length === 0) {
    return tableY
  }

  autoTable(document, {
    startY: tableY,
    margin: { left: 22, right: 22, top: 18, bottom: 14 },
    head: [
      [
        'Data',
        'Leituras',
        'Pele média',
        'Ambiente médio',
        'Normal',
        'Atenção',
        'Crítico',
        '% em alerta',
      ],
    ],
    body: daysWithReadings.map((day) => {
      const alerts = day.attentionReadings + day.criticalReadings
      return [
        formatDate(`${day.date}T12:00:00Z`),
        day.readings.toLocaleString('pt-BR'),
        formatMetric(day.averageBodyTemperature, '°C'),
        formatMetric(day.averageAmbientTemperature, '°C'),
        (day.readings - alerts).toLocaleString('pt-BR'),
        day.attentionReadings.toLocaleString('pt-BR'),
        day.criticalReadings.toLocaleString('pt-BR'),
        `${percentage(alerts, day.readings)}%`,
      ]
    }),
    theme: 'plain',
    styles: { ...tableStyles, fontSize: 7.5, halign: 'center' },
    headStyles: { fillColor: colors.orange, textColor: colors.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: colors.orangeSoft },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
  })

  return (document as ReportPdfDocument).lastAutoTable?.finalY ?? startY
}
