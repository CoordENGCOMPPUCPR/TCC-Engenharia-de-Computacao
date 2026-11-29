-- Função que será disparada pela trigger
CREATE OR REPLACE FUNCTION public.cria_empresa_apos_cadastro()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.empresas (id, email, nome, cnpj)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'nome',
    NEW.raw_user_meta_data->>'cnpj'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger atrelada à tabela auth.users do Supabase
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.cria_empresa_apos_cadastro();
