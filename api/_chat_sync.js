// Sincronização idempotente dos canais-base do Chat Interno:
// #geral e grupos por cargo (GRUPOS_CARGO). Canais de clientes legados são desativados.
import { sql } from "./_lib.js";
import { GRUPOS_CARGO } from "./_chat_regras.js";

const INTERVALO_SYNC_MS = 60_000;
let ultimoSyncMs = 0;
let syncEmAndamento = null;

export function resetarCacheSyncChat() {
  ultimoSyncMs = 0;
  syncEmAndamento = null;
}

export async function sincronizarCanaisBase({
  db = sql,
  forcar = false,
} = {}) {
  const agora = Date.now();
  if (!forcar && ultimoSyncMs && agora - ultimoSyncMs < INTERVALO_SYNC_MS) {
    return { sincronizado: false, emCache: true };
  }
  if (syncEmAndamento) return syncEmAndamento;

  syncEmAndamento = (async () => {
    // 1. Grupo Geral
    await db`
      INSERT INTO chat_canais (id, tipo, nome, descricao, privado, arquivado, excluido, criado_por_login, criado_por_nome)
      VALUES ('geral', 'geral', 'Geral', 'Canal geral de toda a equipe da Quinze', false, false, false, 'sistema', 'Central Quinze')
      ON CONFLICT (id) DO UPDATE SET excluido = false, arquivado = false
    `;

    // 2. Grupos por cargo
    for (const g of GRUPOS_CARGO) {
      await db`
        INSERT INTO chat_canais (id, tipo, nome, descricao, equipe_slug, privado, arquivado, excluido, criado_por_login, criado_por_nome)
        VALUES (${g.id}, 'equipe', ${g.nome}, ${g.descricao}, ${g.slug}, true, false, false, 'sistema', 'Central Quinze')
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          descricao = EXCLUDED.descricao,
          equipe_slug = EXCLUDED.equipe_slug,
          excluido = false,
          arquivado = false
      `;
    }

    // 3. Remove canais legados de clientes (descontinuados)
    await db`
      UPDATE chat_canais
      SET excluido = true, arquivado = true, atualizado_em = now()
      WHERE tipo = 'cliente' AND NOT excluido
    `;

    ultimoSyncMs = Date.now();
    return { sincronizado: true };
  })().finally(() => {
    syncEmAndamento = null;
  });

  return syncEmAndamento;
}
