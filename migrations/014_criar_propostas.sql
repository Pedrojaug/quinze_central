-- Task #15: Registro comercial de propostas (Contrato, Job extra, Sebraetec) + gancho para Onboarding (#18).

CREATE TABLE IF NOT EXISTS propostas_registro (
  id text PRIMARY KEY,
  tipo text NOT NULL,
  cliente_id text NOT NULL DEFAULT '',
  cliente_nome text NOT NULL,
  valor numeric(12,2) NOT NULL DEFAULT 0,
  data_envio date NOT NULL,
  status text NOT NULL DEFAULT 'enviada',
  origem_doc_id text NOT NULL DEFAULT '',
  onboarding_id text NOT NULL DEFAULT '',
  responsavel_login text NOT NULL DEFAULT '',
  responsavel_nome text NOT NULL DEFAULT '',
  obs text NOT NULL DEFAULT '',
  decisao_em timestamptz,
  criado_por_login text,
  criado_por_nome text,
  atualizado_por_login text,
  atualizado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  excluido boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_propostas_registro_status_data
  ON propostas_registro (status, data_envio DESC)
  WHERE NOT excluido;

CREATE INDEX IF NOT EXISTS idx_propostas_registro_tipo
  ON propostas_registro (tipo)
  WHERE NOT excluido;

-- Replica permissões DML para os papéis de aplicação que já acessam public.docs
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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE propostas_registro TO %I', r.grantee);
  END LOOP;
END $$;
