// Tarefas > Kanban (Tasks #9 e #10) — 99-init.js: registro do módulo, abas de visão e listeners unificados.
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
          <div class="kb-sub">Planejamentos mensais, produção em 6 etapas e Pauta de Designers integrados à Carteira e Aprovação de Peças.</div>
        </div>
        <span style="flex:1"></span>
        <div class="kb-meta-pill" id="kbMetaPill">Carregando meta…</div>
        <select id="kbMesSel" aria-label="Mês de produção"></select>
        <button type="button" class="btn" id="kbFormatosBtn" hidden>⚙️ Formatos</button>
        <button type="button" class="btn" id="kbNovoPlanBtn">📄 + Planejamento</button>
        <button type="button" class="btn primary" id="kbNovaBtn">+ Nova tarefa</button>
      </div>
      <div class="kb-views" role="tablist" aria-label="Visualizações do Kanban">
        <button type="button" class="kb-view-btn" data-kb-visao="planejamentos" role="tab">📋 Planejamentos <span class="kb-view-cnt">0</span></button>
        <button type="button" class="kb-view-btn" data-kb-visao="design" role="tab">📑 Design (Por Status) <span class="kb-view-cnt">0</span></button>
        <button type="button" class="kb-view-btn" data-kb-visao="designers" role="tab">🎨 Pauta Designers <span class="kb-view-cnt">0</span></button>
        <button type="button" class="kb-view-btn" data-kb-visao="etapas" role="tab">🗂️ Etapas (6 colunas) <span class="kb-view-cnt">0</span></button>
        <button type="button" class="kb-view-btn" data-kb-visao="aprovacao" role="tab">✅ Aprovação de Peças <span class="kb-view-cnt">0</span></button>
      </div>
      <div class="kb-fbar">
        <select id="kbFCli" aria-label="Filtrar por cliente"><option value="">Todos os clientes</option></select>
        <select id="kbFPlan" aria-label="Filtrar por planejamento"><option value="">Todos os planejamentos</option></select>
        <select id="kbFResp" aria-label="Filtrar por responsável"><option value="">Todos os responsáveis</option></select>
        <select id="kbFDa" aria-label="Filtrar por designer"><option value="">Todos os designers</option></select>
        <select id="kbFTipo" aria-label="Filtrar por tipo"><option value="">Online e Offline</option><option value="online">🌐 Online</option><option value="offline">📦 Offline</option></select>
        <select id="kbFPrio" aria-label="Filtrar por prioridade">
          <option value="">Todas prioridades</option>
          <option value="urgente">⚑ Urgente</option>
          <option value="alta">⚑ Alta</option>
          <option value="normal">⚑ Normal</option>
          <option value="baixa">⚑ Baixa</option>
        </select>
        <input id="kbFBusca" type="search" placeholder="Buscar por título, formato ou cliente…">
        <button type="button" class="btn small" id="kbLimparBtn">Limpar filtros</button>
      </div>
      <div id="kbStage">${kbUi.carregando("Carregando Kanban…")}</div>`;

    const el = ctx.el;
    el.querySelector("#kbNovaBtn").onclick = () => kbAbrirModalCard(null);
    el.querySelector("#kbNovoPlanBtn").onclick = () => kbAbrirModalPlanejamento(null);
    el.querySelector("#kbFormatosBtn").onclick = () => kbAbrirFormatosModal();
    el.querySelector("#kbMesSel").onchange = e => kbCarregar(e.target.value);
    el.querySelector("#kbFCli").onchange = e => { kbState.filtros.clienteId = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFPlan").onchange = e => { kbState.filtros.planejamentoId = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFResp").onchange = e => { kbState.filtros.responsavel = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFDa").onchange = e => { kbState.filtros.da = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFTipo").onchange = e => { kbState.filtros.tipoMidia = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFPrio").onchange = e => { kbState.filtros.prioridade = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbFBusca").oninput = e => { kbState.filtros.busca = e.target.value; kbRenderAtual(); };
    el.querySelector("#kbLimparBtn").onclick = () => {
      kbState.filtros = { clienteId: "", planejamentoId: "", responsavel: "", da: "", tipoMidia: "", prioridade: "", busca: "" };
      ["#kbFCli", "#kbFPlan", "#kbFResp", "#kbFDa", "#kbFTipo", "#kbFPrio", "#kbFBusca"].forEach(s => { const x = el.querySelector(s); if (x) x.value = ""; });
      kbRenderAtual();
    };

    el.querySelectorAll("[data-kb-visao]").forEach(btn => {
      btn.onclick = () => {
        kbState.visao = btn.dataset.kbVisao;
        kbSalvarVisao(kbState.visao);
        kbRenderAtual();
      };
    });

    const stage = el.querySelector("#kbStage");
    stage.addEventListener("click", async ev => {
      const irAprov = ev.target.closest("[data-kb-ir-aprovacao]");
      if (irAprov) {
        ev.stopPropagation();
        const tid = irAprov.dataset.kbIrAprovacao;
        kbState.visao = "aprovacao";
        kbState.aprovacoes.filtro = "em_revisao";
        kbSalvarVisao("aprovacao");
        kbRenderAtual();
        await kbCarregarAprovacoes({ forcar: true });
        document.getElementById(`kb-aprov-${tid}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (ev.target.closest("[data-kb-stop]")) return;

      // Ações da visão Aprovação de Peças (integrada ao Kanban)
      const aprovSt = ev.target.closest("[data-kb-aprov-st]");
      if (aprovSt) {
        kbState.aprovacoes.filtro = aprovSt.dataset.kbAprovSt || "em_revisao";
        kbRenderAprovacao();
        return;
      }
      if (ev.target.closest("[data-kb-aprov-reload]")) {
        await kbCarregarAprovacoes({ forcar: true });
        return;
      }
      const aprovSlide = ev.target.closest("[data-kb-aprov-slide]");
      if (aprovSlide) {
        const pid = aprovSlide.dataset.kbAprovSlide;
        const dir = Number(aprovSlide.dataset.dir) || 0;
        const it = (kbState.aprovacoes.itens || []).find(x => x.peca?.id === pid);
        const v = it?.peca?.versoes?.[it.peca.versoes.length - 1];
        const total = ((v?.arquivos || []).filter(a => !String(a.tipo || "").startsWith("video/")).length)
          + ((v?.links || []).filter(l => {
            const fid = kbAprovExtrairDriveId(l);
            return fid && (v?.linksMeta?.[fid]?.tipo === "imagem");
          }).length);
        if (total > 1) {
          const cur = Number(kbState.aprovSlides[pid]) || 0;
          kbState.aprovSlides[pid] = (cur + dir + total) % total;
          kbRenderAprovacao();
        }
        return;
      }
      const aprovZoom = ev.target.closest("[data-kb-aprov-zoom]");
      if (aprovZoom) {
        kbAbrirLightboxMidia(aprovZoom.dataset.kbAprovZoom, aprovZoom.dataset.kbAprovZoomTit, aprovZoom.dataset.kbAprovZoomExt);
        return;
      }
      const aprovDec = ev.target.closest("[data-kb-aprov-decidir]");
      if (aprovDec) {
        const pid = aprovDec.dataset.kbAprovDecidir;
        const decisao = aprovDec.dataset.dec;
        const ta = stage.querySelector(`[data-kb-aprov-com="${CSS.escape(pid)}"]`);
        const msgEl = stage.querySelector(`[data-kb-aprov-msg="${CSS.escape(pid)}"]`);
        const comentario = String(ta?.value || "").trim();
        if (decisao !== "aprovada" && !comentario) {
          if (msgEl) msgEl.textContent = "Escreva um comentário para pedir alteração ou reprovar.";
          ta?.focus();
          return;
        }
        aprovDec.disabled = true;
        try {
          await kbPecApi.post("peca.decidir", { id: pid, decisao, comentario });
          ctx.toast(decisao === "aprovada" ? "Peça aprovada! Enviada para Aprovação do cliente." : "Devolvida para Direção de arte (Para alteração).");
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
          await kbCarregar();
        } catch (e) {
          if (msgEl) msgEl.textContent = e.message;
          aprovDec.disabled = false;
        }
        return;
      }
      const aprovCli = ev.target.closest("[data-kb-aprov-cli]");
      if (aprovCli) {
        const tid = aprovCli.dataset.kbAprovCli;
        const decisao = aprovCli.dataset.dec;
        const ta = stage.querySelector(`[data-kb-aprov-climot="${CSS.escape(tid)}"]`);
        const msgEl = stage.querySelector(`[data-kb-aprov-climsg="${CSS.escape(tid)}"]`);
        const motivo = String(ta?.value || "").trim();
        if (decisao === "recusada" && !motivo) {
          if (msgEl) msgEl.textContent = "Escreva o motivo do ajuste pedido pelo cliente.";
          ta?.focus();
          return;
        }
        aprovCli.disabled = true;
        try {
          await kbApi.post("decisao-cliente", { id: tid, decisao, motivo });
          ctx.toast(decisao === "aprovada" ? "Aprovado pelo cliente! Entrega contabilizada." : "Devolvido para Direção de arte.");
          await kbCarregar();
        } catch (e) {
          if (msgEl) msgEl.textContent = e.message;
          aprovCli.disabled = false;
        }
        return;
      }
      const aprovCom = ev.target.closest("[data-kb-aprov-comentar]");
      if (aprovCom) {
        const pid = aprovCom.dataset.kbAprovComentar;
        const inp = stage.querySelector(`[data-kb-aprov-chat="${CSS.escape(pid)}"]`);
        const texto = String(inp?.value || "").trim();
        if (!texto) { inp?.focus(); return; }
        aprovCom.disabled = true;
        try {
          await kbPecApi.post("peca.comentar", { id: pid, comentario: texto });
          ctx.toast("Comentário adicionado");
          await kbCarregarAprovacoes({ forcar: true });
        } catch (e) {
          ctx.toast(e.message || "Erro ao comentar");
          aprovCom.disabled = false;
        }
        return;
      }

      // Ações da visão Planejamentos
      if (ev.target.closest("[data-kb-novo-plan]")) {
        kbAbrirModalPlanejamento(null);
        return;
      }
      if (ev.target.closest("[data-kb-gerar-plan]")) {
        await kbGerarPlanejamentosMes();
        return;
      }
      const grpBtn = ev.target.closest("[data-kb-plan-agrupar]");
      if (grpBtn) {
        kbState.planAgrupar = grpBtn.dataset.kbPlanAgrupar;
        kbRenderPlanejamentos();
        return;
      }
      if (ev.target.closest("[data-kb-plan-expandir-todos]")) {
        (kbState.dados?.planejamentos || []).forEach(p => kbState.planExpandidos.add(p.id));
        kbRenderPlanejamentos();
        return;
      }
      if (ev.target.closest("[data-kb-plan-recolher-todos]")) {
        kbState.planExpandidos.clear();
        kbRenderPlanejamentos();
        return;
      }
      if (ev.target.closest("[data-kb-toggle-avulsas]")) {
        kbState.avulsasAberto = !kbState.avulsasAberto;
        kbRenderPlanejamentos();
        return;
      }
      const planToggle = ev.target.closest("[data-kb-plan-toggle]");
      if (planToggle) {
        const pid = planToggle.dataset.kbPlanToggle;
        if (kbState.planExpandidos.has(pid)) kbState.planExpandidos.delete(pid);
        else kbState.planExpandidos.add(pid);
        kbRenderPlanejamentos();
        return;
      }
      const planEdit = ev.target.closest("[data-kb-plan-edit]");
      if (planEdit) {
        ev.stopPropagation();
        kbAbrirModalPlanejamento(planEdit.dataset.kbPlanEdit);
        return;
      }
      const planAddSub = ev.target.closest("[data-kb-plan-add-sub]");
      if (planAddSub) {
        ev.stopPropagation();
        const pid = planAddSub.dataset.kbPlanAddSub;
        const pObj = (kbState.dados?.planejamentos || []).find(p => p.id === pid);
        kbState.planExpandidos.add(pid);
        kbAbrirModalCard(null, {
          preenchimento: pObj
            ? { planejamentoId: pObj.id, clienteId: pObj.clienteId, mesProducao: pObj.mesProducao, responsavelLogin: pObj.responsavelLogin }
            : { planejamentoId: pid },
        });
        return;
      }

      // Filtros da visão Pauta Designers
      const daFiltro = ev.target.closest("[data-kb-da-filtro]");
      if (daFiltro) {
        kbState.designersFiltro = daFiltro.dataset.kbDaFiltro;
        kbRenderPautaDesigners();
        return;
      }

      // Controles da visão Design (Por Status)
      const desToggle = ev.target.closest("[data-kb-des-toggle]");
      if (desToggle) {
        const gid = desToggle.dataset.kbDesToggle;
        if (kbState.designColapsados.has(gid)) kbState.designColapsados.delete(gid);
        else kbState.designColapsados.add(gid);
        kbRenderDesignStatus();
        return;
      }
      if (ev.target.closest("[data-kb-des-expandir]")) {
        kbState.designColapsados.clear();
        kbRenderDesignStatus();
        return;
      }
      if (ev.target.closest("[data-kb-des-recolher]")) {
        KB_DES_GRUPOS.forEach(g => kbState.designColapsados.add(g));
        kbRenderDesignStatus();
        return;
      }
      const sdBtn = ev.target.closest("[data-kb-status-design]");
      if (sdBtn) {
        ev.stopPropagation();
        await kbAlterarStatusDesign(sdBtn.dataset.kbStatusDesign, sdBtn.dataset.status);
        return;
      }

      // Ações comuns em cards (Etapas, Pauta Designers e Subtarefas)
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

    stage.addEventListener("change", async ev => {
      const selSd = ev.target.closest("[data-kb-sd-sel]");
      if (selSd) {
        ev.stopPropagation();
        await kbAlterarStatusDesign(selSd.dataset.kbSdSel, selSd.value);
      }
    });

    // Drag-and-drop unificado para Kanban (Etapas) e Pauta Designers
    stage.addEventListener("dragstart", ev => {
      const card = ev.target.closest("[data-kb-card]");
      if (!card || card.getAttribute("draggable") !== "true") return;
      kbState.dragId = card.dataset.kbCard;
      kbState.dragOrigem = card.dataset.kbDaCard ? "designers" : "etapas";
      card.classList.add("dragging");
      try { ev.dataTransfer.setData("text/plain", kbState.dragId); } catch {}
    });
    stage.addEventListener("dragend", () => {
      kbState.dragId = null;
      kbState.dragOrigem = "";
      stage.querySelectorAll(".kb-card.dragging").forEach(c => c.classList.remove("dragging"));
      stage.querySelectorAll(".kb-col.drag-over, .kb-da-col.drag-over").forEach(c => c.classList.remove("drag-over"));
    });
    stage.addEventListener("dragover", ev => {
      if (!kbState.dragId) return;
      const col = kbState.dragOrigem === "designers"
        ? ev.target.closest(".kb-da-col")
        : ev.target.closest(".kb-col");
      if (!col) return;
      ev.preventDefault();
      stage.querySelectorAll(".kb-col.drag-over, .kb-da-col.drag-over").forEach(c => { if (c !== col) c.classList.remove("drag-over"); });
      col.classList.add("drag-over");
    });
    stage.addEventListener("drop", async ev => {
      const id = kbState.dragId || ev.dataTransfer?.getData("text/plain");
      const origem = kbState.dragOrigem;
      kbState.dragId = null;
      kbState.dragOrigem = "";
      if (!id) return;
      if (origem === "designers") {
        const daCol = ev.target.closest(".kb-da-col");
        if (!daCol) return;
        ev.preventDefault();
        daCol.classList.remove("drag-over");
        await kbReatribuirDesigner(id, daCol.dataset.daCol || "");
        return;
      }
      const col = ev.target.closest(".kb-col");
      if (!col) return;
      ev.preventDefault();
      col.classList.remove("drag-over");
      await kbMoverColuna(id, col.dataset.col);
    });

    const aplicarDeepLinkUrl = async () => {
      const visUrl = kbParamDaUrl("visao");
      const mesUrl = kbParamDaUrl("mes");
      const tarUrl = kbParamDaUrl("tarefa");
      if (visUrl && KB_VISOES_VALIDAS.includes(visUrl)) {
        kbState.visao = visUrl;
        kbSalvarVisao(visUrl);
      }
      await kbCarregar(mesUrl || "");
      if (tarUrl) {
        try { history.replaceState(null, "", `${location.pathname}${location.search}#kanban`); } catch {}
        kbAbrirModalCard(tarUrl);
      }
    };

    aplicarDeepLinkUrl();
  },
  aoMostrar() {
    if (!kbState.el || kbState.carregando) return;
    const visUrl = kbParamDaUrl("visao");
    const mesUrl = kbParamDaUrl("mes");
    const tarUrl = kbParamDaUrl("tarefa");
    if (visUrl && KB_VISOES_VALIDAS.includes(visUrl)) {
      kbState.visao = visUrl;
      kbSalvarVisao(visUrl);
    }
    kbCarregar(mesUrl || "").then(() => {
      if (tarUrl) {
        try { history.replaceState(null, "", `${location.pathname}${location.search}#kanban`); } catch {}
        kbAbrirModalCard(tarUrl);
      }
    });
  },
});
