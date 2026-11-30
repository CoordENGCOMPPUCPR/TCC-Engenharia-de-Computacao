'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { PiArrowUpRight, PiBroadcast, PiPlugsConnected, PiWatch } from 'react-icons/pi'
import type { GatewayListItem } from '@/types/gateways'
import type { ColaboradorListItem } from '@/types/colaboradores'
import { fetcher } from '@/lib/fetcher'
import { isDeviceOnline } from '@/lib/telemetria'

function contactLabel(contact: string | null) {
  if (!contact || !Number.isFinite(Date.parse(contact))) return 'Nenhum contato registrado'
  return `Último contato: ${new Date(contact).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
}

export function OverviewDevices({
  gateways,
  loading,
  error,
}: {
  gateways: GatewayListItem[]
  loading: boolean
  error: boolean
}) {
  const {
    data: people = [],
    isLoading,
    error: peopleError,
  } = useSWR<ColaboradorListItem[]>('/api/colaboradores', fetcher, { refreshInterval: 10_000 })
  const wearables = people.filter((person) => person.wearable)
  const onlineGateways = gateways.filter(
    (g) => g.ativo && g.provisionado && isDeviceOnline(g.ultimo_contato),
  ).length
  const onlineWearables = wearables.filter(
    (p) => p.wearable?.ativo && isDeviceOnline(p.wearable.ultimo_contato),
  ).length

  const groups = [
    {
      title: 'Gateways',
      href: '/dashboard/configuracoes',
      icon: PiBroadcast,
      online: onlineGateways,
      total: gateways.length,
      loading,
      error,
      empty: 'Nenhum gateway cadastrado.',
      rows: gateways.map((gateway) => ({
        id: gateway.id,
        name: gateway.nome,
        detail: gateway.mac_address ?? 'MAC não disponível',
        contact: gateway.ultimo_contato,
        status: !gateway.ativo
          ? 'Desativado'
          : !gateway.provisionado
            ? 'Aguardando ativação'
            : isDeviceOnline(gateway.ultimo_contato)
              ? 'Online'
              : 'Sem contato recente',
      })),
    },
    {
      title: 'Vestíveis vinculados',
      href: '/dashboard/colaboradores',
      icon: PiWatch,
      online: onlineWearables,
      total: wearables.length,
      loading: isLoading,
      error: Boolean(peopleError),
      empty: 'Nenhum vestível vinculado a um colaborador.',
      rows: wearables.map((person) => ({
        id: person.wearable!.id,
        name: person.nome,
        detail: person.wearable!.mac_address ?? 'MAC não disponível',
        contact: person.wearable!.ultimo_contato,
        status: !person.wearable!.ativo
          ? 'Desativado'
          : isDeviceOnline(person.wearable!.ultimo_contato)
            ? 'Online'
            : 'Sem contato recente',
      })),
    },
  ]

  return (
    <section
      aria-labelledby="devices-heading"
      className="flex h-full min-w-0 flex-col rounded-xl border border-t-2 border-stone-200 border-t-[#F35B19] bg-white shadow-xs"
    >
      <div className="border-b border-stone-100 px-4 py-4">
        <div>
          <h2
            id="devices-heading"
            className="flex items-center gap-2 text-sm font-bold text-stone-800"
          >
            <PiPlugsConnected size={19} className="text-[#F35B19]" /> Conectividade
          </h2>
          <p className="mt-1 text-[11px] text-stone-400">
            Situação dos dispositivos e último contato
          </p>
        </div>
      </div>
      <div className="grid flex-1 grid-rows-2 divide-y divide-stone-100">
        {groups.map((group) => (
          <div key={group.title} className="min-w-0 px-4 py-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-bold text-stone-700">
                <group.icon size={17} className="text-[#F35B19]" />
                {group.title}
              </h3>
              <Link
                href={group.href}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[#E04B10] hover:underline"
                aria-label={`Gerenciar ${group.title.toLowerCase()}`}
              >
                {group.error || group.loading ? '—' : `${group.online}/${group.total} online`}
                <PiArrowUpRight size={13} />
              </Link>
            </div>
            {group.error ? (
              <p role="alert" className="rounded-lg bg-stone-50 p-3 text-xs text-stone-500">
                Não foi possível consultar os dispositivos.
              </p>
            ) : group.loading ? (
              <p role="status" className="p-3 text-xs text-stone-500">
                Carregando dispositivos…
              </p>
            ) : group.rows.length === 0 ? (
              <p className="rounded-lg bg-stone-50 p-3 text-xs text-stone-500">{group.empty}</p>
            ) : (
              <ul className="max-h-28 space-y-1 overflow-y-auto pr-1">
                {group.rows
                  .sort(
                    (a, b) =>
                      Number(a.status === 'Online') - Number(b.status === 'Online') ||
                      a.name.localeCompare(b.name),
                  )
                  .map((row) => (
                    <li
                      key={row.id}
                      className="rounded-lg bg-stone-50/70 px-2.5 py-2"
                      title={row.detail}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-xs font-semibold text-stone-700">
                          {row.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold ${row.status === 'Online' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${row.status === 'Online' ? 'bg-emerald-500' : 'bg-slate-400'}`}
                          />
                          {row.status}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-stone-400">
                        <span>{contactLabel(row.contact)}</span>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <p className="border-t border-stone-100 px-4 py-2.5 text-[10px] text-stone-400">
        Online: contato nos últimos 35 segundos.
      </p>
    </section>
  )
}
