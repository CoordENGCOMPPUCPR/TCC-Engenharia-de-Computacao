import type { jsPDF } from 'jspdf'
import type { HistoricalReport } from '@/types/relatorios'
import {
  colors,
  drawHeader,
  drawMetricCard,
  drawSectionTitle,
  formatDate,
  formatDateTime,
  formatDuration,
  formatMetric,
  percentage,
  setText,
} from './theme'

function collaboratorDescription(report: HistoricalReport) {
  const collaborator = report.collaborators[0]
  if (!collaborator) return 'Colaborador selecionado'
  const age = collaborator.age === null ? 'Idade não informada' : `${collaborator.age} anos`
  return [age, collaborator.role, collaborator.sector].filter(Boolean).join('  •  ')
}

export function addExecutiveSummary(document: jsPDF, report: HistoricalReport) {
  const total = report.summary.totalReadings
  const individual = Boolean(report.selectedCollaboratorId)
  const collaborator = individual ? report.collaborators[0] : undefined
  const subject = collaborator?.name ?? (individual ? 'Colaborador selecionado' : 'Toda a equipe')

  drawHeader(
    document,
    individual ? `Relatório individual | ${subject}` : 'HeWa | Relatório de risco térmico',
    `${formatDate(report.period.start)} a ${formatDate(report.period.end)}  •  Gerado em ${formatDateTime(report.generatedAt)}`,
  )

  drawSectionTitle(
    document,
    individual ? collaboratorDescription(report) : 'Resumo executivo',
    39,
    individual
      ? `${total.toLocaleString('pt-BR')} leituras analisadas no período`
      : `${report.summary.monitoredCollaborators}/${report.summary.registeredCollaborators} colaboradores monitorados`,
  )

  const cards = [
    ['Leituras', total.toLocaleString('pt-BR'), colors.orange, colors.orangeSoft],
    [
      'Normal',
      `${report.alertDistribution.normal} (${percentage(report.alertDistribution.normal, total)}%)`,
      colors.green,
      colors.greenSoft,
    ],
    [
      'Atenção',
      `${report.alertDistribution.attention} (${percentage(report.alertDistribution.attention, total)}%)`,
      colors.amber,
      colors.amberSoft,
    ],
    [
      'Crítico',
      `${report.alertDistribution.critical} (${percentage(report.alertDistribution.critical, total)}%)`,
      colors.red,
      colors.redSoft,
    ],
    [
      'Tempo em alerta',
      formatDuration(report.summary.estimatedAlertMinutes * 60),
      colors.red,
      colors.redSoft,
    ],
    ['Episódios', String(report.alertEpisodes.length), colors.orangeDark, colors.orangeSoft],
  ] as const

  cards.forEach(([label, value, accent, background], index) => {
    drawMetricCard(document, 14 + index * 45.5, 50, 42.5, label, value, accent, background)
  })

  drawSectionTitle(document, 'Indicadores do período', 83)
  const metrics = [
    ['Temperatura de pele', formatMetric(report.summary.averageBodyTemperature, '°C')],
    ['Frequência cardíaca', formatMetric(report.summary.averageHeartRate, 'bpm')],
    ['Temperatura ambiente', formatMetric(report.summary.averageAmbientTemperature, '°C')],
    ['Umidade relativa', formatMetric(report.summary.averageHumidity, '%')],
  ]

  metrics.forEach(([label, value], index) => {
    drawMetricCard(document, 14 + index * 68.5, 89, 65.5, label, value, colors.orange, colors.white)
  })

  drawSectionTitle(document, 'Insights e recomendações', 125)
  let insightY = 133
  report.insights.slice(0, 4).forEach((insight) => {
    const tone =
      insight.tone === 'critical'
        ? colors.red
        : insight.tone === 'attention'
          ? colors.amber
          : insight.tone === 'positive'
            ? colors.green
            : colors.slate
    document.setFillColor(...tone)
    document.circle(17, insightY - 1, 1.5, 'F')
    setText(document, colors.navy, 8.5, 'bold')
    document.text(insight.title, 22, insightY)
    setText(document, colors.slate, 7.5)
    const lines = document.splitTextToSize(insight.description, 255)
    document.text(lines, 22, insightY + 4.5)
    insightY += Math.max(14, lines.length * 3.5 + 8)
  })

  setText(document, colors.slate, 7)
  document.text(
    'Os níveis apoiam a prevenção em segurança ocupacional e não constituem diagnóstico médico.',
    14,
    195,
  )
}
