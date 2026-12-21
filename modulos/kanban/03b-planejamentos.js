// Tarefas > Kanban (Task #10) — 03b-planejamentos.js: visão Lista de Planejamentos (tarefa-pai com subtarefas e progresso).
function kbFiltrarPlanejamentos(tarefasFiltradas) {
  const lista = kbState.dados?.planejamentos || [];
  const f = kbState.filtros;
  const q = String(f.busca || "").trim().toLowerCase();
  const temFiltroSub = Boolean(f.da || f.tipoMidia || f.prioridade);
  const plansComSubFiltrada = new Set(tarefasFiltradas.map(t => t.planejamentoId).filter(Boolean));

  return lista.filter(p => {
    if (f.clienteId && p.clienteId !== f.clienteId) return false;
    if (f.planejamentoId) {
      if (f.planejamentoId === "__avulsas__") return false;
      if (p.id !== f.planejamentoId) return false;
    }
    if (f.responsavel && p.responsavelLogin !== f.responsavel) return false;
    if (temFiltroSub && !plansComSubFiltrada.has(p.id)) return false;
    if (q) {
      const batePai = `${p.titulo} ${p.clienteNome} ${p.responsavelNome}`.toLowerCase().includes(q);
      const bateFilho = plansComSubFiltrada.has(p.id);
      if (!batePai && !bateFilho) return false;
    }
    return true;
  });
}

function kbOrdenarSubtarefas(lista) {
  return [...lista].sort((a, b) => {
    const da = a.dataPeca || "9999-99-99";
    const db = b.dataPeca || "9999-99-99";
    if (da !== db) return da.localeCompare(db);
    return String(a.criadoEm || "").localeCompare(String(b.criadoEm || ""));
  });
}

function kbBarraProgressoHtml(pct, titleTxt = "") {
  const n = Math.max(0, Math.min(100, Number(pct) || 0));
  return `<div class="kb-prog-wrap" title="${esc(titleTxt)}">
    <div class="kb-prog-bar"><div class="kb-prog-fill${n === 100 ? " ok" : ""}" style="width:${n}%"></div></div>
    <span class="kb-prog-pct">${n}%</span>
  </div>`;
}

function kbRotuloStatusSubtarefa(t) {
  if (t.coluna === "direcao_arte") {
    const sd = kbStatusDesignEfetivo(t);
    if (sd === "em_andamento") return "Em andamento";
    if (sd === "para_alteracao") return "Para alteração";
    return "Para fazer (DA)";
  }
  if (t.coluna === "aprovacao_interna") return "Em revisão";
  if (t.coluna === "aprovacao_cliente") return "Aguard. cliente";
  if (t.coluna === "aprovado_cliente") return "Aprovada";
  return kbRotuloColuna(t.coluna);
}

