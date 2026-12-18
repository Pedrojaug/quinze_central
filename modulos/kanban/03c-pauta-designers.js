// Tarefas > Kanban (Task #10) — 03c-pauta-designers.js: visão Kanban em colunas por Designer (somente subtarefas).
function kbStatusDesignerInfo(t) {
  if (t.coluna === "direcao_arte") {
    const sd = kbStatusDesignEfetivo(t);
    if (sd === "em_andamento") return { rotulo: "EM ANDAMENTO", classe: "andamento", icone: "◔" };
    if (sd === "para_alteracao") return { rotulo: "PARA ALTERAÇÃO", classe: "alteracao", icone: "◉" };
    return { rotulo: "PARA FAZER", classe: "", icone: "◌" };
  }
  switch (t.coluna) {
    case "a_fazer": return { rotulo: "A FAZER (SM)", classe: "", icone: "◌" };
    case "elaborando": return { rotulo: "ELABORANDO (SM)", classe: "", icone: "◐" };
    case "aprovacao_interna": return { rotulo: "EM REVISÃO", classe: "revisao", icone: "✓" };
    case "aprovacao_cliente": return { rotulo: "AGUARD. CLIENTE", classe: "aprov", icone: "◎" };
    case "aprovado_cliente": return { rotulo: "APROVADA", classe: "ok", icone: "●" };
    default: return { rotulo: kbRotuloColuna(t.coluna).toUpperCase(), classe: "", icone: "◌" };
  }
}

function kbOrdenarCardsDesigner(lista) {
  const prioOrd = p => KB_PRIO_META[p]?.ordem || 3;
  return [...lista].sort((a, b) => {
    if (a.emAlteracao !== b.emAlteracao) return a.emAlteracao ? -1 : 1;
    const pa = prioOrd(a.prioridade);
    const pb = prioOrd(b.prioridade);
    if (pa !== pb) return pa - pb;
    const dA = a.prazo || a.dataPeca || "9999-99-99";
    const dB = b.prazo || b.dataPeca || "9999-99-99";
    if (dA !== dB) return dA.localeCompare(dB);
    return String(a.prazoHora || "99:99").localeCompare(String(b.prazoHora || "99:99"));
  });
}

function kbCardDesignerHtml(t) {
  const perms = kbState.dados?.permissoes || {};
  const st = kbStatusDesignerInfo(t);
  const prazoRel = t.prazo
    ? kbFormatarDataRelativa(t.prazo, t.prazoHora || "")
    : (t.dataPeca ? kbFormatarDataRelativa(t.dataPeca, "") : null);
  const prazoLabel = t.prazo ? "Prazo interno" : "Data da peça";
  const prazoHtml = prazoRel
    ? `<span class="kb-prazo-pill ${prazoRel.classe}" title="${prazoLabel}">📅 ${esc(prazoRel.texto)}</span>`
    : "";
  const prioHtml = kbPrioHtml(t.prioridade, false);
  const altHtml = t.totalAlteracoes >= 2 ? kbAlteracaoBadgeHtml(t) : "";
  const podeArrastar = t.coluna !== "aprovado_cliente";

  let acaoExtra = "";
  if (t.coluna === "direcao_arte") {
    const sd = kbStatusDesignEfetivo(t);
    const btnStatus = sd === "em_andamento"
      ? `<button type="button" class="btn small" data-kb-status-design="${esc(t.id)}" data-status="${t.emAlteracao ? "para_alteracao" : "para_fazer"}" title="Pausar e voltar para ${t.emAlteracao ? "Para alteração" : "Para fazer"}">⏸ Pausar</button>`
      : `<button type="button" class="btn small" data-kb-status-design="${esc(t.id)}" data-status="em_andamento" title="Sinalizar que já começou esta demanda">▶ Iniciar</button>`;
    const btnSubir = perms.podeEnviarAprovacao
      ? `<button type="button" class="btn small primary" data-kb-subir="${esc(t.id)}">📎 Subir arte</button>`
      : "";
    acaoExtra = `${btnStatus}${btnSubir}`;
  } else if (t.coluna === "aprovacao_interna") {
    acaoExtra = `<a class="btn small" href="/app?m=pecas#fila" style="text-decoration:none" data-kb-stop>Fila ↗</a>`;
  }

  return `<article class="kb-card${t.emAlteracao ? " com-recusa" : ""}" draggable="${podeArrastar ? "true" : "false"}" data-kb-card="${esc(t.id)}" data-kb-da-card="1">
    <div class="kb-card-tit">
      <span class="kb-da-sub-icon" title="Subtarefa">↳</span>${esc(t.tituloCard || "Rascunho sem título")}
    </div>
    <div class="kb-card-badges">
      <span class="kb-status-pill ${st.classe}">${st.icone} ${esc(st.rotulo)}</span>
      ${altHtml}
    </div>
    <div class="kb-card-badges">
      ${prazoHtml}
      ${prioHtml}
    </div>
    <div>${kbPillClienteHtml(t.clienteNome)}</div>
    ${t.emAlteracao && t.ultimoMotivoRecusa ? `<div class="kb-recusa-box">${esc(t.ultimoMotivoRecusa.slice(0, 120))}</div>` : ""}
    <div class="kb-card-meta">
      <div class="kb-avs">
        ${kbAvatarMini(t.responsavelLogin, t.responsavelNome, "Social Media / Responsável")}
        <span style="font-size:11.5px;color:var(--ink2)">${esc(t.responsavelNome || "")}</span>
      </div>
      <div style="display:flex;gap:4px;align-items:center">
        ${acaoExtra}
        <button type="button" class="btn small" data-kb-brief="${esc(t.clienteId)}" data-kb-brief-nome="${esc(t.clienteNome)}" title="Ver briefing do cliente">📋</button>
      </div>
    </div>
  </article>`;
}

