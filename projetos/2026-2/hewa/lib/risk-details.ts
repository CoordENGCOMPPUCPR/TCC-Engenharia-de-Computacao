import type { TelemetriaRow } from '@/types/database'

type RiskCalculation = { nivel: 0 | 1 | 2; valor: number }
export type RiskDetails = {
  heat_index: RiskCalculation | null
  pseudo_psi: RiskCalculation | null
  fc_sustentada: (RiskCalculation & { limite: number }) | null
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCalculation(value: unknown): value is RiskCalculation {
  return (
    isObject(value) &&
    [0, 1, 2].includes(value.nivel as number) &&
    typeof value.valor === 'number' &&
    Number.isFinite(value.valor)
  )
}

export function isRiskDetails(value: unknown): value is RiskDetails {
  if (!isObject(value)) return false
  const { heat_index, pseudo_psi, fc_sustentada } = value
  return (
    (heat_index === null || isCalculation(heat_index)) &&
    (pseudo_psi === null ||
      (isCalculation(pseudo_psi) && pseudo_psi.valor >= 0 && pseudo_psi.valor <= 10)) &&
    (fc_sustentada === null || isHeartRateCalculation(fc_sustentada))
  )
}

function isHeartRateCalculation(value: unknown): value is RiskCalculation & { limite: number } {
  if (!isObject(value)) return false
  const limit = value.limite
  return (
    isCalculation(value) &&
    typeof limit === 'number' &&
    Number.isInteger(limit) &&
    limit > 0 &&
    limit < 180 &&
    value.valor >= 35 &&
    value.valor <= 220
  )
}

export function getDeterminingCalculations(reading: TelemetriaRow | null) {
  if (!reading || !isRiskDetails(reading.detalhes_risco)) return []
  const { heat_index, pseudo_psi, fc_sustentada } = reading.detalhes_risco
  const candidates = [
    { name: 'Heat Index', calculation: heat_index, unit: '°C' },
    { name: 'pseudo-PSI', calculation: pseudo_psi, unit: '/ 10' },
    { name: 'FC sustentada', calculation: fc_sustentada, unit: 'BPM' },
  ]
  return candidates.flatMap(({ name, calculation, unit }) => {
    if (!calculation || calculation.nivel !== reading.nivel_alerta) return []
    const value = calculation.valor.toLocaleString('pt-BR', {
      minimumFractionDigits: name === 'pseudo-PSI' ? 2 : 1,
      maximumFractionDigits: name === 'pseudo-PSI' ? 2 : 1,
    })
    const limit =
      name === 'FC sustentada' && fc_sustentada ? ` · limite ${fc_sustentada.limite} BPM` : ''
    return [{ name, detail: `${value} ${unit}${limit}` }]
  })
}