function kbSubtarefaRowHtml(t, { mostrarCliente = false } = {}) {
  const produzida = kbTarefaProduzida(t);
  const prog = produzida ? 100 : 0;
  const sd = kbStatusDesignEfetivo(t);
  const dotCls = t.coluna === "aprovado_cliente"
    ? "ok"
    : produzida
      ? "revisao"
      : sd === "para_alteracao"
        ? "alteracao"
        : (sd === "em_andamento" || t.coluna === "elaborando")
          ? "andamento"
          : "";
  const altHtml = kbAlteracaoBadgeHtml(t);
  // Só exibe a etiqueta d-xx quando a peça foi efetivamente produzida pelo designer.
  const daTag = kbTagProduzidoHtml(t);
  const daAtribuidoMini = !daTag && t.diretorArteLogin
    ? kbAvatarMini(t.diretorArteLogin, t.diretorArteNome, "Designer atribuído (ainda não produzida)")
    : "";
  const smTag = t.responsavelNome ? `<span class="kb-tag-chip sm" title="Social Media / Responsável: ${esc(t.responsavelNome)}">${esc(kbTagPessoa("s", t.responsavelNome))}</span>` : "";
  const prioHtml = kbPrioHtml(t.prioridade, true);
  const dataPub = t.dataPeca ? kbFormatarDataRelativa(t.dataPeca, "") : null;
  const pubHtml = dataPub
    ? `<span class="kb-prazo-pill ${dataPub.classe === "hoje" ? "hoje" : ""}" title="Data de publicação: ${br(t.dataPeca)}">${esc(dataPub.texto)}</span>`
    : `<span class="kb-sub">—</span>`;
  const statusLabel = kbRotuloStatusSubtarefa(t);

  return `<div class="kb-plan-subrow" data-kb-card="${esc(t.id)}">
    <div class="kb-sub-main">
      <span class="kb-sub-dot ${dotCls}" title="${esc(statusLabel)}"></span>
      <span class="kb-sub-tit" title="${esc(t.tituloCard)}">${esc(t.tituloCard || "Rascunho sem título")}</span>
      ${mostrarCliente ? kbPillClienteHtml(t.clienteNome) : ""}
      ${t.pecaId ? `<span title="Possui arte enviada em Aprovação de Peças">📎</span>` : ""}
      ${altHtml}
      ${daTag}
      ${daAtribuidoMini}
      ${smTag}
      ${prioHtml}
    </div>
    <div>${kbBarraProgressoHtml(prog, `Status: ${statusLabel}${produzida ? " · Produzida pelo design" : ""}`)}</div>
    <div>${pubHtml}</div>
    <div class="kb-plan-acts">
      <span class="kb-sub" style="font-size:11.5px;font-weight:600">${esc(statusLabel)}</span>
    </div>
  </div>`;
}

