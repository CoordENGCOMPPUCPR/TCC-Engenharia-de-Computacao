-- Executar uma vez no SQL Editor do Supabase antes de usar o cadastro com idade.
-- Mantem NULL apenas para os colaboradores antigos ate que sejam editados no painel.

BEGIN;

ALTER TABLE public.colaboradores
  ADD COLUMN IF NOT EXISTS idade smallint;

ALTER TABLE public.colaboradores
  DROP CONSTRAINT IF EXISTS colaboradores_idade_valida;

ALTER TABLE public.colaboradores
  ADD CONSTRAINT colaboradores_idade_valida
  CHECK (idade IS NULL OR idade BETWEEN 18 AND 100);

DROP FUNCTION IF EXISTS public.atualizar_colaborador_com_wearable(
  uuid,
  text,
  text,
  text,
  uuid
);

CREATE OR REPLACE FUNCTION public.atualizar_colaborador_com_wearable(
  p_colaborador_id uuid,
  p_nome text,
  p_idade smallint,
  p_cargo text,
  p_setor text,
  p_novo_wearable_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid := auth.uid();
  v_wearable_atual public.wearables%ROWTYPE;
  v_novo_wearable public.wearables%ROWTYPE;
BEGIN
  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Usuario nao autenticado' USING ERRCODE = '42501';
  END IF;

  IF p_idade < 18 OR p_idade > 100 THEN
    RAISE EXCEPTION 'Idade invalida' USING ERRCODE = '22003';
  END IF;

  PERFORM id
  FROM public.colaboradores
  WHERE id = p_colaborador_id
    AND id_empresa = v_empresa_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Colaborador nao encontrado' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.colaboradores
  SET nome = trim(p_nome),
      idade = p_idade,
      cargo = NULLIF(trim(COALESCE(p_cargo, '')), ''),
      setor = NULLIF(trim(COALESCE(p_setor, '')), '')
  WHERE id = p_colaborador_id
    AND id_empresa = v_empresa_id;

  SELECT wearable.*
  INTO v_wearable_atual
  FROM public.wearables AS wearable
  WHERE wearable.id_empresa = v_empresa_id
    AND wearable.id_colaborador = p_colaborador_id
    AND wearable.ativo = true
  ORDER BY wearable.ultimo_contato DESC NULLS LAST
  LIMIT 1
  FOR UPDATE;

  IF p_novo_wearable_id IS NULL
    OR v_wearable_atual.id = p_novo_wearable_id THEN
    RETURN p_colaborador_id;
  END IF;

  SELECT wearable.*
  INTO v_novo_wearable
  FROM public.wearables AS wearable
  WHERE wearable.id = p_novo_wearable_id
    AND wearable.id_empresa = v_empresa_id
    AND wearable.id_colaborador IS NULL
    AND wearable.ativo = true
    AND wearable.mac_address IS NOT NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wearable nao disponivel' USING ERRCODE = 'P0002';
  END IF;

  IF v_wearable_atual.id IS NULL THEN
    UPDATE public.wearables
    SET id_colaborador = p_colaborador_id
    WHERE id = v_novo_wearable.id;
  ELSE
    DELETE FROM public.wearables
    WHERE id = v_novo_wearable.id;

    UPDATE public.wearables
    SET mac_address = v_novo_wearable.mac_address,
        ultimo_contato = v_novo_wearable.ultimo_contato,
        ativo = true
    WHERE id = v_wearable_atual.id;
  END IF;

  RETURN p_colaborador_id;
END;
$$;

REVOKE ALL ON FUNCTION public.atualizar_colaborador_com_wearable(
  uuid,
  text,
  smallint,
  text,
  text,
  uuid
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.atualizar_colaborador_com_wearable(
  uuid,
  text,
  smallint,
  text,
  text,
  uuid
) TO authenticated;

COMMIT;
