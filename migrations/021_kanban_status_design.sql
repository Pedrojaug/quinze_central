-- Kanban Design por Status: status de produção (PARA FAZER / EM ANDAMENTO / PARA ALTERAÇÃO / EM REVISÃO)
-- e autoria real da produção da arte (quem efetivamente produziu e enviou para revisão).

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS status_design text NOT NULL DEFAULT 'para_fazer';

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS iniciado_design_em timestamptz;

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS produzido_por_login text NOT NULL DEFAULT '';

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS produzido_por_nome text NOT NULL DEFAULT '';

ALTER TABLE kanban_tarefas
  ADD COLUMN IF NOT EXISTS produzido_em timestamptz;

UPDATE kanban_tarefas
SET status_design = 'em_revisao'
WHERE coluna IN ('aprovacao_interna', 'aprovacao_cliente', 'aprovado_cliente')
  AND status_design = 'para_fazer';

UPDATE kanban_tarefas
SET status_design = 'para_alteracao'
WHERE coluna = 'direcao_arte'
  AND ultimo_motivo_recusa <> ''
  AND status_design = 'para_fazer';

CREATE INDEX IF NOT EXISTS idx_kanban_tarefas_status_design
  ON kanban_tarefas (mes_producao, status_design)
  WHERE NOT excluido;

-- Mantém permissões DML sincronizadas para os papéis de aplicação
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
  END LOOP;
END $$;
