// Tarefas > Kanban (Tasks #9 e #10) — 01-base.js: estado compartilhado, API e helpers.
const { esc, br, brHora, mesBr } = window.QZ.fmt;
const kbUi = window.QZ.ui;
const kbApi = window.QZ.criarApi("kan");
const kbPecApi = window.QZ.criarApi("pec");

const KB_VISAO_STORAGE = "qz_kanban_visao";
const KB_VISOES_VALIDAS = ["planejamentos", "design", "designers", "etapas", "aprovacao"];

function kbParamDaUrl(chave) {
  const q = new URLSearchParams(location.search).get(chave);
  if (q) return q;
  const h = String(location.hash || "");
  const idx = h.indexOf("?");
  if (idx >= 0) return new URLSearchParams(h.slice(idx + 1)).get(chave) || "";
  return "";
}

function kbLerVisaoSalva() {
  try {
    const v = sessionStorage.getItem(KB_VISAO_STORAGE);
    if (KB_VISOES_VALIDAS.includes(v)) return v;
  } catch {}
  return "planejamentos";
}

function kbSalvarVisao(v) {
  if (!KB_VISOES_VALIDAS.includes(v)) return;
  try { sessionStorage.setItem(KB_VISAO_STORAGE, v); } catch {}
}

const kbState = {
  ctx: null,
  el: null,
  dados: null,
  mes: "",
  visao: kbLerVisaoSalva(),
  planAgrupar: "responsavel", // "responsavel" | "lista"
  planExpandidos: new Set(),
  planInitAuto: false,
  avulsasAberto: false,
  designColapsados: new Set(),
  designersFiltro: "ativas", // "ativas" | "direcao_arte" | "andamento" | "alteracao" | "todas"
  aprovacoes: { mes: "", itens: [], contadores: null, carregando: false, filtro: "em_revisao", erro: "", permissoes: null },
  aprovSlides: {},
  filtros: {
    clienteId: "",
    planejamentoId: "",
    responsavel: "",
    da: "",
    tipoMidia: "",
    prioridade: "",
    busca: "",
  },
  dragId: null,
  dragOrigem: "",
  carregando: false,
};

const KB_PRIO_META = {
  urgente: { rotulo: "Urgente", cor: "#dc2626", bg: "rgba(220,38,38,.12)", ordem: 1 },
  alta: { rotulo: "Alta", cor: "#d97706", bg: "rgba(245,158,11,.14)", ordem: 2 },
  normal: { rotulo: "Normal", cor: "#2563eb", bg: "rgba(37,99,235,.10)", ordem: 3 },
  baixa: { rotulo: "Baixa", cor: "#64748b", bg: "rgba(100,116,139,.12)", ordem: 4 },
};

const KB_STATUS_DESIGN_META = {
  para_fazer: { id: "para_fazer", rotulo: "PARA FAZER", nomeCurto: "Para fazer", cor: "#64748b", bg: "rgba(100,116,139,.14)", pillBg: "#64748b", icone: "◌", ordem: 1 },
  em_andamento: { id: "em_andamento", rotulo: "EM ANDAMENTO", nomeCurto: "Em andamento", cor: "#2563eb", bg: "rgba(37,99,235,.14)", pillBg: "#2563eb", icone: "◔", ordem: 2 },
  em_revisao: { id: "em_revisao", rotulo: "EM REVISÃO", nomeCurto: "Em revisão", cor: "#7c3aed", bg: "rgba(124,58,237,.14)", pillBg: "#7c3aed", icone: "✓", ordem: 3 },
  para_alteracao: { id: "para_alteracao", rotulo: "PARA ALTERAÇÃO", nomeCurto: "Para alteração", cor: "#dc2626", bg: "rgba(220,38,38,.14)", pillBg: "#dc2626", icone: "◉", ordem: 4 },
};

