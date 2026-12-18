-- Task #10 + Pauta Designers: Planejamentos mensais (tarefa-pai com subtarefas no Kanban), prioridade e horário de prazo.

CREATE TABLE IF NOT EXISTS kanban_planejamentos (
  id text PRIMARY KEY,
  mes_producao text NOT NULL,
  cliente_id text NOT NULL,
  cliente_nome text NOT NULL,
  titulo text NOT NULL,
  responsavel_login text NOT NULL DEFAULT '',
  responsavel_nome text NOT NULL DEFAULT '',
  descricao text NOT NULL DEFAULT '',
  arquivado boolean NOT NULL DEFAULT false,
  criado_por_login text,
  criado_por_nome text,
  atualizado_por_login text,
  atualizado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  excluido boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_kanban_planejamentos_mes
  ON kanban_planejamentos (mes_producao, responsavel_login, cliente_nome)
  WHERE NOT excluido;

CREATE INDEX IF NOT EXISTS idx_kanban_planejamentos_cliente
  ON kanban_planejamentos (cliente_id, mes_producao)
  WHERE NOT excluido;

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS prioridade text NOT NULL DEFAULT 'normal';

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS prazo_hora text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_planejamento
  ON kanban_tarefas (planejamento_id, ordem)
  WHERE planejamento_id <> '' AND NOT excluido;

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_da_mes
  ON kanban_tarefas (mes_producao, diretor_arte_login, coluna)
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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_planejamentos TO %I', r.grantee);
  END LOOP;
END $$;
