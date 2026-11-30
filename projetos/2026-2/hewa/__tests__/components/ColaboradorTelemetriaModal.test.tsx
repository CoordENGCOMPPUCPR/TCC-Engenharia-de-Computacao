import { render, screen, cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ColaboradorTelemetriaModal } from '@/app/dashboard/monitoramento/tempo-real/_components/ColaboradorTelemetriaModal'
import type { ColaboradorRow, TelemetriaRow } from '@/types/database'

vi.mock('@/components/dashboard/TelemetriaCurveChart', () => ({
  TelemetriaCurveChart: () => null,
}))

afterEach(cleanup)

const collaborator = { id: 'worker-1', nome: 'Pessoa teste' } as ColaboradorRow
const reading: TelemetriaRow = {
  id: 'reading-1',
  id_colaborador: 'worker-1',
  timestamp_coleta: new Date().toISOString(),
  nivel_alerta: 1,
  status_alerta: 'atencao',
  ambiente_valido: true,
  numero_sequencia: 1,
  frequencia_cardiaca: 70,
  temperatura_corporal: 34,
  temperatura_ambiente: 30,
  umidade_relativa: 50,
  frequencia_cardiaca_valida: true,
  temperatura_contato_valida: true,
  risco_fisiologico_disponivel: false,
  criado_em: new Date().toISOString(),
  id_wearable: 'wearable-1',
  id_gateway: 'gateway-1',
  detalhes_risco: {
    heat_index: { nivel: 1, valor: 31.05 },
    pseudo_psi: null,
    fc_sustentada: null,
  },
}

describe('calculos no modal de tempo real', () => {
  it('atualiza criterios, valores e empates quando chega uma nova telemetria', () => {
    const { rerender } = render(
      <ColaboradorTelemetriaModal
        colaborador={collaborator}
        todasTelemetrias={[reading]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('Heat Index')).toBeInTheDocument()
    expect(screen.getByText('31,1 °C')).toBeInTheDocument()

    const nextReading = {
      ...reading,
      id: 'reading-2',
      nivel_alerta: 2,
      status_alerta: 'sim_critico_fc',
      detalhes_risco: {
        heat_index: { nivel: 2, valor: 42 },
        pseudo_psi: { nivel: 1, valor: 4 },
        fc_sustentada: { nivel: 2, valor: 160, limite: 150 },
      },
    }
    rerender(
      <ColaboradorTelemetriaModal
        colaborador={collaborator}
        todasTelemetrias={[nextReading, reading]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('42,0 °C')).toBeInTheDocument()
    expect(screen.getByText('FC sustentada')).toBeInTheDocument()
    expect(screen.getByText('160,0 BPM · limite 150 BPM')).toBeInTheDocument()
    expect(screen.queryByText('31,1 °C')).not.toBeInTheDocument()
    expect(screen.queryByText('pseudo-PSI')).not.toBeInTheDocument()
    expect(screen.getByText(/Cálculo que define o nível.*Simulação/)).toBeInTheDocument()

    rerender(
      <ColaboradorTelemetriaModal
        colaborador={collaborator}
        todasTelemetrias={[
          {
            ...reading,
            id: 'reading-3',
            detalhes_risco: {
              heat_index: null,
              pseudo_psi: { nivel: 1, valor: 4.5 },
              fc_sustentada: null,
            },
          },
          nextReading,
          reading,
        ]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('pseudo-PSI')).toBeInTheDocument()
    expect(screen.getByText('4,50 / 10')).toBeInTheDocument()
    expect(screen.queryByText('FC sustentada')).not.toBeInTheDocument()
  })

  it('nao inventa o criterio para leituras antigas sem detalhes', () => {
    render(
      <ColaboradorTelemetriaModal
        colaborador={collaborator}
        todasTelemetrias={[{ ...reading, detalhes_risco: null }]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('Esta leitura não possui detalhes dos cálculos.')).toBeInTheDocument()
  })
})
