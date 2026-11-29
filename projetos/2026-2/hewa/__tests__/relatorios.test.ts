import { describe, expect, it } from 'vitest'
import { buildHistoricalReport } from '@/lib/relatorio/build-report'
import type {
  ReportCollaboratorSource,
  ReportPeriod,
  ReportTelemetryReading,
} from '@/types/relatorios'

const period: ReportPeriod = {
  start: '2026-08-10T00:00:00.000Z',
  end: '2026-08-16T23:59:59.999Z',
  days: 7,
}

const collaborators: ReportCollaboratorSource[] = [
  { id: 'maria', nome: 'Maria Silva', idade: 34, cargo: 'Operadora', setor: 'Forja' },
  { id: 'joao', nome: 'João Souza', idade: 41, cargo: 'Técnico', setor: 'Montagem' },
]

const readings: ReportTelemetryReading[] = [
  {
    id_colaborador: 'maria',
    timestamp_coleta: '2026-08-12T10:00:00.000Z',
    nivel_alerta: 1,
    status_alerta: 'atencao',
    frequencia_cardiaca: 90,
    temperatura_corporal: 37,
    temperatura_ambiente: 35,
    umidade_relativa: 55,
  },
  {
    id_colaborador: 'maria',
    timestamp_coleta: '2026-08-12T10:01:00.000Z',
    nivel_alerta: 2,
    status_alerta: 'critico',
    frequencia_cardiaca: 100,
    temperatura_corporal: 38,
    temperatura_ambiente: 37,
    umidade_relativa: 57,
  },
  {
    id_colaborador: 'joao',
    timestamp_coleta: '2026-08-12T11:00:00.000Z',
    nivel_alerta: 0,
    status_alerta: 'normal',
    frequencia_cardiaca: 75,
    temperatura_corporal: 36.5,
    temperatura_ambiente: 30,
    umidade_relativa: 50,
  },
  {
    id_colaborador: 'joao',
    timestamp_coleta: '2026-08-12T11:00:10.000Z',
    nivel_alerta: 0,
    status_alerta: 'normal',
    frequencia_cardiaca: 77,
    temperatura_corporal: 36.7,
    temperatura_ambiente: 31,
    umidade_relativa: 52,
  },
]

describe('Consolidação do relatório histórico', () => {
  it('calcula médias da equipe sem favorecer quem possui mais leituras', () => {
    const report = buildHistoricalReport(readings, collaborators, period, null)

    expect(report.summary.monitoredCollaborators).toBe(2)
    expect(report.summary.totalReadings).toBe(4)
    expect(report.summary.averageBodyTemperature).toBe(37.1)
    expect(report.summary.averageHeartRate).toBe(86)
    expect(report.summary.safeReadingRate).toBe(50)
  })

  it('classifica ocorrências e consolida o resultado individual', () => {
    const report = buildHistoricalReport(readings, collaborators, period, null)
    const maria = report.collaborators.find((collaborator) => collaborator.id === 'maria')

    expect(report.alertDistribution).toEqual({ normal: 2, attention: 1, critical: 1 })
    expect(maria).toMatchObject({
      age: 34,
      averageBodyTemperature: 37.5,
      maximumBodyTemperature: 38,
      normalReadings: 0,
      attentionReadings: 1,
      criticalReadings: 1,
      riskLevel: 'critico',
      estimatedAlertMinutes: 1,
      alertEpisodes: 1,
      criticalEpisodes: 1,
    })
    expect(report.alertEpisodes).toHaveLength(1)
    expect(report.alertEpisodes[0]).toMatchObject({
      collaboratorId: 'maria',
      readings: 2,
      attentionReadings: 1,
      criticalReadings: 1,
      highestLevel: 2,
      durationSeconds: 65,
    })
  })

  it('encerra um episódio ao receber uma leitura normal', () => {
    const mariaReadings: ReportTelemetryReading[] = [
      readings[0],
      { ...readings[0], timestamp_coleta: '2026-08-12T10:00:10.000Z' },
      { ...readings[0], timestamp_coleta: '2026-08-12T10:00:20.000Z', nivel_alerta: 0 },
      { ...readings[1], timestamp_coleta: '2026-08-12T10:00:30.000Z' },
    ]

    const report = buildHistoricalReport(mariaReadings, collaborators, period, 'maria')

    expect(report.alertEpisodes).toHaveLength(2)
    expect(report.alertEpisodes.map((episode) => episode.readings)).toEqual([1, 2])
  })

  it('separa alertas quando o intervalo sem telemetria ultrapassa 60 segundos', () => {
    const report = buildHistoricalReport(
      [readings[0], { ...readings[1], timestamp_coleta: '2026-08-12T10:01:01.000Z' }],
      collaborators,
      period,
      'maria',
    )

    expect(report.alertEpisodes).toHaveLength(2)
    expect(report.alertEpisodes.every((episode) => episode.durationSeconds === 5)).toBe(true)
  })

  it('estima 40 segundos para oito leituras consecutivas de alerta a cada 5 segundos', () => {
    const consecutiveReadings = Array.from({ length: 8 }, (_, index) => ({
      ...readings[0],
      timestamp_coleta: new Date(
        Date.parse(readings[0].timestamp_coleta) + index * 5000,
      ).toISOString(),
    }))
    const report = buildHistoricalReport(consecutiveReadings, collaborators, period, 'maria')

    expect(report.alertEpisodes).toHaveLength(1)
    expect(report.alertEpisodes[0]).toMatchObject({ readings: 8, durationSeconds: 40 })
  })

  it('ignora sensores inválidos no cálculo das médias', () => {
    const invalidReading: ReportTelemetryReading = {
      ...readings[2],
      timestamp_coleta: '2026-08-12T11:00:20.000Z',
      frequencia_cardiaca: 0,
      temperatura_corporal: 0,
      temperatura_ambiente: 0,
      umidade_relativa: 0,
      frequencia_cardiaca_valida: false,
      temperatura_contato_valida: false,
      ambiente_valido: false,
    }

    const report = buildHistoricalReport(
      [readings[2], invalidReading],
      collaborators,
      period,
      'joao',
    )

    expect(report.collaborators[0]).toMatchObject({
      averageHeartRate: 75,
      averageBodyTemperature: 36.5,
      averageAmbientTemperature: 30,
      averageHumidity: 50,
      validReadingRate: 50,
    })
  })

  it('aplica o filtro de colaborador ao relatório', () => {
    const report = buildHistoricalReport(readings, collaborators, period, 'joao')

    expect(report.summary.registeredCollaborators).toBe(1)
    expect(report.summary.monitoredCollaborators).toBe(1)
    expect(report.summary.totalReadings).toBe(2)
    expect(report.collaborators).toHaveLength(1)
    expect(report.collaborators[0].name).toBe('João Souza')
    expect(report.collaborators[0].age).toBe(41)
  })

  it('mantém os dados pessoais quando não há leituras no período', () => {
    const report = buildHistoricalReport([], collaborators, period, 'maria')

    expect(report.summary.monitoredCollaborators).toBe(0)
    expect(report.collaborators[0]).toMatchObject({
      name: 'Maria Silva',
      age: 34,
      readings: 0,
    })
  })
})
