'use client'

import Image from 'next/image'
import { motion, AnimatePresence } from 'motion/react'
import { PiX, PiUser, PiClock, PiPulse, PiWaveform } from 'react-icons/pi'
import type { ColaboradorRow, TelemetriaRow } from '@/types/database'
import {
  METRIC_CONFIGS,
  getStatusTheme,
  calculateTelemetriaDeltas,
  isTelemetriaOnline,
} from '@/lib/telemetria'
import { TelemetriaCurveChart } from '@/components/dashboard/TelemetriaCurveChart'
import { getDeterminingCalculations } from '@/lib/risk-details'

interface ColaboradorTelemetriaModalProps {
  colaborador: ColaboradorRow | null
  todasTelemetrias: TelemetriaRow[]
  onClose: () => void
}

/**
 * Modal individual de inspeção profunda de telemetria em tempo real
 */
export function ColaboradorTelemetriaModal({
  colaborador,
  todasTelemetrias,
  onClose,
}: ColaboradorTelemetriaModalProps) {
  if (!colaborador) return null

  // Filtra as últimas 15 leituras do colaborador selecionado
  const leituras = todasTelemetrias
    .filter((t) => t.id_colaborador === colaborador.id)
    .sort(
      (a, b) =>
        Date.parse(b.timestamp_coleta) - Date.parse(a.timestamp_coleta) ||
        b.numero_sequencia - a.numero_sequencia,
    )
    .slice(0, 15)
    .reverse()

  const ultimaLeitura = leituras.length > 0 ? leituras[leituras.length - 1] : null
  const penultimaLeitura = leituras.length > 1 ? leituras[leituras.length - 2] : null

  const theme = getStatusTheme(ultimaLeitura)
  const deltas = calculateTelemetriaDeltas(ultimaLeitura, penultimaLeitura)
  const StatusIcon = theme.statusIcon
  const channelOnline = isTelemetriaOnline(ultimaLeitura)
  const determiningCalculations = getDeterminingCalculations(ultimaLeitura)
  const simulated = ultimaLeitura?.status_alerta.startsWith('sim_') ?? false

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-2 backdrop-blur-xs sm:p-3"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`relative flex max-h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border bg-white shadow-2xl ${
            theme.isCritico
              ? 'border-rose-300 ring-1 shadow-rose-500/10 ring-rose-200/80'
              : theme.isAtencao
                ? 'border-amber-300/80 shadow-amber-500/10'
                : theme.isNormal
                  ? 'border-emerald-300/80 shadow-emerald-500/10'
                  : 'border-slate-200'
          }`}
        >
          {/* Ambient Glow Suave no Topo do Modal */}
          <div
            className={`pointer-events-none absolute -top-12 left-1/2 h-24 w-80 -translate-x-1/2 rounded-full opacity-30 blur-3xl ${
              theme.isCritico
                ? 'bg-rose-500'
                : theme.isAtencao
                  ? 'bg-amber-500'
                  : theme.isNormal
                    ? 'bg-emerald-500'
                    : 'bg-slate-300'
            }`}
          />

          {/* HEADER DO MODAL */}
          <div
            aria-live="polite"
            aria-atomic="true"
            className="relative z-10 border-b border-slate-100 px-5 py-3 text-center"
          >
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              {channelOnline ? 'Cálculo que define o nível' : 'Último cálculo recebido'}
              {simulated && ' · Simulação'}
            </p>
            {determiningCalculations.length > 0 ? (
              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {determiningCalculations.map(({ name, detail }) => (
                  <p key={name} className="text-sm text-slate-600">
                    <span className={`font-bold ${theme.cor}`}>{name}</span>
                    <span className="ml-2 font-mono text-xs tabular-nums">{detail}</span>
                  </p>
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-400">
                {ultimaLeitura
                  ? 'Esta leitura não possui detalhes dos cálculos.'
                  : 'Aguardando a primeira leitura.'}
              </p>
            )}
          </div>
          <div className="relative z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3">
            <div className="flex items-center gap-3.5">
              {/* Avatar com Halo */}
              <div className="relative shrink-0">
                <div className={`rounded-full p-0.5 ring-2 ${theme.avatarRing}`}>
                  {colaborador.avatar_url ? (
                    <Image
                      src={colaborador.avatar_url}
                      alt={colaborador.nome}
                      width={46}
                      height={46}
                      unoptimized
                      className="h-11.5 w-11.5 rounded-full object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex h-11.5 w-11.5 items-center justify-center rounded-full bg-[#FFF7ED] text-[#EA580C] shadow-xs">
                      <PiUser size={24} />
                    </div>
                  )}
                </div>

                {/* Dot de Status de Risco */}
                <span className="absolute -right-0.5 -bottom-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white ring-2 ring-white">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${theme.dotCor} ${theme.isCritico ? 'animate-ping' : ''}`}
                  />
                </span>
              </div>

              {/* Informações do Colaborador */}
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-black tracking-tight text-slate-900">
                    {colaborador.nome}
                  </h2>

                  {/* Nível de Alerta */}
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-black tracking-wider uppercase ${theme.cor}`}
                  >
                    <StatusIcon size={13} className={theme.cor} />
                    <span>{theme.status}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>{colaborador.cargo || 'Cargo não informado'}</span>
                  <span className="text-slate-300">•</span>
                  <span className="font-normal text-slate-400">
                    {colaborador.setor || 'Setor não informado'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onClose}
                aria-label="Fechar modal"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-2xs transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <PiX size={18} />
              </button>
            </div>
          </div>

          {/* CORPO DO MODAL COM OS 4 GRÁFICOS */}
          <div className="custom-scrollbar flex-1 overflow-y-auto p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-black tracking-wider text-slate-800 uppercase">
                <PiWaveform size={16} className="text-[#EA580C]" />
                <span>Telemetria em Tempo Real dos 4 Sinais</span>
              </div>

              {ultimaLeitura?.timestamp_coleta && (
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
                  <PiClock size={13} />
                  <span>Última leitura:</span>
                  <span className="font-mono text-slate-600">
                    {new Date(ultimaLeitura.timestamp_coleta).toLocaleTimeString('pt-BR')}
                  </span>
                </span>
              )}
            </div>

            {/* GRID 2X2 DOS 4 GRÁFICOS */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {METRIC_CONFIGS.map((metric) => (
                <TelemetriaCurveChart
                  key={metric.key}
                  metric={metric}
                  leituras={leituras}
                  delta={deltas[metric.key]}
                  height={106}
                  compact
                />
              ))}
            </div>
          </div>

          {/* RODAPÉ DO MODAL */}
          <div className="flex items-center justify-between border-t border-slate-100 bg-white px-5 py-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <PiPulse size={15} className="text-[#EA580C]" />
              <span>Transmissão contínua via Gateway HeWa ESP32</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <span
                className={`h-1.5 w-1.5 rounded-full ${channelOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}
              />
              <span>{channelOnline ? 'Canal ativo' : 'Canal offline'}</span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