function kbPlanejamentoBlocoHtml(p, subtarefas) {
  const aberto = kbState.planExpandidos.has(p.id);
  const ordenadas = kbOrdenarSubtarefas(subtarefas);
  const produzidas = ordenadas.filter(kbTarefaProduzida).length;
  const aprovadas = ordenadas.filter(t => t.coluna === "aprovado_cliente").length;
  const emAlt = ordenadas.filter(t => kbStatusDesignEfetivo(t) === "para_alteracao").length;
  const pct = ordenadas.length > 0 ? Math.round((produzidas / ordenadas.length) * 100) : 0;
  const tooltipProg = `${produzidas} de ${ordenadas.length} produzida(s) pelo design (${pct}%)${aprovadas ? ` · ${aprovadas} aprovada(s) pelo cliente` : ""}${p.metaConteudos ? ` · Meta mensal da Carteira: ${p.metaConteudos} peças` : ""}`;
  const seloMes = kbSeloMes(p.mesProducao);
  const titAuto = kbMontarTituloPlanPreview(p.mesProducao, p.clienteNome);
  const titCustom = p.titulo && p.titulo.trim().toUpperCase() !== titAuto.trim().toUpperCase() ? p.titulo : "";
  const progMetaTxt = p.metaConteudos
    ? `${produzidas}/${ordenadas.length} · Meta: ${p.metaConteudos} peças`
    : (ordenadas.length ? `${produzidas}/${ordenadas.length} produzida(s)` : "");
  const statusPlanHtml = !ordenadas.length
    ? `<span class="kb-sub">Sem subtarefas</span>`
    : pct === 100
      ? `<span class="kb-status-pill ok">✓ Concluído</span>`
      : emAlt > 0
        ? `<span class="kb-status-pill alteracao">${emAlt} p/ alteração</span>`
        : `<span class="kb-sub">${ordenadas.length - produzidas} pendente(s)</span>`;

  return `
    <div class="kb-plan-row" data-kb-plan-row="${esc(p.id)}">
      <div class="kb-plan-main" data-kb-plan-toggle="${esc(p.id)}">
        <button type="button" class="kb-plan-toggle" aria-expanded="${aberto ? "true" : "false"}" title="${aberto ? "Recolher subtarefas" : "Expandir subtarefas"}">${aberto ? "▾" : "▸"}</button>
        ${kbPillClienteHtml(p.clienteNome || p.titulo)}
        ${seloMes ? `<span class="kb-mes-badge" title="Mês do planejamento: ${esc(kbFormatarMes(p.mesProducao))}">${esc(seloMes)}</span>` : ""}
        ${titCustom ? `<span class="kb-plan-custom" title="${esc(titCustom)}">${esc(titCustom)}</span>` : ""}
        <span class="kb-plan-subcnt" title="${ordenadas.length} subtarefa(s)">↳ ${ordenadas.length}</span>
        ${p.descricao ? `<span class="kb-sub" title="${esc(p.descricao)}">≡</span>` : ""}
        <span class="kb-plan-quick">
          <button type="button" class="kb-plan-ico-btn" data-kb-plan-add-sub="${esc(p.id)}" title="Adicionar subtarefa" aria-label="Adicionar subtarefa">+</button>
          <button type="button" class="kb-plan-ico-btn" data-kb-plan-edit="${esc(p.id)}" title="Editar planejamento" aria-label="Editar planejamento">✏️</button>
        </span>
      </div>
      <div class="kb-prog-col">
        ${kbBarraProgressoHtml(pct, tooltipProg)}
        ${progMetaTxt ? `<span class="kb-prog-meta" title="${esc(tooltipProg)}">${esc(progMetaTxt)}</span>` : ""}
      </div>
      <div><span class="kb-sub">—</span></div>
      <div class="kb-plan-acts">${statusPlanHtml}</div>
    </div>
    ${aberto ? `
      ${ordenadas.length
        ? ordenadas.map(t => kbSubtarefaRowHtml(t)).join("")
        : `<div class="kb-plan-add-row"><span class="kb-sub">Nenhuma subtarefa neste planejamento ainda.</span></div>`}
      <div class="kb-plan-add-row">
        <button type="button" class="kb-plan-add-btn" data-kb-plan-add-sub="${esc(p.id)}">+ Adicionar subtarefa em ${esc(p.clienteNome || p.titulo)}</button>
      </div>
    ` : ""}`;
}

