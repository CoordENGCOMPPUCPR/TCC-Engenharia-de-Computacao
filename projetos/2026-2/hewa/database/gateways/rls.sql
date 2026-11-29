-- Políticas para a tabela gateways

-- SELECT: A empresa só pode ver seus próprios gateways
DROP POLICY IF EXISTS "Empresas podem ver seus próprios gateways" ON public.gateways;
CREATE POLICY "Empresas podem ver seus próprios gateways"
ON public.gateways
FOR SELECT
TO authenticated
USING (auth.uid() = id_empresa);

-- INSERT: A empresa só pode criar gateways vinculados a ela mesma
DROP POLICY IF EXISTS "Empresas podem inserir gateways para si mesmas" ON public.gateways;
CREATE POLICY "Empresas podem inserir gateways para si mesmas"
ON public.gateways
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id_empresa);

-- UPDATE: A empresa só pode editar seus próprios gateways
DROP POLICY IF EXISTS "Empresas podem atualizar seus próprios gateways" ON public.gateways;
CREATE POLICY "Empresas podem atualizar seus próprios gateways"
ON public.gateways
FOR UPDATE
TO authenticated
USING (auth.uid() = id_empresa)
WITH CHECK (auth.uid() = id_empresa);

-- DELETE: A empresa só pode excluir seus próprios gateways
DROP POLICY IF EXISTS "Empresas podem excluir seus próprios gateways" ON public.gateways;
CREATE POLICY "Empresas podem excluir seus próprios gateways"
ON public.gateways
FOR DELETE
TO authenticated
USING (auth.uid() = id_empresa);
