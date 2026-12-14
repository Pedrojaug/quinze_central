// Tema sazonal de Natal 100% isolado (estético, leve e removível em 1 passo).
// Modos salvos em localStorage ("qz-natal-modo"): "on" (Completo), "reduced" (Reduzido), "off" (Desativado).
(function () {
  if (window.QZ_Natal) return;

  const KEY = "qz-natal-modo";
  const MODOS = ["on", "reduced", "off"];

  const normalizar = v => (MODOS.includes(v) ? v : null);

  function modoPadrao(win = typeof window !== "undefined" ? window : null) {
    try {
      if (win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return "reduced";
    } catch {}
    return "on";
  }

  function ler(storage = typeof window !== "undefined" ? window.localStorage : null, win = typeof window !== "undefined" ? window : null) {
    try {
      const salvo = normalizar(storage?.getItem?.(KEY));
      if (salvo) return salvo;
    } catch {}
    return modoPadrao(win);
  }

  function atual(doc = typeof document !== "undefined" ? document : null) {
    return normalizar(doc?.documentElement?.dataset?.natal) || "on";
  }

  function proximoModo(modo) {
    const idx = MODOS.indexOf(normalizar(modo) || "on");
    return MODOS[(idx + 1) % MODOS.length];
  }

  function textosModo(modo) {
    if (modo === "reduced") {
      return {
        icone: "❄️",
        menu: "❄️ Natal: Reduzido",
        titulo: "Natal: Reduzido (sem animações). Clique para desativar",
        ariaPressed: "mixed",
      };
    }
    if (modo === "off") {
      return {
        icone: "🎄",
        menu: "🎄 Natal: Desativado",
        titulo: "Natal: Desativado. Clique para reativar os enfeites",
        ariaPressed: "false",
      };
    }
    return {
      icone: "🎄",
      menu: "🎄 Natal: Completo",
      titulo: "Natal: Completo (neve e luzinhas). Clique para reduzir animações",
      ariaPressed: "true",
    };
  }

  // SVGs vetoriais leves (sem imagens externas)
  const SVG_GORRO = `<svg viewBox="0 0 64 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M11 36C14 17 28 7 45 10C50 11 54 15 55 21C49 18 44 19 41 24C39 27 42 32 46 35H11Z" fill="#DC2626"/>
    <path d="M15 34C18 19 29 11 43 12C33 14 24 22 21 34H15Z" fill="#EF4444" opacity=".65"/>
    <rect x="6" y="32" width="44" height="11" rx="5.5" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
    <circle cx="55" cy="23" r="6" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
  </svg>`;

  function svgLuzinhas(largura = 1440) {
    const passo = 64;
    const qtd = Math.ceil(largura / passo) + 1;
    const cores = ["#EF4444", "#FBBF24", "#22C55E", "#38BDF8"];
    const fios = [];
    const lamps = [];
    for (let i = 0; i < qtd; i++) {
      const x0 = i * passo;
      const xm = x0 + passo / 2;
      const x1 = x0 + passo;
      const cor = cores[i % cores.length];
      const par = i % 2 === 0 ? "a" : "b";
      fios.push(`M${x0} 2 Q${xm} 13 ${x1} 2`);
      lamps.push(
        `<g class="qz-nat-bulb ${par}">` +
          `<rect x="${xm - 2.2}" y="7.2" width="4.4" height="3.2" rx="1" fill="#475569"/>` +
          `<ellipse cx="${xm}" cy="13.8" rx="3.4" ry="4.5" fill="${cor}"/>` +
          `<ellipse cx="${xm - 1}" cy="12.5" rx="1" ry="1.5" fill="#FFFFFF" opacity=".55"/>` +
        `</g>`
      );
    }
    return `<svg viewBox="0 0 ${qtd * passo} 24" preserveAspectRatio="xMidYMin slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="${fios.join(" ")}" stroke="currentColor" stroke-width="1.4" fill="none" opacity=".35"/>
      ${lamps.join("")}
    </svg>`;
  }

  const SVG_SILHUETA = `<svg viewBox="0 0 720 120" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g fill="#FFFFFF" opacity=".28">
      <circle cx="92" cy="20" r="1.6"/><circle cx="218" cy="14" r="1.2"/><circle cx="348" cy="24" r="1.8"/>
      <circle cx="490" cy="15" r="1.4"/><circle cx="628" cy="22" r="1.6"/><circle cx="672" cy="36" r="1.2"/>
    </g>
    <path d="M0 98 Q135 66 290 88 T580 82 Q660 76 720 90 L720 120 L0 120 Z" fill="#FFFFFF" opacity=".11"/>
    <g fill="#FFFFFF" opacity=".17">
      <polygon points="48,96 62,56 76,96"/><polygon points="53,78 62,48 71,78"/>
      <polygon points="94,100 105,69 116,100"/>
      <polygon points="548,96 564,48 580,96"/><polygon points="554,74 564,40 574,74"/>
      <polygon points="598,98 611,60 624,98"/><polygon points="603,80 611,53 619,80"/>
      <polygon points="656,102 666,73 676,102"/>
    </g>
    <path d="M0 106 Q190 86 385 104 T720 96 L720 120 L0 120 Z" fill="#FFFFFF" opacity=".16"/>
  </svg>`;

  function injetarEstilos(doc) {
    if (doc.getElementById("qzNatalCss")) return;
    const st = doc.createElement("style");
    st.id = "qzNatalCss";
    st.textContent = `
      html[data-natal="off"] .qz-nat-el{display:none!important}
      html[data-natal="reduced"] .qz-nat-snow{display:none!important}
      html[data-natal="reduced"] .qz-nat-bulb{animation:none!important;opacity:.92!important}

      .qz-nat-lights{pointer-events:none;overflow:hidden;line-height:0;color:#64748B}
      :root[data-theme="dark"] .qz-nat-lights{color:#94A3B8}
      .qz-nat-lights.is-home{position:fixed;top:env(safe-area-inset-top,0px);left:0;right:0;height:24px;z-index:40}
      .qz-nat-lights.is-app{position:absolute;top:0;left:0;right:0;height:20px;z-index:3}
      .qz-nat-lights svg{width:100%;height:100%;display:block}
      .qz-nat-bulb{filter:drop-shadow(0 1px 3px rgba(251,191,36,.35))}
      :root[data-theme="dark"] .qz-nat-bulb{filter:drop-shadow(0 0 5px rgba(251,191,36,.55))}
      .qz-nat-bulb.a{animation:qzNatTwinkle 3.2s ease-in-out infinite}
      .qz-nat-bulb.b{animation:qzNatTwinkle 3.2s ease-in-out 1.6s infinite}
      @keyframes qzNatTwinkle{0%,100%{opacity:1}50%{opacity:.52}}

      .qz-nat-logo-wrap{position:relative;display:inline-flex;align-items:center;width:fit-content}
      .qz-nat-hat{position:absolute;pointer-events:none;z-index:2;line-height:0;filter:drop-shadow(0 2px 4px rgba(15,23,42,.22))}
      .qz-nat-hat svg{width:100%;height:auto;display:block}
      .qz-nat-hat-home-logo{left:11px;top:-15px;width:38px;transform:rotate(-14deg)}
      .qz-nat-hat-app-logo{left:11px;top:-13px;width:34px;transform:rotate(-14deg)}

      .qz-nat-av-wrap{position:relative;display:inline-flex;flex-shrink:0}
      .qz-nat-hat-av{top:-13px;right:-5px;width:44px;transform:rotate(16deg);z-index:3}
      #homeBox.is-compact .qz-nat-hat-av{top:-10px;right:-4px;width:32px}

      .qz-nat-skyline{position:absolute;left:0;right:0;bottom:0;height:112px;pointer-events:none;z-index:0;overflow:hidden;line-height:0}
      .qz-nat-skyline svg{width:100%;height:100%;display:block}
      .brand .thesis,.brand .inside,.brand .qz-nat-logo-wrap{position:relative;z-index:1}

      .qz-nat-snow{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:35}
      .qz-nat-ctrl.is-off{opacity:.55;filter:grayscale(1)}

      @media (prefers-reduced-motion:reduce){
        .qz-nat-bulb{animation:none!important}
      }
    `;
    doc.head.appendChild(st);
  }

  // Motor de neve super leve (pausa em segundo plano e limpa completamente fora do modo "on")
  let snowRaf = 0;
  let snowCanvas = null;
  let snowFlocos = [];
  let snowWin = null;
  let snowDoc = null;
  let ehHome = false;

  function pararNeve() {
    if (snowRaf && snowWin?.cancelAnimationFrame) {
      snowWin.cancelAnimationFrame(snowRaf);
    }
    snowRaf = 0;
    if (snowCanvas) {
      const ctx = snowCanvas.getContext?.("2d");
      if (ctx) ctx.clearRect(0, 0, snowCanvas.width, snowCanvas.height);
    }
  }

  function prepararFlocos(w, h) {
    const qtd = ehHome ? 32 : 22;
    snowFlocos = [];
    for (let i = 0; i < qtd; i++) {
      snowFlocos.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (ehHome ? 1.3 : 1.1) + Math.random() * (ehHome ? 2.1 : 1.7),
        vy: (ehHome ? 0.45 : 0.35) + Math.random() * (ehHome ? 0.65 : 0.5),
        vx: -0.2 + Math.random() * 0.4,
        fase: Math.random() * Math.PI * 2,
        op: (ehHome ? 0.28 : 0.22) + Math.random() * (ehHome ? 0.36 : 0.26),
      });
    }
  }

  function redimensionarNeve() {
    if (!snowCanvas || !snowWin) return;
    const w = snowWin.innerWidth || 1280;
    const h = snowWin.innerHeight || 720;
    const dpr = Math.min(snowWin.devicePixelRatio || 1, 2);
    snowCanvas.width = Math.round(w * dpr);
    snowCanvas.height = Math.round(h * dpr);
    const ctx = snowCanvas.getContext?.("2d");
    if (ctx && typeof ctx.setTransform === "function") ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!snowFlocos.length) prepararFlocos(w, h);
  }

  function iniciarNeve() {
    if (!snowCanvas || !snowWin || !snowDoc) return;
    if (atual(snowDoc) !== "on" || snowDoc.hidden) {
      pararNeve();
      return;
    }
    if (snowRaf) return;
    const ctx = snowCanvas.getContext?.("2d");
    if (!ctx) return;
    redimensionarNeve();

    const passo = () => {
      snowRaf = 0;
      if (atual(snowDoc) !== "on" || snowDoc.hidden || !snowCanvas) return;
      const w = snowWin.innerWidth || 1280;
      const h = snowWin.innerHeight || 720;
      const escuro = snowDoc.documentElement?.dataset?.theme === "dark";
      const brandEl = ehHome ? snowDoc.querySelector?.("section.brand") : null;
      const brandRect = brandEl?.getBoundingClientRect ? brandEl.getBoundingClientRect() : null;

      ctx.clearRect(0, 0, w, h);
      for (const f of snowFlocos) {
        f.fase += 0.014;
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.fase) * 0.32;
        if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
        if (f.x > w + 8) f.x = -8;
        else if (f.x < -8) f.x = w + 8;

        const sobreAzul = brandRect && f.x >= brandRect.left && f.x <= brandRect.right && f.y >= brandRect.top && f.y <= brandRect.bottom;
        ctx.fillStyle = (escuro || sobreAzul)
          ? `rgba(255,255,255,${f.op.toFixed(2)})`
          : `rgba(125,168,224,${(f.op * 0.85).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (typeof snowWin.requestAnimationFrame === "function") {
        snowRaf = snowWin.requestAnimationFrame(passo);
      }
    };

    if (typeof snowWin.requestAnimationFrame === "function") {
      snowRaf = snowWin.requestAnimationFrame(passo);
    }
  }

  function montarDecoracoes(doc, win) {
    const headerApp = doc.querySelector?.("header.top");
    const brandHome = doc.querySelector?.("section.brand");
    ehHome = Boolean(brandHome && !headerApp);

    // 1. Fio de luzinhas no topo
    if (!doc.getElementById("qzNatalLights")) {
      const lights = doc.createElement("div");
      lights.id = "qzNatalLights";
      lights.className = `qz-nat-lights qz-nat-el ${headerApp ? "is-app" : "is-home"}`;
      lights.setAttribute("aria-hidden", "true");
      lights.innerHTML = svgLuzinhas();
      if (headerApp) headerApp.appendChild(lights);
      else if (doc.body) doc.body.appendChild(lights);
    }

    // 2. Gorrinho no logo da Quinze (Home/Login ou /app)
    const logoImg = headerApp
      ? doc.querySelector?.(".brand-logo img")
      : doc.querySelector?.("section.brand > img");
    if (logoImg && logoImg.parentNode && !doc.getElementById("qzNatalHatLogo")) {
      const wrap = doc.createElement("span");
      wrap.className = "qz-nat-logo-wrap";
      logoImg.parentNode.insertBefore(wrap, logoImg);
      wrap.appendChild(logoImg);
      const hat = doc.createElement("span");
      hat.id = "qzNatalHatLogo";
      hat.className = `qz-nat-hat qz-nat-el ${headerApp ? "qz-nat-hat-app-logo" : "qz-nat-hat-home-logo"}`;
      hat.setAttribute("aria-hidden", "true");
      hat.innerHTML = SVG_GORRO;
      wrap.appendChild(hat);
    }

    // 3. Silhueta natalina na base do painel azul (Home/Login)
    if (brandHome && !doc.getElementById("qzNatalSkyline")) {
      const sky = doc.createElement("div");
      sky.id = "qzNatalSkyline";
      sky.className = "qz-nat-skyline qz-nat-el";
      sky.setAttribute("aria-hidden", "true");
      sky.innerHTML = SVG_SILHUETA;
      brandHome.appendChild(sky);
    }

    // 4. Gorrinho discreto no avatar da tela de módulos (#myProfile)
    const avBtn = doc.getElementById?.("myProfile");
    if (avBtn && avBtn.parentNode && !doc.getElementById("qzNatalHatAv")) {
      const wrap = doc.createElement("span");
      wrap.className = "qz-nat-av-wrap";
      avBtn.parentNode.insertBefore(wrap, avBtn);
      wrap.appendChild(avBtn);
      const hatAv = doc.createElement("span");
      hatAv.id = "qzNatalHatAv";
      hatAv.className = "qz-nat-hat qz-nat-hat-av qz-nat-el";
      hatAv.setAttribute("aria-hidden", "true");
      hatAv.innerHTML = SVG_GORRO;
      wrap.appendChild(hatAv);
    }

    // 5. Canvas de neve leve (Home/Login e /app)
    if (!doc.getElementById("qzNatalSnow") && doc.body) {
      const cv = doc.createElement("canvas");
      cv.id = "qzNatalSnow";
      cv.className = "qz-nat-snow qz-nat-el";
      cv.setAttribute("aria-hidden", "true");
      doc.body.appendChild(cv);
      snowCanvas = cv;
    } else {
      snowCanvas = doc.getElementById?.("qzNatalSnow") || null;
    }
    snowWin = win;
    snowDoc = doc;
  }

  function montarControles(doc, storage, win) {
    // Botão na página de login e módulos (.top-tools, junto com Novidades, Notificações e Tema)
    const topTools = doc.querySelector?.(".top-tools");
    if (topTools && !doc.getElementById("qzNatalBtn")) {
      const btn = doc.createElement("button");
      btn.id = "qzNatalBtn";
      btn.type = "button";
      btn.className = "icon-btn qz-nat-ctrl";
      if (btn.dataset) btn.dataset.qzNatalToggle = "icon";
      btn.setAttribute("data-qz-natal-toggle", "icon");
      const themeBtn = topTools.querySelector?.("[data-theme-toggle]");
      if (themeBtn && themeBtn.parentNode === topTools) topTools.insertBefore(btn, themeBtn);
      else topTools.appendChild(btn);
    }

    // Item no menu do perfil dentro dos módulos (#qzUserMenuPop, junto com Meu perfil e Tema)
    const userPop = doc.getElementById?.("qzUserMenuPop");
    if (userPop && !doc.getElementById("qzNatalMenuBtn")) {
      const item = doc.createElement("button");
      item.id = "qzNatalMenuBtn";
      item.type = "button";
      item.className = "qz-um-item";
      item.setAttribute("role", "menuitem");
      if (item.dataset) item.dataset.qzNatalToggle = "menu";
      item.setAttribute("data-qz-natal-toggle", "menu");
      const themeItem = doc.getElementById?.("qzThemeBtn");
      if (themeItem && themeItem.parentNode === userPop) {
        if (themeItem.nextSibling) userPop.insertBefore(item, themeItem.nextSibling);
        else userPop.appendChild(item);
      } else {
        userPop.appendChild(item);
      }
    }

    if (doc.querySelectorAll) {
      doc.querySelectorAll("[data-qz-natal-toggle]").forEach(btn => {
        if (btn.dataset?.qzNatalBound === "1") return;
        if (btn.dataset) btn.dataset.qzNatalBound = "1";
        btn.addEventListener?.("click", () => alternar({ doc, win, storage }));
      });
    }
  }

  function atualizarBotoes(modo, doc) {
    if (!doc?.querySelectorAll) return;
    const t = textosModo(modo);
    doc.querySelectorAll("[data-qz-natal-toggle]").forEach(btn => {
      const tipo = btn.dataset?.qzNatalToggle || btn.getAttribute?.("data-qz-natal-toggle") || "icon";
      btn.textContent = tipo === "menu" ? t.menu : t.icone;
      btn.title = t.titulo;
      btn.setAttribute?.("aria-label", t.titulo);
      btn.setAttribute?.("aria-pressed", t.ariaPressed);
      btn.classList?.toggle?.("is-off", modo === "off");
    });
  }

  function aplicar(modo, { salvar = true, doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null, storage = win?.localStorage } = {}) {
    const m = normalizar(modo) || "on";
    if (doc?.documentElement) {
      doc.documentElement.dataset.natal = m;
    }
    if (salvar) {
      try { storage?.setItem?.(KEY, m); } catch {}
    }
    atualizarBotoes(m, doc);
    if (m === "on") iniciarNeve();
    else pararNeve();
    return m;
  }

  function alternar(opts = {}) {
    const doc = opts.doc || (typeof document !== "undefined" ? document : null);
    return aplicar(proximoModo(atual(doc)), opts);
  }

  function iniciar({ doc = typeof document !== "undefined" ? document : null, win = typeof window !== "undefined" ? window : null, storage = win?.localStorage } = {}) {
    if (!doc) return "off";
    injetarEstilos(doc);
    montarDecoracoes(doc, win);
    montarControles(doc, storage, win);
    const modoInicial = ler(storage, win);
    aplicar(modoInicial, { salvar: false, doc, win, storage });

    if (win?.addEventListener && !win._qzNatalBound) {
      win._qzNatalBound = true;
      win.addEventListener("storage", ev => {
        if (!ev || ev.key === KEY) aplicar(ler(storage, win), { salvar: false, doc, win, storage });
      });
      win.addEventListener("resize", () => {
        if (atual(doc) === "on") redimensionarNeve();
      });
    }
    if (doc?.addEventListener && !doc._qzNatalVisBound) {
      doc._qzNatalVisBound = true;
      doc.addEventListener("visibilitychange", () => {
        if (doc.hidden) pararNeve();
        else if (atual(doc) === "on") iniciarNeve();
      });
    }
    return modoInicial;
  }

  function desmontar(doc = typeof document !== "undefined" ? document : null) {
    pararNeve();
    if (doc?.documentElement?.dataset) delete doc.documentElement.dataset.natal;
    ["qzNatalCss", "qzNatalLights", "qzNatalHatLogo", "qzNatalSkyline", "qzNatalHatAv", "qzNatalSnow", "qzNatalBtn", "qzNatalMenuBtn"]
      .forEach(id => doc?.getElementById?.(id)?.remove?.());
  }

  window.QZ_Natal = { KEY, MODOS, normalizar, ler, atual, proximoModo, aplicar, alternar, iniciar, desmontar };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => iniciar());
    } else {
      iniciar();
    }
  }
})();
