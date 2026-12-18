// Motor Global de Som, Alertas na Área de Trabalho e Título da Aba — Central Quinze.
// Compartilhado pelo Chat Interno (modulos/chat/) e pelo Sininho de Notificações (modulos/notificacoes.js).
(function () {
  if (window.QZ_Som) return;

  const KEY_ATIVO = "qz-som-ativo";
  const KEY_LEGACY_CHAT = "qz-chat-som";
  const KEY_VOL = "qz-som-vol";
  const KEY_DESKTOP = "qz-notif-desktop";
  const KEY_LOCK = "qz-som-ult";
  const KEY_RING_LOCK = "qz-som-ring-lock";
  const KEY_RING_STOP = "qz-som-ring-stop";
  const TAB_ID = `t-${Math.random().toString(36).slice(2, 10)}`;

  const VOLUMES = {
    baixo: 0.35,
    medio: 0.7,
    alto: 1.0,
  };

  let audioCtx = null;
  let listeners = new Set();
  let ultPorTipo = new Map();
  let tituloOriginal = "";
  let contadores = { chat: 0, sino: 0 };
  let piscaTimer = null;
  let piscaFimTimer = null;
  let piscaMsg = "";
  let piscaEstado = false;
  let ringTimer = null;
  let ringFimTimer = null;
  let ringAtivo = false;

  function lerStorage(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function gravarStorage(k, v) {
    try { localStorage.setItem(k, String(v)); } catch {}
  }

  function ativo() {
    const v = lerStorage(KEY_ATIVO);
    if (v === "0" || v === "1") return v === "1";
    const leg = lerStorage(KEY_LEGACY_CHAT);
    return leg !== "0";
  }

  function volumeNivel() {
    const v = String(lerStorage(KEY_VOL) || "medio").toLowerCase();
    return VOLUMES[v] ? v : "medio";
  }

  function volumeFator() {
    return VOLUMES[volumeNivel()] || VOLUMES.medio;
  }

  function desktopSuportado() {
    return typeof window !== "undefined" && typeof window.Notification !== "undefined";
  }

  function desktopPermissao() {
    if (!desktopSuportado()) return "unsupported";
    return String(window.Notification.permission || "default");
  }

  function desktopAtivo() {
    if (!desktopSuportado()) return false;
    if (desktopPermissao() !== "granted") return false;
    return lerStorage(KEY_DESKTOP) !== "0";
  }

  function emitirMudanca() {
    const snap = obterPreferencias();
    for (const fn of listeners) {
      try { fn(snap); } catch {}
    }
  }

  function obterPreferencias() {
    return {
      ativo: ativo(),
      volume: volumeNivel(),
      desktopSuportado: desktopSuportado(),
      desktopPermissao: desktopPermissao(),
      desktopAtivo: desktopAtivo(),
    };
  }

  function definirAtivo(valor) {
    const on = Boolean(valor);
    gravarStorage(KEY_ATIVO, on ? "1" : "0");
    gravarStorage(KEY_LEGACY_CHAT, on ? "1" : "0");
    emitirMudanca();
    return on;
  }

  function alternarAtivo() {
    const prox = !ativo();
    definirAtivo(prox);
    if (prox) tocar("notificacao", { forcar: true });
    return prox;
  }

  function definirVolume(nivel) {
    const n = VOLUMES[nivel] ? nivel : "medio";
    gravarStorage(KEY_VOL, n);
    emitirMudanca();
    return n;
  }

  function ciclarVolume() {
    const ordem = ["baixo", "medio", "alto"];
    const idx = ordem.indexOf(volumeNivel());
    const prox = ordem[(idx + 1) % ordem.length];
    definirVolume(prox);
    if (ativo()) tocar("notificacao", { forcar: true });
    return prox;
  }

  async function ativarDesktop() {
    if (!desktopSuportado()) return { ok: false, permissao: "unsupported" };
    let perm = desktopPermissao();
    if (perm === "default" && typeof window.Notification.requestPermission === "function") {
      try { perm = await window.Notification.requestPermission(); } catch {}
    }
    if (perm === "granted") {
      gravarStorage(KEY_DESKTOP, "1");
      emitirMudanca();
      return { ok: true, permissao: "granted" };
    }
    emitirMudanca();
    return { ok: false, permissao: perm };
  }

  function desativarDesktop() {
    gravarStorage(KEY_DESKTOP, "0");
    emitirMudanca();
  }

  async function alternarDesktop() {
    if (desktopAtivo()) {
      desativarDesktop();
      return { ok: true, ativo: false, permissao: desktopPermissao() };
    }
    const r = await ativarDesktop();
    return { ok: r.ok, ativo: desktopAtivo(), permissao: r.permissao };
  }

  function garantirAudioCtx() {
    if (typeof window === "undefined") return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try { audioCtx = new Ctx(); } catch { return null; }
    }
    if (audioCtx && audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
      try { audioCtx.resume().catch(() => {}); } catch {}
    }
    return audioCtx;
  }

  function agendarNota(ctx, inicio, { freq, freqFim = 0, dur = 0.14, ganho = 0.16, tipo = "sine" }) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, inicio);
    if (freqFim > 0) osc.frequency.exponentialRampToValueAtTime(freqFim, inicio + dur * 0.65);

    const pico = Math.max(0.002, ganho);
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.linearRampToValueAtTime(pico, inicio + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(inicio);
    osc.stop(inicio + dur + 0.015);
  }

  function bloqueadoPorOutraAba(tipo) {
    const agora = Date.now();
    try {
      const raw = localStorage.getItem(KEY_LOCK);
      if (raw) {
        const [tAnt, tsAnt] = raw.split(":");
        const diff = agora - Number(tsAnt || 0);
        if (tAnt === tipo && diff >= 0 && diff < 550) return true;
      }
      localStorage.setItem(KEY_LOCK, `${tipo}:${agora}`);
    } catch {}
    return false;
  }

  function tocar(tipo = "notificacao", { forcar = false } = {}) {
    if (!forcar && !ativo()) return false;
    const agora = Date.now();
    const minIntervalo = tipo === "chamar_atencao" ? 350 : 1000;
    const ult = ultPorTipo.get(tipo) || 0;
    if (!forcar && agora - ult < minIntervalo) return false;
    if (!forcar && bloqueadoPorOutraAba(tipo)) return false;
    ultPorTipo.set(tipo, agora);

    const ctx = garantirAudioCtx();
    if (!ctx) return false;

    const f = volumeFator();
    const t0 = ctx.currentTime + 0.01;

    try {
      if (tipo === "chat") {
        // Pop suave de 2 notas para mensagens de canal/grupo
        agendarNota(ctx, t0, { freq: 523.25, dur: 0.10, ganho: 0.13 * f, tipo: "triangle" });
        agendarNota(ctx, t0 + 0.075, { freq: 659.25, dur: 0.13, ganho: 0.15 * f, tipo: "sine" });
      } else if (tipo === "dm") {
        // Acorde duplo cristalino para DM ou @menção
        agendarNota(ctx, t0, { freq: 659.25, dur: 0.14, ganho: 0.19 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.095, { freq: 987.77, dur: 0.22, ganho: 0.22 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.095, { freq: 1318.5, dur: 0.16, ganho: 0.08 * f, tipo: "triangle" });
      } else if (tipo === "chamar_atencao") {
        // Melodia agradável estilo toque de ligação (frase de 5 notas harmônicas)
        const notas = [
          [0.00, 659.25, 0.16],  // E5
          [0.14, 830.61, 0.16],  // G#5
          [0.28, 987.77, 0.16],  // B5
          [0.42, 1318.51, 0.28], // E6
          [0.72, 987.77, 0.24],  // B5
        ];
        for (const [off, freq, dur] of notas) {
          agendarNota(ctx, t0 + off, { freq, dur, ganho: 0.22 * f, tipo: "triangle" });
          agendarNota(ctx, t0 + off, { freq: freq * 2, dur: dur * 0.65, ganho: 0.055 * f, tipo: "sine" });
        }
      } else if (tipo === "chamando") {
        // Pulso suave de confirmação ao iniciar um chamado
        agendarNota(ctx, t0, { freq: 523.25, dur: 0.10, ganho: 0.12 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.09, { freq: 783.99, dur: 0.15, ganho: 0.14 * f, tipo: "sine" });
      } else if (tipo === "confirmacao") {
        // Retorno leve de "Já vi / Estou indo"
        agendarNota(ctx, t0, { freq: 587.33, dur: 0.11, ganho: 0.16 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.09, { freq: 880.0, dur: 0.18, ganho: 0.18 * f, tipo: "sine" });
      } else {
        // Sino limpo para notificações do sininho (Kanban, Peças, Repasses, Avisos, Suporte)
        agendarNota(ctx, t0, { freq: 783.99, dur: 0.15, ganho: 0.17 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.10, { freq: 1046.5, dur: 0.24, ganho: 0.20 * f, tipo: "sine" });
        agendarNota(ctx, t0 + 0.10, { freq: 2093.0, dur: 0.14, ganho: 0.05 * f, tipo: "sine" });
      }
      return true;
    } catch {
      return false;
    }
  }

  function podeTocarPulsoRing() {
    const agora = Date.now();
    try {
      const raw = localStorage.getItem(KEY_RING_LOCK);
      if (raw) {
        const [tabAnt, tsAnt] = raw.split(":");
        const diff = agora - Number(tsAnt || 0);
        if (tabAnt && tabAnt !== TAB_ID && diff >= 0 && diff < 1900) return false;
      }
      localStorage.setItem(KEY_RING_LOCK, `${TAB_ID}:${agora}`);
    } catch {}
    return true;
  }

  function pararToqueChamado({ propagar = true } = {}) {
    ringAtivo = false;
    if (ringTimer) clearInterval(ringTimer);
    if (ringFimTimer) clearTimeout(ringFimTimer);
    ringTimer = null;
    ringFimTimer = null;
    if (propagar) {
      gravarStorage(KEY_RING_STOP, String(Date.now()));
    }
  }

  function iniciarToqueChamado({ duracaoMaxMs = 60000, intervaloMs = 2300 } = {}) {
    pararToqueChamado({ propagar: false });
    if (!ativo()) return false;
    ringAtivo = true;
    const dispararPulso = () => {
      if (!ringAtivo || !ativo()) {
        pararToqueChamado({ propagar: false });
        return;
      }
      if (!podeTocarPulsoRing()) return;
      tocar("chamar_atencao", { forcar: true });
    };
    dispararPulso();
    ringTimer = setInterval(dispararPulso, Math.max(1400, Number(intervaloMs) || 2300));
    ringFimTimer = setTimeout(() => pararToqueChamado({ propagar: false }), Math.max(5000, Number(duracaoMaxMs) || 60000));
    return true;
  }

  function tocandoChamado() {
    return ringAtivo;
  }

  function notificarDesktop({ titulo, corpo = "", tag = "", aoClicar = null, forcarMesmoVisivel = false } = {}) {
    if (!desktopAtivo() || !titulo) return false;
    const visivelFocado = typeof document !== "undefined"
      && !document.hidden
      && (typeof document.hasFocus !== "function" || document.hasFocus());
    if (visivelFocado && !forcarMesmoVisivel) return false;
    try {
      const n = new window.Notification(String(titulo).slice(0, 120), {
        body: String(corpo || "").slice(0, 220),
        icon: "/logo.png",
        tag: tag || undefined,
        renotify: Boolean(tag),
      });
      n.onclick = () => {
        try { window.focus(); } catch {}
        try { n.close(); } catch {}
        if (typeof aoClicar === "function") {
          try { aoClicar(); } catch {}
        }
      };
      return true;
    } catch {
      return false;
    }
  }

  function tituloNormal() {
    if (typeof document === "undefined") return "";
    if (!tituloOriginal) tituloOriginal = String(document.title || "Central Quinze").replace(/^\(\d+\+?\)\s*/, "");
    const total = (Number(contadores.chat) || 0) + (Number(contadores.sino) || 0);
    if (total <= 0) return tituloOriginal;
    return `(${total > 99 ? "99+" : total}) ${tituloOriginal}`;
  }

  function aplicarTitulo() {
    if (typeof document === "undefined") return;
    if (piscaTimer && piscaMsg && piscaEstado) {
      document.title = piscaMsg;
    } else {
      document.title = tituloNormal();
    }
  }

  function atualizarContadorAba(origem, qtd) {
    if (origem !== "chat" && origem !== "sino") return;
    contadores[origem] = Math.max(0, Number(qtd) || 0);
    aplicarTitulo();
  }

  function pararPiscarTitulo() {
    if (piscaTimer) clearInterval(piscaTimer);
    if (piscaFimTimer) clearTimeout(piscaFimTimer);
    piscaTimer = null;
    piscaFimTimer = null;
    piscaMsg = "";
    piscaEstado = false;
    aplicarTitulo();
  }

  function piscarTituloAba(mensagem, duracaoMs = 18000) {
    if (typeof document === "undefined" || !mensagem) return;
    pararPiscarTitulo();
    piscaMsg = String(mensagem).slice(0, 80);
    piscaEstado = true;
    piscaTimer = setInterval(() => {
      piscaEstado = !piscaEstado;
      aplicarTitulo();
    }, 1100);
    piscaFimTimer = setTimeout(pararPiscarTitulo, Math.max(3000, Number(duracaoMs) || 18000));
    aplicarTitulo();
  }

  function onChange(fn) {
    if (typeof fn !== "function") return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    const desbloquear = () => { garantirAudioCtx(); };
    document.addEventListener("pointerdown", desbloquear, { capture: true, passive: true });
    document.addEventListener("keydown", desbloquear, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && piscaTimer) pararPiscarTitulo();
    });
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", () => {
      if (piscaTimer) pararPiscarTitulo();
    });
    window.addEventListener("storage", ev => {
      if (!ev) return;
      if (ev.key === KEY_RING_STOP) {
        pararToqueChamado({ propagar: false });
        return;
      }
      if ([KEY_ATIVO, KEY_LEGACY_CHAT, KEY_VOL, KEY_DESKTOP].includes(ev.key)) {
        if (!ativo()) pararToqueChamado({ propagar: false });
        emitirMudanca();
      }
    });
  }

  window.QZ_Som = {
    tocar,
    iniciarToqueChamado,
    pararToqueChamado,
    tocandoChamado,
    ativo,
    definirAtivo,
    alternarAtivo,
    volumeNivel,
    definirVolume,
    ciclarVolume,
    desktopSuportado,
    desktopPermissao,
    desktopAtivo,
    ativarDesktop,
    desativarDesktop,
    alternarDesktop,
    notificarDesktop,
    atualizarContadorAba,
    piscarTituloAba,
    pararPiscarTitulo,
    obterPreferencias,
    onChange,
  };
})();
