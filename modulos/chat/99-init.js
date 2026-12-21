// Montagem global da gaveta, delegação de eventos, atalhos (Alt+C / Esc) e API window.QZ_Chat.
function chatAplicarLarguraDrawer(drawer, px = CHAT_ST.larguraPx) {
  if (!drawer || !drawer.style) return;
  const vw = Number(window.innerWidth) || 1440;
  if (vw <= 760) {
    drawer.style.width = "";
    return;
  }
  if (!px || px <= 0) {
    drawer.style.width = "";
    return;
  }
  const minW = Math.min(640, Math.round(vw * 0.85));
  const maxW = Math.round(vw * 0.98);
  const clamped = Math.max(minW, Math.min(maxW, Math.round(px)));
  drawer.style.width = `${clamped}px`;
}

function chatVincularRedimensionamento(drawer) {
  const handle = document.getElementById("qzcResizer");
  if (!handle || handle.dataset?.bound) return;
  if (handle.dataset) handle.dataset.bound = "1";

  let arrastando = false;
  let pointerId = null;

  handle.addEventListener("pointerdown", ev => {
    const vw = Number(window.innerWidth) || 1440;
    if (vw <= 760) return;
    ev.preventDefault();
    arrastando = true;
    pointerId = ev.pointerId;
    drawer.classList.add("is-resizing");
    if (document.body?.style) document.body.style.cursor = "ew-resize";
    try { handle.setPointerCapture(pointerId); } catch {}
  });

  handle.addEventListener("pointermove", ev => {
    if (!arrastando || !drawer.style) return;
    const vw = Number(window.innerWidth) || 1440;
    const novaLargura = vw - ev.clientX;
    const minW = Math.min(640, Math.round(vw * 0.85));
    const maxW = Math.round(vw * 0.98);
    const clamped = Math.max(minW, Math.min(maxW, Math.round(novaLargura)));
    CHAT_ST.larguraPx = clamped;
    drawer.style.width = `${clamped}px`;
  });

  const encerrar = () => {
    if (!arrastando) return;
    arrastando = false;
    drawer.classList.remove("is-resizing");
    if (document.body?.style) document.body.style.cursor = "";
    try { if (pointerId !== null) handle.releasePointerCapture(pointerId); } catch {}
    pointerId = null;
    if (CHAT_ST.larguraPx > 0) {
      try { localStorage.setItem("qz-chat-width", String(CHAT_ST.larguraPx)); } catch {}
    }
  };

  handle.addEventListener("pointerup", encerrar);
  handle.addEventListener("pointercancel", encerrar);

  handle.addEventListener("dblclick", () => {
    CHAT_ST.larguraPx = 0;
    if (drawer.style) drawer.style.width = "";
    try { localStorage.removeItem("qz-chat-width"); } catch {}
  });

  if (typeof window.addEventListener === "function") {
    window.addEventListener("resize", () => {
      if (CHAT_ST.aberto) chatAplicarLarguraDrawer(drawer);
    });
  }
}

