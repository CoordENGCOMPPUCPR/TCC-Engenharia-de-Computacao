-- =============================================================================
-- ÍNDICES: empresas
-- =============================================================================
-- Padrão adotado:
--   PKs       → {tabela}_pkey          (gerado automaticamente pelo Postgres)
--   UNIQUE    → {tabela}_{coluna}_key   (convenção Postgres)
--   Regulares → idx_{tabela}_{coluna}   (prefixo idx_ padronizado)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- [OK] Chave primária — gerada automaticamente pelo Postgres via PRIMARY KEY
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX empresas_pkey ON public.empresas USING btree (id);

-- ---------------------------------------------------------------------------
-- [OK] CNPJ único por empresa
-- Garante unicidade do CNPJ no cadastro. Eficácia: MÉDIA.
-- Lookup por CNPJ não é feito nas APIs atuais — serve apenas como constraint.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX empresas_cnpj_key ON public.empresas USING btree (cnpj);

-- ---------------------------------------------------------------------------
-- [OK] Email único por empresa
-- Garante unicidade do email de login. Eficácia: ALTA.
-- Usado internamente pelo Supabase Auth para deduplicação e lookup de conta.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX empresas_email_key ON public.empresas USING btree (email);
