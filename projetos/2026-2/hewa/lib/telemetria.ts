import {
  PiHeartFill,
  PiThermometerHot,
  PiSun,
  PiDrop,
  PiCheckCircleFill,
  PiWarningFill,
  PiWarningCircleFill,
  PiWifiSlash,
} from 'react-icons/pi'
import type { TelemetriaRow } from '@/types/database'
import type { IconType } from 'react-icons'

export type MetricKey =
  'frequencia_cardiaca' | 'temperatura_corporal' | 'temperatura_ambiente' | 'umidade_relativa'

const METRIC_VALIDITY_KEYS: Record<MetricKey, keyof TelemetriaRow> = {
  frequencia_cardiaca: 'frequencia_cardiaca_valida',
  temperatura_corporal: 'temperatura_contato_valida',
  temperatura_ambiente: 'ambiente_valido',
  umidade_relativa: 'ambiente_valido',
}

export function isMetricValid(reading: TelemetriaRow | null | undefined, key: MetricKey): boolean {
  if (!reading) return false
  const indicator = reading[METRIC_VALIDITY_KEYS[key]]

  // Registros anteriores a migracao nao possuem indicador; nesse caso apenas,
  // preserva a exibicao historica quando existe um valor diferente de zero.
  if (indicator === null || indicator === undefined) {
    return Number(reading[key]) !== 0
  }
  return indicator === true
}

export interface MetricConfig {
  key: MetricKey
  label: string
  shortLabel: string
  unit: string
  color: string
  strokeColor: string
  fillGradientId: string
  icon: IconType
  minDefault: number
  maxDefault: number
  format: (v: number) => string
}

/**
 * Configurações canônicas das 4 variáveis vitais e ambientais da HeWa
 */
export const METRIC_CONFIGS: MetricConfig[] = [
  {
    key: 'frequencia_cardiaca',
    label: 'Frequência Cardíaca',
    shortLabel: 'FC',
    unit: 'bpm',
    color: '#8B5CF6', // Roxo / Violeta
    strokeColor: '#8B5CF6',
    fillGradientId: 'grad-fc-purple',
    icon: PiHeartFill,
    minDefault: 50,
    maxDefault: 120,
    format: (v) => `${Math.round(v)}`,
  },
  {
    key: 'temperatura_corporal',
    label: 'Temperatura de Pele',
    shortLabel: 'T. Pele',
    unit: '°C',
    color: '#D946EF', // Magenta / Fúcsia
    strokeColor: '#D946EF',
    fillGradientId: 'grad-tcorp-magenta',
    icon: PiThermometerHot,
    minDefault: 35.5,
    maxDefault: 39.0,
    format: (v) => Number(v).toFixed(1),
  },
  {
    key: 'temperatura_ambiente',
    label: 'Temperatura Ambiente',
    shortLabel: 'T. Amb',
    unit: '°C',
    color: '#0D9488', // Teal / Petróleo
    strokeColor: '#0D9488',
    fillGradientId: 'grad-tamb-teal',
    icon: PiSun,
    minDefault: 22.0,
    maxDefault: 42.0,
    format: (v) => Number(v).toFixed(1),
  },
  {
    key: 'umidade_relativa',
    label: 'Umidade do Ar',
    shortLabel: 'Umid.',
    unit: '%',
    color: '#0284C7', // Azul Ciano
    strokeColor: '#0284C7',
    fillGradientId: 'grad-umid-blue',
    icon: PiDrop,
    minDefault: 30,
    maxDefault: 90,
    format: (v) => `${Math.round(v)}`,
  },
]

export interface StatusTheme {
  status: string
  nivel: number
  cor: string
  dotCor: string
  glowCor: string
  avatarRing: string
  cardBorder: string
  statusIcon: IconType
  isCritico: boolean
  isAtencao: boolean
  isNormal: boolean
  isOffline: boolean
}

/**
 * Janela máxima de tempo (em milissegundos) para considerar uma telemetria "Online/Ao Vivo".
 * Como o wearable transmite a cada 5s, 35s tolera atrasos e pacotes perdidos antes de marcar Offline.
 */
export const TELEMETRIA_ONLINE_THRESHOLD_MS = 35_000

/** Verifica se um dispositivo teve contato recente com a API. */
export function isDeviceOnline(lastContact?: string | null): boolean {
  if (!lastContact) return false
  const contactTimestamp = new Date(lastContact).getTime()
  if (!Number.isFinite(contactTimestamp)) return false

  const diffMs = Date.now() - contactTimestamp
  return diffMs >= 0 && diffMs <= TELEMETRIA_ONLINE_THRESHOLD_MS
}

/**
 * Verifica se a leitura foi transmitida recentemente (está online em tempo real)
 */
export function isTelemetriaOnline(leitura?: TelemetriaRow | null): boolean {
  return isDeviceOnline(leitura?.timestamp_coleta)
}

/**
 * Retorna o tema visual e classes de risco para um determinado colaborador.
 * Só exibe alerta (Monitorado, Atenção, Crítico) se estiver efetivamente ONLINE recebendo dados.
 */
