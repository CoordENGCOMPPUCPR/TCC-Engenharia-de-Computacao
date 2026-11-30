-- Executar no SQL Editor do Supabase antes de publicar a API atualizada.
-- NULL preserva o historico que nao recebeu os calculos individuais.
BEGIN;

ALTER TABLE public.telemetria
  ADD COLUMN IF NOT EXISTS detalhes_risco jsonb;

COMMENT ON COLUMN public.telemetria.detalhes_risco IS
  'Resultados calculados no wearable: heat_index, pseudo_psi e fc_sustentada; cada criterio contem nivel e valor, FC tambem contem limite. NULL identifica historico sem detalhes.';

NOTIFY pgrst, 'reload schema';

COMMIT;
