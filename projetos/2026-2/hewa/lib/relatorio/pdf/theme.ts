import type { jsPDF } from 'jspdf'
import type { ReportRiskLevel } from '@/types/relatorios'
import { HEWA_PDF_LOGO } from './logo'

export type RGB = [number, number, number]

export const colors = {
  navy: [15, 23, 42] as RGB,
  slate: [100, 116, 139] as RGB,
  orange: [234, 88, 12] as RGB,
  orangeDark: [194, 65, 12] as RGB,
  orangeSoft: [255, 247, 237] as RGB,
  green: [0, 146, 80] as RGB,
  greenSoft: [236, 253, 245] as RGB,
  amber: [217, 119, 6] as RGB,
  amberSoft: [255, 251, 235] as RGB,
  red: [220, 38, 38] as RGB,
  redSoft: [254, 242, 242] as RGB,
  white: [255, 255, 255] as RGB,
}

export const riskLabels: Record<ReportRiskLevel, string> = {
  normal: 'Normal',
  atencao: 'Atenção',
  critico: 'Crítico',
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value))
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value))
}

export function formatMetric(value: number, suffix: string) {
  return value > 0 ? `${value.toLocaleString('pt-BR')} ${suffix}` : '—'
}

export function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours === 0) return `${minutes}min`
  return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`
}

export function percentage(value: number, total: number) {
  return total > 0 ? Math.round((value / total) * 100) : 0
}

export function setText(
  document: jsPDF,
  color: RGB,
  size: number,
  style: 'normal' | 'bold' = 'normal',
) {
  document.setTextColor(...color)
  document.setFont('helvetica', style)
  document.setFontSize(size)
}

function drawHorizontalGradient(document: jsPDF, y: number, height: number, from: RGB, to: RGB) {
  const pageWidth = document.internal.pageSize.getWidth()
  const steps = 72
  const stepWidth = pageWidth / steps

  for (let index = 0; index < steps; index += 1) {
    const progress = index / (steps - 1)
    const color: RGB = [
      Math.round(from[0] + (to[0] - from[0]) * progress),
      Math.round(from[1] + (to[1] - from[1]) * progress),
      Math.round(from[2] + (to[2] - from[2]) * progress),
    ]
    document.setFillColor(...color)
    document.rect(index * stepWidth, y, stepWidth + 0.2, height, 'F')
  }
}

export function drawHeader(document: jsPDF, title: string, subtitle: string) {
  const pageWidth = document.internal.pageSize.getWidth()
  drawHorizontalGradient(document, 0, 29, colors.orangeDark, [249, 115, 22])
  document.setFillColor(251, 146, 60)
  document.circle(pageWidth - 18, -8, 31, 'F')
  document.setFillColor(253, 186, 116)
  document.circle(pageWidth - 33, 3, 18, 'F')
  document.setFillColor(...colors.white)
  document.roundedRect(14, 6, 12, 12, 2, 2, 'F')
  document.addImage(HEWA_PDF_LOGO, 'PNG', 15, 7, 10, 10, 'hewa-logo')
  setText(document, colors.white, 15, 'bold')
  document.text(title, 30, 13)
  setText(document, [255, 237, 213], 8.5)
  document.text(subtitle, 30, 20)
}

export function drawSectionTitle(document: jsPDF, title: string, y: number, description?: string) {
  setText(document, colors.navy, 11, 'bold')
  document.text(title, 14, y)
  if (description) {
    setText(document, colors.slate, 7.5)
    document.text(description, 14, y + 5)
  }
}

export function drawMetricCard(
  document: jsPDF,
  x: number,
  y: number,
  width: number,
  label: string,
  value: string,
  accent: RGB,
  background: RGB,
  height = 23,
) {
  document.setFillColor(...background)
  document.roundedRect(x, y, width, height, 3, 3, 'F')
  document.setFillColor(...accent)
  document.circle(x + 6, y + 6, 1.25, 'F')
  setText(document, accent, 7, 'bold')
  document.text(label.toUpperCase(), x + 9, y + 7)
  setText(document, colors.navy, 15, 'bold')
  document.text(value, x + 6, y + 17.5)
}
