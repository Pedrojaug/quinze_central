// Área principal da conversa: cabeçalho, timeline, anexos, player de áudio, reações e painel de membros/configurações.
const CHAT_SVG_REAGIR = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none"/><path d="M18.5 3.5v4M16.5 5.5h4"/></svg>`;

function chatUrlAnexo(canalId, anexo, inline = true) {
  const qs = new URLSearchParams({
    r: "chat/anexo",
    canalId,
    chave: anexo.chave,
    nome: anexo.nome || "arquivo",
    inline: inline ? "1" : "0",
  });
  return `/api/m?${qs.toString()}`;
}

function chatFormatarTexto(texto) {
  let html = chatEsc(texto || "");
  // Links seguros http(s)
  html = html.replace(/(https?:\/\/[^\s<>"']+)/gi, m =>
    `<a href="${m}" target="_blank" rel="noopener noreferrer">${m}</a>`
  );
  // Destaque visual em @menções
  html = html.replace(/(^|[\s([{"'])(@[A-Za-zÀ-ÿ0-9._-]{2,40})/g, (_, pre, men) =>
    `${pre}<span class="qzc-mention-chip">${men}</span>`
  );
  return html;
}

function chatRenderizarAnexos(canalId, anexos) {
  if (!Array.isArray(anexos) || !anexos.length) return "";
  return `<div class="qzc-atts">${anexos.map(a => {
    const url = chatUrlAnexo(canalId, a, true);
    const urlDown = chatUrlAnexo(canalId, a, false);
    if (a.categoria === "imagem") {
      return `<img class="qzc-att-img" src="${chatEsc(url)}" alt="${chatEsc(a.nome)}" loading="lazy" data-qzc-lightbox="${chatEsc(url)}">`;
    }
    if (a.categoria === "video") {
      return `<video class="qzc-att-vid" controls preload="metadata" src="${chatEsc(url)}"></video>`;
    }
    if (a.categoria === "audio") {
      const dur = a.duracaoSeg ? `<span style="font-size:11.5px;color:var(--ink2)">${chatFmtDuracao(a.duracaoSeg)}</span>` : "";
      return `
        <div class="qzc-att-audio">
          <audio controls preload="metadata" src="${chatEsc(url)}"></audio>
          ${dur}
          <button type="button" class="qzc-speed-btn" data-qzc-audio-speed title="Velocidade de reprodução">1x</button>
        </div>`;
    }
    return `
      <a class="qzc-att-file" href="${chatEsc(urlDown)}" download="${chatEsc(a.nome || "arquivo")}">
        <span>📎 ${chatEsc(a.nome || "Arquivo")}</span>
        <small style="color:var(--ink2);font-weight:500">${chatFmtBytes(a.tamanho)}</small>
      </a>`;
  }).join("")}</div>`;
}

function chatRenderizarReacoes(msg) {
  const mapa = msg.reacoes && typeof msg.reacoes === "object" ? msg.reacoes : {};
  const entries = Object.entries(mapa).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
  if (!entries.length) return "";
  const meuLogin = CHAT_ST.eu?.login || "";
  return `<div class="qzc-reacs">${entries.map(([emoji, lista]) => {
    const minha = lista.some(x => (x.login || x) === meuLogin);
    const nomes = lista.map(x => x.nome || x.login || x).join(", ");
    return `<button type="button" class="qzc-reac-pill${minha ? " mine" : ""}" data-qzc-reagir="${chatEsc(msg.id)}" data-qzc-emoji="${chatEsc(emoji)}" title="${chatEsc(nomes)}"><span>${chatEsc(emoji)}</span><span>${lista.length}</span></button>`;
  }).join("")}</div>`;
}

function chatRenderizarHeader() {
  const head = document.getElementById("qzcHead");
  if (!head) return;
  const c = chatObterCanal(CHAT_ST.canalAtualId);
  if (!c) {
    head.innerHTML = `
      <div class="qzc-head-l">
        <button type="button" class="qzc-icbtn qzc-back" data-qzc-voltar aria-label="Voltar">←</button>
        <div class="qzc-head-info"><div class="qzc-head-title">Chat Interno</div></div>
      </div>
      <div class="qzc-head-r">
        <button type="button" class="qzc-icbtn" data-qzc-fechar title="Fechar (Esc)">✕</button>
      </div>`;
    return;
  }

  const onlineDm = c.tipo === "dm" && CHAT_ST.onlineSet.has(c.outroLogin);
  const sub = c.tipo === "dm"
    ? (onlineDm ? "🟢 Online agora" : (CHAT_PERFIS_LABEL[c.outroFuncao] || "Conversa individual"))
    : (c.descricao || (c.tipo === "cliente" ? "Canal do cliente na carteira" : ""));

  head.innerHTML = `
    <div class="qzc-head-l">
      <button type="button" class="qzc-icbtn qzc-back" data-qzc-voltar aria-label="Voltar para canais">←</button>
      <div class="qzc-head-info">
        <div class="qzc-head-title">
          <span>${chatIconeCanal(c)}</span>
          <span>${chatEsc(c.nome)}</span>
          ${c.arquivado ? `<span class="qzc-tag-arch">Arquivado</span>` : ""}
        </div>
        ${sub ? `<div class="qzc-head-sub">${chatEsc(sub)}</div>` : ""}
      </div>
    </div>
    <div class="qzc-head-r">
      <button type="button" class="qzc-icbtn${CHAT_ST.painel === "busca" ? " active" : ""}" data-qzc-painel="busca" title="Buscar mensagens">🔍</button>
      <button type="button" class="qzc-icbtn${CHAT_ST.painel === "membros" ? " active" : ""}" data-qzc-painel="membros" title="Membros e opções">👥</button>
      <button type="button" class="qzc-icbtn${c.silenciado ? " active" : ""}" data-qzc-silenciar title="${c.silenciado ? "Reativar notificações do canal" : "Silenciar notificações do canal"}">${c.silenciado ? "🔕" : "🔔"}</button>
      <button type="button" class="qzc-icbtn" data-qzc-expandir title="${CHAT_ST.expandido ? "Restaurar largura" : "Expandir chat"}">${CHAT_ST.expandido ? "⤡" : "⤢"}</button>
      <button type="button" class="qzc-icbtn" data-qzc-fechar title="Fechar (Esc)">✕</button>
    </div>
  `;
}

function chatRenderizarMensagens({ rolarFim = false, rolarSePerto = false } = {}) {
  const el = document.getElementById("qzcMsgs");
  if (!el) return;
  const c = chatObterCanal(CHAT_ST.canalAtualId);
  if (!c) {
    el.innerHTML = `<div class="qzc-empty">Escolha um canal ou conversa na barra lateral para começar.</div>`;
    return;
  }

  const estavaPertoFim = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  const lista = CHAT_ST.mensagens[c.id];
  if (!Array.isArray(lista)) {
    el.innerHTML = `<div class="qzc-empty">Carregando mensagens…</div>`;
    return;
  }

  if (!lista.length) {
    el.innerHTML = `<div class="qzc-empty">Nenhuma mensagem ainda em <b>${chatEsc(c.nome)}</b>.<br>Envie a primeira mensagem abaixo!</div>`;
    return;
  }

  const meuLogin = CHAT_ST.eu?.login || "";
  const ehGestao = ["mestre", "gestao"].includes(CHAT_ST.eu?.funcao || "");
  let ultDia = "";
  let ultAutor = "";
  let ultTs = 0;

  const blocos = [];
  if (CHAT_ST.temMais[c.id]) {
    blocos.push(`<button type="button" class="qzc-load-more" data-qzc-carregar-mais>Carregar mensagens anteriores</button>`);
  }

  for (const m of lista) {
    const dia = chatDiaChave(m.criadoEm);
    if (dia && dia !== ultDia) {
      blocos.push(`<div class="qzc-day">${chatEsc(chatDiaRotulo(m.criadoEm))}</div>`);
      ultDia = dia;
      ultAutor = "";
    }
    const ts = m.criadoEm ? Date.parse(m.criadoEm) : 0;
    const agrupada = Boolean(!m.resposta && ultAutor === m.autorLogin && ts - ultTs < 5 * 60 * 1000);
    ultAutor = m.autorLogin;
    ultTs = ts;

    const mencionado = !m.excluida && Array.isArray(m.mencoes) && m.mencoes.includes(meuLogin);
    const podeEditar = !m.excluida && m.autorLogin === meuLogin;
    const podeExcluir = !m.excluida && (m.autorLogin === meuLogin || ehGestao);

    const colEsq = agrupada
      ? `<span class="qzc-msg-time-mini">${chatHoraBr(m.criadoEm)}</span>`
      : chatAvatarHtml(chatAvatarPorLogin(m.autorLogin), m.autorNome, "qzc-msg-av");

    const refHtml = m.resposta
      ? `<div class="qzc-reply-ref" data-qzc-ir-msg="${chatEsc(m.resposta.id)}"><b>↩ ${chatEsc(m.resposta.autorNome)}</b><span>${chatEsc(m.resposta.preview || "Mensagem")}</span></div>`
      : "";

    let corpoHtml = "";
    if (m.excluida) {
      corpoHtml = `<div class="qzc-msg-del">Mensagem apagada</div>`;
    } else if (CHAT_ST.editandoId === m.id) {
      corpoHtml = `
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px">
          <textarea class="qzc-input" id="qzcEditInp" rows="2">${chatEsc(m.texto)}</textarea>
          <div style="display:flex;gap:6px">
            <button type="button" class="qzc-btn-sm pri" data-qzc-salvar-edit="${chatEsc(m.id)}">Salvar</button>
            <button type="button" class="qzc-btn-sm" data-qzc-cancel-edit>Cancelar</button>
          </div>
        </div>`;
    } else {
      corpoHtml = `
        ${m.texto ? `<div class="qzc-msg-txt">${chatFormatarTexto(m.texto)}</div>` : ""}
        ${chatRenderizarAnexos(c.id, m.anexos)}
        ${chatRenderizarReacoes(m)}
      `;
    }

    const toolbar = !m.excluida ? `
      <div class="qzc-acts">
        <button type="button" class="qzc-act-btn" data-qzc-abrir-reac="${chatEsc(m.id)}" title="Reagir com emoji">${CHAT_SVG_REAGIR}</button>
        <button type="button" class="qzc-act-btn" data-qzc-responder="${chatEsc(m.id)}" title="Responder">↩</button>
        ${podeEditar ? `<button type="button" class="qzc-act-btn" data-qzc-editar="${chatEsc(m.id)}" title="Editar">✏️</button>` : ""}
        ${podeExcluir ? `<button type="button" class="qzc-act-btn danger" data-qzc-excluir="${chatEsc(m.id)}" title="Apagar">🗑️</button>` : ""}
      </div>` : "";

    blocos.push(`
      <div class="qzc-msg${agrupada ? " is-grouped" : ""}${mencionado ? " is-mention" : ""}" id="qzc-m-${chatEsc(m.id)}" data-qzc-msg-id="${chatEsc(m.id)}">
        ${colEsq}
        <div style="min-width:0">
          ${!agrupada ? `
            <div class="qzc-msg-meta">
              <span class="qzc-msg-author">${chatEsc(m.autorNome)}</span>
              <span class="qzc-msg-time">${chatHoraBr(m.criadoEm)}</span>
              ${m.editadaEm ? `<span class="qzc-msg-edited">(editada)</span>` : ""}
            </div>` : ""}
          ${refHtml}
          ${corpoHtml}
        </div>
        ${toolbar}
      </div>
    `);
  }

  el.innerHTML = blocos.join("");
  if (rolarFim || (rolarSePerto && estavaPertoFim)) {
    el.scrollTop = el.scrollHeight;
  }
}

function chatRenderizarTyping() {
  const el = document.getElementById("qzcTyping");
  if (!el) return;
  const mp = CHAT_ST.digitando[CHAT_ST.canalAtualId];
  const agora = Date.now();
  const nomes = [];
  if (mp) {
    for (const [lg, info] of mp.entries()) {
      if (info.exp > agora) nomes.push(info.nome.split(" ")[0]);
      else mp.delete(lg);
    }
  }
  if (!nomes.length) el.textContent = "";
  else if (nomes.length === 1) el.textContent = `${nomes[0]} está digitando…`;
  else el.textContent = `${nomes.slice(0, 2).join(" e ")} estão digitando…`;
}

async function chatCarregarMembros(canalId) {
  try {
    const d = await chatApiGet("grupo.membros", { canalId });
    CHAT_ST.membrosCache[canalId] = d;
    if (CHAT_ST.aberto && CHAT_ST.painel === "membros" && CHAT_ST.canalAtualId === canalId) {
      chatRenderizarPainelLateral();
    }
  } catch {}
}

function chatRenderizarPainelLateral() {
  const slot = document.getElementById("qzcPainelSlot");
  if (!slot) return;
  if (!CHAT_ST.painel) {
    slot.innerHTML = "";
    return;
  }
  if (CHAT_ST.painel === "busca") {
    chatRenderizarPainelBusca(slot);
    return;
  }

  const c = chatObterCanal(CHAT_ST.canalAtualId);
  if (!c) { slot.innerHTML = ""; return; }
  const dados = CHAT_ST.membrosCache[c.id];
  const membros = dados?.membros || [];
  const podeGer = Boolean(dados?.podeGerenciar);
  const loginsNoGrupo = new Set(membros.filter(m => m.direto).map(m => m.login));
  const candidatosAdd = CHAT_ST.equipe.filter(p => !loginsNoGrupo.has(p.login));

  slot.innerHTML = `
    <aside class="qzc-panel">
      <h3>
        <span>👥 Membros (${membros.length})</span>
        <button type="button" class="qzc-icbtn" data-qzc-painel="">✕</button>
      </h3>
      ${c.tipo === "grupo" && podeGer ? `
        <form id="qzcFormEditGrupo" style="display:flex;flex-direction:column;gap:6px;padding-bottom:10px;border-bottom:1px solid var(--line)">
          <input class="qzc-filter" name="nome" value="${chatEsc(c.nome)}" maxlength="80" placeholder="Nome do grupo">
          <input class="qzc-filter" name="descricao" value="${chatEsc(c.descricao || "")}" maxlength="240" placeholder="Descrição">
          <button type="submit" class="qzc-btn-sm pri">Salvar nome/descrição</button>
        </form>
        ${candidatosAdd.length ? `
          <div style="display:flex;gap:6px">
            <select class="qzc-filter" id="qzcAddMembroSel" style="flex:1">
              <option value="">Adicionar pessoa…</option>
              ${candidatosAdd.map(p => `<option value="${chatEsc(p.login)}">${chatEsc(p.nome)}</option>`).join("")}
            </select>
            <button type="button" class="qzc-btn-sm pri" data-qzc-add-membro>+</button>
          </div>` : ""}
      ` : ""}
      <div style="display:flex;flex-direction:column;gap:4px">
        ${membros.map(m => {
          const on = CHAT_ST.onlineSet.has(m.login);
          const podeRemover = c.tipo === "grupo" && podeGer && m.direto && m.login !== CHAT_ST.eu?.login;
          return `
            <div class="qzc-mem-row">
              <span class="qzc-ch-av">
                ${m.avatar && /^data:image\//.test(m.avatar) ? `<img src="${chatEsc(m.avatar)}" alt="">` : chatEsc(chatIniciais(m.nome))}
                ${on ? `<span class="qzc-av-dot"></span>` : ""}
              </span>
              <div class="qzc-mem-info">
                <div class="qzc-mem-name">${chatEsc(m.nome)}</div>
                <div class="qzc-mem-role">${chatEsc(CHAT_PERFIS_LABEL[m.funcao] || m.funcao)}${m.papel === "admin" ? " · Admin" : (m.papel === "supervisao" ? " · Supervisão" : "")}</div>
              </div>
              ${podeRemover ? `<button type="button" class="qzc-icbtn" data-qzc-rem-membro="${chatEsc(m.login)}" title="Remover do grupo">✕</button>` : ""}
            </div>`;
        }).join("")}
      </div>
      ${c.tipo === "grupo" ? `
        <div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:6px">
          <button type="button" class="qzc-btn-sm" data-qzc-sair-grupo>Sair do grupo</button>
          ${podeGer ? `<button type="button" class="qzc-btn-sm danger" data-qzc-excluir-grupo>Excluir grupo</button>` : ""}
        </div>` : ""}
    </aside>
  `;

  const fEdit = document.getElementById("qzcFormEditGrupo");
  fEdit?.addEventListener("submit", async ev => {
    ev.preventDefault();
    const fd = new FormData(fEdit);
    await chatApiPost("grupo.editar", {
      canalId: c.id,
      nome: String(fd.get("nome") || "").trim(),
      descricao: String(fd.get("descricao") || "").trim(),
    });
    await chatCarregarCanais({ preservarAtual: true });
  });
}

function chatAbrirPopoverReacao(msgId, anchorBtn) {
  document.getElementById("qzcReacPop")?.remove();
  const pop = document.createElement("div");
  pop.id = "qzcReacPop";
  pop.className = "qzc-reac-pop";
  pop.innerHTML = `
    ${CHAT_EMOJIS_RAPIDOS.map(e => `<button type="button" class="qzc-reac-opt" data-emoji="${e}">${e}</button>`).join("")}
    <button type="button" class="qzc-reac-more" data-mais>+ Mais emojis…</button>
  `;
  const rect = anchorBtn.getBoundingClientRect();
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - 284, rect.left - 120))}px`;
  pop.style.top = `${Math.max(12, rect.top > 180 ? rect.top - 150 : rect.bottom + 6)}px`;

  pop.addEventListener("click", ev => {
    const bE = ev.target.closest("[data-emoji]");
    if (bE) {
      pop.remove();
      chatApiPost("reagir", { id: msgId, emoji: bE.dataset.emoji }).catch(() => {});
      return;
    }
    if (ev.target.closest("[data-mais]")) {
      pop.remove();
      if (window.QZ_Emoji && typeof window.QZ_Emoji.abrir === "function") {
        window.QZ_Emoji.abrir(anchorBtn, {
          onSelect: emoji => chatApiPost("reagir", { id: msgId, emoji }).catch(() => {}),
        });
      }
    }
  });
  document.body.appendChild(pop);
  setTimeout(() => {
    const fechar = ev => {
      if (!pop.contains(ev.target)) {
        pop.remove();
        document.removeEventListener("click", fechar);
      }
    };
    document.addEventListener("click", fechar);
  }, 10);
}
