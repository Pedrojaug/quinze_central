-- Tabelas SQL da Agenda de Reuniões da Central Quinze (agenda_eventos e agenda_participantes)

CREATE TABLE IF NOT EXISTS agenda_eventos (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'reuniao_cliente',
  cliente_id TEXT NOT NULL DEFAULT '',
  cliente_nome TEXT NOT NULL DEFAULT '',
  data_dia DATE NOT NULL,
  hora_inicio TEXT NOT NULL,
  hora_fim TEXT NOT NULL,
  local TEXT NOT NULL DEFAULT '',
  url_online TEXT NOT NULL DEFAULT '',
  obs TEXT NOT NULL DEFAULT '',
  criado_por_login TEXT NOT NULL DEFAULT '',
  criado_por_nome TEXT NOT NULL DEFAULT '',
  atualizado_por_login TEXT NOT NULL DEFAULT '',
  atualizado_por_nome TEXT NOT NULL DEFAULT '',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  excluido BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_agenda_eventos_periodo
  ON agenda_eventos (excluido, data_dia, hora_inicio);

CREATE INDEX IF NOT EXISTS idx_agenda_eventos_cliente
  ON agenda_eventos (cliente_id)
  WHERE NOT excluido AND cliente_id <> '';

CREATE INDEX IF NOT EXISTS idx_agenda_eventos_criador
  ON agenda_eventos (criado_por_login)
  WHERE NOT excluido AND criado_por_login <> '';

CREATE TABLE IF NOT EXISTS agenda_participantes (
  id SERIAL PRIMARY KEY,
  evento_id TEXT NOT NULL REFERENCES agenda_eventos(id) ON DELETE CASCADE,
  usuario_login TEXT,
  nome_exibicao TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agenda_participantes_evento
  ON agenda_participantes (evento_id);

CREATE INDEX IF NOT EXISTS idx_agenda_participantes_usuario
  ON agenda_participantes (usuario_login, evento_id)
  WHERE usuario_login IS NOT NULL;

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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE agenda_eventos, agenda_participantes TO %I', r.grantee);
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE agenda_participantes_id_seq TO %I', r.grantee);
  END LOOP;
END $$;
