import type {
  ReportAlertEpisode,
  ReportCollaboratorSource,
  ReportTelemetryReading,
} from '@/types/relatorios'
import { addReading, average, createAccumulator, round } from './metricas'

const EXPECTED_SAMPLE_SECONDS = 5
const MAX_SAMPLE_GAP_SECONDS = 60

function calculateEpisodeDuration(readings: ReportTelemetryReading[]) {
  let durationSeconds = EXPECTED_SAMPLE_SECONDS

  for (let index = 1; index < readings.length; index += 1) {
    const previousTimestamp = new Date(readings[index - 1].timestamp_coleta).getTime()
    const currentTimestamp = new Date(readings[index].timestamp_coleta).getTime()
    const gapSeconds = Math.max(0, (currentTimestamp - previousTimestamp) / 1000)
    durationSeconds += Math.min(gapSeconds, MAX_SAMPLE_GAP_SECONDS)
  }

  return Math.round(durationSeconds)
}

function toAlertEpisode(
  collaborator: ReportCollaboratorSource,
  readings: ReportTelemetryReading[],
): ReportAlertEpisode {
  const accumulator = createAccumulator()
  readings.forEach((reading) => addReading(accumulator, reading))
  const startedAt = readings[0].timestamp_coleta
  const endedAt = readings[readings.length - 1].timestamp_coleta
  const highestLevel = readings.some((reading) => reading.nivel_alerta >= 2) ? 2 : 1

  return {
    id: `${collaborator.id}-${startedAt}`,
    collaboratorId: collaborator.id,
    collaboratorName: collaborator.nome,
    role: collaborator.cargo,
    sector: collaborator.setor,
    startedAt,
    endedAt,
    durationSeconds: calculateEpisodeDuration(readings),
    readings: readings.length,
    attentionReadings: readings.filter((reading) => reading.nivel_alerta === 1).length,
    criticalReadings: readings.filter((reading) => reading.nivel_alerta >= 2).length,
    highestLevel,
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
  }
}

export function createAlertEpisodes(
  readings: ReportTelemetryReading[],
  collaboratorsById: Map<string, ReportCollaboratorSource>,
) {
  const readingsByCollaborator = new Map<string, ReportTelemetryReading[]>()

  readings.forEach((reading) => {
    if (!reading.id_colaborador || !collaboratorsById.has(reading.id_colaborador)) return
    const collaboratorReadings = readingsByCollaborator.get(reading.id_colaborador) ?? []
    collaboratorReadings.push(reading)
    readingsByCollaborator.set(reading.id_colaborador, collaboratorReadings)
  })

  const episodes: ReportAlertEpisode[] = []

  readingsByCollaborator.forEach((collaboratorReadings, collaboratorId) => {
    const collaborator = collaboratorsById.get(collaboratorId)!
    const sortedReadings = [...collaboratorReadings].sort(
      (first, second) =>
        new Date(first.timestamp_coleta).getTime() - new Date(second.timestamp_coleta).getTime(),
    )
    let currentEpisode: ReportTelemetryReading[] = []

    const finishEpisode = () => {
      if (currentEpisode.length === 0) return
      episodes.push(toAlertEpisode(collaborator, currentEpisode))
      currentEpisode = []
    }

    sortedReadings.forEach((reading) => {
      if (reading.nivel_alerta <= 0) {
        finishEpisode()
        return
      }

      const previousReading = currentEpisode[currentEpisode.length - 1]
      if (previousReading) {
        const gapSeconds =
          (new Date(reading.timestamp_coleta).getTime() -
            new Date(previousReading.timestamp_coleta).getTime()) /
          1000
        if (gapSeconds < 0 || gapSeconds > MAX_SAMPLE_GAP_SECONDS) finishEpisode()
      }

      currentEpisode.push(reading)
    })

    finishEpisode()
  })

  return episodes.sort(
    (first, second) => new Date(second.startedAt).getTime() - new Date(first.startedAt).getTime(),
  )
}
