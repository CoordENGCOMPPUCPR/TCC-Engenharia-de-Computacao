import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import type { IconType } from 'react-icons'

export type ShellProps = {
  children: ReactNode
}

export type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
}

export type NavItem = {
  name: string
  href: string
  icon: IconType
  animClass: string
}

export type NavLinkProps = {
  item: NavItem
  collapsed: boolean
  active: boolean
}

export type TooltipProps = {
  label: string
  collapsed: boolean
}

export type TopbarProfile = {
  name: string
  avatarUrl: string | null
}

export type ProfileMetadata = Record<string, unknown>

export type CompanyProfile = {
  id: string
  nome: string
  cnpj: string | null
  email: string
  avatarUrl: string | null
}

export type CompanyProfileDialogProps = {
  open: boolean
  onClose: () => void
  onUpdated: () => void
}

export type AvatarChangeEvent = ChangeEvent<HTMLInputElement>
export type ProfileFormSubmitEvent = FormEvent<HTMLFormElement>
export type AvatarInputRef = HTMLInputElement
