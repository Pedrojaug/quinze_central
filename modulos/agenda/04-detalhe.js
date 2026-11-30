// Cartão/modal de visualização rápida de um compromisso ao clicar no calendário.
function agGarantirModalDetalhe() {
  let dlg = document.getElementById("agDlgDetalhe");
  if (dlg) return dlg;
  dlg = document.createElement("dialog");
  dlg.id = "agDlgDetalhe";
  dlg.className = "ag-dlg ag-dlg-detalhe";
  dlg.addEventListener("click", ev => { if (ev.target === dlg) dlg.close(); });
  document.body.appendChild(dlg);
  return dlg;
}

function agAbrirDetalhe(ev) {
  const dlg = agGarantirModalDetalhe();
  const cor = ev.cor || agTipoInfo(ev.tipo).cor;
  const tipoNome = ev.tipoNome || agTipoInfo(ev.tipo).nome;
  const parts = ev.participantes || [];

  const autoria = ev.criadoPor
    ? `Criado por <b>${agEsc(ev.criadoPor.nome)}</b>${ev.criadoEm ? ` em ${agEsc(agBrHora(ev.criadoEm))}` : ""}` +
      (ev.atualizadoPor && (ev.atualizadoPor.login !== ev.criadoPor.login || (ev.atualizadoEm && ev.atualizadoEm !== ev.criadoEm))
        ? ` · Atualizado por <b>${agEsc(ev.atualizadoPor.nome)}</b>${ev.atualizadoEm ? ` em ${agEsc(agBrHora(ev.atualizadoEm))}` : ""}`
        : "")
    : "Compromisso migrado da agenda anterior (editável por gestão e coordenação).";

  dlg.innerHTML = `
    <div class="ag-det-bar" style="background:${agEsc(cor)}"></div>
    <div class="ag-det-head">
      <div>
        <span class="ag-det-badge" style="background:${agEsc(cor)}">${agEsc(tipoNome)}</span>
        <h3>${agEsc(ev.titulo)}</h3>
      </div>
      <button type="button" class="ag-det-close" data-ag-det-close aria-label="Fechar">×</button>
    </div>
    <div class="ag-det-body">
      <div class="ag-det-meta">
        <div class="ag-det-item">
          <small>Data e horário</small>
          <b>${agEsc(agFmtDataLonga(ev.dataDia))} · ${agEsc(ev.horaInicio)} – ${agEsc(ev.horaFim)}</b>
        </div>
        ${ev.clienteNome ? `<div class="ag-det-item"><small>Cliente</small><b>${agEsc(ev.clienteNome)}</b></div>` : ""}
        ${ev.local && !ev.urlOnline ? `<div class="ag-det-item"><small>Local</small><b>${agEsc(ev.local)}</b></div>` : ""}
      </div>

      ${ev.urlOnline ? `
        <div class="ag-det-cta">
          <div style="min-width:0">
            <div style="display:inline-flex;align-items:center;gap:6px;font-weight:700;font-size:13.5px;color:var(--blue-dk)"><span style="display:inline-flex;width:15px;height:15px">${AG_ICONS.video}</span>Reunião online</div>
            <div class="ag-det-cta-url" title="${agEsc(ev.urlOnline)}">${agEsc(ev.urlOnline)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn small" data-ag-det-copy>Copiar link</button>
            <a class="btn small primary" href="${agEsc(ev.urlOnline)}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center;gap:5px"><span style="display:inline-flex;width:13px;height:13px">${AG_ICONS.external}</span>Entrar na reunião</a>
          </div>
        </div>
      ` : ""}

      <div>
        <small style="display:block;font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:6px;text-transform:uppercase;letter-spacing:.03em">Participantes (${parts.length})</small>
        <div class="ag-det-parts">
          ${parts.length ? parts.map(p => `
            <span class="ag-part-chip">
              ${agAvatarHtml(p)}
              <span>${agEsc(p.nomeExibicao)}</span>
              ${p.usuarioLogin ? "" : "<small>(externo)</small>"}
            </span>
          `).join("") : `<span class="muted" style="font-size:13px">Sem participantes informados.</span>`}
        </div>
      </div>

      ${ev.obs ? `
        <div>
          <small style="display:block;font-size:12px;font-weight:600;color:var(--ink2);margin-bottom:6px;text-transform:uppercase;letter-spacing:.03em">Observações</small>
          <div class="ag-det-obs">${agEsc(ev.obs)}</div>
        </div>
      ` : ""}

      <div class="ag-det-auth">${autoria}</div>
    </div>
    <div class="ag-det-foot">
      <button type="button" class="btn" data-ag-det-close>Fechar</button>
      ${ev.podeEditar ? `<button type="button" class="ag-btn-ico primary" data-ag-det-edit>${AG_ICONS.edit}<span>Editar compromisso</span></button>` : ""}
    </div>
  `;

  dlg.querySelectorAll("[data-ag-det-close]").forEach(b => b.addEventListener("click", () => dlg.close()));
  dlg.querySelector("[data-ag-det-copy]")?.addEventListener("click", async () => {
    const ok = await agCopiar(ev.urlOnline);
    agState.ctx.toast(ok ? "Link da reunião copiado!" : "Não foi possível copiar o link.");
  });
  dlg.querySelector("[data-ag-det-edit]")?.addEventListener("click", () => {
    dlg.close();
    agAbrirModalEvento(ev);
  });

  dlg.showModal();
}
