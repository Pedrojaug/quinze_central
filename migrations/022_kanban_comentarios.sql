-- Kanban: comentários por tarefa (link da arte final no Drive e conversa entre social e designer).

CREATE TABLE IF NOT EXISTS kanban_comentarios (
  id text PRIMARY KEY,
  tarefa_id text NOT NULL REFERENCES kanban_tarefas(id) ON DELETE CASCADE,
  texto text NOT NULL,
  autor_login text NOT NULL DEFAULT '',
  autor_nome text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL DEFAULT now(),
  excluido boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_kanban_comentarios_tarefa
  ON kanban_comentarios (tarefa_id, criado_em ASC)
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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_comentarios TO %I', r.grantee);
  END LOOP;
END $$;
