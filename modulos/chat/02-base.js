// Estado global, utilitários, SSE em tempo real e notificações do Chat Interno.
const CHAT_EMOJIS_RAPIDOS = [
  "🔥", "👏", "❤️", "😍", "🤩", "💯", "🙌", "🚀",
  "✨", "🎨", "👌", "💪", "😂", "🎉", "👑", "⚡",
];

const CHAT_PERFIS_LABEL = {
  mestre: "Mestre",
  gestao: "Gestão",
  coordenador: "Coordenação",
  atendimento: "Atendimento",
  social: "Social media",
  diretor_arte: "Direção de arte",
  financeiro: "Financeiro",
  personalizado: "Equipe",
};

const chatEsc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

const chatIniciais = nome => String(nome || "?").trim().split(/\s+/).slice(0, 2).map(p => p[0] || "").join("").toUpperCase() || "?";

function chatAvatarHtml(avatar, nome, cls = "qzc-msg-av") {
  if (avatar && /^data:image\//.test(avatar)) {
    return `<span class="${cls}"><img src="${chatEsc(avatar)}" alt="${chatEsc(nome || "")}"></span>`;
  }
  return `<span class="${cls}">${chatEsc(chatIniciais(nome))}</span>`;
}

function chatHoraBr(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

function chatDiaChave(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
}

function chatDiaRotulo(iso) {
  const chave = chatDiaChave(iso);
  if (!chave) return "";
  const hoje = chatDiaChave(new Date().toISOString());
  const ontem = chatDiaChave(new Date(Date.now() - 86400000).toISOString());
  if (chave === hoje) return "Hoje";
  if (chave === ontem) return "Ontem";
  return chave;
}

function chatFmtBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1048576).toFixed(1)} MB`;
}

function chatFmtDuracao(seg) {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

async function chatApiGet(acao, params = {}) {
  const qs = new URLSearchParams({ r: `chat/${acao}`, ...params });
  const r = await fetch(`/api/m?${qs.toString()}`, { credentials: "same-origin" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.msg || d.erro || "Erro ao carregar chat."), { status: r.status, data: d });
  return d;
}

async function chatApiPost(acao, body = {}) {
  const r = await fetch(`/api/m?r=${encodeURIComponent(`chat/${acao}`)}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.msg || d.erro || "Erro ao enviar ação."), { status: r.status, data: d });
  return d;
}

const CHAT_ST = {
  iniciado: false,
  eu: null,
  canais: [],
  equipe: [],
  onlineSet: new Set(),
  canalAtualId: "",
  mensagens: {},     // canalId -> Array<msg>
  temMais: {},       // canalId -> boolean
  carregandoMsgs: false,
  membrosCache: {},  // canalId -> { podeGerenciar, membros }
  digitando: {},     // canalId -> Map<login, { nome, exp }>
  aberto: false,
  larguraPx: 0,      // 0 = largura padrão ampla; salvo em localStorage ao arrastar
  mobileChat: false,
  painel: "",        // "" | "usuarios" | "membros" | "busca"
  painelFechadoManual: false,
  modal: "",         // "" | "novo-grupo" | "nova-dm"
  replyTo: null,     // { id, autorNome, preview }
  editandoId: "",
  anexosPendentes: [],
  enviando: false,
  filtroSidebar: "",
  filtroUsuarios: "",
  colapsados: {},
  sse: null,
  sseConectado: false,
  sseRetryMs: 2000,
  sseTimer: null,
  pollTimer: null,
  totalNaoLidas: 0,
  totalDiretas: 0,
  somAtivo: true,
};

try {
  CHAT_ST.somAtivo = localStorage.getItem("qz-chat-som") !== "0";
  const wSalva = Number(localStorage.getItem("qz-chat-width") || 0);
  if (Number.isFinite(wSalva) && wSalva >= 640) CHAT_ST.larguraPx = Math.round(wSalva);
} catch {}

function chatTocarSom() {
  if (!CHAT_ST.somAtivo) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.17);
  } catch {}
}

