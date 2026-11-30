import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

// Nota: Use este client apenas no lado do servidor (Rotas de API / Server Actions)
// Ele contorna o RLS e possui privilégios de administrador.
export function createServiceRoleClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.BYPASS_SUPABASE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  )
}
