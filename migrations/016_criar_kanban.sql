-- Task #9: Tarefas > Kanban (6 colunas, padrão online/offline, histórico de eventos e gancho para Planejamentos #10 e Relatórios #19).

CREATE TABLE IF NOT EXISTS kanban_tarefas (
  id text PRIMARY KEY,
  mes_producao text NOT NULL,
  cliente_id text NOT NULL,
  cliente_nome text NOT NULL,
  planejamento_id text NOT NULL DEFAULT '',
  peca_id text NOT NULL DEFAULT '',
  coluna text NOT NULL DEFAULT 'a_fazer',
  ordem integer NOT NULL DEFAULT 0,
  tipo_midia text NOT NULL DEFAULT 'online',
  data_peca date,
  formato text NOT NULL DEFAULT '',
  titulo_resumo text NOT NULL DEFAULT '',
  titulo_card text NOT NULL DEFAULT '',
  responsavel_login text NOT NULL DEFAULT '',
  responsavel_nome text NOT NULL DEFAULT '',
  diretor_arte_login text NOT NULL DEFAULT '',
  diretor_arte_nome text NOT NULL DEFAULT '',
  prazo date,
  conteudo jsonb NOT NULL DEFAULT '{}'::jsonb,
  ultimo_motivo_recusa text NOT NULL DEFAULT '',
  ultima_origem_recusa text NOT NULL DEFAULT '',
  total_recusas_internas integer NOT NULL DEFAULT 0,
  total_recusas_cliente integer NOT NULL DEFAULT 0,
  enviado_aprovacao_em timestamptz,
  aprovado_interno_em timestamptz,
  aprovado_cliente_em timestamptz,
  criado_por_login text,
  criado_por_nome text,
  atualizado_por_login text,
  atualizado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  excluido boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS kanban_eventos (
  id text PRIMARY KEY,
  tarefa_id text NOT NULL REFERENCES kanban_tarefas(id) ON DELETE CASCADE,
  tipo text NOT NULL,
  de_coluna text NOT NULL DEFAULT '',
  para_coluna text NOT NULL DEFAULT '',
  motivo text NOT NULL DEFAULT '',
  peca_id text NOT NULL DEFAULT '',
  versao_peca integer,
  autor_login text NOT NULL DEFAULT '',
  autor_nome text NOT NULL DEFAULT '',
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_mes_coluna
  ON kanban_tarefas (mes_producao, coluna, ordem)
  WHERE NOT excluido;

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_cliente_abertas
  ON kanban_tarefas (cliente_id, coluna)
  WHERE NOT excluido;

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_peca
  ON kanban_tarefas (peca_id)
  WHERE peca_id <> '' AND NOT excluido;

CREATE INDEX IF NOT EXISTS idx_kanban_eventos_tarefa
  ON kanban_eventos (tarefa_id, criado_em DESC);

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
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_tarefas TO %I', r.grantee);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_eventos TO %I', r.grantee);
  END LOOP;
END $$;
