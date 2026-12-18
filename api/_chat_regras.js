// Regras puras, permissões, validações e serializadores do Chat Interno (Task #25).
import { perfilDe } from "./_modules.js";
import { ehContaTecnicaAviso } from "./_avisos_regras.js";
import { alternarReacao, normalizarReacoes } from "./_pecas_reacoes.js";
import { resolverMencoes } from "./_pecas_mencoes.js";

export const TIPOS_CANAL = ["geral", "equipe", "grupo", "dm"];
export const MAX_TEXTO_MSG = 4000;
export const MAX_ANEXOS_MSG = 5;
export const MAX_NOME_GRUPO = 80;
export const MAX_DESC_GRUPO = 240;

export const GRUPOS_CARGO = [
  { id: "eq:atendimento", slug: "atendimento", nome: "Atendimento", descricao: "Grupo do cargo Atendimento", perfis: ["atendimento"] },
  { id: "eq:social", slug: "social", nome: "Social media", descricao: "Grupo do cargo Social media", perfis: ["social"] },
  { id: "eq:diretor_arte", slug: "diretor_arte", nome: "Direção de arte", descricao: "Grupo do cargo Direção de arte", perfis: ["diretor_arte"] },
  { id: "eq:gestao", slug: "gestao", nome: "Gestão e Coordenação", descricao: "Alinhamentos de gestão e coordenação", perfis: ["mestre", "gestao", "coordenador"] },
];

export const ANEXOS_CHAT_MIME = {
  png: { mime: "image/png", categoria: "imagem", maxBytes: 10 * 1024 * 1024 },
  jpg: { mime: "image/jpeg", categoria: "imagem", maxBytes: 10 * 1024 * 1024 },
  jpeg: { mime: "image/jpeg", categoria: "imagem", maxBytes: 10 * 1024 * 1024 },
  webp: { mime: "image/webp", categoria: "imagem", maxBytes: 10 * 1024 * 1024 },
  gif: { mime: "image/gif", categoria: "imagem", maxBytes: 10 * 1024 * 1024 },
  mp4: { mime: "video/mp4", categoria: "video", maxBytes: 15 * 1024 * 1024 },
  webm: { mime: "video/webm", categoria: "video", maxBytes: 15 * 1024 * 1024 },
  mov: { mime: "video/quicktime", categoria: "video", maxBytes: 15 * 1024 * 1024 },
  ogg: { mime: "audio/ogg", categoria: "audio", maxBytes: 5 * 1024 * 1024 },
  opus: { mime: "audio/ogg", categoria: "audio", maxBytes: 5 * 1024 * 1024 },
  m4a: { mime: "audio/mp4", categoria: "audio", maxBytes: 5 * 1024 * 1024 },
  mp3: { mime: "audio/mpeg", categoria: "audio", maxBytes: 5 * 1024 * 1024 },
  wav: { mime: "audio/wav", categoria: "audio", maxBytes: 5 * 1024 * 1024 },
  pdf: { mime: "application/pdf", categoria: "arquivo", maxBytes: 10 * 1024 * 1024 },
  doc: { mime: "application/msword", categoria: "arquivo", maxBytes: 10 * 1024 * 1024 },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", categoria: "arquivo", maxBytes: 10 * 1024 * 1024 },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", categoria: "arquivo", maxBytes: 10 * 1024 * 1024 },
  txt: { mime: "text/plain", categoria: "arquivo", maxBytes: 5 * 1024 * 1024 },
};

export const normLoginChat = lg => String(lg || "").trim().toLowerCase();
export const ehSupervisaoChat = u => ["mestre", "gestao", "coordenador"].includes(perfilDe(u));
export const ehContaIgnoradaChat = lg => ehContaTecnicaAviso(lg);

export function idCanalValido(id) {
  return /^[a-z0-9:._-]{2,120}$/i.test(String(id || "").trim());
}

export function idMsgValido(id) {
  return /^cm-[A-Za-z0-9_-]{4,60}$/.test(String(id || "").trim());
}

