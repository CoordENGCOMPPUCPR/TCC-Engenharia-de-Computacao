'use client'

import { PiTrendUp, PiTrendDown } from 'react-icons/pi'

interface TelemetriaDiffBadgeProps {
  delta: number
  format?: (v: number) => string
  size?: 'sm' | 'md'
}

/**
 * Componente reutilizável para exibir indicadores de tendência/diff em telemetrias
 * Verde para subida (+), Vermelho para descida (-)
 */
export function TelemetriaDiffBadge({
  delta,
  format = (v) => v.toFixed(1),
  size = 'sm',
}: TelemetriaDiffBadgeProps) {
  if (delta === 0) return null

  const isPositive = delta > 0
  const iconSize = size === 'sm' ? 10 : 12
  const textSize = size === 'sm' ? 'text-[9px]' : 'text-[10px]'

  return (
    <span
      className={`inline-flex items-center font-bold tracking-tight ${textSize} ${
        isPositive ? 'text-emerald-600' : 'text-rose-500'
      }`}
    >
      {isPositive ? <PiTrendUp size={iconSize} /> : <PiTrendDown size={iconSize} />}
      <span>
        {isPositive ? '+' : ''}
        {format(delta)}
      </span>
    </span>
  )
}
