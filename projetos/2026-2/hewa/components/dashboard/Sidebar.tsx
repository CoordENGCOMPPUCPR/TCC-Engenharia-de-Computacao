'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  PiArrowLineLeft,
  PiArrowLineRight,
  PiBroadcast,
  PiCaretDown,
  PiDoorOpen,
  PiFileText,
  PiGearSix,
  PiListBullets,
  PiPulse,
  PiSquaresFour,
  PiUsersThree,
} from 'react-icons/pi'
import type { NavItem, NavLinkProps, SidebarProps, TooltipProps } from '@/types/dashboard'
import { createClient } from '@/utils/supabase/client'
import './sidebar-icon-animations.css'

const ACTIVE_NAV_CLASS =
  'bg-gradient-to-r from-[#F35B19] to-[#E04B10] text-[#FFFFFF] font-bold shadow-[0_4px_12px_rgba(243,91,25,0.25)]'
const IDLE_NAV_CLASS = 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] font-medium'

const mainItems: NavItem[] = [
  {
    name: 'Visão Geral',
    href: '/dashboard',
    icon: PiSquaresFour,
    animClass: 'nav-icon-dashboard',
  },
  {
    name: 'Colaboradores',
    href: '/dashboard/colaboradores',
    icon: PiUsersThree,
    animClass: 'nav-icon-users',
  },
  {
    name: 'Relatórios',
    href: '/dashboard/relatorios',
    icon: PiFileText,
    animClass: 'nav-icon-file',
  },
  {
    name: 'Configurações',
    href: '/dashboard/configuracoes',
    icon: PiGearSix,
    animClass: 'nav-icon-gear',
  },
]

const monitoringItems: NavItem[] = [
  {
    name: 'Tempo real',
    href: '/dashboard/monitoramento/tempo-real',
    icon: PiBroadcast,
    animClass: 'nav-icon-realtime',
  },
  {
    name: 'Logs',
    href: '/dashboard/monitoramento/logs',
    icon: PiListBullets,
    animClass: 'nav-icon-logs',
  },
]

const isActivePath = (pathname: string, href: string) => {
  if (href === '/dashboard') return pathname === href
  return pathname === href || pathname.startsWith(`${href}/`)
}

function Tooltip({ label, collapsed }: TooltipProps) {
  if (!collapsed) return null

  return (
    <span className="pointer-events-none absolute top-1/2 left-[calc(100%+12px)] z-50 -translate-y-1/2 rounded-md border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-[#FFFFFF] opacity-0 shadow-xl transition-opacity duration-150 group-hover:opacity-100">
      {label}
    </span>
  )
}

function NavLink({ item, collapsed, active }: NavLinkProps) {
  const Icon = item.icon

  return (
    <Link
      href={item.href}
      className={`${active ? 'nav-link-active' : 'nav-link'} group relative flex h-10 w-full items-center rounded-lg text-sm transition-all duration-150 ${
        collapsed ? 'justify-center px-0' : 'gap-3 px-3'
      } ${active ? ACTIVE_NAV_CLASS : IDLE_NAV_CLASS}`}
    >
      <span
        className={`inline-flex shrink-0 transition-colors duration-150 ${active ? 'text-[#FFFFFF]' : 'text-[#64748B] group-hover:text-[#F35B19]'} ${item.animClass}`}
      >
        <Icon size={20} />
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.name}</span>}
      <Tooltip label={item.name} collapsed={collapsed} />
    </Link>
  )
}

