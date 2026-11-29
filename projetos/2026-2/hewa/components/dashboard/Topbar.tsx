'use client'

import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { PiMagnifyingGlass } from 'react-icons/pi'
import useSWR from 'swr'
import { CompanyProfileDialog } from '@/components/dashboard/CompanyProfileDialog'
import { fetcher } from '@/lib/fetcher'
import type { CompanyProfile } from '@/types/dashboard'

const getInitials = (name: string) => {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return initials || 'HW'
}

const getSearchPlaceholder = (_pathname: string) => {
  return null
}

export function Topbar() {
  const pathname = usePathname()
  const searchPlaceholder = getSearchPlaceholder(pathname)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const { data: company, error, mutate } = useSWR<CompanyProfile>('/api/perfil', fetcher)
  const profile = {
    name: company?.nome || (error ? 'Perfil indisponível' : 'Carregando...'),
    avatarUrl: company?.avatarUrl ?? null,
  }
  const initials = getInitials(profile.name)

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF]/90 px-6 backdrop-blur-md">
      <div className="flex min-w-0 flex-1 items-center">
        {searchPlaceholder && (
          <label className="relative block w-full max-w-[400px]">
            <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#94A3B8]">
              <PiMagnifyingGlass size={17} />
            </span>
            <input
              type="search"
              aria-label="Pesquisar"
              placeholder={searchPlaceholder}
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] pr-3 pl-9 text-sm font-medium text-[#0F172A] transition outline-none placeholder:text-[#94A3B8] focus:border-[#00BA68] focus:ring-2 focus:ring-[#00BA68]/20"
            />
          </label>
        )}
      </div>

      <button
        type="button"
        onClick={() => setIsProfileOpen(true)}
        className="group flex shrink-0 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC]"
        aria-label="Abrir perfil da empresa"
      >
        <span className="max-w-[180px] truncate text-sm font-semibold text-[#0F172A]">
          {profile.name}
        </span>
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EA580C] bg-cover bg-center text-xs font-bold text-white shadow-xs transition-transform group-hover:scale-105"
          role="img"
          aria-label={`Foto de ${profile.name}`}
          style={profile.avatarUrl ? { backgroundImage: `url(${profile.avatarUrl})` } : undefined}
        >
          {!profile.avatarUrl && initials}
        </div>
      </button>

      <CompanyProfileDialog
        open={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        onUpdated={() => mutate()}
      />
    </header>
  )
}
