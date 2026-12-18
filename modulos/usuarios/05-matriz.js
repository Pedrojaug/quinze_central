  // ======================================================================
  // SUB-ABA 2: MATRIZ DE PERFIS E PERMISSÕES (EDITÁVEL POR CARGO)
  // ======================================================================
  function renderMatrizPerfis() {
    if (!S.matrizDraft) inicializarMatrizDraft();
    const grupos = agruparEscolhas();
    const temMudancas = matrizTemMudancas();
    const perfisAlteradosDraft = S.perfisEditaveis.filter(p => !listasIguais(S.matrizDraft[p] || [], S.funcoes[p] || []));
    const totalImpactados = S.users.filter(u => u.ativo && perfisAlteradosDraft.includes(u.funcao)).length;

    const cards = S.perfisEditaveis.map(perfil => {
      const selSet = new Set(S.matrizDraft[perfil] || []);
      const padraoSet = new Set(S.funcoesPadrao[perfil] || []);
      const qtdAtivos = S.users.filter(u => u.ativo && u.funcao === perfil).length;
      const difereSalvo = !listasIguais(S.matrizDraft[perfil] || [], S.funcoes[perfil] || []);
      const diferePadrao = perfilFoiAlteradoDoPadrao(perfil, S.matrizDraft);

      return `<div class="usrm-mat-card${difereSalvo ? " changed" : ""}" data-mat-perfil="${esc(perfil)}">
        <div class="usrm-mat-head">
          <div>
            <h3>
              <span class="usrm-role ${perfilTagClasse(perfil)}">${esc(perfilLabel(perfil))}</span>
              ${difereSalvo ? `<span class="usrm-exc-tag plus">Não salvo</span>` : (diferePadrao ? `<span class="usrm-cnt">Customizado</span>` : "")}
            </h3>
            <div class="usrm-mat-meta">
              <b>${qtdAtivos}</b> ${qtdAtivos === 1 ? "usuário ativo" : "usuários ativos"} · <b>${selSet.size}</b> ${selSet.size === 1 ? "aba liberada" : "abas liberadas"}
            </div>
          </div>
          ${diferePadrao ? `<button type="button" class="btn small" data-mat-restaurar="${esc(perfil)}" title="Voltar às abas padrão originais deste cargo">Restaurar padrão</button>` : ""}
        </div>

        <div class="usrm-hint">${esc(PERFIL_DESC[perfil] || "")}</div>

        <div class="usrm-perm-grid">
          ${grupos.map(g => {
            const qtd = g.itens.filter(it => selSet.has(it.id)).length;
            return `<div class="usrm-mod-card">
              <div class="usrm-mod-head">
                <span class="usrm-mod-title">${esc(g.nome)} <span class="usrm-cnt">${qtd}/${g.itens.length}</span></span>
                <div class="usrm-mod-acts">
                  <button type="button" class="usrm-link-btn" data-mat-mod-all="${esc(perfil)}|${esc(g.id)}">Todos</button>
                  <button type="button" class="usrm-link-btn" data-mat-mod-none="${esc(perfil)}|${esc(g.id)}">Nenhum</button>
                </div>
              </div>
              <div class="usrm-pills">
                ${g.itens.map(it => {
                  const on = selSet.has(it.id);
                  const noPadrao = padraoSet.has(it.id);
                  let cls = on ? "on" : "";
                  let tag = "";
                  if (on && !noPadrao) { cls = "extra"; tag = `<span class="usrm-pill-tag">+</span>`; }
                  else if (!on && noPadrao) { cls = "bloq"; tag = `<span class="usrm-pill-tag">−</span>`; }
                  return `<label class="usrm-pill ${cls}">
                    <input type="checkbox" data-mat-tab="${esc(perfil)}|${esc(it.id)}"${on ? " checked" : ""}>
                    <span>${esc(it.nome)}</span>
                    ${tag}
                  </label>`;
                }).join("")}
              </div>
            </div>`;
          }).join("")}
        </div>
      </div>`;
    }).join("");

    return `
      <div class="usrm-info-box blue">
        <b>Como funciona a Matriz de Perfis:</b> ajuste abaixo quais abas cada cargo acessa por padrão. Ao salvar, a mudança passa a valer imediatamente para todos os usuários daquele cargo — preservando qualquer exceção individual configurada no perfil de cada pessoa.
      </div>

      <div class="usrm-mat-fixed">
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
            <span class="usrm-role mestre">Mestre</span>
            <span class="usrm-role gestao">Gestão</span>
            <b style="font-size:14px">Acesso total garantido</b>
          </div>
          <div class="usrm-hint">Mestre e Gestão mantêm acesso integral a todos os módulos (incluindo Administrativo e Financeiro) para evitar bloqueio acidental da administração.</div>
        </div>
        <span class="usrm-aba-cnt">${S.users.filter(u => u.ativo && ["mestre", "gestao"].includes(u.funcao)).length} ativos</span>
      </div>

      <div class="usrm-mat-grid">${cards}</div>

      ${temMudancas ? `
        <div class="usrm-mat-bar">
          <div>
            <b>${perfisAlteradosDraft.length} ${perfisAlteradosDraft.length === 1 ? "cargo alterado" : "cargos alterados"}</b>
            <span class="usrm-hint"> · Impacta <b>${totalImpactados}</b> ${totalImpactados === 1 ? "usuário ativo" : "usuários ativos"} imediatamente ao salvar.</span>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn" data-mat-descartar${S.matrizSalvando ? " disabled" : ""}>Descartar</button>
            <button type="button" class="btn primary" data-mat-salvar${S.matrizSalvando ? " disabled" : ""}>${S.matrizSalvando ? "Salvando…" : "Salvar matriz de perfis"}</button>
          </div>
        </div>
      ` : ""}
    `;
  }

  async function salvarMatrizPerfis() {
    if (S.matrizSalvando || !S.matrizDraft) return;
    for (const p of S.perfisEditaveis) {
      if (!(S.matrizDraft[p] || []).length) {
        S.ctx?.toast?.(`O perfil ${perfilLabel(p)} precisa ter pelo menos uma aba liberada.`);
        return;
      }
    }
    S.matrizSalvando = true;
    renderModuloUsuarios();
    try {
      await usrApi("POST", { acao: "salvar_perfis", perfis: S.matrizDraft });
      S.ctx?.toast?.("Permissões dos perfis salvas e aplicadas!");
      await carregarDadosUsuarios({ silencioso: true });
    } catch (e) {
      S.ctx?.toast?.(e.message || "Erro ao salvar permissões.");
    } finally {
      S.matrizSalvando = false;
      renderModuloUsuarios();
    }
  }

  async function restaurarPerfilNoServidor(perfil) {
    S.matrizSalvando = true;
    renderModuloUsuarios();
    try {
      await usrApi("POST", { acao: "restaurar_perfil", perfil });
      S.ctx?.toast?.(`${perfilLabel(perfil)} restaurado para o padrão.`);
      await carregarDadosUsuarios({ silencioso: true });
    } catch (e) {
      S.ctx?.toast?.(e.message || "Erro ao restaurar padrão.");
    } finally {
      S.matrizSalvando = false;
      renderModuloUsuarios();
    }
  }
