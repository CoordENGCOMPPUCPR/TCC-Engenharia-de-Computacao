'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { AnimatePresence, motion } from 'motion/react'
import useSWR from 'swr'
import { toast } from 'sonner'
import {
  PiArrowClockwise,
  PiCalendarBlank,
  PiClockCountdown,
  PiDownloadSimple,
  PiEye,
  PiHeartbeat,
  PiIdentificationBadge,
  PiShieldCheck,
  PiThermometerHot,
  PiUser,
  PiUsersThree,
  PiWarning,
  PiWarningCircle,
  PiSpinnerGap,
} from 'react-icons/pi'
import { Button } from '@/components/ui/button'
import { ReportPdfPreviewModal } from '@/components/dashboard/ReportPdfPreviewModal'
import { fetcher } from '@/lib/fetcher'
import type { ColaboradorListItem } from '@/types/colaboradores'
import type {
  HistoricalReport,
  ReportInsightItemProps,
  ReportMetricCardProps,
  ReportPeriodDays,
  ReportRiskBadgeProps,
} from '@/types/relatorios'

const containerVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 10, scale: 0.98 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 320,
      damping: 24,
    },
  },
}

const periodOptions: { value: ReportPeriodDays; label: string }[] = [
  { value: 7, label: 'Últimos 7 dias' },
  { value: 14, label: 'Últimos 14 dias' },
  { value: 30, label: 'Últimos 30 dias' },
]

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

function formatCompactDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(`${value}T12:00:00Z`))
}

function formatMinutes(value: number) {
  if (value < 60) return `${value} min`
  const hours = Math.floor(value / 60)
  const minutes = value % 60
  return minutes > 0 ? `${hours}h ${minutes}min` : `${hours}h`
}

function MetricCard({ label, value, helper, tone, icon }: ReportMetricCardProps) {
  const iconColors = {
    red: 'text-[#DC2626]',
    darkOrange: 'text-[#C2410C]',
    orange: 'text-[#EA580C]',
    green: 'text-[#00BA68]',
    blue: 'text-[#2563EB]',
    neutral: 'text-[#64748B]',
  }

  return (
    <motion.article
      variants={itemVariants}
      whileHover={{ y: -3, transition: { duration: 0.15 } }}
      className="relative flex min-h-36 flex-col justify-between rounded-2xl border border-[#E5E7EB]/80 bg-gradient-to-b from-[#FFFFFF] to-[#FFFBF7] p-5 pb-6 shadow-sm transition-all duration-200 hover:border-[#F97316]/30 hover:shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold tracking-[0.08em] text-[#64748B] uppercase">
          {label}
        </span>
        <span className={`shrink-0 ${iconColors[tone]}`}>{icon}</span>
      </div>
      <div>
        <p className="text-3xl leading-none font-extrabold tracking-tight text-[#0F172A] lg:text-4xl">
          {value}
        </p>
        <p className="mt-2 text-xs font-medium text-[#64748B]">{helper}</p>
      </div>

      {/* Chaveiro / Medallion na borda inferior: metade dentro, metade fora */}
      <div className="absolute -bottom-3.5 left-1/2 z-10 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFBF7] shadow-xs ring-2 ring-[#FFFFFF]">
        <Image
          src="/HeWa_logo.webp"
          alt="HeWa"
          width={22}
          height={22}
          className="h-5 w-5 rounded-full object-cover"
        />
      </div>
    </motion.article>
  )
}

function RiskBadge({ level }: ReportRiskBadgeProps) {
  const variants = {
    normal: {
      label: 'Normal',
      dotColor: 'bg-[#00BA68]',
    },
    atencao: {
      label: 'Atenção',
      dotColor: 'bg-[#EA580C]',
    },
    critico: {
      label: 'Crítico',
      dotColor: 'bg-[#DC2626]',
    },
  }
  const variant = variants[level]

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB]/80 bg-gradient-to-b from-[#FFFFFF] to-[#FFFBF7] px-2.5 py-0.5 text-[11px] font-bold text-[#0F172A] shadow-xs">
      <span className={`h-1.5 w-1.5 rounded-full ${variant.dotColor}`} />
      {variant.label}
    </span>
  )
}

