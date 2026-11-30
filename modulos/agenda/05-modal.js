// Modal criar/editar compromisso com participantes reais, categorias, link online e alerta de conflito.
function agGarantirModalForm() {
  let dlg = document.getElementById("agDlgForm");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "agDlgForm";
  dlg.className = "ag-dlg ag-dlg-form";
  dlg.innerHTML = `
    <form method="dialog" id="agFrm">
      <div class="m-head"><h2 style="margin:0" id="agFrmTitle">Novo compromisso</h2></div>
      <div class="m-body">
        <div class="full">
          <label class="f" for="ag_titulo">Assunto</label>
          <input id="ag_titulo" maxlength="200" required placeholder="Ex.: Alinhamento de planejamento">
        </div>
        <div>
          <label class="f" for="ag_tipo">Categoria</label>
          <select id="ag_tipo"></select>
        </div>
        <div>
          <label class="f" for="ag_cli">Cliente (opcional)</label>
          <input id="ag_cli" list="agClientesList" placeholder="Selecione ou digite">
          <datalist id="agClientesList"></datalist>
        </div>
        <div>
          <label class="f" for="ag_data">Data</label>
          <input id="ag_data" type="date" required>
        </div>
        <div class="row" style="gap:10px;flex-wrap:nowrap">
          <div style="flex:1"><label class="f" for="ag_ini">Início</label><input id="ag_ini" type="time" required style="width:100%"></div>
          <div style="flex:1"><label class="f" for="ag_fim">Fim</label><input id="ag_fim" type="time" required style="width:100%"></div>
        </div>
        <div class="full">
          <label class="f">Participantes</label>
          <input type="search" id="ag_partBusca" class="ag-form-parts-search" placeholder="Filtrar pessoas da equipe…">
          <div class="ag-form-parts-grid" id="ag_partGrid"></div>
          <div class="row" style="gap:6px;margin-top:8px">
            <input id="ag_partExtra" placeholder="Adicionar convidado externo…" style="flex:1">
            <button type="button" class="btn small" id="ag_partAdd">+ Incluir</button>
          </div>
        </div>
        <div class="full" id="ag_conflictWrap" hidden></div>
        <div class="full">
          <label class="f" for="ag_local">Local ou link da reunião</label>
          <input id="ag_local" maxlength="500" placeholder="Ex.: link do Meet, sala online, sala da Quinze ou endereço do cliente">
          <div class="ag-link-acts">
            <button type="button" class="btn small" id="ag_btnMeet" title="Abre o Google Meet para criar uma sala nova">🎥 Criar no Google Meet</button>
            <button type="button" class="btn small" id="ag_btnAutoLink" title="Gera automaticamente uma sala de vídeo online">⚡ Gerar link online automático</button>
            <button type="button" class="btn small" id="ag_btnPaste" title="Colar link da área de transferência">📋 Colar link</button>
            <a class="btn small primary" id="ag_btnOpenLink" href="#" target="_blank" rel="noopener" hidden style="text-decoration:none">🔗 Abrir reunião online</a>
            <button type="button" class="btn small" id="ag_btnCopyLink" hidden>Copiar link</button>
          </div>
        </div>
        <div class="full">
          <label class="f" for="ag_obs">Observações</label>
          <textarea id="ag_obs" rows="2" maxlength="3000"></textarea>
        </div>
        <div class="full hint" id="ag_err" style="color:var(--danger);font-weight:600"></div>
      </div>
      <div class="m-foot">
        <button type="button" class="btn danger left" id="agDel" hidden>Excluir compromisso</button>
        <button type="button" class="btn" id="agCancel">Cancelar</button>
        <button type="submit" class="btn primary" id="agSave">Salvar compromisso</button>
      </div>
    </form>
  `;
  document.body.appendChild(dlg);
  agBindModalForm(dlg);
  return dlg;
}

let agFormExtras = [];
let agFormSelecionados = new Set();

function agChaveItem(p) {
  return p.usuarioLogin ? `u:${p.usuarioLogin.toLowerCase()}` : `n:${agNorm(p.nomeExibicao)}`;
}

function agColetarParticipantesForm() {
  const usuarios = agState.base?.usuarios || [];
  const lista = [];
  for (const u of usuarios) {
    if (agFormSelecionados.has(`u:${u.login.toLowerCase()}`)) {
      lista.push({ usuarioLogin: u.login, nomeExibicao: u.nome });
    }
  }
  for (const ext of agFormExtras) {
    if (agFormSelecionados.has(`n:${agNorm(ext)}`)) {
      lista.push({ usuarioLogin: null, nomeExibicao: ext });
    }
  }
  const extraInput = (document.getElementById("ag_partExtra")?.value || "").trim();
  if (extraInput && !lista.some(p => agNorm(p.nomeExibicao) === agNorm(extraInput))) {
    lista.push({ usuarioLogin: null, nomeExibicao: extraInput });
  }
  return lista;
}

