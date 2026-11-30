import type { FormEvent } from 'react'

export type GatewayListItem = {
  id: string
  nome: string
  mac_address: string | null
  provisionado: boolean
  ativo: boolean
  criado_em: string
  ultimo_contato: string | null
}

export type GatewayFormData = {
  nome: string
  gateway_id: string
}

export type GatewayRequestBody = {
  nome?: unknown
  gateway_id?: unknown
}

export type GatewayUpdateRequestBody = {
  nome?: unknown
}

export type PendingGatewayListItem = {
  id: string
  mac_address: string
  ultimo_contato: string | null
}

export type GatewayFormSubmitEvent = FormEvent<HTMLFormElement>

export type GatewayRouteContext = {
  params: Promise<{ id: string }>
}