export function chaveDm(loginA, loginB) {
  const a = normLoginChat(loginA);
  const b = normLoginChat(loginB);
  if (!a || !b || a === b) return "";
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function idCanalCliente(clienteId) {
  const limpo = String(clienteId || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 80);
  return limpo ? `cli:${limpo}` : "";
}

export function podeAcessarCanal(canal, u, membrosSet = new Set()) {
  if (!canal || canal.excluido || !u || !u.login) return false;
  const login = normLoginChat(u.login);
  const perfil = perfilDe(u);
  const tipo = String(canal.tipo || "");

  if (tipo === "cliente") return false;
  if (tipo === "geral") return true;

  if (tipo === "dm") {
    if (membrosSet instanceof Set && membrosSet.has(login)) return true;
    const partes = String(canal.dm_chave ?? canal.dmChave ?? "").split("|").map(normLoginChat).filter(Boolean);
    return partes.includes(login);
  }

  // Grupos por cargo: quem tem o cargo + Mestre, Gestão e Coordenadores têm acesso a todos
  if (tipo === "equipe") {
    if (ehSupervisaoChat(u)) return true;
    if (membrosSet instanceof Set && membrosSet.has(login)) return true;
    const def = GRUPOS_CARGO.find(g => g.slug === (canal.equipe_slug || canal.equipeSlug) || g.id === canal.id);
    if (!def) return false;
    return def.perfis.includes(perfil);
  }

  // Grupos personalizados: membros adicionados + Mestre, Gestão e Coordenadores
  if (tipo === "grupo") {
    if (ehSupervisaoChat(u)) return true;
    if (normLoginChat(canal.criado_por_login ?? canal.criadoPorLogin) === login) return true;
    return membrosSet instanceof Set && membrosSet.has(login);
  }

  return false;
}

export function podeEnviarNoCanal(canal, u, membrosSet = new Set()) {
  if (!podeAcessarCanal(canal, u, membrosSet)) return false;
  if (canal.arquivado) return false;
  return true;
}

export function podeGerenciarGrupo(canal, u, papelMembro = "") {
  if (!canal || canal.excluido || canal.tipo !== "grupo" || !u || !u.login) return false;
  if (ehSupervisaoChat(u)) return true;
  const login = normLoginChat(u.login);
  if (normLoginChat(canal.criado_por_login ?? canal.criadoPorLogin) === login) return true;
  return papelMembro === "admin";
}

export function podeEditarMensagem(msg, u) {
  if (!msg || msg.excluida || !u || !u.login) return false;
  return normLoginChat(msg.autor_login ?? msg.autorLogin) === normLoginChat(u.login);
}

export function podeExcluirMensagem(msg, u) {
  if (!msg || msg.excluida || !u || !u.login) return false;
  if (normLoginChat(msg.autor_login ?? msg.autorLogin) === normLoginChat(u.login)) return true;
  return ["mestre", "gestao"].includes(perfilDe(u));
}

export function validarGrupoInput(body = {}, { exigirNome = true } = {}) {
  const b = body && typeof body === "object" ? body : {};
  const nome = String(b.nome ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NOME_GRUPO);
  const descricao = String(b.descricao ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_DESC_GRUPO);
  if (exigirNome && nome.length < 2) {
    return { ok: false, code: "nome_invalido", campo: "nome", erro: "Informe um nome de grupo com pelo menos 2 caracteres." };
  }
  const membrosRaw = Array.isArray(b.membros) ? b.membros : [];
  const membros = [...new Set(membrosRaw.map(normLoginChat).filter(lg => lg && !ehContaIgnoradaChat(lg)))].slice(0, 100);
  return { ok: true, dados: { nome, descricao, membros } };
}

export function validarMensagemInput(body = {}, { usuarios = [], autorLogin = "" } = {}) {
  const b = body && typeof body === "object" ? body : {};
  const texto = String(b.texto ?? "").replace(/\r\n?/g, "\n").trim().slice(0, MAX_TEXTO_MSG);
  const anexosRaw = Array.isArray(b.anexos) ? b.anexos.slice(0, MAX_ANEXOS_MSG) : [];
  const anexos = anexosRaw
    .filter(a => a && typeof a === "object" && typeof a.chave === "string" && a.chave.startsWith("chat/"))
    .map(a => ({
      id: String(a.id || "").trim().slice(0, 40),
      chave: String(a.chave || "").trim().slice(0, 260),
      nome: String(a.nome || "arquivo").trim().slice(0, 160),
      tipo: String(a.tipo || "application/octet-stream").trim().slice(0, 100),
      categoria: ["imagem", "video", "audio", "arquivo"].includes(a.categoria) ? a.categoria : "arquivo",
      tamanho: Math.max(0, Number(a.tamanho) || 0),
      duracaoSeg: a.duracaoSeg != null && Number.isFinite(Number(a.duracaoSeg)) ? Math.max(0, Math.round(Number(a.duracaoSeg))) : null,
    }));

  if (!texto && !anexos.length) {
    return { ok: false, code: "mensagem_vazia", erro: "Escreva uma mensagem ou anexe um arquivo/áudio." };
  }
  const respostaAId = b.respostaAId && idMsgValido(b.respostaAId) ? String(b.respostaAId).trim() : null;
  const mencoes = resolverMencoes(texto, b.mencoes, usuarios, normLoginChat(autorLogin))
    .map(m => normLoginChat(typeof m === "object" ? m.login : m))
    .filter(Boolean);
  return { ok: true, dados: { texto, anexos, mencoes, respostaAId } };
}

export function validarUploadAnexoChat({ nome = "", mime = "", tamanho = 0, categoriaHint = "" } = {}) {
  const nomeLimpo = String(nome || "").trim();
  const ext = (nomeLimpo.toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || "";
  const mimeNorm = String(mime || "").toLowerCase().split(";")[0].trim();

  // Áudio gravado no navegador pode chegar como audio/webm ou audio/mp4 (.webm / .m4a / .ogg)
  if (categoriaHint === "audio" || mimeNorm.startsWith("audio/")) {
    const extAudio = ext || (mimeNorm.includes("mp4") ? "m4a" : mimeNorm.includes("ogg") ? "ogg" : "webm");
    const tipoFinal = mimeNorm.startsWith("audio/") ? mimeNorm : (extAudio === "m4a" ? "audio/mp4" : "audio/webm");
    if (!["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-m4a"].includes(tipoFinal)) {
      return { ok: false, code: "tipo_invalido", erro: "Formato de áudio não suportado." };
    }
    const maxAudio = 5 * 1024 * 1024;
    if (!(tamanho > 0) || tamanho > maxAudio) {
      return { ok: false, code: "arquivo_grande", erro: "O áudio excede o limite de 5 MB." };
    }
    return { ok: true, ext: extAudio, tipo: tipoFinal, categoria: "audio" };
  }

  const def = ANEXOS_CHAT_MIME[ext];
  if (!def) {
    return { ok: false, code: "tipo_invalido", erro: "Tipo de arquivo não permitido no chat." };
  }
  if (!(tamanho > 0) || tamanho > def.maxBytes) {
    return { ok: false, code: "arquivo_grande", erro: `Arquivo acima do limite (${Math.round(def.maxBytes / 1048576)} MB).` };
  }
  return { ok: true, ext, tipo: def.mime, categoria: def.categoria };
}

export function resumirPreviewMensagem(texto = "", anexos = []) {
  const t = String(texto || "").replace(/\s+/g, " ").trim();
  if (t) return t.length > 90 ? t.slice(0, 89).trimEnd() + "…" : t;
  const primeiro = Array.isArray(anexos) ? anexos[0] : null;
  if (!primeiro) return "";
  if (primeiro.categoria === "audio") return "🎙️ Mensagem de áudio";
  if (primeiro.categoria === "imagem") return anexos.length > 1 ? `📷 ${anexos.length} imagens` : "📷 Imagem";
  if (primeiro.categoria === "video") return "🎬 Vídeo";
  return `📎 ${primeiro.nome || "Arquivo"}`;
}

export function serializarCanal(row, { naoLidas = 0, mencoesNaoLidas = 0, silenciado = false, outroUsuario = null, totalMembros = null } = {}) {
  if (!row) return null;
  return {
    id: row.id,
    tipo: row.tipo,
    nome: row.tipo === "dm" && outroUsuario ? (outroUsuario.nome || outroUsuario.login) : row.nome,
    descricao: row.descricao || "",
    equipeSlug: row.equipe_slug || "",
    clienteId: row.cliente_id || "",
    dmChave: row.dm_chave || "",
    outroLogin: outroUsuario?.login || "",
    outroFuncao: outroUsuario?.funcao || "",
    privado: Boolean(row.privado),
    arquivado: Boolean(row.arquivado),
    criadoPorLogin: row.criado_por_login || "",
    criadoPorNome: row.criado_por_nome || "",
    ultimaMsgEm: row.ultima_msg_em ? new Date(row.ultima_msg_em).toISOString() : null,
    ultimaMsgPreview: row.ultima_msg_preview || "",
    ultimaMsgAutor: row.ultima_msg_autor || "",
    naoLidas: Number(naoLidas) || 0,
    mencoesNaoLidas: Number(mencoesNaoLidas) || 0,
    silenciado: Boolean(silenciado),
    totalMembros: totalMembros == null ? null : Number(totalMembros),
  };
}

export function serializarMensagem(row, { respostaResumo = null } = {}) {
  if (!row) return null;
  const excluida = Boolean(row.excluida);
  return {
    id: row.id,
    canalId: row.canal_id,
    autorLogin: row.autor_login,
    autorNome: row.autor_nome || row.autor_login,
    texto: excluida ? "" : (row.texto || ""),
    mencoes: excluida ? [] : (Array.isArray(row.mencoes) ? row.mencoes : []),
    anexos: excluida ? [] : (Array.isArray(row.anexos) ? row.anexos : []),
    reacoes: excluida ? {} : normalizarReacoes(row.reacoes),
    respostaAId: row.resposta_a_id || null,
    resposta: respostaResumo,
    editadaEm: row.editada_em ? new Date(row.editada_em).toISOString() : null,
    excluida,
    criadoEm: row.criado_em ? new Date(row.criado_em).toISOString() : null,
  };
}

export { alternarReacao, normalizarReacoes };
