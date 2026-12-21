// Tarefas > Kanban (Task #9) — 04-modal-card.js: modal de criação/edição, padrão Online/Offline, envio para aprovação e decisão do cliente.
function kbGarantirDialogCard() {
  let dlg = document.getElementById("kbCardDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "kbCardDlg";
    dlg.className = "kb-dlg";
    document.body.appendChild(dlg);
  }
  return dlg;
}

function kbRenderCamposPadrao(tipo, conteudo, inst) {
  const c = conteudo || {};
  if (tipo === "offline") {
    const o = inst?.offline || {};
    return `
      <div class="kb-fld"><div class="qz-emoji-lbl-row"><label for="kbOffIdeia">Ideia *</label>${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: "#kbOffIdeia", classe: "sm", titulo: "Inserir emoji na ideia" }) : ""}</div><textarea id="kbOffIdeia" placeholder="${esc(o.ideia || "")}">${esc(c.ideia || "")}</textarea></div>
      <div class="kb-fld"><label for="kbOffObj">Objetivo *</label><textarea id="kbOffObj" placeholder="${esc(o.objetivo || "")}">${esc(c.objetivo || "")}</textarea></div>
      <div class="kb-grid">
        <div class="kb-fld"><label for="kbOffLocal">Local de aplicação *</label><textarea id="kbOffLocal" placeholder="${esc(o.localAplicacao || "")}">${esc(c.localAplicacao || "")}</textarea></div>
        <div class="kb-fld"><label for="kbOffPub">Público-alvo *</label><textarea id="kbOffPub" placeholder="${esc(o.publicoAlvo || "")}">${esc(c.publicoAlvo || "")}</textarea></div>
      </div>
      <div class="kb-fld"><label for="kbOffFmt">Formatos e medidas *</label><textarea id="kbOffFmt" placeholder="${esc(o.formatosMedidas || "")}">${esc(c.formatosMedidas || "")}</textarea></div>`;
  }
  const on = inst?.online || {};
  const pags = Array.isArray(c.paginas) && c.paginas.length ? c.paginas : [{ pagina: 1, texto: "" }];
  return `
    <div class="kb-fld"><div class="qz-emoji-lbl-row"><label for="kbOnIdeia">Ideia e objetivo do criativo *</label>${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: "#kbOnIdeia", classe: "sm", titulo: "Inserir emoji na ideia" }) : ""}</div><textarea id="kbOnIdeia" placeholder="${esc(on.ideia || "")}">${esc(c.ideia || "")}</textarea></div>
    <div class="kb-fld">
      <div class="kb-sec-h">
        <label style="margin:0">Texto / redação por página *</label>
        <button type="button" class="btn small" id="kbAddPag">+ Adicionar página</button>
      </div>
      <div class="kb-hint">${esc(on.paginas || "")}</div>
      <div id="kbPagList" style="display:flex;flex-direction:column;gap:8px;margin-top:4px">
        ${pags.map((p, idx) => kbLinhaPaginaHtml(idx + 1, p.texto || "", pags.length > 1)).join("")}
      </div>
    </div>
    <div class="kb-fld"><label for="kbOnFoto">Foto sugestão (links e modo de uso) *</label><textarea id="kbOnFoto" placeholder="${esc(on.fotoSugestao || "")}">${esc(c.fotoSugestao || "")}</textarea></div>
    <div class="kb-fld"><div class="qz-emoji-lbl-row"><label for="kbOnLeg">Legenda (com CTA incluído) *</label>${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: "#kbOnLeg", classe: "sm", titulo: "Inserir emoji na legenda" }) : ""}</div><textarea id="kbOnLeg" placeholder="${esc(on.legenda || "")}">${esc(c.legenda || "")}</textarea></div>`;
}

