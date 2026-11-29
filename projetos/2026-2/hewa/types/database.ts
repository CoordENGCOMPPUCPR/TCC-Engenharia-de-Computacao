/**
 * Tipos TypeScript gerados manualmente a partir do schema do Supabase.
 * Mantenha em sincronia com database/skeleton.sql.
 *
 * Futuramente, você pode substituir este arquivo pelo output do CLI:
 *   npx supabase gen types typescript --project-id <id> > types/database.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      empresas: {
        Row: {
          id: string
          nome: string
          cnpj: string | null
          email: string
          criado_em: string
        }
        Insert: {
          id?: string
          nome: string
          cnpj?: string | null
          email: string
          criado_em?: string
        }
        Update: {
          id?: string
          nome?: string
          cnpj?: string | null
          email?: string
          criado_em?: string
        }
        Relationships: []
      }
      colaboradores: {
        Row: {
          id: string
          nome: string
          idade: number | null
          cargo: string | null
          setor: string | null
          criado_em: string
          id_empresa: string | null
          avatar_url: string | null
        }
        Insert: {
          id?: string
          nome: string
          idade?: number | null
          cargo?: string | null
          setor?: string | null
          criado_em?: string
          id_empresa?: string | null
          avatar_url?: string | null
        }
        Update: {
          id?: string
          nome?: string
          idade?: number | null
          cargo?: string | null
          setor?: string | null
          criado_em?: string
          id_empresa?: string | null
          avatar_url?: string | null
        }
        Relationships: []
      }
      gateways: {
        Row: {
          id: string
          id_empresa: string | null
          nome: string
          mac_address: string | null
          gateway_secret: string
          provisionado: boolean
          ativo: boolean
          criado_em: string
          ultimo_contato: string | null
        }
        Insert: {
          id?: string
          id_empresa?: string | null
          nome: string
          mac_address?: string | null
          gateway_secret: string
          provisionado?: boolean
          ativo?: boolean
          criado_em?: string
          ultimo_contato?: string | null
        }
        Update: {
          id?: string
          id_empresa?: string | null
          nome?: string
          mac_address?: string | null
          gateway_secret?: string
          provisionado?: boolean
          ativo?: boolean
          criado_em?: string
          ultimo_contato?: string | null
        }
        Relationships: []
      }
      wearables: {
        Row: {
          id: string
          id_empresa: string | null
          id_colaborador: string | null
          mac_address: string | null
          ativo: boolean
          criado_em: string
          ultimo_contato: string | null
        }
        Insert: {
          id?: string
          id_empresa?: string | null
          id_colaborador?: string | null
          mac_address?: string | null
          ativo?: boolean
          criado_em?: string
          ultimo_contato?: string | null
        }
        Update: {
          id?: string
          id_empresa?: string | null
          id_colaborador?: string | null
          mac_address?: string | null
          ativo?: boolean
          criado_em?: string
          ultimo_contato?: string | null
        }
        Relationships: []
      }
      telemetria: {
        Row: {
          id: string
          numero_sequencia: number
          timestamp_coleta: string
          nivel_alerta: number
          status_alerta: string
          frequencia_cardiaca: number
          temperatura_corporal: number
          temperatura_ambiente: number
          umidade_relativa: number
          frequencia_cardiaca_valida: boolean | null
          temperatura_contato_valida: boolean | null
          ambiente_valido: boolean | null
          risco_fisiologico_disponivel: boolean | null
          detalhes_risco?: Json | null
          id_colaborador: string | null
          criado_em: string
          id_wearable: string
          id_gateway: string
        }
        Insert: {
          id?: string
          numero_sequencia: number
          timestamp_coleta: string
          nivel_alerta: number
          status_alerta: string
          frequencia_cardiaca: number
          temperatura_corporal: number
          temperatura_ambiente: number
          umidade_relativa: number
          frequencia_cardiaca_valida?: boolean | null
          temperatura_contato_valida?: boolean | null
          ambiente_valido?: boolean | null
          risco_fisiologico_disponivel?: boolean | null
          detalhes_risco?: Json | null
          id_colaborador?: string | null
          criado_em?: string
          id_wearable: string
          id_gateway: string
        }
        Update: {
          id?: string
          numero_sequencia?: number
          timestamp_coleta?: string
          nivel_alerta?: number
          status_alerta?: string
          frequencia_cardiaca?: number
          temperatura_corporal?: number
          temperatura_ambiente?: number
          umidade_relativa?: number
          frequencia_cardiaca_valida?: boolean | null
          temperatura_contato_valida?: boolean | null
          ambiente_valido?: boolean | null
          risco_fisiologico_disponivel?: boolean | null
          detalhes_risco?: Json | null
          id_colaborador?: string | null
          criado_em?: string
          id_wearable?: string
          id_gateway?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      atualizar_colaborador_com_wearable: {
        Args: {
          p_colaborador_id: string
          p_nome: string
          p_idade: number
          p_cargo: string | null
          p_setor: string | null
          p_novo_wearable_id?: string | null
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}

// Helper Types exportados para facilitar o uso nos componentes (frontend)
export type ColaboradorRow = Database['public']['Tables']['colaboradores']['Row']
export type ColaboradorInsert = Database['public']['Tables']['colaboradores']['Insert']

export type EmpresaRow = Database['public']['Tables']['empresas']['Row']

export type GatewayRow = Database['public']['Tables']['gateways']['Row']
export type WearableRow = Database['public']['Tables']['wearables']['Row']

export type TelemetriaRow = Database['public']['Tables']['telemetria']['Row']
export type TelemetriaInsert = Database['public']['Tables']['telemetria']['Insert']
