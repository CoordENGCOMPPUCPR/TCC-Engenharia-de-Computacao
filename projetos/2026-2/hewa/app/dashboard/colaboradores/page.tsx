'use client'

import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import useSWR from 'swr'
import { motion, AnimatePresence } from 'motion/react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { fetcher } from '@/lib/fetcher'
import { isDeviceOnline } from '@/lib/telemetria'
import { createClient } from '@/utils/supabase/client'
import { Button } from '@/components/ui/button'
import {
  PiArrowsClockwise,
  PiPlus,
  PiPencilSimple,
  PiTrash,
  PiUser,
  PiWarningCircle,
  PiWatch,
  PiX,
  PiMagnifyingGlass,
} from 'react-icons/pi'
import type {
  ColaboradorFormData,
  ColaboradorFormSubmitEvent,
  ColaboradorListItem,
  WearableDisponivel,
} from '@/types/colaboradores'
import type { GatewayListItem } from '@/types/gateways'

export default function ColaboradoresPage() {
  const {
    data: colaboradores = [],
    error,
    isLoading,
    mutate,
  } = useSWR<ColaboradorListItem[]>('/api/colaboradores', fetcher, { refreshInterval: 5000 })
  const { data: gateways = [], isLoading: isLoadingGateways } = useSWR<GatewayListItem[]>(
    '/api/gateways',
    fetcher,
    { refreshInterval: 5000 },
  )
  const hasActiveGateway = gateways.some(
    (gateway) => gateway.ativo && gateway.provisionado && isDeviceOnline(gateway.ultimo_contato),
  )

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [colaboradorToDelete, setColaboradorToDelete] = useState<ColaboradorListItem | null>(null)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredColaboradores = colaboradores.filter((colab) => {
    if (!searchQuery) return true
    const q = searchQuery.toLowerCase()
    return (
      colab.nome.toLowerCase().includes(q) ||
      (colab.cargo && colab.cargo.toLowerCase().includes(q)) ||
      (colab.setor && colab.setor.toLowerCase().includes(q)) ||
      (colab.wearable?.mac_address && colab.wearable.mac_address.toLowerCase().includes(q))
    )
  })

  // Form states
  const [formData, setFormData] = useState<ColaboradorFormData>({
    nome: '',
    idade: '',
    cargo: '',
    setor: '',
    wearable_id: '',
  })

  const {
    data: wearables = [],
    isLoading: isLoadingWearables,
    mutate: mutateWearables,
  } = useSWR<WearableDisponivel[]>(isModalOpen ? '/api/wearables' : null, fetcher)

  const handleOpenModal = (colab?: ColaboradorListItem) => {
    if (colab) {
      setEditingId(colab.id)
      setFormData({
        nome: colab.nome,
        idade: colab.idade?.toString() || '',
        cargo: colab.cargo || '',
        setor: colab.setor || '',
        wearable_id: colab.wearable?.id || '',
      })
    } else {
      setEditingId(null)
      setFormData({ nome: '', idade: '', cargo: '', setor: '', wearable_id: '' })
    }
    setIsModalOpen(true)
  }

  const handleDelete = async (id: string) => {
    try {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) {
        toast.error('Sessão expirada', {
          description: 'Entre novamente para remover o colaborador.',
        })
        return
      }

      const res = await fetch(`/api/colaboradores/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })

      if (res.ok) {
        await mutate()
        toast.success('Colaborador removido com sucesso!', {
          description: 'O histórico de telemetria foi preservado.',
        })
        setIsDeleteDialogOpen(false)
      } else {
        const err = await res.json()
        toast.error('Não foi possível remover o colaborador', {
          description: err.error || 'Tente novamente em alguns instantes.',
        })
      }
    } catch (_err: unknown) {
      toast.error('Erro de conexão', {
        description: 'Não foi possível acessar o servidor. Tente novamente.',
      })
    }
  }

  const handleSubmit = async (e: ColaboradorFormSubmitEvent) => {
    e.preventDefault()

    try {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session?.user) {
        toast.error('Sessão expirada', {
          description: 'Entre novamente para salvar o colaborador.',
        })
        return
      }

      const payload = { ...formData }
      const url = editingId ? `/api/colaboradores/${editingId}` : '/api/colaboradores'
      const method = editingId ? 'PATCH' : 'POST'

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        setIsModalOpen(false)
        await mutate()
        await mutateWearables()
        toast.success(
          editingId ? 'Colaborador atualizado com sucesso!' : 'Colaborador cadastrado com sucesso!',
          {
            description: `${formData.nome} foi salvo com sucesso.`,
          },
        )
      } else {
        const errorData = await res.json()
        toast.error('Não foi possível salvar o colaborador', {
          description: errorData.error || 'Tente novamente em alguns instantes.',
        })
      }
    } catch (err: unknown) {
      toast.error('Erro de conexão', {
        description: err instanceof Error ? err.message : 'Tente novamente em alguns instantes.',
      })
    }
  }

  const colaboradorEmEdicao = editingId
    ? colaboradores.find((colab) => colab.id === editingId)
    : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col gap-6"
    >
      {/* HEADER DA PÁGINA (BANNER COM GRADIENTE) */}
      <header className="relative flex min-h-[220px] flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#FFF7ED] p-8 shadow-sm sm:p-10 xl:flex-row xl:items-end">
        {/* Glow Laranja Principal */}
        <div className="absolute -top-[10%] -right-[5%] z-0 h-[80%] w-[60%] rounded-full bg-[#EA580C] opacity-30 blur-[120px]" />
        {/* Glow Laranja Secundário */}
        <div className="absolute -bottom-[20%] -left-[10%] z-0 h-[70%] w-[50%] rounded-full bg-[#F97316] opacity-25 blur-[120px]" />

        <div className="relative z-10 flex h-full w-full flex-1 flex-col justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-black tracking-[0.15em] text-[#EA580C] uppercase">
              Gestão de Equipe
            </div>
            <h1 className="text-3xl font-black tracking-tight text-[#0F172A] lg:text-5xl">
              Colaboradores
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed font-medium text-[#64748B]">
              Administre seus operários de forma eficiente. Vincule placas e monitore a telemetria
              para garantir a máxima segurança no ambiente de campo.
            </p>

            {/* BARRA DE BUSCA */}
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
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[#EA580C]/20 bg-white/70 pr-4 pl-11 text-sm font-medium text-[#0F172A] shadow-inner backdrop-blur-md transition placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:bg-white focus:ring-2 focus:ring-[#EA580C]/20"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="relative z-10 shrink-0">
          <Button
            onClick={() => handleOpenModal()}
            className="flex h-11 items-center gap-2 rounded-xl bg-[#EA580C] px-6 font-bold text-white shadow-[0_4px_12px_rgba(234,88,12,0.3)] transition-all hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] active:bg-[#9A3412]"
          >
            <PiPlus size={18} /> Novo colaborador
          </Button>
        </div>
      </header>

      {!isLoadingGateways && !hasActiveGateway && (
        <div className="relative flex items-start gap-4 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-xs transition-all hover:border-[#CBD5E1]">
          {/* Top 3px amber gradient line accent */}
          <div className="absolute top-0 right-0 left-0 h-[3px] bg-gradient-to-r from-[#D97706] via-[#F59E0B]/60 to-transparent" />

          <span className="mt-0.5 shrink-0 text-[#D97706]">
            <PiWarningCircle size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Nenhum gateway provisionado está online
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Para que novos wearables apareçam na detecção automática ao cadastrar ou editar um
              colaborador, sua empresa precisa de ao menos um gateway configurado e com conexão
              ativa.
            </p>
            <div className="mt-3">
              <Link
                href="/dashboard/configuracoes"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0F172A] underline underline-offset-4 transition-colors hover:text-[#F35B19]"
              >
                Gerenciar Gateways nas Configurações &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TABELA DE COLABORADORES */}
      <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs">
        {isLoading ? (
          <div className="p-12 text-center font-medium text-[#64748B]">
            Carregando colaboradores...
          </div>
        ) : error ? (
          <div className="p-12 text-center font-medium text-[#DC2626]">
            Erro ao carregar colaboradores: {error.message}
          </div>
        ) : colaboradores.length === 0 ? (
          <div className="p-12 text-center font-medium text-[#64748B]">
            Nenhum colaborador cadastrado.
          </div>
        ) : filteredColaboradores.length === 0 ? (
          <div className="p-12 text-center font-medium text-[#64748B]">
            Nenhum colaborador encontrado para &quot;{searchQuery}&quot;.
          </div>
        ) : (
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC] text-[11px] font-bold tracking-wider text-[#475569] uppercase">
              <tr>
                <th className="px-6 py-3.5">Nome</th>
                <th className="px-5 py-3.5">Função / Setor</th>
                <th className="px-5 py-3.5">Wearable / MAC</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filteredColaboradores.map((colab, index) => {
                const wearableOnline =
                  colab.wearable?.ativo && isDeviceOnline(colab.wearable.ultimo_contato)
                const statusLabel = !colab.wearable
                  ? 'Sem wearable'
                  : !colab.wearable.ativo
                    ? 'Inativo'
                    : wearableOnline
                      ? 'Ativo'
                      : 'Offline'

                return (
                  <motion.tr
                    key={colab.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: index * 0.02 }}
                    className="transition-colors hover:bg-[#F8FAFC]"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2.5">
                        <PiUser size={18} className="shrink-0 text-[#EA580C]" />
                        <span className="text-sm font-bold text-[#0F172A]">{colab.nome}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-[#334155]">
                      <div className="font-semibold">{colab.cargo || 'Cargo não informado'}</div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        {colab.setor || 'Setor não informado'}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {colab.wearable?.mac_address ? (
                        <div className="flex items-center gap-2 text-sm text-[#334155]">
                          <PiWatch size={18} className="shrink-0 text-[#EA580C]" />
                          <span className="font-mono text-xs font-semibold text-[#0F172A]">
                            {colab.wearable.mac_address}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-[#94A3B8]">Sem wearable</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-2xs ${
                          wearableOnline
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            wearableOnline ? 'bg-[#00BA68]' : 'bg-[#94A3B8]'
                          }`}
                        />
                        {statusLabel}
                      </span>
                    </td>
                    <td className="space-x-1 px-6 py-4 text-right">
                      <button
                        onClick={() => handleOpenModal(colab)}
                        aria-label={`Editar ${colab.nome}`}
                        className="group relative inline-flex cursor-pointer items-center justify-center rounded-lg p-2 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                      >
                        <PiPencilSimple size={16} />
                        <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 -translate-x-1/2 rounded-md border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#FFFFFF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
                          Editar
                        </span>
                      </button>
                      <button
                        onClick={() => {
                          setColaboradorToDelete(colab)
                          setIsDeleteDialogOpen(true)
                        }}
                        aria-label={`Remover ${colab.nome}`}
                        className="group relative inline-flex cursor-pointer items-center justify-center rounded-lg p-2 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#DC2626]"
                      >
                        <PiTrash size={16} />
                        <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 -translate-x-1/2 rounded-md border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#FFFFFF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
                          Remover
                        </span>
                      </button>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL DE CADASTRO/EDIÇÃO */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0F172A]/45 p-4 will-change-[opacity]"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsModalOpen(false)
            }}
          >
            <motion.section
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="colaborador-dialog-title"
              className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl will-change-[transform,opacity]"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-gradient-to-r from-[#FFFFFF] to-[#FFFBF7] px-6 py-5">
                <h2
                  id="colaborador-dialog-title"
                  className="text-lg font-black tracking-tight text-[#0F172A]"
                >
                  {editingId ? 'Editar Colaborador' : 'Novo Colaborador'}
                </h2>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Fechar"
                  className="cursor-pointer rounded-xl p-1.5 text-[#64748B] transition-colors hover:bg-[#FFF7ED] hover:text-[#EA580C]"
                >
                  <PiX size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4 p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                    Nome Completo
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Ex: Carlos Silva"
                    value={formData.nome}
                    onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                    className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                    Idade
                  </label>
                  <input
                    required
                    type="number"
                    min={18}
                    max={100}
                    inputMode="numeric"
                    placeholder="Ex: 35"
                    value={formData.idade}
                    onChange={(e) => setFormData({ ...formData, idade: e.target.value })}
                    className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                  <p className="mt-1.5 text-xs text-[#64748B]">
                    Usada somente para calcular o limite individual de frequencia cardiaca.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                      Cargo / Função
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="Ex: Operador"
                      value={formData.cargo || ''}
                      onChange={(e) => setFormData({ ...formData, cargo: e.target.value })}
                      className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                      Setor
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="Ex: Produção"
                      value={formData.setor || ''}
                      onChange={(e) => setFormData({ ...formData, setor: e.target.value })}
                      className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFBF7] p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <label
                      htmlFor="wearable_id"
                      className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#0F172A] uppercase"
                    >
                      <PiWatch size={17} className="text-[#EA580C]" />
                      <span>{editingId ? 'Wearable do colaborador' : 'Wearable detectado'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => mutateWearables()}
                      className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-1.5 text-xs font-bold text-[#EA580C] shadow-sm transition-colors hover:bg-[#FFEDD5] hover:text-[#C2410C]"
                    >
                      <PiArrowsClockwise size={14} /> Atualizar
                    </button>
                  </div>

                  <select
                    id="wearable_id"
                    value={formData.wearable_id}
                    onChange={(e) => setFormData({ ...formData, wearable_id: e.target.value })}
                    disabled={isLoadingWearables}
                    className="h-11 w-full cursor-pointer rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 disabled:cursor-wait disabled:opacity-60"
                  >
                    <option value="">
                      {editingId ? 'Manter sem wearable' : 'Cadastrar sem wearable'}
                    </option>
                    {colaboradorEmEdicao?.wearable && (
                      <option value={colaboradorEmEdicao.wearable.id}>
                        {colaboradorEmEdicao.wearable.mac_address || 'MAC não identificado'} (atual)
                      </option>
                    )}
                    {wearables.map((wearable) => (
                      <option key={wearable.id} value={wearable.id}>
                        {wearable.mac_address || 'MAC não identificado'}
                      </option>
                    ))}
                  </select>

                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                    {isLoadingWearables
                      ? 'Buscando dispositivos...'
                      : editingId
                        ? wearables.length > 0
                          ? 'Para trocar a placa, selecione um novo wearable detectado. O histórico será preservado.'
                          : 'Para trocar a placa, ligue o novo wearable próximo ao gateway e clique em Atualizar.'
                        : wearables.length > 0
                          ? 'Selecione o dispositivo que será entregue ao colaborador.'
                          : 'Nenhum dispositivo pendente. Ligue o wearable próximo ao gateway.'}
                  </p>
                </div>

                <Button
                  type="submit"
                  className="mt-3 h-11 w-full rounded-xl bg-[#EA580C] font-bold text-[#FFFFFF] shadow-md transition-all hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] active:bg-[#9A3412]"
                >
                  Salvar Colaborador
                </Button>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Remover colaborador?"
        description={`Tem certeza que deseja remover ${colaboradorToDelete?.nome ?? 'este colaborador'}? O histórico de telemetria será preservado.`}
        confirmLabel="Remover"
        onConfirm={() => {
          if (colaboradorToDelete) void handleDelete(colaboradorToDelete.id)
        }}
      />
    </motion.div>
  )
}
