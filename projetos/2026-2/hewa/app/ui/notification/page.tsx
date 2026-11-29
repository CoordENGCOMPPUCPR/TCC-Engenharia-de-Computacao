'use client'

import { useState } from 'react'
import {
  PiBellRinging,
  PiCheckCircle,
  PiInfo,
  PiSpinnerGap,
  PiWarning,
  PiXCircle,
} from 'react-icons/pi'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

const samples = [
  {
    label: 'Sucesso',
    description: 'Confirma que uma operação foi concluída.',
    icon: PiCheckCircle,
    iconClass: 'bg-emerald-100 text-emerald-700',
    show: () =>
      toast.success('Colaborador cadastrado', {
        description: 'Maria Oliveira foi salva com sucesso.',
      }),
  },
  {
    label: 'Erro',
    description: 'Informa falhas de API, sessão ou conexão.',
    icon: PiXCircle,
    iconClass: 'bg-red-100 text-[#BC0000]',
    show: () =>
      toast.error('Não foi possível salvar', {
        description: 'Verifique sua conexão e tente novamente.',
      }),
  },
  {
    label: 'Informação',
    description: 'Apresenta avisos que não interrompem o fluxo.',
    icon: PiInfo,
    iconClass: 'bg-[#FFE6BD] text-[#9A3D00]',
    show: () =>
      toast.info('Recuperação de senha', {
        description: 'Esta funcionalidade ainda está em desenvolvimento.',
      }),
  },
  {
    label: 'Atenção',
    description: 'Destaca uma condição que merece cuidado.',
    icon: PiWarning,
    iconClass: 'bg-amber-100 text-amber-700',
    show: () =>
      toast.warning('Gateway aguardando ativação', {
        description: 'Ligue a placa e aguarde a próxima sincronização.',
      }),
  },
]

export default function NotificationPage() {
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

  const showLoading = () => {
    const id = toast.loading('Sincronizando dispositivos', {
      description: 'Buscando gateways e wearables próximos.',
    })

    window.setTimeout(() => toast.dismiss(id), 5000)
  }

  const showAll = () => {
    samples.forEach((sample, index) => {
      window.setTimeout(() => sample.show(), index * 90)
    })
    window.setTimeout(showLoading, samples.length * 90)
  }

  return (
    <main className="min-h-dvh bg-[#F8EEE7] px-5 py-10 text-[#2D211D] sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#D98C25]/30 bg-[#FFF7E8] px-3 py-1 text-xs font-bold text-[#8A3C00] uppercase">
              <PiBellRinging size={15} /> Laboratório visual
            </span>
            <h1 className="text-3xl font-bold text-[#5A0000] sm:text-4xl">Notificações do HeWa</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 font-medium text-[#74635D]">
              Esta página temporária permite revisar os estados, textos e animações antes da
              integração definitiva.
            </p>
          </div>
          <Button
            type="button"
            onClick={showAll}
            className="h-11 gap-2 bg-[#BC0000] px-5 font-bold text-white shadow-md hover:bg-[#9F0000]"
          >
            <PiBellRinging size={18} /> Mostrar todas
          </Button>
        </div>

        <section className="grid gap-4 md:grid-cols-2">
          {samples.map((sample) => {
            const Icon = sample.icon
            return (
              <article
                key={sample.label}
                className="flex items-center gap-4 rounded-xl border border-[#B85A00]/20 bg-[#FFFDF9] p-5 shadow-sm"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${sample.iconClass}`}
                >
                  <Icon size={23} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold text-[#5A0000]">{sample.label}</h2>
                  <p className="mt-1 text-xs leading-5 font-medium text-[#74635D]">
                    {sample.description}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={sample.show}
                  className="h-9 shrink-0 border border-[#B85A00]/25 bg-[#FFF7E8] px-3 text-xs font-bold text-[#8A3C00] hover:bg-[#FFE6BD]"
                >
                  Visualizar
                </Button>
              </article>
            )
          })}

          <article className="flex items-center gap-4 rounded-xl border border-[#B85A00]/20 bg-[#FFFDF9] p-5 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E8EEF7] text-[#536B8E]">
              <PiSpinnerGap size={23} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-[#5A0000]">Carregamento</h2>
              <p className="mt-1 text-xs leading-5 font-medium text-[#74635D]">
                Indica uma operação assíncrona em andamento.
              </p>
            </div>
            <Button
              type="button"
              onClick={showLoading}
              className="h-9 shrink-0 border border-[#B85A00]/25 bg-[#FFF7E8] px-3 text-xs font-bold text-[#8A3C00] hover:bg-[#FFE6BD]"
            >
              Visualizar
            </Button>
          </article>

          <article className="flex items-center gap-4 rounded-xl border border-[#B85A00]/20 bg-[#FFFDF9] p-5 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-100 text-[#BC0000]">
              <PiWarning size={23} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-bold text-[#5A0000]">Confirmação destrutiva</h2>
              <p className="mt-1 text-xs leading-5 font-medium text-[#74635D]">
                Substitui os antigos confirmadores nativos do navegador.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setIsConfirmOpen(true)}
              className="h-9 shrink-0 border border-[#B85A00]/25 bg-[#FFF7E8] px-3 text-xs font-bold text-[#8A3C00] hover:bg-[#FFE6BD]"
            >
              Visualizar
            </Button>
          </article>
        </section>
      </div>

      <ConfirmDialog
        open={isConfirmOpen}
        onOpenChange={setIsConfirmOpen}
        title="Excluir gateway?"
        description="Excluir “Gateway da produção” da empresa? As telemetrias antigas serão preservadas."
        confirmLabel="Excluir"
        onConfirm={() =>
          toast.success('Exemplo confirmado', {
            description: 'Nenhum dado real foi alterado nesta página.',
          })
        }
      />
    </main>
  )
}
