-- O wearable pertence diretamente a uma empresa, mesmo antes do vinculo.
ALTER TABLE public.wearables ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Empresas podem ver seus wearables" ON public.wearables;
CREATE POLICY "Empresas podem ver seus wearables"
ON public.wearables
FOR SELECT
TO authenticated
USING (id_empresa = auth.uid());

DROP POLICY IF EXISTS "Empresas podem inserir seus wearables" ON public.wearables;
CREATE POLICY "Empresas podem inserir seus wearables"
ON public.wearables
FOR INSERT
TO authenticated
WITH CHECK (id_empresa = auth.uid());

DROP POLICY IF EXISTS "Empresas podem atualizar seus wearables" ON public.wearables;
CREATE POLICY "Empresas podem atualizar seus wearables"
ON public.wearables
FOR UPDATE
TO authenticated
USING (id_empresa = auth.uid())
WITH CHECK (id_empresa = auth.uid());

DROP POLICY IF EXISTS "Empresas podem excluir seus wearables" ON public.wearables;
CREATE POLICY "Empresas podem excluir seus wearables"
ON public.wearables
FOR DELETE
TO authenticated
USING (id_empresa = auth.uid());