function kbTarefaProduzida(t) {
  return ["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(String(t?.coluna || ""));
}

function kbTarefaNoDesign(t) {
  return ["direcao_arte", "aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(String(t?.coluna || ""));
}

function kbStatusDesignEfetivo(t) {
  if (kbTarefaProduzida(t)) return "em_revisao";
  const raw = String(t?.statusDesign || "").toLowerCase();
  if (t?.coluna === "direcao_arte") {
    if (raw === "em_andamento") return "em_andamento";
    if (raw === "para_alteracao" || t?.emAlteracao) return "para_alteracao";
    return "para_fazer";
  }
  return KB_STATUS_DESIGN_META[raw] ? raw : "para_fazer";
}

function kbStatusDesignMeta(t) {
  return KB_STATUS_DESIGN_META[kbStatusDesignEfetivo(t)] || KB_STATUS_DESIGN_META.para_fazer;
}

const KB_CORES_CLIENTE = [
  { bg: "#0f2d52", fg: "#ffffff" },
  { bg: "#be185d", fg: "#ffffff" },
  { bg: "#7e22ce", fg: "#ffffff" },
  { bg: "#0f766e", fg: "#ffffff" },
  { bg: "#1d4ed8", fg: "#ffffff" },
  { bg: "#b45309", fg: "#ffffff" },
  { bg: "#15803d", fg: "#ffffff" },
  { bg: "#4338ca", fg: "#ffffff" },
  { bg: "#9f1239", fg: "#ffffff" },
  { bg: "#0369a1", fg: "#ffffff" },
];

const KB_MESES_UPPER = [
  "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO",
  "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO",
];

const KB_MESES_CURTO = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

function kbSeloMes(ym) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym || ""))) return "";
  const m = Number(String(ym).slice(5, 7));
  const nome = KB_MESES_CURTO[m - 1] || "";
  return nome ? `${nome}/${String(ym).slice(2, 4)}` : "";
}

function kbCorCliente(chave) {
  const s = String(chave || "").trim().toUpperCase();
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return KB_CORES_CLIENTE[h % KB_CORES_CLIENTE.length];
}

function kbPillClienteHtml(nome, extraClass = "") {
  const txtNome = String(nome || "Cliente").trim();
  const cor = kbCorCliente(txtNome);
  return `<span class="kb-cli-pill${extraClass ? " " + extraClass : ""}" style="background:${cor.bg};color:${cor.fg}" title="${esc(txtNome)}">${esc(txtNome)}</span>`;
}

function kbMontarTituloPreview(dataPeca, formato, tituloResumo) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(dataPeca || ""))
    ? `${dataPeca.slice(8, 10)}/${dataPeca.slice(5, 7)}`
    : "";
  const f = String(formato || "").trim().toUpperCase();
  const t = String(tituloResumo || "").trim().toUpperCase();
  return [d, f, t].filter(Boolean).join(" - ");
}

function kbMontarTituloPlanPreview(mesProducao, clienteNome) {
  const m = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(mesProducao || "")) ? Number(String(mesProducao).slice(5, 7)) : 0;
  const mesNome = m >= 1 && m <= 12 ? KB_MESES_UPPER[m - 1] : "";
  const cli = String(clienteNome || "").trim().toUpperCase();
  return [mesNome, cli].filter(Boolean).join(" - ");
}

function kbIniciais(nome) {
  const p = String(nome || "?").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function kbTagPessoa(prefixo, nome) {
  const s = String(nome || "").trim();
  if (!s) return "";
  const ini = kbIniciais(s).toLowerCase();
  return `${prefixo}-${ini}`;
}

// Etiqueta de produção real do designer: só aparece quando a arte foi efetivamente produzida/enviada para revisão.
function kbTagProduzidoHtml(t) {
  const prodNome = t?.produzidoPorNome || (t?.produzidoPorLogin ? kbPessoaInfo(t.produzidoPorLogin).nome : "");
  const nomeEfetivo = prodNome || (kbTarefaProduzida(t) ? (t?.diretorArteNome || "") : "");
  if (!nomeEfetivo) return "";
  const tag = kbTagPessoa("d", nomeEfetivo);
  if (!tag) return "";
  const quando = t?.produzidoEm ? ` em ${brHora(t.produzidoEm)}` : "";
  return `<span class="kb-tag-chip da da-ok" title="Produzido por ${esc(nomeEfetivo)}${esc(quando)}">✓ ${esc(tag)}</span>`;
}

function kbPessoaInfo(login, nomeFallback) {
  const eq = kbState.dados?.equipe || [];
  const u = eq.find(x => x.login === login);
  return {
    login: login || "",
    nome: u?.nome || nomeFallback || login || "",
    avatar: u?.avatar || null,
  };
}

function kbAvatarMini(login, nomeFallback, titlePrefix) {
  if (!login && !nomeFallback) return "";
  const info = kbPessoaInfo(login, nomeFallback);
  const ttl = `${titlePrefix ? titlePrefix + ": " : ""}${info.nome}`;
  if (info.avatar && /^data:image\//.test(info.avatar)) {
    return `<span class="kb-av" title="${esc(ttl)}"><img src="${esc(info.avatar)}" alt="${esc(info.nome)}"></span>`;
  }
  return `<span class="kb-av" title="${esc(ttl)}">${esc(kbIniciais(info.nome))}</span>`;
}

function kbRotuloColuna(colId) {
  return (kbState.dados?.colunas || []).find(c => c.id === colId)?.nome || colId;
}

function kbFormatarMes(ym) {
  if (!ym) return "";
  if (typeof mesBr === "function") return mesBr(ym);
  const [a, m] = String(ym).split("-");
  return `${m}/${a}`;
}

function kbDiffDias(isoA, isoB) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoA || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(isoB || ""))) return null;
  const a = Date.parse(`${isoA}T12:00:00Z`);
  const b = Date.parse(`${isoB}T12:00:00Z`);
  return Math.round((a - b) / 86400000);
}

