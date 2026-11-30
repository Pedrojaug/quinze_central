// Regras puras, validações, detecção de conflitos e helpers da Agenda (sem dependência de banco).
import { perfilDe } from "./_modules.js";

export const AG_SLOT_MIN_PADRAO = 4;
export const AG_SLOT_MAX_PADRAO = 23;
export const MAX_PARTICIPANTES = 50;

export const TIPOS_AGENDA = [
  { id: "reuniao_cliente", nome: "Reunião com cliente", cor: "#0660FF" },
  { id: "alinhamento", nome: "Alinhamento interno", cor: "#7C3AED" },
  { id: "gravacao", nome: "Gravação / Captação", cor: "#D97706" },
  { id: "viagem", nome: "Viagem / Externo", cor: "#0E8A7B" },
  { id: "bloqueio", nome: "Bloqueio de agenda", cor: "#5F6B7A" },
  { id: "outro", nome: "Outro", cor: "#1F3A5F" },
];

export const TIPO_PADRAO = "reuniao_cliente";
export const TIPOS_MAPA = Object.fromEntries(TIPOS_AGENDA.map(t => [t.id, t]));
export const TIPOS_AGENDA_IDS = TIPOS_AGENDA.map(t => t.id);

const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ID_EVENTO_RE = /^[A-Za-z0-9_.-]{1,120}$/;
const pad2 = n => String(n).padStart(2, "0");

