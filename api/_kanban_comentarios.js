// Kanban > Comentários da tarefa: regras puras (validação, links do Drive, serialização).

export const MAX_TEXTO_COMENTARIO = 4000;

const RE_URL = /https?:\/\/[^\s<>"']+/gi;
const HOSTS_DRIVE = new Set(["drive.google.com", "docs.google.com", "drive.usercontent.google.com"]);

export const idComentarioValido = id => /^kc-[A-Za-z0-9_-]{4,40}$/.test(String(id || ""));

export function validarComentario(texto) {
  const t = String(texto ?? "").replace(/\r\n/g, "\n").trim();
  if (!t) return { erro: "vazio", msg: "Escreva um comentário ou cole o link da arte." };
  if (t.length > MAX_TEXTO_COMENTARIO) {
    return { erro: "muito_longo", msg: `O comentário passa de ${MAX_TEXTO_COMENTARIO} caracteres.` };
  }
  return { texto: t };
}

export function ehLinkDrive(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" && HOSTS_DRIVE.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

// Links http(s) do texto, sem pontuação final, sem repetição. `drive` marca os do Google Drive.
export function extrairLinks(texto) {
  const vistos = new Set();
  const out = [];
  for (const m of String(texto || "").matchAll(RE_URL)) {
    const url = m[0].replace(/[.,;:!?)\]]+$/, "");
    if (!url || vistos.has(url)) continue;
    vistos.add(url);
    out.push({ url, drive: ehLinkDrive(url) });
  }
  return out;
}

export function serializarComentarioKanban(r) {
  if (!r) return null;
  const texto = r.texto || "";
  return {
    id: r.id,
    tarefaId: r.tarefa_id,
    texto,
    links: extrairLinks(texto),
    autorLogin: r.autor_login || "",
    autorNome: r.autor_nome || r.autor_login || "",
    criadoEm: r.criado_em ? new Date(r.criado_em).toISOString() : null,
  };
}

export function podeExcluirComentario(u, comentario, funcao) {
  if (["mestre", "gestao", "coordenador"].includes(funcao)) return true;
  return Boolean(u?.login) && comentario?.autor_login === u.login;
}
