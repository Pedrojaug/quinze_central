-- Permissões individuais extras e bloqueadas por usuário (mantendo o perfil/cargo do colaborador)
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS abas_extras jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS abas_bloqueadas jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Garante que papéis de aplicação com acesso a public.docs mantenham permissões DML na tabela usuarios
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT DISTINCT grantee
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name = 'docs'
      AND privilege_type = 'SELECT'
      AND grantee NOT IN ('PUBLIC', current_user)
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE usuarios TO %I', r.grantee);
  END LOOP;
END $$;
