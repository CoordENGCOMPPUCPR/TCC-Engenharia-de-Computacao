'use client'

import { useMemo, useState } from 'react'
import { useTelemetria } from '@/hooks/useTelemetria'
import {
  PiTerminalWindow,
  PiCheckCircleFill,
  PiWarningCircleFill,
  PiWarningFill,
  PiCaretRight,
  PiCaretDown,
} from 'react-icons/pi'
import { isMetricValid } from '@/lib/telemetria'

export default function LogsPage() {
  const { telemetria, colaboradores, isLoading } = useTelemetria()
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(new Set())

  // Pré-indexa colaboradores por id para lookup O(1) dentro do .map() de telemetria
  // Evita o padrão N² de .find() dentro de .map()
  const colaboradoresMap = useMemo(
    () => new Map(colaboradores.map((c) => [c.id, c])),
    [colaboradores],
  )

  const toggleLog = (id: string) => {
    setExpandedLogs((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="flex h-full w-full flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-800">Console de Telemetria</h1>
        <p className="mt-1 font-medium text-slate-500">
          Logs em tempo real no formato terminal. Clique em uma linha para ver o payload completo.
        </p>
      </div>

      {isLoading ? (
        <div className="w-full animate-pulse rounded-2xl bg-slate-900 p-12 text-center font-medium text-slate-400 shadow-sm">
          Aguardando conexão com o broker de telemetria...
        </div>
      ) : (
        <div className="w-full flex-none overflow-hidden rounded-xl border border-slate-800 bg-[#0D1117] font-mono text-sm shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 bg-[#161B22] px-4 py-3 text-slate-400">
            <div className="flex items-center gap-2">
              <PiTerminalWindow size={18} />
              <span className="text-xs font-semibold tracking-widest uppercase">
                Terminal Output
              </span>
            </div>
            <div className="flex gap-1.5">
              <div className="h-3 w-3 rounded-full bg-slate-600/50"></div>
              <div className="h-3 w-3 rounded-full bg-slate-600/50"></div>
              <div className="h-3 w-3 rounded-full bg-green-500/80 shadow-[0_0_8px_rgba(34,197,94,0.6)]"></div>
            </div>
          </div>

          <div className="custom-scrollbar max-h-[700px] overflow-y-auto p-2">
            {telemetria.length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                Nenhum pacote recebido até o momento.
              </div>
            ) : (
              telemetria.map((log) => {
                const colab = colaboradoresMap.get(log.id_colaborador ?? '')
                const nomeStr = colab ? colab.nome : 'Dispositivo Desconhecido'

                const dataObj = new Date(log.timestamp_coleta)
                const horaStr = dataObj.toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  fractionalSecondDigits: 3,
                })

                const isExpanded = expandedLogs.has(log.id)
                const heartRateValid = isMetricValid(log, 'frequencia_cardiaca')
                const skinTemperatureValid = isMetricValid(log, 'temperatura_corporal')

                let Icon = PiCheckCircleFill
                let colorClass = 'text-green-500'
                let statusText = 'OK'

                if (log.nivel_alerta === 1) {
                  Icon = PiWarningFill
                  colorClass = 'text-yellow-500'
                  statusText = 'WARN'
                } else if (log.nivel_alerta >= 2) {
                  Icon = PiWarningCircleFill
                  colorClass = 'text-red-500'
                  statusText = 'CRIT'
                }

                return (
                  <div key={log.id} className="border-b border-white/5 last:border-0">
                    <button
                      onClick={() => toggleLog(log.id)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left font-normal transition-colors hover:bg-white/5"
                    >
                      <div className="w-4 flex-none text-slate-500">
                        {isExpanded ? <PiCaretDown /> : <PiCaretRight />}
                      </div>
                      <div className="w-[126px] flex-none text-slate-500">[{horaStr}]</div>
                      <div className={`flex w-[68px] flex-none items-center gap-1.5 ${colorClass}`}>
                        <Icon size={13} className="shrink-0" />
                        <span className="text-xs font-medium">{statusText}</span>
                      </div>
                      <div className="truncate text-slate-300">
                        <span className="font-medium text-blue-400">{nomeStr}</span> transmitiu
                        métricas vitais. FC:{' '}
                        <span className="text-purple-400">
                          {heartRateValid ? `${log.frequencia_cardiaca}bpm` : 'sem sinal'}
                        </span>
                        , T. pele:{' '}
                        <span className="text-orange-400">
                          {skinTemperatureValid ? `${log.temperatura_corporal}°C` : 'sem sinal'}
                        </span>
                        .
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="overflow-x-auto bg-black/40 px-10 py-3 text-xs text-slate-400">
                        <pre>{JSON.stringify(log, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
