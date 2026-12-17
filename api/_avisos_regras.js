// Regras puras, validações, segmentação de público e serialização de Avisos (sem dependência de banco).
import { PERFIS, perfilDe } from "./_modules.js";

export const PUBLICO_TIPOS = ["todos", "perfil", "pessoa"];
export const PERFIS_AVISO = Object.keys(PERFIS);
export const ORIGENS_AVISO = ["manual", "carteira", "contratos", "agenda", "reclamacoes", "pendencias", "tarefas", "kanban", "suporte", "chat"];

const ID_AVISO_RE = /^[A-Za-z0-9_.-]{1,120}$/;
const DATA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_TITULO = 160;
const MAX_TEXTO = 4000;
const MAX_ACAO_ROTULO = 60;
const MAX_ACAO_URL = 300;
const MAX_ALVOS = 100;

export function ehContaTecnicaAviso(login) {
  return String(login || "").trim().toLowerCase() === "equipe.inteligentte";
}

export function idAvisoValido(id) {
  const s = String(id || "");
  return ID_AVISO_RE.test(s) && s !== "." && s !== "..";
}

export function dataRealValidaAviso(iso) {
  const m = DATA_RE.exec(String(iso || "").trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function normalizarUrlAcao(raw) {
  const s = String(raw || "").trim();
  if (!s) return { ok: true, url: "" };
  if (s.length > MAX_ACAO_URL) {
    return { ok: false, erro: "O link de destino é longo demais." };
  }
  if (!s.startsWith("/") || s.startsWith("//") || /[\s<>"'`\\]/.test(s)) {
    return { ok: false, erro: "Use apenas caminhos internos da Central (ex.: /app?m=administrativo#contratos)." };
  }
  return { ok: true, url: s };
}

function limparTexto(raw, max, preservarLinhas = false) {
  let s = String(raw ?? "");
  if (preservarLinhas) {
    s = s.replace(/\r\n?/g, "\n").trim();
  } else {
    s = s.replace(/\s+/g, " ").trim();
  }
  return s.slice(0, max);
}

function extrairListaAlvo(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    const t = raw.trim();
    if (!t) return [];
    if (t.startsWith("[")) {
      try {
        const parsed = JSON.parse(t);
        if (Array.isArray(parsed)) return parsed;
      } catch {}
    }
    return t.split(",").map(x => x.trim()).filter(Boolean);
  }
  return [];
}

export function normalizarAlvoPublico(publicoTipo, alvoBruto, usuarios = []) {
  if (publicoTipo === "todos") return [];
  const itens = extrairListaAlvo(alvoBruto).slice(0, MAX_ALVOS);
  const vistos = new Set();
  const out = [];

  if (publicoTipo === "perfil") {
    for (const item of itens) {
      const chave = String(item || "").trim().toLowerCase();
      if (!PERFIS[chave] || vistos.has(chave)) continue;
      vistos.add(chave);
      out.push(chave);
    }
    return out;
  }

  if (publicoTipo === "pessoa") {
    const mapaUsuarios = usuarios.length
      ? new Set(
          usuarios
            .map(u => String(u?.login || "").trim().toLowerCase())
            .filter(lg => lg && !ehContaTecnicaAviso(lg))
        )
      : null;

    for (const item of itens) {
      const login = String(item && typeof item === "object" ? item.login : item || "")
        .trim()
        .toLowerCase();
      if (!login || ehContaTecnicaAviso(login) || vistos.has(login)) continue;
      if (mapaUsuarios && !mapaUsuarios.has(login)) continue;
      vistos.add(login);
      out.push(login);
    }
    return out;
  }

  return [];
}

export function validarAvisoInput(body = {}, { hoje = "", usuarios = [] } = {}) {
  const titulo = limparTexto(body.titulo, MAX_TITULO, false);
  if (!titulo) {
    return { ok: false, code: "titulo_obrigatorio", campo: "titulo", erro: "Informe o título do aviso." };
  }

  const texto = limparTexto(body.texto, MAX_TEXTO, true);
  if (!texto) {
    return { ok: false, code: "texto_obrigatorio", campo: "texto", erro: "Escreva a mensagem do aviso." };
  }

  const publicoTipo = String(body.publicoTipo ?? body.publico_tipo ?? "todos").trim().toLowerCase();
  if (!PUBLICO_TIPOS.includes(publicoTipo)) {
    return { ok: false, code: "publico_invalido", campo: "publicoTipo", erro: "Escolha o público do aviso (todos, perfil ou pessoa)." };
  }

  const publicoAlvo = normalizarAlvoPublico(publicoTipo, body.publicoAlvo ?? body.publico_alvo, usuarios);
  if (publicoTipo === "perfil" && !publicoAlvo.length) {
    return { ok: false, code: "alvo_obrigatorio", campo: "publicoAlvo", erro: "Selecione pelo menos um perfil." };
  }
  if (publicoTipo === "pessoa" && !publicoAlvo.length) {
    return { ok: false, code: "alvo_obrigatorio", campo: "publicoAlvo", erro: "Selecione pelo menos uma pessoa ativa." };
  }

  const dataInicioRaw = String(body.dataInicio ?? body.data_inicio ?? hoje ?? "").trim();
  if (!dataRealValidaAviso(dataInicioRaw)) {
    return { ok: false, code: "data_inicio_invalida", campo: "dataInicio", erro: "Informe uma data de início válida." };
  }

  const dataFimRaw = String(body.dataFim ?? body.data_fim ?? "").trim();
  let dataFim = null;
  if (dataFimRaw) {
    if (!dataRealValidaAviso(dataFimRaw)) {
      return { ok: false, code: "data_fim_invalida", campo: "dataFim", erro: "Informe uma data final válida ou deixe em branco." };
    }
    if (dataFimRaw < dataInicioRaw) {
      return { ok: false, code: "periodo_invalido", campo: "dataFim", erro: "A data final não pode ser anterior à data de início." };
    }
    dataFim = dataFimRaw;
  }

  const urlCheck = normalizarUrlAcao(body.acaoUrl ?? body.acao_url);
  if (!urlCheck.ok) {
    return { ok: false, code: "acao_url_invalida", campo: "acaoUrl", erro: urlCheck.erro };
  }
  const acaoRotulo = urlCheck.url
    ? limparTexto(body.acaoRotulo ?? body.acao_rotulo, MAX_ACAO_ROTULO, false) || "Abrir"
    : "";

  const origemRaw = String(body.origem || "manual").trim().toLowerCase();
  const origem = ORIGENS_AVISO.includes(origemRaw) ? origemRaw : "manual";
  const exigePopup = body.exigePopup === undefined && body.exige_popup === undefined
    ? true
    : Boolean(body.exigePopup ?? body.exige_popup);

  return {
    ok: true,
    dados: {
      titulo,
      texto,
      publicoTipo,
      publicoAlvo,
      dataInicio: dataInicioRaw,
      dataFim,
      exigePopup,
      origem,
      acaoRotulo,
      acaoUrl: urlCheck.url,
      reiniciarLeituras: Boolean(body.reiniciarLeituras),
    },
  };
}

function extrairDataIso(v) {
  if (!v) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

export function statusAviso(aviso, hoje) {
  if (!aviso) return "encerrado";
  if (aviso.excluido) return "excluido";
  if (aviso.ativo === false) return "encerrado";
  const ini = extrairDataIso(aviso.dataInicio ?? aviso.data_inicio);
  const fim = extrairDataIso(aviso.dataFim ?? aviso.data_fim);
  if (ini && hoje && ini > hoje) return "agendado";
  if (fim && hoje && fim < hoje) return "encerrado";
  return "vigente";
}

export function avisoEstaVigente(aviso, hoje) {
  return statusAviso(aviso, hoje) === "vigente";
}

export function avisoAplicaAoUsuario(aviso, usuario) {
  if (!aviso || !usuario || !usuario.login) return false;
  const login = String(usuario.login).trim().toLowerCase();
  if (!login || ehContaTecnicaAviso(login)) return false;

  const tipo = String(aviso.publicoTipo ?? aviso.publico_tipo ?? "todos").trim().toLowerCase();
  const alvo = extrairListaAlvo(aviso.publicoAlvo ?? aviso.publico_alvo).map(x => String(x || "").trim().toLowerCase());

  if (tipo === "todos") return true;
  if (tipo === "perfil") {
    const p = perfilDe(usuario);
    return Boolean(p && alvo.includes(p));
  }
  if (tipo === "pessoa") {
    return alvo.includes(login);
  }
  return false;
}

export function destinatariosDoAviso(aviso, usuariosAtivos = []) {
  return (usuariosAtivos || [])
    .filter(u => u && u.login && !ehContaTecnicaAviso(u.login) && avisoAplicaAoUsuario(aviso, u))
    .map(u => ({
      login: String(u.login).trim().toLowerCase(),
      nome: u.nome || u.login,
      funcao: perfilDe(u) || "",
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function resumirLeiturasAviso(aviso, usuariosAtivos = [], leituras = []) {
  const dests = destinatariosDoAviso(aviso, usuariosAtivos);
  const mapaDest = new Map(dests.map(d => [d.login, d]));
  const mapaLidos = new Map();

  for (const l of leituras || []) {
    const lg = String(l.usuarioLogin ?? l.usuario_login ?? "").trim().toLowerCase();
    if (!lg || ehContaTecnicaAviso(lg)) continue;
    const dest = mapaDest.get(lg);
    mapaLidos.set(lg, {
      login: lg,
      nome: dest?.nome || l.usuarioNome || l.usuario_nome || lg,
      funcao: dest?.funcao || "",
      lidoEm: l.lidoEm ?? l.lido_em ?? null,
    });
  }

  const lidos = [...mapaLidos.values()].sort((a, b) => String(b.lidoEm || "").localeCompare(String(a.lidoEm || "")));
  const pendentes = dests.filter(d => !mapaLidos.has(d.login));
  const totalDestinatarios = lidos.length + pendentes.length;
  const totalLidos = lidos.length;
  const totalPendentes = pendentes.length;
  const pctLido = totalDestinatarios > 0 ? Math.round((totalLidos / totalDestinatarios) * 100) : 100;

  return { totalDestinatarios, totalLidos, totalPendentes, pctLido, lidos, pendentes };
}

export function descreverPublicoAviso(aviso, mapaUsuarios = {}) {
  const tipo = String(aviso?.publicoTipo ?? aviso?.publico_tipo ?? "todos").trim().toLowerCase();
  const alvo = extrairListaAlvo(aviso?.publicoAlvo ?? aviso?.publico_alvo);

  if (tipo === "todos") return "Todos da equipe";
  if (tipo === "perfil") {
    const nomes = alvo.map(k => PERFIS[k] || k);
    return nomes.length ? `Perfil: ${nomes.join(", ")}` : "Por perfil";
  }
  if (tipo === "pessoa") {
    if (!alvo.length) return "Por pessoa";
    if (alvo.length === 1) {
      const lg = String(alvo[0]).toLowerCase();
      return `Pessoa: ${mapaUsuarios[lg] || alvo[0]}`;
    }
    if (alvo.length <= 2) {
      return `Pessoas: ${alvo.map(lg => mapaUsuarios[String(lg).toLowerCase()] || lg).join(", ")}`;
    }
    return `${alvo.length} pessoas selecionadas`;
  }
  return "Todos da equipe";
}

export function serializarAvisoGestao(row, { hoje = "", usuarios = [], leituras = [] } = {}) {
  const dataInicio = extrairDataIso(row.data_inicio ?? row.dataInicio);
  const dataFim = extrairDataIso(row.data_fim ?? row.dataFim) || null;
  const publicoTipo = String(row.publico_tipo ?? row.publicoTipo ?? "todos");
  const publicoAlvo = extrairListaAlvo(row.publico_alvo ?? row.publicoAlvo);
  const mapaUsuarios = Object.fromEntries(
    (usuarios || []).map(u => [String(u.login || "").toLowerCase(), u.nome || u.login])
  );
  const resumoLeituras = resumirLeiturasAviso({ publicoTipo, publicoAlvo }, usuarios, leituras);

  return {
    id: row.id,
    titulo: row.titulo,
    texto: row.texto,
    publicoTipo,
    publicoAlvo,
    publicoResumo: descreverPublicoAviso({ publicoTipo, publicoAlvo }, mapaUsuarios),
    dataInicio,
    dataFim,
    exigePopup: row.exige_popup !== undefined ? Boolean(row.exige_popup) : Boolean(row.exigePopup ?? true),
    origem: row.origem || "manual",
    acaoRotulo: row.acao_rotulo ?? row.acaoRotulo ?? "",
    acaoUrl: row.acao_url ?? row.acaoUrl ?? "",
    ativo: row.ativo !== false,
    status: statusAviso({ ativo: row.ativo, excluido: row.excluido, dataInicio, dataFim }, hoje),
    criadoPor: {
      login: row.criado_por_login ?? row.criadoPor?.login ?? "",
      nome: row.criado_por_nome ?? row.criadoPor?.nome ?? "",
    },
    atualizadoPor: {
      login: row.atualizado_por_login ?? row.atualizadoPor?.login ?? "",
      nome: row.atualizado_por_nome ?? row.atualizadoPor?.nome ?? "",
    },
    criadoEm: row.criado_em ?? row.criadoEm ?? null,
    atualizadoEm: row.atualizado_em ?? row.atualizadoEm ?? null,
    totalDestinatarios: resumoLeituras.totalDestinatarios,
    totalLidos: resumoLeituras.totalLidos,
    totalPendentes: resumoLeituras.totalPendentes,
    pctLido: resumoLeituras.pctLido,
  };
}

export function serializarAvisoFeed(row, { lidoEm = null } = {}) {
  const dataInicio = extrairDataIso(row.data_inicio ?? row.dataInicio);
  const dataFim = extrairDataIso(row.data_fim ?? row.dataFim) || null;
  return {
    id: row.id,
    titulo: row.titulo,
    texto: row.texto,
    publicoTipo: String(row.publico_tipo ?? row.publicoTipo ?? "todos"),
    dataInicio,
    dataFim,
    exigePopup: row.exige_popup !== undefined ? Boolean(row.exige_popup) : Boolean(row.exigePopup ?? true),
    origem: row.origem || "manual",
    acaoRotulo: row.acao_rotulo ?? row.acaoRotulo ?? "",
    acaoUrl: row.acao_url ?? row.acaoUrl ?? "",
    criadoPor: {
      login: row.criado_por_login ?? row.criadoPor?.login ?? "",
      nome: row.criado_por_nome ?? row.criadoPor?.nome ?? "",
    },
    criadoEm: row.criado_em ?? row.criadoEm ?? null,
    lido: Boolean(lidoEm),
    lidoEm,
  };
}
