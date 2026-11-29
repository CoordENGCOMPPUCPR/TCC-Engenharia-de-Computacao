import { autoTable } from 'jspdf-autotable'
import type { jsPDF } from 'jspdf'
import type {
  HistoricalReport,
  ReportAlertEpisode,
  ReportCollaboratorMetric,
  ReportPdfDocument,
} from '@/types/relatorios'
import {
  colors,
  drawHeader,
  drawMetricCard,
  drawSectionTitle,
  formatDate,
  formatDuration,
  formatMetric,
  formatTime,
  setText,
} from './theme'

function episodeRows(episodes: ReportAlertEpisode[]) {
  return episodes.map((episode) => [
    formatDate(episode.startedAt),
    `${formatTime(episode.startedAt)} – ${formatTime(episode.endedAt)}`,
    formatDuration(episode.durationSeconds),
    episode.highestLevel === 2 ? 'Crítico' : 'Atenção',
    episode.readings.toLocaleString('pt-BR'),
    `${formatMetric(episode.averageBodyTemperature, '°C')} / ${formatMetric(episode.maximumBodyTemperature, '°C')}`,
    `${formatMetric(episode.averageHeartRate, 'bpm')} / ${formatMetric(episode.maximumHeartRate, 'bpm')}`,
    `${formatMetric(episode.averageAmbientTemperature, '°C')} / ${formatMetric(episode.maximumAmbientTemperature, '°C')}`,
    formatMetric(episode.averageHumidity, '%'),
  ])
}

function addEpisodeTable(document: jsPDF, episodes: ReportAlertEpisode[], startY: number) {
  autoTable(document, {
    startY,
    margin: { left: 14, right: 14, top: 18, bottom: 14 },
    head: [
      [
        'Data',
        'Início – fim',
        'Duração',
        'Maior risco',
        'Leituras',
        'Pele méd./máx.',
        'FC méd./máx.',
        'Ambiente méd./máx.',
        'Umidade',
      ],
    ],
    body: episodeRows(episodes),
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: 2,
      textColor: colors.navy,
      lineWidth: 0,
      valign: 'middle',
    },
    headStyles: { fillColor: colors.orangeDark, textColor: colors.white, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: colors.orangeSoft },
    didParseCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 3) return
      const episode = episodes[data.row.index]
      if (!episode) return
      data.cell.styles.textColor = episode.highestLevel === 2 ? colors.red : colors.amber
      data.cell.styles.fontStyle = 'bold'
    },
  })

  return (document as ReportPdfDocument).lastAutoTable?.finalY ?? startY
}

function collaboratorSubtitle(collaborator: ReportCollaboratorMetric) {
  const age = collaborator.age === null ? 'Idade não informada' : `${collaborator.age} anos`
  return [age, collaborator.role, collaborator.sector].filter(Boolean).join('  •  ')
}

export function appendIndividualEpisodes(
  document: jsPDF,
  report: HistoricalReport,
  afterY: number,
) {
  const collaborator = report.collaborators[0]
  const episodes = report.alertEpisodes
  const pageHeight = document.internal.pageSize.getHeight()
  let titleY = afterY + 12

  if (titleY > pageHeight - 45) {
    document.addPage()
    drawHeader(
      document,
      `Episódios | ${collaborator?.name ?? 'Colaborador selecionado'}`,
      collaborator ? collaboratorSubtitle(collaborator) : 'Detalhamento dos alertas agrupados.',
    )
    titleY = 39
  }

  drawSectionTitle(
    document,
    'Episódios de atenção e crítico',
    titleY,
    'Leituras consecutivas em alerta são apresentadas como uma única ocorrência.',
  )

  if (episodes.length === 0) {
    setText(document, colors.green, 8.5, 'bold')
    document.text('Nenhum episódio de alerta foi registrado no período.', 14, titleY + 12)
    return
  }

  addEpisodeTable(document, episodes, titleY + 9)
}

export function addTeamEpisodeDetails(document: jsPDF, report: HistoricalReport) {
  report.collaborators.forEach((collaborator) => {
    const episodes = report.alertEpisodes.filter(
      (episode) => episode.collaboratorId === collaborator.id,
    )
    if (episodes.length === 0) return

    document.addPage()
    drawHeader(document, `Episódios | ${collaborator.name}`, collaboratorSubtitle(collaborator))

    const metrics = [
      ['Normal', String(collaborator.normalReadings), colors.green, colors.greenSoft],
      ['Atenção', String(collaborator.attentionReadings), colors.amber, colors.amberSoft],
      ['Crítico', String(collaborator.criticalReadings), colors.red, colors.redSoft],
      ['Episódios', String(collaborator.alertEpisodes), colors.orange, colors.orangeSoft],
      ['Episódios críticos', String(collaborator.criticalEpisodes), colors.red, colors.redSoft],
      [
        'Mais longo',
        formatDuration(collaborator.longestAlertMinutes * 60),
        colors.orangeDark,
        colors.orangeSoft,
      ],
    ] as const
    metrics.forEach(([label, value, accent, background], index) => {
      drawMetricCard(document, 14 + index * 45.5, 35, 42.5, label, value, accent, background)
    })

    addEpisodeTable(document, episodes, 64)
  })
}