export function normalizarChaveTexto(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function ehContaTecnica(login) {
  return String(login || "").trim().toLowerCase() === "equipe.inteligentte";
}

export function normalizarTipoAgenda(tipo) {
  const t = String(tipo || "").trim();
  return TIPOS_MAPA[t] ? t : TIPO_PADRAO;
}

export function corTipoAgenda(tipo) {
  return (TIPOS_MAPA[tipo] || TIPOS_MAPA[TIPO_PADRAO]).cor;
}

export function nomeTipoAgenda(tipo) {
  return (TIPOS_MAPA[tipo] || TIPOS_MAPA[TIPO_PADRAO]).nome;
}

export function idEventoValido(id) {
  const s = String(id || "");
  return ID_EVENTO_RE.test(s) && s !== "." && s !== "..";
}

export function agParseHora(hhmm) {
  const m = HORA_RE.exec(String(hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return { h, m: min, minutos: h * 60 + min };
}

export function dataRealValida(iso) {
  const m = DATA_RE.exec(String(iso || "").trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

// ---------- Permissões ----------
export function podeVerAgenda(u) {
  if (!u) return false;
  if (perfilDe(u) === "mestre") return true;
  return Array.isArray(u.abas) && u.abas.includes("agenda");
}

export function podeGerenciarTodosAgenda(u) {
  if (!u) return false;
  return ["mestre", "gestao", "coordenador"].includes(perfilDe(u));
}

export function podeGerenciarEvento(u, evento) {
  if (!u || !evento) return false;
  if (podeGerenciarTodosAgenda(u)) return true;
  const criador = String(evento.criado_por_login ?? evento.criadoPor?.login ?? "").trim().toLowerCase();
  const login = String(u.login || "").trim().toLowerCase();
  return Boolean(criador && login && criador === login);
}

// ---------- URLs (reunião online e feeds iCal) ----------
export function extrairUrlOnline(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = /(https?:\/\/[^\s<>"']+|(?:meet\.google\.com|meet\.jit\.si|[\w.-]*zoom\.us|teams\.microsoft\.com|whereby\.com)\/[^\s<>"']+)/i.exec(s);
  if (!m) return "";
  const limpa = m[1].replace(/[),.;!?]+$/, "");
  const comProto = /^https?:\/\//i.test(limpa) ? limpa : `https://${limpa}`;
  try {
    const u = new URL(comProto);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "";
    return u.toString().slice(0, 500);
  } catch {
    return "";
  }
}

export function validarUrlIcal(raw) {
  const s = String(raw || "").trim();
  if (!s) return { ok: true, url: "" };
  if (s.length > 2000) return { ok: false, erro: "Link iCal muito longo." };
  const normalizada = s.replace(/^webcal:\/\//i, "https://");
  let u;
  try {
    u = new URL(normalizada);
  } catch {
    return { ok: false, erro: "Informe um link válido começando com https:// ou webcal://." };
  }
  const host = u.hostname.toLowerCase();
  if (
    u.protocol !== "https:" ||
    host === "localhost" ||
    /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
    host.startsWith("[") ||
    /\.(local|internal|localhost)$/.test(host)
  ) {
    return { ok: false, erro: "O link iCal precisa ser um endereço HTTPS público válido." };
  }
  return { ok: true, url: u.toString() };
}

// ---------- Grade de horários (04h–23h com expansão automática) ----------
function extrairMinutosEvento(ev) {
  if (!ev || ev.allDay) return null;
  if (ev.start instanceof Date && !Number.isNaN(ev.start.getTime())) {
    const sH = ev.start.getHours();
    const sM = ev.start.getMinutes();
    let eH = sH;
    let eM = sM;
    if (ev.end instanceof Date && !Number.isNaN(ev.end.getTime())) {
      const dIni = `${ev.start.getFullYear()}-${pad2(ev.start.getMonth() + 1)}-${pad2(ev.start.getDate())}`;
      const dFim = `${ev.end.getFullYear()}-${pad2(ev.end.getMonth() + 1)}-${pad2(ev.end.getDate())}`;
      if (dFim !== dIni) {
        if (ev.end.getHours() > 0 || ev.end.getMinutes() > 0) return { sH: 0, sM: 0, eH: 24, eM: 0 };
        eH = 24;
        eM = 0;
      } else {
        eH = ev.end.getHours();
        eM = ev.end.getMinutes();
      }
    }
    return { sH, sM, eH, eM };
  }

  const hi = agParseHora(ev.horaInicio ?? ev.hora_inicio);
  if (hi) {
    const hf = agParseHora(ev.horaFim ?? ev.hora_fim);
    return { sH: hi.h, sM: hi.m, eH: hf ? hf.h : hi.h, eM: hf ? hf.m : hi.m };
  }

  const mIni = /T(\d{2}):(\d{2})/.exec(String(ev.inicio || ""));
  if (!mIni) return null;
  const sH = Number(mIni[1]);
  const sM = Number(mIni[2]);
  let eH = sH;
  let eM = sM;
  const mFim = /T(\d{2}):(\d{2})/.exec(String(ev.fim || ""));
  if (mFim) {
    const dIni = String(ev.inicio || "").slice(0, 10);
    const dFim = String(ev.fim || "").slice(0, 10);
    eH = Number(mFim[1]);
    eM = Number(mFim[2]);
    if (dIni && dFim && dFim > dIni) {
      if (eH > 0 || eM > 0) return { sH: 0, sM: 0, eH: 24, eM: 0 };
      eH = 24;
      eM = 0;
    }
  }
  return { sH, sM, eH, eM };
}

export function agSlotBounds(eventos = []) {
  let minH = AG_SLOT_MIN_PADRAO;
  let maxH = AG_SLOT_MAX_PADRAO;
  for (const ev of eventos || []) {
    const t = extrairMinutosEvento(ev);
    if (!t) continue;
    if (t.sH < minH) minH = Math.max(0, t.sH);
    const fimCeil = t.eM > 0 ? t.eH + 1 : t.eH;
    if (fimCeil > maxH) maxH = Math.min(24, fimCeil);
  }
  return { slotMinTime: `${pad2(minH)}:00:00`, slotMaxTime: `${pad2(maxH)}:00:00` };
}

export function agNormalizarFim(s, en) {
  if (!(s instanceof Date) || Number.isNaN(s.getTime())) return { fimHora: "", fimIso: "" };
  const dIni = `${s.getFullYear()}-${pad2(s.getMonth() + 1)}-${pad2(s.getDate())}`;
  const fim = en instanceof Date && !Number.isNaN(en.getTime()) && en > s ? en : new Date(s.getTime() + 30 * 60000);
  const dFim = `${fim.getFullYear()}-${pad2(fim.getMonth() + 1)}-${pad2(fim.getDate())}`;
  if (dFim !== dIni) return { fimHora: "23:59", fimIso: `${dIni}T23:59` };
  const fimHora = `${pad2(fim.getHours())}:${pad2(fim.getMinutes())}`;
  return { fimHora, fimIso: `${dIni}T${fimHora}` };
}

// ---------- Participantes e resolução de nomes legados ----------
export function resolverParticipanteLegado(nomeBruto, usuariosAtivos = []) {
  const limpo = String(nomeBruto || "").trim().slice(0, 120);
  if (!limpo) return null;
  const chave = normalizarChaveTexto(limpo);
  if (!chave) return null;

  const elegiveis = (usuariosAtivos || []).filter(u => u && u.login && !ehContaTecnica(u.login));

  // 1. Login exato
  const porLogin = elegiveis.find(u => String(u.login).trim().toLowerCase() === chave);
  if (porLogin) return { usuarioLogin: porLogin.login, nomeExibicao: porLogin.nome || porLogin.login };

  // 2. Nome completo exato (normalizado)
  const porNome = elegiveis.find(u => normalizarChaveTexto(u.nome) === chave);
  if (porNome) return { usuarioLogin: porNome.login, nomeExibicao: porNome.nome || porNome.login };

  // 3. Primeiro nome (somente se único entre usuários ativos)
  const porPrimeiro = elegiveis.filter(u => normalizarChaveTexto(u.nome).split(" ")[0] === chave);
  if (porPrimeiro.length === 1) {
    return { usuarioLogin: porPrimeiro[0].login, nomeExibicao: porPrimeiro[0].nome || porPrimeiro[0].login };
  }

  // 4. Prefixo do login antes de @ ou . (somente se único)
  const porPrefixo = elegiveis.filter(u => {
    const base = String(u.login).toLowerCase().split("@")[0];
    return base === chave || base.split(".")[0] === chave;
  });
  if (porPrefixo.length === 1) {
    return { usuarioLogin: porPrefixo[0].login, nomeExibicao: porPrefixo[0].nome || porPrefixo[0].login };
  }

  return { usuarioLogin: null, nomeExibicao: limpo };
}

export function normalizarParticipantesInput(entrada, usuariosAtivos = []) {
  if (!Array.isArray(entrada)) return [];
  const elegiveis = (usuariosAtivos || []).filter(u => u && u.login && !ehContaTecnica(u.login));
  const mapaLogin = new Map(elegiveis.map(u => [String(u.login).trim().toLowerCase(), u]));

  const vistos = new Set();
  const out = [];
  for (const item of entrada) {
    if (out.length >= MAX_PARTICIPANTES) break;
    let resolvido = null;

    if (typeof item === "string") {
      resolvido = resolverParticipanteLegado(item, elegiveis);
    } else if (item && typeof item === "object") {
      const rawLogin = String(item.usuarioLogin ?? item.usuario_login ?? item.login ?? "").trim().toLowerCase();
      const rawNome = String(item.nomeExibicao ?? item.nome_exibicao ?? item.nome ?? "").trim().slice(0, 120);
      if (rawLogin && mapaLogin.has(rawLogin)) {
        const u = mapaLogin.get(rawLogin);
        resolvido = { usuarioLogin: u.login, nomeExibicao: u.nome || u.login };
      } else if (rawNome) {
        resolvido = resolverParticipanteLegado(rawNome, elegiveis);
      } else if (rawLogin) {
        resolvido = resolverParticipanteLegado(rawLogin, elegiveis);
      }
    }

    if (!resolvido || !resolvido.nomeExibicao) continue;
    const dedupKey = resolvido.usuarioLogin
      ? `u:${resolvido.usuarioLogin.toLowerCase()}`
      : `n:${normalizarChaveTexto(resolvido.nomeExibicao)}`;
    if (vistos.has(dedupKey)) continue;
    vistos.add(dedupKey);
    out.push(resolvido);
  }
  return out;
}

// ---------- Validação de payload ----------
export function validarEventoAgenda(body = {}, usuariosAtivos = []) {
  const titulo = String(body.titulo ?? "").trim().slice(0, 200);
  if (!titulo) {
    return { ok: false, code: "dados_invalidos", campo: "titulo", erro: "Informe o assunto da reunião." };
  }

  const tipoRaw = String(body.tipo ?? "").trim();
  if (tipoRaw && !TIPOS_MAPA[tipoRaw]) {
    return { ok: false, code: "dados_invalidos", campo: "tipo", erro: "Tipo de compromisso inválido." };
  }
  const tipo = tipoRaw || TIPO_PADRAO;

  const dataDia = String(body.dataDia ?? body.data ?? "").trim();
  if (!dataRealValida(dataDia)) {
    return { ok: false, code: "dados_invalidos", campo: "dataDia", erro: "Informe uma data válida (AAAA-MM-DD)." };
  }

  const horaInicio = String(body.horaInicio ?? body.hora_inicio ?? "").trim();
  const horaFim = String(body.horaFim ?? body.hora_fim ?? "").trim();
  const pIni = agParseHora(horaInicio);
  const pFim = agParseHora(horaFim);
  if (!pIni || !pFim) {
    return { ok: false, code: "dados_invalidos", campo: "horaInicio", erro: "Informe horários válidos (ex.: 04:45)." };
  }
  if (pFim.minutos <= pIni.minutos) {
    return { ok: false, code: "dados_invalidos", campo: "horaFim", erro: "O fim precisa ser depois do início." };
  }

  const participantes = normalizarParticipantesInput(body.participantes, usuariosAtivos);
  if (!participantes.length) {
    return {
      ok: false,
      code: "dados_invalidos",
      campo: "participantes",
      erro: "Selecione pelo menos um participante para o compromisso.",
    };
  }

  const local = String(body.local ?? "").trim().slice(0, 500);
  const obs = String(body.obs ?? "").trim().slice(0, 3000);
  const clienteId = String(body.clienteId ?? body.cliente_id ?? "").trim().slice(0, 120);
  const clienteNome = String(body.clienteNome ?? body.cliente_nome ?? body.cliente ?? "").trim().slice(0, 160);
  const urlOnline = extrairUrlOnline(local);

  return {
    ok: true,
    dados: {
      titulo,
      tipo,
      dataDia,
      horaInicio,
      horaFim,
      participantes,
      local,
      urlOnline,
      obs,
      clienteId,
      clienteNome,
    },
  };
}

export function validarMovimentacaoAgenda(body = {}) {
  const id = String(body.id ?? "").trim();
  if (!idEventoValido(id)) {
    return { ok: false, code: "dados_invalidos", campo: "id", erro: "Compromisso inválido." };
  }
  const dataDia = String(body.dataDia ?? body.data ?? "").trim();
  if (!dataRealValida(dataDia)) {
    return { ok: false, code: "dados_invalidos", campo: "dataDia", erro: "Informe uma data válida (AAAA-MM-DD)." };
  }
  const horaInicio = String(body.horaInicio ?? body.hora_inicio ?? "").trim();
  const horaFim = String(body.horaFim ?? body.hora_fim ?? "").trim();
  const pIni = agParseHora(horaInicio);
  const pFim = agParseHora(horaFim);
  if (!pIni || !pFim) {
    return { ok: false, code: "dados_invalidos", campo: "horaInicio", erro: "Informe horários válidos (ex.: 08:30)." };
  }
  if (pFim.minutos <= pIni.minutos) {
    return { ok: false, code: "dados_invalidos", campo: "horaFim", erro: "O fim precisa ser depois do início." };
  }
  return { ok: true, dados: { id, dataDia, horaInicio, horaFim } };
}

// ---------- Detecção de conflitos (não bloqueante) ----------
function chaveParticipante(p) {
  const lg = String(p?.usuarioLogin ?? p?.usuario_login ?? "").trim().toLowerCase();
  if (lg) return `u:${lg}`;
  const nm = normalizarChaveTexto(p?.nomeExibicao ?? p?.nome_exibicao ?? p?.nome ?? "");
  return nm ? `n:${nm}` : "";
}

export function detectarConflitos(candidato, eventosExistentes = []) {
  if (!candidato || !dataRealValida(candidato.dataDia)) return [];
  const cIni = agParseHora(candidato.horaInicio);
  const cFim = agParseHora(candidato.horaFim);
  if (!cIni || !cFim || cFim.minutos <= cIni.minutos) return [];

  const candParts = Array.isArray(candidato.participantes) ? candidato.participantes : [];
  if (!candParts.length) return [];

  const mapaCand = new Map();
  for (const p of candParts) {
    const ch = chaveParticipante(p);
    if (ch && !mapaCand.has(ch)) {
      mapaCand.set(ch, {
        usuarioLogin: p.usuarioLogin ?? p.usuario_login ?? null,
        nomeExibicao: p.nomeExibicao ?? p.nome_exibicao ?? p.nome ?? "",
      });
    }
  }
  if (!mapaCand.size) return [];

  const conflitos = [];
  for (const ev of eventosExistentes || []) {
    if (!ev || ev.excluido) continue;
    if (candidato.id && ev.id === candidato.id) continue;
    const evDia = String(ev.dataDia ?? ev.data_dia ?? "").slice(0, 10);
    if (evDia !== candidato.dataDia) continue;

    const eIni = agParseHora(ev.horaInicio ?? ev.hora_inicio);
    const eFim = agParseHora(ev.horaFim ?? ev.hora_fim);
    if (!eIni || !eFim) continue;
    if (!(cIni.minutos < eFim.minutos && eIni.minutos < cFim.minutos)) continue;

    const evParts = Array.isArray(ev.participantes) ? ev.participantes : [];
    const jaNesteEvento = new Set();
    for (const ep of evParts) {
      const ch = chaveParticipante(ep);
      if (!ch || !mapaCand.has(ch) || jaNesteEvento.has(ch)) continue;
      jaNesteEvento.add(ch);
      conflitos.push({
        participante: mapaCand.get(ch),
        evento: {
          id: ev.id,
          titulo: ev.titulo || "",
          dataDia: evDia,
          horaInicio: ev.horaInicio ?? ev.hora_inicio,
          horaFim: ev.horaFim ?? ev.hora_fim,
          clienteNome: ev.clienteNome ?? ev.cliente_nome ?? "",
        },
      });
    }
  }
  return conflitos;
}

// ---------- Serialização ----------
export function serializarEventoAgenda(row, participantes = [], usuarioAtual = null) {
  const dataDia = String(row.data_dia || row.dataDia || "").slice(0, 10);
  const horaInicio = String(row.hora_inicio || row.horaInicio || "");
  const horaFim = String(row.hora_fim || row.horaFim || "");
  const tipo = normalizarTipoAgenda(row.tipo);
  return {
    id: row.id,
    titulo: row.titulo || "",
    tipo,
    tipoNome: nomeTipoAgenda(tipo),
    cor: corTipoAgenda(tipo),
    clienteId: row.cliente_id || "",
    clienteNome: row.cliente_nome || "",
    dataDia,
    horaInicio,
    horaFim,
    inicio: `${dataDia}T${horaInicio}`,
    fim: `${dataDia}T${horaFim}`,
    local: row.local || "",
    urlOnline: row.url_online || extrairUrlOnline(row.local),
    obs: row.obs || "",
    participantes: (participantes || []).map(p => ({
      usuarioLogin: p.usuario_login ?? p.usuarioLogin ?? null,
      nomeExibicao: p.nome_exibicao ?? p.nomeExibicao ?? "",
    })),
    criadoPor: row.criado_por_login
      ? { login: row.criado_por_login, nome: row.criado_por_nome || row.criado_por_login }
      : null,
    atualizadoPor: row.atualizado_por_login
      ? { login: row.atualizado_por_login, nome: row.atualizado_por_nome || row.atualizado_por_login }
      : null,
    criadoEm: row.criado_em || null,
    atualizadoEm: row.atualizado_em || null,
    podeEditar: podeGerenciarEvento(usuarioAtual, row),
  };
}
