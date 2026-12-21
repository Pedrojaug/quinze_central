// Tarefas > Kanban (Tasks #9 e #10) — 03-board.js: filtros compartilhados, quadro de 6 etapas e despachante de visões.
function kbFiltrarTarefas() {
  const lista = kbState.dados?.tarefas || [];
  const f = kbState.filtros;
  const q = String(f.busca || "").trim().toLowerCase();
  return lista.filter(t => {
    if (f.clienteId && t.clienteId !== f.clienteId) return false;
    if (f.planejamentoId) {
      if (f.planejamentoId === "__avulsas__") {
        if (t.planejamentoId) return false;
      } else if (t.planejamentoId !== f.planejamentoId) {
        return false;
      }
    }
    if (f.responsavel && t.responsavelLogin !== f.responsavel) return false;
    if (f.da && t.diretorArteLogin !== f.da) return false;
    if (f.tipoMidia && t.tipoMidia !== f.tipoMidia) return false;
    if (f.prioridade && (t.prioridade || "normal") !== f.prioridade) return false;
    if (q) {
      const alvo = `${t.tituloCard} ${t.clienteNome} ${t.formato} ${t.responsavelNome} ${t.diretorArteNome}`.toLowerCase();
      if (!alvo.includes(q)) return false;
    }
    return true;
  });
}

function kbCardHtml(t) {
  const perms = kbState.dados?.permissoes || {};
  const ehOff = t.tipoMidia === "offline";
  const pags = !ehOff && Array.isArray(t.conteudo?.paginas) ? t.conteudo.paginas.length : 0;
  const faltaTxt = !t.padrao?.ok && ["a_fazer", "elaborando"].includes(t.coluna)
    ? `<div class="kb-falta">Falta no padrão: ${esc((t.padrao?.faltantes || []).slice(0, 3).join(", "))}${(t.padrao?.faltantes || []).length > 3 ? "…" : ""}</div>`
    : "";

  const recusaHtml = t.ultimoMotivoRecusa && t.coluna === "direcao_arte"
    ? `<div class="kb-recusa-box"><b>↩️ Recusa ${t.ultimaOrigemRecusa === "cliente" ? "do cliente" : "interna"}:</b> ${esc(t.ultimoMotivoRecusa.slice(0, 140))}</div>`
    : "";

  const prioHtml = kbPrioHtml(t.prioridade, true);
  const altHtml = kbAlteracaoBadgeHtml(t);
  const sdMeta = t.coluna === "direcao_arte" ? kbStatusDesignMeta(t) : null;
  const sdCls = sdMeta
    ? (sdMeta.id === "em_andamento" ? "andamento" : (sdMeta.id === "para_alteracao" ? "alteracao" : ""))
    : "";
  const sdBadge = sdMeta ? `<span class="kb-status-pill ${sdCls}">${sdMeta.icone} ${esc(sdMeta.rotulo)}</span>` : "";
  const prazoRel = t.prazo ? kbFormatarDataRelativa(t.prazo, t.prazoHora || "") : null;
  const prazoBadge = prazoRel
    ? `<span class="kb-prazo-pill ${prazoRel.classe}" title="Prazo interno">📅 ${esc(prazoRel.texto)}</span>`
    : (t.dataPeca ? `<span class="kb-prazo-pill" title="Data da peça">Peça ${br(t.dataPeca)}</span>` : "");

  let acoes = "";
  if (t.coluna === "a_fazer") {
    acoes = `<button type="button" class="btn small" data-kb-mover="${esc(t.id)}" data-destino="elaborando">Elaborar →</button>`;
  } else if (t.coluna === "elaborando") {
    acoes = `<button type="button" class="btn small" data-kb-mover="${esc(t.id)}" data-destino="direcao_arte">Enviar p/ DA →</button>`;
  } else if (t.coluna === "direcao_arte") {
    const btnIniciar = sdMeta && sdMeta.id !== "em_andamento"
      ? `<button type="button" class="btn small" data-kb-status-design="${esc(t.id)}" data-status="em_andamento" title="Marcar como Em andamento">▶ Iniciar</button>`
      : "";
    const btnSubir = perms.podeEnviarAprovacao
      ? `<button type="button" class="btn small primary" data-kb-subir="${esc(t.id)}">📎 Subir arte</button>`
      : "";
    acoes = `${btnIniciar}${btnSubir}`;
  } else if (t.coluna === "aprovacao_interna") {
    acoes = `<button type="button" class="btn small" data-kb-ir-aprovacao="${esc(t.id)}" data-kb-stop>Ver em Aprovação ↗</button>`;
  } else if (t.coluna === "aprovacao_cliente" && perms.podeDecidirCliente) {
    acoes = `<button type="button" class="btn small primary" data-kb-cli-ok="${esc(t.id)}">✅ Cliente aprovou</button>
             <button type="button" class="btn small" data-kb-cli-rec="${esc(t.id)}">↩️ Ajuste</button>`;
  } else if (t.coluna === "aprovado_cliente") {
    acoes = `<span class="kb-sub">${ehOff ? "📦 Offline concluída" : "✅ Conta na entrega do mês"}</span>`;
  }

  const podeArrastar = !["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(t.coluna);

  return `<article class="kb-card${recusaHtml ? " com-recusa" : ""}" draggable="${podeArrastar ? "true" : "false"}" data-kb-card="${esc(t.id)}">
    <div class="kb-card-top">
      ${kbPillClienteHtml(t.clienteNome)}
      <span class="kb-midia ${ehOff ? "offline" : "online"}">${ehOff ? "📦 Offline" : "🌐 Online"}${pags > 1 ? ` · ${pags} págs` : ""}</span>
    </div>
    <div class="kb-card-tit">${t.planejamentoId ? `<span class="kb-da-sub-icon" title="Subtarefa de planejamento">↳</span>` : ""}${esc(t.tituloCard || "Rascunho sem título")}</div>
    ${(sdBadge || prioHtml || altHtml) ? `<div class="kb-card-badges">${sdBadge}${altHtml}${prioHtml}</div>` : ""}
    ${recusaHtml}
    ${faltaTxt}
    <div class="kb-card-meta">
      <div class="kb-avs">
        ${kbAvatarMini(t.responsavelLogin, t.responsavelNome, "Responsável")}
        ${t.diretorArteLogin ? kbAvatarMini(t.diretorArteLogin, t.diretorArteNome, "Diretor de arte") : ""}
      </div>
      ${prazoBadge}
    </div>
    <div class="kb-card-acts">
      ${acoes}
      <button type="button" class="btn small" data-kb-brief="${esc(t.clienteId)}" data-kb-brief-nome="${esc(t.clienteNome)}" title="Ver ficha de briefing">📋 Briefing</button>
    </div>
  </article>`;
}

function kbRenderEtapas() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;

  const filtradas = kbFiltrarTarefas();
  const stage = el.querySelector("#kbStage");
  if (!stage) return;

  stage.innerHTML = `<div class="kb-board" id="kbBoard">${(d.colunas || []).map(col => {
    const itens = filtradas.filter(t => t.coluna === col.id);
    return `<section class="kb-col" data-col="${esc(col.id)}">
      <header class="kb-col-h">
        <div>
          <b>${col.ordem}. ${esc(col.nome)}</b>
          ${col.automatica ? `<div class="kb-col-auto">Automática via aprovação</div>` : ""}
        </div>
        <span class="kb-col-cnt">${itens.length}</span>
      </header>
      <div class="kb-col-body" data-col-body="${esc(col.id)}">
        ${itens.length ? itens.map(kbCardHtml).join("") : `<div class="kb-vazio-col">Nenhum card nesta etapa</div>`}
      </div>
    </section>`;
  }).join("")}</div>`;
}

