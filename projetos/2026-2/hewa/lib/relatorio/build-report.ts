import type {
  HistoricalReport,
  ReportCollaboratorSource,
  ReportDailyAccumulator,
  ReportDailyMetric,
  ReportPeriod,
  ReportSectorAccumulator,
  ReportTelemetryReading,
} from '@/types/relatorios'
import { createAlertEpisodes } from './episodios'
import { createInsights } from './insights'
import {
  addReading,
  average,
  createAccumulator,
  isBodyTemperatureValid,
  isEnvironmentValid,
  round,
  toCollaboratorMetric,
} from './metricas'

function createDailyMetrics(period: ReportPeriod, dailyData: Map<string, ReportDailyAccumulator>) {
  const metrics: ReportDailyMetric[] = []
  const cursor = new Date(period.start)
  const end = new Date(period.end)

  cursor.setUTCHours(0, 0, 0, 0)
  end.setUTCHours(0, 0, 0, 0)

  while (cursor <= end) {
    const date = cursor.toISOString().slice(0, 10)
    const data = dailyData.get(date)

    metrics.push({
      date,
      readings: data?.readings ?? 0,
      averageBodyTemperature: data
        ? round(average(data.bodyTemperatureTotal, data.validBodyTemperatureReadings))
        : 0,
      averageAmbientTemperature: data
        ? round(average(data.ambientTemperatureTotal, data.validEnvironmentReadings))
        : 0,
      attentionReadings: data?.attentionReadings ?? 0,
      criticalReadings: data?.criticalReadings ?? 0,
    })

    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return metrics
}

export function buildHistoricalReport(
  readings: ReportTelemetryReading[],
  collaboratorSources: ReportCollaboratorSource[],
  period: ReportPeriod,
  selectedCollaboratorId: string | null,
): HistoricalReport {
  const collaboratorsById = new Map(
    collaboratorSources.map((collaborator) => [collaborator.id, collaborator]),
  )
  const accumulators = new Map<string, ReturnType<typeof createAccumulator>>()
  const dailyData = new Map<string, ReportDailyAccumulator>()
  const sectors = new Map<string, ReportSectorAccumulator>()
  let normalReadings = 0
  let attentionReadings = 0
  let criticalReadings = 0

  const filteredReadings = readings
    .filter(
      (reading) =>
        reading.id_colaborador &&
        (!selectedCollaboratorId || reading.id_colaborador === selectedCollaboratorId) &&
        collaboratorsById.has(reading.id_colaborador),
    )
    .sort(
      (first, second) =>
        new Date(first.timestamp_coleta).getTime() - new Date(second.timestamp_coleta).getTime(),
    )
  const alertEpisodes = createAlertEpisodes(filteredReadings, collaboratorsById)

  filteredReadings.forEach((reading) => {
    const collaborator = collaboratorsById.get(reading.id_colaborador!)!
    const accumulator = accumulators.get(collaborator.id) ?? createAccumulator()
    addReading(accumulator, reading)
    accumulators.set(collaborator.id, accumulator)

    if (reading.nivel_alerta >= 2) criticalReadings += 1
    else if (reading.nivel_alerta === 1) attentionReadings += 1
    else normalReadings += 1

    const date = reading.timestamp_coleta.slice(0, 10)
    const daily = dailyData.get(date) ?? {
      readings: 0,
      bodyTemperatureTotal: 0,
      validBodyTemperatureReadings: 0,
      ambientTemperatureTotal: 0,
      validEnvironmentReadings: 0,
      attentionReadings: 0,
      criticalReadings: 0,
    }
    daily.readings += 1
    if (isBodyTemperatureValid(reading)) {
      daily.bodyTemperatureTotal += reading.temperatura_corporal
      daily.validBodyTemperatureReadings += 1
    }
    if (isEnvironmentValid(reading)) {
      daily.ambientTemperatureTotal += reading.temperatura_ambiente
      daily.validEnvironmentReadings += 1
    }
    if (reading.nivel_alerta >= 2) daily.criticalReadings += 1
    else if (reading.nivel_alerta === 1) daily.attentionReadings += 1
    dailyData.set(date, daily)

    const sectorName = collaborator.setor || 'Sem setor informado'
    const sector = sectors.get(sectorName) ?? {
      validEnvironmentReadings: 0,
      ambientTemperatureTotal: 0,
    }
    if (isEnvironmentValid(reading)) {
      sector.validEnvironmentReadings += 1
      sector.ambientTemperatureTotal += reading.temperatura_ambiente
    }
    sectors.set(sectorName, sector)
  })

  if (selectedCollaboratorId && !accumulators.has(selectedCollaboratorId)) {
    const selectedCollaborator = collaboratorsById.get(selectedCollaboratorId)
    if (selectedCollaborator) accumulators.set(selectedCollaborator.id, createAccumulator())
  }

  const collaborators = [...accumulators.entries()]
    .map(([id, accumulator]) =>
      toCollaboratorMetric(
        collaboratorsById.get(id)!,
        accumulator,
        alertEpisodes.filter((episode) => episode.collaboratorId === id),
      ),
    )
    .sort((first, second) => {
      const priority = { critico: 2, atencao: 1, normal: 0 }
      return (
        priority[second.riskLevel] - priority[first.riskLevel] ||
        first.name.localeCompare(second.name)
      )
    })

  const totalReadings = normalReadings + attentionReadings + criticalReadings
  const monitoredCollaborators = collaborators.filter(
    (collaborator) => collaborator.readings > 0,
  ).length
  const registeredCollaborators = selectedCollaboratorId
    ? collaboratorSources.some((item) => item.id === selectedCollaboratorId)
      ? 1
      : 0
    : collaboratorSources.length

  const bodyTemperatureCollaborators = collaborators.filter(
    (item) => item.validBodyTemperatureReadings > 0,
  )
  const heartRateCollaborators = collaborators.filter((item) => item.validHeartRateReadings > 0)
  const environmentCollaborators = collaborators.filter((item) => item.validEnvironmentReadings > 0)

  return {
    generatedAt: new Date().toISOString(),
    period,
    selectedCollaboratorId,
    summary: {
      monitoredCollaborators,
      registeredCollaborators,
      totalReadings,
      averageBodyTemperature: round(
        average(
          bodyTemperatureCollaborators.reduce(
            (total, item) => total + item.averageBodyTemperature,
            0,
          ),
          bodyTemperatureCollaborators.length,
        ),
      ),
      averageHeartRate: round(
        average(
          heartRateCollaborators.reduce((total, item) => total + item.averageHeartRate, 0),
          heartRateCollaborators.length,
        ),
        0,
      ),
      averageAmbientTemperature: round(
        average(
          environmentCollaborators.reduce(
            (total, item) => total + item.averageAmbientTemperature,
            0,
          ),
          environmentCollaborators.length,
        ),
      ),
      averageHumidity: round(
        average(
          environmentCollaborators.reduce((total, item) => total + item.averageHumidity, 0),
          environmentCollaborators.length,
        ),
      ),
      attentionReadings,
      criticalReadings,
      safeReadingRate: round(average(normalReadings * 100, totalReadings)),
      estimatedAlertMinutes: collaborators.reduce(
        (total, item) => total + item.estimatedAlertMinutes,
        0,
      ),
    },
    alertDistribution: {
      normal: normalReadings,
      attention: attentionReadings,
      critical: criticalReadings,
    },
    dailyMetrics: createDailyMetrics(period, dailyData),
    collaborators,
    alertEpisodes,
    insights: createInsights(collaborators, sectors, alertEpisodes, totalReadings),
  }
}
