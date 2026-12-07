// Cadastro único de clientes (Task #24) — 03-lista.js: barra lateral de busca, filtros e seleção.
function ccFiltrarLista(st) {
  const todos = st.dados?.clientes || [];
  const q = String(st.busca || "").trim().toLowerCase();
  return todos.filter(c => {
    if (st.filtroStatus === "ativo" && c.status !== "ativo") return false;
    if (st.filtroStatus === "inativo" && c.status !== "inativo") return false;
    if (st.filtroExtra === "cad_incompleto" && c.completudeCadastro?.status === "completo") return false;
    if (st.filtroExtra === "sem_briefing" && c.temBriefing) return false;
    if (st.filtroExtra === "sem_contrato" && c.resumoContratos?.temVigente) return false;
    if (q) {
      const alvo = `${c.nome} ${c.nomeFantasia} ${c.razaoSocial} ${c.documento} ${c.cidade} ${c.atendimentoNome}`.toLowerCase();
      if (!alvo.includes(q)) return false;
    }
    return true;
  });
}

function ccRenderLista(st) {
  const el = st.el;
  const d = st.dados;
  if (!el || !d) return;

  const todos = d.clientes || [];
  const ativos = todos.filter(c => c.status === "ativo").length;
  const comBriefing = todos.filter(c => c.temBriefing).length;
  const resumo = el.querySelector("[data-cc='resumo-top']");
  if (resumo) {
    resumo.textContent = `${ativos} ativo${ativos === 1 ? "" : "s"} · ${comBriefing} com briefing`;
  }

  const novoBtn = el.querySelector("[data-cc='novo']");
  if (novoBtn) novoBtn.hidden = !d.permissoes?.podeEditar;
  const syncBtn = el.querySelector("[data-cc='sync']");
  if (syncBtn) syncBtn.hidden = !d.permissoes?.podeEditar;

  const optSemContrato = el.querySelector("[data-cc='f-extra'] option[value='sem_contrato']");
  if (optSemContrato) optSemContrato.hidden = !d.permissoes?.podeVerComercial;

  const filtrados = ccFiltrarLista(st);
  const box = el.querySelector("[data-cc='lista']");
  if (!box) return;

  if (!filtrados.length) {
    box.innerHTML = ccUi.vazio("Nenhum cliente encontrado neste filtro.");
    return;
  }

  box.innerHTML = filtrados.map(c => {
    const pctCad = c.completudeCadastro?.percentual || 0;
    const pctBri = c.completudeBriefing?.percentual || 0;
    const corCad = pctCad === 100 ? "var(--green)" : "var(--blue)";
    const corBri = pctBri === 100 ? "var(--green)" : pctBri > 0 ? "var(--purple)" : "transparent";
    const sel = !st.modoNovo && c.id === st.selId;

    return `<button type="button" class="cc-cbtn${sel ? " sel" : ""}${c.status === "inativo" ? " inativo" : ""}" data-cc-sel="${esc(c.id)}">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
        <b style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.nome)}</b>
        ${c.status === "inativo" ? `<span class="qz-badge qz-badge-neutro">Inativo</span>` : ccBadgeCompletude(c.completudeCadastro, "Novo")}
      </div>
      <div class="cc-cmeta">
        <span>${esc(c.atendimentoNome || "Sem atendimento")}${c.cidade ? ` · ${esc(c.cidade)}` : ""}</span>
        ${d.permissoes?.podeVerComercial ? `<span>${c.resumoContratos?.temVigente ? "📄 Contrato ok" : "⚠️ Sem contrato"}</span>` : ""}
      </div>
      <div class="cc-bars">
        <div class="cc-bar-wrap">
          <span>Cadastro ${pctCad}%</span>
          <div class="cc-bar"><i style="width:${pctCad}%;background:${corCad}"></i></div>
        </div>
        <div class="cc-bar-wrap">
          <span>Briefing ${c.completudeBriefing?.preenchidas || 0}/${c.completudeBriefing?.total || 9}</span>
          <div class="cc-bar"><i style="width:${pctBri}%;background:${corBri}"></i></div>
        </div>
      </div>
    </button>`;
  }).join("");
}
