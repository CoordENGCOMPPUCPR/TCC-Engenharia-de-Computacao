import type { TelemetriaRow } from '@/types/database'

export const HISTORY_BUCKET_MS = 5_000
export const HISTORY_DURATION_MS = 30 * 60_000
export const MAX_CHART_COLLABORATORS = 10
export const HISTORY_METRICS = [
  'nivel_alerta',
  'frequencia_cardiaca',
  'temperatura_corporal',
  'temperatura_ambiente',
  'umidade_relativa',
] as const
export type HistoryMetric = (typeof HISTORY_METRICS)[number]
export type HistoryReading = Pick<
  TelemetriaRow,
  | HistoryMetric
  | 'id_colaborador'
  | 'timestamp_coleta'
  | 'frequencia_cardiaca_valida'
  | 'temperatura_contato_valida'
  | 'ambiente_valido'
>
export type HistoryPoint = {
  collaboratorId: string
  timestamp: number
  lastTimestamp: number
  riskTimestamp: number | null
  values: Record<HistoryMetric, number | null>
  sampleCounts: Record<HistoryMetric, number>
}
export type HistoryResponse = {
  from: number
  to: number
  points: HistoryPoint[]
  readingIds?: string[]
}

const validityKeys = {
  frequencia_cardiaca: 'frequencia_cardiaca_valida',
  temperatura_corporal: 'temperatura_contato_valida',
  temperatura_ambiente: 'ambiente_valido',
  umidade_relativa: 'ambiente_valido',
} as const

/** O risco mantém o resultado mais recente; as métricas dos sensores usam a média das amostras válidas a cada cinco segundos. */
export function createHistoryAccumulator(initialPoints: HistoryPoint[] = []) {
  const buckets = new Map<
    string,
    { point: Omit<HistoryPoint, 'sampleCounts'>; counts: Record<HistoryMetric, number> }
  >()
  for (const snapshot of initialPoints) {
    const { sampleCounts, ...point } = snapshot
    buckets.set(`${point.collaboratorId}:${point.timestamp}`, {
      point: {
        ...point,
        riskTimestamp:
          point.riskTimestamp ?? (point.values.nivel_alerta === null ? null : point.lastTimestamp),
        values: Object.fromEntries(
          HISTORY_METRICS.map((metric) => [
            metric,
            point.values[metric] === null || metric === 'nivel_alerta'
              ? point.values[metric]
              : point.values[metric]! * sampleCounts[metric],
          ]),
        ) as HistoryPoint['values'],
      },
      counts: { ...sampleCounts },
    })
  }
  return {
    add(readings: HistoryReading[]) {
      for (const reading of readings) {
        const time = Date.parse(reading.timestamp_coleta)
        if (!reading.id_colaborador || !Number.isFinite(time)) continue
        const timestamp = Math.floor(time / HISTORY_BUCKET_MS) * HISTORY_BUCKET_MS
        const key = `${reading.id_colaborador}:${timestamp}`
        let bucket = buckets.get(key)
        if (!bucket) {
          bucket = {
            point: {
              collaboratorId: reading.id_colaborador,
              timestamp,
              lastTimestamp: time,
              riskTimestamp: null,
              values: {
                nivel_alerta: null,
                frequencia_cardiaca: null,
                temperatura_corporal: null,
                temperatura_ambiente: null,
                umidade_relativa: null,
              },
            },
            counts: {
              nivel_alerta: 0,
              frequencia_cardiaca: 0,
              temperatura_corporal: 0,
              temperatura_ambiente: 0,
              umidade_relativa: 0,
            },
          }
          buckets.set(key, bucket)
        }
        bucket.point.lastTimestamp = Math.max(bucket.point.lastTimestamp, time)
        for (const metric of HISTORY_METRICS) {
          const value = reading[metric]
          if (typeof value !== 'number' || !Number.isFinite(value)) continue
          if (metric === 'nivel_alerta') {
            const hasValidChannel = Object.values(validityKeys).some((key) => reading[key] === true)
            const legacy = Object.values(validityKeys).every(
              (key) => reading[key] === null || reading[key] === undefined,
            )
            if ((!hasValidChannel && !legacy) || ![0, 1, 2].includes(value)) continue
            if (time >= (bucket.point.riskTimestamp ?? -Infinity)) {
              bucket.point.values[metric] = value
              bucket.point.riskTimestamp = time
            }
          } else {
            const valid = reading[validityKeys[metric]]
            if (valid === false || ((valid === null || valid === undefined) && value === 0))
              continue
            bucket.point.values[metric] = (bucket.point.values[metric] ?? 0) + value
            bucket.counts[metric]++
          }
        }
      }
    },
    points(): HistoryPoint[] {
      return Array.from(buckets.values(), ({ point, counts }) => ({
        ...point,
        sampleCounts: { ...counts },
        values: Object.fromEntries(
          HISTORY_METRICS.map((metric) => [
            metric,
            metric === 'nivel_alerta' || point.values[metric] === null
              ? point.values[metric]
              : point.values[metric]! / counts[metric],
          ]),
        ) as HistoryPoint['values'],
      })).sort((a, b) => a.timestamp - b.timestamp)
    },
  }
}
