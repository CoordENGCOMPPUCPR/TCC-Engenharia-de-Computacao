'use client'

import { useState, useMemo } from 'react'
import { motion } from 'motion/react'
import type { TelemetriaRow } from '@/types/database'
import { isMetricValid, type MetricConfig } from '@/lib/telemetria'
import { TelemetriaDiffBadge } from './TelemetriaDiffBadge'

interface TelemetriaCurveChartProps {
  metric: MetricConfig
  leituras: TelemetriaRow[]
  delta?: number
  width?: number
  height?: number
  compact?: boolean
}

/**
 * Componente gráfico reutilizável de curva spline SVG com eixos X e Y, tooltip e estatísticas
 */
export function TelemetriaCurveChart({
  metric,
  leituras,
  delta = 0,
  width = 420,
  height = 160,
  compact = false,
}: TelemetriaCurveChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)

  const paddingLeft = 48
  const paddingRight = 16
  const paddingTop = 16
  const paddingBottom = 26

  const Icon = metric.icon
  const validReadings = useMemo(
    () => leituras.filter((reading) => isMetricValid(reading, metric.key)),
    [leituras, metric.key],
  )

  const chartData = useMemo(() => {
    if (validReadings.length === 0) {
      return {
        linePath: '',
        areaPath: '',
        points: [],
        minVal: 0,
        avgVal: 0,
        maxVal: 0,
        yMin: metric.minDefault,
        yMid: (metric.minDefault + metric.maxDefault) / 2,
        yMax: metric.maxDefault,
        currentVal: null,
      }
    }

    const availableWidth = width - paddingLeft - paddingRight
    const availableHeight = height - paddingTop - paddingBottom

    const vals = validReadings.map((l) => Number(l[metric.key]) || 0)
    const currentVal = vals.length > 0 ? vals[vals.length - 1] : null

    // Mínimo, Média e Máximo reais das amostras
    const minReal = vals.length > 0 ? Math.min(...vals) : 0
    const maxReal = vals.length > 0 ? Math.max(...vals) : 0
    const avgReal = vals.length > 0 ? vals.reduce((acc, curr) => acc + curr, 0) / vals.length : 0

    // Domínio estável do Eixo Y
    const yMin = Math.min(metric.minDefault, minReal)
    const yMax = Math.max(metric.maxDefault, maxReal)
    const yMid = (yMin + yMax) / 2
    const range = yMax - yMin || 1

    if (validReadings.length < 2) {
      return {
        linePath: '',
        areaPath: '',
        points: [],
        minVal: minReal,
        avgVal: avgReal,
        maxVal: maxReal,
        yMin,
        yMid,
        yMax,
        currentVal,
      }
    }

    const stepX = availableWidth / (validReadings.length - 1)

    const points = validReadings.map((l, i) => {
      const val = Number(l[metric.key]) || 0
      const x = paddingLeft + i * stepX
      const normalizedY = (val - yMin) / range
      const y = height - paddingBottom - normalizedY * availableHeight
      return { x, y, val, timestamp: l.timestamp_coleta }
    })

    // Curva Bézier Suave
    let linePath = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i]
      const p1 = points[i + 1]
      const cp1x = p0.x + (p1.x - p0.x) / 2
      const cp1y = p0.y
      const cp2x = p0.x + (p1.x - p0.x) / 2
      const cp2y = p1.y
      linePath += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`
    }

    const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)},${(height - paddingBottom).toFixed(1)} L ${points[0].x.toFixed(1)},${(height - paddingBottom).toFixed(1)} Z`

    return {
      linePath,
      areaPath,
      points,
      minVal: minReal,
      avgVal: avgReal,
      maxVal: maxReal,
      yMin,
      yMid,
      yMax,
      currentVal,
    }
  }, [validReadings, metric, width, height, paddingLeft, paddingRight, paddingTop, paddingBottom])

  const lastPoint =
    chartData.points.length > 0 ? chartData.points[chartData.points.length - 1] : null

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-shadow hover:border-slate-300 hover:shadow-md ${
        compact ? 'p-3' : 'p-4.5'
      }`}
    >
      {/* Header da Métrica (Ícone + Título + Diff + Valor Atual) */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <span style={{ color: metric.color }}>
            <Icon size={20} />
          </span>
          <div>
            <h4 className="text-xs font-extrabold tracking-wider text-slate-800 uppercase">
              {metric.label}
            </h4>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
              <span>Ao Vivo</span>
              <TelemetriaDiffBadge delta={delta} format={metric.format} size="md" />
            </div>
          </div>
        </div>

        {/* Valor em Tempo Real */}
        <div className="text-right">
          <div className="flex items-baseline justify-end gap-1">
            <span
              className="font-mono text-2xl font-black tracking-tight tabular-nums"
              style={{ color: metric.color }}
            >
              {chartData.currentVal !== null ? metric.format(chartData.currentVal) : '--'}
            </span>
            <span className="text-xs font-bold text-slate-400">{metric.unit}</span>
          </div>
        </div>
      </div>

      {/* Canvas SVG */}
      <div className="relative mt-2">
        {validReadings.length < 2 ? (
          <div
            className="flex items-center justify-center rounded-xl bg-slate-50 text-center text-xs font-medium text-slate-400"
            style={{ height }}
          >
            Aguardando amostras de telemetria...
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full overflow-visible"
            style={{ height }}
            onMouseLeave={() => setHoverIndex(null)}
          >
            <defs>
              <linearGradient id={metric.fillGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={metric.color} stopOpacity="0.2" />
                <stop offset="100%" stopColor={metric.color} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* ================= EIXO Y ================= */}
            <line
              x1={paddingLeft}
              y1={paddingTop}
              x2={paddingLeft}
              y2={height - paddingBottom}
              stroke="#E2E8F0"
              strokeWidth="1.5"
            />

            {/* Linhas de Referência Horizontais do Eixo Y */}
            {[
              { val: chartData.yMax, ratio: 0 },
              { val: chartData.yMid, ratio: 0.5 },
              { val: chartData.yMin, ratio: 1 },
            ].map((item, idx) => {
              const y = paddingTop + item.ratio * (height - paddingTop - paddingBottom)
              return (
                <g key={idx}>
                  <line
                    x1={paddingLeft - 3}
                    y1={y}
                    x2={width - paddingRight}
                    y2={y}
                    stroke={idx === 2 ? '#E2E8F0' : '#F8FAFC'}
                    strokeDasharray={idx === 2 ? undefined : '3 3'}
                    strokeWidth={idx === 2 ? '1.5' : '1'}
                  />
                  <text
                    x={paddingLeft - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-slate-400 font-mono text-[9px] font-semibold"
                  >
                    {metric.format(item.val)}
                  </text>
                </g>
              )
            })}

            {/* ================= EIXO X ================= */}
            <line
              x1={paddingLeft}
              y1={height - paddingBottom}
              x2={width - paddingRight}
              y2={height - paddingBottom}
              stroke="#E2E8F0"
              strokeWidth="1.5"
            />

            {/* Rótulos do Eixo X */}
            {chartData.points.length > 0 && (
              <>
                <text
                  x={paddingLeft}
                  y={height - 8}
                  textAnchor="start"
                  className="fill-slate-400 font-mono text-[9px]"
                >
                  {new Date(chartData.points[0].timestamp).toLocaleTimeString('pt-BR', {
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </text>
                <text
                  x={width - paddingRight}
                  y={height - 8}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[9px]"
                >
                  {new Date(
                    chartData.points[chartData.points.length - 1].timestamp,
                  ).toLocaleTimeString('pt-BR', {
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </text>
              </>
            )}

            {/* Área Preenchida */}
            {chartData.areaPath && (
              <motion.path
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, d: chartData.areaPath }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                fill={`url(#${metric.fillGradientId})`}
              />
            )}

            {/* Curva Contínua */}
            {chartData.linePath && (
              <motion.path
                animate={{ d: chartData.linePath }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                fill="none"
                stroke={metric.strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Ponto Pulsante na Leitura mais Recente */}
            {lastPoint && (
              <g>
                <circle cx={lastPoint.x} cy={lastPoint.y} r="4" fill={metric.strokeColor} />
                <circle
                  cx={lastPoint.x}
                  cy={lastPoint.y}
                  r="8"
                  fill="none"
                  stroke={metric.strokeColor}
                  strokeWidth="1.5"
                  opacity="0.6"
                  className="animate-ping"
                />
              </g>
            )}

            {/* Áreas de Detecção para Hover */}
            {validReadings.map((leitura, index) => {
              const availableWidth = width - paddingLeft - paddingRight
              const stepX = availableWidth / (validReadings.length - 1)
              const x = paddingLeft + index * stepX

              return (
                <rect
                  key={leitura.id}
                  x={x - stepX / 2}
                  y={paddingTop}
                  width={stepX}
                  height={height - paddingTop - paddingBottom}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIndex(index)}
                />
              )
            })}

            {/* Linha Guia Vertical do Hover */}
            {hoverIndex !== null && (
              <line
                x1={
                  paddingLeft +
                  hoverIndex * ((width - paddingLeft - paddingRight) / (validReadings.length - 1))
                }
                y1={paddingTop}
                x2={
                  paddingLeft +
                  hoverIndex * ((width - paddingLeft - paddingRight) / (validReadings.length - 1))
                }
                y2={height - paddingBottom}
                stroke={metric.strokeColor}
                strokeWidth="1.5"
                strokeDasharray="2 2"
                opacity="0.8"
              />
            )}
          </svg>
        )}

        {/* Tooltip Dinâmico */}
        {hoverIndex !== null && validReadings[hoverIndex] && (
          <div
            className="pointer-events-none absolute -top-3 z-20 flex -translate-x-1/2 flex-col rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1 text-xs shadow-md backdrop-blur-md"
            style={{
              left: `${
                ((paddingLeft +
                  hoverIndex *
                    ((width - paddingLeft - paddingRight) / (validReadings.length - 1))) /
                  width) *
                100
              }%`,
            }}
          >
            <div className="flex items-center gap-1 font-bold" style={{ color: metric.color }}>
              <span className="font-mono text-sm">
                {metric.format(Number(validReadings[hoverIndex][metric.key]))} {metric.unit}
              </span>
            </div>
            <span className="text-[9px] font-semibold text-slate-400">
              {new Date(validReadings[hoverIndex].timestamp_coleta).toLocaleTimeString('pt-BR')}
            </span>
          </div>
        )}
      </div>

      {/* Rodapé: Min, Média e Max Reais */}
      <div
        className={`flex items-center justify-between border-t border-slate-100 text-slate-400 ${
          compact ? 'mt-2 pt-1.5 text-[10px]' : 'mt-3 pt-2 text-[11px]'
        }`}
      >
        <span>
          Mínimo:{' '}
          <strong className="font-mono font-bold text-slate-700">
            {metric.format(chartData.minVal)} {metric.unit}
          </strong>
        </span>
        <span>
          Média:{' '}
          <strong className="font-mono font-bold text-slate-700">
            {metric.format(chartData.avgVal)} {metric.unit}
          </strong>
        </span>
        <span>
          Máximo:{' '}
          <strong className="font-mono font-bold text-slate-700">
            {metric.format(chartData.maxVal)} {metric.unit}
          </strong>
        </span>
      </div>
    </div>
  )
}
