-- Políticas para a tabela telemetria

-- SELECT: A empresa só pode ver telemetria de seus próprios colaboradores
DROP POLICY IF EXISTS "Leitura isolada por empresa" ON public.telemetria;
CREATE POLICY "Leitura isolada por empresa"
ON public.telemetria
FOR SELECT
TO authenticated
USING (
  id_colaborador IN (
    SELECT id FROM public.colaboradores WHERE id_empresa = auth.uid()
  )
);

-- NOTA SOBRE AUDITORIA (DELETE, UPDATE, INSERT):
-- É terminantemente PROIBIDO para a role 'authenticated' (painel da empresa)
-- deletar, atualizar ou inserir registros de telemetria diretamente.
-- Isso garante a IMUTABILIDADE dos dados para fins de auditoria (evita exclusão de má-fé).

-- O INSERT legítimo será feito de forma assíncrona pela API (Next.js)
-- através da BYPASS_SUPABASE_KEY (Service Role), contornando o RLS de forma segura.