export function getStatusTheme(leitura?: TelemetriaRow | null): StatusTheme {
  const online = isTelemetriaOnline(leitura)

  if (!online || !leitura) {
    return {
      status: 'Offline',
      nivel: -1,
      cor: 'text-slate-400',
      dotCor: 'bg-slate-400',
      glowCor: 'shadow-slate-200/50',
      avatarRing: 'ring-slate-200',
      cardBorder: 'border-slate-200 hover:border-slate-300',
      statusIcon: PiWifiSlash,
      isCritico: false,
      isAtencao: false,
      isNormal: false,
      isOffline: true,
    }
  }

  const hasExplicitValidity =
    leitura.frequencia_cardiaca_valida !== null ||
    leitura.temperatura_contato_valida !== null ||
    leitura.ambiente_valido !== null
  const hasAnyValidMeasurement =
    leitura.frequencia_cardiaca_valida === true ||
    leitura.temperatura_contato_valida === true ||
    leitura.ambiente_valido === true

  if (hasExplicitValidity && !hasAnyValidMeasurement) {
    return {
      status: 'Dados insuficientes',
      nivel: -2,
      cor: 'text-slate-500',
      dotCor: 'bg-slate-400',
      glowCor: 'shadow-slate-200/50',
      avatarRing: 'ring-slate-300 ring-offset-2',
      cardBorder: 'border-slate-200 hover:border-slate-300',
      statusIcon: PiWarningCircleFill,
      isCritico: false,
      isAtencao: false,
      isNormal: false,
      isOffline: false,
    }
  }

  const nivelAlerta = leitura.nivel_alerta
  const simulationLabel = leitura.status_alerta?.startsWith('sim_') ? ' (simulação)' : ''

  if (nivelAlerta === 0) {
    return {
      status: `Monitorado${simulationLabel}`,
      nivel: 0,
      cor: 'text-[#00BA68]',
      dotCor: 'bg-[#00BA68]',
      glowCor: 'shadow-sm shadow-emerald-500/10',
      avatarRing: 'ring-[#00BA68]/40 ring-offset-2',
      cardBorder: 'border-emerald-300/90 hover:border-emerald-400',
      statusIcon: PiCheckCircleFill,
      isCritico: false,
      isAtencao: false,
      isNormal: true,
      isOffline: false,
    }
  }

  if (nivelAlerta === 1) {
    return {
      status: `Em Atenção${simulationLabel}`,
      nivel: 1,
      cor: 'text-[#F59E0B]',
      dotCor: 'bg-[#F59E0B]',
      glowCor: 'shadow-sm shadow-amber-500/15',
      avatarRing: 'ring-[#F59E0B]/50 ring-offset-2',
      cardBorder: 'border-amber-300 hover:border-amber-400',
      statusIcon: PiWarningFill,
      isCritico: false,
      isAtencao: true,
      isNormal: false,
      isOffline: false,
    }
  }

  return {
    status: `Estado Crítico${simulationLabel}`,
    nivel: 2,
    cor: 'text-[#EF4444]',
    dotCor: 'bg-[#EF4444]',
    glowCor: 'shadow-md shadow-rose-500/20',
    avatarRing: 'ring-[#EF4444]/70 ring-offset-2 animate-pulse',
    cardBorder: 'border-rose-400 ring-1 ring-rose-200 hover:border-rose-500',
    statusIcon: PiWarningCircleFill,
    isCritico: true,
    isAtencao: false,
    isNormal: false,
    isOffline: false,
  }
}

export interface TelemetriaDeltas {
  frequencia_cardiaca: number
  temperatura_corporal: number
  temperatura_ambiente: number
  umidade_relativa: number
}

/**
 * Calcula a variação (diff) entre a leitura mais recente e a leitura anterior
 */
export function calculateTelemetriaDeltas(
  atual?: TelemetriaRow | null,
  anterior?: TelemetriaRow | null,
): TelemetriaDeltas {
  if (!atual || !anterior) {
    return {
      frequencia_cardiaca: 0,
      temperatura_corporal: 0,
      temperatura_ambiente: 0,
      umidade_relativa: 0,
    }
  }

  return {
    frequencia_cardiaca:
      isMetricValid(atual, 'frequencia_cardiaca') && isMetricValid(anterior, 'frequencia_cardiaca')
        ? Number(atual.frequencia_cardiaca) - Number(anterior.frequencia_cardiaca)
        : 0,
    temperatura_corporal:
      isMetricValid(atual, 'temperatura_corporal') &&
      isMetricValid(anterior, 'temperatura_corporal')
        ? Number(atual.temperatura_corporal) - Number(anterior.temperatura_corporal)
        : 0,
    temperatura_ambiente:
      isMetricValid(atual, 'temperatura_ambiente') &&
      isMetricValid(anterior, 'temperatura_ambiente')
        ? Number(atual.temperatura_ambiente) - Number(anterior.temperatura_ambiente)
        : 0,
    umidade_relativa:
      isMetricValid(atual, 'umidade_relativa') && isMetricValid(anterior, 'umidade_relativa')
        ? Number(atual.umidade_relativa) - Number(anterior.umidade_relativa)
        : 0,
  }
}
