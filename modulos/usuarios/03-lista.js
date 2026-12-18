  // ======================================================================
  // SUB-ABA 1: LISTA DE USUÁRIOS (KPIS, BUSCA, FILTROS E TABELA COMPACTA)
  // ======================================================================
  function filtrarUsuarios() {
    const q = normTexto(S.busca);
    return (S.users || []).filter(u => {
      if (S.filtroStatus === "ativos" && !u.ativo) return false;
      if (S.filtroStatus === "bloqueados" && u.ativo) return false;
      if (S.filtroPerfil && u.funcao !== S.filtroPerfil) return false;
      if (q) {
        const alvo = normTexto([u.nome, u.login, u.pessoaNome, perfilLabel(u.funcao)].join(" "));
        if (!q.split(/\s+/).every(tok => alvo.includes(tok))) return false;
      }
      return true;
    });
  }

  function renderListaUsuarios() {
    const ativos = S.users.filter(u => u.ativo).length;
    const bloqueados = S.users.filter(u => !u.ativo).length;
    const comExcecoes = S.users.filter(u => contarExcecoesUsuario(u).total > 0 || u.funcao === "personalizado").length;
    const perfisCustom = S.perfisEditaveis.filter(p => perfilFoiAlteradoDoPadrao(p)).length;
    const filtrados = filtrarUsuarios();
    const souMestre = S.ctx?.me?.funcao === "mestre";

    const opcoesPerfil = Object.entries(S.perfis || {})
      .map(([k, l]) => `<option value="${esc(k)}"${S.filtroPerfil === k ? " selected" : ""}>${esc(l)}</option>`)
      .join("");

    const linhas = filtrados.map(u => {
      const m = u.funcao === "mestre";
      const travado = m && !souMestre;
      const exc = contarExcecoesUsuario(u);
      const qtdAbas = (u.abasEfetivas || []).length;
      const authTxt = u.auth === "senha"
        ? (u.senhaTemporaria ? "Senha temporária" : "Senha própria")
        : "E-mail Locaweb";
      const vincHtml = u.pessoaNome
        ? `<span class="usrm-chip-vinc" title="Vinculado ao cadastro de Pessoal">${esc(u.pessoaNome)}${u.pessoaAtiva === false ? " (desligada)" : ""}</span>`
        : "";

      const acessoHtml = m || u.funcao === "gestao"
        ? `<span class="usrm-aba-cnt">Acesso total</span>`
        : `<div class="usrm-acesso-resumo">
            <span class="usrm-aba-cnt">${qtdAbas} ${qtdAbas === 1 ? "aba" : "abas"}</span>
            ${exc.extras ? `<span class="usrm-exc-tag plus" title="Abas extras liberadas além do cargo">+${exc.extras} extra${exc.extras > 1 ? "s" : ""}</span>` : ""}
            ${exc.bloqueadas ? `<span class="usrm-exc-tag minus" title="Abas do cargo removidas para esta pessoa">−${exc.bloqueadas}</span>` : ""}
          </div>`;

      return `<tr class="${u.ativo ? "" : "inativo"}" data-usrm-row="${esc(u.login)}">
        <td>
          <div class="usrm-person">
            ${avatarHtml(u, "md")}
            <div class="usrm-person-txt">
              <div class="usrm-person-name">
                <span>${esc(u.nome || u.login)}</span>
                ${vincHtml}
              </div>
              <div class="usrm-person-sub">
                <span>${esc(u.login)}</span>
                <span>·</span>
                <span class="usrm-chip-auth">${esc(authTxt)}</span>
              </div>
            </div>
          </div>
        </td>
        <td><span class="usrm-role ${perfilTagClasse(u.funcao)}">${esc(perfilLabel(u.funcao))}</span></td>
        <td>${acessoHtml}</td>
        <td><span class="usrm-st ${u.ativo ? "on" : "off"}">${u.ativo ? "Ativo" : "Bloqueado"}</span></td>
        <td class="muted" style="font-size:13px;white-space:nowrap;font-variant-numeric:tabular-nums">${esc(fmtDataHora(u.ultimo_acesso))}</td>
        <td style="text-align:right;white-space:nowrap">
          <button type="button" class="btn small${travado ? "" : " primary"}" data-usrm-gerenciar="${esc(u.login)}">${travado ? "Visualizar" : "Gerenciar"}</button>
        </td>
      </tr>`;
    }).join("");

    return `
      <div class="usrm-kpis">
        <div class="usrm-kpi ok"><b>${ativos}</b><span>Usuários ativos</span></div>
        <div class="usrm-kpi"><b>${bloqueados}</b><span>Bloqueados</span></div>
        <div class="usrm-kpi amber"><b>${comExcecoes}</b><span>Com exceções / personalizado</span></div>
        <div class="usrm-kpi blue"><b>${perfisCustom}</b><span>${perfisCustom === 1 ? "Cargo ajustado no painel" : "Cargos ajustados no painel"}</span></div>
      </div>

      <div class="usrm-toolbar">
        <div class="usrm-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" data-usrm-busca value="${esc(S.busca)}" placeholder="Buscar por nome, login, e-mail ou vínculo…">
        </div>
        <select data-usrm-fperfil aria-label="Filtrar por perfil">
          <option value="">Todos os perfis</option>
          ${opcoesPerfil}
        </select>
        <select data-usrm-fstatus aria-label="Filtrar por situação">
          <option value="ativos"${S.filtroStatus === "ativos" ? " selected" : ""}>Somente ativos</option>
          <option value="todos"${S.filtroStatus === "todos" ? " selected" : ""}>Ativos e bloqueados</option>
          <option value="bloqueados"${S.filtroStatus === "bloqueados" ? " selected" : ""}>Somente bloqueados</option>
        </select>
        <span class="usrm-toolbar-meta">Exibindo <b>${filtrados.length}</b> de ${S.users.length}</span>
      </div>

      <div class="usrm-card-list">
        <table class="usrm-tbl">
          <thead>
            <tr>
              <th>Usuário</th>
              <th>Perfil</th>
              <th>Acessos</th>
              <th>Situação</th>
              <th>Último acesso</th>
              <th style="text-align:right">Ação</th>
            </tr>
          </thead>
          <tbody>
            ${linhas || `<tr><td colspan="6" class="empty">Nenhum usuário encontrado com esses filtros.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }
