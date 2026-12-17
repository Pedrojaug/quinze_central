  // ---------- Reações com emojis (na peça e em cada comentário) ----------
  const EMOJIS_REACAO_UI = [
    "🔥", "👏", "❤️", "😍", "🤩", "💯", "🙌", "🚀",
    "✨", "🎨", "👌", "💪", "😂", "🎉", "👑", "⚡",
  ];
  const MAX_REACOES_UI = 6;

  function emojiValidoCliente(em) {
    const s = String(em || "").trim();
    return Boolean(s && s.length <= 24 && !/[\s<>'"`\\A-Za-z]/.test(s));
  }

  function normalizarReacoesCliente(bruto) {
    const out = {};
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return out;
    for (const [emoji, lista] of Object.entries(bruto)) {
      if (!emojiValidoCliente(emoji) || !Array.isArray(lista) || !lista.length) continue;
      out[emoji] = lista.map(x => (typeof x === "string" ? { login: x.toLowerCase(), nome: x } : {
        login: String(x?.login || "").trim().toLowerCase(),
        nome: String(x?.nome || x?.login || "").trim(),
        em: x?.em || "",
      })).filter(x => x.login);
      if (!out[emoji].length) delete out[emoji];
    }
    return out;
  }

  function resumirReacoesCliente(reacoes) {
    const meuLogin = String(base?.login || "").trim().toLowerCase();
    const mapa = normalizarReacoesCliente(reacoes);
    return Object.entries(mapa)
      .map(([emoji, lista], ordem) => ({
        emoji,
        total: lista.length,
        euReagi: Boolean(meuLogin && lista.some(x => x.login === meuLogin)),
        nomes: lista.map(x => resolverInfoUsuario(x).nome || x.nome || x.login),
        ordem,
      }))
      .sort((a, b) => (b.total - a.total) || (a.ordem - b.ordem));
  }

  function assinaturaReacoesCliente(reacoes) {
    const mapa = normalizarReacoesCliente(reacoes);
    return Object.entries(mapa)
      .map(([emoji, lista]) => `${emoji}:${lista.map(x => x.login).sort().join(",")}`)
      .sort()
      .join("|");
  }

  function formatarQuemReagiu(nomes, emoji) {
    if (!nomes || !nomes.length) return `Reagir com ${emoji}`;
    if (nomes.length === 1) return `${nomes[0]} reagiu com ${emoji}`;
    if (nomes.length === 2) return `${nomes[0]} e ${nomes[1]} reagiram com ${emoji}`;
    if (nomes.length <= 4) return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]} reagiram com ${emoji}`;
    return `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3} reagiram com ${emoji}`;
  }

  const SVG_REAGIR = `<svg class="pc-reac-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11v1a10 10 0 1 1-9-10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><circle cx="9" cy="9.5" r=".9" fill="currentColor" stroke="none"/><circle cx="15" cy="9.5" r=".9" fill="currentColor" stroke="none"/><path d="M16 5h6"/><path d="M19 2v6"/></svg>`;

  function renderConteudoBarraReacoes(reacoes, { pecaId, hid = "", compacto = false } = {}) {
    const itens = resumirReacoesCliente(reacoes);
    const attrHid = hid ? ` data-reac-hid="${esc(hid)}"` : "";
    const pills = itens.map(it => `
      <button type="button" class="pc-reac-pill${it.euReagi ? " eu" : ""}" data-reagir-emoji="${esc(it.emoji)}" data-reac-peca="${esc(pecaId)}"${attrHid} title="${esc(formatarQuemReagiu(it.nomes, it.emoji))}" aria-pressed="${it.euReagi ? "true" : "false"}">
        <span class="pc-reac-em" aria-hidden="true">${it.emoji}</span>
        <span class="pc-reac-cnt">${it.total}</span>
      </button>`).join("");
    const btnAdd = `<button type="button" class="pc-reac-add" data-reagir-abrir="${esc(pecaId)}"${attrHid} title="${hid ? "Reagir a este comentário com emoji" : "Reagir a esta peça com emoji"}" aria-label="Adicionar reação">${SVG_REAGIR}</button>`;
    return `${pills}${btnAdd}`;
  }

  function renderBarraReacoes(reacoes, { pecaId, hid = "", compacto = false } = {}) {
    const attrHid = hid ? ` data-reac-hid="${esc(hid)}"` : "";
    return `<div class="pc-reac-bar${compacto ? " pc-reac-sm" : ""}" data-reac-bar="${esc(pecaId)}"${attrHid}>${renderConteudoBarraReacoes(reacoes, { pecaId, hid, compacto })}</div>`;
  }

  function renderResumoReacoesGrade(reacoes) {
    const itens = resumirReacoesCliente(reacoes);
    if (!itens.length) return "";
    const top = itens.slice(0, 3);
    const extras = itens.length - top.length;
    return `<div class="pc-gal-reac">${top.map(it => `<span class="pc-gal-reac-pill${it.euReagi ? " eu" : ""}" title="${esc(formatarQuemReagiu(it.nomes, it.emoji))}">${it.emoji} ${it.total}</span>`).join("")}${extras > 0 ? `<span class="pc-gal-reac-more">+${extras}</span>` : ""}</div>`;
  }

  let reacPopEl = null;
  let reacPopCtx = null;

  function fecharPickerReacoes() {
    if (reacPopEl) reacPopEl.hidden = true;
    reacPopCtx = null;
  }

  function garantirPickerReacoes() {
    if (reacPopEl) return reacPopEl;
    reacPopEl = document.createElement("div");
    reacPopEl.className = "pc-reac-pop";
    reacPopEl.hidden = true;
    reacPopEl.setAttribute("role", "dialog");
    reacPopEl.setAttribute("aria-label", "Escolher reação");
    document.body.appendChild(reacPopEl);

    reacPopEl.addEventListener("click", ev => {
      const btnMais = ev.target.closest("[data-pick-mais]");
      if (btnMais && reacPopCtx) {
        ev.stopPropagation();
        const { pecaId, hid, barEl, disparar, anchorBtn } = reacPopCtx;
        fecharPickerReacoes();
        if (window.QZ_Emoji && typeof window.QZ_Emoji.abrir === "function") {
          window.QZ_Emoji.abrir(anchorBtn || barEl, {
            onSelect: emoji => disparar(pecaId, hid, emoji, barEl),
          });
        }
        return;
      }
      const btn = ev.target.closest("[data-pick-emoji]");
      if (!btn || !reacPopCtx) return;
      ev.stopPropagation();
      const { pecaId, hid, barEl, disparar } = reacPopCtx;
      const emoji = btn.dataset.pickEmoji;
      fecharPickerReacoes();
      disparar(pecaId, hid, emoji, barEl);
    });

    document.addEventListener("click", ev => {
      if (!reacPopEl || reacPopEl.hidden) return;
      if (reacPopEl.contains(ev.target)) return;
      if (ev.target.closest("[data-reagir-abrir]")) return;
      fecharPickerReacoes();
    });

    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && reacPopEl && !reacPopEl.hidden) fecharPickerReacoes();
    });

    return reacPopEl;
  }

  function abrirPickerReacoes(anchorBtn, { pecaId, hid, reacoesAtuais, barEl, disparar }) {
    const pop = garantirPickerReacoes();
    if (!pop.hidden && reacPopCtx && reacPopCtx.pecaId === pecaId && reacPopCtx.hid === hid) {
      fecharPickerReacoes();
      return;
    }
    const meuLogin = String(base?.login || "").trim().toLowerCase();
    const mapa = normalizarReacoesCliente(reacoesAtuais);
    const temPickerCompleto = Boolean(window.QZ_Emoji && typeof window.QZ_Emoji.abrir === "function");
    pop.innerHTML = `<div class="pc-reac-pop-grid">${EMOJIS_REACAO_UI.map(em => {
      const eu = Boolean(meuLogin && (mapa[em] || []).some(x => x.login === meuLogin));
      return `<button type="button" class="pc-reac-pick${eu ? " eu" : ""}" data-pick-emoji="${esc(em)}" title="${eu ? "Remover reação" : "Reagir com"} ${em}" aria-pressed="${eu ? "true" : "false"}">${em}</button>`;
    }).join("")}</div>${temPickerCompleto ? `<button type="button" class="pc-reac-more-btn" data-pick-mais>+ Mais emojis…</button>` : ""}`;
    reacPopCtx = { pecaId, hid, barEl, disparar, anchorBtn };
    pop.hidden = false;
    const rect = anchorBtn.getBoundingClientRect();
    const popW = pop.offsetWidth || 296;
    const popH = pop.offsetHeight || 156;
    const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.left));
    const espacoAbaixo = window.innerHeight - rect.bottom;
    const top = espacoAbaixo >= popH + 12 ? rect.bottom + 6 : Math.max(10, rect.top - popH - 6);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  function alternarReacaoLocal(reacoesAtuais, emoji) {
    const meuLogin = String(base?.login || "").trim().toLowerCase();
    const meuNome = String(base?.nome || base?.login || "").trim();
    const mapa = normalizarReacoesCliente(reacoesAtuais);
    if (!meuLogin || !emojiValidoCliente(emoji)) return { ok: false, mapa };
    const lista = mapa[emoji] || [];
    if (lista.some(x => x.login === meuLogin)) {
      const rest = lista.filter(x => x.login !== meuLogin);
      if (rest.length) mapa[emoji] = rest;
      else delete mapa[emoji];
      return { ok: true, mapa };
    }
    let qtd = 0;
    for (const arr of Object.values(mapa)) {
      if (arr.some(x => x.login === meuLogin)) qtd += 1;
    }
    if (qtd >= MAX_REACOES_UI) {
      return { ok: false, msg: `Você já usou o limite de ${MAX_REACOES_UI} emojis diferentes neste item. Remova um para escolher outro.`, mapa };
    }
    mapa[emoji] = [...lista, { login: meuLogin, nome: meuNome, em: new Date().toISOString() }];
    return { ok: true, mapa };
  }

  function localizarAlvoReacao(peca, hid) {
    if (!peca) return null;
    if (!hid) return { tipo: "peca", obj: peca };
    const hist = Array.isArray(peca.historico) ? peca.historico : [];
    const idx = hist.findIndex((h, i) => String(h?.id || `${peca.id}_${i}`) === String(hid));
    if (idx < 0) return null;
    return { tipo: "hist", obj: hist[idx], idx };
  }

  async function tratarCliqueReacao(ev, { obterPeca, sincronizarPeca, toastFn }) {
    const btnAdd = ev.target.closest("[data-reagir-abrir]");
    const btnPill = ev.target.closest("[data-reagir-emoji]");
    if (!btnAdd && !btnPill) return false;
    ev.stopPropagation();

    const disparar = async (pecaId, hid, emoji, barEl) => {
      const peca = obterPeca(pecaId);
      const alvo = localizarAlvoReacao(peca, hid);
      if (!peca || !alvo) return;
      const anterior = normalizarReacoesCliente(alvo.obj.reacoes);
      const ot = alternarReacaoLocal(anterior, emoji);
      if (!ot.ok) {
        if (ot.msg && typeof toastFn === "function") toastFn(ot.msg);
        return;
      }
      alvo.obj.reacoes = ot.mapa;
      const compacto = Boolean(hid);
      if (barEl) {
        barEl.innerHTML = renderConteudoBarraReacoes(ot.mapa, { pecaId, hid, compacto });
        const pillAtiva = barEl.querySelector(`[data-reagir-emoji="${CSS.escape(emoji)}"]`);
        if (pillAtiva) {
          pillAtiva.classList.add("pc-reac-pop-anim");
          setTimeout(() => pillAtiva.classList.remove("pc-reac-pop-anim"), 260);
        }
      }
      try {
        const r = await api("peca.reagir", { id: pecaId, emoji, ...(hid ? { hid } : {}) });
        if (r?.peca && typeof sincronizarPeca === "function") {
          sincronizarPeca(r.peca);
        }
        if (r?.reacoes) {
          alvo.obj.reacoes = normalizarReacoesCliente(r.reacoes);
          if (barEl) barEl.innerHTML = renderConteudoBarraReacoes(alvo.obj.reacoes, { pecaId, hid, compacto });
        }
      } catch (e) {
        alvo.obj.reacoes = anterior;
        if (barEl) barEl.innerHTML = renderConteudoBarraReacoes(anterior, { pecaId, hid, compacto });
        if (typeof toastFn === "function") toastFn(e.message || "Não foi possível salvar a reação.");
      }
    };

    if (btnAdd) {
      const pecaId = btnAdd.dataset.reagirAbrir;
      const hid = btnAdd.dataset.reacHid || "";
      const peca = obterPeca(pecaId);
      const alvo = localizarAlvoReacao(peca, hid);
      if (!peca || !alvo) return true;
      const barEl = btnAdd.closest("[data-reac-bar]");
      abrirPickerReacoes(btnAdd, { pecaId, hid, reacoesAtuais: alvo.obj.reacoes, barEl, disparar });
      return true;
    }

    if (btnPill) {
      const pecaId = btnPill.dataset.reacPeca;
      const hid = btnPill.dataset.reacHid || "";
      const emoji = btnPill.dataset.reagirEmoji;
      const barEl = btnPill.closest("[data-reac-bar]");
      await disparar(pecaId, hid, emoji, barEl);
      return true;
    }

    return false;
  }
