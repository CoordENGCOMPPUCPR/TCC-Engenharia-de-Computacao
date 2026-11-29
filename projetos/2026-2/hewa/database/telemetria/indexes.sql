-- =============================================================================
-- ÍNDICES: telemetria
-- =============================================================================
-- Padrão adotado:
--   PKs       → {tabela}_pkey          (gerado automaticamente pelo Postgres)
--   UNIQUE    → {tabela}_{coluna}_key   (convenção Postgres)
--   Regulares → idx_{tabela}_{coluna}   (prefixo idx_ padronizado)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- [OK] Chave primária — gerada automaticamente pelo Postgres via PRIMARY KEY
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX telemetria_pkey ON public.telemetria USING btree (id);

-- ---------------------------------------------------------------------------
-- [OK] Lookup de telemetria por colaborador ordenado por tempo
-- Eficácia: ALTA — cobre o padrão principal de leitura do dashboard:
--   GET /api/telemetria retorna rows ordenadas por timestamp_coleta DESC,
--   e o front filtra por id_colaborador via Map (O(1) no JS).
--   O índice composto (id_colaborador, timestamp_coleta DESC) faz o Postgres
--   entregar as rows já ordenadas sem sort adicional (index scan ordered).
-- Observação: o campo id_colaborador pode ser NULL (wearable não vinculado),
--   o Postgres inclui NULLs no índice btree — comportamento correto aqui.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_telemetria_colaborador_timestamp
  ON public.telemetria USING btree (id_colaborador, timestamp_coleta DESC);

-- ---------------------------------------------------------------------------
-- [AUSENTE ⚠️] Chave estrangeira: id_wearable
-- Sem índice em FKs, DELETEs/UPDATEs em wearables fazem full scan em telemetria
-- para checar violação de integridade referencial.
-- Eficácia: MÉDIA-ALTA — protege operações de manutenção e substituição de wearable.
-- ---------------------------------------------------------------------------
-- CREATE INDEX idx_telemetria_id_wearable ON public.telemetria USING btree (id_wearable);

-- ---------------------------------------------------------------------------
-- [AUSENTE ⚠️] Chave estrangeira: id_gateway
-- Mesmo motivo do id_wearable — protege operações de exclusão/atualização de gateway.
-- Eficácia: MÉDIA — protege integridade referencial em operações de manutenção.
-- ---------------------------------------------------------------------------
-- CREATE INDEX idx_telemetria_id_gateway ON public.telemetria USING btree (id_gateway);
