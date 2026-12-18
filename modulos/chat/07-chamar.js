// Recurso "Chamar atenção": envio rápido com motivo opcional, toque contínuo estilo ligação em tempo real e retorno "Já vi".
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

function chatFecharModalChamar() {
  document.getElementById("qzChamarModalOv")?.remove();
  CHAT_ST.chamarAlvo = null;
  if (CHAT_ST.modal === "chamar-atencao") CHAT_ST.modal = "";
}

function chatAbrirModalChamar({ login, nome = "", avatar = null } = {}) {
  const lg = String(login || "").trim().toLowerCase();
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
  const alvo = CHAT_ST.chamarAlvo;
  if (!alvo) return;
  document.getElementById("qzChamarModalOv")?.remove();

  const online = CHAT_ST.onlineSet.has(alvo.login);
  const rest = chatCooldownRestanteSeg(alvo.login);

  const ov = document.createElement("div");
  ov.id = "qzChamarModalOv";
  ov.className = "qzc-chamar-modal-ov";
  ov.innerHTML = `
    <form class="qzc-modal" id="qzcFormChamar">
      <div class="qzc-modal-h">
        <span>👋 Chamar atenção</span>
        <button type="button" class="qzc-icbtn" id="qzcChamarModalX" aria-label="Fechar">✕</button>
      </div>
      <div class="qzc-modal-b">
        <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:var(--surface);border:1px solid var(--line)">
          <span class="qzc-ch-av" style="width:34px;height:34px;font-size:13px">
            ${alvo.avatar && /^data:image\//.test(alvo.avatar) ? `<img src="${chatEsc(alvo.avatar)}" alt="">` : chatEsc(chatIniciais(alvo.nome))}
            <span class="qzc-av-dot${online ? "" : " off"}"></span>
          </span>
          <div style="min-width:0;flex:1">
            <div style="font-weight:700;font-size:14px">${chatEsc(alvo.nome)}</div>
            <div style="font-size:12px;color:var(--ink2)">${online ? "🟢 Online — vai tocar um alerta contínuo na tela até a pessoa ver" : "⚪ Offline — ficará salvo na conversa e no sininho"}</div>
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
        <button type="button" class="qzc-btn-sm" id="qzcChamarModalCancel">Cancelar</button>
        <button type="submit" class="qzc-btn-sm pri" id="qzcChamarEnviarBtn"${rest > 0 ? " disabled" : ""}>${rest > 0 ? `Aguarde ${rest}s…` : "📞 Chamar atenção agora"}</button>
      </div>
    </form>`;

  document.body.appendChild(ov);

  const inp = ov.querySelector("#qzcChamarMotivo");
  const form = ov.querySelector("#qzcFormChamar");
  const errEl = ov.querySelector("#qzcChamarErro");
  const btn = ov.querySelector("#qzcChamarEnviarBtn");

  ov.addEventListener("click", ev => {
    if (ev.target === ov) chatFecharModalChamar();
  });
  ov.querySelector("#qzcChamarModalX")?.addEventListener("click", chatFecharModalChamar);
  ov.querySelector("#qzcChamarModalCancel")?.addEventListener("click", chatFecharModalChamar);

  ov.querySelectorAll("[data-qzc-chamar-chip]").forEach(chip => {
    chip.addEventListener("click", () => {
      if (inp) {
        inp.value = chip.dataset.qzcChamarChip || "";
        inp.focus();
      }
    });
  });

  form?.addEventListener("submit", async ev => {
    ev.preventDefault();
    if (btn) { btn.disabled = true; btn.textContent = "Chamando…"; }
    if (errEl) errEl.textContent = "";
    try {
      const r = await chatApiPost("chamar", {
        login: alvo.login,
        motivo: String(inp?.value || "").trim(),
      });
      const cdSeg = Number(r.cooldownSeg) || 30;
      CHAT_ST.chamarCooldowns[alvo.login] = Date.now() + cdSeg * 1000;
      chatFecharModalChamar();
      chatTocarSom("chamando");
      chatMostrarToastSimples(
        r.alvoOnline ? `📞 Chamando ${r.alvoNome || alvo.nome}…` : `👋 Alerta enviado para ${r.alvoNome || alvo.nome}`,
        r.alvoOnline
          ? "Tocando na tela do colaborador até ele responder ou abrir a conversa."
          : "Colaborador offline: ficará salvo na conversa e no sininho.",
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
      if (btn) { btn.disabled = false; btn.textContent = "📞 Chamar atenção agora"; }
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

function chatEncerrarAlertaChamar({ id = "", deLogin = "", canalId = "" } = {}) {
  const wrap = document.getElementById("qzChamarWrap");
  if (wrap) {
    const cards = [...wrap.querySelectorAll(".qzc-chamar-card")];
    for (const card of cards) {
      const bateId = id && card.dataset.chamarId === id;
      const bateDe = deLogin && card.dataset.chamarDe === String(deLogin).toLowerCase();
      const bateCanal = canalId && card.dataset.chamarCanal === canalId;
      if (bateId || bateDe || bateCanal || (!id && !deLogin && !canalId)) {
        if (card.dataset.chamarId) CHAT_ST.chamadosVistos.add(card.dataset.chamarId);
        card.remove();
      }
    }
    if (!wrap.children.length) wrap.remove();
  }
  if (!document.querySelector("#qzChamarWrap .qzc-chamar-card")) {
    window.QZ_Som?.pararToqueChamado();
    window.QZ_Som?.pararPiscarTitulo();
  }
}

function chatProcessarChamadosPendentes(lista) {
  if (!Array.isArray(lista) || !lista.length) return;
  for (const ch of lista) {
    if (!ch || !ch.id || CHAT_ST.chamadosVistos.has(ch.id)) continue;
    chatMostrarAlertaChamar(ch);
  }
}

function chatMostrarAlertaChamar(ev) {
  if (!ev || !ev.deLogin) return;
  const chId = String(ev.id || `ch-${Date.now()}`);
  if (CHAT_ST.chamadosVistos.has(chId)) return;
  CHAT_ST.chamadosVistos.add(chId);

  // Toca melodia contínua estilo ligação telefônica até a pessoa ver/responder/fechar
  if (window.QZ_Som && typeof window.QZ_Som.iniciarToqueChamado === "function") {
    window.QZ_Som.iniciarToqueChamado({ duracaoMaxMs: 60000, intervaloMs: 2300 });
  } else {
    chatTocarSom("chamar_atencao");
  }

  const deNome = ev.deNome || ev.deLogin;
  const motivo = String(ev.motivo || "").trim();

  if (window.QZ_Som) {
    window.QZ_Som.piscarTituloAba(`📞 ${deNome} está chamando você!`, 60000);
    window.QZ_Som.notificarDesktop({
      titulo: `📞 ${deNome} está chamando sua atenção!`,
      corpo: motivo || "Clique para abrir a conversa no Chat Interno.",
      tag: `chamar:${ev.deLogin}`,
      forcarMesmoVisivel: false,
      aoClicar: () => {
        chatEncerrarAlertaChamar({ id: chId, deLogin: ev.deLogin, canalId: ev.canalId || "" });
        chatApiPost("chamar.dispensar", { id: chId, deLogin: ev.deLogin, canalId: ev.canalId || "" }).catch(() => {});
        if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId || "" });
      },
    });
  }

  const wrap = chatGarantirChamarWrap();
  const deNorm = String(ev.deLogin).toLowerCase();
  [...wrap.querySelectorAll(".qzc-chamar-card")].forEach(n => {
    if (n.dataset.chamarDe === deNorm) n.remove();
  });

  const card = document.createElement("div");
  card.id = `qzc-chamar-${chId.replace(/[^A-Za-z0-9_-]/g, "")}`;
  card.className = "qzc-chamar-card";
  card.dataset.chamarId = chId;
  card.dataset.chamarDe = deNorm;
  card.dataset.chamarCanal = ev.canalId || "";
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-label", `${deNome} está chamando sua atenção`);

  const avHtml = ev.deAvatar && /^data:image\//.test(ev.deAvatar)
    ? `<img src="${chatEsc(ev.deAvatar)}" alt="${chatEsc(deNome)}">`
    : chatEsc(chatIniciais(deNome));

  card.innerHTML = `
    <div class="qzc-chamar-top">
      <span class="qzc-chamar-av">${avHtml}</span>
      <div style="min-width:0;flex:1">
        <span class="qzc-chamar-pill">📞 Chamando sua atenção…</span>
        <div class="qzc-chamar-tit">${chatEsc(deNome)} quer falar com você</div>
      </div>
      <button type="button" class="qzc-icbtn" data-chamar-fechar title="Silenciar e fechar alerta">✕</button>
    </div>
    ${motivo ? `<div class="qzc-chamar-motivo">“${chatEsc(motivo)}”</div>` : ""}
    <div class="qzc-chamar-acts">
      <button type="button" class="pri" data-chamar-abrir>💬 Abrir conversa</button>
      <button type="button" class="ok" data-chamar-ok>👍 Já vi / Estou indo</button>
    </div>
  `;

  const encerrarLocal = () => {
    chatEncerrarAlertaChamar({ id: chId, deLogin: deNorm, canalId: ev.canalId || "" });
  };

  card.querySelector("[data-chamar-fechar]")?.addEventListener("click", () => {
    encerrarLocal();
    chatApiPost("chamar.dispensar", { id: chId, deLogin: ev.deLogin, canalId: ev.canalId || "" }).catch(() => {});
  });
  card.querySelector("[data-chamar-abrir]")?.addEventListener("click", () => {
    encerrarLocal();
    chatApiPost("chamar.dispensar", { id: chId, deLogin: ev.deLogin, canalId: ev.canalId || "" }).catch(() => {});
    if (window.QZ_Chat) window.QZ_Chat.abrir({ canalId: ev.canalId || "" });
  });
  card.querySelector("[data-chamar-ok]")?.addEventListener("click", async () => {
    const bOk = card.querySelector("[data-chamar-ok]");
    if (bOk) { bOk.disabled = true; bOk.textContent = "Confirmando…"; }
    encerrarLocal();
    await chatApiPost("chamar.responder", {
      id: chId,
      deLogin: ev.deLogin,
      canalId: ev.canalId || "",
      resposta: "Já vi! Estou indo.",
    }).catch(() => {});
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
