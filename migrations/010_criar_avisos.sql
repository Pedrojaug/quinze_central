-- Tabelas SQL de Avisos e Notificações Institucionais da Central Quinze (avisos e avisos_leituras)

CREATE TABLE IF NOT EXISTS avisos (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  texto TEXT NOT NULL,
  publico_tipo TEXT NOT NULL DEFAULT 'todos'
    CHECK (publico_tipo IN ('todos', 'perfil', 'pessoa')),
  publico_alvo JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_inicio DATE NOT NULL,
  data_fim DATE,
  exige_popup BOOLEAN NOT NULL DEFAULT true,
  origem TEXT NOT NULL DEFAULT 'manual',
  chave_origem TEXT,
  acao_rotulo TEXT NOT NULL DEFAULT '',
  acao_url TEXT NOT NULL DEFAULT '',
  ativo BOOLEAN NOT NULL DEFAULT true,
  excluido BOOLEAN NOT NULL DEFAULT false,
  criado_por_login TEXT NOT NULL DEFAULT '',
  criado_por_nome TEXT NOT NULL DEFAULT '',
  atualizado_por_login TEXT NOT NULL DEFAULT '',
  atualizado_por_nome TEXT NOT NULL DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_avisos_ativos_periodo
  ON avisos (excluido, ativo, data_inicio, data_fim);

CREATE INDEX IF NOT EXISTS idx_avisos_criado_em
  ON avisos (criado_em DESC)
  WHERE NOT excluido;

CREATE UNIQUE INDEX IF NOT EXISTS idx_avisos_chave_origem
  ON avisos (chave_origem)
  WHERE chave_origem IS NOT NULL AND NOT excluido;

CREATE TABLE IF NOT EXISTS avisos_leituras (
  aviso_id TEXT NOT NULL REFERENCES avisos(id) ON DELETE CASCADE,
  usuario_login TEXT NOT NULL,
  usuario_nome TEXT NOT NULL DEFAULT '',
  lido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (aviso_id, usuario_login)
);

CREATE INDEX IF NOT EXISTS idx_avisos_leituras_usuario
  ON avisos_leituras (usuario_login, aviso_id);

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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE avisos, avisos_leituras TO %I', r.grantee);
  END LOOP;
END $$;
