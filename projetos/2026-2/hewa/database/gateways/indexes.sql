-- =============================================================================
-- ÍNDICES: gateways
-- =============================================================================
-- Padrão adotado:
--   PKs       → {tabela}_pkey          (gerado automaticamente pelo Postgres)
--   UNIQUE    → {tabela}_{coluna}_key   (convenção Postgres)
--   Regulares → idx_{tabela}_{coluna}   (prefixo idx_ padronizado)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- [OK] Chave primária — gerada automaticamente pelo Postgres via PRIMARY KEY
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX gateways_pkey ON public.gateways USING btree (id);

-- ---------------------------------------------------------------------------
-- [OK — porém RENOMEAR] MAC address único (case-insensitive, nullable)
-- Nome atual:    gateways_mac_address_unique_idx
-- Nome proposto: gateways_mac_address_key
-- Motivo: índice é UNIQUE → padrão correto é sufixo _key, não _idx.
--         A palavra "unique" no nome é redundante (já é UNIQUE INDEX).
-- Eficácia: ALTA — usado em toda autenticação de gateway IoT (POST /api/gateways/activate
--           e POST /api/telemetria). Expressão UPPER() garante case-insensitive.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX gateways_mac_address_key
  ON public.gateways USING btree (upper(mac_address))
  WHERE (mac_address IS NOT NULL);

-- ---------------------------------------------------------------------------
-- [OK] Filtro de tenant — cobre todas as queries autenticadas de gateway
-- Eficácia: ALTA — GET, PATCH, DELETE filtram por id_empresa; pending usa IS NULL.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_gateways_id_empresa ON public.gateways USING btree (id_empresa);

-- ---------------------------------------------------------------------------
-- [OK] Autenticação IoT — caminho quente do sistema (a cada 10s por device)
-- POST /api/telemetria autentica o gateway via .eq('gateway_secret', x).eq('mac_address', y).
-- Índice composto cobre exatamente os dois filtros usados juntos.
-- Eficácia: CRÍTICA — garante O(log n) na autenticação a cada pacote IoT recebido.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_gateways_secret_mac ON public.gateways USING btree (gateway_secret, mac_address);
