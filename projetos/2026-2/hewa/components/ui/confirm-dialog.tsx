'use client'

import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
import { PiWarningCircle } from 'react-icons/pi'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-[110] bg-[#0F172A]/50 backdrop-blur-xs" />
        <AlertDialogPrimitive.Content className="dialog-content fixed top-1/2 left-1/2 z-[111] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 shadow-2xl focus:outline-none">
          <PiWarningCircle className="mb-4 text-[#DC2626]" size={32} aria-hidden="true" />
          <AlertDialogPrimitive.Title className="text-xl font-black tracking-tight text-[#0F172A]">
            {title}
          </AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="mt-2 text-sm leading-6 font-medium text-[#64748B]">
            {description}
          </AlertDialogPrimitive.Description>
          <div className="mt-6 flex justify-end gap-3">
            <AlertDialogPrimitive.Cancel className="h-10 cursor-pointer rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 text-sm font-bold text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A]">
              {cancelLabel}
            </AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action
              onClick={onConfirm}
              className="h-10 cursor-pointer rounded-lg bg-[#DC2626] px-4 text-sm font-bold text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#B91C1C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
            >
              {confirmLabel}
            </AlertDialogPrimitive.Action>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  )
}
