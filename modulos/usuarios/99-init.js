  // ======================================================================
  // RENDER PRINCIPAL, EVENTOS E REGISTRO DO MÓDULO (id: "users")
  // ======================================================================
  function renderModuloUsuarios() {
    const el = S.el;
    if (!el) return;
    garantirEstilosUsuarios();

    const focoBusca = document.activeElement?.matches?.("[data-usrm-busca]");
    const selStart = focoBusca ? document.activeElement.selectionStart : null;
    const temMudMatriz = matrizTemMudancas();

    let corpo = "";
    if (S.carregando && !S.carregado) {
      corpo = `<div class="panel"><p class="muted" style="margin:0">Carregando usuários e permissões…</p></div>`;
    } else if (S.erro && !S.carregado) {
      corpo = `<div class="note warn">${esc(S.erro)}</div>`;
    } else {
      corpo = S.subAba === "perfis" ? renderMatrizPerfis() : renderListaUsuarios();
    }

    el.innerHTML = `<div class="usrm-wrap">
      <div class="usrm-head">
        <div>
          <h2>Usuários e permissões</h2>
          <div class="usrm-sub">Gerencie logins, vínculos com Pessoal, exceções individuais e as permissões padrão de cada cargo da Central Quinze.</div>
        </div>
        <div class="usrm-head-acts">
          <div class="usrm-subtabs" role="tablist" aria-label="Visão de Usuários">
            <button type="button" role="tab" aria-selected="${S.subAba === "lista" ? "true" : "false"}" class="usrm-subtab${S.subAba === "lista" ? " on" : ""}" data-usrm-sub="lista">
              <span>Usuários</span>
              <span class="usrm-cnt">${S.users.length}</span>
            </button>
            <button type="button" role="tab" aria-selected="${S.subAba === "perfis" ? "true" : "false"}" class="usrm-subtab${S.subAba === "perfis" ? " on" : ""}" data-usrm-sub="perfis">
              <span>Perfis e permissões</span>
              ${temMudMatriz ? `<span class="usrm-dot-warn" title="Há alterações não salvas"></span>` : ""}
            </button>
          </div>
          <button type="button" class="btn primary" data-usrm-novo>+ Novo usuário</button>
        </div>
      </div>
      ${corpo}
      ${renderDrawerUsuarios()}
    </div>`;

    if (focoBusca) {
      const inp = el.querySelector("[data-usrm-busca]");
      if (inp) {
        inp.focus();
        try { if (selStart !== null) inp.setSelectionRange(selStart, selStart); } catch {}
      }
    }
  }

  function bindEventosUsuarios(el) {
    if (el._usrmBound) return;
    el._usrmBound = true;

    el.addEventListener("input", ev => {
      const t = ev.target;
      if (t.matches("[data-usrm-busca]")) {
        S.busca = t.value || "";
        renderModuloUsuarios();
        return;
      }
      if (t.dataset.drwF && S.drawer) {
        const k = t.dataset.drwF;
        if (k === "senhaNova") {
          S.drawer.senhaNova = t.value;
          return;
        }
        S.drawer.form[k] = t.value;
        S.drawer.erro = "";
        if (k === "login" && S.drawer.modo === "novo") {
          // Atualiza apenas a legenda de Locaweb/Senha sem perder foco
          const qz = ehEmailQuinze(t.value);
          const lbl = el.querySelector('label[for="usrm_senha"]');
          const inp = el.querySelector("#usrm_senha");
          if (lbl) lbl.textContent = qz ? "Senha temporária (opcional para e-mail Quinze)" : "Senha temporária";
          if (inp) inp.placeholder = qz ? "Em branco = usa senha da Locaweb" : `Pelo menos ${S.senhaMinima} caracteres`;
        }
      }
    });

    el.addEventListener("change", ev => {
      const t = ev.target;
      if (t.matches("[data-usrm-fperfil]")) { S.filtroPerfil = t.value || ""; renderModuloUsuarios(); return; }
      if (t.matches("[data-usrm-fstatus]")) { S.filtroStatus = t.value || "ativos"; renderModuloUsuarios(); return; }

      if (t.dataset.drwF && S.drawer) {
        const k = t.dataset.drwF;
        const f = S.drawer.form;
        if (k === "ativo") {
          f.ativo = t.value === "1";
        } else if (k === "pessoaId") {
          f.pessoaId = t.value;
          const p = S.pessoas.find(x => x.id === t.value);
          if (p && !String(f.nome || "").trim()) f.nome = p.nome;
        } else if (k === "funcao") {
          f.funcao = t.value;
          if (S.perfisEditaveis.includes(t.value)) {
            f.abasSelecionadas = [...(S.funcoes[t.value] || [])];
          } else if (t.value === "personalizado" && !(f.abasSelecionadas || []).length) {
            f.abasSelecionadas = ["tarefas", "kanban", "agenda"];
          }
        } else {
          f[k] = t.value;
        }
        S.drawer.erro = "";
        renderModuloUsuarios();
        return;
      }

      if (t.dataset.drwTab && S.drawer) {
        const id = t.dataset.drwTab;
        const set = new Set(S.drawer.form.abasSelecionadas || []);
        if (t.checked) set.add(id);
        else set.delete(id);
        S.drawer.form.abasSelecionadas = [...set];
        S.drawer.erro = "";
        renderModuloUsuarios();
        return;
      }

      if (t.dataset.matTab && S.matrizDraft) {
        const [perfil, tabId] = t.dataset.matTab.split("|");
        const set = new Set(S.matrizDraft[perfil] || []);
        if (t.checked) set.add(tabId);
        else set.delete(tabId);
        S.matrizDraft[perfil] = [...set];
        renderModuloUsuarios();
      }
    });

    el.addEventListener("click", async ev => {
      const sub = ev.target.closest("[data-usrm-sub]");
      if (sub) { S.subAba = sub.dataset.usrmSub; renderModuloUsuarios(); return; }

      if (ev.target.closest("[data-usrm-novo]")) { abrirDrawerNovo(); return; }

      const btnGer = ev.target.closest("[data-usrm-gerenciar]");
      if (btnGer) { abrirDrawerEditar(btnGer.dataset.usrmGerenciar); return; }

      if (ev.target.matches("[data-drw-backdrop]")) { fecharDrawer(); return; }

      const drwAba = ev.target.closest("[data-drw-aba]");
      if (drwAba && S.drawer) { S.drawer.aba = drwAba.dataset.drwAba; renderModuloUsuarios(); return; }

      const drwAct = ev.target.closest("[data-drw-act]");
      if (drwAct && S.drawer) {
        const ac = drwAct.dataset.drwAct;
        if (ac === "fechar") { fecharDrawer(); return; }
        if (ac === "salvar") { await salvarDrawerUsuario(); return; }
        if (ac === "reset-excecoes") {
          const fn = S.drawer.form.funcao;
          if (S.perfisEditaveis.includes(fn)) {
            S.drawer.form.abasSelecionadas = [...(S.funcoes[fn] || [])];
            renderModuloUsuarios();
          }
          return;
        }
        if (ac === "abrir-senha") { S.drawer.senhaAberta = true; S.drawer.senhaNova = ""; renderModuloUsuarios(); return; }
        if (ac === "cancelar-senha") { S.drawer.senhaAberta = false; S.drawer.senhaNova = ""; renderModuloUsuarios(); return; }
        if (ac === "salvar-senha") {
          const s = String(S.drawer.senhaNova || "");
          if (s.length < S.senhaMinima) { S.drawer.erro = `A senha precisa ter pelo menos ${S.senhaMinima} caracteres.`; renderModuloUsuarios(); return; }
          S.drawer.senhaSalvando = true;
          S.drawer.erro = "";
          renderModuloUsuarios();
          try {
            await usrApi("POST", { acao: "senha", login: S.drawer.login, senha: s });
            S.drawer.senhaAberta = false;
            S.drawer.senhaNova = "";
            S.drawer.senhaSalvando = false;
            S.ctx?.toast?.(S.drawer.usuario?.funcao === "mestre" ? "Senha alterada!" : "Senha redefinida. A pessoa troca no próximo acesso.");
            await carregarDadosUsuarios({ silencioso: true });
          } catch (e) {
            S.drawer.erro = e.message || "Erro ao definir senha.";
            S.drawer.senhaSalvando = false;
            renderModuloUsuarios();
          }
          return;
        }
        if (ac === "armar-del") { S.drawer.delArm = true; renderModuloUsuarios(); return; }
        if (ac === "cancelar-del") { S.drawer.delArm = false; renderModuloUsuarios(); return; }
        if (ac === "confirmar-del") {
          const lg = S.drawer.login;
          try {
            await usrApi("DELETE", null, "?login=" + encodeURIComponent(lg));
            S.drawer = null;
            S.ctx?.toast?.("Usuário removido.");
            await carregarDadosUsuarios({ silencioso: true });
          } catch (e) {
            S.drawer.erro = e.message || "Erro ao remover usuário.";
            S.drawer.delArm = false;
            renderModuloUsuarios();
          }
          return;
        }
      }

      if (ev.target.closest("[data-drw-perm-all]") && S.drawer) {
        S.drawer.form.abasSelecionadas = [...S.escolhas];
        renderModuloUsuarios();
        return;
      }
      if (ev.target.closest("[data-drw-perm-none]") && S.drawer) {
        S.drawer.form.abasSelecionadas = [];
        renderModuloUsuarios();
        return;
      }
      const modAll = ev.target.closest("[data-drw-mod-all]");
      if (modAll && S.drawer) {
        const g = agruparEscolhas().find(x => x.id === modAll.dataset.drwModAll);
        if (g) {
          const set = new Set(S.drawer.form.abasSelecionadas || []);
          g.itens.forEach(it => set.add(it.id));
          S.drawer.form.abasSelecionadas = [...set];
          renderModuloUsuarios();
        }
        return;
      }
      const modNone = ev.target.closest("[data-drw-mod-none]");
      if (modNone && S.drawer) {
        const g = agruparEscolhas().find(x => x.id === modNone.dataset.drwModNone);
        if (g) {
          const set = new Set(S.drawer.form.abasSelecionadas || []);
          g.itens.forEach(it => set.delete(it.id));
          S.drawer.form.abasSelecionadas = [...set];
          renderModuloUsuarios();
        }
        return;
      }

      // Ações da Matriz de Perfis
      const matAll = ev.target.closest("[data-mat-mod-all]");
      if (matAll && S.matrizDraft) {
        const [perfil, modId] = matAll.dataset.matModAll.split("|");
        const g = agruparEscolhas().find(x => x.id === modId);
        if (g) {
          const set = new Set(S.matrizDraft[perfil] || []);
          g.itens.forEach(it => set.add(it.id));
          S.matrizDraft[perfil] = [...set];
          renderModuloUsuarios();
        }
        return;
      }
      const matNone = ev.target.closest("[data-mat-mod-none]");
      if (matNone && S.matrizDraft) {
        const [perfil, modId] = matNone.dataset.matModNone.split("|");
        const g = agruparEscolhas().find(x => x.id === modId);
        if (g) {
          const set = new Set(S.matrizDraft[perfil] || []);
          g.itens.forEach(it => set.delete(it.id));
          S.matrizDraft[perfil] = [...set];
          renderModuloUsuarios();
        }
        return;
      }
      const matRest = ev.target.closest("[data-mat-restaurar]");
      if (matRest) { await restaurarPerfilNoServidor(matRest.dataset.matRestaurar); return; }
      if (ev.target.closest("[data-mat-descartar]")) { inicializarMatrizDraft(); renderModuloUsuarios(); return; }
      if (ev.target.closest("[data-mat-salvar]")) { await salvarMatrizPerfis(); return; }
    });

    document.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && S.drawer) fecharDrawer();
    });

    window.addEventListener("qz:abrir-novo-usuario", ev => {
      const det = ev?.detail || {};
      S.subAba = "lista";
      if (S.carregado) {
        abrirDrawerNovo({ nome: det.nome || "", funcao: det.funcao || "atendimento" });
      } else {
        carregarDadosUsuarios().then(() => abrirDrawerNovo({ nome: det.nome || "", funcao: det.funcao || "atendimento" }));
      }
    });
  }

  window.QZ.modulo({
    id: "users",
    iniciar(ctx) {
      S.ctx = ctx;
      S.el = ctx.el;
      bindEventosUsuarios(ctx.el);
      carregarDadosUsuarios();
    },
    aoMostrar(ctx) {
      S.ctx = ctx;
      S.el = ctx.el;
      bindEventosUsuarios(ctx.el);
      carregarDadosUsuarios({ silencioso: S.carregado });
    },
  });
