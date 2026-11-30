'use client'

import { Suspense, useState, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence } from 'motion/react'
import { useTelemetria } from '@/hooks/useTelemetria'
import type { TelemetriaRow } from '@/types/database'
import { isTelemetriaOnline } from '@/lib/telemetria'
import { MonitoramentoHeader } from './_components/MonitoramentoHeader'
import { ColaboradorCard } from './_components/ColaboradorCard'
import { ColaboradorTelemetriaModal } from './_components/ColaboradorTelemetriaModal'

export default function TempoRealPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-slate-400">Carregando monitoramento…</div>
      }
    >
      <TempoRealContent />
    </Suspense>
  )
}

function TempoRealContent() {
  const { telemetria: telemetriaHisto, colaboradores, isLoading } = useTelemetria()
  const [searchQuery, setSearchQuery] = useState('')
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedColaboradorId = searchParams.get('colaborador')
  function setSelectedColaboradorId(id: string | null) {
    const params = new URLSearchParams(searchParams.toString())
    if (id) params.set('colaborador', id)
    else params.delete('colaborador')
    const query = params.toString()
    router.replace(`/dashboard/monitoramento/tempo-real${query ? `?${query}` : ''}`, {
      scroll: false,
    })
  }

  // Mapa de histórico indexado por id_colaborador
  const historyMap = useMemo(() => {
    const map = new Map<string, TelemetriaRow[]>()
    telemetriaHisto.forEach((leitura) => {
      if (leitura.id_colaborador) {
        const list = map.get(leitura.id_colaborador) || []
        list.push(leitura)
        map.set(leitura.id_colaborador, list)
      }
    })
    return map
  }, [telemetriaHisto])

  // Colaboradores filtrados e ordenados por nível de risco
  const listaColaboradores = useMemo(() => {
    if (!colaboradores.length) return []

    return colaboradores
      .filter((colab) => {
        if (!searchQuery) return true
        const q = searchQuery.toLowerCase()
        return (
          colab.nome.toLowerCase().includes(q) ||
          (colab.cargo && colab.cargo.toLowerCase().includes(q)) ||
          (colab.setor && colab.setor.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        const leituraA = historyMap.get(a.id)?.[0]
        const leituraB = historyMap.get(b.id)?.[0]
        const onlineA = isTelemetriaOnline(leituraA)
        const onlineB = isTelemetriaOnline(leituraB)

        const nivelA = onlineA && leituraA ? leituraA.nivel_alerta : -1
        const nivelB = onlineB && leituraB ? leituraB.nivel_alerta : -1
        return nivelB - nivelA
      })
  }, [colaboradores, historyMap, searchQuery])

  const hasColaboradorOnline = useMemo(() => {
    return colaboradores.some((colab) => {
      const leitura = historyMap.get(colab.id)?.[0]
      return isTelemetriaOnline(leitura)
    })
  }, [colaboradores, historyMap])

  const selectedColaborador = useMemo(() => {
    if (!selectedColaboradorId) return null
    return colaboradores.find((c) => c.id === selectedColaboradorId) || null
  }, [colaboradores, selectedColaboradorId])

  return (
    <div className="flex h-full w-full flex-col gap-4 sm:gap-5">
      {/* BANNER ADAPTATIVO */}
      <MonitoramentoHeader
        hasColaboradorOnline={hasColaboradorOnline}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* GRADE DE CARDS */}
      {isLoading ? (
        <div className="w-full animate-pulse rounded-2xl border border-slate-100 bg-white p-12 text-center font-medium text-slate-400 shadow-sm">
          Carregando dados da telemetria...
        </div>
      ) : listaColaboradores.length === 0 ? (
        <div className="w-full rounded-2xl border border-slate-100 bg-white p-10 text-center font-medium text-slate-400 shadow-sm">
          Nenhum colaborador encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          <AnimatePresence mode="popLayout">
            {listaColaboradores.map((colab, index) => {
              const list = historyMap.get(colab.id) || []
              const leituraAtual = list[0] || null
              const leituraAnterior = list[1] || null

              return (
                <ColaboradorCard
                  key={colab.id}
                  colaborador={colab}
                  leituraAtual={leituraAtual}
                  leituraAnterior={leituraAnterior}
                  index={index}
                  onClick={() => setSelectedColaboradorId(colab.id)}
                />
              )
            })}
          </AnimatePresence>
        </div>
      )}

      {/* MODAL DE TELEMETRIA INDIVIDUAL */}
      {selectedColaborador && (
        <ColaboradorTelemetriaModal
          colaborador={selectedColaborador}
          todasTelemetrias={telemetriaHisto}
          onClose={() => setSelectedColaboradorId(null)}
        />
      )}
    </div>
  )
}
