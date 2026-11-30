'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Sidebar } from '@/components/dashboard/Sidebar'
import { Topbar } from '@/components/dashboard/Topbar'
import { fetcher } from '@/lib/fetcher'
import type { CompanyProfile, ShellProps } from '@/types/dashboard'

export function Shell({ children }: ShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const { data: profile } = useSWR<CompanyProfile>('/api/perfil', fetcher)

  useEffect(() => {
    if (profile?.nome) {
      document.title = `HeWa - ${profile.nome}`
    }
  }, [profile?.nome])

  return (
    <div className="min-h-screen bg-[#FAFAF9] font-sans text-[#0F172A]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((current) => !current)}
      />

      <div
        className={`min-h-screen transition-[padding] duration-300 ${
          sidebarCollapsed ? 'pl-[72px]' : 'pl-[240px]'
        }`}
      >
        <Topbar />
        <main className="min-h-[calc(100vh-4rem)] px-6 py-7">{children}</main>
      </div>
    </div>
  )
}