function InsightItem({ insight }: ReportInsightItemProps) {
  const variants = {
    neutral: {
      icon: <PiCalendarBlank size={22} className="text-[#64748B]" />,
      topGradient: 'bg-gradient-to-r from-[#94A3B8] via-[#CBD5E1] to-transparent',
      kickerColor: 'text-[#64748B]',
      kickerLabel: 'Informativo',
    },
    attention: {
      icon: <PiWarning size={22} className="text-[#EA580C]" />,
      topGradient: 'bg-gradient-to-r from-[#EA580C] via-[#F97316]/60 to-transparent',
      kickerColor: 'text-[#C2410C]',
      kickerLabel: 'Ponto de Atenção',
    },
    critical: {
      icon: <PiWarningCircle size={22} className="text-[#DC2626]" />,
      topGradient: 'bg-gradient-to-r from-[#DC2626] via-[#EF4444]/60 to-transparent',
      kickerColor: 'text-[#DC2626]',
      kickerLabel: 'Intervenção Crítica',
    },
    positive: {
      icon: <PiShieldCheck size={22} className="text-[#00BA68]" />,
      topGradient: 'bg-gradient-to-r from-[#00BA68] via-[#10B981]/60 to-transparent',
      kickerColor: 'text-[#059669]',
      kickerLabel: 'Operação Estável',
    },
  }
  const variant = variants[insight.tone]

  return (
    <motion.article
      variants={itemVariants}
      whileHover={{ y: -3, transition: { duration: 0.15 } }}
      className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E5E7EB]/80 bg-gradient-to-b from-[#FFFFFF] to-[#FFFBF7] p-5 shadow-sm transition-all duration-200 hover:border-[#F97316]/30 hover:shadow-md"
    >
      {/* Top 3px gradient line accent */}
      <div className={`absolute top-0 right-0 left-0 h-[3px] ${variant.topGradient}`} />

      <div className="relative flex items-start gap-3.5">
        <span className="mt-0.5 shrink-0">{variant.icon}</span>
        <div className="min-w-0 flex-1">
          <div
            className={`mb-1 text-[10px] font-extrabold tracking-wider uppercase ${variant.kickerColor}`}
          >
            {variant.kickerLabel}
          </div>
          <h3 className="text-sm font-bold text-[#0F172A]">{insight.title}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">{insight.description}</p>
        </div>
      </div>
    </motion.article>
  )
}

