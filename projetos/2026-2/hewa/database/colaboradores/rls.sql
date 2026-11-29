-- Habilitar a Segurança em Nível de Linha (RLS) para a tabela de colaboradores
ALTER TABLE public.colaboradores ENABLE ROW LEVEL SECURITY;

-- Política de Leitura (SELECT)
-- Uma empresa só pode ver os colaboradores onde o id_empresa é igual ao ID dela própria
DROP POLICY IF EXISTS "Empresas podem visualizar seus próprios colaboradores" ON public.colaboradores;
CREATE POLICY "Empresas podem visualizar seus próprios colaboradores"
ON public.colaboradores
FOR SELECT
TO authenticated
USING (auth.uid() = id_empresa);

-- Política de Inserção (INSERT)
-- Uma empresa só pode cadastrar um colaborador se o id_empresa for igual ao dela
DROP POLICY IF EXISTS "Empresas podem inserir colaboradores para si mesmas" ON public.colaboradores;
CREATE POLICY "Empresas podem inserir colaboradores para si mesmas"
ON public.colaboradores
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = id_empresa);

-- Política de Atualização (UPDATE)
-- Uma empresa só pode editar um colaborador que já pertence a ela,
-- e não pode transferir para outra empresa (WITH CHECK)
DROP POLICY IF EXISTS "Empresas podem atualizar seus próprios colaboradores" ON public.colaboradores;
CREATE POLICY "Empresas podem atualizar seus próprios colaboradores"
ON public.colaboradores
FOR UPDATE
TO authenticated
USING (auth.uid() = id_empresa)
WITH CHECK (auth.uid() = id_empresa);

-- Política de Exclusão (DELETE)
-- Uma empresa só pode excluir colaboradores que pertencem a ela
DROP POLICY IF EXISTS "Empresas podem excluir seus próprios colaboradores" ON public.colaboradores;
CREATE POLICY "Empresas podem excluir seus próprios colaboradores"
ON public.colaboradores
FOR DELETE
TO authenticated
USING (auth.uid() = id_empresa);
