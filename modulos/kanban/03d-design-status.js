// Tarefas > Kanban — 03d-design-status.js: visão "Design (Por Status)" em lista agrupada por status de produção.
const KB_DES_GRUPOS = ["para_fazer", "em_andamento", "em_revisao", "para_alteracao"];

function kbOrdenarDesignGrupo(lista, grupoId) {
  const prioOrd = p => KB_PRIO_META[p]?.ordem || 3;
  return [...lista].sort((a, b) => {
    if (grupoId === "em_revisao") {
      const ea = String(a.produzidoEm || a.enviadoAprovacaoEm || a.atualizadoEm || "");
      const eb = String(b.produzidoEm || b.enviadoAprovacaoEm || b.atualizadoEm || "");
      if (ea !== eb) return eb.localeCompare(ea);
    }
    const pa = prioOrd(a.prioridade);
    const pb = prioOrd(b.prioridade);
    if (pa !== pb) return pa - pb;
    const da = a.prazo || a.dataPeca || "9999-99-99";
    const db = b.prazo || b.dataPeca || "9999-99-99";
    if (da !== db) return da.localeCompare(db);
    return String(a.tituloCard || "").localeCompare(String(b.tituloCard || ""), "pt-BR");
  });
}

function kbDesignRowHtml(t, meta) {
  const perms = kbState.dados?.permissoes || {};
  const sd = meta.id;
  const altHtml = kbAlteracaoBadgeHtml(t);
  const prodTag = kbTagProduzidoHtml(t);
  const smTag = t.responsavelNome
    ? `<span class="kb-tag-chip sm" title="Social Media / Responsável: ${esc(t.responsavelNome)}">${esc(kbTagPessoa("s", t.responsavelNome))}</span>`
    : "";
  const prioHtml = kbPrioHtml(t.prioridade, true);

  const daHtml = t.diretorArteLogin
    ? `<div class="kb-avs">${kbAvatarMini(t.diretorArteLogin, t.diretorArteNome, "Designer")}<span style="font-size:12px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.diretorArteNome || t.diretorArteLogin)}</span></div>`
    : `<span class="kb-sub">Sem designer</span>`;

  const prazoRel = t.prazo
    ? kbFormatarDataRelativa(t.prazo, t.prazoHora || "")
    : (t.dataPeca ? kbFormatarDataRelativa(t.dataPeca, "") : null);
  const prazoHtml = prazoRel
    ? `<span class="kb-prazo-pill ${prazoRel.classe}" title="${t.prazo ? "Prazo interno" : "Data da peça"}">📅 ${esc(prazoRel.texto)}</span>`
    : `<span class="kb-sub">—</span>`;

  let statusAcoesHtml = "";
  if (t.coluna === "direcao_arte") {
    const btnQuick = sd !== "em_andamento"
      ? `<button type="button" class="btn small" data-kb-status-design="${esc(t.id)}" data-status="em_andamento" title="Marcar como Em andamento">▶ Iniciar</button>`
      : "";
    const btnSubir = perms.podeEnviarAprovacao
      ? `<button type="button" class="btn small primary" data-kb-subir="${esc(t.id)}" title="Anexar arte e enviar para Em revisão">📎 Subir arte</button>`
      : "";
    const selStatus = `<select class="kb-des-sel" data-kb-sd-sel="${esc(t.id)}" data-kb-stop aria-label="Alterar status de produção">
      <option value="para_fazer"${sd === "para_fazer" ? " selected" : ""}>PARA FAZER</option>
      <option value="em_andamento"${sd === "em_andamento" ? " selected" : ""}>EM ANDAMENTO</option>
      ${perms.podeEnviarAprovacao ? `<option value="em_revisao">EM REVISÃO (Subir arte)</option>` : ""}
      <option value="para_alteracao"${sd === "para_alteracao" ? " selected" : ""}>PARA ALTERAÇÃO</option>
    </select>`;
    statusAcoesHtml = `${btnQuick}${btnSubir}${selStatus}`;
  } else {
    const subEtapa = t.coluna === "aprovado_cliente"
      ? `<span class="kb-status-pill ok" title="Aprovada pelo cliente">✓ Aprovada</span>`
      : t.coluna === "aprovacao_cliente"
        ? `<span class="kb-status-pill aprov" title="Aguardando aprovação do cliente">⏳ Cliente</span>`
        : `<button type="button" class="btn small" data-kb-ir-aprovacao="${esc(t.id)}" data-kb-stop>Aprovação ↗</button>`;
    statusAcoesHtml = `${subEtapa}<span class="kb-des-pill em_revisao">${meta.icone} ${esc(meta.rotulo)}</span>`;
  }

  return `<div class="kb-des-row" data-kb-card="${esc(t.id)}">
    <div class="kb-des-main">
      <span class="kb-des-ico" style="color:${meta.cor}" title="${esc(meta.rotulo)}">${meta.icone}</span>
      <span class="kb-da-sub-icon" title="Subtarefa">↳</span>
      <span class="kb-sub-tit" title="${esc(t.tituloCard)}">${esc(t.tituloCard || "Rascunho sem título")}</span>
      ${altHtml}
      ${prodTag}
      ${smTag}
      ${prioHtml}
    </div>
    <div>${kbPillClienteHtml(t.clienteNome)}</div>
    <div>${daHtml}</div>
    <div>${prazoHtml}</div>
    <div class="kb-des-acts">${statusAcoesHtml}</div>
  </div>`;
}

