-- Tabelas SQL do Chat Interno da Central Quinze (Task #25)
-- Canais (geral, por cargo/equipe, por cliente da carteira, grupos personalizados e DMs), membros, mensagens e leituras.

CREATE TABLE IF NOT EXISTS chat_canais (
  id TEXT PRIMARY KEY,
  tipo TEXT NOT NULL
    CHECK (tipo IN ('geral', 'equipe', 'cliente', 'grupo', 'dm')),
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  equipe_slug TEXT NOT NULL DEFAULT '',
  cliente_id TEXT NOT NULL DEFAULT '',
  dm_chave TEXT,
  privado BOOLEAN NOT NULL DEFAULT false,
  arquivado BOOLEAN NOT NULL DEFAULT false,
  excluido BOOLEAN NOT NULL DEFAULT false,
  criado_por_login TEXT NOT NULL DEFAULT '',
  criado_por_nome TEXT NOT NULL DEFAULT '',
  ultima_msg_em TIMESTAMPTZ,
  ultima_msg_preview TEXT NOT NULL DEFAULT '',
  ultima_msg_autor TEXT NOT NULL DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_canais_tipo
  ON chat_canais (tipo, arquivado)
  WHERE NOT excluido;

CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_canais_dm_chave
  ON chat_canais (dm_chave)
  WHERE dm_chave IS NOT NULL AND NOT excluido;

CREATE INDEX IF NOT EXISTS idx_chat_canais_cliente
  ON chat_canais (cliente_id)
  WHERE cliente_id <> '' AND NOT excluido;

CREATE TABLE IF NOT EXISTS chat_membros (
  canal_id TEXT NOT NULL REFERENCES chat_canais(id) ON DELETE CASCADE,
  usuario_login TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'membro'
    CHECK (papel IN ('admin', 'membro')),
  silenciado BOOLEAN NOT NULL DEFAULT false,
  adicionado_por TEXT NOT NULL DEFAULT '',
  adicionado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (canal_id, usuario_login)
);

CREATE INDEX IF NOT EXISTS idx_chat_membros_usuario
  ON chat_membros (usuario_login, canal_id);

CREATE TABLE IF NOT EXISTS chat_mensagens (
  id TEXT PRIMARY KEY,
  canal_id TEXT NOT NULL REFERENCES chat_canais(id) ON DELETE CASCADE,
  autor_login TEXT NOT NULL,
  autor_nome TEXT NOT NULL DEFAULT '',
  texto TEXT NOT NULL DEFAULT '',
  mencoes JSONB NOT NULL DEFAULT '[]'::jsonb,
  anexos JSONB NOT NULL DEFAULT '[]'::jsonb,
  reacoes JSONB NOT NULL DEFAULT '{}'::jsonb,
  resposta_a_id TEXT,
  editada_em TIMESTAMPTZ,
  excluida BOOLEAN NOT NULL DEFAULT false,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_mensagens_canal_data
  ON chat_mensagens (canal_id, criado_em DESC, id DESC)
  WHERE NOT excluida;

CREATE INDEX IF NOT EXISTS idx_chat_mensagens_texto_fts
  ON chat_mensagens
  USING GIN (to_tsvector('portuguese', texto))
  WHERE NOT excluida;

CREATE TABLE IF NOT EXISTS chat_leituras (
  canal_id TEXT NOT NULL REFERENCES chat_canais(id) ON DELETE CASCADE,
  usuario_login TEXT NOT NULL,
  ultimo_lido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  ultima_msg_id TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (canal_id, usuario_login)
);

CREATE INDEX IF NOT EXISTS idx_chat_leituras_usuario
  ON chat_leituras (usuario_login, canal_id);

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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE chat_canais, chat_membros, chat_mensagens, chat_leituras TO %I', r.grantee);
  END LOOP;
END $$;
