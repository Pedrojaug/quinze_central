  // ======================================================================
  // FILA DE APROVAÇÃO (coordenador, mestre e gestão decidem)
  // ======================================================================
  function fila(ctx) {
    const el = ctx.el;
    const lerModo = () => { try { return localStorage.getItem("qz_pecas_modo_fila") === "grade" ? "grade" : "detalhada"; } catch { return "detalhada"; } };
    const salvarModo = m => { try { localStorage.setItem("qz_pecas_modo_fila", m); } catch {} };

    let statusAtual = "";
    let buscaAtual = "";
    let filtrosAbertos = false;
    let modoVisao = lerModo();
    let lista = [], limite = LIMITE_PAGINA_PECAS, ultAssinatura = null;
    let timerBusca = null;

    el.innerHTML = `<div class="pc-h"><div><h2>Fila de aprovação</h2><div class="pc-sub" data-box="sub"></div></div><span class="sp"></span>
      <button class="btn small" type="button" data-x="apagar-fila" style="color:var(--danger);border-color:var(--danger-bd)">🗑️ Apagar fila</button></div>
      <div data-box="notif-mencoes"></div>
      <div class="pc-toolbar">
        <div data-box="tb-main"></div>
        <div class="pc-flt-drawer" data-box="flt-drawer" hidden>
          <label>Cliente<select data-x="cli"><option value="">Todos</option></select></label>
          <label>Remetente<select data-x="rem"><option value="">Todos</option></select></label>
          <label>Tipo de peça<select data-x="f-midia"><option value="">Todos</option><option value="online">Online</option><option value="offline">Offline</option></select></label>
          <label>Menções<select data-x="f-mencao">
            <option value="">Todas as peças</option>
            <option value="nao_lidas">Marcado p/ mim (não lidas)</option>
            <option value="mencionado">Marcado com @mim</option>
          </select></label>
          <label>Período<select data-x="f-per"><option value="">Todas as datas</option><option value="hoje">Hoje</option><option value="ontem">Ontem</option><option value="semana">Essa semana</option><option value="mes">Esse mês</option><option value="custom">Personalizado…</option></select></label>
          <label data-box="wrap-de" hidden>De<input type="date" data-x="f-de"></label>
          <label data-box="wrap-ate" hidden>Até<input type="date" data-x="f-ate"></label>
          <button class="btn small" type="button" data-x="limpar-filtros-fila">Limpar filtros</button>
        </div>
      </div>
      <div data-box="lista"><div class="pc-vazio">Carregando…</div></div>`;

    const box = n => el.querySelector(`[data-box="${n}"]`);
    const fv = n => el.querySelector(`[data-x="${n}"]`)?.value || "";
    const opcoes = (sel, pares) => {
      if (!sel) return;
      const v = sel.value;
      sel.innerHTML = sel.options[0].outerHTML + pares.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join("");
      sel.value = pares.some(([k]) => k === v) ? v : "";
    };
    const obterIntervaloFila = () => {
      const p = fv("f-per");
      return p === "custom" ? { de: fv("f-de") || null, ate: fv("f-ate") || null } : intervaloPeriodo(p);
    };
    const contarFiltrosSecundarios = () => [fv("cli"), fv("rem"), fv("f-midia"), fv("f-mencao"), fv("f-per")].filter(Boolean).length;
    const baseSemStatus = () => {
      const { de, ate } = obterIntervaloFila();
      const fMidia = fv("f-midia");
      const fMencao = fv("f-mencao");
      const fCli = fv("cli");
      const fRem = fv("rem");
      return lista.filter(p =>
        (!fMidia || (p.tipoMidia || "online") === fMidia) &&
        (!fMencao || (fMencao === "nao_lidas" ? mencoesNaoLidasDaPecaNoCliente(p).length > 0 : usuarioFoiMencionadoNaPeca(p))) &&
        (!fCli || p.clienteId === fCli) &&
        (!fRem || (p.remetente && p.remetente.login) === fRem) &&
        pecaBateBusca(p, buscaAtual) &&
        pecaBatePeriodo(p, statusAtual, de, ate)
      );
    };
    const filtradasAtuais = () => {
      const base = baseSemStatus();
      return statusAtual ? base.filter(p => p.status === statusAtual) : base;
    };

    function atualizarToolbar(baseFiltrada) {
      const tb = box("tb-main");
      if (!tb) return;
      const focoBusca = document.activeElement?.matches?.('[data-x="busca"]');
      const selStart = focoBusca ? document.activeElement.selectionStart : null;
      tb.innerHTML = renderBarraTriagem({
        contadores: contarStatusPecas(baseFiltrada),
        statusAtual,
        busca: buscaAtual,
        filtrosAtivos: contarFiltrosSecundarios(),
        filtrosAbertos,
        modo: modoVisao,
      });
      if (focoBusca) {
        const inp = tb.querySelector('[data-x="busca"]');
        if (inp) { inp.focus(); try { if (selStart !== null) inp.setSelectionRange(selStart, selStart); } catch {} }
      }
      const drw = box("flt-drawer");
      if (drw) drw.hidden = !filtrosAbertos;
    }

    function aplicarDados(todasPecas, { silencioso = false } = {}) {
      atualizarBadgeFila(todasPecas);
      verificarNovasMencoesNotificar(todasPecas, ctx.toast);
      const novas = todasPecas || [];
      const sig = assinaturaListaPecas(novas);
      if (silencioso && sig === ultAssinatura) return;
      if (silencioso && usuarioInteragindoEm(el)) return;
      lista = novas;
      ultAssinatura = sig;
      box("sub").textContent = base.podeDecidir ? "Coordenadores e gestão podem aprovar, pedir alteração ou reprovar qualquer peça." : "Acompanhamento das peças.";
      const apagarBtn = el.querySelector('[data-x="apagar-fila"]');
      if (apagarBtn) apagarBtn.hidden = !(base && (base.ehGestao || base.funcao === "mestre"));
      const uniq = f => [...new Map(lista.map(f)).entries()].sort((a, b) => (a[1] || "").localeCompare(b[1] || "", "pt-BR"));
      opcoes(el.querySelector('[data-x="cli"]'), uniq(p => [p.clienteId || "", p.clienteNome || ""]));
      opcoes(el.querySelector('[data-x="rem"]'), uniq(p => [p.remetente?.login || "", p.remetente?.nome || p.remetente?.login || ""]).filter(x => x[0]));
      render();
    }

    async function carregar(opcoesCarga) {
      const silencioso = !!(opcoesCarga && opcoesCarga.silencioso);
      if (Array.isArray(opcoesCarga?.pecas)) {
        try { await carregarBase(); } catch { return; }
        if (opcoesCarga.perfis) atualizarMapaPerfis(opcoesCarga.perfis);
        aplicarDados(opcoesCarga.pecas, { silencioso });
        return;
      }
      let r;
      try {
        await carregarBase();
        r = await api(ultVersaoAvatares ? `pecas&av=${encodeURIComponent(ultVersaoAvatares)}` : "pecas");
      } catch (e) { if (!silencioso) box("lista").innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
      if (r.versao) ultVersaoPecas = r.versao;
      if (r.avVersao) ultVersaoAvatares = r.avVersao;
      if (r.perfis) atualizarMapaPerfis(r.perfis);
      aplicarDados(r.pecas, { silencioso });
    }

    function montarAcoesFila(p) {
      const souAprovador = (p.aprovadores || []).some(a => a.login === base.login);
      const ehBloqueado = ["social", "atendimento"].includes(base && base.funcao);
      const podeDecidirEsta = !ehBloqueado && (base.podeDecidir || base.ehGestao || souAprovador);
      if (podeDecidirEsta && p.status === "pendente") {
        return `<div class="pc-dec">
          <div class="pc-dec-head">
            <b>Decisão</b>
            <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="pc-sub">Parecer obrigatório para alteração ou reprovação · use @ para mencionar</span>
              ${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: `[data-dec-coment="${esc(p.id)}"]`, classe: "sm", titulo: "Inserir emoji no parecer" }) : ""}
            </span>
          </div>
          <textarea data-c="com" data-dec-coment="${esc(p.id)}" placeholder="Escreva um parecer ou ajuste (opcional para aprovar)…"></textarea>
          <div class="pc-stamps">
            <button class="pc-stamp aprovar" type="button" data-d="aprovada">
              <span class="pc-stamp-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.8-5.2"/></svg></span>
              <span class="pc-stamp-lbl">Aprovar</span>
            </button>
            <button class="pc-stamp alterar" type="button" data-d="alteracao_solicitada">
              <span class="pc-stamp-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>
              <span class="pc-stamp-lbl">Pedir alteração</span>
            </button>
            <button class="pc-stamp reprovar" type="button" data-d="reprovada">
              <span class="pc-stamp-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg></span>
              <span class="pc-stamp-lbl">Reprovar</span>
            </button>
          </div>
          <div class="pc-dec-msg" data-c="msg" role="alert"></div>
        </div>`;
      }
      if (p.status === "aprovada") {
        const podeRegCliente = ["mestre", "gestao", "coordenador", "atendimento", "social"].includes(base && base.funcao);
        if (p.kanbanTarefaId && podeRegCliente && p.statusCliente !== "aprovada_cliente") {
          return `<div class="pc-dec">
            <div class="pc-dec-head"><b>Retorno do cliente (Kanban)</b><span class="pc-sub">Contabiliza como entregue no Dashboard mensal</span></div>
            <textarea data-cli-motivo placeholder="Motivo obrigatório se o cliente pedir ajuste…"></textarea>
            <div class="pc-bar" style="margin-top:0">
              <button class="btn small primary" type="button" data-cli-dec="aprovada">✓ Cliente aprovou</button>
              <button class="btn small danger" type="button" data-cli-dec="recusada">↩ Cliente pediu ajuste</button>
            </div>
            <div class="pc-dec-msg" data-cli-msg role="alert"></div>
          </div>`;
        }
      }
      return "";
    }

    function render() {
      const baseF = baseSemStatus();
      atualizarToolbar(baseF);
      const l = ordenarPecasFila(statusAtual ? baseF.filter(p => p.status === statusAtual) : baseF, statusAtual);
      const visiveis = l.slice(0, limite);
      if (box("notif-mencoes")) box("notif-mencoes").innerHTML = renderPainelNotificacoesMencoes(lista);
      renderizarListaPecasIncremental(box("lista"), visiveis, {
        modoGrade: modoVisao === "grade",
        montarCard: p => modoVisao === "grade" ? cartaoGrade(p) : cartao(p, montarAcoesFila(p)),
        extraSigFn: () => `${base?.login || ""}:${base?.funcao || ""}:${base?.podeDecidir ? 1 : 0}:${base?.ehGestao ? 1 : 0}`,
        rodapeHtml: rodapePaginacao(l.length, visiveis.length),
        vazioHtml: `<div class="pc-card pc-vazio">${
          lista.length
            ? `Nenhuma peça encontrada com esses filtros. <div style="margin-top:10px"><button class="btn small" type="button" data-x="limpar-filtros-fila">Ver todas (${lista.length})</button></div>`
            : "Nenhuma peça na fila."
        }</div>`,
      });
      if (modoVisao === "detalhada") resolverMetadadosDrivePendentes(visiveis, el);
    }

    function focarPecaDetalhada(pid) {
      if (modoVisao !== "detalhada") { modoVisao = "detalhada"; salvarModo("detalhada"); }
      let card = el.querySelector(`#peca-card-${CSS.escape(pid)}`);
      if (!card || card.classList.contains("pc-gal-card")) {
        const existeAtual = filtradasAtuais().some(p => p.id === pid);
        if (!existeAtual) {
          statusAtual = "";
          buscaAtual = "";
          const mcEl = el.querySelector('[data-x="f-mencao"]'); if (mcEl) mcEl.value = "";
        }
        limite = Math.max(limite, lista.length);
        render();
        card = el.querySelector(`#peca-card-${CSS.escape(pid)}`);
      }
      if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    el.addEventListener("input", ev => {
      if (ev.target?.dataset?.x === "busca") {
        buscaAtual = ev.target.value || "";
        clearTimeout(timerBusca);
        timerBusca = setTimeout(() => { limite = LIMITE_PAGINA_PECAS; render(); }, 120);
      }
    });

    el.addEventListener("click", async ev => {
      const seg = ev.target.closest("[data-seg-st]");
      if (seg) { statusAtual = seg.dataset.segSt || ""; limite = LIMITE_PAGINA_PECAS; render(); return; }
      const mv = ev.target.closest("[data-modo-visao]");
      if (mv) { modoVisao = mv.dataset.modoVisao === "grade" ? "grade" : "detalhada"; salvarModo(modoVisao); render(); return; }
      if (ev.target.closest('[data-x="toggle-filtros"]')) { filtrosAbertos = !filtrosAbertos; render(); return; }
      const gal = ev.target.closest("[data-gal-abrir]");
      if (gal) { focarPecaDetalhada(gal.dataset.galAbrir); return; }
      const cmp = ev.target.closest("[data-comparar-peca]");
      if (cmp) { const p = lista.find(q => q.id === cmp.dataset.compararPeca); if (p) abrirComparadorVersoes(p); return; }

      const btnIrPeca = ev.target.closest("[data-ir-peca]");
      if (btnIrPeca) { focarPecaDetalhada(btnIrPeca.dataset.irPeca); return; }
      const btnLerMencao = ev.target.closest("[data-marcar-mencao-lida]");
      if (btnLerMencao) {
        btnLerMencao.disabled = true;
        try { await api("mencao.ler", { pecaId: btnLerMencao.dataset.marcarMencaoLida }); carregar(); if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais(); } catch (e) { ctx.toast(e.message); }
        return;
      }
      if (ev.target.closest('[data-x="ler-todas-mencoes"]')) {
        try { await api("mencao.ler", { todas: true }); ctx.toast("Menções marcadas como vistas"); carregar(); if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais(); } catch (e) { ctx.toast(e.message); }
        return;
      }
      if (ev.target.closest('[data-x="ativar-notif-nav"]')) {
        if ("Notification" in window) {
          const p = await Notification.requestPermission();
          ctx.toast(p === "granted" ? "Alertas do navegador ativados!" : "Permissão de notificação não concedida.");
          render();
        }
        return;
      }
      const editBtn = ev.target.closest('[data-x="editar-peca"]');
      if (editBtn) {
        const id = editBtn.dataset.id || editBtn.closest("[data-id]")?.dataset.id;
        const p = lista.find(q => q.id === id);
        const alvo = id ? el.querySelector(`[data-box="edit-${CSS.escape(id)}"]`) : null;
        if (!p || !alvo) return;
        if (alvo.children.length > 0) { alvo.innerHTML = ""; return; }
        await carregarBase();
        formEnvio(alvo, {
          titulo: `Editar material - ${p.titulo} (v${p.versao + 1})`,
          peca: p,
          aoEnviar: novaPeca => {
            ctx.toast(`Nova versão (v${novaPeca?.versao || (p.versao + 1)}) enviada para a fila de aprovação`);
            carregar();
            if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
          },
          aoCancelar: () => { alvo.innerHTML = ""; },
        });
        return;
      }
      const reacTratada = await tratarCliqueReacao(ev, {
        obterPeca: pid => lista.find(q => q.id === pid),
        sincronizarPeca: novaPeca => {
          const i = lista.findIndex(q => q.id === novaPeca.id);
          if (i >= 0) lista[i] = novaPeca;
        },
        toastFn: ctx.toast,
      });
      if (reacTratada) return;
      const comentBtn = ev.target.closest("[data-enviar-coment]");
      if (comentBtn) {
        const id = comentBtn.dataset.enviarComent;
        const card = ev.target.closest(".pc-card");
        const ta = card ? card.querySelector(`[data-inp-coment="${CSS.escape(id)}"]`) : null;
        const texto = (ta ? ta.value : "").trim();
        if (!texto) { ctx.toast("Escreva um comentário antes de enviar."); ta?.focus(); return; }
        const mencoes = coletarMencoesDoTextarea(ta);
        comentBtn.disabled = true;
        try {
          await api("peca.comentar", { id, comentario: texto, mencoes });
          ctx.toast("Comentário adicionado");
          carregar();
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
        } catch (e) { ctx.toast(e.message || "Erro ao adicionar comentário"); comentBtn.disabled = false; }
        return;
      }
      const delBtn = ev.target.closest("[data-del-peca]");
      if (delBtn) {
        const id = delBtn.dataset.delPeca;
        const p = lista.find(q => q.id === id);
        const senhaMestre = await pedirSenhaMestre("Apagar peça", `Confirme a senha mestre para apagar "${p?.titulo || id}".`);
        if (!senhaMestre) return;
        try { await api("peca.excluir", { id, senhaMestre }); ctx.toast("Peça apagada"); carregar(); if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais(); }
        catch (e) { ctx.toast(e.message); }
        return;
      }
      if (ev.target.closest('[data-x="mostrar-mais"]')) { limite += LIMITE_PAGINA_PECAS; render(); return; }
      if (ev.target.closest('[data-x="apagar-fila"]')) {
        const visiveis = filtradasAtuais();
        if (!visiveis.length) { ctx.toast("Não há peças listadas para apagar."); return; }
        const senhaMestre = await pedirSenhaMestre("Apagar fila de peças", `Você está prestes a apagar ${visiveis.length} peça(s) da fila filtrada atual. Digite a senha mestre para confirmar.`);
        if (!senhaMestre) return;
        try {
          const r = await api("fila.apagar", { ids: visiveis.map(p => p.id), senhaMestre });
          ctx.toast(`${r.apagadas} peça(s) apagada(s) da fila`);
          carregar();
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
        } catch (e) { ctx.toast(e.message); }
        return;
      }
      if (ev.target.closest('[data-x="limpar-filtros-fila"]')) {
        statusAtual = "";
        buscaAtual = "";
        ["f-midia", "f-mencao", "f-per", "f-de", "f-ate", "cli", "rem"].forEach(k => { const x = el.querySelector(`[data-x="${k}"]`); if (x) x.value = ""; });
        if (box("wrap-de")) box("wrap-de").hidden = true;
        if (box("wrap-ate")) box("wrap-ate").hidden = true;
        limite = LIMITE_PAGINA_PECAS;
        render();
        return;
      }
      const btnCli = ev.target.closest("[data-cli-dec]");
      if (btnCli) {
        const decisao = btnCli.dataset.cliDec;
        const card = btnCli.closest("[data-id]");
        const taMot = card.querySelector("[data-cli-motivo]");
        const msgEl = card.querySelector("[data-cli-msg]");
        const motivo = (taMot?.value || "").trim();
        if (decisao === "recusada" && !motivo) {
          if (msgEl) msgEl.textContent = "Escreva o motivo do ajuste pedido pelo cliente.";
          taMot?.focus();
          return;
        }
        card.querySelectorAll("[data-cli-dec]").forEach(b => { b.disabled = true; });
        try {
          await api("peca.decisao-cliente", { id: card.dataset.id, decisao, motivo });
          ctx.toast(decisao === "aprovada" ? "Aprovado pelo cliente! Card movido no Kanban." : "Devolvido para Direção de arte no Kanban.");
          carregar();
        } catch (e) {
          if (msgEl) msgEl.textContent = e.message;
          card.querySelectorAll("[data-cli-dec]").forEach(b => { b.disabled = false; });
        }
        return;
      }
      const btnDec = ev.target.closest("[data-d]"); if (!btnDec) return;
      const d = btnDec.dataset.d;
      const card = btnDec.closest("[data-id]"), taDec = card.querySelector('[data-c="com"]'), com = taDec.value.trim(), msg = card.querySelector('[data-c="msg"]');
      if (d !== "aprovada" && !com) { msg.textContent = "Escreva o comentário."; taDec.focus(); return; }
      const mencoes = coletarMencoesDoTextarea(taDec);
      card.querySelectorAll("[data-d]").forEach(b => { b.disabled = true; });
      try { await api("peca.decidir", { id: card.dataset.id, decisao: d, comentario: com, mencoes }); ctx.toast(ST[d]); carregar(); if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais(); }
      catch (e) { msg.textContent = e.message; card.querySelectorAll("[data-d]").forEach(b => { b.disabled = false; }); }
    });

    el.addEventListener("change", ev => {
      if (ev.target.dataset.x === "f-per") {
        const ehCustom = ev.target.value === "custom";
        if (box("wrap-de")) box("wrap-de").hidden = !ehCustom;
        if (box("wrap-ate")) box("wrap-ate").hidden = !ehCustom;
      }
      if (ev.target.dataset.x && ev.target.dataset.x !== "busca") { limite = LIMITE_PAGINA_PECAS; render(); }
    });
    return carregar;
  }
