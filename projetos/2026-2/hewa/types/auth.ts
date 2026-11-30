import type { Dispatch, FormEvent, ReactNode, SetStateAction } from 'react'

export interface AuthenticatedUser {
  id: string
  email?: string
  user_metadata: {
    nome?: unknown
    cnpj?: unknown
  }
}

export type AuthFormProps = {
  isRegister: boolean
  setIsRegister: Dispatch<SetStateAction<boolean>>
  logo: ReactNode
}

export type AuthFormSubmitEvent = FormEvent<HTMLFormElement>

export type LoginTelemetrySlide = {
  name: string
  role: string
  bodyTemperature: string
  heartRate: string
  ambientTemperature: string
  humidity: string
  status: string
  statusColor: string
  statusBackground: string
  statusRing: string
}

export type LoginMetricProps = {
  label: string
  value: string
  bordered?: boolean
  top?: boolean
}

export type PasswordRequirementProps = {
  met: boolean
  label: string
}
