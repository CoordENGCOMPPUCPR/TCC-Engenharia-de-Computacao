'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import useSWR from 'swr'
import {
  PiArrowsClockwise,
  PiCheckCircle,
  PiNetwork,
  PiPencilSimple,
  PiPlus,
  PiTrash,
  PiWifiHigh,
  PiX,
} from 'react-icons/pi'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { fetcher } from '@/lib/fetcher'
import { isDeviceOnline } from '@/lib/telemetria'
import type {
  GatewayFormData,
  GatewayFormSubmitEvent,
  GatewayListItem,
  PendingGatewayListItem,
} from '@/types/gateways'
import { createClient } from '@/utils/supabase/client'

const EMPTY_FORM: GatewayFormData = { nome: '', gateway_id: '' }

export default function ConfiguracoesPage() {
  const {
    data: gateways = [],
    error,
    isLoading,
    mutate,
  } = useSWR<GatewayListItem[]>('/api/gateways', fetcher, { refreshInterval: 5000 })
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingGateway, setEditingGateway] = useState<GatewayListItem | null>(null)
  const [formData, setFormData] = useState<GatewayFormData>(EMPTY_FORM)
  const [createdGateway, setCreatedGateway] = useState<GatewayListItem | null>(null)
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [deletingGatewayId, setDeletingGatewayId] = useState<string | null>(null)
  const [gatewayToDelete, setGatewayToDelete] = useState<GatewayListItem | null>(null)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const {
    data: pendingGateways = [],
    error: pendingGatewaysError,
    isLoading: isLoadingPendingGateways,
    mutate: mutatePendingGateways,
  } = useSWR<PendingGatewayListItem[]>(
    isModalOpen && !editingGateway ? '/api/gateways/pending' : null,
    fetcher,
    { refreshInterval: 5000 },
  )

  const openCreateModal = () => {
    setEditingGateway(null)
    setFormData(EMPTY_FORM)
    setCreatedGateway(null)
    setFormError('')
    setIsModalOpen(true)
  }

  const openEditModal = (gateway: GatewayListItem) => {
    setEditingGateway(gateway)
    setFormData({ nome: gateway.nome, gateway_id: gateway.id })
    setCreatedGateway(null)
    setFormError('')
    setIsModalOpen(true)
  }

  const closeModal = () => {
    if (isSaving) return
    setIsModalOpen(false)
  }

  const handleSubmit = async (event: GatewayFormSubmitEvent) => {
    event.preventDefault()
    setIsSaving(true)
    setFormError('')

    try {
      const {
        data: { session },
      } = await createClient().auth.getSession()

      if (!session) {
        setFormError('Sua sessão expirou. Entre novamente.')
        return
      }

      const response = await fetch(
        editingGateway ? `/api/gateways/${editingGateway.id}` : '/api/gateways',
        {
          method: editingGateway ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(editingGateway ? { nome: formData.nome } : formData),
        },
      )
      const result = await response.json()

      if (!response.ok) {
        setFormError(result.error ?? 'Não foi possível salvar o gateway.')
        return
      }

      await mutate()
      await mutatePendingGateways()

      if (editingGateway) {
        setIsModalOpen(false)
        toast.success('Gateway atualizado', {
          description: `${formData.nome} foi salvo com sucesso.`,
        })
      } else {
        setCreatedGateway(result as GatewayListItem)
      }
    } catch (reason: unknown) {
      setFormError(reason instanceof Error ? reason.message : 'Erro de conexão.')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async (gateway: GatewayListItem) => {
    setDeletingGatewayId(gateway.id)

    try {
      const {
        data: { session },
      } = await createClient().auth.getSession()

      if (!session) {
        toast.error('Sessão expirada', {
          description: 'Entre novamente para excluir o gateway.',
        })
        return
      }

      const response = await fetch(`/api/gateways/${gateway.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })

      if (!response.ok) {
        const result = await response.json()
        toast.error('Não foi possível excluir o gateway', {
          description: result.error ?? 'Tente novamente em alguns instantes.',
        })
        return
      }

      await mutate()
      toast.success('Gateway excluído', {
        description: 'As telemetrias antigas foram preservadas.',
      })
    } catch (reason: unknown) {
      toast.error('Erro de conexão', {
        description:
          reason instanceof Error ? reason.message : 'Não foi possível acessar o servidor.',
      })
    } finally {
      setDeletingGatewayId(null)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-col gap-6"
    >
      <header className="relative flex min-h-[220px] flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#E5E7EB] bg-[#FFF7ED] p-8 shadow-sm sm:p-10 xl:flex-row xl:items-end">
        <div className="absolute -top-[10%] -right-[5%] z-0 h-[80%] w-[60%] rounded-full bg-[#EA580C] opacity-30 blur-[120px]" />
        <div className="absolute -bottom-[20%] -left-[10%] z-0 h-[70%] w-[50%] rounded-full bg-[#F97316] opacity-25 blur-[120px]" />

        <div className="relative z-10 max-w-2xl">
          <div className="mb-2 text-xs font-black tracking-[0.15em] text-[#EA580C] uppercase">
            Infraestrutura
          </div>
          <h1 className="text-3xl font-black tracking-tight text-[#0F172A] lg:text-5xl">
            Configurações
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed font-medium text-[#64748B]">
            Gerencie os gateways responsáveis por receber e encaminhar a telemetria da empresa.
          </p>
        </div>

        <div className="relative z-10 shrink-0">
          <Button
            type="button"
            onClick={openCreateModal}
            className="h-11 gap-2 rounded-xl bg-[#EA580C] px-6 font-bold text-white shadow-[0_4px_12px_rgba(234,88,12,0.3)] transition-all hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] active:bg-[#9A3412]"
          >
            <PiPlus size={18} /> Novo gateway
          </Button>
        </div>
      </header>

      <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
              <PiNetwork size={21} />
            </span>
            <div>
              <h2 className="font-bold text-[#0F172A]">Gateways cadastrados</h2>
              <p className="text-sm text-[#64748B]">Dispositivos vinculados à empresa</p>
            </div>
          </div>
          <span className="rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1 text-xs font-bold text-[#475569]">
            {gateways.length} {gateways.length === 1 ? 'dispositivo' : 'dispositivos'}
          </span>
        </div>

        {isLoading ? (
          <div className="p-12 text-center font-medium text-[#64748B]">Carregando gateways...</div>
        ) : error ? (
          <div className="p-12 text-center font-medium text-[#DC2626]">
            Não foi possível carregar os gateways.
          </div>
        ) : gateways.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF7ED] text-[#EA580C]">
              <PiWifiHigh size={25} />
            </span>
            <p className="font-bold text-[#0F172A]">Nenhum gateway cadastrado</p>
            <p className="mt-1 text-sm text-[#64748B]">
              Ligue um gateway para detectá-lo e iniciar o cadastro.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {gateways.map((gateway, index) => {
              const gatewayOnline = gateway.ativo && isDeviceOnline(gateway.ultimo_contato)
              const statusLabel = !gateway.ativo
                ? 'Inativo'
                : !gatewayOnline
                  ? 'Offline'
                  : gateway.provisionado
                    ? 'Online'
                    : 'Aguardando ativação'

              return (
                <motion.div
                  key={gateway.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.03 }}
                  className="flex min-h-18 flex-wrap items-center gap-4 px-6 py-4 transition-colors hover:bg-[#F8FAFC]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
                    <PiWifiHigh size={20} />
                  </span>
                  <div className="min-w-44 flex-1">
                    <p className="text-sm font-bold text-[#0F172A]">{gateway.nome}</p>
                    <p className="mt-0.5 font-mono text-xs text-[#64748B]">
                      {gateway.mac_address ?? 'MAC não configurado'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                      !gatewayOnline
                        ? 'border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B]'
                        : gateway.provisionado
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        !gatewayOnline
                          ? 'bg-[#94A3B8]'
                          : gateway.provisionado
                            ? 'bg-emerald-500'
                            : 'bg-amber-500'
                      }`}
                    />
                    {statusLabel}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(gateway)}
                      aria-label={`Editar ${gateway.nome}`}
                      className="group relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                    >
                      <PiPencilSimple size={17} />
                      <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 -translate-x-1/2 rounded-md border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#FFFFFF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
                        Editar
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGatewayToDelete(gateway)
                        setIsDeleteDialogOpen(true)
                      }}
                      disabled={deletingGatewayId === gateway.id}
                      aria-label={`Excluir ${gateway.nome}`}
                      className="group relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#DC2626] disabled:cursor-wait disabled:opacity-50"
                    >
                      <PiTrash size={17} />
                      <span className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-50 -translate-x-1/2 rounded-md border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#FFFFFF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
                        Excluir
                      </span>
                    </button>
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}
      </section>

      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0F172A]/45 p-4 will-change-[opacity]"
            onClick={(event) => {
              if (event.target === event.currentTarget) closeModal()
            }}
          >
            <motion.section
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="gateway-dialog-title"
              className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl will-change-[transform,opacity]"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-gradient-to-r from-[#FFFFFF] to-[#FFFBF7] px-6 py-5">
                <div>
                  <h2
                    id="gateway-dialog-title"
                    className="text-lg font-bold tracking-tight text-[#0F172A]"
                  >
                    {createdGateway
                      ? 'Gateway cadastrado'
                      : editingGateway
                        ? 'Editar gateway'
                        : 'Novo gateway'}
                  </h2>
                  {!createdGateway && (
                    <p className="mt-1 text-sm text-[#64748B]">
                      {editingGateway
                        ? 'Altere o nome exibido no sistema.'
                        : 'Escolha um dispositivo detectado e dê um nome a ele.'}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Fechar"
                  className="cursor-pointer rounded-xl p-1.5 text-[#64748B] transition-colors hover:bg-[#FFF7ED] hover:text-[#EA580C]"
                >
                  <PiX size={20} />
                </button>
              </div>

              {createdGateway ? (
                <div className="space-y-5 p-6">
                  <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
                    <PiCheckCircle size={22} className="shrink-0" />
                    <div>
                      <p className="font-bold">{createdGateway.nome}</p>
                      <p className="font-mono text-xs">{createdGateway.mac_address}</p>
                    </div>
                  </div>

                  <p className="rounded-xl border border-[#E5E7EB] bg-[#FFFBF7] p-4 text-sm font-medium text-[#475569]">
                    Ao se conectar, o gateway buscará sua credencial automaticamente e a guardará na
                    memória interna.
                  </p>

                  <Button
                    type="button"
                    onClick={closeModal}
                    className="h-11 w-full rounded-xl bg-[#EA580C] font-bold text-white shadow-md transition-all hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] active:bg-[#9A3412]"
                  >
                    Concluir
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5 p-6">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                      Nome
                    </label>
                    <input
                      required
                      value={formData.nome}
                      onChange={(event) => setFormData({ ...formData, nome: event.target.value })}
                      placeholder="Gateway da produção"
                      className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                    />
                  </div>

                  {editingGateway ? (
                    <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFBF7] px-5 py-4">
                      <p className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                        Dispositivo
                      </p>
                      <p className="mt-1 font-mono text-sm font-medium text-[#0F172A]">
                        {editingGateway.mac_address}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFBF7] p-5">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <label
                          htmlFor="gateway_id"
                          className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#0F172A] uppercase"
                        >
                          <PiWifiHigh size={17} className="text-[#EA580C]" /> Gateway detectado
                        </label>
                        <button
                          type="button"
                          onClick={() => mutatePendingGateways()}
                          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-1.5 text-xs font-bold text-[#EA580C] shadow-sm transition-colors hover:bg-[#FFEDD5] hover:text-[#C2410C]"
                        >
                          <PiArrowsClockwise size={15} /> Atualizar
                        </button>
                      </div>

                      <select
                        id="gateway_id"
                        required
                        value={formData.gateway_id}
                        onChange={(event) =>
                          setFormData({ ...formData, gateway_id: event.target.value })
                        }
                        disabled={isLoadingPendingGateways || pendingGateways.length === 0}
                        className={`h-11 w-full cursor-pointer rounded-xl border border-[#CBD5E1]/80 bg-[#FFFFFF] px-3 font-mono text-sm font-medium text-[#0F172A] shadow-inner transition outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 disabled:opacity-60 ${
                          isLoadingPendingGateways
                            ? 'disabled:cursor-wait'
                            : 'disabled:cursor-not-allowed'
                        }`}
                      >
                        <option value="">Selecione um gateway</option>
                        {pendingGateways.map((gateway) => (
                          <option key={gateway.id} value={gateway.id}>
                            {gateway.mac_address}
                          </option>
                        ))}
                      </select>

                      <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                        {pendingGatewaysError
                          ? 'Não foi possível buscar os dispositivos.'
                          : isLoadingPendingGateways
                            ? 'Buscando dispositivos...'
                            : pendingGateways.length > 0
                              ? 'Selecione o gateway que será usado por esta empresa.'
                              : 'Nenhum gateway detectado. Ligue a placa e aguarde alguns segundos.'}
                      </p>
                    </div>
                  )}

                  {formError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                      {formError}
                    </div>
                  )}

                  <div className="flex justify-end gap-3 border-t border-[#E5E7EB] pt-5">
                    <Button
                      type="button"
                      onClick={closeModal}
                      className="h-10 rounded-xl px-5 font-bold text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSaving || (!editingGateway && !formData.gateway_id)}
                      className="h-10 rounded-xl bg-[#EA580C] px-5 font-bold text-white shadow-sm transition-all hover:bg-[#C2410C] hover:shadow-md active:scale-[0.98] active:bg-[#9A3412]"
                    >
                      {isSaving
                        ? 'Salvando...'
                        : editingGateway
                          ? 'Salvar alterações'
                          : 'Cadastrar'}
                    </Button>
                  </div>
                </form>
              )}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Excluir gateway?"
        description={`Excluir “${gatewayToDelete?.nome ?? 'este gateway'}” da empresa? As telemetrias antigas serão preservadas.`}
        confirmLabel="Excluir"
        onConfirm={() => {
          if (gatewayToDelete) void handleDelete(gatewayToDelete)
        }}
      />
    </motion.div>
  )
}
