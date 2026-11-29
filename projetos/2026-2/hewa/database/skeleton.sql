-- WARNING: Esse skeleton foi feito para auxiliar no entendimento do código e não deve ser usado diretamente.

CREATE TABLE public.colaboradores (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  idade smallint,
  cargo text,
  setor text,
  criado_em timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  id_empresa uuid,
  avatar_url text,
  CONSTRAINT colaboradores_pkey PRIMARY KEY (id),
  CONSTRAINT colaboradores_idade_valida CHECK (idade IS NULL OR idade BETWEEN 18 AND 100),
  CONSTRAINT colaboradores_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES public.empresas(id)
);
CREATE TABLE public.telemetria (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  numero_sequencia integer NOT NULL,
  timestamp_coleta timestamp with time zone NOT NULL,
  nivel_alerta numeric NOT NULL,
  status_alerta text NOT NULL,
  frequencia_cardiaca integer NOT NULL,
  temperatura_corporal numeric NOT NULL,
  temperatura_ambiente numeric NOT NULL,
  umidade_relativa numeric NOT NULL,
  frequencia_cardiaca_valida boolean,
  temperatura_contato_valida boolean,
  ambiente_valido boolean,
  risco_fisiologico_disponivel boolean,
  detalhes_risco jsonb,
  id_colaborador uuid,
  criado_em timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  id_wearable uuid NOT NULL,
  id_gateway uuid NOT NULL,
  CONSTRAINT telemetria_pkey PRIMARY KEY (id),
  CONSTRAINT telemetria_id_colaborador_fkey FOREIGN KEY (id_colaborador) REFERENCES public.colaboradores(id),
  CONSTRAINT telemetria_id_wearable_fkey FOREIGN KEY (id_wearable) REFERENCES public.wearables(id),
  CONSTRAINT telemetria_id_gateway_fkey FOREIGN KEY (id_gateway) REFERENCES public.gateways(id)
);
CREATE TABLE public.empresas (
  id uuid NOT NULL,
  nome text NOT NULL,
  cnpj text UNIQUE,
  email text NOT NULL UNIQUE,
  criado_em timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT empresas_pkey PRIMARY KEY (id),
  CONSTRAINT empresas_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id)
);
CREATE TABLE public.gateways (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  id_empresa uuid,
  nome text NOT NULL,
  mac_address text UNIQUE,
  gateway_secret text NOT NULL,
  provisionado boolean NOT NULL DEFAULT false,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  ultimo_contato timestamp with time zone,
  CONSTRAINT gateways_pkey PRIMARY KEY (id),
  CONSTRAINT gateways_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES public.empresas(id)
);
CREATE TABLE public.wearables (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  id_empresa uuid,
  id_colaborador uuid,
  mac_address text UNIQUE,
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamp with time zone NOT NULL DEFAULT timezone('utc'::text, now()),
  ultimo_contato timestamp with time zone,
  CONSTRAINT wearables_pkey PRIMARY KEY (id),
  CONSTRAINT wearables_id_empresa_fkey FOREIGN KEY (id_empresa) REFERENCES public.empresas(id),
  CONSTRAINT wearables_id_colaborador_fkey FOREIGN KEY (id_colaborador) REFERENCES public.colaboradores(id)
);
