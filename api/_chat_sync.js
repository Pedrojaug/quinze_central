// Sincronização idempotente dos canais-base do Chat Interno:
// #geral, grupos por cargo (GRUPOS_CARGO) e canais por cliente ativo da Carteira.
import { sql } from "./_lib.js";
import { clientesCarteira } from "./_mdados.js";
import { GRUPOS_CARGO, idCanalCliente } from "./_chat_regras.js";

const INTERVALO_SYNC_MS = 60_000;
let ultimoSyncMs = 0;
let syncEmAndamento = null;

export function resetarCacheSyncChat() {
  ultimoSyncMs = 0;
  syncEmAndamento = null;
}

export async function sincronizarCanaisBase({
  db = sql,
  listarCarteira = clientesCarteira,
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

    // 3. Canais por cliente ativo da Carteira
    const clientes = (await listarCarteira().catch(() => [])) || [];
    const idsAtivos = new Set();
    let criadosOuAtualizados = 0;

    for (const c of clientes) {
      if (!c || !c.id || c.inativo || c.retirado) continue;
      const canalId = idCanalCliente(c.id);
      if (!canalId) continue;
      idsAtivos.add(canalId);
      const nome = String(c.nome || c.id).trim().slice(0, 80);
      await db`
        INSERT INTO chat_canais (id, tipo, nome, descricao, cliente_id, privado, arquivado, excluido, criado_por_login, criado_por_nome)
        VALUES (${canalId}, 'cliente', ${nome}, ${`Canal do cliente ${nome}`}, ${String(c.id)}, false, false, false, 'sistema', 'Central Quinze')
        ON CONFLICT (id) DO UPDATE SET
          nome = EXCLUDED.nome,
          cliente_id = EXCLUDED.cliente_id,
          arquivado = false,
          excluido = false
      `;
      criadosOuAtualizados++;
    }

    // Arquiva (sem apagar histórico) canais de clientes que saíram da carteira ativa
    if (clientes.length > 0) {
      const existentes = await db`
        SELECT id FROM chat_canais
        WHERE tipo = 'cliente' AND NOT excluido AND NOT arquivado
      `;
      for (const row of existentes || []) {
        if (!idsAtivos.has(row.id)) {
          await db`
            UPDATE chat_canais
            SET arquivado = true, atualizado_em = now()
            WHERE id = ${row.id}
          `;
        }
      }
    }

    ultimoSyncMs = Date.now();
    return { sincronizado: true, clientesAtivos: criadosOuAtualizados };
  })().finally(() => {
    syncEmAndamento = null;
  });

  return syncEmAndamento;
}
