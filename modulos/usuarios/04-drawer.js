  // ======================================================================
  // DRAWER LATERAL: NOVO USUÁRIO E GERENCIAR USUÁRIO + EXCEÇÕES DE PERMISSÃO
  // ======================================================================
  function assinaturaDrawerForm(f) {
    return JSON.stringify({
      login: f.login || "",
      nome: (f.nome || "").trim(),
      pessoaId: f.pessoaId || "",
      funcao: f.funcao || "",
      ativo: !!f.ativo,
      senha: f.senha || "",
      abas: [...new Set(f.abasSelecionadas || [])].sort(),
    });
  }

  function abrirDrawerNovo({ nome = "", funcao = "atendimento" } = {}) {
    const fnValida = S.perfis[funcao] && funcao !== "mestre" ? funcao : "atendimento";
    const abasIniciais = S.perfisEditaveis.includes(fnValida)
      ? [...(S.funcoes[fnValida] || [])]
      : (fnValida === "personalizado" ? ["tarefas", "kanban", "agenda"] : []);
    const form = {
      login: "",
      nome: nome || "",
      pessoaId: "",
      funcao: fnValida,
      ativo: true,
      senha: "",
      abasSelecionadas: abasIniciais,
    };
    S.drawer = {
      modo: "novo",
      login: "",
      aba: "dados",
      form,
      originalSig: assinaturaDrawerForm(form),
      senhaAberta: false,
      senhaNova: "",
      senhaSalvando: false,
      delArm: false,
      salvando: false,
      erro: "",
    };
    renderModuloUsuarios();
    setTimeout(() => S.el?.querySelector("[data-drw-f='nome']")?.focus(), 30);
  }

  function abrirDrawerEditar(login) {
    const u = S.users.find(x => x.login === login);
    if (!u) return;
    const abasSel = u.funcao === "personalizado"
      ? (u.abasEfetivas || u.abas || []).filter(id => S.escolhas.includes(id))
      : S.perfisEditaveis.includes(u.funcao)
        ? (u.abasEfetivas || []).filter(id => S.escolhas.includes(id))
        : [];
    const form = {
      login: u.login,
      nome: u.nome || "",
      pessoaId: u.pessoaId || "",
      funcao: u.funcao || "atendimento",
      ativo: !!u.ativo,
      senha: "",
      abasSelecionadas: abasSel,
    };
    S.drawer = {
      modo: "editar",
      login: u.login,
      usuario: u,
      aba: "dados",
      form,
      originalSig: assinaturaDrawerForm(form),
      senhaAberta: false,
      senhaNova: "",
      senhaSalvando: false,
      delArm: false,
      salvando: false,
      erro: "",
    };
    renderModuloUsuarios();
  }

  function fecharDrawer() {
    S.drawer = null;
    renderModuloUsuarios();
  }

  function calcularDiffDrawer(form) {
    if (!S.perfisEditaveis.includes(form.funcao)) {
      return { baseSet: new Set(), extras: [], bloqueadas: [] };
    }
    const base = S.funcoes[form.funcao] || [];
    const baseSet = new Set(base);
    const selSet = new Set(form.abasSelecionadas || []);
    const extras = [...selSet].filter(id => !baseSet.has(id));
    const bloqueadas = [...baseSet].filter(id => !selSet.has(id));
    return { baseSet, extras, bloqueadas };
  }

  function renderDrawerDados(d, u, { souMestre, ehMestre, travado }) {
    const f = d.form;
    const novo = d.modo === "novo";
    const qzEmail = ehEmailQuinze(f.login);
    const pessoasOpcoes = (S.pessoas || [])
      .filter(p => p.ativo || p.id === f.pessoaId)
      .map(p => `<option value="${esc(p.id)}"${f.pessoaId === p.id ? " selected" : ""}>${esc(p.nome)}${p.ativo ? (p.tipo ? ` (${esc(p.tipo)})` : "") : " (desligada)"}</option>`)
      .join("");
    const perfisOpcoes = Object.entries(S.perfis || {})
      .filter(([k]) => k !== "mestre")
      .map(([k, l]) => `<option value="${esc(k)}"${f.funcao === k ? " selected" : ""}>${esc(l)}</option>`)
      .join("");

    const authResumo = u
      ? (u.auth === "senha" ? (u.senhaTemporaria ? "Senha temporária (troca no próximo acesso)" : "Senha própria") : "E-mail Locaweb")
      : "";

    const podeRemover = !novo && !(ehMestre && (u?.ativo || !souMestre || u?.login === S.ctx?.me?.login));

    return `
      <div class="usrm-fgrid">
        <div class="usrm-field full">
          <label for="usrm_nome">Nome de exibição</label>
          <input id="usrm_nome" data-drw-f="nome" value="${esc(f.nome)}" placeholder="Ex.: Laís Marinho"${travado ? " disabled" : ""}>
        </div>

        <div class="usrm-field full">
          <label for="usrm_login">E-mail ou login de acesso</label>
          ${novo
            ? `<input id="usrm_login" data-drw-f="login" value="${esc(f.login)}" placeholder="nome@quinzecomunicacao.com.br ou joao.silva" autocomplete="off" autocapitalize="none" spellcheck="false">
               <span class="usrm-hint">E-mail da Quinze pode usar a senha da Locaweb (deixando a senha abaixo em branco) ou uma senha própria.</span>`
            : `<input id="usrm_login" value="${esc(f.login)}" disabled>
               <span class="usrm-hint">Autenticação atual: <b>${esc(authResumo)}</b> · Último acesso: ${esc(fmtDataHora(u?.ultimo_acesso))}</span>`}
        </div>

        ${novo ? `<div class="usrm-field full">
          <label for="usrm_senha">${qzEmail ? "Senha temporária (opcional para e-mail Quinze)" : "Senha temporária"}</label>
          <input id="usrm_senha" data-drw-f="senha" type="password" autocomplete="new-password" value="${esc(f.senha)}" placeholder="${qzEmail ? "Em branco = usa senha da Locaweb" : `Pelo menos ${S.senhaMinima} caracteres`}">
          <span class="usrm-hint">${qzEmail ? "Deixe em branco para validar na Locaweb, ou defina uma senha própria para entrar direto." : "Passe à pessoa; ela cria a própria senha no primeiro acesso."}</span>
        </div>` : ""}

        ${!ehMestre ? `<div class="usrm-field full">
          <label for="usrm_pessoa">Vínculo com cadastro de Pessoal (opcional)</label>
          <select id="usrm_pessoa" data-drw-f="pessoaId"${travado ? " disabled" : ""}>
            <option value="">— Sem vínculo com Pessoal —</option>
            ${pessoasOpcoes}
          </select>
        </div>` : ""}

        <div class="usrm-field">
          <label for="usrm_funcao">Cargo / Perfil</label>
          ${ehMestre
            ? `<input value="Mestre" disabled>`
            : `<select id="usrm_funcao" data-drw-f="funcao"${travado ? " disabled" : ""}>${perfisOpcoes}</select>`}
        </div>

        <div class="usrm-field">
          <label for="usrm_ativo">Situação do acesso</label>
          ${ehMestre
            ? `<input value="${f.ativo ? "Ativo" : "Inativo"}" disabled>`
            : `<select id="usrm_ativo" data-drw-f="ativo"${travado ? " disabled" : ""}>
                <option value="1"${f.ativo ? " selected" : ""}>Ativo (pode entrar)</option>
                <option value="0"${!f.ativo ? " selected" : ""}>Bloqueado (sem acesso)</option>
              </select>`}
        </div>
      </div>

      <div class="usrm-info-box">${esc(PERFIL_DESC[f.funcao] || "")}</div>

      ${!novo && !travado ? `
        <div class="usrm-sec-box">
          <div class="usrm-sec-head">
            <div>
              <b>${u?.auth === "senha" ? "Redefinir senha" : "Definir senha própria"}</b>
              <div class="usrm-hint">${ehMestre ? "Altera imediatamente a senha do Mestre." : "Define uma senha temporária; a pessoa cria a senha definitiva no próximo acesso."}</div>
            </div>
            ${!d.senhaAberta ? `<button type="button" class="btn small" data-drw-act="abrir-senha">${u?.auth === "senha" ? "Redefinir" : "Definir senha"}</button>` : ""}
          </div>
          ${d.senhaAberta ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="password" data-drw-f="senhaNova" autocomplete="new-password" value="${esc(d.senhaNova)}" placeholder="Mínimo ${S.senhaMinima} caracteres" style="flex:1;min-width:180px;min-height:36px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--input-bg)">
            <button type="button" class="btn small primary" data-drw-act="salvar-senha"${d.senhaSalvando ? " disabled" : ""}>${d.senhaSalvando ? "Gravando…" : "Gravar senha"}</button>
            <button type="button" class="btn small" data-drw-act="cancelar-senha">Cancelar</button>
          </div>` : ""}
        </div>
      ` : ""}

      ${podeRemover ? `
        <div class="usrm-sec-box danger">
          <div class="usrm-sec-head">
            <div>
              <b style="color:var(--danger)">Remover usuário</b>
              <div class="usrm-hint">Apaga o acesso de <b>${esc(u?.login)}</b>. Se quiser apenas suspender temporariamente, mude a situação para <b>Bloqueado</b>.</div>
            </div>
            ${d.delArm
              ? `<div style="display:flex;gap:6px"><button type="button" class="btn small" data-drw-act="cancelar-del">Cancelar</button><button type="button" class="btn small danger" data-drw-act="confirmar-del">Confirmar remoção</button></div>`
              : `<button type="button" class="btn small danger" data-drw-act="armar-del">Remover</button>`}
          </div>
        </div>
      ` : ""}
    `;
  }

  function renderDrawerPermissoes(d, { ehMestre, travado }) {
    const f = d.form;
    const grupos = agruparEscolhas();
    if (ehMestre || f.funcao === "gestao") {
      return `
        <div class="usrm-info-box blue">
          <b>${esc(perfilLabel(f.funcao))} tem acesso total à plataforma</b>, incluindo os módulos restritos <b>Administrativo</b> e <b>Financeiro</b>. Para restringir abas, altere o perfil na aba <b>Dados e acesso</b>.
        </div>
        <div class="usrm-perm-grid">
          ${grupos.map(g => `<div class="usrm-mod-card">
            <div class="usrm-mod-head">
              <span class="usrm-mod-title">${esc(g.nome)}</span>
              <span class="usrm-cnt">${g.itens.length}/${g.itens.length}</span>
            </div>
            <div class="usrm-pills">
              ${g.itens.map(it => `<span class="usrm-pill on locked"><input type="checkbox" checked disabled><span>${esc(it.nome)}</span></span>`).join("")}
            </div>
          </div>`).join("")}
        </div>
      `;
    }

    const ehCargoEditavel = S.perfisEditaveis.includes(f.funcao);
    const selSet = new Set(f.abasSelecionadas || []);
    const { baseSet, extras, bloqueadas } = calcularDiffDrawer(f);
    const temExcecoes = extras.length > 0 || bloqueadas.length > 0;

    const aviso = ehCargoEditavel
      ? `<div class="usrm-info-box blue">
          Herda as permissões do cargo <b>${esc(perfilLabel(f.funcao))}</b>. Clique em qualquer aba abaixo para liberar uma <b>exceção extra (+)</b> ou <b>remover (−)</b> apenas para este usuário — sem perder o cargo dele.
        </div>`
      : `<div class="usrm-info-box amber">
          <b>Perfil Personalizado:</b> selecione manualmente cada aba liberada. Módulos sensíveis (Administrativo e Financeiro) ficam disponíveis apenas para Gestão e Mestre.
        </div>`;

    const barraTopo = `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
      ${ehCargoEditavel
        ? `<div class="usrm-perm-legenda">
            <span class="usrm-leg-item"><i class="usrm-leg-dot base"></i>Padrão do cargo</span>
            <span class="usrm-leg-item"><i class="usrm-leg-dot extra"></i>Extra (+${extras.length})</span>
            <span class="usrm-leg-item"><i class="usrm-leg-dot bloq"></i>Removida (−${bloqueadas.length})</span>
          </div>
          ${temExcecoes && !travado ? `<button type="button" class="btn small" data-drw-act="reset-excecoes">Voltar ao padrão do cargo</button>` : ""}`
        : `<span class="usrm-hint"><b>${selSet.size}</b> ${selSet.size === 1 ? "aba selecionada" : "abas selecionadas"}</span>
          <div style="display:flex;gap:6px">
            <button type="button" class="usrm-link-btn" data-drw-perm-all>Marcar todas</button>
            <button type="button" class="usrm-link-btn" data-drw-perm-none>Desmarcar todas</button>
          </div>`}
    </div>`;

    return `
      ${aviso}
      ${barraTopo}
      <div class="usrm-perm-grid">
        ${grupos.map(g => {
          const qtd = g.itens.filter(it => selSet.has(it.id)).length;
          return `<div class="usrm-mod-card" data-drw-mod="${esc(g.id)}">
            <div class="usrm-mod-head">
              <span class="usrm-mod-title">${esc(g.nome)} <span class="usrm-cnt">${qtd}/${g.itens.length}</span></span>
              ${!travado ? `<div class="usrm-mod-acts">
                <button type="button" class="usrm-link-btn" data-drw-mod-all="${esc(g.id)}">Todos</button>
                <button type="button" class="usrm-link-btn" data-drw-mod-none="${esc(g.id)}">Nenhum</button>
              </div>` : ""}
            </div>
            <div class="usrm-pills">
              ${g.itens.map(it => {
                const marcado = selSet.has(it.id);
                const noBase = baseSet.has(it.id);
                let cls = "";
                let tag = "";
                if (ehCargoEditavel) {
                  if (marcado && noBase) cls = "on";
                  else if (marcado && !noBase) { cls = "extra"; tag = `<span class="usrm-pill-tag">+ Extra</span>`; }
                  else if (!marcado && noBase) { cls = "bloq"; tag = `<span class="usrm-pill-tag">− Removida</span>`; }
                } else if (marcado) {
                  cls = "on";
                }
                return `<label class="usrm-pill ${cls}${travado ? " locked" : ""}">
                  <input type="checkbox" data-drw-tab="${esc(it.id)}"${marcado ? " checked" : ""}${travado ? " disabled" : ""}>
                  <span>${esc(it.nome)}</span>
                  ${tag}
                </label>`;
              }).join("")}
            </div>
          </div>`;
        }).join("")}
      </div>
    `;
  }

  function renderDrawerUsuarios() {
    const d = S.drawer;
    if (!d) return "";
    const u = d.usuario || null;
    const souMestre = S.ctx?.me?.funcao === "mestre";
    const ehMestre = d.modo === "editar" && u?.funcao === "mestre";
    const travado = ehMestre && !souMestre;
    const sujo = assinaturaDrawerForm(d.form) !== d.originalSig;
    const diff = calcularDiffDrawer(d.form);
    const qtdExc = diff.extras.length + diff.bloqueadas.length;

    return `<div class="usrm-backdrop" data-drw-backdrop>
      <div class="usrm-drawer" role="dialog" aria-modal="true" aria-label="${d.modo === "novo" ? "Novo usuário" : "Gerenciar usuário"}">
        <div class="usrm-drw-head">
          <div class="usrm-drw-top">
            ${avatarHtml({ nome: d.form.nome || d.form.login || "+", login: d.form.login || d.form.nome, avatar: u?.avatar }, "lg")}
            <div class="usrm-drw-title">
              <h3>${d.modo === "novo" ? "Novo usuário" : esc(d.form.nome || u?.login || "Usuário")}</h3>
              <div class="usrm-drw-sub">
                <span class="usrm-role ${perfilTagClasse(d.form.funcao)}">${esc(perfilLabel(d.form.funcao))}</span>
                ${d.modo === "editar" ? ` · ${esc(u?.login)}` : " · Preencha os dados e ajuste as permissões"}
              </div>
            </div>
            <button type="button" class="usrm-drw-close" data-drw-act="fechar" aria-label="Fechar">×</button>
          </div>
          <div class="usrm-drw-tabs">
            <button type="button" class="usrm-drw-tab${d.aba === "dados" ? " on" : ""}" data-drw-aba="dados">Dados e acesso</button>
            <button type="button" class="usrm-drw-tab${d.aba === "permissoes" ? " on" : ""}" data-drw-aba="permissoes">
              Permissões
              ${qtdExc > 0 ? `<span class="usrm-cnt">${qtdExc} exc.</span>` : ""}
            </button>
          </div>
        </div>

        <div class="usrm-drw-body">
          ${d.erro ? `<div class="usrm-err-box">${esc(d.erro)}</div>` : ""}
          ${d.aba === "dados"
            ? renderDrawerDados(d, u, { souMestre, ehMestre, travado })
            : renderDrawerPermissoes(d, { ehMestre, travado })}
        </div>

        <div class="usrm-drw-foot">
          <div>
            ${sujo && !travado ? `<span class="usrm-dirty"><span class="usrm-dot-warn"></span>Alterações não salvas</span>` : `<span class="usrm-hint">${travado ? "Apenas o Mestre altera o próprio cadastro." : ""}</span>`}
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn" data-drw-act="fechar">Fechar</button>
            ${!travado ? `<button type="button" class="btn primary" data-drw-act="salvar"${d.salvando ? " disabled" : ""}>${d.salvando ? "Salvando…" : (d.modo === "novo" ? "Criar usuário" : "Salvar alterações")}</button>` : ""}
          </div>
        </div>
      </div>
    </div>`;
  }

  async function salvarDrawerUsuario() {
    const d = S.drawer;
    if (!d || d.salvando) return;
    const f = d.form;
    const login = d.modo === "novo" ? normLogin(f.login) : d.login;
    const nome = String(f.nome || "").trim();
    const comEmail = login.includes("@");
    const qzEmail = ehEmailQuinze(login);
    const senha = String(f.senha || "").trim();

    if (d.modo === "novo") {
      if (!login) { d.erro = "Informe o e-mail ou um nome de usuário."; renderModuloUsuarios(); return; }
      if (comEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) { d.erro = "Esse e-mail não parece válido."; renderModuloUsuarios(); return; }
      if (!comEmail && !/^[a-z0-9][a-z0-9._-]{2,39}$/.test(login)) { d.erro = "Usuário: use de 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado."; renderModuloUsuarios(); return; }
      if ((!qzEmail || senha.length > 0) && senha.length < S.senhaMinima) { d.erro = `Defina uma senha temporária com pelo menos ${S.senhaMinima} caracteres.`; renderModuloUsuarios(); return; }
    }

    const ehCargoEditavel = S.perfisEditaveis.includes(f.funcao);
    if ((f.funcao === "personalizado" || ehCargoEditavel) && !(f.abasSelecionadas || []).length) {
      d.erro = "Marque pelo menos uma aba na guia Permissões.";
      d.aba = "permissoes";
      renderModuloUsuarios();
      return;
    }

    d.salvando = true;
    d.erro = "";
    renderModuloUsuarios();
    try {
      const payload = {
        login,
        nome,
        pessoaId: f.pessoaId || "",
        funcao: f.funcao,
        ativo: !!f.ativo,
      };
      if (f.funcao === "personalizado") {
        payload.abas = [...new Set(f.abasSelecionadas || [])];
      } else if (ehCargoEditavel) {
        payload.abasEfetivas = [...new Set(f.abasSelecionadas || [])];
      }
      if (d.modo === "novo" && senha) payload.senha = senha;

      const j = await usrApi("POST", payload);
      S.drawer = null;
      const acaoTxt = d.modo === "novo"
        ? `${nome || login} ${j.criado === false ? "atualizado" : "adicionado"} como ${perfilLabel(f.funcao).toLowerCase()}`
        : `${nome || login} salvo com sucesso`;
      S.ctx?.toast?.(acaoTxt + (j.compartilhadoDesativado ? ". O login compartilhado antigo foi desativado" : ""));
      await carregarDadosUsuarios({ silencioso: true });
    } catch (e) {
      d.erro = e.message || "Não foi possível salvar.";
      d.salvando = false;
      renderModuloUsuarios();
    }
  }
