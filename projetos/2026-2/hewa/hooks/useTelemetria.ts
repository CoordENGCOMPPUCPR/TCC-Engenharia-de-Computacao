import useSWR, { useSWRConfig } from 'swr'
import useSWRSubscription from 'swr/subscription'
import { fetcher } from '@/lib/fetcher'
import { createClient } from '@/utils/supabase/client'
import type { TelemetriaRow, ColaboradorRow } from '@/types/database'

export function useTelemetria() {
  const { mutate } = useSWRConfig()

  const { data: telemetria = [], isLoading: isLoadingTele } = useSWR<TelemetriaRow[]>(
    '/api/telemetria',
    fetcher,
    {
      // O Realtime atualiza imediatamente; isto também recupera eventos do canal atrasados ou perdidos.
      refreshInterval: 5000,
    },
  )
  const { data: colaboradores = [], isLoading: isLoadingColab } = useSWR<ColaboradorRow[]>(
    '/api/colaboradores',
    fetcher,
  )

  useSWRSubscription('telemetria-realtime', (_key, { next: _next }) => {
    const supabase = createClient()
    const channel = supabase
      .channel('public:telemetria')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'telemetria' },
        (payload) => {
          // Atualiza a lista global de telemetria otimisticamente
          mutate(
            '/api/telemetria',
            (currentData: TelemetriaRow[] = []) => {
              const reading = payload.new as TelemetriaRow
              return [reading, ...currentData.filter((item) => item.id !== reading.id)].sort(
                (a, b) => Date.parse(b.timestamp_coleta) - Date.parse(a.timestamp_coleta),
              )
            },
            false,
          )
        },
      )
      .on('system', {}, (payload) => {
        if (payload.extension === 'postgres_changes' && payload.status === 'ok') {
          // Sincroniza quando a escuta do banco estiver pronta, inclusive ao reconectar.
          void mutate('/api/telemetria')
          void mutate('/api/colaboradores')
        } else if (payload.status === 'error') {
          console.warn('[Telemetria Realtime]', payload.message)
        }
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('[Telemetria Realtime]', status, error)
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  })

  return {
    telemetria,
    colaboradores,
    isLoading: isLoadingTele || isLoadingColab,
  }
}
