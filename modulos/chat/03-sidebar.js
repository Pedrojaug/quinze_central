// Barra lateral de canais (Geral, Cargos, Grupos e DMs) + modais de Novo Grupo e Nova DM.
function chatIconeCanal(c) {
  if (c.tipo === "geral") return "🌐";
  if (c.tipo === "equipe") return "🏷️";
  if (c.tipo === "grupo") return "👥";
  return "💬";
}

function chatFiltrarCanais(lista) {
  const q = String(CHAT_ST.filtroSidebar || "").trim().toLowerCase();
  if (!q) return lista;
  return lista.filter(c =>
    String(c.nome || "").toLowerCase().includes(q) ||
    String(c.descricao || "").toLowerCase().includes(q) ||
    String(c.outroLogin || "").toLowerCase().includes(q)
  );
}

function chatOrdenarPorAtividade(lista) {
  return [...lista].sort((a, b) => {
    const uA = (Number(a.naoLidas) || 0) > 0 ? 1 : 0;
    const uB = (Number(b.naoLidas) || 0) > 0 ? 1 : 0;
    if (uA !== uB) return uB - uA;
    const tA = a.ultimaMsgEm ? Date.parse(a.ultimaMsgEm) : 0;
    const tB = b.ultimaMsgEm ? Date.parse(b.ultimaMsgEm) : 0;
    if (tA !== tB) return tB - tA;
    return String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR");
  });
}

function chatHtmlItemCanal(c) {
  const ativo = c.id === CHAT_ST.canalAtualId;
  const naoLidas = Number(c.naoLidas) || 0;
  const temNaoLida = naoLidas > 0 && !c.silenciado;
  const temDireta = c.tipo === "dm" ? temNaoLida : ((Number(c.mencoesNaoLidas) || 0) > 0 && !c.silenciado);
  const cls = [
    "qzc-ch",
    ativo ? "active" : "",
    temNaoLida ? "has-unread" : "",
    temDireta ? "is-direct" : "",
    c.silenciado ? "is-muted" : "",
  ].filter(Boolean).join(" ");

  let avatarOuIco = `<span class="qzc-ch-ico">${chatIconeCanal(c)}</span>`;
  if (c.tipo === "dm") {
    const online = CHAT_ST.onlineSet.has(c.outroLogin);
    avatarOuIco = `
      <span class="qzc-ch-av">
        ${c.outroAvatar && /^data:image\//.test(c.outroAvatar)
          ? `<img src="${chatEsc(c.outroAvatar)}" alt="">`
          : chatEsc(chatIniciais(c.nome))}
        ${online ? `<span class="qzc-av-dot" title="Online agora"></span>` : ""}
      </span>`;
  }

  const badge = temNaoLida
    ? `<span class="qzc-ch-pill${temDireta ? " direct" : ""}">${naoLidas > 99 ? "99+" : naoLidas}</span>`
    : (c.silenciado ? `<span style="font-size:12px" title="Canal silenciado">🔕</span>` : "");

  const hora = c.ultimaMsgEm ? `<span class="qzc-ch-time">${chatHoraBr(c.ultimaMsgEm)}</span>` : "";
  const prev = c.ultimaMsgPreview
    ? `<span class="qzc-ch-prev">${c.tipo !== "dm" && c.ultimaMsgAutor ? `${chatEsc(c.ultimaMsgAutor.split(" ")[0])}: ` : ""}${chatEsc(c.ultimaMsgPreview)}</span>`
    : (c.arquivado ? `<span class="qzc-ch-prev">Arquivado</span>` : "");

  return `
    <button type="button" class="${cls}" data-qzc-canal="${chatEsc(c.id)}">
      ${temNaoLida ? `<span class="qzc-ch-unread-dot" aria-hidden="true"></span>` : ""}
      ${avatarOuIco}
      <span class="qzc-ch-txt">
        <span class="qzc-ch-top">
          <span class="qzc-ch-name">${chatEsc(c.nome)}</span>
          ${hora}
        </span>
        ${prev}
      </span>
      ${badge}
    </button>
  `;
}