function kbAtualizarCabecalhoEAbas() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;

  const ent = d.entrega || {};
  const metaPill = el.querySelector("#kbMetaPill");
  if (metaPill) {
    const pct = ent.pctEntrega == null ? "—" : `${String(ent.pctEntrega).replace(".", ",")}%`;
    metaPill.innerHTML = `🎯 Entrega online (${esc(kbFormatarMes(d.mes))}): <b>${ent.onlineEntregues || 0}</b> de <b>${ent.metaConteudos || 0}</b> (${pct})${ent.offlineEntregues ? ` · 📦 ${ent.offlineEntregues} off` : ""}`;
  }

  const fmtBtn = el.querySelector("#kbFormatosBtn");
  if (fmtBtn) fmtBtn.hidden = !d.permissoes?.ehGestao;

  const planCnt = (d.planejamentos || []).length;
  const tarCnt = (d.tarefas || []).length;
  const desCnt = (d.tarefas || []).filter(kbTarefaNoDesign).length;
  const daAtivasCnt = (d.tarefas || []).filter(t => t.coluna !== "aprovado_cliente").length;
  const aprovCnt = (d.tarefas || []).filter(t => t.coluna === "aprovacao_interna" && t.pecaId).length;

  el.querySelectorAll("[data-kb-visao]").forEach(btn => {
    const v = btn.dataset.kbVisao;
    btn.classList.toggle("ativo", v === kbState.visao);
    const badge = btn.querySelector(".kb-view-cnt");
    if (badge) {
      badge.textContent = v === "planejamentos"
        ? String(planCnt)
        : v === "design"
          ? String(desCnt)
          : v === "designers"
            ? String(daAtivasCnt)
            : v === "aprovacao"
              ? String(aprovCnt)
              : String(tarCnt);
    }
  });
}

