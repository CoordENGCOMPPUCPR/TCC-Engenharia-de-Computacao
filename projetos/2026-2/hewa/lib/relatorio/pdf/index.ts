import { jsPDF } from 'jspdf'
import type { HistoricalReport, ReportPdfDocument } from '@/types/relatorios'
import { appendIndividualEpisodes, addTeamEpisodeDetails } from './episodios'
import { addExecutiveSummary } from './resumo'
import { addCollaboratorOverview, addDailyEvolution } from './tabelas'
import { colors, formatDate, setText } from './theme'

function addFooters(document: jsPDF, report: HistoricalReport) {
  const totalPages = document.getNumberOfPages()
  const pageWidth = document.internal.pageSize.getWidth()
  const pageHeight = document.internal.pageSize.getHeight()

  for (let page = 1; page <= totalPages; page += 1) {
    document.setPage(page)
    setText(document, colors.slate, 7)
    document.text(
      `HeWa  •  ${formatDate(report.period.start)} a ${formatDate(report.period.end)}`,
      14,
      pageHeight - 6,
    )
    document.text(`Página ${page} de ${totalPages}`, pageWidth - 14, pageHeight - 6, {
      align: 'right',
    })
  }
}

export function getHistoricalReportPdfFilename(report: HistoricalReport) {
  return `hewa-relatorio-${report.period.start.slice(0, 10)}-${report.period.end.slice(0, 10)}.pdf`
}

export function buildHistoricalReportPdf(report: HistoricalReport) {
  const document = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  document.setProperties({
    title: 'HeWa | Relatório de risco térmico',
    subject: `${formatDate(report.period.start)} a ${formatDate(report.period.end)}`,
    author: 'HeWa',
    creator: 'HeWa Dashboard',
  })

  addExecutiveSummary(document, report)

  if (report.selectedCollaboratorId) {
    const endOfDailyTable = addDailyEvolution(document, report)
    appendIndividualEpisodes(document, report, endOfDailyTable)
  } else {
    addCollaboratorOverview(document, report)
    addDailyEvolution(document, report)
    addTeamEpisodeDetails(document, report)
  }

  addFooters(document, report)
  return document as ReportPdfDocument
}

export function createHistoricalReportPdfBlob(report: HistoricalReport) {
  return buildHistoricalReportPdf(report).output('blob')
}

export function downloadHistoricalReportPdf(report: HistoricalReport) {
  buildHistoricalReportPdf(report).save(getHistoricalReportPdfFilename(report))
}
