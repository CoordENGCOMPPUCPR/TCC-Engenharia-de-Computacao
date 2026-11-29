'use client'

import { useEffect } from 'react'
import { motion } from 'motion/react'
import { PiDownloadSimple, PiFilePdf, PiX } from 'react-icons/pi'

interface ReportPdfPreviewModalProps {
  url: string
  filename: string
  onClose: () => void
}

export function ReportPdfPreviewModal({ url, filename, onClose }: ReportPdfPreviewModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-preview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/70 p-2 backdrop-blur-sm sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <motion.section
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="flex h-[calc(100dvh-1rem)] w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-white/20 bg-[#F8FAFC] shadow-2xl sm:h-[calc(100dvh-2rem)]"
      >
        <header className="relative flex shrink-0 items-center justify-between gap-4 overflow-hidden border-b border-[#E5E7EB] bg-white px-4 py-3 sm:px-5">
          <div className="absolute -top-16 right-16 h-28 w-56 rounded-full bg-[#EA580C]/15 blur-3xl" />
          <div className="relative flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF7ED] text-[#EA580C]">
              <PiFilePdf size={22} />
            </span>
            <div className="min-w-0">
              <h2
                id="pdf-preview-title"
                className="text-sm font-extrabold text-[#0F172A] sm:text-base"
              >
                Pré-visualização do relatório
              </h2>
              <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-xs">
                {filename}
              </p>
            </div>
          </div>

          <div className="relative flex shrink-0 items-center gap-2">
            <a
              href={url}
              download={filename}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-xs font-bold whitespace-nowrap text-white shadow-sm transition hover:bg-[#C2410C]"
            >
              <PiDownloadSimple size={17} />
              <span className="hidden sm:inline">Baixar PDF</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar pré-visualização"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            >
              <PiX size={18} />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 bg-gradient-to-br from-[#E2E8F0] via-[#F8FAFC] to-[#FFEDD5] p-2 sm:p-4">
          <iframe
            src={`${url}#toolbar=1&navpanes=0&view=FitH`}
            title="Pré-visualização do relatório em PDF"
            className="h-full w-full rounded-xl border border-[#CBD5E1] bg-white shadow-inner"
          />
        </div>
      </motion.section>
    </div>
  )
}