function kbRenderPlanejamentos() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;
  const stage = el.querySelector("#kbStage");
  if (!stage) return;

  const tarefasFiltradas = kbFiltrarTarefas();
  const plans = kbFiltrarPlanejamentos(tarefasFiltradas);
  const subsPorPlan = new Map();
  const avulsas = [];

  for (const t of tarefasFiltradas) {
    if (t.planejamentoId) {
      if (!subsPorPlan.has(t.planejamentoId)) subsPorPlan.set(t.planejamentoId, []);
      subsPorPlan.get(t.planejamentoId).push(t);
    } else {
      avulsas.push(t);
    }
  }

  const toolbar = `
    <div class="kb-plan-bar">
      <button type="button" class="btn primary small" data-kb-novo-plan>+ Novo planejamento</button>
      <button type="button" class="btn small" data-kb-gerar-plan title="Cria 1 planejamento por cliente ativo da Carteira que ainda não tem planejamento em ${esc(kbFormatarMes(d.mes))}">⚡ Gerar ${esc(kbFormatarMes(d.mes))} da Carteira</button>
      <span style="flex:1"></span>
      <button type="button" class="kb-da-pill${kbState.planAgrupar === "responsavel" ? " ativo" : ""}" data-kb-plan-agrupar="responsavel">Agrupar por Social Media</button>
      <button type="button" class="kb-da-pill${kbState.planAgrupar === "lista" ? " ativo" : ""}" data-kb-plan-agrupar="lista">Lista simples</button>
      <button type="button" class="btn small" data-kb-plan-expandir-todos>Expandir todos</button>
      <button type="button" class="btn small" data-kb-plan-recolher-todos>Recolher todos</button>
    </div>`;

  const cabecalhoCols = `
    <div class="kb-plan-cols-h">
      <span>Cliente / Subtarefa</span>
      <span>Progresso</span>
      <span>Data de publicação</span>
      <span style="text-align:right">Status</span>
    </div>`;

  let corpoHtml = "";
  if (!plans.length) {
    corpoHtml = `<div class="kb-plan-group" style="padding:26px;text-align:center">
      <div style="font-weight:700;font-size:15px;margin-bottom:6px">Nenhum planejamento para ${esc(kbFormatarMes(d.mes))}</div>
      <div class="kb-sub" style="margin-bottom:14px">Crie um planejamento por cliente (ex.: <b>${esc(kbMontarTituloPlanPreview(d.mes, d.clientes?.[0]?.nome || "CLIENTE"))}</b>) ou gere automaticamente a partir da Carteira ativa.</div>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        <button type="button" class="btn primary" data-kb-novo-plan>+ Novo planejamento</button>
        <button type="button" class="btn" data-kb-gerar-plan>⚡ Gerar planejamentos da Carteira</button>
      </div>
    </div>`;
  } else if (kbState.planAgrupar === "responsavel") {
    const grupos = new Map();
    for (const p of plans) {
      const key = p.responsavelLogin || "__sem__";
      if (!grupos.has(key)) {
        grupos.set(key, {
          login: p.responsavelLogin || "",
          nome: p.responsavelNome || "Sem responsável",
          itens: [],
        });
      }
      grupos.get(key).itens.push(p);
    }
    const listaGrupos = [...grupos.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    corpoHtml = listaGrupos.map(g => `
      <section class="kb-plan-group">
        <header class="kb-plan-group-h">
          ${g.login ? kbAvatarMini(g.login, g.nome, "Responsável") : ""}
          <span>${esc(g.nome)}</span>
          <span class="kb-col-cnt">${g.itens.length}</span>
        </header>
        ${cabecalhoCols}
        ${g.itens.map(p => kbPlanejamentoBlocoHtml(p, subsPorPlan.get(p.id) || [])).join("")}
      </section>`).join("");
  } else {
    corpoHtml = `<section class="kb-plan-group">
      ${cabecalhoCols}
      ${plans.map(p => kbPlanejamentoBlocoHtml(p, subsPorPlan.get(p.id) || [])).join("")}
    </section>`;
  }

  let avulsasHtml = "";
  if (avulsas.length) {
    const abertoAv = kbState.avulsasAberto || kbState.filtros.planejamentoId === "__avulsas__";
    avulsasHtml = `<section class="kb-plan-group">
      <header class="kb-plan-group-h" style="cursor:pointer" data-kb-toggle-avulsas>
        <button type="button" class="kb-plan-toggle">${abertoAv ? "▾" : "▸"}</button>
        <span>Tarefas avulsas (sem planejamento vinculado)</span>
        <span class="kb-col-cnt">${avulsas.length}</span>
        <span style="flex:1"></span>
        <span class="kb-sub" style="font-weight:500">Abra uma tarefa para vinculá-la a um planejamento</span>
      </header>
      ${abertoAv ? `${cabecalhoCols}${kbOrdenarSubtarefas(avulsas).map(t => kbSubtarefaRowHtml(t, { mostrarCliente: true })).join("")}` : ""}
    </section>`;
  }

  stage.innerHTML = `${toolbar}<div class="kb-plan-wrap">${corpoHtml}${avulsasHtml}</div>`;
}

function kbGarantirDialogPlan() {
  let dlg = document.getElementById("kbPlanDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "kbPlanDlg";
    dlg.className = "kb-dlg";
    dlg.style.width = "min(560px, 95vw)";
    document.body.appendChild(dlg);
  }
  return dlg;
}

