'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { PiChartLine, PiUsers } from 'react-icons/pi'
import type { ColaboradorRow, TelemetriaRow } from '@/types/database'
import { isMetricValid, METRIC_CONFIGS } from '@/lib/telemetria'
import { fetcher } from '@/lib/fetcher'
import {
  HISTORY_BUCKET_MS,
  HISTORY_DURATION_MS,
  createHistoryAccumulator,
  MAX_CHART_COLLABORATORS,
  type HistoryMetric,
  type HistoryResponse,
} from '@/lib/dashboard-history'

const MINUTE = 60_000
const COLORS = [
  '#f35b19',
  '#d97706',
  '#9a3412',
  '#eab308',
  '#dc2626',
  '#7c2d12',
  '#fb923c',
  '#a16207',
  '#c2410c',
  '#78350f',
]
const WIDTH = 640
const HEIGHT = 260
const LEFT = 62
const RIGHT = 18
const TOP = 22
const BOTTOM = 32
const PLOT_WIDTH = WIDTH - LEFT - RIGHT
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM
const buttonClass =
  'inline-flex h-8 items-center justify-center rounded-lg border border-stone-200 bg-white px-2.5 text-[11px] font-semibold text-stone-600 hover:border-orange-200 hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-600 disabled:cursor-not-allowed disabled:opacity-40'
const formatTime = (time: number) =>
  new Date(time).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
const riskLabels = ['Normal', 'Atenção', 'Crítico']
const RISK_COLORS = ['#16a34a', '#f59e0b', '#dc2626']
function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return `${words[0]?.[0] ?? ''}${words.length > 1 ? (words.at(-1)?.[0] ?? '') : ''}`.toLocaleUpperCase()
}

const NO_READINGS: TelemetriaRow[] = []

