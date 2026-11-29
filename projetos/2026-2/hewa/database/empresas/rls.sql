-- Política de Leitura (SELECT)
-- Uma empresa só pode ler os próprios dados cadastrais
DROP POLICY IF EXISTS "Empresa pode ver seu próprio perfil" ON public.empresas;
CREATE POLICY "Empresa pode ver seu próprio perfil"
ON public.empresas
FOR SELECT
TO authenticated
USING (auth.uid() = id);

-- Política de Atualização (UPDATE)
-- Uma empresa só pode atualizar os próprios dados
DROP POLICY IF EXISTS "Empresa pode atualizar seu próprio perfil" ON public.empresas;
CREATE POLICY "Empresa pode atualizar seu próprio perfil"
ON public.empresas
FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- NOTA SOBRE INSERT e DELETE:
-- O INSERT é feito automaticamente por uma Trigger do banco (SECURITY DEFINER) quando a conta é criada no auth.users.
-- O DELETE é feito por CASCADE quando o auth.users correspondente é deletado.
-- Portanto, não expomos permissões diretas de INSERT/DELETE para o front-end por questões de segurança.
