'use client'

import {
  PiCheckCircleFill,
  PiInfoFill,
  PiSpinnerGapBold,
  PiWarningCircleFill,
  PiXCircleFill,
} from 'react-icons/pi'
import { Toaster as SonnerToaster } from 'sonner'

const iconClass = 'h-5 w-5 shrink-0'

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      expand
      closeButton
      duration={4200}
      visibleToasts={5}
      gap={10}
      offset={{ top: 20, right: 20 }}
      mobileOffset={16}
      swipeDirections={['right']}
      theme="light"
      containerAriaLabel="Notificações do HeWa"
      icons={{
        success: <PiCheckCircleFill className={`${iconClass} text-emerald-600`} />,
        error: <PiXCircleFill className={`${iconClass} text-[#BC0000]`} />,
        info: <PiInfoFill className={`${iconClass} text-[#B85A00]`} />,
        warning: <PiWarningCircleFill className={`${iconClass} text-amber-600`} />,
        loading: <PiSpinnerGapBold className={`${iconClass} animate-spin text-[#536B8E]`} />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: 'Fechar notificação',
        classNames: {
          toast:
            'relative flex w-[min(356px,calc(100vw-32px))] items-start gap-3 rounded-xl border border-[#D8C9C2] bg-[#FFFDF9] px-4 py-3.5 pr-10 text-[#2D211D] shadow-[0_16px_40px_rgba(45,23,18,0.16)]',
          content: 'min-w-0 flex-1',
          title: 'text-sm font-bold leading-5',
          description: 'mt-0.5 text-xs font-medium leading-5 text-[#74635D]',
          icon: 'mt-0.5 flex shrink-0 items-center',
          success: '!border-emerald-200 !bg-emerald-50',
          error: '!border-red-200 !bg-red-50',
          info: '!border-[#E8C68F] !bg-[#FFF7E8]',
          warning: '!border-amber-200 !bg-amber-50',
          loading: '!border-[#C9D5E7] !bg-[#F5F8FC]',
          closeButton:
            'absolute top-2.5 right-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#806D65] transition-colors hover:bg-black/5 hover:text-[#2D211D] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#B85A00]',
          actionButton:
            'ml-auto rounded-md bg-[#BC0000] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9F0000]',
          cancelButton:
            'ml-auto rounded-md bg-[#EDE5E1] px-3 py-1.5 text-xs font-bold text-[#5A4038] hover:bg-[#E2D6D0]',
        },
      }}
    />
  )
}
