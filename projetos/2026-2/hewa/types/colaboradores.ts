import type { FormEvent } from 'react'
import type { ColaboradorRow, WearableRow } from '@/types/database'

export type ColaboradorFormData = {
  nome: string
  idade: string
  cargo: string
  setor: string
  wearable_id: string
}

export type ColaboradorRequestBody = {
  nome?: string
  idade?: number | string
  cargo?: string
  setor?: string
  wearable_id?: string | null
}

export type ColaboradorFormSubmitEvent = FormEvent<HTMLFormElement>

export type ColaboradorWearable = Pick<
  WearableRow,
  'id' | 'mac_address' | 'ultimo_contato' | 'ativo'
>

export type ColaboradorListItem = ColaboradorRow & {
  wearable: ColaboradorWearable | null
}

export type ColaboradorRouteContext = {
  params: Promise<{ id: string }>
}

export type WearableDisponivel = Pick<
  WearableRow,
  'id' | 'mac_address' | 'ultimo_contato' | 'ativo'
>
