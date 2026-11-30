'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import type { LoginMetricProps, LoginTelemetrySlide } from '@/types/auth'

const slides: LoginTelemetrySlide[] = [
  {
    name: 'Carlos Souza',
    role: 'Operador de Máquinas',
    bodyTemperature: '36,8 °C',
    heartRate: '82 bpm',
    ambientTemperature: '31,4 °C',
    humidity: '58%',
    status: 'Normal',
    statusColor: 'text-emerald-300',
    statusBackground: 'bg-emerald-400',
    statusRing: 'ring-emerald-400/40',
  },
  {
    name: 'Ana Silva',
    role: 'Engenheira de Segurança',
    bodyTemperature: '37,5 °C',
    heartRate: '95 bpm',
    ambientTemperature: '35,2 °C',
    humidity: '61%',
    status: 'Atenção',
    statusColor: 'text-amber-300',
    statusBackground: 'bg-amber-400',
    statusRing: 'ring-amber-400/40',
  },
  {
    name: 'Roberto Dias',
    role: 'Manutenção Externa',
    bodyTemperature: '38,2 °C',
    heartRate: '115 bpm',
    ambientTemperature: '39,1 °C',
    humidity: '47%',
    status: 'Crítico',
    statusColor: 'text-red-300',
    statusBackground: 'bg-red-500',
    statusRing: 'ring-red-500/40',
  },
]

function Metric({ label, value, bordered = false, top = false }: LoginMetricProps) {
  return (
    <div
      className={`min-w-0 py-2 ${bordered ? 'border-l border-white/10 pl-4' : 'pr-4'} ${top ? 'border-t border-white/10 pt-4' : ''}`}
    >
      <span className="block text-[9px] font-semibold text-white/45 uppercase">{label}</span>
      <span className="mt-1 block text-base font-bold text-white">{value}</span>
    </div>
  )
}

export function CarouselOverlay() {
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrent((previous) => (previous + 1) % slides.length)
    }, 5000)

    return () => window.clearInterval(timer)
  }, [])

  const slide = slides[current]

  return (
    <div className="absolute inset-0 h-full w-full overflow-hidden bg-[#F8EEE7]">
      <Image
        src="/hewa-login-wallpaper-v2.png"
        alt=""
        fill
        preload
        sizes="100vw"
        className="object-cover object-center"
      />

      <div className="absolute inset-0 bg-[#2D1712]/15" />

      <section
        className="absolute bottom-6 left-6 hidden w-[340px] rounded-lg border border-white/15 bg-[#130f0d]/75 p-5 text-white shadow-2xl backdrop-blur-md 2xl:block"
        aria-label="Exemplo de telemetria de colaborador"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2.5">
              <span
                className={`h-2 w-2 animate-pulse rounded-full ring-2 ${slide.statusBackground} ${slide.statusRing}`}
              />
              <span className={`text-[11px] font-bold uppercase ${slide.statusColor}`}>
                {slide.status}
              </span>
            </div>
            <p className="text-lg font-bold">{slide.name}</p>
            <p className="mt-0.5 text-xs font-medium text-white/60">{slide.role}</p>
          </div>
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-semibold text-white/60">
            Ao vivo
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 border-t border-white/10 pt-4">
          <Metric label="Temp. corporal" value={slide.bodyTemperature} />
          <Metric label="Freq. cardíaca" value={slide.heartRate} bordered />
          <Metric label="Temp. ambiente" value={slide.ambientTemperature} top />
          <Metric label="Umidade do ar" value={slide.humidity} bordered top />
        </div>
      </section>
    </div>
  )
}
