// Estado compartilhado, cliente API e helpers puros do módulo Agenda.
const { esc: agEsc, br: agBr, brHora: agBrHora, somarDias: agSomarDias, copiar: agCopiar } = QZ.fmt;
const agApi = QZ.criarApi("age");

const AG_SLOT_MIN_PADRAO = 4;
const AG_SLOT_MAX_PADRAO = 23;
const AG_HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const AG_FILTRO_KEY = "qz-agenda-filtro-v2";
const AG_DIAS_CURTOS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

const agState = {
  ctx: null,
  base: null,
  eventos: [],
  periodo: { de: "", ate: "" },
  cal: null,
  loadingFC: null,
  slotMin: "04:00:00",
  slotMax: "23:00:00",
  feedsStatus: {},
  filtro: {
    somenteMeus: false,
    participante: "",
    cliente: "",
    tipo: "",
    busca: "",
  },
  editingEvent: null,
  conflitoTimer: null,
};

try {
  const salvo = JSON.parse(localStorage.getItem(AG_FILTRO_KEY) || "null");
  if (salvo && typeof salvo === "object") {
    agState.filtro.somenteMeus = Boolean(salvo.somenteMeus);
    agState.filtro.participante = String(salvo.participante || "");
    agState.filtro.tipo = String(salvo.tipo || "");
  }
} catch {}

function agSalvarFiltroLocal() {
  try {
    localStorage.setItem(AG_FILTRO_KEY, JSON.stringify({
      somenteMeus: agState.filtro.somenteMeus,
      participante: agState.filtro.participante,
      tipo: agState.filtro.tipo,
    }));
  } catch {}
}

const agPad2 = n => String(n).padStart(2, "0");
const agIsoLocal = d => `${d.getFullYear()}-${agPad2(d.getMonth() + 1)}-${agPad2(d.getDate())}`;
const agHoraDe = d => `${agPad2(d.getHours())}:${agPad2(d.getMinutes())}`;