export function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const isMonitoringActive = pathname.startsWith('/dashboard/monitoramento')
  const [isMonitoringOpen, setIsMonitoringOpen] = useState(isMonitoringActive)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const ToggleIcon = collapsed ? PiArrowLineRight : PiArrowLineLeft

  const handleSignOut = async () => {
    setIsSigningOut(true)
    const { error } = await createClient().auth.signOut({ scope: 'local' })

    if (error) {
      setIsSigningOut(false)
      toast.error('Não foi possível sair da conta', {
        description: 'Tente novamente em alguns instantes.',
      })
      return
    }

    router.replace('/login')
    router.refresh()
  }

  return (
    <aside
      className={`fixed top-0 left-0 z-40 flex h-screen flex-col border-r border-[#E5E7EB] bg-[#FFFFFF] transition-[width] duration-300 ${
        collapsed ? 'w-[72px]' : 'w-[244px]'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className={`group absolute ${collapsed ? '-right-3.5' : '-right-3.5'} top-6 z-50 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[#E5E7EB] bg-[#FFFFFF] text-[#64748B] shadow-xs transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#F35B19]`}
        aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
      >
        <ToggleIcon size={14} />
        <Tooltip
          label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          collapsed={true}
        />
      </button>

      <div className={`flex h-20 items-center ${collapsed ? 'justify-center px-3' : 'px-5'}`}>
        <Link href="/dashboard" className="group relative flex min-w-0 items-center gap-3">
          <div className="relative shrink-0">
            <Image
              src="/HeWa_logo.webp"
              alt="Logo HeWa"
              width={38}
              height={38}
              className="h-9 w-9 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] object-cover shadow-xs transition-transform duration-200 group-hover:scale-105"
              priority
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-lg leading-tight font-black tracking-tight text-[#0F172A]">
                  HeWa
                </span>
              </div>
              <div className="text-[10px] font-semibold tracking-wide text-[#64748B]">
                Monitoramento Térmico
              </div>
            </div>
          )}
          <Tooltip label="HeWa" collapsed={collapsed} />
        </Link>
      </div>

      <div className="mx-4 h-px bg-[#F1F5F9]" />

      <nav
        className={`flex flex-1 flex-col gap-1.5 ${
          collapsed ? 'overflow-visible px-3 py-3' : 'overflow-y-auto px-4 py-3.5'
        }`}
      >
        {!collapsed && (
          <div className="px-3 pt-1 pb-1.5 text-[10px] font-bold tracking-[0.12em] text-[#94A3B8] uppercase">
            Plataforma
          </div>
        )}

        <NavLink
          item={mainItems[0]}
          collapsed={collapsed}
          active={isActivePath(pathname, mainItems[0].href)}
        />
        <NavLink
          item={mainItems[1]}
          collapsed={collapsed}
          active={isActivePath(pathname, mainItems[1].href)}
        />

        <div className="group/monitoring relative mt-1">
          <div
            className={`${isMonitoringActive ? 'nav-link-active' : 'nav-link'} group relative flex h-10 w-full items-center rounded-lg text-sm transition-all duration-150 ${
              collapsed ? 'justify-center' : ''
            } ${isMonitoringActive ? ACTIVE_NAV_CLASS : IDLE_NAV_CLASS}`}
          >
            <Link
              href={monitoringItems[0].href}
              onClick={() => {
                if (!collapsed) setIsMonitoringOpen(true)
              }}
              onKeyDown={(event) => {
                if (collapsed && event.key === 'Escape') event.currentTarget.blur()
              }}
              aria-label={collapsed ? 'Monitoramento: abrir Tempo real' : undefined}
              className={`flex h-full min-w-0 items-center ${
                collapsed ? 'w-full justify-center' : 'flex-1 gap-3 pl-3'
              }`}
            >
              <span
                className={`nav-icon-monitoring inline-flex shrink-0 transition-colors duration-150 ${isMonitoringActive ? 'text-[#FFFFFF]' : 'text-[#64748B] group-hover:text-[#F35B19]'}`}
              >
                <PiPulse size={20} />
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1 truncate text-left">Monitoramento</span>
              )}
            </Link>

            {!collapsed && (
              <button
                type="button"
                onClick={() => setIsMonitoringOpen((isOpen) => !isOpen)}
                aria-expanded={isMonitoringOpen}
                aria-controls="monitoring-submenu"
                aria-label={isMonitoringOpen ? 'Recolher submódulos' : 'Expandir submódulos'}
                className={`flex h-full w-8 shrink-0 cursor-pointer items-center justify-center rounded-r-lg transition-colors ${isMonitoringActive ? 'text-white/70 hover:bg-white/10 hover:text-[#FFFFFF]' : 'text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#F35B19]'}`}
              >
                <PiCaretDown
                  className={`shrink-0 transition-transform duration-200 ${isMonitoringOpen ? 'rotate-180' : ''}`}
                  size={14}
                />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="pointer-events-none invisible absolute top-0 left-full z-[60] w-[204px] translate-x-1 pl-2 opacity-0 transition-all duration-150 group-focus-within/monitoring:pointer-events-auto group-focus-within/monitoring:visible group-focus-within/monitoring:translate-x-0 group-focus-within/monitoring:opacity-100 group-hover/monitoring:pointer-events-auto group-hover/monitoring:visible group-hover/monitoring:translate-x-0 group-hover/monitoring:opacity-100">
              <div
                className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-2 shadow-xl"
                role="menu"
                aria-label="Submódulos de Monitoramento"
              >
                <div className="border-b border-[#F1F5F9] px-2.5 pt-1 pb-2 text-[10px] font-bold tracking-[0.12em] text-[#94A3B8] uppercase">
                  Monitoramento
                </div>
                <div className="mt-1.5 flex flex-col gap-1">
                  {monitoringItems.map((item) => {
                    const Icon = item.icon
                    const active = isActivePath(pathname, item.href)

                    return (
                      <Link
                        key={item.name}
                        href={item.href}
                        role="menuitem"
                        aria-current={active ? 'page' : undefined}
                        className={`group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-all duration-150 ${
                          active
                            ? ACTIVE_NAV_CLASS
                            : 'font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                        }`}
                      >
                        <span
                          className={`inline-flex shrink-0 transition-colors duration-150 ${active ? 'text-[#FFFFFF]' : 'text-[#64748B] group-hover:text-[#F35B19]'} ${item.animClass}`}
                        >
                          <Icon size={18} />
                        </span>
                        <span>{item.name}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {!collapsed && isMonitoringOpen && (
            <div
              id="monitoring-submenu"
              className="mt-1 ml-4 flex flex-col gap-1 border-l border-[#E5E7EB] py-0.5 pr-1 pl-3"
            >
              {monitoringItems.map((item) => (
                <NavLink
                  key={item.name}
                  item={item}
                  collapsed={false}
                  active={isActivePath(pathname, item.href)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="my-2 h-px bg-[#F1F5F9]" />

        {!collapsed && (
          <div className="px-3 pt-1 pb-1.5 text-[10px] font-bold tracking-[0.12em] text-[#94A3B8] uppercase">
            Gestão
          </div>
        )}

        {mainItems.slice(2).map((item) => (
          <NavLink
            key={item.name}
            item={item}
            collapsed={collapsed}
            active={isActivePath(pathname, item.href)}
          />
        ))}
      </nav>

      <div className="px-4 pt-2 pb-4">
        <div className="mb-2 h-px bg-[#F1F5F9]" />
        <button
          type="button"
          onClick={handleSignOut}
          disabled={isSigningOut}
          className={`sidebar-logout group relative flex h-10 w-full cursor-pointer items-center rounded-lg text-sm font-medium text-[#64748B] transition-all duration-150 hover:bg-[#F1F5F9] hover:text-[#DC2626] disabled:cursor-wait disabled:opacity-60 ${collapsed ? 'justify-center px-0' : 'gap-3 px-3'}`}
        >
          <span className="nav-icon-logout inline-flex shrink-0 text-[#64748B] group-hover:text-[#DC2626]">
            <PiDoorOpen size={20} />
          </span>
          {!collapsed && <span>{isSigningOut ? 'Saindo...' : 'Sair'}</span>}
          <Tooltip label="Sair" collapsed={collapsed} />
        </button>
      </div>
    </aside>
  )
}
