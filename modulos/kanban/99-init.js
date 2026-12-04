// Tarefas > Kanban (Task #9) — 99-init.js: registro do módulo e listeners do quadro.
window.QZ.modulo({
  id: "kanban",
  iniciar(ctx) {
    kbInjetarEstilos();
    kbState.ctx = ctx;
    kbState.el = ctx.el;

    ctx.el.innerHTML = `
      <div class="kb-head">
        <div>
          <h2>Tarefas · Kanban</h2>
          <div class="kb-sub">Produção de peças em 6 etapas integrada à Carteira, Briefings e Aprovação de Peças.</div>
        </div>
        <span style="flex:1"></span>
        <div class="kb-meta-pill" id="kbMetaPill">Carregando meta…</div>
        <select id="kbMesSel" aria-label="Mês de produção"></select>
        <button type="button" class="btn" id="kbFormatosBtn" hidden>⚙️ Formatos</button>
        <button type="button" class="btn primary" id="kbNovaBtn">+ Nova tarefa</button>
      </div>
      <div class="kb-fbar">
        <select id="kbFCli" aria-label="Filtrar por cliente"><option value="">Todos os clientes</option></select>
        <select id="kbFResp" aria-label="Filtrar por responsável"><option value="">Todos os responsáveis</option></select>
        <select id="kbFDa" aria-label="Filtrar por diretor de arte"><option value="">Todos os DAs</option></select>
        <select id="kbFTipo" aria-label="Filtrar por tipo"><option value="">Online e Offline</option><option value="online">🌐 Online</option><option value="offline">📦 Offline</option></select>
        <input id="kbFBusca" type="search" placeholder="Buscar por título, formato ou cliente…">
        <button type="button" class="btn small" id="kbLimparBtn">Limpar filtros</button>
      </div>
      <div class="kb-board" id="kbBoard">${kbUi.carregando("Carregando Kanban…")}</div>`;

    const el = ctx.el;
    el.querySelector("#kbNovaBtn").onclick = () => kbAbrirModalCard(null);
    el.querySelector("#kbFormatosBtn").onclick = () => kbAbrirFormatosModal();
    el.querySelector("#kbMesSel").onchange = e => kbCarregar(e.target.value);
    el.querySelector("#kbFCli").onchange = e => { kbState.filtros.clienteId = e.target.value; kbRenderBoard(); };
    el.querySelector("#kbFResp").onchange = e => { kbState.filtros.responsavel = e.target.value; kbRenderBoard(); };
    el.querySelector("#kbFDa").onchange = e => { kbState.filtros.da = e.target.value; kbRenderBoard(); };
    el.querySelector("#kbFTipo").onchange = e => { kbState.filtros.tipoMidia = e.target.value; kbRenderBoard(); };
    el.querySelector("#kbFBusca").oninput = e => { kbState.filtros.busca = e.target.value; kbRenderBoard(); };
    el.querySelector("#kbLimparBtn").onclick = () => {
      kbState.filtros = { clienteId: "", responsavel: "", da: "", tipoMidia: "", busca: "" };
      ["#kbFCli", "#kbFResp", "#kbFDa", "#kbFTipo", "#kbFBusca"].forEach(s => { const x = el.querySelector(s); if (x) x.value = ""; });
      kbRenderBoard();
    };

    const board = el.querySelector("#kbBoard");
    board.addEventListener("click", async ev => {
      if (ev.target.closest("[data-kb-stop]")) return;

      const briefBtn = ev.target.closest("[data-kb-brief]");
      if (briefBtn) {
        ev.stopPropagation();
        kbAbrirBriefingCliente(briefBtn.dataset.kbBrief, briefBtn.dataset.kbBriefNome);
        return;
      }
      const movBtn = ev.target.closest("[data-kb-mover]");
      if (movBtn) {
        ev.stopPropagation();
        await kbMoverColuna(movBtn.dataset.kbMover, movBtn.dataset.destino);
        return;
      }
      const subBtn = ev.target.closest("[data-kb-subir]");
      if (subBtn) {
        ev.stopPropagation();
        kbAbrirModalCard(subBtn.dataset.kbSubir, { focarEnvio: true });
        return;
      }
      const cliOk = ev.target.closest("[data-kb-cli-ok]");
      if (cliOk) {
        ev.stopPropagation();
        try {
          await kbApi.post("decisao-cliente", { id: cliOk.dataset.kbCliOk, decisao: "aprovada" });
          ctx.toast("Aprovado pelo cliente! Entrega contabilizada.");
          await kbCarregar();
        } catch (e) { ctx.toast(e.message); }
        return;
      }
      const cliRec = ev.target.closest("[data-kb-cli-rec]");
      if (cliRec) {
        ev.stopPropagation();
        kbAbrirModalCard(cliRec.dataset.kbCliRec, { focarRecusaCliente: true });
        return;
      }
      const card = ev.target.closest("[data-kb-card]");
      if (card) kbAbrirModalCard(card.dataset.kbCard);
    });

    board.addEventListener("dragstart", ev => {
      const card = ev.target.closest("[data-kb-card]");
      if (!card || card.getAttribute("draggable") !== "true") return;
      kbState.dragId = card.dataset.kbCard;
      card.classList.add("dragging");
      try { ev.dataTransfer.setData("text/plain", kbState.dragId); } catch {}
    });
    board.addEventListener("dragend", () => {
      kbState.dragId = null;
      board.querySelectorAll(".kb-card.dragging").forEach(c => c.classList.remove("dragging"));
      board.querySelectorAll(".kb-col.drag-over").forEach(c => c.classList.remove("drag-over"));
    });
    board.addEventListener("dragover", ev => {
      const col = ev.target.closest(".kb-col");
      if (!col || !kbState.dragId) return;
      ev.preventDefault();
      board.querySelectorAll(".kb-col.drag-over").forEach(c => { if (c !== col) c.classList.remove("drag-over"); });
      col.classList.add("drag-over");
    });
    board.addEventListener("drop", async ev => {
      const col = ev.target.closest(".kb-col");
      if (!col) return;
      ev.preventDefault();
      col.classList.remove("drag-over");
      const id = kbState.dragId || ev.dataTransfer?.getData("text/plain");
      kbState.dragId = null;
      if (id) await kbMoverColuna(id, col.dataset.col);
    });

    kbCarregar();
  },
  aoMostrar() {
    if (kbState.el && !kbState.carregando) kbCarregar();
  },
});