function kbRenderAtual() {
  kbAtualizarCabecalhoEAbas();
  if (kbState.visao === "planejamentos") {
    kbRenderPlanejamentos();
  } else if (kbState.visao === "design") {
    kbRenderDesignStatus();
  } else if (kbState.visao === "designers") {
    kbRenderPautaDesigners();
  } else if (kbState.visao === "aprovacao") {
    kbRenderAprovacao();
  } else {
    kbRenderEtapas();
  }
}

function kbRenderBoard() {
  kbRenderAtual();
}

function kbPreencherFiltros() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;

  const selMes = el.querySelector("#kbMesSel");
  if (selMes) {
    selMes.innerHTML = (d.meses || []).map(m => `<option value="${esc(m)}"${m === d.mes ? " selected" : ""}>${esc(kbFormatarMes(m))}</option>`).join("");
  }

  const preencher = (id, pares, vazioLabel, valorAtual) => {
    const sel = el.querySelector(id);
    if (!sel) return;
    sel.innerHTML = `<option value="">${esc(vazioLabel)}</option>` + pares.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join("");
    sel.value = pares.some(([v]) => v === valorAtual) ? valorAtual : "";
  };

  preencher("#kbFCli", (d.clientes || []).map(c => [c.id, c.nome]), "Todos os clientes", kbState.filtros.clienteId);
  const planPares = [
    ...(d.planejamentos || []).map(p => [p.id, p.titulo]),
    ["__avulsas__", "Sem planejamento (avulsas)"],
  ];
  preencher("#kbFPlan", planPares, "Todos os planejamentos", kbState.filtros.planejamentoId);
  preencher("#kbFResp", (d.equipe || []).map(u => [u.login, u.nome]), "Todos os responsáveis", kbState.filtros.responsavel);
  preencher("#kbFDa", (d.diretoresArte || []).map(u => [u.login, u.nome]), "Todos os designers", kbState.filtros.da);
}

async function kbCarregar(mesAlvo) {
  const el = kbState.el;
  if (!el) return;
  const mes = mesAlvo || kbState.mes || "";
  kbState.carregando = true;
  try {
    const mudouMes = Boolean(mesAlvo && mesAlvo !== kbState.mes);
    kbState.dados = await kbApi.get("inicio", mes ? { mes } : {});
    kbState.mes = kbState.dados.mes;
    if (mudouMes) {
      kbState.planExpandidos.clear();
      kbState.planInitAuto = false;
    }
    if (!kbState.planInitAuto && (kbState.dados.planejamentos || []).length) {
      // Expande automaticamente até os 3 primeiros planejamentos na primeira carga para facilitar a leitura.
      (kbState.dados.planejamentos || []).slice(0, 3).forEach(p => kbState.planExpandidos.add(p.id));
      kbState.planInitAuto = true;
    }
    kbState.aprovacoes.mes = "";
    kbPreencherFiltros();
    kbRenderAtual();
    if (kbState.visao === "aprovacao") kbCarregarAprovacoes({ forcar: true });
  } catch (e) {
    const stage = el.querySelector("#kbStage");
    if (stage) stage.innerHTML = kbUi.erroBox(e);
  } finally {
    kbState.carregando = false;
  }
}

async function kbMoverColuna(id, destino) {
  const t = (kbState.dados?.tarefas || []).find(x => x.id === id);
  if (!t || t.coluna === destino) return;
  if (destino === "aprovacao_interna") {
    kbAbrirModalCard(id, { focarEnvio: true });
    return;
  }
  try {
    await kbApi.post("mover", { id, coluna: destino });
    kbState.ctx.toast(`Movido para ${kbRotuloColuna(destino)}`);
    await kbCarregar();
  } catch (e) {
    kbState.ctx.toast(e.message);
    if (e.code === "padrao_incompleto" || e.code === "sem_diretor_arte") {
      kbAbrirModalCard(id);
    }
  }
}

async function kbAlterarStatusDesign(id, statusDesign) {
  const t = (kbState.dados?.tarefas || []).find(x => x.id === id);
  if (!t) return;
  if (statusDesign === "em_revisao") {
    kbAbrirModalCard(id, { focarEnvio: true });
    return;
  }
  try {
    await kbApi.post("status-design", { id, statusDesign });
    const meta = KB_STATUS_DESIGN_META[statusDesign];
    kbState.ctx.toast(`Status atualizado para ${meta ? meta.nomeCurto : statusDesign}`);
    await kbCarregar();
  } catch (e) {
    kbState.ctx.toast(e.message);
  }
}
