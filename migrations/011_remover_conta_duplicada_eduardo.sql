-- Remove a conta redundante 'eduardo' criada pelo seed antigo quando a conta principal 'eduardopedrosa' estiver ativa.
UPDATE usuarios
SET papel = 'master',
    funcao = 'mestre',
    pode_enviar_pecas = true,
    atualizado_em = now()
WHERE login = 'eduardopedrosa'
  AND ativo = true
  AND (papel <> 'master' OR funcao <> 'mestre' OR NOT pode_enviar_pecas);

DELETE FROM usuarios
WHERE login = 'eduardo'
  AND EXISTS (SELECT 1 FROM usuarios u2 WHERE u2.login = 'eduardopedrosa' AND u2.ativo = true);

DELETE FROM app_users
WHERE lower(username) = 'eduardo'
  AND EXISTS (SELECT 1 FROM usuarios u2 WHERE u2.login = 'eduardopedrosa' AND u2.ativo = true);

UPDATE docs
SET deleted = true,
    data = '{}'::jsonb,
    updated_at = now()
WHERE path = 'm/pecas/avatares/eduardo'
  AND NOT deleted
  AND EXISTS (SELECT 1 FROM usuarios u2 WHERE u2.login = 'eduardopedrosa' AND u2.ativo = true);

UPDATE docs
SET data = data - 'eduardo',
    updated_at = now()
WHERE path = 'm/pecas/config/avatares'
  AND NOT deleted
  AND data ? 'eduardo'
  AND EXISTS (SELECT 1 FROM usuarios u2 WHERE u2.login = 'eduardopedrosa' AND u2.ativo = true);

INSERT INTO docs (path, parent, id, data)
SELECT 'config/dedup_contas_v2', 'config', 'dedup_contas_v2', '{"ok":true}'::jsonb
WHERE EXISTS (SELECT 1 FROM usuarios u2 WHERE u2.login = 'eduardopedrosa' AND u2.ativo = true)
ON CONFLICT (path) DO UPDATE SET data = '{"ok":true}'::jsonb, deleted = false, updated_at = now();
