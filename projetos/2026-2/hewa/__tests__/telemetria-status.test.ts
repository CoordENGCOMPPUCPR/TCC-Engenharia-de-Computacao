import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStatusTheme, isDeviceOnline } from '@/lib/telemetria'
import type { TelemetriaRow } from '@/types/database'

describe('status de conexao dos dispositivos', () => {
  it.each([1, 2])('identifica o nivel %s simulado no dashboard', (level) => {
    const reading = {
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: level,
      status_alerta: level === 1 ? 'sim_atencao_hi' : 'sim_critico_fc',
      ambiente_valido: true,
    } as TelemetriaRow
    const theme = getStatusTheme(reading)
    expect(theme.status).toContain('(simulação)')
    expect(theme.nivel).toBe(level)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('considera online somente um contato dentro da janela de 35 segundos', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-06T20:00:35Z'))

    expect(isDeviceOnline('2026-09-06T20:00:01Z')).toBe(true)
    expect(isDeviceOnline('2026-09-06T19:59:59Z')).toBe(false)
  })

  it('considera ausente ou invalido como offline', () => {
    expect(isDeviceOnline(null)).toBe(false)
    expect(isDeviceOnline('data-invalida')).toBe(false)
  })
})
