import { describe, expect, it } from 'vitest'
import { isRiskDetails } from '@/lib/risk-details'

describe('validacao dos detalhes de risco', () => {
  const details = {
    heat_index: { nivel: 2, valor: 42 },
    pseudo_psi: null,
    fc_sustentada: { nivel: 1, valor: 160, limite: 150 },
  }
  it('aceita criterios disponiveis e indisponiveis', () => {
    expect(isRiskDetails(details)).toBe(true)
    expect(isRiskDetails({ heat_index: null, pseudo_psi: null, fc_sustentada: null })).toBe(true)
  })
  it.each([
    {},
    null,
    { ...details, heat_index: { nivel: 3, valor: 42 } },
    { ...details, heat_index: { nivel: 2, valor: NaN } },
    { ...details, pseudo_psi: { nivel: 2, valor: 11 } },
    { ...details, fc_sustentada: { nivel: 2, valor: 160 } },
  ])('rejeita detalhes invalidos: %j', (value) => {
    expect(isRiskDetails(value)).toBe(false)
  })
})
