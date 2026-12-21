// Tela principal do Meu to-do: cabeçalho limpo com "+ Nova tarefa", captura rápida em 1 linha,
// filtros, busca, miniaturas clicáveis (lightbox), anexos, links e repasses recebidos.

function minhas(ctx) {
  const el = ctx.el;
  let visao = "hoje";
  let tipoFiltro = "";
  let clienteFiltro = "";
  let busca = "";
  let lista = [];
  let repassesRecebidos = [];
  let apagar = null;
  let recusandoId = null;

  const opClientes = sel => `<option value="">Todos os clientes</option>${(base.clientes || []).map(c => `<option value="${esc(c.id)}"${c.id === sel ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}`;
  const opPessoas = sel => `<option value="">Todas as pessoas</option>${(base.pessoas || []).map(p => `<option value="${esc(p.login)}"${p.login === sel ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}`;

  async function montar() {
    try { await carregarBase(true); } catch (e) { el.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
    const g = base.veTodas;
    const soPriv = Boolean(base.somentePrivada);
    const subTxt = soPriv
      ? "🔒 Lista pessoal privada — somente você vê estas tarefas e elas não entram no Relatório das 20h."
      : (g
        ? "Atividades da equipe e lembretes pessoais. Tarefas 🔒 Privadas ficam visíveis só para você e fora do Relatório das 20h."
        : "Atividades do dia e lembretes pessoais. Tarefas 🔒 Privadas ficam visíveis só para você e não entram no Relatório das 20h.");

    el.innerHTML = `<div class="tr-h">
        <div>
          <h2>Meu to-do</h2>
          <div class="tr-sub">${subTxt}</div>
        </div>
        <span class="sp"></span>
        <button class="btn primary tr-btn-nova" type="button" data-acao="nova-tarefa">＋ Nova tarefa</button>
      </div>

      <div data-box="repasses"></div>

      <form class="tr-quick${soPriv ? " is-priv" : ""}" data-x="quick">
        <span class="tr-quick-ico" aria-hidden="true">+</span>
        <input data-q="titulo" maxlength="200" placeholder="${soPriv ? "Adicionar lembrete privado rápido… (Enter para salvar)" : "Adicionar tarefa rápida para hoje… (Enter para salvar)"}" aria-label="Adicionar tarefa rápida">
        <div class="tr-quick-acts">
          ${soPriv
            ? `<span class="tr-tag priv" title="Suas tarefas são sempre privadas">🔒 Tarefa privada</span>`
            : `<label class="tr-quick-priv" title="Ative para criar uma tarefa privada (só você vê e fora do Relatório das 20h)">
                <input type="checkbox" data-q="privada" role="switch" aria-label="Tarefa privada">
                <span class="tr-sw" aria-hidden="true"></span>
                <span>🔒 Privada</span>
              </label>`}
          <button class="btn small" type="button" data-acao="expandir-quick" title="Abrir painel completo com imagens, descrição e prazo">Detalhar ↗</button>
          <button class="btn small primary" type="submit">Adicionar</button>
        </div>
      </form>

      <div class="tr-toolbar">
        <div class="tr-seg" role="group" aria-label="Filtrar por período">
          <button type="button" data-v="hoje" aria-pressed="true">Hoje</button>
          <button type="button" data-v="todas" aria-pressed="false">Todas</button>
          <button type="button" data-v="concluidas" aria-pressed="false">Concluídas</button>
        </div>
        ${!soPriv ? `<div class="tr-seg" role="group" aria-label="Filtrar por visibilidade">
          <button type="button" data-tipo="" aria-pressed="true">Todas</button>
          <button type="button" data-tipo="equipe" aria-pressed="false">📋 Equipe</button>
          <button type="button" data-tipo="privadas" aria-pressed="false">🔒 Privadas</button>
        </div>` : ""}
        <span class="sp"></span>
        <input type="search" class="tr-search" data-x="busca" placeholder="🔍 Buscar tarefa, nota ou cliente…" aria-label="Buscar tarefas">
        <select class="tr-filter-sel" data-x="cliente" aria-label="Filtrar por cliente">${opClientes(clienteFiltro)}</select>
        ${g ? `<select class="tr-filter-sel" data-x="pessoa" aria-label="Filtrar por pessoa">${opPessoas("")}</select>` : ""}
      </div>

      <div class="tr-card"><div class="tr-list" data-box="lista"><div class="tr-vazio">Carregando…</div></div></div>`;

    const quickForm = el.querySelector('[data-x="quick"]');
    const quickPrivChk = el.querySelector('[data-q="privada"]');
    const quickTitInp = el.querySelector('[data-q="titulo"]');
    const atualizarVisualQuickPriv = () => {
      if (!quickForm || soPriv) return;
      const on = Boolean(quickPrivChk?.checked);
      quickForm.classList.toggle("is-priv", on);
      if (quickTitInp) {
        quickTitInp.placeholder = on
          ? "Adicionar tarefa privada rápida… (só você vê · Enter para salvar)"
          : "Adicionar tarefa rápida para hoje… (Enter para salvar)";
      }
    };
    if (quickPrivChk) quickPrivChk.addEventListener("change", atualizarVisualQuickPriv);

    quickForm.addEventListener("submit", async ev => {
      ev.preventDefault();
      const inp = quickTitInp;
      const titulo = (inp?.value || "").trim();
      if (!titulo) { inp?.focus(); return; }
      const ehPriv = soPriv || Boolean(quickPrivChk?.checked);
      const payload = { titulo, prazo: base.hoje, prioridade: "normal", repetir: "", privada: ehPriv };
      if (!ehPriv && g && fv("pessoa")) payload.dono = fv("pessoa");
      if (clienteFiltro) payload.clienteId = clienteFiltro;
      const btn = ev.target.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        await api("tarefa.salvar", payload);
        inp.value = "";
        inp.focus();
        ctx.toast(ehPriv ? "Tarefa privada adicionada" : "Tarefa adicionada para hoje");
        carregar();
      } catch (e) {
        ctx.toast(e.message);
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    el.querySelector('[data-x="busca"]').addEventListener("input", ev => {
      busca = ev.target.value.trim().toLowerCase();
      render();
    });

    carregar();
  }

  const fv = n => el.querySelector(`[data-x="${n}"]`)?.value || "";

  async function carregar() {
    if (!base) return montar();
    try {
      const qs = `tarefas&visao=${visao}${fv("pessoa") ? "&pessoa=" + encodeURIComponent(fv("pessoa")) : ""}${tipoFiltro ? "&tipo=" + encodeURIComponent(tipoFiltro) : ""}`;
      const r = await api(qs);
      if (r.hoje) base.hoje = r.hoje;
      lista = r.tarefas || [];
      repassesRecebidos = Array.isArray(r.repassesRecebidos) ? r.repassesRecebidos : [];
    } catch (e) {
      el.querySelector('[data-box="lista"]').innerHTML = `<div class="note warn">${esc(e.message)}</div>`;
      return;
    }
    render();
  }

  function renderRepassesRecebidos() {
    const box = el.querySelector('[data-box="repasses"]');
    if (!box) return;
    if (!repassesRecebidos.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<div class="tr-rep-box">
      <div class="tr-rep-head">
        <span>🤝 ${repassesRecebidos.length} atividade${repassesRecebidos.length === 1 ? "" : "s"} repassada${repassesRecebidos.length === 1 ? "" : "s"} aguardando seu aceite</span>
      </div>
      ${repassesRecebidos.map(r => {
        const meta = [
          `Repassada por <b>${esc(r.de?.nome || "Alguém")}</b>`,
          r.clienteNome ? esc(r.clienteNome) : "",
          r.prazo ? `Prazo ${br(r.prazo)}` : "Sem prazo",
          r.solicitadoEm ? dataHora(r.solicitadoEm) : "",
        ].filter(Boolean).join(" · ");
        const recAberto = recusandoId === r.tarefaId;
        return `<div class="tr-rep-item" data-rep-card="${esc(r.tarefaId)}">
          <div class="tr-rep-row">
            <div class="tr-rep-info">
              <div style="font-weight:700;color:var(--ink)">${esc(r.titulo)} ${r.prioridade && r.prioridade !== "normal" ? `<span class="tr-tag ${esc(r.prioridade)}">${PRI[r.prioridade] || esc(r.prioridade)}</span>` : ""}</div>
              <div class="tr-sub" style="margin-top:2px">${meta}</div>
              ${r.descricao ? `<div class="tr-sub" style="margin-top:4px;white-space:pre-wrap;color:var(--ink)">${esc(r.descricao)}</div>` : ""}
            </div>
            <div class="tr-rep-acts">
              <button class="btn small primary" type="button" data-rep-aceitar="${esc(r.tarefaId)}">✓ Aceitar</button>
              <button class="btn small" type="button" data-rep-recusar-abrir="${esc(r.tarefaId)}" style="color:var(--danger);border-color:var(--danger-bd,var(--line))">✕ Recusar</button>
            </div>
          </div>
          ${recAberto ? `<form class="tr-rep-motivo-form" data-rep-recusar-form="${esc(r.tarefaId)}">
            <input type="text" data-rep-motivo maxlength="300" placeholder="Motivo da recusa (opcional)…">
            <button class="btn small" type="submit" style="background:var(--danger);border-color:var(--danger);color:#fff">Confirmar recusa</button>
            <button class="btn small" type="button" data-rep-recusar-fechar>Cancelar</button>
          </form>` : ""}
        </div>`;
      }).join("")}
    </div>`;
    const fRec = box.querySelector("[data-rep-recusar-form]");
    if (fRec) {
      const inp = fRec.querySelector("[data-rep-motivo]");
      if (inp) setTimeout(() => inp.focus(), 10);
      fRec.addEventListener("submit", async ev => {
        ev.preventDefault();
        const tid = fRec.dataset.repRecusarForm;
        const motivo = inp ? inp.value.trim() : "";
        const btnSub = fRec.querySelector('button[type="submit"]');
        if (btnSub) btnSub.disabled = true;
        try {
          await api("tarefa.repasse.responder", { id: tid, decisao: "recusar", motivo });
          recusandoId = null;
          ctx.toast("Repasse recusado. Quem enviou foi notificado.");
          carregar();
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
        } catch (e) { ctx.toast(e.message); if (btnSub) btnSub.disabled = false; }
      });
    }
  }

  function linha(t) {
    const feita = t.status === "concluida";
    const rep = t.repasse || null;
    const repPend = rep?.status === "pendente" && rep.para?.nome;
    const repRec = rep?.status === "recusado" && rep.para?.nome;
    const repAceito = rep?.status === "aceito" && rep.de?.nome;
    const anexos = Array.isArray(t.anexos) ? t.anexos : [];
    const imgs = anexos.filter(a => a.categoria === "imagem");
    const docs = anexos.filter(a => a.categoria !== "imagem");
    const links = Array.isArray(t.links) ? t.links : [];

    const tags = [
      t.privada ? `<span class="tr-tag priv" title="Visível somente para você · não entra no Relatório das 20h">🔒 Privada</span>` : "",
      t.atrasada ? `<span class="tr-tag atr">Atrasada há ${t.diasAtraso} dia${t.diasAtraso > 1 ? "s" : ""}</span>` : "",
      t.prioridade !== "normal" ? `<span class="tr-tag ${t.prioridade}">${PRI[t.prioridade]}</span>` : "",
      t.repetir ? `<span class="tr-tag rep">↻ ${REP[t.repetir]}</span>` : "",
      t.origem && t.origem !== "manual" ? `<span class="tr-tag auto">Automática</span>` : "",
      base.veTodas && !t.privada ? `<span class="tr-tag dono">${esc(t.dono?.nome || "")}</span>` : "",
      repPend ? `<span class="tr-tag rep-pend">⏳ Aguardando aceite de ${esc(rep.para.nome)}</span>` : "",
      repRec ? `<span class="tr-tag rep-rec">✕ Recusada por ${esc(rep.para.nome)}</span>` : "",
      repAceito ? `<span class="tr-tag rep-ok">🤝 Repassada por ${esc(rep.de.nome)}</span>` : "",
    ].join("");

    const prazoBtn = `<button type="button" class="tr-prazo-btn" data-t="reprogramar" title="Clique para reprogramar no painel">${t.prazo ? `Prazo ${br(t.prazo)}` : "Sem prazo"} ✎</button>`;
    const meta = [t.clienteNome ? `<span><b>${esc(t.clienteNome)}</b></span>` : "", prazoBtn, feita ? `<span>Concluída em ${dataHora(t.concluidaEm)}</span>` : ""].filter(Boolean).join("<span>·</span>");

    const midiaHtml = (imgs.length || docs.length || links.length)
      ? `<div class="tr-midia-row">
          ${imgs.map(a => `<button type="button" class="tr-thumb-btn" data-lb-tid="${esc(t.id)}" data-lb-aid="${esc(a.id)}" title="${esc(a.nome)}"><img src="${urlAnexo(t.id, a.id, false)}" alt="${esc(a.nome)}" loading="lazy"></button>`).join("")}
          ${docs.map(a => `<a class="tr-chip-anx" href="${urlAnexo(t.id, a.id, a.tipo !== "application/pdf")}" target="_blank" rel="noopener" title="${esc(a.nome)}">${iconeArquivo(a.nome, a.tipo)} <span>${esc(a.nome)}</span></a>`).join("")}
          ${links.map(l => `<a class="tr-chip-link" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.url)}">🔗 <span>${esc(rotuloLink(l))}</span></a>`).join("")}
        </div>`
      : "";

    const notaRecusa = repRec
      ? `<div class="tr-rep-note"><span><b>${esc(rep.para.nome)}</b> recusou o repasse${rep.motivoRecusa ? `: "${esc(rep.motivoRecusa)}"` : ""}.</span><button type="button" class="tr-link-btn" data-t="dispensar-repasse">Dispensar aviso</button></div>`
      : "";

    return `<div class="tr-row${feita ? " feita" : ""}${t.atrasada ? " atrasada" : ""}${t.privada ? " privada" : ""}${t.prioridade === "urgente" ? " urgente" : ""}" data-id="${esc(t.id)}">
      <button class="tr-chk" type="button" data-t="${feita ? "reabrir" : "concluir"}" title="${feita ? "Reabrir" : "Concluir"}" aria-label="${feita ? "Reabrir" : "Concluir"} ${esc(t.titulo)}">${feita ? "✓" : ""}</button>
      <div>
        <div class="tt">${esc(t.titulo)}</div>
        <div class="tr-meta">${meta}${tags}</div>
        ${t.descricao ? `<div class="tr-desc">${esc(t.descricao)}</div>` : ""}
        ${t.observacoes ? `<div class="tr-obs-box"><b>Obs.:</b>${esc(t.observacoes)}</div>` : ""}
        ${midiaHtml}
        ${notaRecusa}
      </div>
      <div class="tr-act">
        ${apagar === t.id
          ? `<button class="btn" type="button" data-t="excluir-sim" style="color:var(--danger)">Excluir mesmo</button><button class="btn" type="button" data-t="excluir-nao">Não</button>`
          : `${repPend ? `<button class="btn" type="button" data-t="cancelar-repasse" title="Cancelar pedido de repasse">Cancelar repasse</button>` : ""}<button class="btn" type="button" data-t="editar">Editar</button><button class="btn" type="button" data-t="excluir" title="Excluir">✕</button>`}
      </div>
    </div>`;
  }

  function filtrarLocal() {
    return lista.filter(t => {
      if (clienteFiltro && t.clienteId !== clienteFiltro) return false;
      if (busca) {
        const hay = `${t.titulo || ""} ${t.descricao || ""} ${t.observacoes || ""} ${t.clienteNome || ""}`.toLowerCase();
        if (!hay.includes(busca)) return false;
      }
      return true;
    });
  }

  function render() {
    el.querySelectorAll("[data-v]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === visao));
    el.querySelectorAll("[data-tipo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo === tipoFiltro));
    renderRepassesRecebidos();
    const box = el.querySelector('[data-box="lista"]');
    const filtrada = filtrarLocal();
    const vazio = busca || clienteFiltro
      ? "Nenhuma tarefa encontrada com os filtros atuais."
      : (tipoFiltro === "privadas"
        ? "Nenhuma tarefa privada neste filtro."
        : { hoje: "Nada para hoje. Clique em + Nova tarefa ou use a barra acima para adicionar.", todas: "Nenhuma tarefa ainda.", concluidas: "Nenhuma tarefa concluída nos últimos 30 dias." }[visao]);
    box.innerHTML = filtrada.length ? filtrada.map(linha).join("") : `<div class="tr-vazio">${vazio}</div>`;
  }

  el.addEventListener("click", async ev => {
    const acao = ev.target.closest("[data-acao]")?.dataset.acao;
    if (acao === "nova-tarefa") {
      abrirPainelTarefa({ ctx, cfg: base, pessoaPadrao: fv("pessoa"), visao, onSalvo: () => carregar() });
      return;
    }
    if (acao === "expandir-quick") {
      const inp = el.querySelector('[data-q="titulo"]');
      const tit = (inp?.value || "").trim();
      const priv = Boolean(el.querySelector('[data-q="privada"]')?.checked);
      if (inp) inp.value = "";
      abrirPainelTarefa({ ctx, cfg: base, tituloInicial: tit, privadaInicial: priv, pessoaPadrao: fv("pessoa"), visao, onSalvo: () => carregar() });
      return;
    }

    const thumb = ev.target.closest("[data-lb-tid]");
    if (thumb) {
      const t = lista.find(x => x.id === thumb.dataset.lbTid);
      const anx = (t?.anexos || []).find(a => a.id === thumb.dataset.lbAid);
      if (t && anx) abrirLightboxAnexo(t.id, anx);
      return;
    }

    const btnTipo = ev.target.closest("[data-tipo]");
    if (btnTipo) {
      tipoFiltro = btnTipo.dataset.tipo || "";
      const chkQ = el.querySelector('[data-q="privada"]');
      if (chkQ && (tipoFiltro === "privadas" || tipoFiltro === "equipe")) {
        chkQ.checked = tipoFiltro === "privadas";
        chkQ.dispatchEvent(new Event("change"));
      }
      carregar();
      return;
    }
    const v = ev.target.closest("[data-v]")?.dataset.v;
    if (v) { visao = v; carregar(); return; }

    const btnAcRep = ev.target.closest("[data-rep-aceitar]");
    if (btnAcRep) {
      const tid = btnAcRep.dataset.repAceitar;
      btnAcRep.disabled = true;
      try {
        await api("tarefa.repasse.responder", { id: tid, decisao: "aceitar" });
        recusandoId = null;
        ctx.toast("Atividade aceita e adicionada ao seu Meu to-do!");
        carregar();
        if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
      } catch (e) { ctx.toast(e.message); btnAcRep.disabled = false; }
      return;
    }
    const btnRecAbr = ev.target.closest("[data-rep-recusar-abrir]");
    if (btnRecAbr) {
      const tid = btnRecAbr.dataset.repRecusarAbrir;
      recusandoId = recusandoId === tid ? null : tid;
      renderRepassesRecebidos();
      return;
    }
    if (ev.target.closest("[data-rep-recusar-fechar]")) {
      recusandoId = null;
      renderRepassesRecebidos();
      return;
    }

    const t = ev.target.closest("[data-t]")?.dataset.t;
    if (!t) return;
    const id = ev.target.closest("[data-id]")?.dataset.id;
    const item = lista.find(x => x.id === id);
    if (t === "editar" && item) {
      apagar = null;
      abrirPainelTarefa({ ctx, cfg: base, tarefa: item, focoCampo: "titulo", visao, onSalvo: () => carregar() });
      return;
    }
    if (t === "reprogramar" && item) {
      apagar = null;
      abrirPainelTarefa({ ctx, cfg: base, tarefa: item, focoCampo: "prazo", visao, onSalvo: () => carregar() });
      return;
    }
    if (t === "excluir") { apagar = id; render(); return; }
    if (t === "excluir-nao") { apagar = null; render(); return; }

    ev.target.disabled = true;
    try {
      if (t === "concluir") { const r = await api("tarefa.concluir", { id }); ctx.toast(r.proxima ? `Concluída. Próxima em ${br(r.proxima.prazo)}` : "Tarefa concluída"); }
      if (t === "reabrir") { await api("tarefa.reabrir", { id }); ctx.toast("Tarefa reaberta"); }
      if (t === "excluir-sim") { await api("tarefa.excluir", { id }); apagar = null; ctx.toast("Tarefa excluída"); }
      if (t === "cancelar-repasse") { await api("tarefa.repasse.cancelar", { id }); ctx.toast("Repasse cancelado"); }
      if (t === "dispensar-repasse") { await api("tarefa.repasse.dispensar", { id }); }
      carregar();
      if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
    } catch (e) { ctx.toast(e.message); ev.target.disabled = false; }
  });

  el.addEventListener("change", ev => {
    if (ev.target.dataset.x === "pessoa") carregar();
    if (ev.target.dataset.x === "cliente") { clienteFiltro = ev.target.value; render(); }
  });

  if (!window._qzTarAtualizadasBound) {
    window._qzTarAtualizadasBound = true;
    window.addEventListener("qz:tarefas-atualizadas", () => { if (base && !el.hidden) carregar(); });
  }

  return async () => {
    if (!base) return montar();
    try { await carregarBase(true); } catch {}
    return carregar();
  };
}
