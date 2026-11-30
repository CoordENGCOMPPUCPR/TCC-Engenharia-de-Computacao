-- =============================================================================
-- ÍNDICES: wearables
-- =============================================================================
-- Padrão adotado:
--   PKs       → {tabela}_pkey          (gerado automaticamente pelo Postgres)
--   UNIQUE    → {tabela}_{coluna}_key   (convenção Postgres)
--   Regulares → idx_{tabela}_{coluna}   (prefixo idx_ padronizado)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- [OK] Chave primária — gerada automaticamente pelo Postgres via PRIMARY KEY
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX wearables_pkey ON public.wearables USING btree (id);

-- ---------------------------------------------------------------------------
-- [OK] MAC address único por wearable
-- Eficácia: ALTA — usado em toda autenticação de telemetria IoT:
--   POST /api/telemetria busca o wearable por .eq('mac_address', mac).
--   Garante unicidade física do dispositivo na rede ESP-NOW.
-- ---------------------------------------------------------------------------
CREATE UNIQUE INDEX wearables_mac_address_key ON public.wearables USING btree (mac_address);

-- ---------------------------------------------------------------------------
-- [OK] Filtro de tenant
-- Eficácia: ALTA — GET /api/wearables, GET /api/colaboradores (join de wearables)
--   e POST /api/telemetria (descoberta de novos dispositivos) filtram por id_empresa.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_wearables_id_empresa ON public.wearables USING btree (id_empresa);

-- ---------------------------------------------------------------------------
-- [OK] Lookup de wearables por colaborador vinculado
-- Eficácia: ALTA — GET /api/colaboradores join wearables filtrando id_colaborador NOT NULL;
--   GET /api/wearables filtra id_colaborador IS NULL (disponíveis para vincular).
--   Ambos os casos são cobertos por este índice.
-- ---------------------------------------------------------------------------
CREATE INDEX idx_wearables_id_colaborador ON public.wearables USING btree (id_colaborador);
