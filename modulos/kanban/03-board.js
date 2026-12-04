// Tarefas > Kanban (Task #9) — 03-board.js: filtros, quadro de 6 colunas e drag-and-drop.
function kbFiltrarTarefas() {
  const lista = kbState.dados?.tarefas || [];
  const f = kbState.filtros;
  const q = String(f.busca || "").trim().toLowerCase();
  return lista.filter(t => {
    if (f.clienteId && t.clienteId !== f.clienteId) return false;
    if (f.responsavel && t.responsavelLogin !== f.responsavel) return false;
    if (f.da && t.diretorArteLogin !== f.da) return false;
    if (f.tipoMidia && t.tipoMidia !== f.tipoMidia) return false;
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

  let acoes = "";
  if (t.coluna === "a_fazer") {
    acoes = `<button type="button" class="btn small" data-kb-mover="${esc(t.id)}" data-destino="elaborando">Elaborar →</button>`;
  } else if (t.coluna === "elaborando") {
    acoes = `<button type="button" class="btn small" data-kb-mover="${esc(t.id)}" data-destino="direcao_arte">Enviar p/ DA →</button>`;
  } else if (t.coluna === "direcao_arte" && perms.podeEnviarAprovacao) {
    acoes = `<button type="button" class="btn small primary" data-kb-subir="${esc(t.id)}">📎 Subir arte</button>`;
  } else if (t.coluna === "aprovacao_interna") {
    acoes = `<a class="btn small" href="/app?m=pecas#fila" style="text-decoration:none" data-kb-stop>Ver na Fila ↗</a>`;
  } else if (t.coluna === "aprovacao_cliente" && perms.podeDecidirCliente) {
    acoes = `<button type="button" class="btn small primary" data-kb-cli-ok="${esc(t.id)}">✅ Cliente aprovou</button>
             <button type="button" class="btn small" data-kb-cli-rec="${esc(t.id)}">↩️ Ajuste</button>`;
  } else if (t.coluna === "aprovado_cliente") {
    acoes = `<span class="kb-sub">${ehOff ? "📦 Offline concluída" : "✅ Conta na entrega do mês"}</span>`;
  }

  const podeArrastar = !["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(t.coluna);

  return `<article class="kb-card${recusaHtml ? " com-recusa" : ""}" draggable="${podeArrastar ? "true" : "false"}" data-kb-card="${esc(t.id)}">
    <div class="kb-card-top">
      <span class="kb-cli" title="${esc(t.clienteNome)}">${esc(t.clienteNome)}</span>
      <span class="kb-midia ${ehOff ? "offline" : "online"}">${ehOff ? "📦 Offline" : "🌐 Online"}${pags > 1 ? ` · ${pags} págs` : ""}</span>
    </div>
    <div class="kb-card-tit">${esc(t.tituloCard || "Rascunho sem título")}</div>
    ${recusaHtml}
    ${faltaTxt}
    <div class="kb-card-meta">
      <div class="kb-avs">
        ${kbAvatarMini(t.responsavelLogin, t.responsavelNome, "Responsável")}
        ${t.diretorArteLogin ? kbAvatarMini(t.diretorArteLogin, t.diretorArteNome, "Diretor de arte") : ""}
      </div>
      <span>${t.prazo ? `Prazo ${br(t.prazo)}` : (t.dataPeca ? `Peça ${br(t.dataPeca)}` : "")}</span>
    </div>
    <div class="kb-card-acts">
      ${acoes}
      <button type="button" class="btn small" data-kb-brief="${esc(t.clienteId)}" data-kb-brief-nome="${esc(t.clienteNome)}" title="Ver ficha de briefing">📋 Briefing</button>
    </div>
  </article>`;
}

function kbRenderBoard() {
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

  const filtradas = kbFiltrarTarefas();
  const board = el.querySelector("#kbBoard");
  if (!board) return;

  board.innerHTML = (d.colunas || []).map(col => {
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
  }).join("");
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
  preencher("#kbFResp", (d.equipe || []).map(u => [u.login, u.nome]), "Todos os responsáveis", kbState.filtros.responsavel);
  preencher("#kbFDa", (d.diretoresArte || []).map(u => [u.login, u.nome]), "Todos os DAs", kbState.filtros.da);
}

async function kbCarregar(mesAlvo) {
  const el = kbState.el;
  if (!el) return;
  const mes = mesAlvo || kbState.mes || "";
  kbState.carregando = true;
  try {
    kbState.dados = await kbApi.get("inicio", mes ? { mes } : {});
    kbState.mes = kbState.dados.mes;
    kbPreencherFiltros();
    kbRenderBoard();
  } catch (e) {
    const board = el.querySelector("#kbBoard");
    if (board) board.innerHTML = kbUi.erroBox(e);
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