function agRenderParticipantesForm() {
  const grid = document.getElementById("ag_partGrid");
  if (!grid) return;
  const filtro = agNorm(document.getElementById("ag_partBusca")?.value || "");
  const usuarios = agState.base?.usuarios || [];

  const itens = [
    ...usuarios.map(u => ({
      chave: `u:${u.login.toLowerCase()}`,
      usuarioLogin: u.login,
      nomeExibicao: u.nome,
      avatar: u.avatar,
      externo: false,
    })),
    ...agFormExtras.map(nome => ({
      chave: `n:${agNorm(nome)}`,
      usuarioLogin: null,
      nomeExibicao: nome,
      avatar: null,
      externo: true,
    })),
  ].filter(it => !filtro || agNorm(it.nomeExibicao).includes(filtro) || agNorm(it.usuarioLogin || "").includes(filtro));

  grid.innerHTML = itens.map(it => {
    const on = agFormSelecionados.has(it.chave);
    return `<label class="ag-pick-chip${on ? " is-on" : ""}">
      <input type="checkbox" data-ag-pick="${agEsc(it.chave)}"${on ? " checked" : ""}>
      ${agAvatarHtml(it)}
      <span>${agEsc(it.nomeExibicao)}${it.externo ? " <small>(externo)</small>" : ""}</span>
    </label>`;
  }).join("") || `<span class="muted" style="font-size:12.5px">Nenhuma pessoa encontrada.</span>`;
}

function agRenderConflitosBox(conflitos) {
  const wrap = document.getElementById("ag_conflictWrap");
  if (!wrap) return;
  if (!conflitos || !conflitos.length) {
    wrap.hidden = true;
    wrap.innerHTML = "";
    return;
  }
  wrap.hidden = false;
  wrap.innerHTML = `
    <div class="ag-conflict-box">
      <b>⚠️ Conflito de horário detectado (você ainda pode salvar):</b>
      <ul>
        ${conflitos.map(c => `<li><b>${agEsc(c.participante.nomeExibicao)}</b> já tem “${agEsc(c.evento.titulo)}” das ${agEsc(c.evento.horaInicio)} às ${agEsc(c.evento.horaFim)}${c.evento.clienteNome ? ` (${agEsc(c.evento.clienteNome)})` : ""}.</li>`).join("")}
      </ul>
    </div>
  `;
}

function agAgendarChecagemConflitos() {
  clearTimeout(agState.conflitoTimer);
  const dataDia = document.getElementById("ag_data")?.value || "";
  const horaInicio = document.getElementById("ag_ini")?.value || "";
  const horaFim = document.getElementById("ag_fim")?.value || "";
  const participantes = agColetarParticipantesForm();
  const id = agState.editingEvent?.id || "";

  const locais = agDetectarConflitosLocais({ id, dataDia, horaInicio, horaFim, participantes });
  agRenderConflitosBox(locais);

  // Se a data está fora do período já carregado no calendário, consulta no servidor
  const foraDoCache = !agState.periodo.de || dataDia < agState.periodo.de || dataDia > agState.periodo.ate;
  if (!foraDoCache || !dataDia || !agParseHora(horaInicio) || !agParseHora(horaFim) || horaFim <= horaInicio || !participantes.length) return;

  agState.conflitoTimer = setTimeout(async () => {
    try {
      const res = await agApi("conflitos", { id, dataDia, horaInicio, horaFim, participantes });
      agRenderConflitosBox(res.conflitos || []);
    } catch {}
  }, 260);
}

function agSyncLinkBtnsForm() {
  const url = agUrlDe(document.getElementById("ag_local")?.value);
  const openBtn = document.getElementById("ag_btnOpenLink");
  const copyBtn = document.getElementById("ag_btnCopyLink");
  if (openBtn) { openBtn.hidden = !url; openBtn.href = url || "#"; }
  if (copyBtn) copyBtn.hidden = !url;
}

function agIncluirConvidadoExterno() {
  const inp = document.getElementById("ag_partExtra");
  if (!inp) return;
  const nome = inp.value.trim();
  if (!nome) { inp.focus(); return; }
  const norm = agNorm(nome);
  const userMatch = (agState.base?.usuarios || []).find(u => agNorm(u.nome) === norm || u.login.toLowerCase() === norm);
  if (userMatch) {
    agFormSelecionados.add(`u:${userMatch.login.toLowerCase()}`);
  } else {
    if (!agFormExtras.some(x => agNorm(x) === norm)) agFormExtras.push(nome);
    agFormSelecionados.add(`n:${norm}`);
  }
  inp.value = "";
  agRenderParticipantesForm();
  agAgendarChecagemConflitos();
}

function agBindModalForm(dlg) {
  dlg.querySelector("#ag_partBusca").addEventListener("input", agRenderParticipantesForm);
  dlg.querySelector("#ag_partGrid").addEventListener("change", ev => {
    const chk = ev.target.closest("[data-ag-pick]");
    if (!chk) return;
    const ch = chk.dataset.agPick;
    if (chk.checked) agFormSelecionados.add(ch);
    else agFormSelecionados.delete(ch);
    chk.closest(".ag-pick-chip")?.classList.toggle("is-on", chk.checked);
    agAgendarChecagemConflitos();
  });
  dlg.querySelector("#ag_partAdd").addEventListener("click", agIncluirConvidadoExterno);
  dlg.querySelector("#ag_partExtra").addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); agIncluirConvidadoExterno(); }
  });
  ["#ag_data", "#ag_ini", "#ag_fim"].forEach(s => dlg.querySelector(s).addEventListener("change", agAgendarChecagemConflitos));
  dlg.querySelector("#ag_local").addEventListener("input", agSyncLinkBtnsForm);

  dlg.querySelector("#ag_btnMeet").addEventListener("click", () => {
    window.open("https://meet.google.com/new", "_blank", "noopener");
    dlg.querySelector("#ag_local").focus();
    agState.ctx.toast("Sala do Google Meet aberta! Copie o link lá e clique em 'Colar link'.");
  });
  dlg.querySelector("#ag_btnAutoLink").addEventListener("click", async () => {
    const baseTxt = (dlg.querySelector("#ag_titulo").value.trim() || dlg.querySelector("#ag_cli").value.trim() || "Reuniao")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28) || "Reuniao";
    const cod = Math.random().toString(36).slice(2, 7);
    const url = `https://meet.jit.si/Quinze-${baseTxt}-${cod}`;
    dlg.querySelector("#ag_local").value = url;
    agSyncLinkBtnsForm();
    const copiado = await agCopiar(url);
    agState.ctx.toast(copiado ? "Sala online criada e link copiado!" : "Sala online criada no campo de link!");
  });
  dlg.querySelector("#ag_btnPaste").addEventListener("click", async () => {
    try {
      const txt = (await navigator.clipboard.readText()).trim();
      if (!txt) { agState.ctx.toast("A área de transferência está vazia."); return; }
      dlg.querySelector("#ag_local").value = txt;
      agSyncLinkBtnsForm();
      agState.ctx.toast("Link colado!");
    } catch {
      dlg.querySelector("#ag_local").focus();
      agState.ctx.toast("Pressione Ctrl+V no campo para colar o link.");
    }
  });
  dlg.querySelector("#ag_btnCopyLink").addEventListener("click", async () => {
    const url = agUrlDe(dlg.querySelector("#ag_local").value) || dlg.querySelector("#ag_local").value.trim();
    if (!url) return;
    const copiado = await agCopiar(url);
    agState.ctx.toast(copiado ? "Link da reunião copiado!" : "Não foi possível copiar automaticamente.");
  });

  dlg.querySelector("#agCancel").addEventListener("click", () => dlg.close());

  dlg.querySelector("#agDel").addEventListener("click", async ev => {
    const btn = ev.currentTarget;
    if (!QZ.ui.armarConfirmacao(btn, { rotulo: "Confirmar exclusão" })) return;
    const alvo = agState.editingEvent;
    if (!alvo) return;
    btn.disabled = true;
    try {
      await agApi("evento.excluir", { id: alvo.id });
      agState.eventos = agState.eventos.filter(x => x.id !== alvo.id);
      agState.cal?.getEventSourceById("manual")?.refetch();
      agSyncSlotBounds();
      agAtualizarResumo();
      dlg.close();
      agState.ctx.toast("Compromisso excluído");
    } catch (err) {
      dlg.querySelector("#ag_err").textContent = err.message || "Erro ao excluir.";
    } finally {
      btn.disabled = false;
    }
  });

  dlg.querySelector("#agFrm").addEventListener("submit", async ev => {
    ev.preventDefault();
    const errEl = dlg.querySelector("#ag_err");
    errEl.textContent = "";
    const participantes = agColetarParticipantesForm();
    const clienteNome = dlg.querySelector("#ag_cli").value.trim();
    const cliMatch = (agState.base?.clientes || []).find(c => agNorm(c.nome) === agNorm(clienteNome));

    const payload = {
      id: agState.editingEvent?.id || undefined,
      titulo: dlg.querySelector("#ag_titulo").value.trim(),
      tipo: dlg.querySelector("#ag_tipo").value,
      clienteId: cliMatch ? cliMatch.id : (agState.editingEvent?.clienteNome === clienteNome ? agState.editingEvent?.clienteId : ""),
      clienteNome,
      dataDia: dlg.querySelector("#ag_data").value,
      horaInicio: dlg.querySelector("#ag_ini").value,
      horaFim: dlg.querySelector("#ag_fim").value,
      participantes,
      local: dlg.querySelector("#ag_local").value.trim(),
      obs: dlg.querySelector("#ag_obs").value.trim(),
    };

    const saveBtn = dlg.querySelector("#agSave");
    saveBtn.disabled = true;
    try {
      const res = await agApi("evento.salvar", payload);
      if (res.evento) {
        const idx = agState.eventos.findIndex(x => x.id === res.evento.id);
        if (idx >= 0) agState.eventos[idx] = res.evento;
        else agState.eventos.push(res.evento);
      }
      agState.cal?.getEventSourceById("manual")?.refetch();
      agSyncSlotBounds();
      agAtualizarResumo();
      dlg.close();
      const nConf = (res.conflitos || []).length;
      const baseMsg = agState.editingEvent ? "Compromisso atualizado" : "Compromisso marcado";
      agState.ctx.toast(nConf ? `${baseMsg} (${nConf} conflito${nConf > 1 ? "s" : ""} de horário)` : baseMsg);
    } catch (err) {
      errEl.textContent = err.message || "Não foi possível salvar.";
    } finally {
      saveBtn.disabled = false;
    }
  });
}