function chatGarantirDrawer() {
  let drawer = document.getElementById("qzChatDrawer");
  if (drawer) return drawer;

  const backdrop = document.createElement("div");
  backdrop.id = "qzChatBackdrop";
  backdrop.className = "qzc-backdrop";
  backdrop.addEventListener("click", () => chatFecharDrawer());
  document.body.appendChild(backdrop);

  drawer = document.createElement("aside");
  drawer.id = "qzChatDrawer";
  drawer.className = "qzc-drawer";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-label", "Chat Interno da Central Quinze");
  drawer.innerHTML = `
    <div class="qzc-resizer" id="qzcResizer" title="Arraste para redimensionar o chat (duplo clique restaura)"></div>
    <div class="qzc-side">
      <div class="qzc-side-top">
        <div class="qzc-side-title">
          <h2><span class="qzc-status-dot off" id="qzcOnlineDot"></span> Chat Interno</h2>
          <div class="qzc-side-tools">
            <button type="button" class="qzc-icbtn" id="qzcSomBtn" title="Som de alertas">🔊</button>
            <button type="button" class="qzc-icbtn" id="qzcDeskBtn" title="Alertas na área de trabalho" hidden>🖥️</button>
            <button type="button" class="qzc-icbtn" data-qzc-modal="novo-grupo" title="Novo grupo">➕</button>
          </div>
        </div>
        <input type="search" class="qzc-filter" id="qzcSideFiltro" placeholder="Filtrar canais e pessoas…">
      </div>
      <div class="qzc-nav" id="qzcNav"></div>
    </div>
    <div class="qzc-main">
      <div class="qzc-head" id="qzcHead"></div>
      <div class="qzc-body-wrap">
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;min-height:0">
          <div class="qzc-msgs" id="qzcMsgs"></div>
          <div class="qzc-typing" id="qzcTyping"></div>
          <div class="qzc-comp" id="qzcComp"></div>
        </div>
        <div id="qzcPainelSlot" style="display:flex"></div>
      </div>
      <div id="qzcModalSlot"></div>
    </div>
  `;
  document.body.appendChild(drawer);
  chatAplicarLarguraDrawer(drawer);
  chatVincularRedimensionamento(drawer);

  document.getElementById("qzcSideFiltro")?.addEventListener("input", ev => {
    CHAT_ST.filtroSidebar = ev.target.value || "";
    chatRenderizarSidebar();
  });

  document.getElementById("qzcSomBtn")?.addEventListener("click", () => {
    if (window.QZ_Som && typeof window.QZ_Som.alternarAtivo === "function") {
      CHAT_ST.somAtivo = window.QZ_Som.alternarAtivo();
    } else {
      CHAT_ST.somAtivo = !CHAT_ST.somAtivo;
      try { localStorage.setItem("qz-chat-som", CHAT_ST.somAtivo ? "1" : "0"); } catch {}
    }
    chatRenderizarSidebar();
  });

  document.getElementById("qzcDeskBtn")?.addEventListener("click", async () => {
    if (!window.QZ_Som || typeof window.QZ_Som.alternarDesktop !== "function") return;
    const r = await window.QZ_Som.alternarDesktop();
    chatRenderizarSidebar();
    if (r.permissao === "denied") {
      chatMostrarToastSimples("Alertas bloqueados no navegador", "Libere as notificações deste site nas configurações do navegador.");
    } else if (r.ativo) {
      chatMostrarToastSimples("🖥️ Alertas na área de trabalho ativados", "Você será avisado mesmo quando estiver em outra aba ou aplicativo.", { sucesso: true });
    }
  });

  if (window.QZ_Som && typeof window.QZ_Som.onChange === "function" && !drawer.dataset?.qzSomSub) {
    if (drawer.dataset) drawer.dataset.qzSomSub = "1";
    window.QZ_Som.onChange(prefs => {
      CHAT_ST.somAtivo = Boolean(prefs?.ativo);
      if (CHAT_ST.aberto) chatRenderizarSidebar();
    });
  }

  drawer.addEventListener("click", async ev => {
    const t = ev.target;
    if (t.closest("[data-qzc-fechar]")) { chatFecharDrawer(); return; }
    if (t.closest("[data-qzc-voltar]")) {
      CHAT_ST.mobileChat = false;
      drawer.classList.remove("is-mobile-chat");
      return;
    }

    const bSec = t.closest("[data-qzc-sec]");
    if (bSec) {
      const k = bSec.dataset.qzcSec;
      CHAT_ST.colapsados[k] = !CHAT_ST.colapsados[k];
      chatRenderizarSidebar();
      return;
    }

    const bModal = t.closest("[data-qzc-modal]");
    if (bModal) {
      CHAT_ST.modal = bModal.dataset.qzcModal || "";
      chatRenderizarModal();
      return;
    }
    if (t.hasAttribute("data-qzc-modal-bg")) {
      CHAT_ST.modal = "";
      chatRenderizarModal();
      return;
    }

    const bChamar = t.closest("[data-qzc-chamar]");
    if (bChamar) {
      ev.stopPropagation();
      chatAbrirModalChamar({
        login: bChamar.dataset.qzcChamar,
        nome: bChamar.dataset.qzcChamarNome || "",
      });
      return;
    }

    const bDm = t.closest("[data-qzc-iniciar-dm]");
    if (bDm) {
      const lg = bDm.dataset.qzcIniciarDm;
      const r = await chatApiPost("dm", { login: lg }).catch(() => null);
      CHAT_ST.modal = "";
      if ((Number(window.innerWidth) || 1440) <= 760) CHAT_ST.painel = "";
      chatRenderizarModal();
      if (r?.canal?.id) {
        await chatCarregarCanais({ preservarAtual: true });
        await chatSelecionarCanal(r.canal.id);
      }
      return;
    }

    const bCanal = t.closest("[data-qzc-canal]");
    if (bCanal) {
      await chatSelecionarCanal(bCanal.dataset.qzcCanal);
      return;
    }

    const bPainel = t.closest("[data-qzc-painel]");
    if (bPainel) {
      const alvo = bPainel.dataset.qzcPainel;
      if (!alvo) {
        CHAT_ST.painel = "";
        CHAT_ST.painelFechadoManual = true;
      } else if (CHAT_ST.painel === alvo) {
        CHAT_ST.painel = alvo === "usuarios" ? "" : ((Number(window.innerWidth) || 1440) > 900 && !CHAT_ST.painelFechadoManual ? "usuarios" : "");
        if (!CHAT_ST.painel) CHAT_ST.painelFechadoManual = true;
      } else {
        CHAT_ST.painel = alvo;
        if (alvo === "usuarios") CHAT_ST.painelFechadoManual = false;
      }
      chatRenderizarHeader();
      chatRenderizarPainelLateral();
      if (CHAT_ST.painel === "membros" && CHAT_ST.canalAtualId) chatCarregarMembros(CHAT_ST.canalAtualId);
      return;
    }

    if (t.closest("[data-qzc-silenciar]")) {
      const c = chatObterCanal(CHAT_ST.canalAtualId);
      if (c) {
        const novo = !c.silenciado;
        await chatApiPost("silenciar", { canalId: c.id, silenciado: novo }).catch(() => {});
        c.silenciado = novo;
        chatRecalcularTotais();
        chatRenderizarHeader();
        chatRenderizarSidebar();
      }
      return;
    }

    if (t.closest("[data-qzc-carregar-mais]")) {
      await chatCarregarMensagens(CHAT_ST.canalAtualId, { carregarMais: true });
      return;
    }

    const bReag = t.closest("[data-qzc-reagir]");
    if (bReag) {
      chatApiPost("reagir", { id: bReag.dataset.qzcReagir, emoji: bReag.dataset.qzcEmoji }).catch(() => {});
      return;
    }

    const bAbrirReac = t.closest("[data-qzc-abrir-reac]");
    if (bAbrirReac) {
      chatAbrirPopoverReacao(bAbrirReac.dataset.qzcAbrirReac, bAbrirReac);
      return;
    }

    const bResp = t.closest("[data-qzc-responder]");
    if (bResp) {
      const msg = (CHAT_ST.mensagens[CHAT_ST.canalAtualId] || []).find(m => m.id === bResp.dataset.qzcResponder);
      if (msg) {
        CHAT_ST.replyTo = { id: msg.id, autorNome: msg.autorNome, preview: msg.texto || "Anexo" };
        chatRenderizarComposer();
        document.getElementById("qzcInput")?.focus();
      }
      return;
    }
    if (t.closest("[data-qzc-cancel-reply]")) {
      CHAT_ST.replyTo = null;
      chatRenderizarComposer();
      return;
    }

    const bEd = t.closest("[data-qzc-editar]");
    if (bEd) {
      CHAT_ST.editandoId = bEd.dataset.qzcEditar;
      chatRenderizarMensagens();
      document.getElementById("qzcEditInp")?.focus();
      return;
    }
    if (t.closest("[data-qzc-cancel-edit]")) {
      CHAT_ST.editandoId = "";
      chatRenderizarMensagens();
      return;
    }
    const bSalEd = t.closest("[data-qzc-salvar-edit]");
    if (bSalEd) {
      const novoTxt = String(document.getElementById("qzcEditInp")?.value || "").trim();
      await chatApiPost("editar", { id: bSalEd.dataset.qzcSalvarEdit, texto: novoTxt }).catch(() => {});
      CHAT_ST.editandoId = "";
      chatRenderizarMensagens();
      return;
    }

    const bExc = t.closest("[data-qzc-excluir]");
    if (bExc) {
      if (bExc.dataset.confirmado !== "1") {
        bExc.dataset.confirmado = "1";
        bExc.textContent = "✓";
        bExc.title = "Clique novamente para confirmar exclusão";
        setTimeout(() => { if (bExc.isConnected) { bExc.dataset.confirmado = ""; bExc.textContent = "🗑️"; } }, 3500);
        return;
      }
      await chatApiPost("excluir", { id: bExc.dataset.qzcExcluir }).catch(() => {});
      return;
    }

    const bSpeed = t.closest("[data-qzc-audio-speed]");
    if (bSpeed) {
      const audio = bSpeed.parentElement?.querySelector("audio");
      if (audio) {
        const rates = [1, 1.5, 2];
        const next = rates[(rates.indexOf(audio.playbackRate) + 1) % rates.length];
        audio.playbackRate = next;
        bSpeed.textContent = `${next}x`;
      }
      return;
    }

    const bLb = t.closest("[data-qzc-lightbox]");
    if (bLb) {
      const lb = document.createElement("div");
      lb.className = "qzc-lightbox";
      lb.innerHTML = `<img src="${chatEsc(bLb.dataset.qzcLightbox)}" alt="">`;
      lb.addEventListener("click", () => lb.remove());
      document.body.appendChild(lb);
      return;
    }

    const bIrMsg = t.closest("[data-qzc-ir-msg]");
    if (bIrMsg) {
      chatRolarParaMensagem(bIrMsg.dataset.qzcIrMsg);
      return;
    }

    if (t.closest("[data-qzc-anexar]")) { document.getElementById("qzcFileIn")?.click(); return; }
    if (t.closest("[data-qzc-gravar]")) { chatIniciarGravacaoAudio(); return; }
    if (t.closest("[data-qzc-rec-cancel]")) { chatFinalizarGravacaoAudio(false); return; }
    if (t.closest("[data-qzc-rec-send]")) { chatFinalizarGravacaoAudio(true); return; }

    const bEmoji = t.closest("[data-qzc-emoji]");
    if (bEmoji && window.QZ_Emoji && typeof window.QZ_Emoji.abrir === "function") {
      window.QZ_Emoji.abrir(bEmoji, { campo: document.getElementById("qzcInput"), manterAberto: true });
      return;
    }

    const bRemAtt = t.closest("[data-qzc-rem-att]");
    if (bRemAtt) {
      CHAT_ST.anexosPendentes.splice(Number(bRemAtt.dataset.qzcRemAtt), 1);
      chatRenderizarComposer();
      return;
    }

    if (t.closest("[data-qzc-add-membro]")) {
      const sel = document.getElementById("qzcAddMembroSel");
      if (sel?.value) {
        await chatApiPost("grupo.membros", { canalId: CHAT_ST.canalAtualId, acao: "adicionar", login: sel.value }).catch(() => {});
        await chatCarregarMembros(CHAT_ST.canalAtualId);
      }
      return;
    }
    const bRemMem = t.closest("[data-qzc-rem-membro]");
    if (bRemMem) {
      await chatApiPost("grupo.membros", { canalId: CHAT_ST.canalAtualId, acao: "remover", login: bRemMem.dataset.qzcRemMembro }).catch(() => {});
      await chatCarregarMembros(CHAT_ST.canalAtualId);
      return;
    }
    if (t.closest("[data-qzc-sair-grupo]")) {
      await chatApiPost("grupo.membros", { canalId: CHAT_ST.canalAtualId, acao: "sair" }).catch(() => {});
      CHAT_ST.painel = "";
      await chatCarregarCanais({ preservarAtual: false });
      return;
    }
    const bExcGrp = t.closest("[data-qzc-excluir-grupo]");
    if (bExcGrp) {
      if (bExcGrp.dataset.confirmado !== "1") {
        bExcGrp.dataset.confirmado = "1";
        bExcGrp.textContent = "Confirmar exclusão do grupo?";
        setTimeout(() => { if (bExcGrp.isConnected) { bExcGrp.dataset.confirmado = ""; bExcGrp.textContent = "Excluir grupo"; } }, 4000);
        return;
      }
      await chatApiPost("grupo.excluir", { canalId: CHAT_ST.canalAtualId }).catch(() => {});
      CHAT_ST.painel = "";
      await chatCarregarCanais({ preservarAtual: false });
      return;
    }

    const bEsc = t.closest("[data-qzc-busca-escopo]");
    if (bEsc) {
      chatBuscaEscopo = bEsc.dataset.qzcBuscaEscopo;
      chatRenderizarPainelLateral();
      chatExecutarBusca();
      return;
    }
    const bIrBusca = t.closest("[data-qzc-busca-ir]");
    if (bIrBusca) {
      const cid = bIrBusca.dataset.qzcBuscaIr;
      const mid = bIrBusca.dataset.qzcBuscaMsg;
      await chatSelecionarCanal(cid);
      chatRolarParaMensagem(mid);
    }
  });

  return drawer;
}

