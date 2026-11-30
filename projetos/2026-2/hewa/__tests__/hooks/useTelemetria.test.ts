import { createElement, type ReactNode } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { SWRConfig } from 'swr'
import { useTelemetria } from '@/hooks/useTelemetria'
import { getStatusTheme } from '@/lib/telemetria'
import type { TelemetriaRow } from '@/types/database'

const mocks = vi.hoisted(() => ({
  fetcher: vi.fn(),
  createClient: vi.fn(),
  removeChannel: vi.fn(),
}))

vi.mock('@/lib/fetcher', () => ({ fetcher: mocks.fetcher }))
vi.mock('@/utils/supabase/client', () => ({ createClient: mocks.createClient }))

function reading(id: string, ageMs = 0): TelemetriaRow {
  return {
    id,
    id_colaborador: 'colaborador-1',
    timestamp_coleta: new Date(Date.now() - ageMs).toISOString(),
    temperatura_corporal: 36.5,
    nivel_alerta: 0,
    frequencia_cardiaca_valida: true,
    temperatura_contato_valida: true,
    ambiente_valido: true,
  } as TelemetriaRow
}

function wrapper({ children }: { children: ReactNode }) {
  return createElement(
    SWRConfig,
    { value: { provider: () => new Map(), dedupingInterval: 0 } },
    children,
  )
}

describe('useTelemetria Hook', () => {
  let rows: TelemetriaRow[]
  let receive: (payload: { new: TelemetriaRow }) => void
  let ready: (payload: { extension: string; status: string }) => void
  let connection: (status: string) => void
  let channel: { on: ReturnType<typeof vi.fn>; subscribe: ReturnType<typeof vi.fn> }

  beforeEach(() => {
    vi.clearAllMocks()
    rows = [reading('antiga', 60_000)]
    mocks.fetcher.mockImplementation(async (key: string) =>
      key === '/api/telemetria' ? [...rows] : [{ id: 'colaborador-1', nome: 'João' }],
    )
    channel = {
      on: vi.fn((event, _filter, callback) => {
        if (event === 'postgres_changes') receive = callback
        if (event === 'system') ready = callback
        return channel
      }),
      subscribe: vi.fn((callback) => {
        connection = callback
        return channel
      }),
    }
    mocks.createClient.mockReturnValue({
      channel: vi.fn(() => channel),
      removeChannel: mocks.removeChannel,
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('carrega a telemetria e os colaboradores', async () => {
    const { result } = renderHook(() => useTelemetria(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.telemetria[0].temperatura_corporal).toBe(36.5)
    expect(result.current.colaboradores[0].nome).toBe('João')
  })

  it('muda de offline para monitorado assim que recebe a primeira leitura', async () => {
    const { result } = renderHook(() => useTelemetria(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(getStatusTheme(result.current.telemetria[0]).isOffline).toBe(true)

    await act(async () => receive({ new: reading('nova') }))

    expect(result.current.telemetria[0].id).toBe('nova')
    expect(getStatusTheme(result.current.telemetria[0]).isNormal).toBe(true)
  })

  it('recupera leituras ao confirmar a escuta do banco e ao reconectar', async () => {
    const { result } = renderHook(() => useTelemetria(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    rows = [reading('primeira')]
    await act(async () => connection('SUBSCRIBED'))
    expect(result.current.telemetria[0].id).toBe('antiga')

    await act(async () => ready({ extension: 'postgres_changes', status: 'ok' }))
    await waitFor(() => expect(result.current.telemetria[0].id).toBe('primeira'))

    rows = [reading('reconexao')]
    await act(async () => ready({ extension: 'postgres_changes', status: 'ok' }))
    await waitFor(() => expect(result.current.telemetria[0].id).toBe('reconexao'))
    expect(getStatusTheme(result.current.telemetria[0]).isNormal).toBe(true)
  })

  it('recupera uma leitura em cinco segundos mesmo sem receber seu evento Realtime', async () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useTelemetria(), { wrapper })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    rows = [reading('sem-evento-realtime')]
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(result.current.telemetria[0].id).toBe('sem-evento-realtime')
  })

  it('mantém a leitura mais recente primeiro e não duplica eventos', async () => {
    const { result } = renderHook(() => useTelemetria(), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const newest = reading('nova')
    await act(async () => receive({ new: newest }))
    await act(async () => receive({ new: reading('atrasada', 10_000) }))
    await act(async () => receive({ new: newest }))

    expect(result.current.telemetria.map((item) => item.id)).toEqual(['nova', 'atrasada', 'antiga'])
  })

  it('remove o canal da mesma instância ao sair da página', () => {
    const { unmount } = renderHook(() => useTelemetria(), { wrapper })
    unmount()
    expect(mocks.createClient).toHaveBeenCalledTimes(1)
    expect(mocks.removeChannel).toHaveBeenCalledWith(channel)
  })
})
