'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  PiBuildings,
  PiCamera,
  PiEnvelope,
  PiFloppyDisk,
  PiIdentificationCard,
  PiLock,
  PiWarningCircle,
  PiX,
} from 'react-icons/pi'
import useSWR from 'swr'
import { useAnimatedPresence } from '@/hooks/useAnimatedPresence'
import type {
  AvatarChangeEvent,
  AvatarInputRef,
  CompanyProfile,
  CompanyProfileDialogProps,
  ProfileFormSubmitEvent,
} from '@/types/dashboard'

const profileFetcher = async (url: string) => {
  const response = await fetch(url)
  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.error || 'Nao foi possivel carregar o perfil.')
  }

  return data as CompanyProfile
}

const formatCnpj = (value: string) =>
  value
    .replace(/\D/g, '')
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
    .slice(0, 18)

export function CompanyProfileDialog({ open, onClose, onUpdated }: CompanyProfileDialogProps) {
  const { isMounted, isVisible } = useAnimatedPresence(open)
  const {
    data: profile,
    error: profileError,
    isLoading,
    mutate,
  } = useSWR<CompanyProfile>(open ? '/api/perfil' : null, profileFetcher)
  const avatarInputRef = useRef<AvatarInputRef>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!isMounted) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const closeOnEscape = (event: KeyboardEvent) => {
      if (open && event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [isMounted, onClose, open])

  useEffect(
    () => () => {
      if (avatarPreview?.startsWith('blob:')) URL.revokeObjectURL(avatarPreview)
    },
    [avatarPreview],
  )

  const handleAvatarChange = (event: AvatarChangeEvent) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setFormError('Escolha uma imagem JPEG, PNG ou WebP de ate 2 MB.')
      event.target.value = ''
      return
    }

    setFormError(null)
    setAvatarFile(file)
    setAvatarPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (event: ProfileFormSubmitEvent) => {
    event.preventDefault()
    setFormError(null)
    setSuccessMessage(null)

    const form = event.currentTarget
    const formData = new FormData(form)
    const nome = String(formData.get('nome') ?? '')
    const cnpj = String(formData.get('cnpj') ?? '')
    const email = String(formData.get('email') ?? '')
    const password = String(formData.get('password') ?? '')
    const passwordConfirmation = String(formData.get('passwordConfirmation') ?? '')

    if (password !== passwordConfirmation) {
      setFormError('A confirmacao da nova senha nao confere.')
      return
    }

    setIsSaving(true)

    try {
      const profileResponse = await fetch('/api/perfil', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          cnpj,
          email,
          password: password || undefined,
        }),
      })
      const profileData = await profileResponse.json()

      if (!profileResponse.ok) {
        throw new Error(profileData.error || 'Nao foi possivel atualizar o perfil.')
      }

      let nextAvatarUrl = profileData.profile.avatarUrl as string | null
      if (avatarFile) {
        const uploadData = new FormData()
        uploadData.set('avatar', avatarFile)

        const avatarResponse = await fetch('/api/perfil/avatar', {
          method: 'POST',
          body: uploadData,
        })
        const avatarData = await avatarResponse.json()

        if (!avatarResponse.ok) {
          throw new Error(
            avatarData.error || 'Os dados foram salvos, mas a foto nao foi atualizada.',
          )
        }

        nextAvatarUrl = avatarData.avatarUrl as string
      }

      await mutate(
        {
          ...profileData.profile,
          avatarUrl: nextAvatarUrl,
        },
        false,
      )
      onUpdated()
      setAvatarFile(null)
      setAvatarPreview(null)
      if (avatarInputRef.current) avatarInputRef.current.value = ''

      const passwordInput = form.elements.namedItem('password')
      const passwordConfirmationInput = form.elements.namedItem('passwordConfirmation')
      if (passwordInput instanceof HTMLInputElement) passwordInput.value = ''
      if (passwordConfirmationInput instanceof HTMLInputElement)
        passwordConfirmationInput.value = ''

      setSuccessMessage(
        profileData.requiresEmailConfirmation
          ? 'Dados salvos. Confirme a alteracao de e-mail pelo link enviado pelo Supabase.'
          : 'Perfil atualizado com sucesso.',
      )
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Nao foi possivel salvar o perfil.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isMounted || typeof document === 'undefined') return null

  const displayedAvatar = avatarPreview || profile?.avatarUrl || null

  return createPortal(
    <div
      data-state={isVisible ? 'open' : 'closed'}
      className="dialog-overlay fixed inset-0 z-[100] flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="perfil-title"
        className={`${isVisible ? 'dialog-panel-enter' : 'dialog-panel-exit'} max-h-[calc(100vh-2rem)] w-full max-w-[620px] overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl`}
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-gradient-to-r from-[#FFFFFF] to-[#FFFBF7] px-6 py-5">
          <div>
            <h2 id="perfil-title" className="text-lg font-black tracking-tight text-[#0F172A]">
              Perfil da empresa
            </h2>
            <p className="mt-0.5 text-xs font-medium text-[#64748B]">
              Dados da conta administrativa do HeWa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Fechar perfil"
            title="Fechar"
          >
            <PiX size={18} />
          </button>
        </div>

        {isLoading && (
          <div className="px-6 py-12 text-center text-sm font-medium text-[#64748B]">
            Carregando perfil...
          </div>
        )}
        {profileError && (
          <div className="px-6 py-12 text-center text-sm font-medium text-[#DC2626]">
            Não foi possível carregar o perfil.
          </div>
        )}

        {profile && (
          <form onSubmit={handleSubmit} className="space-y-6 px-6 py-6" aria-busy={isSaving}>
            <div className="-mx-6 -mt-6 flex items-center gap-4 border-b border-[#E5E7EB] bg-[#FFFBF7] px-6 py-5">
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#EA580C]/20 bg-[#EA580C] bg-cover bg-center text-xl font-black text-white shadow-md"
                style={displayedAvatar ? { backgroundImage: `url(${displayedAvatar})` } : undefined}
                role="img"
                aria-label="Foto da empresa"
              >
                {!displayedAvatar && profile.nome.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0F172A]">Foto da empresa</div>
                <p className="mt-0.5 text-xs text-[#64748B]">JPEG, PNG ou WebP, com até 2 MB.</p>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="mt-2.5 inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-[#EA580C]/30 bg-[#FFF7ED] px-3 text-xs font-bold text-[#EA580C] shadow-sm transition-colors hover:bg-[#FFEDD5] hover:text-[#C2410C]"
                >
                  <PiCamera size={15} />
                  Escolher foto
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="sr-only"
                />
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#0F172A] uppercase">
                <PiBuildings className="text-[#EA580C]" size={17} /> Empresa
              </div>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                  Nome da empresa
                </span>
                <input
                  name="nome"
                  defaultValue={profile.nome}
                  className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-white px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  required
                />
              </label>
              <label className="block">
                <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#64748B] uppercase">
                  <PiIdentificationCard size={15} /> CNPJ
                </span>
                <input
                  name="cnpj"
                  defaultValue={profile.cnpj ?? ''}
                  onChange={(event) => {
                    event.currentTarget.value = formatCnpj(event.currentTarget.value)
                  }}
                  placeholder="Opcional"
                  className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-white px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                />
              </label>
            </div>

            <div className="space-y-4 border-t border-[#E5E7EB] pt-6">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#0F172A] uppercase">
                <PiEnvelope className="text-[#EA580C]" size={17} /> Acesso
              </div>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                  E-mail administrativo
                </span>
                <input
                  type="email"
                  name="email"
                  defaultValue={profile.email}
                  className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-white px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  required
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#64748B] uppercase">
                    <PiLock size={15} /> Nova senha
                  </span>
                  <input
                    type="password"
                    name="password"
                    placeholder="Deixe em branco para manter"
                    className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-white px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none placeholder:text-[#94A3B8] focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold tracking-wider text-[#64748B] uppercase">
                    Confirmar nova senha
                  </span>
                  <input
                    type="password"
                    name="passwordConfirmation"
                    className="h-11 w-full rounded-xl border border-[#CBD5E1]/80 bg-white px-3.5 text-sm font-medium text-[#0F172A] shadow-inner transition outline-none focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20"
                  />
                </label>
              </div>
              <p className="text-xs text-[#64748B]">
                A nova senha precisa ter 8 caracteres, uma letra maiúscula e um número.
              </p>
            </div>

            {formError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FFFFFF] px-3.5 py-3 text-sm font-medium text-[#DC2626] shadow-2xs">
                <PiWarningCircle className="mt-0.5 shrink-0" size={18} />
                <span>{formError}</span>
              </div>
            )}
            {successMessage && (
              <div className="rounded-xl border border-[#00BA68]/30 bg-[#F0FDF4] px-3.5 py-3 text-sm font-medium text-[#00874A] shadow-sm">
                {successMessage}
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-[#E5E7EB] pt-5">
              <button
                type="button"
                onClick={onClose}
                className="h-11 cursor-pointer rounded-xl border border-[#E5E7EB] bg-white px-5 text-sm font-bold text-[#0F172A] shadow-sm transition-colors hover:border-[#EA580C]/30 hover:bg-[#FFF7ED] hover:text-[#EA580C]"
                disabled={isSaving}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#EA580C] px-6 text-sm font-bold text-white shadow-md transition-all hover:bg-[#C2410C] hover:shadow-lg active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
                disabled={isSaving}
              >
                <PiFloppyDisk size={18} />
                {isSaving ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>,
    document.body,
  )
}