function agNorm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function agParseHora(hhmm) {
  const m = AG_HORA_RE.exec(String(hhmm || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return { h, m: min, minutos: h * 60 + min };
}

function agNormalizarFim(s, en) {
  if (!(s instanceof Date) || Number.isNaN(s.getTime())) return { fimHora: "", fimIso: "" };
  const dIni = agIsoLocal(s);
  const fim = en instanceof Date && !Number.isNaN(en.getTime()) && en > s
    ? en
    : new Date(s.getTime() + 30 * 60000);
  if (agIsoLocal(fim) !== dIni) return { fimHora: "23:59", fimIso: `${dIni}T23:59` };
  const fimHora = agHoraDe(fim);
  return { fimHora, fimIso: `${dIni}T${fimHora}` };
}

function agExtrairMinutosEvento(ev) {
  if (!ev || ev.allDay) return null;
  if (ev.start instanceof Date && !Number.isNaN(ev.start.getTime())) {
    const sH = ev.start.getHours();
    const sM = ev.start.getMinutes();
    let eH = sH;
    let eM = sM;
    if (ev.end instanceof Date && !Number.isNaN(ev.end.getTime())) {
      if (agIsoLocal(ev.end) !== agIsoLocal(ev.start)) {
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
  const hi = agParseHora(ev.horaInicio);
  if (hi) {
    const hf = agParseHora(ev.horaFim);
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

function agSlotBounds(eventos = []) {
  let minH = AG_SLOT_MIN_PADRAO;
  let maxH = AG_SLOT_MAX_PADRAO;
  for (const ev of eventos || []) {
    const t = agExtrairMinutosEvento(ev);
    if (!t) continue;
    if (t.sH < minH) minH = Math.max(0, t.sH);
    const fimCeil = t.eM > 0 ? t.eH + 1 : t.eH;
    if (fimCeil > maxH) maxH = Math.min(24, fimCeil);
  }
  return { slotMinTime: `${agPad2(minH)}:00:00`, slotMaxTime: `${agPad2(maxH)}:00:00` };
}

function agUrlDe(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = /(https?:\/\/[^\s<>"']+|(?:meet\.google\.com|meet\.jit\.si|[\w.-]*zoom\.us|teams\.microsoft\.com|whereby\.com)\/[^\s<>"']+)/i.exec(s);
  if (!m) return "";
  const limpa = m[1].replace(/[),.;!?]+$/, "");
  return /^https?:\/\//i.test(limpa) ? limpa : `https://${limpa}`;
}

function agTipoInfo(tipoId) {
  const lista = agState.base?.tipos || [];
  return lista.find(t => t.id === tipoId) || lista[0] || { id: "reuniao_cliente", nome: "Reunião com cliente", cor: "#0660FF" };
}

function agUsuarioPorLogin(login) {
  if (!login) return null;
  const lg = String(login).toLowerCase();
  return (agState.base?.usuarios || []).find(u => u.login.toLowerCase() === lg) || null;
}

function agIniciais(nome, login) {
  if (typeof window.QZ_userInitials === "function") return window.QZ_userInitials(nome, login);
  const txt = String(nome || login || "?").trim().replace(/@.*$/, "").replace(/[._-]/g, " ");
  const p = txt.split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function agCorAvatar(seed) {
  if (typeof window.QZ_userColorPair === "function") return window.QZ_userColorPair(seed);
  return ["#0660FF", "#0049CC"];
}

function agAvatarHtml(pessoa) {
  const u = pessoa?.usuarioLogin ? agUsuarioPorLogin(pessoa.usuarioLogin) : null;
  const avatar = pessoa?.avatar || u?.avatar || null;
  const nome = pessoa?.nome || pessoa?.nomeExibicao || u?.nome || pessoa?.login || pessoa?.usuarioLogin || "?";
  const login = pessoa?.login || pessoa?.usuarioLogin || nome;
  if (avatar && /^data:image\//.test(avatar)) {
    return `<span class="ag-av" style="background:var(--muted-bg)"><img src="${agEsc(avatar)}" alt="${agEsc(nome)}"></span>`;
  }
  const [c1, c2] = agCorAvatar(login);
  return `<span class="ag-av" style="background:linear-gradient(135deg,${c1} 0%,${c2} 100%)">${agEsc(agIniciais(nome, login))}</span>`;
}

function agFmtDataLonga(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${AG_DIAS_CURTOS[dt.getDay()]}, ${agBr(iso)}`;
}

function agCarregarScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = res;
    s.onerror = () => rej(new Error("Falha ao carregar script: " + src));
    document.head.appendChild(s);
  });
}

async function agLoadFC() {
  if (!window.FullCalendar) {
    await agCarregarScript("https://cdn.jsdelivr.net/npm/fullcalendar@6.1.15/index.global.min.js");
  }
  if (!(FullCalendar.globalLocales || []).some(l => l.code === "pt-br")) {
    await agCarregarScript("https://cdn.jsdelivr.net/npm/@fullcalendar/core@6.1.15/locales/pt-br.global.min.js");
  }
  if (window.QZ_SITE) {
    if (!window.ICAL) {
      await agCarregarScript("https://cdn.jsdelivr.net/npm/ical.js@1.5.0/build/ical.min.js");
    }
    if (!FullCalendar.ICalendar && !window.__fcIcal) {
      await agCarregarScript("https://cdn.jsdelivr.net/npm/@fullcalendar/icalendar@6.1.15/index.global.min.js");
      window.__fcIcal = true;
    }
  }
}

function agDetectarConflitosLocais({ id, dataDia, horaInicio, horaFim, participantes }) {
  const cIni = agParseHora(horaInicio);
  const cFim = agParseHora(horaFim);
  if (!dataDia || !cIni || !cFim || cFim.minutos <= cIni.minutos || !participantes?.length) return [];

  const chaveDe = p => (p.usuarioLogin ? `u:${p.usuarioLogin.toLowerCase()}` : `n:${agNorm(p.nomeExibicao)}`);
  const candMap = new Map(participantes.map(p => [chaveDe(p), p]));
  const out = [];

  for (const ev of agState.eventos) {
    if (!ev || (id && ev.id === id) || ev.dataDia !== dataDia) continue;
    const eIni = agParseHora(ev.horaInicio);
    const eFim = agParseHora(ev.horaFim);
    if (!eIni || !eFim || !(cIni.minutos < eFim.minutos && eIni.minutos < cFim.minutos)) continue;
    const vistos = new Set();
    for (const ep of ev.participantes || []) {
      const ch = chaveDe(ep);
      if (!candMap.has(ch) || vistos.has(ch)) continue;
      vistos.add(ch);
      out.push({
        participante: candMap.get(ch),
        evento: { id: ev.id, titulo: ev.titulo, dataDia: ev.dataDia, horaInicio: ev.horaInicio, horaFim: ev.horaFim, clienteNome: ev.clienteNome },
      });
    }
  }
  return out;
}