function chatRecalcularTotais() {
  let total = 0;
  let diretas = 0;
  for (const c of CHAT_ST.canais) {
    if (c.silenciado) continue;
    total += Number(c.naoLidas) || 0;
    diretas += c.tipo === "dm" ? (Number(c.naoLidas) || 0) : (Number(c.mencoesNaoLidas) || 0);
  }
  CHAT_ST.totalNaoLidas = total;
  CHAT_ST.totalDiretas = diretas;
  chatPintarBotaoHeader();
}

function chatPintarBotaoHeader() {
  const btn = document.getElementById("qzChatBtn");
  const badge = document.getElementById("qzChatBadge");
  if (!btn || !badge) return;
  const total = Number(CHAT_ST.totalNaoLidas) || 0;
  const diretas = Number(CHAT_ST.totalDiretas) || 0;
  if (total > 0) {
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.hidden = false;
    badge.classList.toggle("is-direct", diretas > 0);
    btn.classList.toggle("has-direct", diretas > 0);
    btn.classList.toggle("has-unread", diretas === 0);
    btn.title = `Chat interno (${total} não lida${total === 1 ? "" : "s"}) · Alt+C`;
  } else {
    badge.textContent = "0";
    badge.hidden = true;
    badge.classList.remove("is-direct");
    btn.classList.remove("has-direct", "has-unread");
    btn.title = "Chat interno · Alt+C";
  }
}

let chatToastTimer = null;
function chatMostrarToast(ev) {
  const prev = document.getElementById("qzChatToast");
  if (prev) prev.remove();
  if (chatToastTimer) clearTimeout(chatToastTimer);

  const el = document.createElement("div");
  el.id = "qzChatToast";
  el.className = "qzc-toast";
  el.setAttribute("role", "status");
  const titulo = ev.canalTipo === "dm"
    ? `💬 ${ev.mensagem?.autorNome || "Mensagem direta"}`
    : `💬 #${ev.canalNome || "Chat"} · ${ev.mensagem?.autorNome || ""}`;
  const corpoTxt = ev.mensagem?.texto || (ev.mensagem?.anexos?.length ? "Enviou um anexo/áudio" : "");
  el.innerHTML = `
    <div class="qzc-toast-h"><span>${chatEsc(titulo)}</span><span style="font-size:11px;color:var(--ink2)">Abrir →</span></div>
    <div class="qzc-toast-b">${chatEsc(corpoTxt)}</div>
  `;
  el.addEventListener("click", () => {
    el.remove();
    if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId });
  });
  document.body.appendChild(el);
  chatToastTimer = setTimeout(() => el.remove(), 6000);
}

function chatObterCanal(canalId) {
  return CHAT_ST.canais.find(c => c.id === canalId) || null;
}

function chatAvatarPorLogin(login) {
  const lg = String(login || "").toLowerCase();
  const p = CHAT_ST.equipe.find(x => x.login === lg);
  return p?.avatar || null;
}

async function chatAtualizarResumo() {
  try {
    const d = await chatApiGet("resumo");
    CHAT_ST.totalNaoLidas = Number(d.totalNaoLidas) || 0;
    CHAT_ST.totalDiretas = Number(d.totalDiretas) || 0;
    if (Array.isArray(d.online)) CHAT_ST.onlineSet = new Set(d.online);
    chatPintarBotaoHeader();
  } catch {}
}

async function chatCarregarCanais({ preservarAtual = true } = {}) {
  const d = await chatApiGet("canais");
  CHAT_ST.canais = Array.isArray(d.canais) ? d.canais : [];
  CHAT_ST.equipe = Array.isArray(d.equipe) ? d.equipe : [];
  CHAT_ST.onlineSet = new Set(Array.isArray(d.online) ? d.online : []);
  if (d.eu) CHAT_ST.eu = d.eu;

  if (!preservarAtual || !CHAT_ST.canalAtualId || !chatObterCanal(CHAT_ST.canalAtualId)) {
    let salvo = "";
    try { salvo = sessionStorage.getItem("qz-chat-canal") || ""; } catch {}
    if (salvo && chatObterCanal(salvo)) {
      CHAT_ST.canalAtualId = salvo;
    } else {
      CHAT_ST.canalAtualId = chatObterCanal("geral")?.id || CHAT_ST.canais[0]?.id || "";
    }
  }
  chatRecalcularTotais();
  if (CHAT_ST.aberto) chatRenderizarTudo();
}