function chatRenderizarSecao(chave, titulo, itens, { acaoAdd = "", mostrarVazio = "" } = {}) {
  const colapsado = Boolean(CHAT_ST.colapsados[chave]) && !CHAT_ST.filtroSidebar;
  let naoLidasSec = 0;
  let temDiretaSec = false;
  for (const c of itens) {
    if (c.silenciado) continue;
    const n = Number(c.naoLidas) || 0;
    naoLidasSec += n;
    if (c.tipo === "dm" ? n > 0 : (Number(c.mencoesNaoLidas) || 0) > 0) temDiretaSec = true;
  }
  const badgeColapsado = colapsado && naoLidasSec > 0
    ? `<span class="qzc-sec-unread${temDiretaSec ? " direct" : ""}" title="${naoLidasSec} mensagem(ns) não lida(s)">${naoLidasSec > 99 ? "99+" : naoLidasSec}</span>`
    : "";
  const corpo = colapsado
    ? ""
    : (itens.length
      ? `<div class="qzc-sec-list">${itens.map(chatHtmlItemCanal).join("")}</div>`
      : (mostrarVazio ? `<div style="padding:4px 10px;font-size:12px;color:var(--ink2)">${chatEsc(mostrarVazio)}</div>` : ""));

  return `
    <div>
      <div class="qzc-sec-head">
        <button type="button" class="qzc-sec-toggle" data-qzc-sec="${chatEsc(chave)}">
          <span>${colapsado ? "▸" : "▾"}</span>
          <span>${chatEsc(titulo)} (${itens.length})</span>
          ${badgeColapsado}
        </button>
        ${acaoAdd ? `<button type="button" class="qzc-sec-add" data-qzc-modal="${chatEsc(acaoAdd)}" title="Criar novo">+</button>` : ""}
      </div>
      ${corpo}
    </div>
  `;
}

function chatRenderizarSidebar() {
  const nav = document.getElementById("qzcNav");
  const stDot = document.getElementById("qzcOnlineDot");
  const somBtn = document.getElementById("qzcSomBtn");
  const deskBtn = document.getElementById("qzcDeskBtn");
  if (stDot) {
    stDot.classList.toggle("off", !CHAT_ST.sseConectado);
    stDot.title = CHAT_ST.sseConectado
      ? `Conectado em tempo real · ${CHAT_ST.onlineSet.size} online`
      : "Reconectando tempo real…";
  }
  if (somBtn) {
    const somOn = window.QZ_Som ? window.QZ_Som.ativo() : CHAT_ST.somAtivo;
    const vol = window.QZ_Som ? window.QZ_Som.volumeNivel() : "medio";
    somBtn.textContent = somOn ? "🔊" : "🔇";
    somBtn.title = somOn
      ? `Som ativado (${vol}) — clique para silenciar`
      : "Som desativado — clique para ativar";
  }
  if (deskBtn) {
    const sup = window.QZ_Som ? window.QZ_Som.desktopSuportado() : false;
    deskBtn.hidden = !sup;
    if (sup) {
      const on = window.QZ_Som.desktopAtivo();
      const perm = window.QZ_Som.desktopPermissao();
      deskBtn.classList.toggle("active", on);
      deskBtn.title = on
        ? "Alertas na área de trabalho ativados (clique para desativar)"
        : (perm === "denied"
          ? "Alertas na área de trabalho bloqueados no navegador"
          : "Ativar alertas na área de trabalho (mesmo fora da aba)");
    }
  }
  if (!nav) return;

  const filtrados = chatFiltrarCanais(CHAT_ST.canais.filter(c => c.tipo !== "cliente"));
  const geral = filtrados.filter(c => c.tipo === "geral");
  const cargos = filtrados.filter(c => c.tipo === "equipe");
  const grupos = chatOrdenarPorAtividade(filtrados.filter(c => c.tipo === "grupo"));
  const dms = chatOrdenarPorAtividade(filtrados.filter(c => c.tipo === "dm"));

  nav.innerHTML = [
    geral.length ? `<div class="qzc-sec-list">${geral.map(chatHtmlItemCanal).join("")}</div>` : "",
    chatRenderizarSecao("cargos", "Cargos", cargos),
    chatRenderizarSecao("grupos", "Grupos", grupos, { acaoAdd: "novo-grupo", mostrarVazio: "Crie um grupo clicando em +" }),
    chatRenderizarSecao("dms", "Conversas individuais", dms, { acaoAdd: "nova-dm", mostrarVazio: "Clique em + para iniciar uma conversa" }),
  ].join("");
}

