'use client'

import { Suspense, useState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { FormEntrar } from './entrar'
import { FormCadastro } from './cadastro'
import { CarouselOverlay } from './carousel-overlay'

function LoginPageContent() {
  const [isRegister, setIsRegister] = useState(false)

  const logo = (
    <div className="mb-6 flex items-center justify-center gap-3">
      <Image
        src="/HeWa_logo.webp"
        alt="Logo HeWa"
        width={64}
        height={64}
        priority
        className="h-14 w-14 rounded-md object-contain shadow-sm"
      />
      <div className="text-left">
        <div className="text-2xl font-bold text-[#D10000]">HeWa</div>
        <div className="mt-0.5 text-[11px] font-medium text-[#8C5A32]">
          HeatWatch · Controle térmico
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F8EEE7] p-4 font-sans selection:bg-[#D10000] selection:text-white md:p-6">
      <div className="fixed inset-0 z-0 overflow-hidden bg-[#F8EEE7]">
        <CarouselOverlay />
      </div>

      <div className="relative z-10 flex h-[calc(100dvh-2rem)] min-h-[580px] w-full max-w-[1080px] overflow-hidden rounded-lg border border-white/20 bg-[#FFFDFB] shadow-[0_28px_80px_rgba(22,11,8,0.42)] md:h-[min(700px,calc(100dvh-3rem))] lg:min-h-[620px]">
        <FormEntrar isRegister={isRegister} setIsRegister={setIsRegister} logo={logo} />
        <FormCadastro isRegister={isRegister} setIsRegister={setIsRegister} logo={logo} />

        <div
          className={`absolute top-0 z-50 hidden h-full w-[42%] overflow-hidden bg-[#D10000] shadow-[-12px_0_32px_rgba(90,0,0,0.14)] transition-all duration-700 ease-[cubic-bezier(0.68,-0.2,0.265,1.2)] lg:flex ${isRegister ? 'left-0 rounded-r-2xl' : 'left-[58%] rounded-l-2xl'}`}
        >
          <div className="absolute inset-0 flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#D10000] text-center">
            <div className="absolute top-0 right-0 left-0 h-1.5 bg-[#E89A26]" />
            <div className="relative z-10 flex h-full w-full items-center justify-center">
              <div
                className={`absolute flex flex-col items-center gap-7 px-12 transition-all delay-150 duration-500 ${isRegister ? 'pointer-events-none translate-x-[130%] opacity-0' : 'translate-x-0 opacity-100'}`}
              >
                <div>
                  <span className="mb-5 inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-[#FFE1A8] uppercase">
                    Primeira vez no HeWa?
                  </span>
                  <h2 className="mb-4 text-3xl leading-tight font-bold text-white">
                    Cadastre sua empresa
                  </h2>
                  <p className="mx-auto max-w-[320px] text-base leading-7 font-normal text-red-50/90">
                    Organize colaboradores, dispositivos e alertas térmicos em um único painel.
                  </p>
                  <div className="mx-auto mt-8 h-1 w-14 rounded-full bg-[#E89A26]" />
                </div>
                <Button
                  onClick={() => setIsRegister(true)}
                  className="h-12 rounded-md bg-white px-10 text-sm font-bold text-[#A10000] shadow-lg transition-transform duration-200 hover:scale-[1.03] hover:bg-[#FFF4E6]"
                >
                  Criar conta
                </Button>
              </div>

              <div
                className={`absolute flex flex-col items-center gap-7 px-12 transition-all delay-150 duration-500 ${isRegister ? 'translate-x-0 opacity-100' : 'pointer-events-none -translate-x-[130%] opacity-0'}`}
              >
                <div>
                  <span className="mb-5 inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-[#FFE1A8] uppercase">
                    Já utiliza o HeWa?
                  </span>
                  <h2 className="mb-4 text-3xl leading-tight font-bold text-white">
                    Continue seu monitoramento
                  </h2>
                  <p className="mx-auto max-w-[320px] text-base leading-7 font-normal text-red-50/90">
                    Entre para acompanhar a telemetria e os alertas da sua equipe.
                  </p>
                  <div className="mx-auto mt-8 h-1 w-14 rounded-full bg-[#E89A26]" />
                </div>
                <Button
                  onClick={() => setIsRegister(false)}
                  className="h-12 rounded-md bg-white px-10 text-sm font-bold text-[#A10000] shadow-lg transition-transform duration-200 hover:scale-[1.03] hover:bg-[#FFF4E6]"
                >
                  Fazer login
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F8EEE7]" />}>
      <LoginPageContent />
    </Suspense>
  )
}
