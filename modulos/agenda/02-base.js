// Estado compartilhado, cliente API e helpers puros do módulo Agenda.
const { esc: agEsc, br: agBr, brHora: agBrHora, somarDias: agSomarDias, copiar: agCopiar } = QZ.fmt;
const agApi = QZ.criarApi("age");

const AG_SLOT_MIN_PADRAO = 4;
const AG_SLOT_MAX_PADRAO = 23;
const AG_HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const AG_FILTRO_KEY = "qz-agenda-filtro-v2";
const AG_DIAS_CURTOS = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];
const AG_DIAS_SIGLA = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];

const AG_ICONS = {
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  sync: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`,
  video: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m22 8-6 4 6 4V8z"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>`,
};

function agPaletaCor(hex) {
  const raw = /^#([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  const cor = raw ? `#${raw[1].toUpperCase()}` : "#0660FF";
  const r = parseInt(cor.slice(1, 3), 16);
  const g = parseInt(cor.slice(3, 5), 16);
  const b = parseInt(cor.slice(5, 7), 16);
  const clarear = c => Math.min(255, Math.round(c + (255 - c) * 0.48));
  return {
    cor,
    bg: `rgba(${r},${g},${b},.11)`,
    bd: `rgba(${r},${g},${b},.28)`,
    bgDk: `rgba(${r},${g},${b},.22)`,
    bdDk: `rgba(${r},${g},${b},.44)`,
    txtDk: `rgb(${clarear(r)},${clarear(g)},${clarear(b)})`,
  };
}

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

function agRenderConteudoEvento(arg) {
  const ep = arg.event.extendedProps || {};
  const viewType = arg.view.type || "";
  const titulo = agEsc(arg.event.title || "Compromisso");
  const vidHtml = ep.urlOnline ? `<span class="ag-ev-tg-vid" title="Reunião online">${AG_ICONS.video}</span>` : "";

  if (viewType.startsWith("list")) {
    const parts = Array.isArray(ep.participantes) ? ep.participantes : [];
    const avs = parts.slice(0, 4).map(p => agAvatarHtml(p)).join("");
    const extra = parts.length > 4 ? `<span class="ag-ev-li-tag">+${parts.length - 4}</span>` : "";
    const cli = ep.clienteNome ? `<span class="ag-ev-li-tag">${agEsc(ep.clienteNome)}</span>` : "";
    const tipo = ep.tipoNome ? `<span class="ag-ev-li-tag">${agEsc(ep.tipoNome)}</span>` : "";
    const dono = ep.externo && ep.dono ? `<span class="ag-ev-li-tag">Externa · ${agEsc(ep.dono)}</span>` : "";
    const online = ep.urlOnline ? `<span class="ag-ev-li-online">${AG_ICONS.video}<span>Online</span></span>` : "";
    return {
      html: `<div class="ag-ev-li">
        <div class="ag-ev-li-main">
          <span class="ag-ev-li-title">${titulo}</span>
          ${cli}${tipo}${dono}${online}
        </div>
        ${avs ? `<div class="ag-ev-li-parts">${avs}${extra}</div>` : ""}
      </div>`,
    };
  }

  const curto = arg.event.start && arg.event.end && (arg.event.end - arg.event.start) <= 35 * 60000;
  if (viewType.startsWith("dayGrid") || curto) {
    const hora = ep.horaInicio || (arg.timeText ? String(arg.timeText).replace(/h$/, ":00") : "");
    return {
      html: `<div class="ag-ev-mo">
        ${hora ? `<span class="ag-ev-mo-time">${agEsc(hora)}</span>` : ""}
        ${vidHtml}
        <span class="ag-ev-mo-title">${titulo}</span>
      </div>`,
    };
  }

  const faixa = ep.horaInicio && ep.horaFim ? `${ep.horaInicio} – ${ep.horaFim}` : (arg.timeText || "");
  const nomes = (ep.participantes || []).map(p => String(p.nomeExibicao || "").split(" ")[0]).filter(Boolean);
  const metaPartes = [];
  if (ep.clienteNome) metaPartes.push(ep.clienteNome);
  if (nomes.length) metaPartes.push(nomes.slice(0, 2).join(", ") + (nomes.length > 2 ? ` +${nomes.length - 2}` : ""));
  if (ep.externo && ep.dono) metaPartes.push(ep.dono);
  const metaTxt = metaPartes.join(" · ");

  return {
    html: `<div class="ag-ev-tg">
      <div class="ag-ev-tg-top">
        ${faixa ? `<span class="ag-ev-tg-time">${agEsc(faixa)}</span>` : ""}
        ${vidHtml}
      </div>
      <div class="ag-ev-tg-title">${titulo}</div>
      ${metaTxt ? `<div class="ag-ev-tg-meta">${agEsc(metaTxt)}</div>` : ""}
    </div>`,
  };
}

function agAplicarEstiloEvento(info) {
  const ep = info.event.extendedProps || {};
  const pal = agPaletaCor(ep.cor || info.event.backgroundColor || "#475569");
  const el = info.el;
  if (!el || !el.style) return;
  el.style.setProperty("--ev-cor", pal.cor);
  el.style.setProperty("--ev-bg", pal.bg);
  el.style.setProperty("--ev-bd", pal.bd);
  el.style.setProperty("--ev-bg-dk", pal.bgDk);
  el.style.setProperty("--ev-bd-dk", pal.bdDk);
  el.style.setProperty("--ev-txt-dk", pal.txtDk);
}