function kbLinhaPaginaHtml(num, texto, podeRemover) {
  return `<div class="kb-pag-row" data-kb-pag>
    <span class="kb-col-cnt" style="margin-top:6px">Pág ${num}</span>
    <textarea data-kb-pag-txt placeholder="Texto da página ${num}…">${esc(texto)}</textarea>
    ${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: "closest", classe: "sm", titulo: `Inserir emoji na página ${num}` }) : ""}
    ${podeRemover ? `<button type="button" class="btn small danger" data-kb-rem-pag title="Remover página">✕</button>` : ""}
  </div>`;
}

function kbColetarConteudoModal(dlg, tipo) {
  if (tipo === "offline") {
    return {
      ideia: dlg.querySelector("#kbOffIdeia")?.value.trim() || "",
      objetivo: dlg.querySelector("#kbOffObj")?.value.trim() || "",
      localAplicacao: dlg.querySelector("#kbOffLocal")?.value.trim() || "",
      publicoAlvo: dlg.querySelector("#kbOffPub")?.value.trim() || "",
      formatosMedidas: dlg.querySelector("#kbOffFmt")?.value.trim() || "",
    };
  }
  const pags = [...dlg.querySelectorAll("[data-kb-pag-txt]")].map((ta, idx) => ({
    pagina: idx + 1,
    texto: ta.value.trim(),
  }));
  return {
    ideia: dlg.querySelector("#kbOnIdeia")?.value.trim() || "",
    paginas: pags.length ? pags : [{ pagina: 1, texto: "" }],
    fotoSugestao: dlg.querySelector("#kbOnFoto")?.value.trim() || "",
    legenda: dlg.querySelector("#kbOnLeg")?.value.trim() || "",
  };
}