function kbRenderDesignStatus() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;
  const stage = el.querySelector("#kbStage");
  if (!stage) return;

  const tarefasDesign = kbFiltrarTarefas().filter(kbTarefaNoDesign);
  const porStatus = {
    para_fazer: [],
    em_andamento: [],
    para_alteracao: [],
    em_revisao: [],
  };

  for (const t of tarefasDesign) {
    const sd = kbStatusDesignEfetivo(t);
    if (porStatus[sd]) porStatus[sd].push(t);
    else porStatus.para_fazer.push(t);
  }

  const toolbar = `
    <div class="kb-des-bar">
      <span class="kb-sub">Mostrando todas as demandas que chegaram para os designers, agrupadas por status de produção.</span>
      <span style="flex:1"></span>
      <button type="button" class="btn small" data-kb-des-expandir>Expandir todos</button>
      <button type="button" class="btn small" data-kb-des-recolher>Recolher todos</button>
    </div>`;

  const cabecalhoCols = `
    <div class="kb-des-cols-h">
      <span>Tarefa</span>
      <span>Cliente</span>
      <span>Designer</span>
      <span>Prazo / Peça</span>
      <span style="text-align:right">Status / Ação</span>
    </div>`;

  if (!tarefasDesign.length) {
    stage.innerHTML = `${toolbar}
      <div class="kb-des-grp" style="padding:28px;text-align:center">
        <div style="font-weight:700;font-size:15px;margin-bottom:6px">Nenhuma demanda na fila de Design para este filtro</div>
        <div class="kb-sub">As tarefas aparecem aqui assim que o Social Media conclui o padrão e envia para <b>Direção de arte</b>.</div>
      </div>`;
    return;
  }

  const blocosHtml = KB_DES_GRUPOS.map(gid => {
    const meta = KB_STATUS_DESIGN_META[gid];
    const itens = kbOrdenarDesignGrupo(porStatus[gid] || [], gid);
    const colapsado = kbState.designColapsados.has(gid);
    return `
      <section class="kb-des-grp" data-des-grp="${esc(gid)}">
        <header class="kb-des-grp-h" data-kb-des-toggle="${esc(gid)}">
          <button type="button" class="kb-plan-toggle" aria-expanded="${colapsado ? "false" : "true"}">${colapsado ? "▸" : "▾"}</button>
          <span class="kb-des-pill ${esc(gid)}">${meta.icone} ${esc(meta.rotulo)}</span>
          <span class="kb-col-cnt">${itens.length}</span>
          <span style="flex:1"></span>
          ${gid === "em_revisao" ? `<span class="kb-sub">Peças enviadas para Aprovação de Peças (contam no progresso do Planejamento)</span>` : ""}
        </header>
        ${colapsado ? "" : (itens.length
          ? `${cabecalhoCols}${itens.map(t => kbDesignRowHtml(t, meta)).join("")}`
          : `<div class="kb-vazio-col" style="padding:14px">Nenhuma demanda em ${esc(meta.nomeCurto)}</div>`)}
      </section>`;
  }).join("");

  stage.innerHTML = `${toolbar}<div class="kb-des-wrap">${blocosHtml}</div>`;
}
