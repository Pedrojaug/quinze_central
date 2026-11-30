// Modal de Agendas Externas (.ics): cada usuário edita o próprio link; gestão/coordenação gerenciam todos.
function agGarantirModalFeeds() {
  let dlg = document.getElementById("agDlgFeeds");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "agDlgFeeds";
  dlg.className = "ag-dlg ag-dlg-feeds";
  dlg.innerHTML = `
    <form method="dialog" id="agFrmFeeds">
      <div class="m-head">
        <h2 style="margin:0">Agendas externas (.ics)</h2>
        <div class="hint" id="agFeedsSub"></div>
      </div>
      <div class="m-body">
        <div class="full ag-feeds-list" id="agFeedsRows"></div>
        <div class="full ag-feeds-ro" id="agFeedsOutros" hidden></div>
        <details class="full">
          <summary class="hint" style="cursor:pointer">Onde encontro o link iCal?</summary>
          <ul class="hint" style="margin:6px 0 0;padding-left:18px">
            <li><b>Google Agenda:</b> Configurações › clique na sua agenda › “Endereço secreto no formato iCal”.</li>
            <li><b>Outlook / Microsoft 365:</b> Configurações › Calendário › Calendários compartilhados › Publicar um calendário › copie o link ICS.</li>
            <li><b>Outros (Zoho, Apple, Locaweb):</b> procure por “publicar”, “compartilhar” ou “link iCal/ICS” nas configurações da agenda.</li>
          </ul>
          <p class="hint">Quem tiver o link consegue ver a agenda: cole apenas links da própria equipe.</p>
        </details>
        <div class="full hint" id="agFeedsErr" style="color:var(--danger);font-weight:600"></div>
      </div>
      <div class="m-foot">
        <button type="button" class="btn" id="agFeedsCancel">Cancelar</button>
        <button type="submit" class="btn primary" id="agFeedsSave">Salvar links</button>
      </div>
    </form>
  `;
  document.body.appendChild(dlg);

  dlg.querySelector("#agFeedsCancel").addEventListener("click", () => dlg.close());
  dlg.querySelector("#agFrmFeeds").addEventListener("submit", async ev => {
    ev.preventDefault();
    const errEl = dlg.querySelector("#agFeedsErr");
    errEl.textContent = "";
    const saveBtn = dlg.querySelector("#agFeedsSave");
    const podeTodos = Boolean(agState.base?.usuario?.podeGerenciarTodos);

    let payload;
    if (podeTodos) {
      const feeds = {};
      for (const inp of dlg.querySelectorAll("[data-ag-feed]")) {
        const u = inp.value.trim();
        if (u) feeds[inp.dataset.agFeed] = u;
      }
      payload = { feeds };
    } else {
      const meuInp = dlg.querySelector("[data-ag-feed]");
      payload = { url: meuInp ? meuInp.value.trim() : "" };
    }

    saveBtn.disabled = true;
    try {
      const res = await agApi("feeds.salvar", payload);
      if (agState.base && Array.isArray(res.feeds)) agState.base.feeds = res.feeds;
      agState.feedsStatus = {};
      agRenderLegendaCategorias();
      agRecarregarFontesCalendario();
      dlg.close();
      agState.ctx.toast("Agendas externas salvas");
    } catch (err) {
      errEl.textContent = err.message || "Não foi possível salvar os links.";
    } finally {
      saveBtn.disabled = false;
    }
  });

  return dlg;
}

function agBadgeStatusFeed(feed) {
  if (!feed.url) return `<span class="ag-feed-st vazio">Não conectada</span>`;
  const st = agState.feedsStatus[feed.chave];
  if (st === "erro") return `<span class="ag-feed-st erro">⚠️ Erro ao ler</span>`;
  return `<span class="ag-feed-st ok">✓ Conectada</span>`;
}

function agAbrirModalFeeds() {
  const dlg = agGarantirModalFeeds();
  const podeTodos = Boolean(agState.base?.usuario?.podeGerenciarTodos);
  const feeds = agState.base?.feeds || [];
  const editaveis = podeTodos ? feeds : feeds.filter(f => f.podeEditar);
  const outrosConectados = podeTodos ? [] : feeds.filter(f => !f.podeEditar && f.url);

  dlg.querySelector("#agFeedsSub").textContent = podeTodos
    ? "Conecte os links iCal (.ics) da equipe. Como gestão/coordenação, você gerencia todos os links."
    : "Conecte o link iCal (.ics) da sua própria agenda (Google Agenda, Outlook, Zoho ou Apple).";

  dlg.querySelector("#agFeedsRows").innerHTML = editaveis.map(f => {
    const chaveSalvar = f.usuarioLogin || f.chave;
    return `
      <div class="ag-feed-row">
        <div class="ag-feed-row-top">
          <span class="ag-feed-who">${agAvatarHtml({ usuarioLogin: f.usuarioLogin, nome: f.nome })}<span>${agEsc(f.nome)}${f.legado ? " <small class=\"muted\">(legado)</small>" : ""}</span></span>
          ${agBadgeStatusFeed(f)}
        </div>
        <input data-ag-feed="${agEsc(chaveSalvar)}" value="${agEsc(f.url || "")}" placeholder="https://… .ics" aria-label="Link iCal de ${agEsc(f.nome)}">
      </div>
    `;
  }).join("") || `<p class="muted">Nenhum usuário disponível para configurar.</p>`;

  const outrosEl = dlg.querySelector("#agFeedsOutros");
  if (outrosConectados.length) {
    outrosEl.hidden = false;
    outrosEl.innerHTML = `Outras agendas da equipe conectadas: <b>${outrosConectados.map(f => agEsc(f.nome)).join(", ")}</b>.`;
  } else {
    outrosEl.hidden = true;
    outrosEl.innerHTML = "";
  }

  dlg.querySelector("#agFeedsErr").textContent = "";
  dlg.querySelector("#agFeedsSave").textContent = podeTodos ? "Salvar links" : "Salvar meu link";
  dlg.showModal();
}
