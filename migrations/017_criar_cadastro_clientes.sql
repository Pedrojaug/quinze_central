-- Task #24: Cadastro único de clientes (dados cadastrais, contatos, responsáveis, links sem senhas e bloco comercial restrito à gestão).
-- Compartilha o mesmo id canônico (cliente_id) com Carteira mensal, briefings_clientes, Contratos, Propostas e Kanban.

CREATE TABLE IF NOT EXISTS clientes_cadastro (
  id text PRIMARY KEY,
  nome text NOT NULL,
  nome_fantasia text NOT NULL DEFAULT '',
  razao_social text NOT NULL DEFAULT '',
  documento text NOT NULL DEFAULT '',
  segmento text NOT NULL DEFAULT '',
  endereco text NOT NULL DEFAULT '',
  cidade text NOT NULL DEFAULT '',
  uf text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'ativo',
  contatos jsonb NOT NULL DEFAULT '{}'::jsonb,
  atendimento_login text NOT NULL DEFAULT '',
  atendimento_nome text NOT NULL DEFAULT '',
  social_login text NOT NULL DEFAULT '',
  social_nome text NOT NULL DEFAULT '',
  diretor_arte_login text NOT NULL DEFAULT '',
  diretor_arte_nome text NOT NULL DEFAULT '',
  gestor_trafego_nome text NOT NULL DEFAULT '',
  links jsonb NOT NULL DEFAULT '{}'::jsonb,
  comercial jsonb NOT NULL DEFAULT '{}'::jsonb,
  backfill_em timestamptz,
  criado_por_login text,
  criado_por_nome text,
  atualizado_por_login text,
  atualizado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  excluido boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_clientes_cadastro_status_nome
  ON clientes_cadastro (status, nome)
  WHERE NOT excluido;

CREATE INDEX IF NOT EXISTS idx_clientes_cadastro_documento
  ON clientes_cadastro (documento)
  WHERE documento <> '' AND NOT excluido;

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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE clientes_cadastro TO %I', r.grantee);
  END LOOP;
END $$;
