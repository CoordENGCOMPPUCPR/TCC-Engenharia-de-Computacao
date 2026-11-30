import type { ColaboradorRow, TelemetriaRow } from '@/types/database'
import type { ReactNode } from 'react'
import type { jsPDF } from 'jspdf'

export type ReportPeriodDays = 7 | 14 | 30

export type ReportRiskLevel = 'normal' | 'atencao' | 'critico'

export type ReportInsightTone = 'neutral' | 'attention' | 'critical' | 'positive'

export type ReportTelemetryReading = Pick<
  TelemetriaRow,
  | 'timestamp_coleta'
  | 'nivel_alerta'
  | 'status_alerta'
  | 'frequencia_cardiaca'
  | 'temperatura_corporal'
  | 'temperatura_ambiente'
  | 'umidade_relativa'
  | 'id_colaborador'
> &
  Partial<
    Pick<
      TelemetriaRow,
      | 'frequencia_cardiaca_valida'
      | 'temperatura_contato_valida'
      | 'ambiente_valido'
      | 'risco_fisiologico_disponivel'
    >
  >

export type ReportCollaboratorSource = Pick<
  ColaboradorRow,
  'id' | 'nome' | 'idade' | 'cargo' | 'setor'
>

export type ReportPeriod = {
  start: string
  end: string
  days: ReportPeriodDays
}

export type ReportSummary = {
  monitoredCollaborators: number
  registeredCollaborators: number
  totalReadings: number
  averageBodyTemperature: number
  averageHeartRate: number
  averageAmbientTemperature: number
  averageHumidity: number
  attentionReadings: number
  criticalReadings: number
  safeReadingRate: number
  estimatedAlertMinutes: number
}

export type ReportAlertDistribution = {
  normal: number
  attention: number
  critical: number
}

export type ReportDailyMetric = {
  date: string
  readings: number
  averageBodyTemperature: number
  averageAmbientTemperature: number
  attentionReadings: number
  criticalReadings: number
}

export type ReportCollaboratorMetric = {
  id: string
  name: string
  age: number | null
  role: string | null
  sector: string | null
  readings: number
  validBodyTemperatureReadings: number
  validHeartRateReadings: number
  validEnvironmentReadings: number
  averageBodyTemperature: number
  maximumBodyTemperature: number
  averageHeartRate: number
  maximumHeartRate: number
  averageAmbientTemperature: number
  maximumAmbientTemperature: number
  averageHumidity: number
  normalReadings: number
  attentionReadings: number
  criticalReadings: number
  estimatedAlertMinutes: number
  safeReadingRate: number
  validReadingRate: number
  riskLevel: ReportRiskLevel
  alertEpisodes: number
  criticalEpisodes: number
  longestAlertMinutes: number
}

export type ReportAlertEpisode = {
  id: string
  collaboratorId: string
  collaboratorName: string
  role: string | null
  sector: string | null
  startedAt: string
  endedAt: string
  durationSeconds: number
  readings: number
  attentionReadings: number
  criticalReadings: number
  highestLevel: 1 | 2
  averageBodyTemperature: number
  maximumBodyTemperature: number
  averageHeartRate: number
  maximumHeartRate: number
  averageAmbientTemperature: number
  maximumAmbientTemperature: number
  averageHumidity: number
}

export type ReportInsight = {
  id: string
  title: string
  description: string
  tone: ReportInsightTone
}

export type HistoricalReport = {
  generatedAt: string
  period: ReportPeriod
  selectedCollaboratorId: string | null
  summary: ReportSummary
  alertDistribution: ReportAlertDistribution
  dailyMetrics: ReportDailyMetric[]
  collaborators: ReportCollaboratorMetric[]
  alertEpisodes: ReportAlertEpisode[]
  insights: ReportInsight[]
}

export type ReportAccumulator = {
  readings: number
  bodyTemperatureTotal: number
  validBodyTemperatureReadings: number
  maximumBodyTemperature: number
  heartRateTotal: number
  validHeartRateReadings: number
  maximumHeartRate: number
  ambientTemperatureTotal: number
  validEnvironmentReadings: number
  maximumAmbientTemperature: number
  humidityTotal: number
  fullyValidReadings: number
  attentionReadings: number
  criticalReadings: number
}

export type ReportDailyAccumulator = {
  readings: number
  bodyTemperatureTotal: number
  validBodyTemperatureReadings: number
  ambientTemperatureTotal: number
  validEnvironmentReadings: number
  attentionReadings: number
  criticalReadings: number
}

export type ReportSectorAccumulator = {
  validEnvironmentReadings: number
  ambientTemperatureTotal: number
}

export type ReportMetricCardProps = {
  label: string
  value: string
  helper: string
  tone: 'red' | 'darkOrange' | 'orange' | 'green' | 'blue' | 'neutral'
  icon: ReactNode
}

export type ReportRiskBadgeProps = {
  level: ReportRiskLevel
}

export type ReportInsightItemProps = {
  insight: ReportInsight
}

export type ReportPdfDocument = jsPDF & {
  lastAutoTable?: {
    finalY: number
  }
}