function chatConectarSse() {
  if (typeof EventSource === "undefined" || CHAT_ST.sse) return;
  try {
    const es = new EventSource("/api/chat/stream");
    CHAT_ST.sse = es;

    es.addEventListener("hello", ev => {
      CHAT_ST.sseConectado = true;
      CHAT_ST.sseRetryMs = 2000;
      try {
        const d = JSON.parse(ev.data || "{}");
        if (Array.isArray(d.online)) CHAT_ST.onlineSet = new Set(d.online);
      } catch {}
      if (CHAT_ST.aberto) {
        chatRenderizarSidebar();
        chatRenderizarHeader();
        if (CHAT_ST.painel === "usuarios" || CHAT_ST.painel === "membros") chatRenderizarPainelLateral();
      }
    });

    es.addEventListener("presenca", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        if (Array.isArray(d.onlineLista)) CHAT_ST.onlineSet = new Set(d.onlineLista);
        else if (d.login) {
          if (d.online) CHAT_ST.onlineSet.add(d.login);
          else CHAT_ST.onlineSet.delete(d.login);
        }
        if (CHAT_ST.aberto) {
          chatRenderizarSidebar();
          chatRenderizarHeader();
          if (CHAT_ST.painel === "usuarios" || CHAT_ST.painel === "membros") chatRenderizarPainelLateral();
        }
      } catch {}
    });

    es.addEventListener("mensagem", ev => {
      try { chatTratarNovaMensagemSse(JSON.parse(ev.data || "{}")); } catch {}
    });

    es.addEventListener("mensagem_editada", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        const lista = CHAT_ST.mensagens[d.canalId];
        if (lista && d.mensagem) {
          const idx = lista.findIndex(m => m.id === d.mensagem.id);
          if (idx >= 0) lista[idx] = { ...lista[idx], ...d.mensagem };
          if (CHAT_ST.aberto && CHAT_ST.canalAtualId === d.canalId) chatRenderizarMensagens();
        }
      } catch {}
    });

    es.addEventListener("mensagem_excluida", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        const lista = CHAT_ST.mensagens[d.canalId];
        if (lista) {
          const idx = lista.findIndex(m => m.id === d.id);
          if (idx >= 0) lista[idx] = { ...lista[idx], excluida: true, texto: "", anexos: [], reacoes: {} };
          if (CHAT_ST.aberto && CHAT_ST.canalAtualId === d.canalId) chatRenderizarMensagens();
        }
      } catch {}
    });

    es.addEventListener("mensagem_reacao", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        const lista = CHAT_ST.mensagens[d.canalId];
        if (lista) {
          const msg = lista.find(m => m.id === d.id);
          if (msg) {
            msg.reacoes = d.reacoes || {};
            if (CHAT_ST.aberto && CHAT_ST.canalAtualId === d.canalId) chatRenderizarMensagens();
          }
        }
      } catch {}
    });

    es.addEventListener("digitando", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        if (!d.canalId || !d.login || d.login === CHAT_ST.eu?.login) return;
        if (!CHAT_ST.digitando[d.canalId]) CHAT_ST.digitando[d.canalId] = new Map();
        CHAT_ST.digitando[d.canalId].set(d.login, { nome: d.nome || d.login, exp: Date.now() + 4000 });
        if (CHAT_ST.aberto && CHAT_ST.canalAtualId === d.canalId) chatRenderizarTyping();
        setTimeout(() => {
          const mp = CHAT_ST.digitando[d.canalId];
          if (!mp) return;
          const item = mp.get(d.login);
          if (item && item.exp <= Date.now()) {
            mp.delete(d.login);
            if (CHAT_ST.aberto && CHAT_ST.canalAtualId === d.canalId) chatRenderizarTyping();
          }
        }, 4100);
      } catch {}
    });

    es.addEventListener("canal_atualizado", () => {
      if (CHAT_ST.aberto) chatCarregarCanais({ preservarAtual: true }).catch(() => {});
      else chatAtualizarResumo().catch(() => {});
    });

    es.addEventListener("canal_excluido", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        CHAT_ST.canais = CHAT_ST.canais.filter(c => c.id !== d.canalId);
        if (CHAT_ST.canalAtualId === d.canalId) CHAT_ST.canalAtualId = "geral";
        chatRecalcularTotais();
        if (CHAT_ST.aberto) chatRenderizarTudo();
      } catch {}
    });

    es.addEventListener("lido", ev => {
      try {
        const d = JSON.parse(ev.data || "{}");
        const c = chatObterCanal(d.canalId);
        if (c) { c.naoLidas = 0; c.mencoesNaoLidas = 0; chatRecalcularTotais(); }
        if (CHAT_ST.aberto) chatRenderizarSidebar();
      } catch {}
    });

    es.onerror = () => {
      CHAT_ST.sseConectado = false;
      try { es.close(); } catch {}
      CHAT_ST.sse = null;
      if (CHAT_ST.aberto) chatRenderizarSidebar();
      const delay = CHAT_ST.sseRetryMs;
      CHAT_ST.sseRetryMs = Math.min(20000, Math.round(delay * 1.6));
      clearTimeout(CHAT_ST.sseTimer);
      CHAT_ST.sseTimer = setTimeout(() => {
        if (!document.hidden) chatConectarSse();
      }, delay);
    };
  } catch {}
}