function kbColunasDesigners(tarefasVisiveis) {
  const d = kbState.dados || {};
  const das = d.diretoresArte || [];
  const equipe = d.equipe || [];

  const loginsComCard = new Set(tarefasVisiveis.map(t => t.diretorArteLogin).filter(Boolean));
  const colunas = [];
  const incluidos = new Set();

  // Primeiro: todos os usuários com cargo Diretor de Arte; depois outros perfis (coord/gestão) que tenham cards atribuídos.
  for (const u of das) {
    if (u.funcao === "diretor_arte" || loginsComCard.has(u.login)) {
      colunas.push({ login: u.login, nome: u.nome, avatar: u.avatar });
      incluidos.add(u.login);
    }
  }
  for (const lg of loginsComCard) {
    if (incluidos.has(lg)) continue;
    const u = equipe.find(x => x.login === lg);
    colunas.push({ login: lg, nome: u?.nome || lg, avatar: u?.avatar || null });
    incluidos.add(lg);
  }
  colunas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  const semDa = tarefasVisiveis.filter(t => !t.diretorArteLogin);
  if (semDa.length || !colunas.length) {
    colunas.push({ login: "", nome: "Sem designer definido", avatar: null, semDa: true });
  }
  return colunas;
}

function kbRenderPautaDesigners() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;
  const stage = el.querySelector("#kbStage");
  if (!stage) return;

  const base = kbFiltrarTarefas();
  const modo = kbState.designersFiltro || "ativas";
  const filtradas = base.filter(t => {
    if (modo === "ativas") return t.coluna !== "aprovado_cliente";
    if (modo === "direcao_arte") return t.coluna === "direcao_arte";
    if (modo === "andamento") return t.coluna === "direcao_arte" && kbStatusDesignEfetivo(t) === "em_andamento";
    if (modo === "alteracao") return Boolean(t.emAlteracao);
    return true;
  });

  const colunas = kbColunasDesigners(filtradas);
  const cntAtivas = base.filter(t => t.coluna !== "aprovado_cliente").length;
  const cntDa = base.filter(t => t.coluna === "direcao_arte").length;
  const cntAnd = base.filter(t => t.coluna === "direcao_arte" && kbStatusDesignEfetivo(t) === "em_andamento").length;
  const cntAlt = base.filter(t => t.emAlteracao).length;

  const toolbar = `
    <div class="kb-da-bar">
      <button type="button" class="kb-da-pill${modo === "ativas" ? " ativo" : ""}" data-kb-da-filtro="ativas">Todas ativas (${cntAtivas})</button>
      <button type="button" class="kb-da-pill${modo === "direcao_arte" ? " ativo" : ""}" data-kb-da-filtro="direcao_arte">Na fila do DA (${cntDa})</button>
      <button type="button" class="kb-da-pill${modo === "andamento" ? " ativo" : ""}" data-kb-da-filtro="andamento">🔵 Em andamento (${cntAnd})</button>
      <button type="button" class="kb-da-pill${modo === "alteracao" ? " ativo" : ""}" data-kb-da-filtro="alteracao">🔴 Para alteração (${cntAlt})</button>
      <button type="button" class="kb-da-pill${modo === "todas" ? " ativo" : ""}" data-kb-da-filtro="todas">Incluir aprovadas (${base.length})</button>
      <span style="flex:1"></span>
      <span class="kb-sub">Apenas subtarefas · arraste um card entre designers para redistribuir a pauta</span>
    </div>`;

  const boardHtml = `<div class="kb-da-board" id="kbDaBoard">${colunas.map(col => {
    const itens = kbOrdenarCardsDesigner(filtradas.filter(t => (t.diretorArteLogin || "") === col.login));
    return `<section class="kb-da-col" data-da-col="${esc(col.login)}">
      <header class="kb-da-col-h">
        ${col.login ? kbAvatarMini(col.login, col.nome, "Designer") : `<span class="kb-av" style="background:#64748b">?</span>`}
        <span class="kb-da-name-pill" title="${esc(col.nome)}">${esc(col.nome)}</span>
        <span style="flex:1"></span>
        <span class="kb-col-cnt">${itens.length}</span>
      </header>
      <div class="kb-col-body">
        ${itens.length ? itens.map(kbCardDesignerHtml).join("") : `<div class="kb-vazio-col">Nenhuma subtarefa nesta pauta</div>`}
      </div>
    </section>`;
  }).join("")}</div>`;

  stage.innerHTML = `${toolbar}${boardHtml}`;
}

async function kbReatribuirDesigner(tarefaId, novoDaLogin) {
  const t = (kbState.dados?.tarefas || []).find(x => x.id === tarefaId);
  if (!t || (t.diretorArteLogin || "") === (novoDaLogin || "")) return;
  try {
    await kbApi.post("atribuir-da", { id: tarefaId, diretorArteLogin: novoDaLogin || "" });
    const nome = novoDaLogin ? kbPessoaInfo(novoDaLogin).nome : "Sem designer";
    kbState.ctx.toast(`Designer atualizado para ${nome}`);
    await kbCarregar();
  } catch (e) {
    kbState.ctx.toast(e.message);
  }
}