export function ReportsDashboard() {
  const [periodDays, setPeriodDays] = useState<ReportPeriodDays>(7)
  const [selectedCollaboratorId, setSelectedCollaboratorId] = useState('')
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [pdfPreview, setPdfPreview] = useState<{ url: string; filename: string } | null>(null)

  const reportUrl = useMemo(() => {
    const params = new URLSearchParams({ periodo: String(periodDays) })
    if (selectedCollaboratorId) params.set('colaborador', selectedCollaboratorId)
    return `/api/relatorios?${params.toString()}`
  }, [periodDays, selectedCollaboratorId])

  const { data: report, error, isLoading, mutate } = useSWR<HistoricalReport>(reportUrl, fetcher)
  const { data: collaborators = [] } = useSWR<ColaboradorListItem[]>('/api/colaboradores', fetcher)

  const maxDailyReadings = Math.max(
    1,
    ...(report?.dailyMetrics.flatMap((day) => [
      day.readings - day.attentionReadings - day.criticalReadings,
      day.attentionReadings,
      day.criticalReadings,
    ]) ?? []),
  )
  const totalAlerts = report
    ? report.alertDistribution.attention + report.alertDistribution.critical
    : 0

  const closePdfPreview = useCallback(() => {
    setPdfPreview(null)
  }, [])

  useEffect(() => {
    return () => {
      if (pdfPreview) URL.revokeObjectURL(pdfPreview.url)
    }
  }, [pdfPreview])

  const handlePreview = async () => {
    if (!report || report.summary.totalReadings === 0) return

    setIsGeneratingPdf(true)
    try {
      const { createHistoricalReportPdfBlob, getHistoricalReportPdfFilename } =
        await import('@/lib/relatorio/pdf')
      const blob = createHistoricalReportPdfBlob(report)
      setPdfPreview({
        url: URL.createObjectURL(blob),
        filename: getHistoricalReportPdfFilename(report),
      })
    } catch {
      toast.error('Não foi possível gerar o PDF', {
        description: 'Tente novamente em alguns instantes.',
      })
    } finally {
      setIsGeneratingPdf(false)
    }
  }

  const handleDirectDownload = async () => {
    if (!report || report.summary.totalReadings === 0) return

    setIsDownloadingPdf(true)
    try {
      const { downloadHistoricalReportPdf } = await import('@/lib/relatorio/pdf')
      downloadHistoricalReportPdf(report)
    } catch {
      toast.error('Não foi possível baixar o PDF', {
        description: 'Tente novamente em alguns instantes.',
      })
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mx-auto flex w-full max-w-[1600px] flex-col gap-7"
    >
      <header className="relative flex min-h-[280px] flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm sm:p-10 xl:flex-row xl:items-end">
        {/* ========================================================================= */}
        {/* BANNER IMPROVISADO (Fundo em CSS) */}
        {/* ========================================================================= */}
        <div className="absolute inset-0 z-0 bg-[#fff7ed]" />
        {/* Glow Laranja Principal - Cor pura para evitar rosa */}
        <div className="absolute -top-[10%] -right-[5%] z-0 h-[80%] w-[60%] rounded-full bg-[#EA580C] opacity-30 blur-[120px]" />
        {/* Glow Laranja Secundário - Sem vermelho na mistura */}
        <div className="absolute -bottom-[20%] -left-[10%] z-0 h-[70%] w-[50%] rounded-full bg-[#F97316] opacity-25 blur-[120px]" />

        {/* DICA: Quando você gerar a imagem no ChatGPT, você pode descomentar a linha abaixo e colocar o caminho da sua imagem */}
        {/* <div className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-20 mix-blend-overlay" style={{ backgroundImage: "url('/sua-imagem-gerada.png')" }} /> */}

        <div className="relative z-10 flex h-full flex-col justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-black tracking-[0.15em] text-[#EA580C] uppercase">
              Histórico Ocupacional
            </div>
            <h1 className="text-3xl font-black tracking-tight text-[#0F172A] lg:text-5xl">
              Relatórios e Análise Histórica
            </h1>
            <p className="mt-3 max-w-3xl text-sm font-medium text-[#64748B]">
              Consolidação das condições térmicas, telemetria contínua e distribuição de alertas.
            </p>
          </div>

          {report && (
            <div className="mt-6 flex w-fit flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[#E5E7EB]/50 bg-white/60 px-4 py-3 text-xs font-medium text-[#64748B] backdrop-blur-sm">
              <span>
                Período:{' '}
                <strong className="font-semibold text-[#0F172A]">
                  {formatDate(report.period.start)}
                </strong>{' '}
                até{' '}
                <strong className="font-semibold text-[#0F172A]">
                  {formatDate(report.period.end)}
                </strong>
              </span>
              <span>
                Atualizado em:{' '}
                <strong className="font-semibold text-[#0F172A]">
                  {new Date(report.generatedAt).toLocaleString('pt-BR')}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex min-w-44 flex-col gap-1.5 text-xs font-bold text-[#475569]">
            <span className="flex items-center gap-1.5">
              <PiCalendarBlank size={16} /> Período
            </span>
            <select
              value={periodDays}
              onChange={(event) => setPeriodDays(Number(event.target.value) as ReportPeriodDays)}
              className="h-11 cursor-pointer rounded-xl border border-[#CBD5E1]/80 bg-white/70 px-4 text-sm font-semibold text-[#334155] shadow-inner backdrop-blur-md transition outline-none hover:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
            >
              {periodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex min-w-52 flex-col gap-1.5 text-xs font-bold text-[#475569]">
            <span className="flex items-center gap-1.5">
              <PiIdentificationBadge size={16} /> Colaborador
            </span>
            <select
              value={selectedCollaboratorId}
              onChange={(event) => setSelectedCollaboratorId(event.target.value)}
              className="h-11 cursor-pointer rounded-xl border border-[#CBD5E1]/80 bg-white/70 px-4 text-sm font-semibold text-[#334155] shadow-inner backdrop-blur-md transition outline-none hover:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
            >
              <option value="">Toda a equipe</option>
              {collaborators.map((collaborator) => (
                <option key={collaborator.id} value={collaborator.id}>
                  {collaborator.nome}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center gap-2">
            <Button
              onClick={handlePreview}
              disabled={
                isLoading || isGeneratingPdf || isDownloadingPdf || !report?.summary.totalReadings
              }
              className="h-11 shrink-0 gap-2 rounded-xl bg-[#EA580C] px-6 text-sm font-bold text-white shadow-md transition hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGeneratingPdf ? (
                <PiSpinnerGap size={20} className="animate-spin" />
              ) : (
                <PiEye size={20} />
              )}
              {isGeneratingPdf ? 'Gerando...' : 'Visualizar PDF'}
            </Button>

            <Button
              onClick={handleDirectDownload}
              disabled={
                isLoading || isGeneratingPdf || isDownloadingPdf || !report?.summary.totalReadings
              }
              aria-label="Baixar PDF diretamente"
              title="Baixar PDF"
              className="h-11 w-11 shrink-0 rounded-xl border border-[#EA580C]/30 bg-white/80 p-0 text-[#EA580C] shadow-sm backdrop-blur-md transition hover:border-[#EA580C] hover:bg-[#FFF7ED] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDownloadingPdf ? (
                <PiSpinnerGap size={20} className="animate-spin" />
              ) : (
                <PiDownloadSimple size={20} />
              )}
            </Button>
          </div>
        </div>
      </header>

      {error ? (
        <section className="flex min-h-52 flex-col items-center justify-center rounded-2xl border border-[#FECACA] bg-gradient-to-b from-[#FFFFFF] to-[#FEF2F2] px-6 text-center shadow-sm">
          <PiWarningCircle size={32} className="text-[#DC2626]" />
          <h2 className="mt-3 font-bold text-[#0F172A]">Não foi possível gerar o relatório</h2>
          <p className="mt-1 text-sm text-[#64748B]">{error.message}</p>
          <Button
            onClick={() => mutate()}
            className="mt-4 h-9 gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-xs font-bold text-[#DC2626] shadow-sm transition-all hover:border-[#FECACA] hover:bg-[#FEF2F2]"
          >
            <PiArrowClockwise size={16} />
            Tentar novamente
          </Button>
        </section>
      ) : isLoading || !report ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-xl border border-[#E5E7EB] bg-[#FFFFFF]"
            />
          ))}
        </div>
      ) : (
        <>
          <motion.section
            variants={containerVariants}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 gap-4 gap-y-6 pb-2 lg:grid-cols-3 xl:grid-cols-6"
          >
            <MetricCard
              label="Equipe monitorada"
              value={`${report.summary.monitoredCollaborators}/${report.summary.registeredCollaborators}`}
              helper={`${report.summary.totalReadings.toLocaleString('pt-BR')} leituras processadas`}
              tone="green"
              icon={<PiUsersThree size={22} />}
            />
            <MetricCard
              label="Leituras seguras"
              value={`${report.summary.safeReadingRate}%`}
              helper={`${totalAlerts.toLocaleString('pt-BR')} alertas no período`}
              tone="green"
              icon={<PiShieldCheck size={22} />}
            />
            <MetricCard
              label="Temp. ambiente média"
              value={`${report.summary.averageAmbientTemperature} °C`}
              helper={`${report.summary.averageHumidity}% de umidade média`}
              tone="orange"
              icon={<PiThermometerHot size={22} />}
            />
            <MetricCard
              label="Temp. corporal média"
              value={`${report.summary.averageBodyTemperature} °C`}
              helper="Média entre colaboradores"
              tone="darkOrange"
              icon={<PiThermometerHot size={22} />}
            />
            <MetricCard
              label="Frequência média"
              value={`${report.summary.averageHeartRate} bpm`}
              helper="Média entre colaboradores"
              tone="red"
              icon={<PiHeartbeat size={22} />}
            />
            <MetricCard
              label="Tempo em alerta"
              value={formatMinutes(report.summary.estimatedAlertMinutes)}
              helper="Estimativa por intervalo"
              tone="red"
              icon={<PiClockCountdown size={22} />}
            />
          </motion.section>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.7fr)]">
            <section className="min-w-0 rounded-2xl border border-[#E5E7EB]/80 bg-gradient-to-b from-[#FFFFFF] to-[#FFFBF7] p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Evolução do período</h2>
                  <p className="mt-1 text-xs font-medium text-[#64748B]">
                    Quantidades diárias de leituras normais, em atenção e críticas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-xs bg-[#00BA68]" /> Normal
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-xs bg-[#D97706]" /> Atenção
                  </span>
                  <span className="flex items-center gap-1.5">
                    <i className="h-2.5 w-2.5 rounded-xs bg-[#DC2626]" /> Crítico
                  </span>
                </div>
              </div>

              <div className="mt-6 overflow-x-auto pb-2">
                <div
                  className="grid h-52 items-end gap-2 border-b border-[#E5E7EB]"
                  style={{
                    minWidth: `${Math.max(640, report.dailyMetrics.length * 74)}px`,
                    gridTemplateColumns: `repeat(${report.dailyMetrics.length}, minmax(62px, 1fr))`,
                  }}
                >
                  {report.dailyMetrics.map((day, index) => {
                    return (
                      <div key={day.date} className="flex h-full flex-col items-center justify-end">
                        <div className="flex h-[142px] items-end gap-1.5">
                          {[
                            {
                              label: 'Normal',
                              count: day.readings - day.attentionReadings - day.criticalReadings,
                              color: '#00BA68',
                            },
                            { label: 'Atenção', count: day.attentionReadings, color: '#D97706' },
                            { label: 'Crítico', count: day.criticalReadings, color: '#DC2626' },
                          ].map((series, seriesIndex) => (
                            <motion.div
                              key={series.label}
                              initial={{ height: 0 }}
                              animate={{
                                height:
                                  series.count > 0
                                    ? Math.max(5, (series.count / maxDailyReadings) * 130)
                                    : 0,
                              }}
                              transition={{
                                duration: 0.5,
                                ease: [0.16, 1, 0.3, 1],
                                delay: index * 0.02 + 0.1 + seriesIndex * 0.05,
                              }}
                              title={`${formatCompactDate(day.date)}: ${series.count} leituras — ${series.label}`}
                              className="relative w-2.5 rounded-t-sm"
                              style={{ backgroundColor: series.color }}
                            >
                              {series.count > 0 && (
                                <span
                                  className="absolute -top-4 left-1/2 -translate-x-1/2 text-[10px] font-bold"
                                  style={{ color: series.color }}
                                >
                                  {series.count}
                                </span>
                              )}
                            </motion.div>
                          ))}
                        </div>
                        <span className="mt-2 pb-2 text-[10px] font-semibold text-[#64748B]">
                          {formatCompactDate(day.date)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#E5E7EB]/80 bg-gradient-to-b from-[#FFFFFF] to-[#FFFBF7] p-6 shadow-sm">
              <h2 className="text-lg font-bold text-[#0F172A]">Distribuição das leituras</h2>
              <p className="mt-1 text-xs font-medium text-[#64748B]">
                Participação de cada nível no período.
              </p>

              <div className="mt-7 space-y-6">
                {[
                  {
                    label: 'Normal',
                    value: report.alertDistribution.normal,
                    color: 'bg-[#00BA68]',
                  },
                  {
                    label: 'Atenção',
                    value: report.alertDistribution.attention,
                    color: 'bg-[#D97706]',
                  },
                  {
                    label: 'Crítico',
                    value: report.alertDistribution.critical,
                    color: 'bg-[#DC2626]',
                  },
                ].map((item) => {
                  const percentage = report.summary.totalReadings
                    ? Math.round((item.value / report.summary.totalReadings) * 100)
                    : 0

                  return (
                    <div key={item.label}>
                      <div className="mb-2 flex items-center justify-between text-xs font-bold">
                        <span className="text-[#0F172A]">{item.label}</span>
                        <span className="text-[#64748B]">
                          {item.value.toLocaleString('pt-BR')} · {percentage}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#F1F5F9]">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                          className={`h-full rounded-full ${item.color}`}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          </div>

          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
                  Análise por colaborador
                </h2>
                <p className="mt-1 text-xs font-medium text-[#64748B]">
                  Médias, máximas e ocorrências consolidadas no período selecionado.
                </p>
              </div>
              <span className="text-xs font-bold text-[#64748B]">
                {report.collaborators.length} com leituras
              </span>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB]/80 bg-white shadow-sm">
              <table className="w-full min-w-[1120px] border-collapse text-left">
                <thead className="border-b border-[#E5E7EB] bg-[#FAFAF9] text-[11px] font-bold tracking-wider text-[#475569] uppercase">
                  <tr>
                    <th className="px-5 py-3.5">Colaborador</th>
                    <th className="px-5 py-3.5">Leituras</th>
                    <th className="px-5 py-3.5">Temp. corporal</th>
                    <th className="px-5 py-3.5">Freq. cardíaca</th>
                    <th className="px-5 py-3.5">Temp. ambiente</th>
                    <th className="px-5 py-3.5">Umidade</th>
                    <th className="px-5 py-3.5">Alertas</th>
                    <th className="px-5 py-3.5">Tempo em alerta</th>
                    <th className="px-5 py-3.5">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {report.collaborators.map((collaborator, index) => (
                    <motion.tr
                      key={collaborator.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: index * 0.02 }}
                      className="transition-colors odd:bg-white even:bg-[#FFF7ED] hover:bg-[#FFEDD5]"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <PiUser size={18} className="shrink-0 text-[#EA580C]" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0F172A]">{collaborator.name}</p>
                            <p className="mt-0.5 text-[11px] text-[#64748B]">
                              {collaborator.sector || 'Setor não informado'}
                              {collaborator.role ? ` · ${collaborator.role}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-[#334155]">
                        {collaborator.readings.toLocaleString('pt-BR')}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-[#334155]">
                        <strong className="text-[#0F172A]">
                          {collaborator.averageBodyTemperature} °C
                        </strong>
                        <span className="mt-0.5 block text-[10px] text-[#94A3B8]">
                          máx. {collaborator.maximumBodyTemperature} °C
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-[#334155]">
                        <strong className="text-[#0F172A]">
                          {collaborator.averageHeartRate} bpm
                        </strong>
                        <span className="mt-0.5 block text-[10px] text-[#94A3B8]">
                          máx. {collaborator.maximumHeartRate} bpm
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-[#334155]">
                        <strong className="text-[#0F172A]">
                          {collaborator.averageAmbientTemperature} °C
                        </strong>
                        <span className="mt-0.5 block text-[10px] text-[#94A3B8]">
                          máx. {collaborator.maximumAmbientTemperature} °C
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-[#334155]">
                        {collaborator.averageHumidity}%
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold">
                        <span className="block text-[#B45309]">
                          {collaborator.attentionReadings} atenção
                        </span>
                        <span className="mt-0.5 block text-[#DC2626]">
                          {collaborator.criticalReadings} críticos
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm font-semibold text-[#334155]">
                        {formatMinutes(collaborator.estimatedAlertMinutes)}
                      </td>
                      <td className="px-5 py-3.5">
                        <RiskBadge level={collaborator.riskLevel} />
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>

              {report.collaborators.length === 0 && (
                <div className="flex min-h-40 flex-col items-center justify-center px-6 text-center">
                  <PiCalendarBlank size={28} className="text-[#94A3B8]" />
                  <p className="mt-3 text-sm font-bold text-[#0F172A]">
                    Nenhuma leitura encontrada
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Altere o período ou selecione outro colaborador.
                  </p>
                </div>
              )}
            </div>
          </section>

          <section>
            <div className="mb-4">
              <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
                Recomendações preventivas
              </h2>
              <p className="mt-1 text-xs font-medium text-[#64748B]">
                Pontos de apoio para segurança do trabalho e planejamento operacional.
              </p>
            </div>
            <motion.div
              variants={containerVariants}
              initial="hidden"
              animate="show"
              className="grid gap-4 lg:grid-cols-3"
            >
              {report.insights.map((insight) => (
                <InsightItem key={insight.id} insight={insight} />
              ))}
            </motion.div>
          </section>
        </>
      )}
      <AnimatePresence>
        {pdfPreview && (
          <ReportPdfPreviewModal
            url={pdfPreview.url}
            filename={pdfPreview.filename}
            onClose={closePdfPreview}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
