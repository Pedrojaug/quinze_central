// Matriz editável de permissões por perfil (guardada em docs: m/administrativo/permissoes/perfis).
// Separada de _lib.js para manter regras puras, evitar ciclos de import e facilitar testes unitários.
import { PERFIS_EDITAVEIS, sanitizarOverridesPerfis, resolverFuncoes } from "./_modules.js";

export const PERMISSOES_PERFIS_PATH = "m/administrativo/permissoes/perfis";
export const PERMISSOES_PERFIS_PARENT = "m/administrativo/permissoes";
export const PERMISSOES_PERFIS_ID = "perfis";

const CACHE_TTL_MS = 15000;
let cacheOverrides = { at: 0, dados: {} };

export function limparCacheOverridesPerfis() {
  cacheOverrides = { at: 0, dados: {} };
}

export async function carregarOverridesPerfis(db, { semCache = false } = {}) {
  if (!semCache && cacheOverrides.at && Date.now() - cacheOverrides.at < CACHE_TTL_MS) {
    return cacheOverrides.dados;
  }
  if (!db) return {};
  try {
    const rows = await db`SELECT data FROM docs WHERE path = ${PERMISSOES_PERFIS_PATH} AND NOT deleted LIMIT 1`;
    const bruto = rows[0]?.data?.perfis || rows[0]?.data || {};
    const limpo = sanitizarOverridesPerfis(bruto);
    cacheOverrides = { at: Date.now(), dados: limpo };
    return limpo;
  } catch {
    return cacheOverrides.dados || {};
  }
}

export async function salvarOverridesPerfis(db, perfisRaw, { por = null } = {}) {
  const atual = await carregarOverridesPerfis(db, { semCache: true });
  const entrada = sanitizarOverridesPerfis(perfisRaw);
  const proximo = { ...atual };
  for (const p of PERFIS_EDITAVEIS) {
    if (Object.prototype.hasOwnProperty.call(entrada, p)) {
      proximo[p] = entrada[p];
    }
  }
  const doc = {
    perfis: proximo,
    atualizadoPor: por || null,
    atualizadoEm: new Date().toISOString(),
  };
  await db`
    INSERT INTO docs (path, parent, id, data, deleted, updated_at, seq)
    VALUES (${PERMISSOES_PERFIS_PATH}, ${PERMISSOES_PERFIS_PARENT}, ${PERMISSOES_PERFIS_ID}, ${JSON.stringify(doc)}::jsonb, false, now(), nextval('docs_seq'))
    ON CONFLICT (path) DO UPDATE SET
      data = EXCLUDED.data,
      deleted = false,
      updated_at = now(),
      seq = nextval('docs_seq')
  `;
  cacheOverrides = { at: Date.now(), dados: proximo };
  return { overrides: proximo, funcoes: resolverFuncoes(proximo) };
}

export async function restaurarPerfilPadrao(db, perfil, { por = null } = {}) {
  const atual = await carregarOverridesPerfis(db, { semCache: true });
  const proximo = { ...atual };
  if (perfil === "todos") {
    for (const p of PERFIS_EDITAVEIS) delete proximo[p];
  } else if (PERFIS_EDITAVEIS.includes(perfil)) {
    delete proximo[perfil];
  }
  const doc = {
    perfis: proximo,
    atualizadoPor: por || null,
    atualizadoEm: new Date().toISOString(),
  };
  await db`
    INSERT INTO docs (path, parent, id, data, deleted, updated_at, seq)
    VALUES (${PERMISSOES_PERFIS_PATH}, ${PERMISSOES_PERFIS_PARENT}, ${PERMISSOES_PERFIS_ID}, ${JSON.stringify(doc)}::jsonb, false, now(), nextval('docs_seq'))
    ON CONFLICT (path) DO UPDATE SET
      data = EXCLUDED.data,
      deleted = false,
      updated_at = now(),
      seq = nextval('docs_seq')
  `;
  cacheOverrides = { at: Date.now(), dados: proximo };
  return { overrides: proximo, funcoes: resolverFuncoes(proximo) };
}

// Calcula as diferenças (abas_extras e abas_bloqueadas) entre as abas desejadas para um usuário
// e a matriz efetiva do cargo dele. Se o usuário voltar exatamente ao padrão do cargo, ambos ficam vazios.
export function calcularExcecoesUsuario(funcao, abasDesejadas, overridesPerfis = null) {
  if (!PERFIS_EDITAVEIS.includes(funcao)) {
    return { abasExtras: [], abasBloqueadas: [] };
  }
  const base = new Set(resolverFuncoes(overridesPerfis)[funcao] || []);
  const alvo = new Set(sanitizarOverridesPerfis({ [funcao]: abasDesejadas })[funcao] || []);
  const abasExtras = [...alvo].filter(id => !base.has(id));
  const abasBloqueadas = [...base].filter(id => !alvo.has(id));
  return { abasExtras, abasBloqueadas };
}
