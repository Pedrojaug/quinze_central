// Seletor Global de Emojis da Central Quinze (window.QZ_Emoji)
// Baseado em emoji-picker-element self-hosted em /vendor/emoji/ (PT-BR + IndexedDB + tema claro/escuro).
// Reutilizável por qualquer campo de texto (Peças, Kanban, Avisos, Suporte, Chat interno) e reações.
(function () {
  if (window.QZ_Emoji) return;

  const FALLBACK_EMOJIS = [
    "😀", "😄", "😁", "😂", "🤣", "😊", "😍", "🤩",
    "🥳", "😎", "🤔", "😮", "😢", "🙏", "👏", "🙌",
    "👍", "👌", "💪", "🤝", "❤️", "🧡", "💛", "💙",
    "🔥", "✨", "⭐", "💯", "🚀", "🎉", "🎨", "⚡",
  ];

  const SVG_SMILE = `<svg class="qz-emoji-ico" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8.2 14.3c.9 1.35 2.2 2.1 3.8 2.1s2.9-.75 3.8-2.1"/><circle cx="9.2" cy="9.7" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.8" cy="9.7" r="1.25" fill="currentColor" stroke="none"/></svg>`;

  function injetarEstilos() {
    if (document.getElementById("qzEmojiGlobalCss")) return;
    const st = document.createElement("style");
    st.id = "qzEmojiGlobalCss";
    st.textContent = `
      .qz-emoji-pop{position:fixed;z-index:1200;border-radius:14px;overflow:hidden;box-shadow:0 20px 50px rgba(15,23,42,.32);border:1px solid var(--line-strong,var(--line));background:var(--card);width:356px;max-width:calc(100vw - 20px)}
      .qz-emoji-pop emoji-picker{width:100%;height:380px;max-height:min(380px,calc(100vh - 80px));--background:var(--card);--border-color:var(--line);--border-size:0px;--button-active-background:var(--blue-soft);--button-hover-background:var(--blue-soft);--category-font-color:var(--ink2);--indicator-color:var(--blue);--input-border-color:var(--line);--input-border-radius:9px;--input-font-color:var(--ink);--input-placeholder-color:var(--ink2);--outline-color:var(--blue);--text-color:var(--ink);--emoji-size:1.35rem;--num-columns:8}
      .qz-emoji-loading{padding:28px 16px;text-align:center;font-size:13px;color:var(--ink2);font-family:var(--body)}
      .qz-emoji-fb{padding:10px}
      .qz-emoji-fb-head{font-size:11.5px;font-weight:700;color:var(--ink2);margin:0 0 8px 2px;display:flex;justify-content:space-between;align-items:center}
      .qz-emoji-fb-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:3px}
      .qz-emoji-fb-btn{width:38px;height:36px;border:0;border-radius:8px;background:transparent;font-size:20px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:transform .1s ease,background .12s}
      .qz-emoji-fb-btn:hover{background:var(--blue-soft);transform:scale(1.15)}
      button.qz-emoji-btn{display:inline-flex;align-items:center;justify-content:center;width:38px;min-width:38px;height:38px;min-height:38px;padding:0 !important;border:1px solid var(--line-strong,var(--line));border-radius:10px;background:var(--surface);color:var(--ink);cursor:pointer;flex-shrink:0;line-height:1;transition:border-color .15s,background .15s,color .15s,transform .12s}
      button.qz-emoji-btn:hover,button.qz-emoji-btn:focus-visible{border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk);transform:translateY(-1px)}
      button.qz-emoji-btn .qz-emoji-ico{width:21px;height:21px;flex-shrink:0;display:block}
      button.qz-emoji-btn.sm{width:32px;min-width:32px;height:32px;min-height:32px;border-radius:8px}
      button.qz-emoji-btn.sm .qz-emoji-ico{width:18px;height:18px}
      .qz-emoji-lbl-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
    `;
    document.head.appendChild(st);
  }

  let popEl = null;
  let pickerEl = null;
  let cargaProm = null;
  let ptBrI18n = null;
  let ctxAtual = null;
  let obsTema = null;

  const ehTemaEscuro = () => document.documentElement.dataset.theme === "dark";

  function sincronizarTemaPicker() {
    if (!pickerEl) return;
    const dark = ehTemaEscuro();
    pickerEl.classList.toggle("dark", dark);
    pickerEl.classList.toggle("light", !dark);
  }

  function posicionarPopover(anchor) {
    if (!popEl || !anchor || typeof anchor.getBoundingClientRect !== "function") return;
    const rect = anchor.getBoundingClientRect();
    const popW = popEl.offsetWidth || 356;
    const popH = popEl.offsetHeight || 384;
    const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW < 10 ? rect.left : rect.right - popW));
    const espacoAbaixo = window.innerHeight - rect.bottom;
    const top = espacoAbaixo >= popH + 12 ? rect.bottom + 6 : Math.max(10, rect.top - popH - 6);
    popEl.style.left = `${left}px`;
    popEl.style.top = `${top}px`;
  }

  function fechar() {
    if (popEl) popEl.hidden = true;
    if (ctxAtual && typeof ctxAtual.aoFechar === "function") {
      try { ctxAtual.aoFechar(); } catch {}
    }
    ctxAtual = null;
  }

  function inserirNoCampo(campo, emoji) {
    if (!campo || !emoji) return false;
    const val = String(campo.value ?? "");
    const ini = typeof campo.selectionStart === "number" ? campo.selectionStart : val.length;
    const fim = typeof campo.selectionEnd === "number" ? campo.selectionEnd : val.length;
    campo.value = val.slice(0, ini) + emoji + val.slice(fim);
    const novaPos = ini + emoji.length;
    try {
      if (typeof campo.focus === "function") campo.focus();
      if (typeof campo.setSelectionRange === "function") campo.setSelectionRange(novaPos, novaPos);
    } catch {}
    try {
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    } catch {}
    return true;
  }

  function renderFallback() {
    if (!popEl) return;
    popEl.innerHTML = `<div class="qz-emoji-fb">
      <div class="qz-emoji-fb-head"><span>Emojis rápidos</span></div>
      <div class="qz-emoji-fb-grid">${FALLBACK_EMOJIS.map(em => `<button type="button" class="qz-emoji-fb-btn" data-qz-fb-emoji="${em}" title="Inserir ${em}">${em}</button>`).join("")}</div>
    </div>`;
  }

  async function garantirBiblioteca() {
    if (pickerEl) return pickerEl;
    if (!cargaProm) {
      const v = window.__QZ_BUILD ? `?v=${encodeURIComponent(window.__QZ_BUILD)}` : "";
      cargaProm = Promise.all([
        import(`/vendor/emoji/index.js${v}`),
        import(`/vendor/emoji/pt_BR.js${v}`).catch(() => null),
      ])
        .then(([, i18nMod]) => {
          ptBrI18n = i18nMod?.default || null;
          const el = document.createElement("emoji-picker");
          el.setAttribute("locale", "pt_BR");
          el.setAttribute("data-source", `/vendor/emoji/data-pt.json${v}`);
          if (ptBrI18n) el.i18n = ptBrI18n;
          el.addEventListener("emoji-click", ev => {
            const unicode = ev?.detail?.unicode;
            if (!unicode || !ctxAtual) return;
            const cb = ctxAtual.onSelect;
            const campo = ctxAtual.campo;
            const manterAberto = Boolean(ctxAtual.manterAberto);
            if (!manterAberto) fechar();
            if (typeof cb === "function") cb(unicode);
            else if (campo) inserirNoCampo(campo, unicode);
          });
          pickerEl = el;
          sincronizarTemaPicker();
          return pickerEl;
        })
        .catch(() => {
          cargaProm = null;
          return null;
        });
    }
    return cargaProm;
  }

  function garantirPopover() {
    injetarEstilos();
    if (popEl) return popEl;
    popEl = document.createElement("div");
    popEl.className = "qz-emoji-pop";
    popEl.hidden = true;
    popEl.setAttribute("role", "dialog");
    popEl.setAttribute("aria-label", "Selecionar emoji");
    document.body.appendChild(popEl);

    popEl.addEventListener("click", ev => {
      const b = ev.target.closest("[data-qz-fb-emoji]");
      if (!b || !ctxAtual) return;
      ev.stopPropagation();
      const unicode = b.dataset.qzFbEmoji;
      const cb = ctxAtual.onSelect;
      const campo = ctxAtual.campo;
      const manterAberto = Boolean(ctxAtual.manterAberto);
      if (!manterAberto) fechar();
      if (typeof cb === "function") cb(unicode);
      else if (campo) inserirNoCampo(campo, unicode);
    });

    document.addEventListener("click", ev => {
      if (!popEl || popEl.hidden) return;
      const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
      if (popEl.contains(ev.target) || path.includes(popEl)) return;
      if (ctxAtual?.anchor && (ctxAtual.anchor.contains(ev.target) || path.includes(ctxAtual.anchor))) return;
      fechar();
    });

    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && popEl && !popEl.hidden) fechar();
    });

    if (typeof MutationObserver === "function" && !obsTema) {
      obsTema = new MutationObserver(sincronizarTemaPicker);
      obsTema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    }

    return popEl;
  }

  async function abrir(anchorBtn, opts = {}) {
    const pop = garantirPopover();
    if (!pop.hidden && ctxAtual && ctxAtual.anchor === anchorBtn) {
      fechar();
      return;
    }
    const hostDialog = anchorBtn && typeof anchorBtn.closest === "function" ? anchorBtn.closest("dialog[open]") : null;
    const alvoContainer = hostDialog || document.body;
    if (pop.parentElement !== alvoContainer) alvoContainer.appendChild(pop);
    const manterAberto = opts.manterAberto !== undefined
      ? Boolean(opts.manterAberto)
      : Boolean(opts.campo && !opts.onSelect);
    ctxAtual = {
      anchor: anchorBtn,
      campo: opts.campo || null,
      onSelect: opts.onSelect || null,
      aoFechar: opts.aoFechar || null,
      manterAberto,
    };

    if (!pickerEl) {
      pop.innerHTML = `<div class="qz-emoji-loading">Carregando emojis…</div>`;
    } else if (!pop.contains(pickerEl)) {
      pop.innerHTML = "";
      pop.appendChild(pickerEl);
    }
    sincronizarTemaPicker();
    pop.hidden = false;
    posicionarPopover(anchorBtn);

    const p = await garantirBiblioteca();
    if (!ctxAtual || ctxAtual.anchor !== anchorBtn || pop.hidden) return;
    if (p) {
      if (!pop.contains(p)) {
        pop.innerHTML = "";
        pop.appendChild(p);
      }
      sincronizarTemaPicker();
      posicionarPopover(anchorBtn);
    } else {
      renderFallback();
      posicionarPopover(anchorBtn);
    }
  }

  function resolverCampoAlvo(btn) {
    const sel = String(btn.dataset.qzEmojiFor || "").trim();
    if (!sel) return null;
    if (sel === "closest") {
      const pai = btn.closest(".pc-chat-row, .kb-pag-row, .qz-emoji-field, label, .field, .f, form") || btn.parentElement;
      return pai ? pai.querySelector("textarea, input[type='text'], input:not([type])") : null;
    }
    if (sel.startsWith("#")) return document.getElementById(sel.slice(1));
    const escopo = btn.closest("form, dialog, .pc-card, .kb-modal, section, main") || document;
    return escopo.querySelector(sel) || document.querySelector(sel);
  }

  // Delegação global: qualquer botão com data-qz-emoji-for abre o seletor e insere no campo alvo.
  document.addEventListener("click", ev => {
    const btn = ev.target.closest("[data-qz-emoji-for]");
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    const campo = resolverCampoAlvo(btn);
    if (!campo) return;
    abrir(btn, { campo });
  });

  function botaoHtml({ alvo = "closest", titulo = "Inserir emoji", classe = "" } = {}) {
    injetarEstilos();
    const cls = ["qz-emoji-btn", classe].filter(Boolean).join(" ");
    const safeAlvo = String(alvo).replace(/"/g, "&quot;");
    const safeTit = String(titulo).replace(/"/g, "&quot;");
    return `<button type="button" class="${cls}" data-qz-emoji-for="${safeAlvo}" title="${safeTit}" aria-label="${safeTit}">${SVG_SMILE}</button>`;
  }

  injetarEstilos();

  window.QZ_Emoji = {
    SVG_ICONE: SVG_SMILE,
    FALLBACK_EMOJIS,
    abrir,
    fechar,
    estaAberto: () => Boolean(popEl && !popEl.hidden),
    inserirNoCampo,
    botaoHtml,
  };
})();