function kbAbrirModalPlanejamento(planId) {
  const d = kbState.dados;
  if (!d) return;
  const dlg = kbGarantirDialogPlan();
  const atual = planId ? (d.planejamentos || []).find(p => p.id === planId) : null;
  const novo = !atual;
  const perms = d.permissoes || {};
  const plan = atual || {
    id: "",
    mesProducao: d.mes,
    clienteId: kbState.filtros.clienteId || "",
    clienteNome: "",
    titulo: "",
    responsavelLogin: perms.login || "",
    descricao: "",
  };

  const clientes = d.clientes || [];
  const equipe = d.equipe || [];
  const podeExcluir = !novo && (["mestre", "gestao", "coordenador"].includes(perms.funcao) || plan.criadoPorLogin === perms.login);

  const nomeCliInicial = clientes.find(c => c.id === plan.clienteId)?.nome || plan.clienteNome || "";
  const tituloPreviewInicial = plan.titulo || kbMontarTituloPlanPreview(plan.mesProducao, nomeCliInicial);

  dlg.innerHTML = `
    <div class="kb-dlg-h">
      <div>
        <h3>${novo ? "Novo planejamento mensal" : "Editar planejamento"}</h3>
        <div class="kb-sub">Agrupa as subtarefas de produção do cliente no mês. Não aparece como card no Kanban.</div>
      </div>
      <button type="button" class="btn small" id="kbPlanX" aria-label="Fechar">✕</button>
    </div>
    <div class="kb-dlg-b">
      <div class="kb-grid">
        <div class="kb-fld">
          <label for="kbPlanCli">Cliente da Carteira *</label>
          <select id="kbPlanCli">
            <option value="">Selecione um cliente…</option>
            ${clientes.map(c => `<option value="${esc(c.id)}"${c.id === plan.clienteId ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}
            ${plan.clienteId && !clientes.some(c => c.id === plan.clienteId) ? `<option value="${esc(plan.clienteId)}" selected>${esc(plan.clienteNome || plan.clienteId)}</option>` : ""}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbPlanMes">Mês de produção *</label>
          <input id="kbPlanMes" type="month" value="${esc(plan.mesProducao || d.mes)}">
        </div>
      </div>
      <div class="kb-fld">
        <label for="kbPlanResp">Social Media / Responsável *</label>
        <select id="kbPlanResp">
          ${equipe.map(u => `<option value="${esc(u.login)}"${u.login === plan.responsavelLogin ? " selected" : ""}>${esc(u.nome)}</option>`).join("")}
        </select>
      </div>
      <div class="kb-fld">
        <label for="kbPlanTit">Nome do planejamento (opcional — padrão automático: MÊS - CLIENTE)</label>
        <input id="kbPlanTit" value="${esc(plan.titulo || "")}" placeholder="${esc(tituloPreviewInicial || "Ex.: DEZEMBRO - UNICATÓLICA")}">
        <div class="kb-preview-nome" id="kbPlanPrev">${esc(tituloPreviewInicial || "Escolha o cliente e o mês para gerar o nome")}</div>
      </div>
      <div class="kb-fld">
        <label for="kbPlanDesc">Diretrizes / observações do mês (opcional)</label>
        <textarea id="kbPlanDesc" placeholder="Campanhas sazonais, foco do mês, datas comemorativas…">${esc(plan.descricao || "")}</textarea>
      </div>
    </div>
    <div class="kb-dlg-f">
      <div style="display:flex;gap:8px;align-items:center">
        ${podeExcluir ? `<button type="button" class="btn small danger" id="kbPlanDel">Excluir planejamento</button>` : ""}
        <span id="kbPlanMsg" class="kb-sub"></span>
      </div>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn" id="kbPlanCancel">Cancelar</button>
        <button type="button" class="btn primary" id="kbPlanSave">${novo ? "Criar planejamento" : "Salvar"}</button>
      </div>
    </div>`;

  const atualizarPrev = () => {
    const cid = dlg.querySelector("#kbPlanCli")?.value || "";
    const mes = dlg.querySelector("#kbPlanMes")?.value || "";
    const titCustom = dlg.querySelector("#kbPlanTit")?.value.trim() || "";
    const cli = clientes.find(c => c.id === cid);
    const auto = kbMontarTituloPlanPreview(mes, cli?.nome || plan.clienteNome || "");
    const pv = dlg.querySelector("#kbPlanPrev");
    if (pv) pv.textContent = titCustom || auto || "Escolha o cliente e o mês para gerar o nome";
    const inp = dlg.querySelector("#kbPlanTit");
    if (inp && auto) inp.placeholder = auto;
  };

  dlg.oninput = ev => {
    if (["kbPlanMes", "kbPlanTit"].includes(ev.target.id)) atualizarPrev();
  };
  dlg.onchange = ev => {
    if (ev.target.id === "kbPlanCli") {
      const cli = clientes.find(c => c.id === ev.target.value);
      if (novo && cli?.socialLogin) {
        const selResp = dlg.querySelector("#kbPlanResp");
        if (selResp && [...selResp.options].some(o => o.value === cli.socialLogin)) {
          selResp.value = cli.socialLogin;
        }
      }
      atualizarPrev();
    }
    if (ev.target.id === "kbPlanMes") atualizarPrev();
  };

  dlg.onclick = async ev => {
    if (ev.target.closest("#kbPlanX") || ev.target.closest("#kbPlanCancel")) { dlg.close(); return; }
    if (ev.target.closest("#kbPlanSave")) {
      const btn = dlg.querySelector("#kbPlanSave");
      const msg = dlg.querySelector("#kbPlanMsg");
      btn.disabled = true;
      msg.textContent = "Salvando…";
      try {
        const res = await kbApi.post("plan.salvar", {
          id: plan.id || "",
          clienteId: dlg.querySelector("#kbPlanCli").value,
          mesProducao: dlg.querySelector("#kbPlanMes").value,
          responsavelLogin: dlg.querySelector("#kbPlanResp").value,
          titulo: dlg.querySelector("#kbPlanTit").value.trim(),
          descricao: dlg.querySelector("#kbPlanDesc").value.trim(),
        });
        const mesSalvo = res?.planejamento?.mesProducao || kbState.mes;
        if (res?.planejamento?.id) kbState.planExpandidos.add(res.planejamento.id);
        kbState.ctx.toast(novo ? `Planejamento criado (${kbFormatarMes(mesSalvo)})` : "Planejamento atualizado");
        dlg.close();
        await kbCarregar(mesSalvo);
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
      }
      return;
    }
    if (ev.target.closest("#kbPlanDel")) {
      const btn = dlg.querySelector("#kbPlanDel");
      if (!btn.dataset.armado) {
        btn.dataset.armado = "1";
        btn.textContent = "Confirmar exclusão? (subtarefas serão mantidas)";
        return;
      }
      try {
        await kbApi.post("plan.excluir", { id: plan.id });
        kbState.planExpandidos.delete(plan.id);
        kbState.ctx.toast("Planejamento excluído (subtarefas preservadas)");
        dlg.close();
        await kbCarregar();
      } catch (e) {
        kbState.ctx.toast(e.message);
      }
    }
  };

  dlg.showModal();
}

async function kbGerarPlanejamentosMes() {
  const d = kbState.dados;
  if (!d) return;
  try {
    const r = await kbApi.post("plan.gerar-mes", { mesProducao: d.mes });
    if (r.criados > 0) {
      kbState.ctx.toast(`${r.criados} planejamento(s) criado(s) para ${kbFormatarMes(d.mes)}!`);
    } else {
      kbState.ctx.toast(`Todos os clientes ativos já têm planejamento em ${kbFormatarMes(d.mes)}.`);
    }
    await kbCarregar();
  } catch (e) {
    kbState.ctx.toast(e.message);
  }
}
