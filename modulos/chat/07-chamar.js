// Recurso "Chamar atenção": envio rápido com motivo opcional, alerta flutuante de destaque em tempo real e retorno "Já vi".
const CHAT_SUGESTOES_CHAMAR = [
  "Pode dar uma olhada no chat?",
  "Preciso alinhar rápido com você",
  "Peça urgente aguardando retorno",
  "Me chama quando puder",
];

function chatCooldownRestanteSeg(login) {
  const lg = String(login || "").toLowerCase();
  const fim = Number(CHAT_ST.chamarCooldowns[lg] || 0);
  const diff = fim - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

function chatMostrarToastSimples(titulo, corpo, { sucesso = false, aoClicar = null } = {}) {
  const prev = document.getElementById("qzChatToast");
  if (prev) prev.remove();
  if (chatToastTimer) clearTimeout(chatToastTimer);

  const el = document.createElement("div");
  el.id = "qzChatToast";
  el.className = `qzc-toast${sucesso ? " is-ok" : ""}`;
  el.setAttribute("role", "status");
  el.innerHTML = `
    <div class="qzc-toast-h"><span>${chatEsc(titulo)}</span>${aoClicar ? `<span style="font-size:11px;color:var(--ink2)">Abrir →</span>` : ""}</div>
    ${corpo ? `<div class="qzc-toast-b">${chatEsc(corpo)}</div>` : ""}
  `;
  el.addEventListener("click", () => {
    el.remove();
    if (typeof aoClicar === "function") aoClicar();
  });
  document.body.appendChild(el);
  chatToastTimer = setTimeout(() => el.remove(), 6000);
}

function chatAbrirModalChamar({ login, nome = "", avatar = null } = {}) {
  const lg = String(login || "").toLowerCase();
  if (!lg || lg === CHAT_ST.eu?.login) return;
  const info = CHAT_ST.equipe.find(p => p.login === lg);
  CHAT_ST.chamarAlvo = {
    login: lg,
    nome: nome || info?.nome || lg,
    avatar: avatar || info?.avatar || null,
  };
  CHAT_ST.modal = "chamar-atencao";
  chatRenderizarModalChamar();
}

function chatRenderizarModalChamar() {
  const slot = document.getElementById("qzcModalSlot");
  const alvo = CHAT_ST.chamarAlvo;
  if (!slot || !alvo) return;
  const online = CHAT_ST.onlineSet.has(alvo.login);
  const rest = chatCooldownRestanteSeg(alvo.login);

  slot.innerHTML = `
    <div class="qzc-modal-ov" data-qzc-modal-bg>
      <form class="qzc-modal" id="qzcFormChamar">
        <div class="qzc-modal-h">
          <span>👋 Chamar atenção</span>
          <button type="button" class="qzc-icbtn" data-qzc-modal="">✕</button>
        </div>
        <div class="qzc-modal-b">
          <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:var(--surface);border:1px solid var(--line)">
            <span class="qzc-ch-av" style="width:34px;height:34px;font-size:13px">
              ${alvo.avatar && /^data:image\//.test(alvo.avatar) ? `<img src="${chatEsc(alvo.avatar)}" alt="">` : chatEsc(chatIniciais(alvo.nome))}
              <span class="qzc-av-dot${online ? "" : " off"}"></span>
            </span>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;font-size:14px">${chatEsc(alvo.nome)}</div>
              <div style="font-size:12px;color:var(--ink2)">${online ? "🟢 Online agora — o alerta aparece imediatamente na tela" : "⚪ Offline — ficará registrado na DM e no sininho"}</div>
            </div>
          </div>
          <div>
            <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:5px">Motivo curto (opcional)</label>
            <input class="qzc-filter" id="qzcChamarMotivo" name="motivo" maxlength="140" placeholder="Ex.: Pode ver a peça da Unicatólica?">
          </div>
          <div class="qzc-chamar-chips">
            ${CHAT_SUGESTOES_CHAMAR.map(s => `<button type="button" class="qzc-chamar-chip" data-qzc-chamar-chip="${chatEsc(s)}">${chatEsc(s)}</button>`).join("")}
          </div>
          <div id="qzcChamarErro" style="font-size:12px;color:var(--danger);min-height:16px"></div>
        </div>
        <div class="qzc-modal-f">
          <button type="button" class="qzc-btn-sm" data-qzc-modal="">Cancelar</button>
          <button type="submit" class="qzc-btn-sm pri" id="qzcChamarEnviarBtn"${rest > 0 ? " disabled" : ""}>${rest > 0 ? `Aguarde ${rest}s…` : "👋 Chamar atenção agora"}</button>
        </div>
      </form>
    </div>`;

  const inp = document.getElementById("qzcChamarMotivo");
  const form = document.getElementById("qzcFormChamar");
  const errEl = document.getElementById("qzcChamarErro");
  const btn = document.getElementById("qzcChamarEnviarBtn");

  slot.querySelectorAll("[data-qzc-chamar-chip]").forEach(chip => {
    chip.addEventListener("click", () => {
      if (inp) {
        inp.value = chip.dataset.qzcChamarChip || "";
        inp.focus();
      }
    });
  });

  form?.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (btn) btn.disabled = true;
    if (errEl) errEl.textContent = "";
    try {
      const r = await chatApiPost("chamar", {
        login: alvo.login,
        motivo: String(inp?.value || "").trim(),
      });
      const cdSeg = Number(r.cooldownSeg) || 30;
      CHAT_ST.chamarCooldowns[alvo.login] = Date.now() + cdSeg * 1000;
      CHAT_ST.modal = "";
      CHAT_ST.chamarAlvo = null;
      slot.innerHTML = "";
      chatMostrarToastSimples(
        `👋 Alerta enviado para ${r.alvoNome || alvo.nome}`,
        r.alvoOnline ? "O alerta já apareceu em destaque na tela." : "Colaborador offline: ficará salvo na DM e no sininho.",
        { sucesso: true }
      );
      if (CHAT_ST.aberto) {
        await chatCarregarCanais({ preservarAtual: true }).catch(() => {});
      }
    } catch (e) {
      if (e?.data?.restanteSeg) {
        CHAT_ST.chamarCooldowns[alvo.login] = Date.now() + Number(e.data.restanteSeg) * 1000;
      }
      if (errEl) errEl.textContent = e.message || "Não foi possível enviar o alerta.";
      if (btn) btn.disabled = false;
    }
  });

  setTimeout(() => inp?.focus(), 20);
}

