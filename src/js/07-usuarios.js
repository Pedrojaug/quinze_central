  // ---------- Módulo aberto, usuários e permissões (somente no site) ----------
  // Módulos, abas, perfis e permissões vêm do registro central (api/_modules.js).
  // A página só esconde o que não é liberado; quem decide de verdade é o servidor.
  let TAB_NAMES = {dash:"Dashboard", cli:"Clientes", onb:"Onboarding", prop:"Propostas", agenda:"Agenda", prod:"Dados consolidados", team:"Equipe e ajustes", users:"Usuários"};
  const TAB_MOD = {users:"administrativo"};
  let usrList = [], pessoasList = [], PERFIS = {};

  async function loadMe(){
    if (!IS_SITE) return;
    try { const r = await fetch("/api/me", {credentials:"same-origin"}); if (!r.ok) return; ME = await r.json(); } catch { return; }
    if (ME.trocarSenha) { location.href = "/"; return; }
    if (ehGestaoMe()) {
      unlocked = true;
      try { sessionStorage.setItem("carteira-edit", "1"); } catch {}
      renderLock();
    }
    (ME.modulos || []).forEach(m => { TAB_NAMES[m.id] = m.nome; TAB_MOD[m.id] = m.modulo; if (m.arquivo) QZ_montar(m); });
    document.querySelectorAll("nav.tabs button").forEach(b => { if (!TAB_MOD[b.dataset.tab]) TAB_MOD[b.dataset.tab] = "atendimento"; });
    const areas = ME.areas || [];
    const hashTab = (location.hash || "").slice(1);
    const hashTabBase = hashTab.split("?")[0];
    const mQuery = new URLSearchParams(location.search).get("m");
    const modPorHash = hashTabBase && TAB_MOD[hashTabBase] ? TAB_MOD[hashTabBase] : "";
    const areaHash = modPorHash ? areas.find(a => a.id === modPorHash && !a.emBreve && (a.abas || []).includes(hashTabBase)) : null;
    if (areaHash && mQuery && mQuery !== modPorHash) {
      modAtual = modPorHash;
      try { history.replaceState(null, "", `/app?m=${encodeURIComponent(modAtual)}#${hashTab}`); } catch {}
    } else {
      modAtual = mQuery || modPorHash || (areas.find(a => !a.emBreve) || {}).id || "atendimento";
    }
    const area = areas.find(a => a.id === modAtual && !a.emBreve);
    semAcesso = !area;
    const allowed = new Set(area ? area.abas : []);
    const titulo = !area
      ? "Central Quinze"
      : modAtual === "atendimento"
        ? (allowed.size === 1 && allowed.has("briefings") ? "Briefings" : (allowed.has("dash") || allowed.has("cli") ? "Carteira de clientes" : "Atendimento"))
        : area.nome.replace(/^\d+\s*/, "");
    $("#modTitle").textContent = titulo; document.title = titulo + " · Central Quinze";
    document.querySelectorAll("nav.tabs button").forEach(b => { b.hidden = !allowed.has(b.dataset.tab); });
    // Ordem das abas pelo registro (abas que mudaram de módulo entram na posição certa) e grupos lado a lado (ex.: "Equipe").
    { const ORD = {}, GRP = {}; (ME.modulos || []).forEach(m => { ORD[m.id] = m.ordem; GRP[m.id] = m.grupo; });
      const nav = document.querySelector("nav.tabs"); const bts = [...nav.querySelectorAll("button[data-tab]")];
      bts.sort((a, b) => (ORD[a.dataset.tab] ?? 999) - (ORD[b.dataset.tab] ?? 999)).forEach(b => nav.appendChild(b));
      nav.querySelectorAll(".navgrp").forEach(x => x.remove());
      let ult = null;
      bts.filter(b => !b.hidden).forEach(b => { const g = GRP[b.dataset.tab] || null;
        if (g && g !== ult) b.insertAdjacentHTML("beforebegin", `<span class="navgrp" style="align-self:center;font-size:12px;font-weight:600;color:var(--ink2);padding:0 2px 0 10px;border-left:1px solid var(--line)">${esc(g)}:</span>`);
        ult = g; }); }
    const atalho = document.getElementById("atalhoProd"); if (atalho) atalho.hidden = !(ME.abas || []).includes("prod") || modAtual !== "atendimento";
    $("#lockBtn").hidden = modAtual !== "atendimento" || !["dash", "cli", "onb", "prop"].some(t => allowed.has(t));
    const devMenu = document.getElementById("qzMenuDev");
    if (devMenu) devMenu.hidden = !ME.isDev;
    const supMenu = document.getElementById("qzMenuSuporte");
    if (supMenu) supMenu.href = `/suporte?origem=${encodeURIComponent(modAtual || "")}&url=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
    atualizarBotaoPerfilHeader();
    iniciarModalMeuPerfil();
    iniciarMenuUsuarioHeader();
    const st = $("#syncTxt"); if (st && ME.nome) st.title = ME.login;
    if (semAcesso) { $("#subtitle").hidden = false; $("#subtitle").textContent = "Sem acesso a este módulo"; showSections(currentTab()); return; }
    const defTab = hashTabBase || (modAtual === "operacao" && allowed.has("kanban") ? "kanban" : (modAtual === "minhas_tarefas" && allowed.has("tarefas") ? "tarefas" : ""));
    const want = defTab && document.querySelector(`nav.tabs button[data-tab="${defTab}"]`);
    const sel = document.querySelector('nav.tabs button[aria-selected="true"]');
    if (want && !want.hidden) want.click();
    else if (!sel || sel.hidden) { const first = [...document.querySelectorAll("nav.tabs button")].find(b => !b.hidden); if (first) first.click(); }
    renderAll();
    if (modAtual !== "atendimento") { $("#subtitle").textContent = ""; $("#subtitle").hidden = true; }
    if (allowed.has("users") && ehGestaoMe()) loadUsers();
    iniciarSininhoNotificacoes();
  }

  // ---------- Central unificada de notificações e pop-up de avisos (modulos/notificacoes.js) ----------
  function iniciarSininhoNotificacoes(){
    if (!window.QZ_Notif) return;
    window.QZ_Notif.iniciar({
      contexto: "app",
      usuario: ME,
      obterModAtual: () => modAtual,
      toast,
      fecharOutrosMenus: () => {
        const umPop = document.getElementById("qzUserMenuPop");
        const umBtn = document.getElementById("qzUserMenuBtn");
        if (umPop) umPop.hidden = true;
        if (umBtn) umBtn.setAttribute("aria-expanded", "false");
      },
    });
  }
  async function usrApi(method, body, q){
    const r = await fetch("/api/users" + (q || ""), {method, credentials:"same-origin", headers:{"content-type":"application/json"}, body: body ? JSON.stringify(body) : undefined});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não deu para salvar. Tente de novo.");
    return j;
  }
  async function loadUsers(){
    try {
      const j = await usrApi("GET");
      usrList = j.users || [];
      pessoasList = j.pessoas || [];
      PERFIS = j.perfis || {};
      if (j.modulos) j.modulos.forEach(m => { TAB_NAMES[m.id] = m.nome; TAB_MOD[m.id] = m.modulo; });
    } catch { return; }
    try { renderTeam(); } catch {}
  }
  window.addEventListener("qz:usuarios-atualizados", ev => {
    const det = ev?.detail || {};
    if (Array.isArray(det.users)) usrList = det.users;
    if (Array.isArray(det.pessoas)) pessoasList = det.pessoas;
    if (det.perfis) PERFIS = det.perfis;
    try { renderTeam(); } catch {}
  });
  // Agrupamento de permissões por módulo para UI limpa e organizada
  const AVATAR_PALETTE = [
    ["#0660FF", "#0049CC"],
    ["#0E8A7B", "#0A695E"],
    ["#7E22CE", "#581C87"],
    ["#D97706", "#B45309"],
    ["#E11D48", "#BE123C"],
    ["#2563EB", "#1D4ED8"],
    ["#059669", "#047857"],
    ["#9333EA", "#6B21A8"],
    ["#EA580C", "#C2410C"],
    ["#0284C7", "#0369A1"],
  ];
  function userColorPair(seed){
    const s = String(seed || "").toLowerCase();
    let h = 0;
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
  }
  function userInitials(nome, login){
    const txt = String(nome || login || "").trim();
    if (!txt) return "?";
    const clean = txt.replace(/@.*$/, "").replace(/[._-]/g, " ").trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  window.QZ_userInitials = userInitials;
  window.QZ_userColorPair = userColorPair;

  function renderAvatarContent(el, { nome, login, avatar }){
    if (!el) return;
    if (avatar && /^data:image\//.test(avatar)) {
      el.style.background = "var(--muted-bg)";
      el.innerHTML = `<img src="${esc(avatar)}" alt="${esc(nome || login || "")}">`;
    } else {
      const [c1, c2] = userColorPair(login || nome);
      el.style.background = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
      el.textContent = userInitials(nome, login);
    }
  }

  function atualizarBotaoPerfilHeader(){
    if (!ME) return;
    const who = document.getElementById("whoami");
    if (who) who.textContent = ME.nome || ME.login;
    const av = document.getElementById("whoamiAv");
    if (av) renderAvatarContent(av, ME);
    const mHead = document.getElementById("qzUserMenuHead");
    const mPerf = document.getElementById("qzMenuPerfil");
    if (mPerf) mPerf.textContent = ME.perfil ? "Cargo: " + ME.perfil : "";
    if (mHead) mHead.hidden = !ME.perfil;
  }

  function comprimirImagemAvatar(file){
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
        return reject(new Error("Escolha uma imagem JPG, PNG ou WebP."));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Imagem inválida."));
        img.onload = () => {
          const size = 256;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - minSide) / 2);
          const sy = Math.max(0, (img.height - minSide) / 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          let dataUrl = canvas.toDataURL("image/webp", 0.88);
          if (!/^data:image\/webp/.test(dataUrl)) {
            dataUrl = canvas.toDataURL("image/jpeg", 0.88);
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function iniciarMenuUsuarioHeader(){
    const wrap = document.getElementById("qzUserMenuWrap");
    const btn = document.getElementById("qzUserMenuBtn");
    const pop = document.getElementById("qzUserMenuPop");
    if (!wrap || !btn || !pop || btn._umBound) return;
    btn._umBound = true;
    const fechar = () => {
      pop.hidden = true;
      btn.setAttribute("aria-expanded", "false");
    };
    btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const np = document.getElementById("qzNotifPop");
      if (np) np.hidden = true;
      const supLink = document.getElementById("qzMenuSuporte");
      if (supLink) supLink.href = `/suporte?origem=${encodeURIComponent(modAtual || "")}&url=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
      const abrir = pop.hidden;
      pop.hidden = !abrir;
      btn.setAttribute("aria-expanded", abrir ? "true" : "false");
    });
    pop.addEventListener("click", ev => {
      if (ev.target.closest("#whoamiBtn") || ev.target.closest("a.qz-um-item")) fechar();
    });
    document.addEventListener("click", ev => {
      if (!pop.hidden && !wrap.contains(ev.target)) fechar();
    });
    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && !pop.hidden) { fechar(); btn.focus(); }
    });
  }

  function iniciarModalMeuPerfil(){
    const btn = document.getElementById("whoamiBtn");
    const dlg = document.getElementById("dlgProfile");
    const frm = document.getElementById("frmProfile");
    if (!btn || !dlg || !frm || btn._profBound) return;
    btn._profBound = true;

    let draftAvatar = null;
    const prevEl = document.getElementById("profAvPreview");
    const rmBtn = document.getElementById("profBtnRemove");
    const pickBtn = document.getElementById("profBtnPick");
    const fileIn = document.getElementById("profFileIn");
    const nomeIn = document.getElementById("profNome");
    const loginIn = document.getElementById("profLogin");
    const perfilIn = document.getElementById("profPerfil");
    const msgEl = document.getElementById("profMsg");
    const saveBtn = document.getElementById("profSave");

    const atualizarPreviewModal = () => {
      renderAvatarContent(prevEl, { nome: nomeIn.value.trim() || ME?.nome, login: ME?.login, avatar: draftAvatar });
      rmBtn.hidden = !draftAvatar;
    };

    btn.addEventListener("click", () => {
      if (!ME) return;
      draftAvatar = ME.avatar || null;
      nomeIn.value = ME.nome || ME.login || "";
      if (loginIn) loginIn.value = ME.login || "";
      if (perfilIn) perfilIn.value = ME.perfil || ME.funcao || "";
      msgEl.textContent = "";
      atualizarPreviewModal();
      dlg.showModal();
      setTimeout(() => nomeIn.focus(), 30);
    });

    nomeIn.addEventListener("input", () => {
      if (!draftAvatar) atualizarPreviewModal();
    });

    pickBtn.addEventListener("click", () => fileIn.click());
    fileIn.addEventListener("change", async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      if (!f) return;
      msgEl.textContent = "";
      try {
        draftAvatar = await comprimirImagemAvatar(f);
        atualizarPreviewModal();
      } catch (e) {
        msgEl.textContent = e.message || "Erro ao processar a foto.";
      }
    });

    rmBtn.addEventListener("click", () => {
      draftAvatar = null;
      atualizarPreviewModal();
    });

    document.getElementById("profCancel").addEventListener("click", () => dlg.close());

    frm.addEventListener("submit", async ev => {
      ev.preventDefault();
      const novoNome = nomeIn.value.trim();
      if (novoNome.length < 2) {
        msgEl.textContent = "O nome precisa ter pelo menos 2 caracteres.";
        nomeIn.focus();
        return;
      }
      saveBtn.disabled = true;
      msgEl.textContent = "";
      try {
        const r = await fetch("/api/me", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ nome: novoNome, avatar: draftAvatar }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Não foi possível salvar seu perfil.");
        ME.nome = j.nome || novoNome;
        ME.avatar = j.avatar || null;
        const devMenu = document.getElementById("qzMenuDev");
    if (devMenu) devMenu.hidden = !ME.isDev;
    const supMenu = document.getElementById("qzMenuSuporte");
    if (supMenu) supMenu.href = `/suporte?origem=${encodeURIComponent(modAtual || "")}&url=${encodeURIComponent(location.pathname + location.search + location.hash)}`;
    atualizarBotaoPerfilHeader();
        if (window.QZ_atualizarPerfilLocalPecas) {
          window.QZ_atualizarPerfilLocalPecas({ login: ME.login, nome: ME.nome, avatar: ME.avatar });
        }
        if (allowedUsersLoaded()) loadUsers();
        dlg.close();
        toast("Perfil atualizado!");
      } catch (e) {
        msgEl.textContent = e.message || "Erro ao salvar.";
      } finally {
        saveBtn.disabled = false;
      }
    });
  }
  function allowedUsersLoaded(){
    const b = document.querySelector('nav.tabs button[data-tab="users"]');
    return !!(b && !b.hidden && ehGestaoMe());
  }
  // Equipe e ajustes: "criar acesso" a partir do nome da equipe abre o drawer de Novo usuário no módulo Usuários.
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-criaracesso]"); if (!b) return;
    const nome = b.dataset.criaracesso.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, c) => a + c.toUpperCase());
    const tab = document.querySelector('nav.tabs button[data-tab="users"]'); if (tab && !tab.hidden) tab.click();
    const abrir = () => window.dispatchEvent(new CustomEvent("qz:abrir-novo-usuario", { detail: { nome, funcao: b.dataset.perfil || "atendimento" } }));
    setTimeout(abrir, 40);
    toast("Complete o e-mail ou usuário e crie o acesso");
  });

