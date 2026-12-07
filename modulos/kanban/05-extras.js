// Tarefas > Kanban (Task #9) — 05-extras.js: leitor rápido de Briefing (#23) e gerenciador de formatos da Gestão.
async function kbAbrirBriefingCliente(clienteId, clienteNome) {
  let dlg = document.getElementById("kbBriefDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "kbBriefDlg";
    dlg.className = "kb-dlg";
    document.body.appendChild(dlg);
  }
  dlg.innerHTML = `<div class="kb-dlg-h"><h3>📋 Briefing · ${esc(clienteNome || clienteId)}</h3><button type="button" class="btn small" id="kbBriefX">✕</button></div>
    <div class="kb-dlg-b">${kbUi.carregando("Carregando ficha de briefing…")}</div>`;
  dlg.onclick = ev => { if (ev.target.closest("#kbBriefX")) dlg.close(); };
  dlg.showModal();

  try {
    const r = await kbApi.get("briefing", { clienteId });
    const b = r.briefing;
    const secoes = r.secoes || [];
    const body = dlg.querySelector(".kb-dlg-b");
    if (!b) {
      body.innerHTML = `<div class="note warn">Este cliente ainda não possui ficha de briefing preenchida. <a href="/app?m=atendimento#briefings?cli=${encodeURIComponent(clienteId)}&aba=briefing" style="font-weight:700">Abrir Cadastro / Briefing →</a></div>`;
      return;
    }
    body.innerHTML = `
      <div class="kb-sub">Versão v${b.versaoAtual || 1} · ${b.completude?.preenchidas || 0} de ${b.completude?.total || secoes.length} seções preenchidas · <a href="/app?m=atendimento#briefings?cli=${encodeURIComponent(clienteId)}&aba=briefing">Editar no Cadastro do Cliente ↗</a></div>
      ${secoes.map(s => {
        const val = String(b.secoes?.[s.id] || "").trim();
        return `<div class="kb-brief-sec"><b>${esc(s.rotulo)}</b><p>${val ? esc(val) : `<span class="kb-sub">Não preenchido</span>`}</p></div>`;
      }).join("")}`;
  } catch (e) {
    dlg.querySelector(".kb-dlg-b").innerHTML = kbUi.erroBox(e);
  }
}

function kbAbrirFormatosModal() {
  const d = kbState.dados;
  if (!d?.permissoes?.ehGestao) return;
  let dlg = document.getElementById("kbFmtDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "kbFmtDlg";
    dlg.className = "kb-dlg";
    dlg.style.width = "min(520px, 95vw)";
    document.body.appendChild(dlg);
  }
  const padrao = d.formatosPadrao || ["Post", "Carrossel", "Reels", "Story", "TAG"];
  const extras = (d.formatos || []).filter(f => !padrao.some(p => p.toLowerCase() === f.toLowerCase()));

  dlg.innerHTML = `
    <div class="kb-dlg-h"><h3>⚙️ Formatos de card</h3><button type="button" class="btn small" id="kbFmtX">✕</button></div>
    <div class="kb-dlg-b">
      <div class="kb-sub">Formatos padrão fixos: <b>${esc(padrao.join(", "))}</b></div>
      <div class="kb-fld">
        <label for="kbFmtExtras">Formatos adicionais da agência (um por linha ou separados por vírgula)</label>
        <textarea id="kbFmtExtras" placeholder="Ex.: Outdoor, Folder, E-mail marketing">${esc(extras.join("\n"))}</textarea>
      </div>
      <span id="kbFmtMsg" class="kb-sub"></span>
    </div>
    <div class="kb-dlg-f">
      <button type="button" class="btn" id="kbFmtCancel">Cancelar</button>
      <button type="button" class="btn primary" id="kbFmtSave">Salvar formatos</button>
    </div>`;

  dlg.onclick = async ev => {
    if (ev.target.closest("#kbFmtX") || ev.target.closest("#kbFmtCancel")) { dlg.close(); return; }
    if (ev.target.closest("#kbFmtSave")) {
      const btn = dlg.querySelector("#kbFmtSave");
      const msg = dlg.querySelector("#kbFmtMsg");
      const lista = (dlg.querySelector("#kbFmtExtras")?.value || "").split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      btn.disabled = true;
      msg.textContent = "Salvando…";
      try {
        await kbApi.post("formatos.salvar", { extras: lista });
        kbState.ctx.toast("Formatos atualizados");
        dlg.close();
        await kbCarregar();
      } catch (e) {
        msg.textContent = e.message;
        btn.disabled = false;
      }
    }
  };
  dlg.showModal();
}