export function OverviewHistoryChart({
  colaboradores,
  liveReadings = NO_READINGS,
}: {
  colaboradores: ColaboradorRow[]
  liveReadings?: TelemetriaRow[]
}) {
  const [metric, setMetric] = useState<HistoryMetric>('nivel_alerta')
  const [selection, setSelection] = useState<string[] | null>(null)
  const [search, setSearch] = useState('')
  // Mantém o minuto concluído visível até chegar uma leitura do minuto seguinte.
  const [offset, setOffset] = useState(0)
  const [now, setNow] = useState(0)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [hoverTime, setHoverTime] = useState<number | null>(null)
  const drag = useRef<{ x: number; offset: number } | null>(null)
  useEffect(() => {
    const update = () => setNow(Date.now())
    const initial = window.setTimeout(update, 0)
    const timer = window.setInterval(update, 1000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [])
  const sorted = useMemo(
    () => [...colaboradores].sort((a, b) => a.nome.localeCompare(b.nome)),
    [colaboradores],
  )
  const selectedIds = (
    selection ?? sorted.slice(0, MAX_CHART_COLLABORATORS).map((c) => c.id)
  ).filter((id) => colaboradores.some((c) => c.id === id))
  const selected = sorted.filter((c) => selectedIds.includes(c.id))
  const key = selectedIds.length
    ? `/api/telemetria/historico?v=5&${new URLSearchParams(
        selectedIds
          .slice()
          .sort()
          .map((id) => ['colaborador', id]),
      )}`
    : null
  const { data, error, isLoading, mutate } = useSWR<HistoryResponse>(key, fetcher, {
    refreshInterval: 60_000,
    revalidateOnFocus: true,
  })
  const config = METRIC_CONFIGS.find((item) => item.key === metric)
  const isRisk = metric === 'nivel_alerta'
  const currentTime = now || data?.to || 0
  const historyPoints = useMemo(() => {
    const accumulator = createHistoryAccumulator(data?.points ?? [])
    const includedIds = data?.readingIds ? new Set(data.readingIds) : null
    // Remove duplicatas pelo ID: coletas atrasadas podem ser anteriores ao corte do snapshot.
    accumulator.add(
      liveReadings.filter((reading) => {
        const timestamp = Date.parse(reading.timestamp_coleta)
        return (
          (includedIds ? !includedIds.has(reading.id) : timestamp > (data?.to ?? 0)) &&
          timestamp >= currentTime - HISTORY_DURATION_MS &&
          timestamp <= currentTime + 1000
        )
      }),
    )
    return accumulator.points()
  }, [data, liveReadings, currentTime])
  const series = selected.map((person, index) => ({
    ...person,
    color: COLORS[index],
    points: historyPoints.filter((point) => point.collaboratorId === person.id),
  }))
  const focus = selectedIds.includes(focusedId ?? '') ? focusedId : null
  const displayedSeries = focus ? series.filter((person) => person.id === focus) : series
  const latestValidTime = displayedSeries.reduce(
    (latest, person) =>
      person.points.reduce(
        (time, point) =>
          point.values[metric] === null ? time : Math.max(time, point.lastTimestamp),
        latest,
      ),
    0,
  )
  const currentMinute = Math.floor((latestValidTime || currentTime) / MINUTE) * MINUTE
  const windowStart = currentMinute + offset * MINUTE
  const windowEnd = windowStart + MINUTE
  const laneY = (index: number) => TOP + ((index + 0.5) / displayedSeries.length) * PLOT_HEIGHT
  const visibleValues = displayedSeries.flatMap((person) =>
    person.points
      .filter(
        (point) =>
          point.timestamp >= windowStart - HISTORY_BUCKET_MS && point.timestamp <= windowEnd,
      )
      .flatMap((point) => (point.values[metric] === null ? [] : [point.values[metric]!])),
  )
  const min = isRisk ? 0 : Math.min(config?.minDefault ?? 0, ...visibleValues)
  const max = isRisk ? 2 : Math.max(config?.maxDefault ?? 100, ...visibleValues)
  const x = (time: number) => LEFT + ((time - windowStart) / MINUTE) * PLOT_WIDTH
  const y = (value: number) => TOP + (1 - (value - min) / (max - min || 1)) * PLOT_HEIGHT
  const ticks = isRisk
    ? [0, 1, 2]
    : Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4)
  const clampOffset = (value: number) => Math.max(-29, Math.min(0, value))
  const formatValue = (value: number | null) =>
    value === null
      ? 'Sem dados'
      : isRisk
        ? riskLabels[value]
        : `${config?.format(value)} ${config?.unit}`

  function movePointer(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const scale = WIDTH / rect.width
    if (drag.current) {
      setOffset(
        clampOffset(drag.current.offset - ((event.clientX - drag.current.x) * scale) / PLOT_WIDTH),
      )
      setHoverTime(null)
    } else {
      const position = ((event.clientX - rect.left) * scale - LEFT) / PLOT_WIDTH
      setHoverTime(position >= 0 && position <= 1 ? windowStart + position * MINUTE : null)
    }
  }

  return (
    <section
      className="h-full min-w-0 overflow-visible rounded-xl border border-t-2 border-stone-200 border-t-[#F35B19] bg-white shadow-xs"
      aria-labelledby="history-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-4 py-4">
        <div>
          <h2
            id="history-heading"
            className="flex items-center gap-2 text-sm font-bold text-stone-800"
          >
            <PiChartLine size={19} className="text-[#F35B19]" /> Histórico da equipe
          </h2>
          <p className="mt-1 text-[11px] text-stone-400">
            {currentTime
              ? `${formatTime(windowStart)} — ${formatTime(windowEnd)}`
              : 'Últimos 30 minutos'}
            {' · arraste para navegar'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="history-metric">
            Métrica do gráfico
          </label>
          <select
            id="history-metric"
            value={metric}
            onChange={(event) => {
              setMetric(event.target.value as HistoryMetric)
              setHoverTime(null)
            }}
            className="h-9 max-w-44 cursor-pointer rounded-xl border border-[#CBD5E1]/80 bg-white/70 px-3 text-xs font-semibold text-[#334155] shadow-inner outline-none hover:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
          >
            <option value="nivel_alerta">Nível de risco</option>
            {METRIC_CONFIGS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <details className="relative">
            <summary
              className={`${buttonClass} cursor-pointer list-none gap-2`}
              aria-label={`Selecionar colaboradores: ${selected.length} de 10`}
            >
              <PiUsers size={16} /> {selected.length}/10
            </summary>
            <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
              <label htmlFor="history-search" className="sr-only">
                Buscar colaborador
              </label>
              <input
                id="history-search"
                type="search"
                placeholder="Buscar colaborador…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="mb-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="mb-2 flex justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setSelection(sorted.slice(0, 10).map((c) => c.id))}
                  className="font-semibold text-[#E04B10]"
                >
                  Selecionar até 10
                </button>
                <button type="button" onClick={() => setSelection([])} className="text-slate-500">
                  Limpar
                </button>
              </div>
              <div className="max-h-60 overflow-y-auto">
                {sorted
                  .filter((c) => c.nome.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
                  .map((person) => {
                    const checked = selectedIds.includes(person.id)
                    return (
                      <label
                        key={person.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50 has-disabled:cursor-not-allowed has-disabled:opacity-40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && selected.length >= 10}
                          onChange={() =>
                            setSelection(
                              checked
                                ? selectedIds.filter((id) => id !== person.id)
                                : [...selectedIds, person.id],
                            )
                          }
                          className="accent-[#F35B19]"
                        />
                        <span className="truncate">{person.nome}</span>
                      </label>
                    )
                  })}
                {sorted.length === 0 && (
                  <p className="p-2 text-xs text-slate-500">Nenhum colaborador cadastrado.</p>
                )}
              </div>
              <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Até 10 colaboradores para facilitar a comparação.
              </p>
            </div>
          </details>
        </div>
      </div>
      <div className="p-4">
        {error && historyPoints.length === 0 ? (
          <div
            role="alert"
            className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl bg-stone-50 text-sm text-stone-500"
          >
            <span>Não foi possível carregar o histórico.</span>
            <button type="button" className={buttonClass} onClick={() => void mutate()}>
              Tentar novamente
            </button>
          </div>
        ) : isLoading && historyPoints.length === 0 ? (
          <div
            role="status"
            className="flex min-h-52 items-center justify-center rounded-xl bg-stone-50 text-sm text-stone-500"
          >
            Carregando os últimos 30 minutos…
          </div>
        ) : selected.length === 0 ? (
          <div className="flex min-h-52 items-center justify-center rounded-xl bg-stone-50 text-sm text-stone-500">
            Selecione os colaboradores para comparar as leituras.
          </div>
        ) : (
          <div className="relative">
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              className="h-68 w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
              preserveAspectRatio="none"
              role="img"
              aria-label={`Histórico de ${isRisk ? 'nível de risco' : config?.label} de ${selected.length} colaboradores. Use os controles abaixo para navegar.`}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                drag.current = { x: event.clientX, offset }
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={movePointer}
              onPointerUp={() => {
                drag.current = null
              }}
              onPointerCancel={() => {
                drag.current = null
              }}
              onPointerLeave={() => {
                if (!drag.current) setHoverTime(null)
              }}
            >
              <defs>
                <clipPath id="overview-history-clip">
                  <rect x={LEFT} y={TOP - 4} width={PLOT_WIDTH} height={PLOT_HEIGHT + 8} />
                </clipPath>
              </defs>
              {isRisk &&
                displayedSeries.map((person, index) => (
                  <g key={person.id}>
                    <rect
                      x={LEFT}
                      y={TOP + (index / displayedSeries.length) * PLOT_HEIGHT}
                      width={PLOT_WIDTH}
                      height={PLOT_HEIGHT / displayedSeries.length}
                      fill={index % 2 === 0 ? '#fffaf5' : '#ffffff'}
                    />
                    <line
                      x1={LEFT}
                      x2={WIDTH - RIGHT}
                      y1={laneY(index)}
                      y2={laneY(index)}
                      stroke="#f0e7df"
                      strokeDasharray="3 5"
                    />
                  </g>
                ))}
              {!isRisk &&
                ticks.map((value) => (
                  <g key={value}>
                    <line
                      x1={LEFT}
                      x2={WIDTH - RIGHT}
                      y1={y(value)}
                      y2={y(value)}
                      stroke="#e2e8f0"
                      strokeDasharray="4 5"
                    />
                  </g>
                ))}
              {Array.from({ length: 5 }, (_, i) => windowStart + (i * MINUTE) / 4).map((time) => (
                <g key={time}>
                  <line x1={x(time)} x2={x(time)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="#f1f5f9" />
                </g>
              ))}
              <g clipPath="url(#overview-history-clip)">
                {displayedSeries.map((person, laneIndex) => {
                  const index = selected.findIndex((item) => item.id === person.id)
                  if (isRisk) {
                    return (
                      <g key={person.id} role="group" aria-label={`Leituras de ${person.nome}`}>
                        {person.points
                          .filter((point) => point.values.nivel_alerta !== null)
                          .map((point) => (
                            <g key={point.timestamp}>
                              <line
                                x1={x(
                                  (point.riskTimestamp ?? point.lastTimestamp) - HISTORY_BUCKET_MS,
                                )}
                                x2={x(point.riskTimestamp ?? point.lastTimestamp)}
                                y1={laneY(laneIndex)}
                                y2={laneY(laneIndex)}
                                stroke={RISK_COLORS[point.values.nivel_alerta!]}
                                strokeWidth="5"
                                strokeLinecap="round"
                                vectorEffect="non-scaling-stroke"
                              />
                              <circle
                                cx={x(point.riskTimestamp ?? point.lastTimestamp)}
                                cy={laneY(laneIndex)}
                                r="2.5"
                                fill={RISK_COLORS[point.values.nivel_alerta!]}
                              />
                            </g>
                          ))}
                      </g>
                    )
                  }
                  let path = ''
                  let previous: { timestamp: number; value: number } | null = null
                  const dots: { x: number; y: number; time: number }[] = []
                  for (const point of person.points) {
                    const value = point.values[metric]
                    if (value === null) {
                      previous = null
                      continue
                    }
                    const px = x(point.lastTimestamp)
                    const py = y(value)
                    const connects =
                      previous && point.timestamp - previous.timestamp <= HISTORY_BUCKET_MS
                    path += connects ? ` L ${px} ${py}` : ` M ${px} ${py}`
                    dots.push({ x: px, y: py, time: point.timestamp })
                    previous = { timestamp: point.timestamp, value }
                  }
                  return (
                    <g key={person.id} role="group" aria-label={`Leituras de ${person.nome}`}>
                      <path
                        d={path}
                        fill="none"
                        stroke={person.color}
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        strokeDasharray={index >= 5 ? '7 3' : undefined}
                        vectorEffect="non-scaling-stroke"
                      />
                      {dots.map((dot) => (
                        <circle key={dot.time} cx={dot.x} cy={dot.y} r={2.5} fill={person.color} />
                      ))}
                    </g>
                  )
                })}
                {hoverTime !== null && (
                  <line
                    x1={x(hoverTime)}
                    x2={x(hoverTime)}
                    y1={TOP}
                    y2={HEIGHT - BOTTOM}
                    stroke="#64748b"
                    strokeDasharray="3 4"
                  />
                )}
              </g>
            </svg>
            <div className="pointer-events-none absolute inset-0 text-[10px] leading-none font-medium text-stone-400 select-none">
              {!isRisk &&
                ticks.map((value) => (
                  <span
                    key={value}
                    className="absolute -translate-y-1/2 text-right"
                    style={{
                      top: `${(y(value) / HEIGHT) * 100}%`,
                      left: 0,
                      width: `${((LEFT - 10) / WIDTH) * 100}%`,
                    }}
                  >
                    {config?.format(value)}
                  </span>
                ))}
              {isRisk &&
                displayedSeries.map((person, index) => {
                  const nameParts = person.nome.trim().split(/\s+/)
                  const point = person.points
                    .filter(
                      (p) =>
                        p.values.nivel_alerta !== null &&
                        p.lastTimestamp >= windowStart &&
                        p.lastTimestamp <= windowEnd,
                    )
                    .at(-1)
                  return (
                    <div key={person.id}>
                      <span
                        title={person.nome}
                        className="absolute -translate-y-1/2 truncate text-right text-[8px] leading-none font-medium whitespace-nowrap text-stone-500"
                        style={{
                          left: 0,
                          top: `${(laneY(index) / HEIGHT) * 100}%`,
                          width: `${((LEFT - 10) / WIDTH) * 100}%`,
                        }}
                      >
                        {nameParts.length > 1
                          ? `${nameParts[0]} ${nameParts.at(-1)}`
                          : nameParts[0]}
                      </span>
                      {point && (
                        <Link
                          href={`/dashboard/monitoramento/tempo-real?colaborador=${encodeURIComponent(person.id)}`}
                          aria-label={`${person.nome}: ${point ? riskLabels[point.values.nivel_alerta!] : 'Sem dados'} — abrir monitoramento individual`}
                          title={`Abrir monitoramento de ${person.nome}`}
                          className="pointer-events-auto absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 bg-white text-[8px] font-extrabold shadow-sm hover:ring-2 hover:ring-orange-200 focus-visible:outline-2 focus-visible:outline-orange-500"
                          style={{
                            left: `${(x(point.riskTimestamp ?? point.lastTimestamp) / WIDTH) * 100}%`,
                            top: `${(laneY(index) / HEIGHT) * 100}%`,
                            borderColor: point
                              ? RISK_COLORS[point.values.nivel_alerta!]
                              : '#d6d3d1',
                            color: point ? RISK_COLORS[point.values.nivel_alerta!] : '#78716c',
                          }}
                        >
                          {initials(person.nome)}
                        </Link>
                      )}
                    </div>
                  )
                })}
              {Array.from({ length: 5 }, (_, i) => windowStart + (i * MINUTE) / 4).map((time) => (
                <span
                  key={time}
                  className="absolute -translate-x-1/2 tabular-nums"
                  style={{
                    left: `${(x(time) / WIDTH) * 100}%`,
                    top: `${((HEIGHT - 15) / HEIGHT) * 100}%`,
                  }}
                >
                  {currentTime ? formatTime(time) : ''}
                </span>
              ))}
            </div>
            {visibleValues.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="rounded-xl border border-slate-200 bg-white/95 px-5 py-3 text-sm text-slate-500">
                  Sem leituras para este período e seleção.
                </span>
              </div>
            )}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label htmlFor="history-position" className="text-[11px] font-medium text-slate-500">
            Navegar no tempo
          </label>
          <input
            id="history-position"
            type="range"
            min={-29}
            max={0}
            step={0.05}
            value={offset}
            onChange={(event) => {
              setOffset(Number(event.target.value))
              setHoverTime(null)
            }}
            aria-valuetext={
              data ? `${formatTime(windowStart)} a ${formatTime(windowEnd)}` : undefined
            }
            className="min-w-24 flex-1 accent-[#F35B19]"
          />
          <span className="text-[11px] text-slate-400">
            {isRisk ? (
              <span className="inline-flex flex-wrap gap-2">
                {riskLabels.map((label, index) => (
                  <span key={label} className="inline-flex items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: RISK_COLORS[index] }}
                    />
                    {label}
                  </span>
                ))}
              </span>
            ) : (
              config?.unit
            )}
          </span>
        </div>
        <details className="mt-3 border-t border-stone-100 pt-3">
          <summary className="cursor-pointer text-[11px] font-semibold text-stone-500 hover:text-[#F35B19]">
            Legenda · {selected.length} colaboradores
          </summary>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {series.map((person, index) => {
              const point = person.points.filter((p) => p.values[metric] !== null).at(-1)
              const latestReading = liveReadings.find(
                (reading) =>
                  reading.id_colaborador === person.id &&
                  (metric === 'nivel_alerta' || isMetricValid(reading, metric)),
              )
              const latestValue =
                latestReading &&
                (!point || Date.parse(latestReading.timestamp_coleta) >= point.lastTimestamp)
                  ? latestReading[metric]
                  : (point?.values[metric] ?? null)
              return (
                <button
                  type="button"
                  key={person.id}
                  aria-pressed={focus === person.id}
                  aria-label={person.nome}
                  onClick={() => setFocusedId(focus === person.id ? null : person.id)}
                  title={
                    focus === person.id
                      ? 'Mostrar todos os colaboradores'
                      : `Mostrar somente ${person.nome}`
                  }
                  className={`flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-500 ${focus === person.id ? 'bg-orange-50 ring-1 ring-orange-200' : focus ? 'opacity-40' : ''}`}
                >
                  {isRisk ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-orange-200 bg-orange-50 text-[8px] font-bold text-[#E04B10]">
                      {initials(person.nome)}
                    </span>
                  ) : (
                    <span
                      className={`w-5 shrink-0 border-t-2 ${index >= 5 ? 'border-dashed' : ''}`}
                      style={{ borderColor: person.color }}
                    />
                  )}
                  <span className="truncate text-slate-600">{person.nome}</span>
                  <span
                    className="ml-auto shrink-0 font-semibold text-slate-800"
                    title="Último valor recebido"
                  >
                    {formatValue(latestValue)}
                  </span>
                </button>
              )
            })}
          </div>
          {focus && (
            <button
              type="button"
              onClick={() => setFocusedId(null)}
              className="mt-2 text-[11px] font-semibold text-[#E04B10]"
            >
              Mostrar todos
            </button>
          )}
        </details>
        <p className="mt-2 text-[10px] leading-4 text-stone-400">
          {hoverTime !== null
            ? `${formatTime(Math.floor(hoverTime / HISTORY_BUCKET_MS) * HISTORY_BUCKET_MS)} · `
            : ''}
          {isRisk
            ? 'Cada trecho de 5 segundos mostra o resultado recebido na sua extremidade.'
            : 'Média das leituras válidas a cada 5 segundos.'}{' '}
          Sem dados = intervalo vazio. Atualização ao vivo.
        </p>
      </div>
    </section>
  )
}