function chatGarantirChamarWrap() {
  let wrap = document.getElementById("qzChamarWrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "qzChamarWrap";
    wrap.className = "qzc-chamar-wrap";
    wrap.setAttribute("aria-live", "assertive");
    document.body.appendChild(wrap);
  }
  return wrap;
}

function chatMostrarAlertaChamar(ev) {
  if (!ev || !ev.deLogin) return;
  chatTocarSom("chamar_atencao");

  const deNome = ev.deNome || ev.deLogin;
  const motivo = String(ev.motivo || "").trim();

  if (window.QZ_Som) {
    window.QZ_Som.piscarTituloAba(`👋 ${deNome} chamou sua atenção!`, 20000);
    window.QZ_Som.notificarDesktop({
      titulo: `👋 ${deNome} chamou sua atenção!`,
      corpo: motivo || "Clique para abrir a conversa no Chat Interno.",
      tag: `chamar:${ev.deLogin}`,
      forcarMesmoVisivel: false,
      aoClicar: () => { if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId || "" }); },
    });
  }

  const wrap = chatGarantirChamarWrap();
  const cardId = `qzc-chamar-${String(ev.id || Date.now()).replace(/[^A-Za-z0-9_-]/g, "")}`;
  // Evita cards duplicados do mesmo remetente empilhando demais
  wrap.querySelectorAll(`[data-chamar-de="${CSS.escape ? CSS.escape(ev.deLogin) : ev.deLogin}"]`).forEach(n => n.remove());

  const card = document.createElement("div");
  card.id = cardId;
  card.className = "qzc-chamar-card";
  card.dataset.chamarDe = ev.deLogin;
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-label", `${deNome} chamou sua atenção`);

  const avHtml = ev.deAvatar && /^data:image\//.test(ev.deAvatar)
    ? `<img src="${chatEsc(ev.deAvatar)}" alt="${chatEsc(deNome)}">`
    : chatEsc(chatIniciais(deNome));

  card.innerHTML = `
    <div class="qzc-chamar-top">
      <span class="qzc-chamar-av">${avHtml}</span>
      <div style="min-width:0;flex:1">
        <span class="qzc-chamar-pill">👋 Chamando atenção</span>
        <div class="qzc-chamar-tit">${chatEsc(deNome)} quer falar com você</div>
      </div>
      <button type="button" class="qzc-icbtn" data-chamar-fechar title="Fechar alerta">✕</button>
    </div>
    ${motivo ? `<div class="qzc-chamar-motivo">“${chatEsc(motivo)}”</div>` : ""}
    <div class="qzc-chamar-acts">
      <button type="button" class="pri" data-chamar-abrir>💬 Abrir conversa</button>
      <button type="button" class="ok" data-chamar-ok>👍 Já vi / Estou indo</button>
    </div>
  `;

  const remover = () => {
    card.remove();
    if (!wrap.children.length) wrap.remove();
    window.QZ_Som?.pararPiscarTitulo();
  };

  card.querySelector("[data-chamar-fechar]")?.addEventListener("click", remover);
  card.querySelector("[data-chamar-abrir]")?.addEventListener("click", () => {
    remover();
    if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId || "" });
  });
  card.querySelector("[data-chamar-ok]")?.addEventListener("click", async () => {
    const bOk = card.querySelector("[data-chamar-ok]");
    if (bOk) { bOk.disabled = true; bOk.textContent = "Confirmando…"; }
    await chatApiPost("chamar.responder", {
      deLogin: ev.deLogin,
      canalId: ev.canalId || "",
      resposta: "Já vi! Estou indo.",
    }).catch(() => {});
    remover();
    chatMostrarToastSimples("👍 Confirmação enviada", `${deNome} foi avisado que você viu o chamado.`, { sucesso: true });
    if (window.QZ_Notif && typeof window.QZ_Notif.atualizar === "function") window.QZ_Notif.atualizar(true);
  });

  wrap.appendChild(card);
}

function chatMostrarConfirmacaoChamar(ev) {
  if (!ev || !ev.porLogin) return;
  chatTocarSom("confirmacao");
  const nome = ev.porNome || ev.porLogin;
  const resp = ev.resposta || "Já vi! Estou indo.";
  chatMostrarToastSimples(`👍 ${nome} viu seu chamado`, resp, {
    sucesso: true,
    aoClicar: ev.canalId ? () => { if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId }); } : null,
  });
  window.QZ_Som?.notificarDesktop({
    titulo: `👍 ${nome} viu seu chamado`,
    corpo: resp,
    tag: `chamar-ok:${ev.porLogin}`,
    aoClicar: ev.canalId ? () => { if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId }); } : null,
  });
}