function chatTratarNovaMensagemSse(ev) {
  const msg = ev.mensagem;
  if (!msg || !ev.canalId) return;
  const minha = msg.autorLogin === CHAT_ST.eu?.login;

  // Insere na lista local se carregada
  if (Array.isArray(CHAT_ST.mensagens[ev.canalId])) {
    if (!CHAT_ST.mensagens[ev.canalId].some(m => m.id === msg.id)) {
      CHAT_ST.mensagens[ev.canalId].push(msg);
    }
  }

  let canal = chatObterCanal(ev.canalId);
  if (!canal) {
    if (CHAT_ST.aberto) chatCarregarCanais({ preservarAtual: true }).catch(() => {});
    else chatAtualizarResumo().catch(() => {});
  } else {
    canal.ultimaMsgEm = msg.criadoEm;
    canal.ultimaMsgAutor = msg.autorNome;
    canal.ultimaMsgPreview = msg.texto || (msg.anexos?.length ? "Anexo" : "");
    const visualizandoAgora = CHAT_ST.aberto && !document.hidden && CHAT_ST.canalAtualId === ev.canalId;
    if (!minha) {
      if (visualizandoAgora) {
        chatApiPost("ler", { canalId: ev.canalId, ultimaMsgId: msg.id }).catch(() => {});
      } else {
        canal.naoLidas = (Number(canal.naoLidas) || 0) + 1;
        const mencionado = Array.isArray(msg.mencoes) && msg.mencoes.includes(CHAT_ST.eu?.login);
        if (mencionado) canal.mencoesNaoLidas = (Number(canal.mencoesNaoLidas) || 0) + 1;
        if (!canal.silenciado && (canal.tipo === "dm" || mencionado)) {
          chatTocarSom();
          if (!CHAT_ST.aberto) chatMostrarToast(ev);
        }
      }
    }
    chatRecalcularTotais();
  }

  // Limpa "digitando" desse autor
  const mp = CHAT_ST.digitando[ev.canalId];
  if (mp) mp.delete(msg.autorLogin);

  if (CHAT_ST.aberto) {
    chatRenderizarSidebar();
    if (CHAT_ST.canalAtualId === ev.canalId) {
      chatRenderizarMensagens({ rolarSePerto: true });
      chatRenderizarTyping();
    }
  }
}
