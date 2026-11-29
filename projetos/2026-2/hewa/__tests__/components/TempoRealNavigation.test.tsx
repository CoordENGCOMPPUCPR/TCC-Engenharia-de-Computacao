import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TempoRealPage from '@/app/dashboard/monitoramento/tempo-real/page'

const navigation = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => navigation.params,
}))
vi.mock('@/hooks/useTelemetria', () => ({
  useTelemetria: () => ({
    colaboradores: [
      { id: 'daniel', nome: 'Daniel Bina' },
      { id: 'maria', nome: 'Maria Ferreira' },
    ],
    telemetria: [],
    isLoading: false,
  }),
}))
vi.mock('@/app/dashboard/monitoramento/tempo-real/_components/MonitoramentoHeader', () => ({
  MonitoramentoHeader: () => null,
}))
vi.mock('@/app/dashboard/monitoramento/tempo-real/_components/ColaboradorCard', () => ({
  ColaboradorCard: ({
    colaborador,
    onClick,
  }: {
    colaborador: { nome: string }
    onClick: () => void
  }) => <button onClick={onClick}>{colaborador.nome}</button>,
}))
vi.mock('@/app/dashboard/monitoramento/tempo-real/_components/ColaboradorTelemetriaModal', () => ({
  ColaboradorTelemetriaModal: ({
    colaborador,
    onClose,
  }: {
    colaborador: { nome: string }
    onClose: () => void
  }) => (
    <div role="dialog" aria-label={colaborador.nome}>
      <button onClick={onClose}>Fechar</button>
    </div>
  ),
}))

beforeEach(() => {
  navigation.params = new URLSearchParams('colaborador=daniel')
  navigation.replace.mockClear()
})
afterEach(cleanup)

describe('acesso direto ao monitoramento individual', () => {
  it('abre o modal da pessoa indicada no link do gráfico', () => {
    render(<TempoRealPage />)
    expect(screen.getByRole('dialog', { name: 'Daniel Bina' })).toBeInTheDocument()
  })
  it('remove a seleção da URL ao fechar e permite selecionar outra pessoa', () => {
    render(<TempoRealPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(navigation.replace).toHaveBeenCalledWith('/dashboard/monitoramento/tempo-real', {
      scroll: false,
    })
    fireEvent.click(screen.getByRole('button', { name: 'Maria Ferreira' }))
    expect(navigation.replace).toHaveBeenCalledWith(
      '/dashboard/monitoramento/tempo-real?colaborador=maria',
      { scroll: false },
    )
  })
  it('não abre dados de uma pessoa fora da lista autorizada', () => {
    navigation.params = new URLSearchParams('colaborador=desconhecido')
    render(<TempoRealPage />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
