'use client'

import { PiMagnifyingGlass } from 'react-icons/pi'

interface MonitoramentoHeaderProps {
  hasColaboradorOnline: boolean
  searchQuery: string
  onSearchChange: (query: string) => void
}

/**
 * Header/Banner adaptativo da página de monitoramento em tempo real
 * Recolhe para visual compacto quando há colaboradores ativos
 */
export function MonitoramentoHeader({
  hasColaboradorOnline,
  searchQuery,
  onSearchChange,
}: MonitoramentoHeaderProps) {
  if (hasColaboradorOnline) {
    return (
      <header className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFF7ED] p-4.5 shadow-sm sm:flex-row sm:items-center">
        <div className="pointer-events-none absolute -top-[20%] -right-[5%] z-0 h-[100%] w-[50%] rounded-full bg-[#EA580C] opacity-25 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-[30%] -left-[10%] z-0 h-[80%] w-[40%] rounded-full bg-[#F97316] opacity-20 blur-[100px]" />

        <div className="relative z-10 flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
          <h1 className="text-xl font-black tracking-tight text-[#0F172A] lg:text-2xl">
            Monitoramento ao Vivo
          </h1>

          <div className="w-full max-w-xs">
            <label className="relative block w-full">
              <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[#EA580C]">
                <PiMagnifyingGlass size={16} />
              </span>
              <input
                type="search"
                aria-label="Buscar colaborador"
                placeholder="Buscar colaborador..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 w-full rounded-xl border border-[#EA580C]/20 bg-white/80 pr-3.5 pl-9 text-xs font-medium text-[#0F172A] shadow-inner backdrop-blur-md transition placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:bg-white focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none"
              />
            </label>
          </div>
        </div>

        <div className="relative z-10 shrink-0">
          <div className="flex items-center gap-2 rounded-xl border border-white/40 bg-white/60 px-3 py-1.5 shadow-sm backdrop-blur-md">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500"></span>
            </span>
            <span className="text-[10px] font-bold tracking-widest text-[#0F172A] uppercase">
              Conexão Realtime
            </span>
          </div>
        </div>
      </header>
    )
  }

  return (
    <header className="relative flex min-h-[220px] flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#FFF7ED] p-8 shadow-sm sm:p-10 xl:flex-row xl:items-end">
      <div className="pointer-events-none absolute -top-[10%] -right-[5%] z-0 h-[80%] w-[60%] rounded-full bg-[#EA580C] opacity-30 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-[20%] -left-[10%] z-0 h-[70%] w-[50%] rounded-full bg-[#F97316] opacity-25 blur-[120px]" />

      <div className="relative z-10 flex h-full w-full flex-1 flex-col justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-black tracking-[0.15em] text-[#EA580C] uppercase">
            Operação em Andamento
          </div>
          <h1 className="text-3xl font-black tracking-tight text-[#0F172A] lg:text-5xl">
            Monitoramento ao Vivo
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed font-medium text-[#64748B]">
            Acompanhamento em tempo real da telemetria da equipe para garantir a máxima segurança no
            ambiente de campo.
          </p>

          <div className="mt-8 max-w-md">
            <label className="relative block w-full">
              <span className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-4 text-[#EA580C]">
                <PiMagnifyingGlass size={18} />
              </span>
              <input
                type="search"
                aria-label="Buscar colaborador"
                placeholder="Buscar colaborador..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#EA580C]/20 bg-white/70 pr-4 pl-11 text-sm font-medium text-[#0F172A] shadow-inner backdrop-blur-md transition placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:bg-white focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="relative z-10 shrink-0">
        <div className="flex items-center gap-2 rounded-xl border border-white/40 bg-white/60 p-3 pr-5 shadow-sm backdrop-blur-md">
          <span className="relative flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75"></span>
            <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500"></span>
          </span>
          <span className="text-xs font-bold tracking-widest text-[#0F172A] uppercase">
            Conexão Realtime
          </span>
        </div>
      </div>
    </header>
  )
}
