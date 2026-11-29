import { describe, expect, it } from 'vitest'
import { createHistoryAccumulator, type HistoryReading } from '@/lib/dashboard-history'

const reading = (overrides: Partial<HistoryReading> = {}): HistoryReading => ({
  id_colaborador: 'person-1',
  timestamp_coleta: '2026-10-28T12:01:00Z',
  nivel_alerta: 0,
  frequencia_cardiaca: 80,
  temperatura_corporal: 34,
  temperatura_ambiente: 28,
  umidade_relativa: 50,
  frequencia_cardiaca_valida: true,
  temperatura_contato_valida: true,
  ambiente_valido: true,
  ...overrides,
})

describe('histórico do painel', () => {
  it('combina novas leituras com o histórico sem substituir a média acumulada', () => {
    const initial = createHistoryAccumulator()
    initial.add([reading({ frequencia_cardiaca: 70 }), reading({ frequencia_cardiaca: 90 })])
    const live = createHistoryAccumulator(initial.points())
    live.add([
      reading({
        frequencia_cardiaca: 110,
        timestamp_coleta: '2026-10-28T12:01:02Z',
        nivel_alerta: 2,
      }),
    ])
    expect(live.points()[0].values.frequencia_cardiaca).toBe(90)
    expect(live.points()[0].values.nivel_alerta).toBe(2)
    expect(live.points()[0].lastTimestamp).toBe(Date.parse('2026-10-28T12:01:02Z'))
    expect(initial.points()[0].values.frequencia_cardiaca).toBe(80)
  })
  it('mantém o risco mais recente e calcula médias válidas mesmo com dados fora de ordem', () => {
    const history = createHistoryAccumulator()
    history.add([reading({ nivel_alerta: 2, frequencia_cardiaca: 100 })])
    history.add([
      reading({
        nivel_alerta: 0,
        frequencia_cardiaca: 80,
        timestamp_coleta: '2026-10-28T12:01:02Z',
      }),
      reading({
        frequencia_cardiaca: 0,
        frequencia_cardiaca_valida: false,
        timestamp_coleta: '2026-10-28T12:01:01Z',
      }),
    ])
    const [point] = history.points()
    expect(point.values.nivel_alerta).toBe(0)
    expect(point.values.frequencia_cardiaca).toBe(90)
    expect(point.timestamp).toBe(Date.parse('2026-10-28T12:01:00Z'))
  })

  it('separa colaboradores e intervalos sem inventar dados nas lacunas', () => {
    const history = createHistoryAccumulator()
    history.add([
      reading(),
      reading({ id_colaborador: 'person-2', nivel_alerta: 1 }),
      reading({ timestamp_coleta: '2026-10-28T12:15:00Z' }),
    ])
    expect(history.points()).toHaveLength(3)
    expect(history.points().filter((p) => p.collaboratorId === 'person-1')).toHaveLength(2)
  })

  it('não apresenta canais inválidos ou risco com todos os sensores indisponíveis como normal', () => {
    const history = createHistoryAccumulator()
    history.add([
      reading({
        frequencia_cardiaca_valida: false,
        temperatura_contato_valida: false,
        ambiente_valido: false,
      }),
    ])
    expect(Object.values(history.points()[0].values)).toEqual([null, null, null, null, null])
  })
})
