import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OverviewHistoryChart } from '@/components/dashboard/OverviewHistoryChart'
import type { ColaboradorRow, TelemetriaRow } from '@/types/database'

const swr = vi.hoisted(() => vi.fn())
vi.mock('swr', () => ({ default: swr }))
vi.mock('@/lib/fetcher', () => ({ fetcher: vi.fn() }))
const colaboradores = Array.from({ length: 11 }, (_, i) => ({
  id: String(i),
  nome: `Pessoa ${String(i).padStart(2, '0')}`,
})) as ColaboradorRow[]

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 9, 28, 21, 50))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
function setup() {
  swr.mockReturnValue({
    data: {
      from: Date.now() - 30 * 60_000,
      to: Date.now(),
      points: [],
    },
    isLoading: false,
  })
  render(<OverviewHistoryChart colaboradores={colaboradores} />)
}

describe('comparação do histórico', () => {
  it('abre em risco, limita dez pessoas e permite substituir a seleção', () => {
    setup()
    expect(screen.getByLabelText('Métrica do gráfico')).toHaveValue('nivel_alerta')
    const checkboxes = screen.getAllByRole('checkbox', { hidden: true })
    expect(checkboxes.filter((input) => (input as HTMLInputElement).checked)).toHaveLength(10)
    expect(checkboxes[10]).toBeDisabled()
    fireEvent.click(checkboxes[0])
    expect(checkboxes[10]).not.toBeDisabled()
    fireEvent.click(checkboxes[10])
    expect(
      screen
        .getAllByRole('checkbox', { hidden: true })
        .filter((input) => (input as HTMLInputElement).checked),
    ).toHaveLength(10)
  })

  it('oferece cinco métricas e navegação pelos últimos trinta minutos', () => {
    setup()
    expect(screen.getAllByRole('option')).toHaveLength(5)
    fireEvent.change(screen.getByLabelText('Métrica do gráfico'), {
      target: { value: 'frequencia_cardiaca' },
    })
    expect(screen.getByText(/Média das leituras válidas/)).toBeInTheDocument()
    const slider = screen.getByLabelText('Navegar no tempo')
    fireEvent.change(slider, { target: { value: '-1' } })
    expect(slider).toHaveValue('-1')
    fireEvent.change(slider, { target: { value: '0' } })
    expect(slider).toHaveValue('0')
    fireEvent.change(slider, { target: { value: '-29' } })
    expect(slider).toHaveValue('-29')
  })

  it('mantém o minuto anterior até receber a primeira leitura válida do próximo', () => {
    vi.setSystemTime(new Date(2026, 9, 28, 21, 50, 58))
    swr.mockReturnValue({
      data: { from: Date.now() - 30 * 60_000, to: Date.now(), points: [], readingIds: [] },
      isLoading: false,
    })
    const old = {
      id: 'previous-minute',
      id_colaborador: '0',
      timestamp_coleta: new Date(Date.now() - 3000).toISOString(),
      nivel_alerta: 0,
      ambiente_valido: true,
    } as TelemetriaRow
    const { rerender } = render(
      <OverviewHistoryChart colaboradores={colaboradores} liveReadings={[old]} />,
    )
    expect(screen.getByText(/21:50:00 — 21:51:00/)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText(/21:50:00 — 21:51:00/)).toBeInTheDocument()
    expect(screen.queryByText('Sem leituras para este período e seleção.')).not.toBeInTheDocument()
    const next = { ...old, id: 'next-minute', timestamp_coleta: new Date().toISOString() }
    rerender(<OverviewHistoryChart colaboradores={colaboradores} liveReadings={[next, old]} />)
    expect(screen.getByText(/21:51:00 — 21:52:00/)).toBeInTheDocument()
  })

  it('isola a pessoa clicada na legenda e restaura as linhas ao clicar novamente', () => {
    setup()
    const legend = screen.getByRole('button', { name: 'Pessoa 00', hidden: true })
    fireEvent.click(legend)
    expect(legend).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Leituras de Pessoa 00')).toBeInTheDocument()
    expect(screen.queryByLabelText('Leituras de Pessoa 01')).not.toBeInTheDocument()
    fireEvent.click(legend)
    expect(screen.getByLabelText('Leituras de Pessoa 01')).toBeInTheDocument()
  })

  it('mostra uma nova leitura Realtime sem esperar a atualização do histórico', () => {
    swr.mockReturnValue({
      data: { from: Date.now() - 30 * 60_000, to: Date.now() - 10_000, points: [] },
      isLoading: false,
    })
    const reading = {
      id: 'reading-1',
      id_colaborador: '0',
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: 2,
      frequencia_cardiaca: 90,
      temperatura_corporal: 34,
      temperatura_ambiente: 28,
      umidade_relativa: 50,
      ambiente_valido: true,
    } as TelemetriaRow
    render(<OverviewHistoryChart colaboradores={colaboradores} liveReadings={[reading]} />)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Sem leituras para este período e seleção.')).not.toBeInTheDocument()
    expect(
      screen.getByLabelText('Leituras de Pessoa 00').querySelector('circle'),
    ).toBeInTheDocument()
  })

  it('desenha o novo trecho para trás com a mesma cor da bolinha e mantém os anteriores', () => {
    vi.setSystemTime(new Date(2026, 9, 28, 21, 50, 5))
    swr.mockReturnValue({
      data: { from: Date.now() - 30 * 60_000, to: Date.now() - 10_000, points: [], readingIds: [] },
      isLoading: false,
    })
    const people = [{ ...colaboradores[0], nome: 'Daniel Bina' }]
    const first = {
      id: 'normal',
      id_colaborador: '0',
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: 0,
      ambiente_valido: true,
    } as TelemetriaRow
    const { rerender } = render(
      <OverviewHistoryChart colaboradores={people} liveReadings={[first]} />,
    )
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    const second = {
      ...first,
      id: 'attention',
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: 1,
    }
    rerender(<OverviewHistoryChart colaboradores={people} liveReadings={[second, first]} />)
    let segments = screen.getByLabelText('Leituras de Daniel Bina').querySelectorAll('line')
    expect(Array.from(segments, (line) => line.getAttribute('stroke'))).toEqual([
      '#16a34a',
      '#f59e0b',
    ])
    expect(segments[1].getAttribute('x1')).toBe(segments[0].getAttribute('x2'))
    expect(screen.getByRole('link', { name: /Daniel Bina: Atenção/ })).toBeInTheDocument()
    const previousEnd = segments[1].getAttribute('x2')
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(segments[1]).toHaveAttribute('x2', previousEnd)
    const third = { ...first, id: 'normal-again', timestamp_coleta: new Date().toISOString() }
    rerender(<OverviewHistoryChart colaboradores={people} liveReadings={[third, second, first]} />)
    segments = screen.getByLabelText('Leituras de Daniel Bina').querySelectorAll('line')
    expect(Array.from(segments, (line) => line.getAttribute('stroke'))).toEqual([
      '#16a34a',
      '#f59e0b',
      '#16a34a',
    ])
    expect(screen.getByRole('link', { name: /Daniel Bina: Normal/ })).toBeInTheDocument()
  })

  it('identifica o risco pelas iniciais e mantém o valor da legenda até a próxima coleta', () => {
    swr.mockReturnValue({
      data: { from: Date.now() - 30 * 60_000, to: Date.now() - 10_000, points: [] },
      isLoading: false,
    })
    const people = [{ ...colaboradores[0], nome: 'Daniel Bina' }]
    const reading = {
      id: 'first',
      id_colaborador: '0',
      timestamp_coleta: new Date().toISOString(),
      nivel_alerta: 2,
      frequencia_cardiaca: 90,
      temperatura_corporal: 34,
      temperatura_contato_valida: true,
      ambiente_valido: true,
    } as TelemetriaRow
    const { rerender } = render(
      <OverviewHistoryChart colaboradores={people} liveReadings={[reading]} />,
    )
    act(() => {
      vi.advanceTimersByTime(1)
    })
    const avatar = screen.getByRole('link', { name: /Daniel Bina: Crítico/ })
    expect(avatar).toHaveTextContent('DB')
    expect(avatar).toHaveAttribute('href', '/dashboard/monitoramento/tempo-real?colaborador=0')
    const originalLeft = avatar.style.left
    const line = screen.getByLabelText('Leituras de Daniel Bina').querySelector('line')!
    const initialEnd = line.getAttribute('x2')
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(line).toHaveAttribute('x2', initialEnd)
    expect(screen.getByRole('link', { name: /Daniel Bina: Crítico/ }).style.left).toBe(originalLeft)
    const updated = { ...reading, id: 'next-sample', timestamp_coleta: new Date().toISOString() }
    rerender(<OverviewHistoryChart colaboradores={people} liveReadings={[updated, reading]} />)
    expect(
      screen.getByLabelText('Leituras de Daniel Bina').querySelectorAll('line').item(1),
    ).not.toHaveAttribute('x2', initialEnd)
    expect(screen.getByRole('link', { name: /Daniel Bina: Crítico/ }).style.left).not.toBe(
      originalLeft,
    )
    fireEvent.change(screen.getByLabelText('Métrica do gráfico'), {
      target: { value: 'temperatura_corporal' },
    })
    const legend = screen.getByRole('button', { name: 'Daniel Bina', hidden: true })
    expect(legend).toHaveTextContent('34.0 °C')
    fireEvent.pointerLeave(screen.getByRole('img', { name: /Histórico de/ }))
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(legend).toHaveTextContent('34.0 °C')
    rerender(
      <OverviewHistoryChart
        colaboradores={people}
        liveReadings={[
          {
            ...reading,
            id: 'second',
            timestamp_coleta: new Date().toISOString(),
            temperatura_corporal: 35,
          },
          reading,
        ]}
      />,
    )
    expect(legend).toHaveTextContent('35.0 °C')
  })
})
