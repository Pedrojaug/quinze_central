-- Task #13: vincula usuários da tabela usuarios ao cadastro de Pessoal (m/administrativo/pessoal/<id>)
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS pessoa_id text;

CREATE INDEX IF NOT EXISTS idx_usuarios_pessoa_id
  ON usuarios (pessoa_id)
  WHERE pessoa_id IS NOT NULL;
