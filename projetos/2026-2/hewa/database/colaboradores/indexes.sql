-- =============================================================================
-- ÍNDICES: colaboradores
-- =============================================================================
-- Padrão adotado:
--   PKs       → {tabela}_pkey          (gerado automaticamente pelo Postgres)
--   UNIQUE    → {tabela}_{coluna}_key   (convenção Postgres)
--   Regulares → idx_{tabela}_{coluna}   (prefixo idx_ padronizado)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- [OK] Chave primária — gerada automaticamente pelo Postgres via PRIMARY KEY
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX colaboradores_pkey ON public.colaboradores USING btree (id);

-- ---------------------------------------------------------------------------
-- [OK] Filtro de tenant — necessário em TODA query de colaboradores
-- Todas as queries filtram por id_empresa (isolamento multi-tenant).
-- Eficácia: ALTA — cobertura de GET, POST, PATCH e DELETE da API.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_colaboradores_id_empresa ON public.colaboradores USING btree (id_empresa);
