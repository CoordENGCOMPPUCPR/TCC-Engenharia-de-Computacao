import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { toast } from 'sonner'
import { Toaster } from '@/components/ui/toaster'

describe('Toaster', () => {
  afterEach(() => {
    toast.dismiss()
    cleanup()
  })

  it('posiciona a região de notificações no topo direito', async () => {
    const { container } = render(<Toaster />)

    act(() => {
      toast.info('Notificação de teste')
    })

    await screen.findByText('Notificação de teste')
    const toaster = container.querySelector('[data-sonner-toaster]')

    expect(toaster).toHaveAttribute('data-x-position', 'right')
    expect(toaster).toHaveAttribute('data-y-position', 'top')
    expect(screen.getByLabelText(/Notificações do HeWa/)).toBeInTheDocument()
  })

  it('renderiza notificações de sucesso, erro e informação', async () => {
    const { container } = render(<Toaster />)

    act(() => {
      toast.success('Operação concluída', { description: 'Os dados foram salvos.' })
      toast.error('Não foi possível salvar', { description: 'Tente novamente.' })
      toast.info('Atualização disponível', { description: 'Confira as novidades.' })
    })

    expect(await screen.findByText('Operação concluída')).toBeInTheDocument()
    expect(screen.getByText('Os dados foram salvos.')).toBeInTheDocument()
    expect(screen.getByText('Não foi possível salvar')).toBeInTheDocument()
    expect(screen.getByText('Tente novamente.')).toBeInTheDocument()
    expect(screen.getByText('Atualização disponível')).toBeInTheDocument()
    expect(screen.getByText('Confira as novidades.')).toBeInTheDocument()

    expect(container.querySelector('[data-sonner-toast][data-type="success"]')).toBeInTheDocument()
    expect(container.querySelector('[data-sonner-toast][data-type="error"]')).toBeInTheDocument()
    expect(container.querySelector('[data-sonner-toast][data-type="info"]')).toBeInTheDocument()
  })
})
