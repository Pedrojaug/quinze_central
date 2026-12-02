-- Move a carteira criada por engano em '2027-11' para '2026-11' (mes, clientes e referencias),
-- usando copia + soft-delete (tombstone) com seq atualizado para /api/sync refletir imediatamente.

-- 1. Copia o documento da carteira meses/2027-11 para meses/2026-11 (se meses/2026-11 nao existir ativo)
INSERT INTO docs (path, parent, id, data)
SELECT 'meses/2026-11', 'meses', '2026-11', data
FROM docs
WHERE path = 'meses/2027-11'
  AND NOT deleted
  AND NOT EXISTS (
    SELECT 1 FROM docs d2
    WHERE d2.path = 'meses/2026-11'
      AND NOT d2.deleted
  )
ON CONFLICT (path) DO UPDATE
SET parent = EXCLUDED.parent,
    id = EXCLUDED.id,
    data = EXCLUDED.data,
    deleted = false,
    updated_at = now(),
    seq = nextval('docs_seq');

-- 2. Copia todos os clientes de meses/2027-11/clientes/* para meses/2026-11/clientes/*
INSERT INTO docs (path, parent, id, data)
SELECT regexp_replace(path, '^meses/2027-11/', 'meses/2026-11/'),
       regexp_replace(parent, '^meses/2027-11', 'meses/2026-11'),
       id,
       data
FROM docs
WHERE path LIKE 'meses/2027-11/%'
  AND NOT deleted
  AND NOT EXISTS (
    SELECT 1 FROM docs d2
    WHERE d2.path = regexp_replace(docs.path, '^meses/2027-11/', 'meses/2026-11/')
      AND NOT d2.deleted
  )
ON CONFLICT (path) DO UPDATE
SET parent = EXCLUDED.parent,
    id = EXCLUDED.id,
    data = EXCLUDED.data,
    deleted = false,
    updated_at = now(),
    seq = nextval('docs_seq');

-- 3. Marca meses/2027-11 e seus clientes antigos como excluidos (tombstone para /api/sync)
--    somente quando meses/2026-11 existir ativo.
UPDATE docs
SET deleted = true,
    data = '{}'::jsonb,
    updated_at = now(),
    seq = nextval('docs_seq')
WHERE (path = 'meses/2027-11' OR path LIKE 'meses/2027-11/%')
  AND NOT deleted
  AND EXISTS (
    SELECT 1 FROM docs d2
    WHERE d2.path = 'meses/2026-11'
      AND NOT d2.deleted
  );

-- 4. Atualiza referencias de copiadoDe em outras carteiras (ex.: 2026-12)
UPDATE docs
SET data = jsonb_set(data, '{copiadoDe}', '"2026-11"'::jsonb),
    updated_at = now(),
    seq = nextval('docs_seq')
WHERE parent = 'meses'
  AND NOT deleted
  AND data->>'copiadoDe' = '2027-11';

-- 5. Atualiza referencias em onboarding (inseridoEmCarteira.mes)
UPDATE docs
SET data = jsonb_set(data, '{inseridoEmCarteira,mes}', '"2026-11"'::jsonb),
    updated_at = now(),
    seq = nextval('docs_seq')
WHERE parent = 'onboarding'
  AND NOT deleted
  AND data->'inseridoEmCarteira'->>'mes' = '2027-11';