function agAbrirModalEvento(ev = null, start = null, end = null) {
  const dlg = agGarantirModalForm();
  agState.editingEvent = ev || null;

  const selTipo = dlg.querySelector("#ag_tipo");
  selTipo.innerHTML = (agState.base?.tipos || [])
    .map(t => `<option value="${agEsc(t.id)}">${agEsc(t.nome)}</option>`).join("");
  selTipo.value = ev?.tipo || "reuniao_cliente";

  const dl = dlg.querySelector("#agClientesList");
  dl.innerHTML = (agState.base?.clientes || []).map(c => `<option value="${agEsc(c.nome)}">`).join("");

  agFormSelecionados = new Set();
  agFormExtras = [];
  if (ev) {
    for (const p of ev.participantes || []) {
      const ch = agChaveItem(p);
      agFormSelecionados.add(ch);
      if (!p.usuarioLogin && p.nomeExibicao) agFormExtras.push(p.nomeExibicao);
    }
  } else {
    const padrao = agState.filtro.participante || agState.base?.usuario?.login || "";
    if (padrao) agFormSelecionados.add(`u:${padrao.toLowerCase()}`);
  }

  dlg.querySelector("#ag_partBusca").value = "";
  dlg.querySelector("#ag_partExtra").value = "";
  agRenderParticipantesForm();

  let dataDia, horaIni, horaFim;
  if (ev) {
    dataDia = ev.dataDia;
    horaIni = ev.horaInicio;
    horaFim = ev.horaFim;
  } else {
    const s = start || (() => {
      const d = new Date();
      d.setMinutes(0, 0, 0);
      d.setHours(Math.min(22, Math.max(AG_SLOT_MIN_PADRAO, d.getHours() + 1)));
      return d;
    })();
    const en = end && end - s > 0 && end - s < 24 * 3600e3 ? end : new Date(s.getTime() + 60 * 60000);
    dataDia = agIsoLocal(s);
    horaIni = agHoraDe(s);
    horaFim = agNormalizarFim(s, en).fimHora;
  }

  dlg.querySelector("#agFrmTitle").textContent = ev ? "Editar compromisso" : "Novo compromisso";
  dlg.querySelector("#ag_titulo").value = ev?.titulo || "";
  dlg.querySelector("#ag_cli").value = ev?.clienteNome || "";
  dlg.querySelector("#ag_data").value = dataDia;
  dlg.querySelector("#ag_ini").value = horaIni;
  dlg.querySelector("#ag_fim").value = horaFim;
  dlg.querySelector("#ag_local").value = ev?.local || "";
  dlg.querySelector("#ag_obs").value = ev?.obs || "";
  dlg.querySelector("#ag_err").textContent = "";

  const delBtn = dlg.querySelector("#agDel");
  delBtn.hidden = !(ev && ev.podeEditar);
  delBtn.dataset.qzArm = "";
  delBtn.textContent = "Excluir compromisso";

  agSyncLinkBtnsForm();
  agAgendarChecagemConflitos();
  dlg.showModal();
  setTimeout(() => dlg.querySelector("#ag_titulo").focus(), 30);
}
