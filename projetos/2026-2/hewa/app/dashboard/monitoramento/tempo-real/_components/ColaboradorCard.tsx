'use client'

import Image from 'next/image'
import { motion } from 'motion/react'
import {
  PiUser,
  PiHeartFill,
  PiThermometerHot,
  PiSun,
  PiDrop,
  PiClock,
  PiPulse,
} from 'react-icons/pi'
import type { ColaboradorRow, TelemetriaRow } from '@/types/database'
import { getStatusTheme, calculateTelemetriaDeltas, isMetricValid } from '@/lib/telemetria'
import { TelemetriaDiffBadge } from '@/components/dashboard/TelemetriaDiffBadge'

interface ColaboradorCardProps {
  colaborador: ColaboradorRow
  leituraAtual?: TelemetriaRow | null
  leituraAnterior?: TelemetriaRow | null
  index: number
  onClick: () => void
}

/**
 * Card compacto do colaborador para a grade de monitoramento em tempo real
 */
export function ColaboradorCard({
  colaborador,
  leituraAtual,
  leituraAnterior,
  index,
  onClick,
}: ColaboradorCardProps) {
  const theme = getStatusTheme(leituraAtual)
  const deltas = calculateTelemetriaDeltas(leituraAtual, leituraAnterior)
  const StatusIcon = theme.statusIcon
  const heartRateValid = isMetricValid(leituraAtual, 'frequencia_cardiaca')
  const skinTemperatureValid = isMetricValid(leituraAtual, 'temperatura_corporal')
  const environmentValid = isMetricValid(leituraAtual, 'temperatura_ambiente')

  const horarioStr = leituraAtual?.timestamp_coleta
    ? new Date(leituraAtual.timestamp_coleta).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '--'

  return (
    <motion.div
      layout
      onClick={onClick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.015 }}
      className={`group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border bg-white p-4 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${theme.glowCor} ${theme.cardBorder}`}
    >
      {/* Ambient Light Suave no Topo do Card */}
      <div
        className={`pointer-events-none absolute -top-10 left-1/2 h-20 w-36 -translate-x-1/2 rounded-full opacity-30 blur-2xl ${
          theme.isCritico
            ? 'bg-rose-500'
            : theme.isAtencao
              ? 'bg-amber-500'
              : theme.isNormal
                ? 'bg-emerald-500'
                : 'bg-slate-300'
        }`}
      />

      {/* TOPO: Avatar com Halo, Nome, Cargo e Horário */}
      <div className="relative z-10">
        <div className="flex items-start gap-3">
          {/* Avatar com Halo */}
          <div className="relative shrink-0">
            <div className={`rounded-full p-0.5 ring-2 transition-all ${theme.avatarRing}`}>
              {colaborador.avatar_url ? (
                <Image
                  src={colaborador.avatar_url}
                  alt={colaborador.nome}
                  width={36}
                  height={36}
                  unoptimized
                  className="h-9 w-9 rounded-full object-cover shadow-2xs"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFF7ED] text-[#EA580C] shadow-2xs">
                  <PiUser size={18} />
                </div>
              )}
            </div>

            {/* Dot de Status */}
            <span className="absolute -right-0.5 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-white ring-2 ring-white">
              <span
                className={`h-2 w-2 rounded-full ${theme.dotCor} ${theme.isCritico ? 'animate-ping' : ''}`}
              />
            </span>
          </div>

          {/* Dados do Colaborador */}
          <div className="min-w-0 flex-1">
            <h3
              title={colaborador.nome}
              className={`truncate text-xs font-bold tracking-tight ${
                theme.isCritico ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {colaborador.nome}
            </h3>
            <p
              title={colaborador.cargo || 'N/A'}
              className="truncate text-[11px] font-medium text-slate-500"
            >
              {colaborador.cargo || 'Cargo não informado'}
            </p>
            <p
              title={colaborador.setor || 'N/A'}
              className="truncate text-[10px] font-normal text-slate-400"
            >
              {colaborador.setor || 'Setor não informado'}
            </p>
          </div>
        </div>

        {/* STATUS E HORÁRIO */}
        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <StatusIcon size={14} className={theme.cor} />
            <span className={`text-[11px] font-black tracking-wider uppercase ${theme.cor}`}>
              {theme.status}
            </span>
          </div>

          <span className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
            <PiClock size={12} className="text-slate-400/80" />
            {horarioStr}
          </span>
        </div>

        {/* SINAIS VITAIS E AMBIENTE (GRID 2x2) */}
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {/* Frequência Cardíaca */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2 shadow-2xs transition-colors hover:bg-slate-100/60">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                FC
              </span>
              <div className="flex items-center gap-1">
                <TelemetriaDiffBadge
                  delta={deltas.frequencia_cardiaca}
                  format={(v) => `${Math.round(v)}`}
                />
                <span className="text-rose-500">
                  <PiHeartFill size={11} />
                </span>
              </div>
            </div>
            <div className="mt-0.5 flex items-baseline gap-0.5">
              <span
                className={`font-mono text-sm font-black tracking-tight tabular-nums ${
                  leituraAtual ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {heartRateValid ? leituraAtual?.frequencia_cardiaca : '--'}
              </span>
              <span className="text-[9px] font-bold text-slate-400">bpm</span>
            </div>
          </div>

          {/* Temperatura Corporal */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2 shadow-2xs transition-colors hover:bg-slate-100/60">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                T. Pele
              </span>
              <div className="flex items-center gap-1">
                <TelemetriaDiffBadge
                  delta={deltas.temperatura_corporal}
                  format={(v) => v.toFixed(1)}
                />
                <span className="text-amber-500">
                  <PiThermometerHot size={11} />
                </span>
              </div>
            </div>
            <div className="mt-0.5 flex items-baseline gap-0.5">
              <span
                className={`font-mono text-sm font-black tracking-tight tabular-nums ${
                  leituraAtual ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {skinTemperatureValid
                  ? Number(leituraAtual?.temperatura_corporal).toFixed(1)
                  : '--'}
              </span>
              <span className="text-[9px] font-bold text-slate-400">°C</span>
            </div>
          </div>

          {/* Temperatura Ambiente */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2 shadow-2xs transition-colors hover:bg-slate-100/60">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                T. Amb
              </span>
              <div className="flex items-center gap-1">
                <TelemetriaDiffBadge
                  delta={deltas.temperatura_ambiente}
                  format={(v) => v.toFixed(1)}
                />
                <span className="text-amber-500">
                  <PiSun size={11} />
                </span>
              </div>
            </div>
            <div className="mt-0.5 flex items-baseline gap-0.5">
              <span
                className={`font-mono text-sm font-black tracking-tight tabular-nums ${
                  leituraAtual ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {environmentValid ? Number(leituraAtual?.temperatura_ambiente).toFixed(1) : '--'}
              </span>
              <span className="text-[9px] font-bold text-slate-400">°C</span>
            </div>
          </div>

          {/* Umidade Relativa */}
          <div className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-2 shadow-2xs transition-colors hover:bg-slate-100/60">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">
                Umid.
              </span>
              <div className="flex items-center gap-1">
                <TelemetriaDiffBadge
                  delta={deltas.umidade_relativa}
                  format={(v) => `${Math.round(v)}`}
                />
                <span className="text-sky-500">
                  <PiDrop size={11} />
                </span>
              </div>
            </div>
            <div className="mt-0.5 flex items-baseline gap-0.5">
              <span
                className={`font-mono text-sm font-black tracking-tight tabular-nums ${
                  leituraAtual ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {environmentValid ? Number(leituraAtual?.umidade_relativa).toFixed(0) : '--'}
              </span>
              <span className="text-[9px] font-bold text-slate-400">%</span>
            </div>
          </div>
        </div>
      </div>

      {/* RODAPÉ DO CARD */}
      <div className="relative z-10 mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[10px]">
        <div className="flex items-center gap-1.5 font-semibold text-slate-500">
          <PiPulse
            size={13}
            className={
              theme.isCritico
                ? 'animate-pulse text-[#EF4444]'
                : theme.isAtencao
                  ? 'text-[#F59E0B]'
                  : theme.isNormal
                    ? 'text-[#00BA68]'
                    : 'text-slate-400'
            }
          />
          <span className="truncate">
            {theme.isCritico
              ? 'Alerta Crítico'
              : theme.isAtencao
                ? 'Atenção'
                : theme.isNormal
                  ? 'Monitorado'
                  : 'Sem sinal'}
          </span>
        </div>

        {/* Logo HeWa matematicamente centralizada */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center pt-2.5 opacity-90 transition-opacity group-hover:opacity-100">
          <Image
            src="/HeWa_logo.webp"
            alt="HeWa"
            width={18}
            height={18}
            className="h-4.5 w-4.5 rounded-full object-cover shadow-2xs ring-1 ring-slate-200/90"
          />
        </div>

        {leituraAtual?.numero_sequencia ? (
          <span className="font-mono text-[9px] font-bold text-slate-400">
            #{leituraAtual.numero_sequencia}
          </span>
        ) : (
          <span className="text-[9px] font-medium text-slate-300">--</span>
        )}
      </div>
    </motion.div>
  )
}
