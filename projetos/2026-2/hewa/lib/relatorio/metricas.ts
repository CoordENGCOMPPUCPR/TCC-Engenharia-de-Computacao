import type {
  ReportAccumulator,
  ReportAlertEpisode,
  ReportCollaboratorMetric,
  ReportCollaboratorSource,
  ReportRiskLevel,
  ReportTelemetryReading,
} from '@/types/relatorios'

export function round(value: number, decimals = 1) {
  const multiplier = 10 ** decimals
  return Math.round(value * multiplier) / multiplier
}

export function average(total: number, count: number) {
  return count > 0 ? total / count : 0
}

export function isHeartRateValid(reading: ReportTelemetryReading) {
  return reading.frequencia_cardiaca_valida ?? Number(reading.frequencia_cardiaca) > 0
}

export function isBodyTemperatureValid(reading: ReportTelemetryReading) {
  return reading.temperatura_contato_valida ?? Number(reading.temperatura_corporal) > 0
}

export function isEnvironmentValid(reading: ReportTelemetryReading) {
  return (
    reading.ambiente_valido ??
    (Number.isFinite(Number(reading.temperatura_ambiente)) &&
      Number(reading.temperatura_ambiente) !== 0)
  )
}

export function createAccumulator(): ReportAccumulator {
  return {
    readings: 0,
    bodyTemperatureTotal: 0,
    validBodyTemperatureReadings: 0,
    maximumBodyTemperature: 0,
    heartRateTotal: 0,
    validHeartRateReadings: 0,
    maximumHeartRate: 0,
    ambientTemperatureTotal: 0,
    validEnvironmentReadings: 0,
    maximumAmbientTemperature: 0,
    humidityTotal: 0,
    fullyValidReadings: 0,
    attentionReadings: 0,
    criticalReadings: 0,
  }
}

export function addReading(accumulator: ReportAccumulator, reading: ReportTelemetryReading) {
  accumulator.readings += 1
  const heartRateValid = isHeartRateValid(reading)
  const bodyTemperatureValid = isBodyTemperatureValid(reading)
  const environmentValid = isEnvironmentValid(reading)

  if (bodyTemperatureValid) {
    accumulator.bodyTemperatureTotal += reading.temperatura_corporal
    accumulator.validBodyTemperatureReadings += 1
    accumulator.maximumBodyTemperature = Math.max(
      accumulator.maximumBodyTemperature,
      reading.temperatura_corporal,
    )
  }
  if (heartRateValid) {
    accumulator.heartRateTotal += reading.frequencia_cardiaca
    accumulator.validHeartRateReadings += 1
    accumulator.maximumHeartRate = Math.max(
      accumulator.maximumHeartRate,
      reading.frequencia_cardiaca,
    )
  }
  if (environmentValid) {
    accumulator.ambientTemperatureTotal += reading.temperatura_ambiente
    accumulator.humidityTotal += reading.umidade_relativa
    accumulator.validEnvironmentReadings += 1
    accumulator.maximumAmbientTemperature = Math.max(
      accumulator.maximumAmbientTemperature,
      reading.temperatura_ambiente,
    )
  }
  if (heartRateValid && bodyTemperatureValid && environmentValid) {
    accumulator.fullyValidReadings += 1
  }

  if (reading.nivel_alerta >= 2) accumulator.criticalReadings += 1
  else if (reading.nivel_alerta === 1) accumulator.attentionReadings += 1
}

function getRiskLevel(accumulator: ReportAccumulator): ReportRiskLevel {
  if (accumulator.criticalReadings > 0) return 'critico'
  if (accumulator.attentionReadings > 0) return 'atencao'
  return 'normal'
}

export function toCollaboratorMetric(
  collaborator: ReportCollaboratorSource,
  accumulator: ReportAccumulator,
  episodes: ReportAlertEpisode[],
): ReportCollaboratorMetric {
  const alertReadings = accumulator.attentionReadings + accumulator.criticalReadings

  return {
    id: collaborator.id,
    name: collaborator.nome,
    age: collaborator.idade,
    role: collaborator.cargo,
    sector: collaborator.setor,
    readings: accumulator.readings,
    validBodyTemperatureReadings: accumulator.validBodyTemperatureReadings,
    validHeartRateReadings: accumulator.validHeartRateReadings,
    validEnvironmentReadings: accumulator.validEnvironmentReadings,
    averageBodyTemperature: round(
      average(accumulator.bodyTemperatureTotal, accumulator.validBodyTemperatureReadings),
    ),
    maximumBodyTemperature: round(accumulator.maximumBodyTemperature),
    averageHeartRate: round(
      average(accumulator.heartRateTotal, accumulator.validHeartRateReadings),
      0,
    ),
    maximumHeartRate: round(accumulator.maximumHeartRate, 0),
    averageAmbientTemperature: round(
      average(accumulator.ambientTemperatureTotal, accumulator.validEnvironmentReadings),
    ),
    maximumAmbientTemperature: round(accumulator.maximumAmbientTemperature),
    averageHumidity: round(
      average(accumulator.humidityTotal, accumulator.validEnvironmentReadings),
    ),
    normalReadings: accumulator.readings - alertReadings,
    attentionReadings: accumulator.attentionReadings,
    criticalReadings: accumulator.criticalReadings,
    estimatedAlertMinutes: round(
      episodes.reduce((total, episode) => total + episode.durationSeconds, 0) / 60,
      0,
    ),
    safeReadingRate: round(((accumulator.readings - alertReadings) / accumulator.readings) * 100),
    validReadingRate: round((accumulator.fullyValidReadings / accumulator.readings) * 100),
    riskLevel: getRiskLevel(accumulator),
    alertEpisodes: episodes.length,
    criticalEpisodes: episodes.filter((episode) => episode.highestLevel === 2).length,
    longestAlertMinutes: round(
      Math.max(0, ...episodes.map((episode) => episode.durationSeconds)) / 60,
      1,
    ),
  }
}