function chatRenderizarModal() {
  const slot = document.getElementById("qzcModalSlot");
  if (!slot) return;
  if (!CHAT_ST.modal) {
    slot.innerHTML = "";
    return;
  }
  if (CHAT_ST.modal === "chamar-atencao") {
    if (!document.getElementById("qzChamarModalOv") && typeof chatRenderizarModalChamar === "function") {
      chatRenderizarModalChamar();
    }
    return;
  }

  if (CHAT_ST.modal === "novo-grupo") {
    const outros = CHAT_ST.equipe.filter(p => p.login !== CHAT_ST.eu?.login);
    slot.innerHTML = `
      <div class="qzc-modal-ov" data-qzc-modal-bg>
        <form class="qzc-modal" id="qzcFormNovoGrupo">
          <div class="qzc-modal-h">
            <span>Novo grupo</span>
            <button type="button" class="qzc-icbtn" data-qzc-modal="">✕</button>
          </div>
          <div class="qzc-modal-b">
            <div>
              <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">Nome do grupo *</label>
              <input class="qzc-filter" name="nome" maxlength="80" required placeholder="Ex.: Campanha Black Friday">
            </div>
            <div>
              <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">Descrição (opcional)</label>
              <input class="qzc-filter" name="descricao" maxlength="240" placeholder="Assunto ou objetivo do grupo">
            </div>
            <div>
              <label style="display:block;font-size:12.5px;font-weight:700;margin-bottom:4px">Participantes</label>
              <div class="qzc-chk-list">
                ${outros.map(p => `
                  <label class="qzc-chk-row">
                    <input type="checkbox" name="membro" value="${chatEsc(p.login)}">
                    ${chatAvatarHtml(p.avatar, p.nome, "qzc-ch-av")}
                    <span style="flex:1;font-weight:600">${chatEsc(p.nome)}</span>
                    <span style="font-size:11.5px;color:var(--ink2)">${chatEsc(CHAT_PERFIS_LABEL[p.funcao] || p.funcao)}</span>
                  </label>
                `).join("")}
              </div>
              <div style="font-size:11.5px;color:var(--ink2);margin-top:4px">Mestre, Gestão e Coordenação têm acesso automático a todos os grupos.</div>
            </div>
            <div id="qzcModalErr" style="color:var(--danger);font-size:12.5px;font-weight:600"></div>
          </div>
          <div class="qzc-modal-f">
            <button type="button" class="qzc-btn-sm" data-qzc-modal="">Cancelar</button>
            <button type="submit" class="qzc-btn-sm pri">Criar grupo</button>
          </div>
        </form>
      </div>
    `;
    const form = document.getElementById("qzcFormNovoGrupo");
    form?.addEventListener("submit", async ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const nome = String(fd.get("nome") || "").trim();
      const descricao = String(fd.get("descricao") || "").trim();
      const membros = fd.getAll("membro").map(String);
      const errEl = document.getElementById("qzcModalErr");
      try {
        const r = await chatApiPost("grupo.criar", { nome, descricao, membros });
        CHAT_ST.modal = "";
        await chatCarregarCanais({ preservarAtual: true });
        if (r.canal?.id) await chatSelecionarCanal(r.canal.id);
      } catch (e) {
        if (errEl) errEl.textContent = e.message || "Erro ao criar grupo.";
      }
    });
    return;
  }

  if (CHAT_ST.modal === "nova-dm") {
    const outros = CHAT_ST.equipe.filter(p => p.login !== CHAT_ST.eu?.login);
    slot.innerHTML = `
      <div class="qzc-modal-ov" data-qzc-modal-bg>
        <div class="qzc-modal">
          <div class="qzc-modal-h">
            <span>Nova conversa individual</span>
            <button type="button" class="qzc-icbtn" data-qzc-modal="">✕</button>
          </div>
          <div class="qzc-modal-b">
            <input class="qzc-filter" id="qzcDmBusca" placeholder="Filtrar pessoa da equipe…">
            <div class="qzc-chk-list" id="qzcDmLista" style="max-height:300px">
              ${outros.map(p => {
                const on = CHAT_ST.onlineSet.has(p.login);
                return `
                  <button type="button" class="qzc-ch" data-qzc-iniciar-dm="${chatEsc(p.login)}" data-qzc-dm-nome="${chatEsc(p.nome.toLowerCase())}">
                    <span class="qzc-ch-av">
                      ${p.avatar && /^data:image\//.test(p.avatar) ? `<img src="${chatEsc(p.avatar)}" alt="">` : chatEsc(chatIniciais(p.nome))}
                      ${on ? `<span class="qzc-av-dot"></span>` : ""}
                    </span>
                    <span class="qzc-ch-txt">
                      <span class="qzc-ch-name">${chatEsc(p.nome)}</span>
                      <span class="qzc-ch-prev">${chatEsc(CHAT_PERFIS_LABEL[p.funcao] || p.funcao)}${on ? " · Online" : ""}</span>
                    </span>
                  </button>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    `;
    const inp = document.getElementById("qzcDmBusca");
    inp?.addEventListener("input", () => {
      const q = inp.value.trim().toLowerCase();
      document.querySelectorAll("#qzcDmLista [data-qzc-iniciar-dm]").forEach(b => {
        b.hidden = Boolean(q && !b.dataset.qzcDmNome.includes(q));
      });
    });
    inp?.focus();
  }
}
