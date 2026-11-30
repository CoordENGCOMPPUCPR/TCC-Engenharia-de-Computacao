-- Executar uma vez no SQL Editor do Supabase antes de gravar a nova versao
-- do gateway e do wearable. NULL identifica registros historicos sem indicador.

BEGIN;

ALTER TABLE public.telemetria
  ADD COLUMN IF NOT EXISTS frequencia_cardiaca_valida boolean,
  ADD COLUMN IF NOT EXISTS temperatura_contato_valida boolean,
  ADD COLUMN IF NOT EXISTS ambiente_valido boolean,
  ADD COLUMN IF NOT EXISTS risco_fisiologico_disponivel boolean;

COMMIT;