function chatRolarParaMensagem(msgId) {
  const el = document.getElementById(`qzc-m-${msgId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("is-flash");
  setTimeout(() => el.classList.remove("is-flash"), 2000);
}

async function chatCarregarMensagens(canalId, { carregarMais = false } = {}) {
  if (!canalId || CHAT_ST.carregandoMsgs) return;
  CHAT_ST.carregandoMsgs = true;
  try {
    const atual = CHAT_ST.mensagens[canalId] || [];
    const params = { canalId, limite: "40" };
    if (carregarMais && atual.length && atual[0].criadoEm) params.antes = atual[0].criadoEm;
    const d = await chatApiGet("mensagens", params);
    const recebidas = Array.isArray(d.mensagens) ? d.mensagens : [];
    CHAT_ST.temMais[canalId] = Boolean(d.temMais);
    if (carregarMais) {
      const ids = new Set(atual.map(m => m.id));
      CHAT_ST.mensagens[canalId] = [...recebidas.filter(m => !ids.has(m.id)), ...atual];
    } else {
      CHAT_ST.mensagens[canalId] = recebidas;
    }
    chatRenderizarMensagens({ rolarFim: !carregarMais });
    const ultima = CHAT_ST.mensagens[canalId].at(-1);
    if (ultima && !carregarMais) {
      await chatApiPost("ler", { canalId, ultimaMsgId: ultima.id }).catch(() => {});
    }
    const c = chatObterCanal(canalId);
    if (c) { c.naoLidas = 0; c.mencoesNaoLidas = 0; chatRecalcularTotais(); chatRenderizarSidebar(); }
  } finally {
    CHAT_ST.carregandoMsgs = false;
  }
}

async function chatSelecionarCanal(canalId) {
  if (!canalId) return;
  const canalAlvo = chatObterCanal(canalId);
  if (canalAlvo && Number(canalAlvo.naoLidas) > 0 && canalAlvo.ultimoLidoEm) {
    CHAT_ST.lidoAntesAbrir[canalId] = canalAlvo.ultimoLidoEm;
  } else {
    delete CHAT_ST.lidoAntesAbrir[canalId];
  }
  CHAT_ST.canalAtualId = canalId;
  CHAT_ST.mobileChat = true;
  CHAT_ST.replyTo = null;
  CHAT_ST.editandoId = "";
  CHAT_ST.anexosPendentes = [];
  try { sessionStorage.setItem("qz-chat-canal", canalId); } catch {}
  const drawer = chatGarantirDrawer();
  drawer.classList.add("is-mobile-chat");
  chatRenderizarTudo();
  if (typeof chatFocarInput === "function") chatFocarInput({ forcar: true });
  await chatCarregarMensagens(canalId);
  if (CHAT_ST.painel === "membros") {
    const c = chatObterCanal(canalId);
    if (c && (c.tipo === "grupo" || c.tipo === "equipe")) chatCarregarMembros(canalId);
    else {
      CHAT_ST.painel = (Number(window.innerWidth) || 1440) > 900 && !CHAT_ST.painelFechadoManual ? "usuarios" : "";
      chatRenderizarHeader();
      chatRenderizarPainelLateral();
    }
  }
}

function chatRenderizarTudo() {
  chatRenderizarSidebar();
  chatRenderizarHeader();
  chatRenderizarMensagens();
  chatRenderizarTyping();
  chatRenderizarComposer();
  chatRenderizarPainelLateral();
  chatRenderizarModal();
}

async function chatAbrirDrawer({ canalId = "" } = {}) {
  const drawer = chatGarantirDrawer();
  CHAT_ST.aberto = true;
  if (!CHAT_ST.painel && !CHAT_ST.painelFechadoManual && (Number(window.innerWidth) || 1440) > 900) {
    CHAT_ST.painel = "usuarios";
  }
  chatAplicarLarguraDrawer(drawer);
  drawer.classList.add("open");
  document.getElementById("qzChatBackdrop")?.classList.add("open");
  document.getElementById("qzChatToast")?.remove();

  await chatCarregarCanais({ preservarAtual: !canalId }).catch(() => {});
  const alvo = canalId && chatObterCanal(canalId) ? canalId : CHAT_ST.canalAtualId;
  if (alvo) await chatSelecionarCanal(alvo);
  else {
    chatRenderizarTudo();
    if (typeof chatFocarInput === "function") chatFocarInput({ forcar: true });
  }
}

function chatFecharDrawer() {
  CHAT_ST.aberto = false;
  CHAT_ST.modal = "";
  document.getElementById("qzChatDrawer")?.classList.remove("open");
  document.getElementById("qzChatBackdrop")?.classList.remove("open");
  document.getElementById("qzcReacPop")?.remove();
  window.QZ_Emoji?.fechar();
}

function chatMontarBotaoHeader() {
  if (document.getElementById("qzChatWrap")) return;
  const notifWrap = document.getElementById("qzNotifWrap") || document.getElementById("homeNotifWrap");
  if (!notifWrap || !notifWrap.parentElement) return;
  const ehHome = notifWrap.id === "homeNotifWrap";
  const wrap = document.createElement("div");
  wrap.className = "qz-chat-wrap";
  wrap.id = "qzChatWrap";
  wrap.hidden = true;
  wrap.innerHTML = ehHome
    ? `<button class="icon-btn qz-chat-btn" type="button" id="qzChatBtn" title="Chat interno · Alt+C" aria-label="Chat interno"><span aria-hidden="true">💬</span><span class="qz-chat-badge" id="qzChatBadge" hidden>0</span></button>`
    : `<button class="qz-hdr-btn qz-icon-btn qz-chat-btn" type="button" id="qzChatBtn" title="Chat interno · Alt+C" aria-label="Chat interno">💬<span class="qz-chat-badge" id="qzChatBadge" hidden>0</span></button>`;
  notifWrap.parentElement.insertBefore(wrap, notifWrap);
}

let chatIniciandoProm = null;
let chatGlobaisVinculados = false;

async function chatIniciar() {
  if (CHAT_ST.iniciado) return;
  if (chatIniciandoProm) return chatIniciandoProm;

  chatIniciandoProm = (async () => {
    chatMontarBotaoHeader();
    const wrap = document.getElementById("qzChatWrap");
    const btn = document.getElementById("qzChatBtn");
    if (!wrap || !btn) return;

    const me = await fetch("/api/me", { credentials: "same-origin" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    if (!me || !me.login || CHAT_ST.iniciado) return;

    CHAT_ST.iniciado = true;
    CHAT_ST.eu = { login: String(me.login).toLowerCase(), nome: me.nome || me.login, funcao: me.funcao || "" };
    wrap.hidden = false;

    if (!btn.dataset.qzcBound) {
      btn.dataset.qzcBound = "1";
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        if (CHAT_ST.aberto) chatFecharDrawer();
        else chatAbrirDrawer();
      });
    }

    if (!chatGlobaisVinculados) {
      chatGlobaisVinculados = true;
      document.addEventListener("keydown", ev => {
        if (ev.altKey && (ev.key === "c" || ev.key === "C")) {
          ev.preventDefault();
          if (CHAT_ST.aberto) chatFecharDrawer();
          else chatAbrirDrawer();
          return;
        }
        if (ev.key === "Escape") {
          if (window.QZ_Emoji && typeof window.QZ_Emoji.estaAberto === "function" && window.QZ_Emoji.estaAberto()) {
            window.QZ_Emoji.fechar();
            return;
          }
          if (document.getElementById("qzChamarModalOv")) {
            chatFecharModalChamar();
            return;
          }
          if (CHAT_ST.aberto) {
            if (CHAT_ST.modal) { CHAT_ST.modal = ""; chatRenderizarModal(); }
            else chatFecharDrawer();
          }
        }
      });

      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && CHAT_ST.iniciado) {
          chatAtualizarResumo();
          if (!CHAT_ST.sse) chatConectarSse();
        }
      });
    }

    await chatAtualizarResumo();
    chatConectarSse();
    clearInterval(CHAT_ST.pollTimer);
    CHAT_ST.pollTimer = setInterval(() => {
      if (!CHAT_ST.sseConectado) {
        if (!CHAT_ST.sse) chatConectarSse();
        chatAtualizarResumo();
      }
    }, 20000);

    // Suporte a deep-link #chat:<canalId> vindo do sininho de notificações
    const mHash = /^#chat:(.+)$/.exec(window.location.hash || "");
    if (mHash) {
      const cid = decodeURIComponent(mHash[1]);
      chatAbrirDrawer({ canalId: cid });
    }
  })().finally(() => {
    chatIniciandoProm = null;
  });

  return chatIniciandoProm;
}

window.QZ_Chat = {
  iniciar: chatIniciar,
  abrir: opts => chatAbrirDrawer(opts || {}),
  fechar: chatFecharDrawer,
  alternar: () => (CHAT_ST.aberto ? chatFecharDrawer() : chatAbrirDrawer()),
  atualizarResumo: chatAtualizarResumo,
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => { chatIniciar(); });
} else {
  chatIniciar();
}
