// Regras puras para reações com emojis em peças e comentários individuais (Aprovação de Peças).

export const EMOJIS_REACAO = [
  "🔥", "👏", "❤️", "😍", "🤩", "💯", "🙌", "🚀",
  "✨", "🎨", "👌", "💪", "😂", "🎉", "👑", "⚡",
];

export const MAX_REACOES_POR_USUARIO = 6;

const EMOJIS_SET = new Set(EMOJIS_REACAO);
const RE_EMOJI_BASE = /\p{Extended_Pictographic}/u;
const RE_BANDEIRA = /^[\u{1F1E6}-\u{1F1FF}]{2}$/u;
const RE_KEYCAP = /^[#*0-9]\uFE0F?\u20E3$/u;
const RE_CARACTERES_PROIBIDOS = /[\s<>'"`\\A-Za-z]/;
const segmentadorGrafema = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("pt-BR", { granularity: "grapheme" })
  : null;

const normLogin = lg => String(lg || "").trim().toLowerCase();

export function emojiReacaoValido(emoji) {
  const s = String(emoji || "").trim();
  if (!s || s.length > 24) return false;
  if (EMOJIS_SET.has(s)) return true;
  if (RE_CARACTERES_PROIBIDOS.test(s)) return false;
  const ehEmoji = RE_EMOJI_BASE.test(s) || RE_BANDEIRA.test(s) || RE_KEYCAP.test(s);
  if (!ehEmoji) return false;
  if (segmentadorGrafema) {
    const grafemas = [...segmentadorGrafema.segment(s)];
    if (grafemas.length !== 1) return false;
  }
  return true;
}

export function normalizarReacoes(bruto) {
  const out = {};
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return out;
  for (const [rawEmoji, lista] of Object.entries(bruto)) {
    const emoji = String(rawEmoji || "").trim();
    if (!emojiReacaoValido(emoji) || !Array.isArray(lista)) continue;
    const vistos = new Set();
    const limpos = [];
    for (const item of lista) {
      const login = normLogin(typeof item === "string" ? item : item?.login);
      if (!login || vistos.has(login)) continue;
      vistos.add(login);
      limpos.push({
        login,
        nome: String((typeof item === "object" && item?.nome) || login).trim().slice(0, 120),
        em: typeof item === "object" && item?.em ? String(item.em) : "",
      });
    }
    if (limpos.length) out[emoji] = limpos;
  }
  return out;
}

export function alternarReacao(
  reacoesAtuais,
  emojiRaw,
  usuario,
  { agoraIso = new Date().toISOString(), maxPorUsuario = MAX_REACOES_POR_USUARIO } = {}
) {
  const emoji = String(emojiRaw || "").trim();
  if (!emojiReacaoValido(emoji)) {
    return { ok: false, code: "emoji_invalido", msg: "Escolha um emoji válido." };
  }
  const login = normLogin(usuario?.login);
  if (!login) {
    return { ok: false, code: "usuario_invalido", msg: "Usuário inválido para reagir." };
  }
  const nome = String(usuario?.nome || usuario?.login || login).trim().slice(0, 120);
  const mapa = normalizarReacoes(reacoesAtuais);
  const listaAtual = mapa[emoji] || [];
  const idx = listaAtual.findIndex(x => x.login === login);

  if (idx >= 0) {
    const restante = listaAtual.filter(x => x.login !== login);
    if (restante.length) mapa[emoji] = restante;
    else delete mapa[emoji];
    return { ok: true, acao: "removida", emoji, reacoes: mapa };
  }

  let qtdUsuario = 0;
  for (const arr of Object.values(mapa)) {
    if (arr.some(x => x.login === login)) qtdUsuario += 1;
  }
  if (qtdUsuario >= maxPorUsuario) {
    return {
      ok: false,
      code: "limite_reacoes",
      msg: `Você já usou o limite de ${maxPorUsuario} emojis diferentes neste item. Remova um para escolher outro.`,
    };
  }

  mapa[emoji] = [...listaAtual, { login, nome, em: agoraIso }];
  return { ok: true, acao: "adicionada", emoji, reacoes: mapa };
}

export function encontrarIndiceHistorico(historico, pecaId, hid) {
  const alvo = String(hid || "").trim();
  if (!alvo || !Array.isArray(historico)) return -1;
  return historico.findIndex((h, idx) => {
    const idItem = h?.id || `${pecaId}_${idx}`;
    return String(idItem) === alvo;
  });
}

export function aplicarReacaoNaPeca(
  peca,
  { emoji, hid = "", usuario, agoraIso = new Date().toISOString(), maxPorUsuario = MAX_REACOES_POR_USUARIO } = {}
) {
  if (!peca || typeof peca !== "object") {
    return { ok: false, code: "nao_encontrado", msg: "Peça não encontrada." };
  }
  const hidLimpo = String(hid || "").trim();

  if (!hidLimpo) {
    const r = alternarReacao(peca.reacoes, emoji, usuario, { agoraIso, maxPorUsuario });
    if (!r.ok) return r;
    peca.reacoes = r.reacoes;
    return { ok: true, acao: r.acao, emoji: r.emoji, hid: "", reacoes: r.reacoes };
  }

  const idx = encontrarIndiceHistorico(peca.historico, peca.id, hidLimpo);
  if (idx < 0) {
    return { ok: false, code: "comentario_nao_encontrado", msg: "Comentário não encontrado nesta peça." };
  }
  const item = peca.historico[idx];
  const r = alternarReacao(item.reacoes, emoji, usuario, { agoraIso, maxPorUsuario });
  if (!r.ok) return r;
  item.reacoes = r.reacoes;
  return { ok: true, acao: r.acao, emoji: r.emoji, hid: item.id || `${peca.id}_${idx}`, reacoes: r.reacoes };
}

export function resumirReacoes(reacoes, meuLogin = "") {
  const eu = normLogin(meuLogin);
  const mapa = normalizarReacoes(reacoes);
  const entradas = Object.entries(mapa).map(([emoji, lista], ordem) => ({
    emoji,
    total: lista.length,
    euReagi: Boolean(eu && lista.some(x => x.login === eu)),
    nomes: lista.map(x => x.nome || x.login),
    logins: lista.map(x => x.login),
    ordem,
  }));
  entradas.sort((a, b) => (b.total - a.total) || (a.ordem - b.ordem));
  return entradas.map(({ ordem, ...rest }) => rest);
}

export function assinaturaReacoes(reacoes) {
  const mapa = normalizarReacoes(reacoes);
  return Object.entries(mapa)
    .map(([emoji, lista]) => `${emoji}:${lista.map(x => x.login).sort().join(",")}`)
    .sort()
    .join("|");
}
