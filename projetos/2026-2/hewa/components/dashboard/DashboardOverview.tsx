'use client'

import { useEffect, useReducer } from 'react'
import useSWR from 'swr'
import Image from 'next/image'
import { motion } from 'motion/react'
import { useTelemetria } from '@/hooks/useTelemetria'
import {
  PiUsers,
  PiWarningCircle,
  PiWarning,
  PiWifiHigh,
  PiWifiSlash,
  PiPulse,
} from 'react-icons/pi'
import type { TelemetriaRow } from '@/types/database'
import type { GatewayListItem } from '@/types/gateways'
import { fetcher } from '@/lib/fetcher'
import { isDeviceOnline, getStatusTheme } from '@/lib/telemetria'
import { OverviewHistoryChart } from './OverviewHistoryChart'
import { OverviewDevices } from './OverviewDevices'

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
}

const cardVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 300,
      damping: 24,
    },
  },
}

export function DashboardOverview() {
  const { telemetria: telemetriaHisto, colaboradores, isLoading } = useTelemetria()
  const {
    data: gateways = [],
    isLoading: isLoadingGateways,
    error: gatewaysError,
  } = useSWR<GatewayListItem[]>('/api/gateways', fetcher, { refreshInterval: 5000 })
  const [, refreshPresence] = useReducer((value: number) => value + 1, 0)

  useEffect(() => {
    // Reavalia o tempo de contato mesmo quando o SWR recebe dados identicos.
    const timer = window.setInterval(refreshPresence, 5000)
    return () => window.clearInterval(timer)
  }, [])

  const gatewaysOnline = gateways.filter(
    (gateway) => gateway.ativo && gateway.provisionado && isDeviceOnline(gateway.ultimo_contato),
  ).length
  const gatewayStatus = gatewaysError
    ? 'Falha ao consultar gateways'
    : isLoadingGateways
      ? 'Carregando gateways...'
      : gateways.length === 0
        ? 'Nenhum gateway cadastrado'
        : gatewaysOnline === 0
          ? 'Nenhum gateway online'
          : `${gatewaysOnline} ${gatewaysOnline === 1 ? 'gateway online' : 'gateways online'}`
  const gatewayOperational = !gatewaysError && !isLoadingGateways && gatewaysOnline > 0

  // Reavalia a presença a cada ciclo do temporizador, mesmo sem nova telemetria.
  const statusAoVivo = (() => {
    if (!colaboradores.length) return []

    // Map para guardar a telemetria mais recente de cada pessoa
    const latestTelemetria = new Map<string, TelemetriaRow>()

    // Como a API e o SWR Cache já mantêm a ordem decrescente (mais novo primeiro),
    // a primeira vez que vemos o id_colaborador é a leitura mais recente.
    telemetriaHisto.forEach((leitura) => {
      if (leitura.id_colaborador && !latestTelemetria.has(leitura.id_colaborador)) {
        latestTelemetria.set(leitura.id_colaborador, leitura)
      }
    })

    return colaboradores
      .map((colab) => {
        const leitura = latestTelemetria.get(colab.id)

        const { status, cor, nivel } = getStatusTheme(leitura)

        return {
          ...colab,
          telemetria: leitura || null,
          status,
          cor,
          nivel,
        }
      })
      .sort((a, b) => b.nivel - a.nivel) // Ordena críticos primeiro
  })()

  // 4. Agregação das Métricas
  const totalMonitorados = statusAoVivo.filter((s) => s.status !== 'Offline').length
  const totalAtencao = statusAoVivo.filter((s) => s.nivel === 1).length
  const totalCritico = statusAoVivo.filter((s) => s.nivel === 2).length
  const totalOffline = statusAoVivo.filter((s) => s.status === 'Offline').length

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex h-full w-full flex-col gap-6"
    >
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#0F172A] lg:text-3xl">
            Visão Geral
          </h1>
          <p className="mt-1 text-sm font-medium text-[#64748B]">
            Painel consolidado de monitoramento térmico e integridade operacional.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-1 py-1.5 text-xs font-bold text-[#64748B]">
            <span className="text-[#2563EB] drop-shadow-[0_0_4px_rgba(37,99,235,0.4)]">
              <PiPulse size={18} className="animate-pulse-slow" />
            </span>
            <span className="tracking-wide">Telemetria em Tempo Real</span>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="w-full animate-pulse rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-12 text-center font-medium text-[#64748B] shadow-xs">
          Carregando dados da telemetria...
        </div>
      ) : (
        <>
          {/* CARDS DE RESUMO (Com animação em cascata e physics spring) */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 gap-4 lg:grid-cols-5"
          >
            {/* Monitorados */}
            <motion.div
              variants={cardVariants}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className="relative flex h-36 flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 pb-6 shadow-xs transition-colors duration-150 hover:border-[#CBD5E1] hover:shadow-md"
            >
              <div className="absolute top-0 right-0 left-0 h-[2px] rounded-t-xl bg-gradient-to-r from-[#2563EB] via-[#2563EB]/40 to-transparent" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
                  Monitorados
                </span>
                <span className="text-[#2563EB]">
                  <PiUsers size={22} />
                </span>
              </div>
              <div>
                <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
                  {totalMonitorados}
                </span>
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                  <span>Em coleta ativa</span>
                </div>
              </div>

              {/* Chaveiro centralizado */}
              <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs ring-2 ring-[#FFFFFF]">
                <Image
                  src="/HeWa_logo.webp"
                  alt="HeWa"
                  width={22}
                  height={22}
                  className="h-5 w-5 rounded-full object-cover"
                />
              </div>
            </motion.div>

            {/* Atenção */}
            <motion.div
              variants={cardVariants}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className="relative flex h-36 flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 pb-6 shadow-xs transition-colors duration-150 hover:border-[#CBD5E1] hover:shadow-md"
            >
              <div className="absolute top-0 right-0 left-0 h-[2px] rounded-t-xl bg-gradient-to-r from-[#D97706] via-[#D97706]/40 to-transparent" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
                  Em Atenção
                </span>
                <span className="text-[#D97706]">
                  <PiWarning size={22} />
                </span>
              </div>
              <div>
                <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
                  {totalAtencao}
                </span>
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
                  {totalAtencao > 0 ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" />
                      <span>Requer supervisão</span>
                    </>
                  ) : (
                    <span className="text-[#64748B]">Nenhum no momento</span>
                  )}
                </div>
              </div>

              {/* Chaveiro centralizado */}
              <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs ring-2 ring-[#FFFFFF]">
                <Image
                  src="/HeWa_logo.webp"
                  alt="HeWa"
                  width={22}
                  height={22}
                  className="h-5 w-5 rounded-full object-cover"
                />
              </div>
            </motion.div>

            {/* Crítico */}
            <motion.div
              variants={cardVariants}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className="relative flex h-36 flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 pb-6 shadow-xs transition-colors duration-150 hover:border-[#CBD5E1] hover:shadow-md"
            >
              <div className="absolute top-0 right-0 left-0 h-[2px] rounded-t-xl bg-gradient-to-r from-[#DC2626] via-[#DC2626]/40 to-transparent" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
                  Estado Crítico
                </span>
                <span className="text-[#DC2626]">
                  <PiWarningCircle size={22} />
                </span>
              </div>
              <div>
                <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
                  {totalCritico}
                </span>
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                  {totalCritico > 0 ? (
                    <>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#DC2626]" />
                      <span>Intervenção requerida</span>
                    </>
                  ) : (
                    <span className="text-[#64748B]">Nenhum incidente</span>
                  )}
                </div>
              </div>

              {/* Chaveiro centralizado */}
              <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs ring-2 ring-[#FFFFFF]">
                <Image
                  src="/HeWa_logo.webp"
                  alt="HeWa"
                  width={22}
                  height={22}
                  className="h-5 w-5 rounded-full object-cover"
                />
              </div>
            </motion.div>

            {/* Offline */}
            <motion.div
              variants={cardVariants}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className="relative flex h-36 flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 pb-6 shadow-xs transition-colors duration-150 hover:border-[#CBD5E1] hover:shadow-md"
            >
              <div className="absolute top-0 right-0 left-0 h-[2px] rounded-t-xl bg-gradient-to-r from-[#94A3B8] via-[#94A3B8]/40 to-transparent" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
                  Offline
                </span>
                <span className="text-[#94A3B8]">
                  <PiWifiSlash size={22} />
                </span>
              </div>
              <div>
                <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
                  {totalOffline}
                </span>
                <div className="mt-2 text-xs font-medium text-[#94A3B8]">Sem sinal recente</div>
              </div>

              {/* Chaveiro centralizado */}
              <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs ring-2 ring-[#FFFFFF]">
                <Image
                  src="/HeWa_logo.webp"
                  alt="HeWa"
                  width={22}
                  height={22}
                  className="h-5 w-5 rounded-full object-cover"
                />
              </div>
            </motion.div>

            {/* Gateways */}
            <motion.div
              variants={cardVariants}
              whileHover={{ y: -3, transition: { duration: 0.15 } }}
              className="relative flex h-36 flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 pb-6 shadow-xs transition-colors duration-150 hover:border-[#CBD5E1] hover:shadow-md"
            >
              <div className="absolute top-0 right-0 left-0 h-[2px] rounded-t-xl bg-gradient-to-r from-[#F35B19] via-[#F35B19]/40 to-transparent" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
                  Gateways
                </span>
                <span className="text-[#F35B19]">
                  <PiWifiHigh size={22} />
                </span>
              </div>
              <div>
                <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
                  {gatewaysError
                    ? '—'
                    : isLoadingGateways
                      ? '…'
                      : `${gatewaysOnline}/${gateways.length}`}
                </span>
                <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#E04B10]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${gatewayOperational ? 'bg-[#F35B19]' : 'bg-slate-400'}`}
                  />
                  <span className={gatewayOperational ? undefined : 'text-[#64748B]'}>
                    {gatewayStatus}
                  </span>
                </div>
              </div>

              {/* Chaveiro centralizado */}
              <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs ring-2 ring-[#FFFFFF]">
                <Image
                  src="/HeWa_logo.webp"
                  alt="HeWa"
                  width={22}
                  height={22}
                  className="h-5 w-5 rounded-full object-cover"
                />
              </div>
            </motion.div>
          </motion.div>
          <div className="mt-2 grid items-stretch gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <OverviewHistoryChart colaboradores={colaboradores} liveReadings={telemetriaHisto} />
            <OverviewDevices
              gateways={gateways}
              loading={isLoadingGateways}
              error={Boolean(gatewaysError)}
            />
          </div>
        </>
      )}
    </motion.div>
  )
}