async function kbAbrirModalCard(tarefaId, { focarEnvio = false, focarRecusaCliente = false, preenchimento = null } = {}) {
  const d = kbState.dados;
  if (!d) return;
  const dlg = kbGarantirDialogCard();
  let t = tarefaId ? (d.tarefas || []).find(x => x.id === tarefaId) : null;
  let eventos = [];

  if (tarefaId) {
    try {
      const det = await kbApi.get("detalhe", { id: tarefaId });
      if (det?.tarefa) t = det.tarefa;
      eventos = det?.eventos || [];
    } catch {}
  }

  const novo = !t;
  const perms = d.permissoes || {};
  const pre = preenchimento || {};
  const tarefa = t || {
    id: "",
    mesProducao: pre.mesProducao || d.mes,
    clienteId: pre.clienteId || kbState.filtros.clienteId || "",
    clienteNome: "",
    planejamentoId: pre.planejamentoId || (kbState.filtros.planejamentoId && kbState.filtros.planejamentoId !== "__avulsas__" ? kbState.filtros.planejamentoId : ""),
    coluna: "a_fazer",
    tipoMidia: "online",
    dataPeca: "",
    formato: d.formatos?.[0] || "Post",
    tituloResumo: "",
    responsavelLogin: pre.responsavelLogin || perms.login || "",
    diretorArteLogin: "",
    prazo: "",
    prazoHora: "",
    prioridade: "normal",
    conteudo: { ideia: "", paginas: [{ pagina: 1, texto: "" }], fotoSugestao: "", legenda: "" },
  };

  const bloqueado = tarefa.coluna === "aprovado_cliente";
  const clientes = d.clientes || [];
  const planejamentos = d.planejamentos || [];
  const equipe = d.equipe || [];
  const das = d.diretoresArte || [];
  const formatos = d.formatos || [];
  const prioridades = d.prioridades || [
    { id: "urgente", nome: "Urgente" },
    { id: "alta", nome: "Alta" },
    { id: "normal", nome: "Normal" },
    { id: "baixa", nome: "Baixa" },
  ];
  const colOpts = (d.colunas || []).filter(c => !c.automatica && c.id !== "aprovacao_interna");

  const renderOpcoesPlan = (cliId, selecionado) => {
    const filtrados = cliId ? planejamentos.filter(p => p.clienteId === cliId) : planejamentos;
    const lista = filtrados.length ? filtrados : planejamentos;
    return `<option value="">Sem planejamento (avulsa)</option>`
      + lista.map(p => `<option value="${esc(p.id)}"${p.id === selecionado ? " selected" : ""}>${esc(p.titulo)}</option>`).join("")
      + (selecionado && !lista.some(p => p.id === selecionado) ? `<option value="${esc(selecionado)}" selected>Planejamento vinculado</option>` : "");
  };

  const podeSubirArte = !novo && tarefa.coluna === "direcao_arte" && perms.podeEnviarAprovacao;
  const podeDecidirCli = !novo && tarefa.coluna === "aprovacao_cliente" && perms.podeDecidirCliente;
  const podeExcluir = !novo && (["mestre", "gestao", "coordenador"].includes(perms.funcao) || tarefa.criadoPorLogin === perms.login);
  const sdAtual = kbStatusDesignEfetivo(tarefa);

  let boxStatusDesign = "";
  if (!novo && tarefa.coluna === "direcao_arte") {
    boxStatusDesign = `
      <div class="kb-sec" id="kbSecStatusDesign">
        <div class="kb-sec-h">
          <b>🎨 Status de produção (Design)</b>
          <span class="kb-sub">Sinalize se já começou a peça — clique para atualizar na hora</span>
        </div>
        <div class="kb-modal-sd-bar">
          <button type="button" class="kb-sd-btn para_fazer${sdAtual === "para_fazer" ? " ativo" : ""}" data-kb-modal-sd="para_fazer">◌ PARA FAZER</button>
          <button type="button" class="kb-sd-btn em_andamento${sdAtual === "em_andamento" ? " ativo" : ""}" data-kb-modal-sd="em_andamento">◔ EM ANDAMENTO</button>
          ${podeSubirArte ? `<button type="button" class="kb-sd-btn" id="kbModalIrEnvio" title="Anexar a arte para mudar para Em revisão">✓ Enviar p/ EM REVISÃO (Subir arte)</button>` : ""}
          <button type="button" class="kb-sd-btn para_alteracao${sdAtual === "para_alteracao" ? " ativo" : ""}" data-kb-modal-sd="para_alteracao">◉ PARA ALTERAÇÃO</button>
        </div>
        ${tarefa.iniciadoDesignEm ? `<div class="kb-sub">Iniciado pelo design em ${brHora(tarefa.iniciadoDesignEm)}</div>` : ""}
      </div>`;
  } else if (!novo && kbTarefaProduzida(tarefa)) {
    const prodNome = tarefa.produzidoPorNome || tarefa.diretorArteNome || "";
    const prodInfo = prodNome
      ? `Produzido por <b>${esc(prodNome)}</b>${tarefa.produzidoEm ? ` em ${brHora(tarefa.produzidoEm)}` : ""}`
      : "Arte enviada para revisão";
    boxStatusDesign = `
      <div class="kb-sec">
        <div class="kb-sec-h">
          <b>🎨 Status de produção (Design)</b>
          <span class="kb-des-pill em_revisao">✓ EM REVISÃO</span>
        </div>
        <div class="kb-sub">${prodInfo} · Etapa atual: <b>${esc(kbRotuloColuna(tarefa.coluna))}</b></div>
      </div>`;
  }

  const histHtml = eventos.length
    ? `<div class="kb-sec"><div class="kb-sec-h"><b>Histórico da tarefa</b></div><ul class="kb-hist">${eventos.map(ev => `<li><b>${esc(ev.autorNome || ev.autorLogin)}</b> · ${esc(ev.tipo.replace(/_/g, " "))}${ev.paraColuna ? ` → <b>${esc(kbRotuloColuna(ev.paraColuna))}</b>` : ""} · <span class="kb-sub">${brHora(ev.criadoEm)}</span>${ev.motivo ? `<div style="margin-top:3px;color:var(--ink)">${esc(ev.motivo)}</div>` : ""}</li>`).join("")}</ul></div>`
    : "";

  const recusaBanner = tarefa.ultimoMotivoRecusa
    ? `<div class="kb-recusa-box" style="font-size:13px;padding:10px 12px"><b>↩️ Devolvida para Direção de arte (${tarefa.ultimaOrigemRecusa === "cliente" ? "recusa do cliente" : "recusa interna"}):</b> ${esc(tarefa.ultimoMotivoRecusa)}</div>`
    : "";

  const boxEnvioArte = podeSubirArte ? `
    <div class="kb-sec" id="kbSecEnvio" style="border-color:var(--blue)">
      <div class="kb-sec-h"><b>🚀 Enviar arte para Aprovação interna</b><span class="kb-sub">Vai automaticamente para 02 Aprovação de Peças</span></div>
      <div class="kb-grid">
        <div class="kb-fld"><label for="kbArqInput">Arquivos da peça (PNG, JPG, PDF, MP4…)</label><input id="kbArqInput" type="file" multiple accept="image/*,video/*,application/pdf,.pdf"><div class="kb-hint" id="kbArqList">Nenhum arquivo selecionado</div></div>
        <div class="kb-fld"><label for="kbDriveInput">Ou links do Google Drive (1 por linha)</label><textarea id="kbDriveInput" placeholder="https://drive.google.com/file/d/..." style="min-height:54px"></textarea></div>
      </div>
      <div class="kb-fld"><label for="kbObsEnvio">Observação para o aprovador (opcional)</label><input id="kbObsEnvio" placeholder="Ex.: ajustes feitos conforme solicitado"></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn primary" id="kbBtnEnviarAprov">Enviar para Aprovação interna</button>
        <span id="kbEnvioMsg" class="kb-sub"></span>
      </div>
    </div>` : "";

  const boxDecisaoCli = podeDecidirCli ? `
    <div class="kb-sec" id="kbSecCli" style="border-color:var(--green)">
      <div class="kb-sec-h"><b>🤝 Retorno do cliente</b><span class="kb-sub">Aprovação online contabiliza como entregue no Dashboard mensal</span></div>
      <div class="kb-fld"><label for="kbMotivoCli">Motivo (obrigatório caso o cliente peça ajuste/recuse)</label><textarea id="kbMotivoCli" placeholder="Descreva o que o cliente pediu para ajustar…"></textarea></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn primary" id="kbBtnCliOk">✅ Cliente aprovou</button>
        <button type="button" class="btn danger" id="kbBtnCliRec">↩️ Cliente pediu ajuste (voltar p/ DA)</button>
        <span id="kbCliMsg" class="kb-sub"></span>
      </div>
    </div>` : "";

  dlg.innerHTML = `
    <div class="kb-dlg-h">
      <div>
        <h3>${novo ? "Nova tarefa no Kanban" : esc(tarefa.tituloCard || "Editar tarefa")}</h3>
        <div class="kb-sub">${novo ? "Só clientes ativos da Carteira podem receber tarefas." : `Etapa atual: ${esc(kbRotuloColuna(tarefa.coluna))}`}</div>
      </div>
      <div style="display:flex;gap:6px;align-items:center">
        ${novo ? "" : `<button type="button" class="btn small" id="kbDlgCopiarLink" title="Copiar link único desta tarefa">🔗 Copiar link</button>`}
        <button type="button" class="btn small" id="kbDlgBriefBtn">📋 Ver briefing</button>
        <button type="button" class="btn small" id="kbDlgClose" aria-label="Fechar">✕</button>
      </div>
    </div>
    <div class="kb-dlg-b">
      ${recusaBanner}
      ${boxStatusDesign}
      <div class="kb-grid">
        <div class="kb-fld">
          <label for="kbCliSel">Cliente da Carteira *</label>
          <select id="kbCliSel"${bloqueado ? " disabled" : ""}>
            <option value="">Selecione um cliente…</option>
            ${clientes.map(c => `<option value="${esc(c.id)}"${c.id === tarefa.clienteId ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}
            ${tarefa.clienteId && !clientes.some(c => c.id === tarefa.clienteId) ? `<option value="${esc(tarefa.clienteId)}" selected>${esc(tarefa.clienteNome || tarefa.clienteId)} (fora da carteira atual)</option>` : ""}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbPlanSel">Planejamento mensal</label>
          <select id="kbPlanSel"${bloqueado ? " disabled" : ""}>
            ${renderOpcoesPlan(tarefa.clienteId, tarefa.planejamentoId || "")}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbTipoSel">Tipo de peça *</label>
          <select id="kbTipoSel"${bloqueado ? " disabled" : ""}>
            <option value="online"${tarefa.tipoMidia === "online" ? " selected" : ""}>🌐 Online</option>
            <option value="offline"${tarefa.tipoMidia === "offline" ? " selected" : ""}>📦 Offline</option>
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbMesInp">Mês de produção *</label>
          <input id="kbMesInp" type="month" value="${esc(tarefa.mesProducao || d.mes)}"${bloqueado ? " disabled" : ""}>
        </div>
        <div class="kb-fld">
          <label for="kbColSel">Etapa</label>
          <select id="kbColSel"${bloqueado || ["aprovacao_interna", "aprovacao_cliente"].includes(tarefa.coluna) ? " disabled" : ""}>
            ${colOpts.map(c => `<option value="${esc(c.id)}"${c.id === tarefa.coluna ? " selected" : ""}>${c.ordem}. ${esc(c.nome)}</option>`).join("")}
            ${!colOpts.some(c => c.id === tarefa.coluna) ? `<option value="${esc(tarefa.coluna)}" selected>${esc(kbRotuloColuna(tarefa.coluna))}</option>` : ""}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbPrioSel">Prioridade</label>
          <select id="kbPrioSel"${bloqueado ? " disabled" : ""}>
            ${prioridades.map(p => `<option value="${esc(p.id)}"${p.id === (tarefa.prioridade || "normal") ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="kb-sec">
        <div class="kb-sec-h"><b>Nome padronizado do card</b><span class="kb-sub">Montado automaticamente: DATA - FORMATO - TÍTULO</span></div>
        <div class="kb-grid">
          <div class="kb-fld"><label for="kbDataPeca">Data da peça</label><input id="kbDataPeca" type="date" value="${esc(tarefa.dataPeca || "")}"${bloqueado ? " disabled" : ""}></div>
          <div class="kb-fld">
            <label for="kbFmtSel">Formato</label>
            <select id="kbFmtSel"${bloqueado ? " disabled" : ""}>
              <option value="">Escolha…</option>
              ${formatos.map(f => `<option value="${esc(f)}"${f.toLowerCase() === String(tarefa.formato || "").toLowerCase() ? " selected" : ""}>${esc(f)}</option>`).join("")}
            </select>
          </div>
          <div class="kb-fld" style="grid-column:span 2"><label for="kbTitRes">Título resumo</label><input id="kbTitRes" value="${esc(tarefa.tituloResumo || "")}" placeholder="Ex.: ESTAMOS CONTRATANDO"${bloqueado ? " disabled" : ""}></div>
        </div>
        <div class="kb-preview-nome" id="kbNomePrev">${esc(kbMontarTituloPreview(tarefa.dataPeca, tarefa.formato, tarefa.tituloResumo) || "Preencha data, formato e título para ver o nome do card")}</div>
      </div>

      <div class="kb-grid">
        <div class="kb-fld">
          <label for="kbRespSel">Responsável *</label>
          <select id="kbRespSel"${bloqueado ? " disabled" : ""}>
            ${equipe.map(u => `<option value="${esc(u.login)}"${u.login === tarefa.responsavelLogin ? " selected" : ""}>${esc(u.nome)}</option>`).join("")}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbDaSel">Diretor de arte (obrigatório p/ etapa 3)</label>
          <select id="kbDaSel"${bloqueado ? " disabled" : ""}>
            <option value="">A definir</option>
            ${das.map(u => `<option value="${esc(u.login)}"${u.login === tarefa.diretorArteLogin ? " selected" : ""}>${esc(u.nome)}</option>`).join("")}
          </select>
        </div>
        <div class="kb-fld">
          <label for="kbPrazoInp">Prazo interno (opcional)</label>
          <input id="kbPrazoInp" type="date" value="${esc(tarefa.prazo || "")}"${bloqueado ? " disabled" : ""}>
        </div>
        <div class="kb-fld">
          <label for="kbPrazoHoraInp">Horário do prazo (opcional)</label>
          <input id="kbPrazoHoraInp" type="time" value="${esc(tarefa.prazoHora || "")}"${bloqueado ? " disabled" : ""}>
        </div>
      </div>

      <div class="kb-sec">
        <div class="kb-sec-h">
          <b id="kbPadraoTit">${tarefa.tipoMidia === "offline" ? "📦 Padrão da peça offline" : "🌐 Padrão da peça online"}</b>
          <span class="kb-sub">Obrigatório completo para sair de Elaborando</span>
        </div>
        <div id="kbPadraoWrap">${kbRenderCamposPadrao(tarefa.tipoMidia, tarefa.conteudo, d.instrucoes)}</div>
      </div>

      ${boxEnvioArte}
      ${boxDecisaoCli}
      ${novo ? "" : kbComentariosSecaoHtml()}
      ${histHtml}
    </div>
    <div class="kb-dlg-f">
      <div style="display:flex;gap:8px;align-items:center">
        ${podeExcluir ? `<button type="button" class="btn small danger" id="kbBtnDel">Excluir tarefa</button>` : ""}
        <span id="kbDlgMsg" class="kb-sub"></span>
      </div>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn" id="kbDlgCancel">Fechar</button>
        ${!bloqueado ? `<button type="button" class="btn primary" id="kbBtnSalvar">${novo ? "Criar tarefa" : "Salvar alterações"}</button>` : ""}
      </div>
    </div>`;

  const atualizarPreview = () => {
    const pv = kbMontarTituloPreview(dlg.querySelector("#kbDataPeca")?.value, dlg.querySelector("#kbFmtSel")?.value, dlg.querySelector("#kbTitRes")?.value);
    const box = dlg.querySelector("#kbNomePrev");
    if (box) box.textContent = pv || "Preencha data, formato e título para ver o nome do card";
  };

  const renumerarPaginas = () => {
    const rows = [...dlg.querySelectorAll("[data-kb-pag]")];
    rows.forEach((row, idx) => {
      const b = row.querySelector(".kb-col-cnt");
      if (b) b.textContent = `Pág ${idx + 1}`;
      const ta = row.querySelector("[data-kb-pag-txt]");
      if (ta) ta.placeholder = `Texto da página ${idx + 1}…`;
    });
  };

  dlg.oninput = ev => {
    if (ev.target.id === "kbComTexto") kbMostrarSugestoesMencao(dlg);
    if (["kbDataPeca", "kbFmtSel", "kbTitRes"].includes(ev.target.id)) atualizarPreview();
  };

  dlg.onchange = ev => {
    if (["kbDataPeca", "kbFmtSel", "kbTitRes"].includes(ev.target.id)) atualizarPreview();
    if (ev.target.id === "kbCliSel") {
      const cliId = ev.target.value;
      const selPlan = dlg.querySelector("#kbPlanSel");
      if (selPlan) {
        const atualPlanId = selPlan.value;
        const planAtual = planejamentos.find(p => p.id === atualPlanId);
        const planosCli = planejamentos.filter(p => p.clienteId === cliId);
        const prox = planAtual && planAtual.clienteId === cliId
          ? atualPlanId
          : (planosCli.length === 1 ? planosCli[0].id : "");
        selPlan.innerHTML = renderOpcoesPlan(cliId, prox);
      }
    }
    if (ev.target.id === "kbPlanSel") {
      const pObj = planejamentos.find(p => p.id === ev.target.value);
      if (pObj) {
        const selCli = dlg.querySelector("#kbCliSel");
        if (selCli && !selCli.value) selCli.value = pObj.clienteId;
        const inpMes = dlg.querySelector("#kbMesInp");
        if (inpMes && pObj.mesProducao) inpMes.value = pObj.mesProducao;
        if (novo && pObj.responsavelLogin) {
          const selResp = dlg.querySelector("#kbRespSel");
          if (selResp && [...selResp.options].some(o => o.value === pObj.responsavelLogin)) {
            selResp.value = pObj.responsavelLogin;
          }
        }
      }
    }
    if (ev.target.id === "kbTipoSel") {
      const novoTipo = ev.target.value;
      dlg.querySelector("#kbPadraoTit").textContent = novoTipo === "offline" ? "📦 Padrão da peça offline" : "🌐 Padrão da peça online";
      dlg.querySelector("#kbPadraoWrap").innerHTML = kbRenderCamposPadrao(novoTipo, {}, d.instrucoes);
    }
    if (ev.target.id === "kbArqInput") {
      const fs = [...(ev.target.files || [])];
      const lbl = dlg.querySelector("#kbArqList");
      if (lbl) lbl.textContent = fs.length ? `${fs.length} arquivo(s): ${fs.map(f => f.name).join(", ")}` : "Nenhum arquivo selecionado";
    }
  };

  dlg.onclick = async ev => {
    if (ev.target.closest("#kbDlgClose") || ev.target.closest("#kbDlgCancel")) { dlg.close(); return; }
    if (tarefa.id && await kbTratarCliqueComentarios(ev, dlg, tarefa)) return;
    const sdBtn = ev.target.closest("[data-kb-modal-sd]");
    if (sdBtn && tarefa.id) {
      const novoSd = sdBtn.dataset.kbModalSd;
      if (novoSd === sdAtual) return;
      sdBtn.disabled = true;
      try {
        await kbApi.post("status-design", { id: tarefa.id, statusDesign: novoSd });
        const meta = KB_STATUS_DESIGN_META[novoSd];
        kbState.ctx.toast(`Status de design alterado para ${meta ? meta.nomeCurto : novoSd}`);
        await kbCarregar();
        await kbAbrirModalCard(tarefa.id);
      } catch (e) {
        kbState.ctx.toast(e.message);
        sdBtn.disabled = false;
      }
      return;
    }
    if (ev.target.closest("#kbModalIrEnvio")) {
      dlg.querySelector("#kbSecEnvio")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (ev.target.closest("#kbAddPag")) {
      const list = dlg.querySelector("#kbPagList");
      if (!list) return;
      const qtd = list.querySelectorAll("[data-kb-pag]").length;
      if (qtd >= 20) return;
      list.insertAdjacentHTML("beforeend", kbLinhaPaginaHtml(qtd + 1, "", true));
      renumerarPaginas();
      return;
    }
    if (ev.target.closest("[data-kb-rem-pag]")) {
      const row = ev.target.closest("[data-kb-pag]");
      const list = dlg.querySelector("#kbPagList");
      if (row && list && list.querySelectorAll("[data-kb-pag]").length > 1) {
        row.remove();
        renumerarPaginas();
      }
      return;
    }
    if (ev.target.closest("#kbDlgBriefBtn")) {
      const cid = dlg.querySelector("#kbCliSel")?.value;
      if (!cid) { kbState.ctx.toast("Escolha um cliente primeiro para abrir o briefing."); return; }
      const cObj = clientes.find(x => x.id === cid);
      kbAbrirBriefingCliente(cid, cObj?.nome || tarefa.clienteNome);
      return;
    }
    if (ev.target.closest("#kbBtnSalvar")) {
      const btn = dlg.querySelector("#kbBtnSalvar");
      const msg = dlg.querySelector("#kbDlgMsg");
      const tipo = dlg.querySelector("#kbTipoSel").value;
      btn.disabled = true;
      msg.textContent = "Salvando…";
      try {
        await kbApi.post("salvar", {
          id: tarefa.id || "",
          clienteId: dlg.querySelector("#kbCliSel").value,
          planejamentoId: dlg.querySelector("#kbPlanSel")?.value || "",
          tipoMidia: tipo,
          mesProducao: dlg.querySelector("#kbMesInp").value,
          coluna: dlg.querySelector("#kbColSel").value,
          dataPeca: dlg.querySelector("#kbDataPeca").value,
          formato: dlg.querySelector("#kbFmtSel").value,
          tituloResumo: dlg.querySelector("#kbTitRes").value,
          responsavelLogin: dlg.querySelector("#kbRespSel").value,
          diretorArteLogin: dlg.querySelector("#kbDaSel").value,
          prazo: dlg.querySelector("#kbPrazoInp").value,
          prazoHora: dlg.querySelector("#kbPrazoHoraInp")?.value || "",
          prioridade: dlg.querySelector("#kbPrioSel")?.value || "normal",
          conteudo: kbColetarConteudoModal(dlg, tipo),
        });
        kbState.ctx.toast(novo ? "Tarefa criada no Kanban" : "Tarefa atualizada");
        dlg.close();
        await kbCarregar();
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
      }
      return;
    }
    if (ev.target.closest("#kbBtnDel")) {
      const btn = dlg.querySelector("#kbBtnDel");
      if (!btn.dataset.armado) { btn.dataset.armado = "1"; btn.textContent = "Confirmar exclusão?"; return; }
      try {
        await kbApi.post("excluir", { id: tarefa.id });
        kbState.ctx.toast("Tarefa excluída");
        dlg.close();
        await kbCarregar();
      } catch (e) { kbState.ctx.toast(e.message); }
      return;
    }
    if (ev.target.closest("#kbBtnEnviarAprov")) {
      const btn = dlg.querySelector("#kbBtnEnviarAprov");
      const msg = dlg.querySelector("#kbEnvioMsg");
      const files = [...(dlg.querySelector("#kbArqInput")?.files || [])];
      const links = (dlg.querySelector("#kbDriveInput")?.value || "").split(/\n+/).map(s => s.trim()).filter(Boolean);
      if (!files.length && !links.length) {
        msg.textContent = "Anexe pelo menos um arquivo ou link do Google Drive.";
        return;
      }
      btn.disabled = true;
      try {
        const arquivos = [];
        for (let i = 0; i < files.length; i++) {
          msg.textContent = `Enviando arquivo ${i + 1} de ${files.length}…`;
          const up = await kbSubirArquivoPeca(files[i]);
          arquivos.push(up);
        }
        msg.textContent = "Registrando em Aprovação de Peças…";
        await kbApi.post("enviar-aprovacao", {
          id: tarefa.id,
          arquivos,
          links,
          obs: dlg.querySelector("#kbObsEnvio")?.value.trim() || "",
        });
        kbState.ctx.toast("Enviado para Aprovação interna (disponível em Aprovação de Peças)!");
        dlg.close();
        await kbCarregar();
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
      }
      return;
    }
    if (ev.target.closest("#kbBtnCliOk") || ev.target.closest("#kbBtnCliRec")) {
      const aprovou = !!ev.target.closest("#kbBtnCliOk");
      const motivo = dlg.querySelector("#kbMotivoCli")?.value.trim() || "";
      const msg = dlg.querySelector("#kbCliMsg");
      if (!aprovou && !motivo) {
        msg.textContent = "Escreva o motivo do ajuste pedido pelo cliente.";
        dlg.querySelector("#kbMotivoCli")?.focus();
        return;
      }
      try {
        await kbApi.post("decisao-cliente", { id: tarefa.id, decisao: aprovou ? "aprovada" : "recusada", motivo });
        kbState.ctx.toast(aprovou ? "Aprovado pelo cliente! Entrega contabilizada." : "Devolvido para Direção de arte com o motivo do cliente.");
        dlg.close();
        await kbCarregar();
      } catch (e) {
        msg.textContent = e.message;
      }
    }
  };

  dlg.showModal();
  if (tarefa.id) kbCarregarComentarios(dlg, tarefa.id);
  if (focarEnvio) dlg.querySelector("#kbSecEnvio")?.scrollIntoView({ behavior: "smooth", block: "center" });
  if (focarRecusaCliente) {
    dlg.querySelector("#kbSecCli")?.scrollIntoView({ behavior: "smooth", block: "center" });
    dlg.querySelector("#kbMotivoCli")?.focus();
  }
}