function kbFormatarDataRelativa(iso, hora = "", hojeRef = "") {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const hoje = hojeRef || kbState.dados?.hoje || "";
  const diff = hoje ? kbDiffDias(iso, hoje) : null;
  const horaSuf = hora ? `, ${hora}` : "";
  if (diff === 0) return { texto: `Hoje${horaSuf}`, classe: "hoje", atrasado: false };
  if (diff === -1) return { texto: `Ontem${horaSuf}`, classe: "atrasado", atrasado: true };
  if (diff != null && diff < -1 && diff >= -7) {
    return { texto: `há ${Math.abs(diff)} dias${horaSuf}`, classe: "atrasado", atrasado: true };
  }
  if (diff === 1) return { texto: `Amanhã${horaSuf}`, classe: "futuro", atrasado: false };
  if (diff != null && diff < -7) {
    return { texto: `${br(iso)}${horaSuf}`, classe: "atrasado", atrasado: true };
  }
  return { texto: `${br(iso)}${horaSuf}`, classe: "futuro", atrasado: false };
}

function kbPrioHtml(prioridade, esconderNormal = false) {
  const id = KB_PRIO_META[prioridade] ? prioridade : "normal";
  if (esconderNormal && id === "normal") return "";
  const m = KB_PRIO_META[id];
  return `<span class="kb-prio-pill" style="color:${m.cor};background:${m.bg}" title="Prioridade: ${esc(m.rotulo)}">⚑ ${esc(m.rotulo)}</span>`;
}

function kbAlteracaoBadgeHtml(t) {
  const tot = Number(t?.totalAlteracoes) || ((Number(t?.totalRecusasInternas) || 0) + (Number(t?.totalRecusasCliente) || 0));
  if (!tot) return "";
  const rot = tot === 1 ? "alteração" : `${tot}ª alteração`;
  return `<span class="kb-alt-chip${t.emAlteracao ? " ativa" : ""}" title="${tot} pedido(s) de ajuste">${esc(rot)}</span>`;
}

function kbLerArquivoBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ""));
    fr.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    fr.readAsDataURL(file);
  });
}

async function kbSubirArquivoPeca(file, onProgresso) {
  try {
    const t = await kbApi.post("upload.token", { nome: file.name, tamanho: file.size });
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", t.url, true);
      Object.entries(t.headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      if (t.tipo) xhr.setRequestHeader("x-content-type", t.tipo);
      xhr.setRequestHeader("x-content-length", String(file.size));
      xhr.setRequestHeader("x-api-blob-request-id", Math.random().toString(16).slice(2) + Date.now());
      xhr.setRequestHeader("x-api-blob-request-attempt", "0");
      xhr.upload.onprogress = ev => {
        if (ev.lengthComputable && onProgresso) onProgresso(ev.loaded / ev.total);
      };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("blob_" + xhr.status)));
      xhr.onerror = () => reject(new Error("rede"));
      xhr.send(file);
    });
    return { chave: t.chave, nome: file.name };
  } catch {
    if (file.size > 3.2 * 1024 * 1024) {
      throw new Error(`Não foi possível enviar "${file.name}" diretamente. Para arquivos grandes, use um link do Google Drive.`);
    }
    const b64 = await kbLerArquivoBase64(file);
    const up = await kbApi.post("upload.arquivo", { nome: file.name, b64 });
    return { chave: up.chave, nome: up.nome || file.name };
  }
}
