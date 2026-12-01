-- Task #23: Ficha de briefing por cliente (fora da carteira mensal e do onboarding) com histórico de versões.

CREATE TABLE IF NOT EXISTS briefings_clientes (
  cliente_id text PRIMARY KEY,
  cliente_nome text NOT NULL,
  secoes jsonb NOT NULL DEFAULT '{}'::jsonb,
  versao_atual integer NOT NULL DEFAULT 1,
  atualizado_por_login text,
  atualizado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS briefings_versoes (
  id bigserial PRIMARY KEY,
  cliente_id text NOT NULL REFERENCES briefings_clientes(cliente_id) ON DELETE CASCADE,
  versao integer NOT NULL,
  secoes jsonb NOT NULL DEFAULT '{}'::jsonb,
  resumo_alteracao text NOT NULL DEFAULT '',
  criado_por_login text,
  criado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cliente_id, versao)
);

CREATE INDEX IF NOT EXISTS idx_briefings_versoes_cliente
  ON briefings_versoes (cliente_id, versao DESC);

-- Replica permissões DML das tabelas novas para os papéis de aplicação que já acessam public.docs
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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE briefings_clientes, briefings_versoes TO %I', r.grantee);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE briefings_versoes_id_seq TO %I', r.grantee);
  END LOOP;
END $$;
