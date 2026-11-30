// Inicialização do Painel Dev (/dev)
(function () {
  const DEV = (window.__QZ_DEV = window.__QZ_DEV || {});
  const { esc } = DEV;

  function iniciarTema() {
    const paint = t => {
      const dark = t === "dark";
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      const m = document.querySelector('meta[name="color-scheme"]');
      if (m) m.content = dark ? "dark" : "light";
      const b = document.getElementById("qzThemeBtn");
      if (b) {
        b.setAttribute("aria-pressed", String(dark));
        b.textContent = dark ? "🌙 Tema: Escuro" : "☀️ Tema: Claro";
        const rotulo = dark ? "Tema atual: Escuro. Clique para mudar para Claro" : "Tema atual: Claro. Clique para mudar para Escuro";
        b.title = rotulo;
        b.setAttribute("aria-label", rotulo);
      }
    };
    paint(document.documentElement.dataset.theme);
    document.getElementById("qzThemeBtn")?.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("qz-theme", next); } catch {}
      paint(next);
    });
    window.addEventListener("storage", ev => {
      if (!ev || ev.key === "qz-theme") paint(ev?.newValue);
    });
  }

  function iniciarMenuUsuario(u) {
    const who = document.getElementById("whoami");
    if (who) who.textContent = u.nome || u.login || "Dev";
    const av = document.getElementById("whoamiAv");
    if (av) {
      if (u.avatar && /^data:image\//.test(u.avatar)) av.innerHTML = `<img src="${esc(u.avatar)}" alt="${esc(u.nome || u.login || "")}">`;
      else {
        const p = String(u.nome || u.login || "").trim().replace(/@.*$/, "").replace(/[._-]/g, " ").trim().split(/\s+/).filter(Boolean);
        av.textContent = (!p.length ? "?" : p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
      }
    }
    const mHead = document.getElementById("qzUserMenuHead");
    const mPerf = document.getElementById("qzMenuPerfil");
    if (mPerf) mPerf.textContent = u.perfil ? "Cargo: " + u.perfil : "";
    if (mHead) mHead.hidden = !u.perfil;

    const btn = document.getElementById("qzUserMenuBtn");
    const pop = document.getElementById("qzUserMenuPop");
    if (btn && pop && !btn._bound) {
      btn._bound = true;
      const setOpen = open => { pop.hidden = !open; btn.setAttribute("aria-expanded", String(open)); };
      btn.addEventListener("click", ev => { ev.stopPropagation(); setOpen(pop.hidden); });
      document.addEventListener("click", ev => { if (!pop.hidden && !ev.target.closest("#qzUserMenuWrap")) setOpen(false); });
      document.addEventListener("keydown", ev => { if (ev.key === "Escape" && !pop.hidden) setOpen(false); });
    }
    const nw = document.getElementById("qzNotifWrap"), nb = document.getElementById("qzNotifBtn"), np = document.getElementById("qzNotifPop"), nBadge = document.getElementById("qzNotifBadge");
    if (nw && nb && np && !nb._bound) {
      nb._bound = true;
      nw.hidden = false;
      fetch("/api/m?r=pecas/notificacoes", { credentials: "same-origin" }).then(r => r.ok ? r.json() : null).then(nRes => {
        const tot = Number(nRes?.total || 0);
        if (nBadge) { nBadge.textContent = tot > 99 ? "99+" : String(tot); nBadge.hidden = !tot; }
        nb._itens = Array.isArray(nRes?.itens) ? nRes.itens : [];
      }).catch(() => {});
      nb.addEventListener("click", ev => {
        ev.stopPropagation();
        if (!np.hidden) { np.hidden = true; return; }
        const itens = nb._itens || [];
        np.innerHTML = itens.length ? itens.map(i => `<a class="qz-um-item" href="/app?m=pecas">${esc(i.titulo || i.texto || "Notificação")}</a>`).join("") : '<div class="qz-sub" style="padding:12px">Sem novas notificações.</div>';
        np.hidden = false;
      });
      document.addEventListener("click", ev => { if (!np.hidden && !ev.target.closest("#qzNotifWrap")) np.hidden = true; });
    }
  }

  async function init() {
    iniciarTema();
    const root = document.getElementById("devApp");
    const quemEl = document.getElementById("devQuem");
    const tabsRow = document.getElementById("devTabsRow");
    const navTabs = document.getElementById("devNavTabs");

    let meta;
    try {
      meta = await DEV.api("meta");
    } catch (e) {
      if (quemEl) quemEl.textContent = "Erro ao autenticar.";
      if (root) root.innerHTML = `<div class="note warn">${esc(e.message || "Erro ao carregar Painel Dev.")}</div>`;
      return;
    }

    const u = meta.usuario || {};
    iniciarMenuUsuario(u);
    if (!meta.isDev) {
      if (quemEl) quemEl.textContent = `${u.nome || u.login || ""} · Sem acesso`;
      if (root) {
        root.innerHTML = `
          <div class="dev-denied">
            <h2>Acesso restrito ao desenvolvimento</h2>
            <p class="muted" style="margin:0 0 18px">Este painel é exclusivo da conta de desenvolvimento. Para abrir ou acompanhar seus chamados, use a página de suporte.</p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
              <a class="btn primary" href="/suporte" style="text-decoration:none">🛠️ Ir para Suporte</a>
              <a class="btn" href="/?modulos=1" style="text-decoration:none">Voltar aos módulos</a>
            </div>
          </div>
        `;
      }
      return;
    }

    if (quemEl) quemEl.textContent = `${u.nome || u.login} (${u.login}) · Exclusivo Dev`;

    // Estrutura de abas pronta para receber novas ferramentas dev no futuro
    const abasDev = [
      { id: "suporte", rotulo: "🎫 Tickets de Suporte" },
    ];
    navTabs.innerHTML = abasDev.map((a, idx) => `
      <button type="button" role="tab" data-dev-tab="${esc(a.id)}" aria-selected="${idx === 0}">${esc(a.rotulo)}</button>
    `).join("");
    tabsRow.hidden = false;

    const state = { meta };
    root.innerHTML = `<section id="devSecSuporte"></section>`;
    DEV.montarSuporteLista(document.getElementById("devSecSuporte"), state);
  }

  init();
})();
