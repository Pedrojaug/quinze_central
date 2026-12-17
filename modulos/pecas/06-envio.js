  // ======================================================================
  // ENVIO (remetente: vê, acompanha ajustes e reenvia suas peças)
  // ======================================================================
  function envio(ctx) {
    const el = ctx.el;
    const lerModo = () => { try { return localStorage.getItem("qz_pecas_modo_envio") === "grade" ? "grade" : "detalhada"; } catch { return "detalhada"; } };
    const salvarModo = m => { try { localStorage.setItem("qz_pecas_modo_envio", m); } catch {} };

    let statusAtual = "";
    let buscaAtual = "";
    let filtrosAbertos = false;
    let modoVisao = lerModo();
    let lista = [], limite = LIMITE_PAGINA_PECAS, ultAssinatura = null;
    let timerBusca = null;

    el.innerHTML = `<div class="pc-h"><div><h2>Envio de peças</h2><div class="pc-sub">Escolha o cliente, anexe o material (ou cole com Ctrl+V) e envie para a fila de aprovação.</div></div><span class="sp"></span>
      <button class="btn primary" type="button" data-x="nova">+ Nova peça</button></div>
      <div data-box="notif-mencoes"></div>
      <div data-box="ajustes-topo"></div>
      <div data-box="form"></div>
      <div class="pc-toolbar">
        <div data-box="tb-main"></div>
        <div class="pc-flt-drawer" data-box="flt-drawer" hidden>
          <label>Cliente<select data-x="cli"><option value="">Todos</option></select></label>
          <label>Tipo de peça<select data-x="f-midia"><option value="">Todos</option><option value="online">Online</option><option value="offline">Offline</option></select></label>
          <button class="btn small" type="button" data-x="limpar-filtros-envio">Limpar filtros</button>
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
    const contarFiltrosSecundarios = () => [fv("cli"), fv("f-midia")].filter(Boolean).length;
    const baseSemStatus = () => {
      const fMidia = fv("f-midia");
      const fCli = fv("cli");
      return lista.filter(p =>
        (!fMidia || (p.tipoMidia || "online") === fMidia) &&
        (!fCli || p.clienteId === fCli) &&
        pecaBateBusca(p, buscaAtual)
      );
    };

    function renderFaixaAjustes() {
      const alvo = box("ajustes-topo");
      if (!alvo) return;
      const pendentesAjuste = lista.filter(p => p.status === "alteracao_solicitada" || p.statusCliente === "recusada_cliente");
      if (!pendentesAjuste.length) { alvo.innerHTML = ""; return; }
      alvo.innerHTML = `<div class="pc-aj-strip">
        <div class="pc-aj-head"><span>🛠️ ${pendentesAjuste.length} peça${pendentesAjuste.length === 1 ? "" : "s"} sua${pendentesAjuste.length === 1 ? "" : "s"} aguardando ajuste</span></div>
        ${pendentesAjuste.slice(0, 5).map(p => {
          const ultMot = (p.historico || []).slice().reverse().find(h => ["alteracao_solicitada", "recusada_cliente"].includes(h.tipo) && h.comentario);
          return `<div class="pc-aj-row">
            <div class="pc-aj-info">
              <div><b>${esc(p.titulo)}</b> <span class="pc-cli">${esc(p.clienteNome)}</span></div>
              ${ultMot ? `<div class="pc-aj-mot" title="${esc(ultMot.comentario)}">${esc(resolverInfoUsuario(ultMot.por).nome)}: ${esc(ultMot.comentario)}</div>` : ""}
            </div>
            <button class="btn small primary" type="button" data-x="reenviar" data-id="${esc(p.id)}">Enviar v${p.versao + 1}</button>
          </div>`;
        }).join("")}
      </div>`;
    }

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
      const minhas = (todasPecas || []).filter(p => p.minha);
      const sig = assinaturaListaPecas(minhas);
      if (silencioso && sig === ultAssinatura) return;
      if (silencioso && usuarioInteragindoEm(el)) return;
      lista = minhas;
      ultAssinatura = sig;
      const uniq = f => [...new Map(lista.map(f)).entries()].sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
      opcoes(el.querySelector('[data-x="cli"]'), uniq(p => [p.clienteId, p.clienteNome]));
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

    function render() {
      const baseF = baseSemStatus();
      atualizarToolbar(baseF);
      renderFaixaAjustes();
      const l = statusAtual ? baseF.filter(p => p.status === statusAtual) : baseF;
      const visiveis = l.slice(0, limite);
      if (box("notif-mencoes")) box("notif-mencoes").innerHTML = renderPainelNotificacoesMencoes(lista);
      renderizarListaPecasIncremental(box("lista"), visiveis, {
        modoGrade: modoVisao === "grade",
        montarCard: p => modoVisao === "grade"
          ? cartaoGrade(p)
          : cartao(p, ["aprovada", "reprovada", "alteracao_solicitada"].includes(p.status)
              ? `<div class="pc-bar"><button class="btn primary" type="button" data-x="reenviar" data-id="${esc(p.id)}">${p.status === "aprovada" ? "✏️ Editar material (v" + (p.versao + 1) + ")" : "Enviar nova versão (v" + (p.versao + 1) + ")"}</button></div><div data-box="re-${esc(p.id)}"></div>`
              : ""),
        rodapeHtml: rodapePaginacao(l.length, visiveis.length),
        vazioHtml: `<div class="pc-card pc-vazio">${lista.length ? "Nenhuma peça encontrada com esses filtros." : "Você ainda não enviou peças (ou as enviadas já passaram de " + (base?.retencaoDias || 7) + " dias)."}</div>`,
      });
      if (modoVisao === "detalhada") resolverMetadadosDrivePendentes(visiveis, el);
    }

    function focarPecaDetalhada(pid) {
      if (modoVisao !== "detalhada") { modoVisao = "detalhada"; salvarModo("detalhada"); }
      let card = el.querySelector(`#peca-card-${CSS.escape(pid)}`);
      if (!card || card.classList.contains("pc-gal-card")) {
        statusAtual = "";
        buscaAtual = "";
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
      if (ev.target.closest('[data-x="limpar-filtros-envio"]')) {
        statusAtual = ""; buscaAtual = "";
        ["cli", "f-midia"].forEach(k => { const x = el.querySelector(`[data-x="${k}"]`); if (x) x.value = ""; });
        limite = LIMITE_PAGINA_PECAS; render(); return;
      }
      const gal = ev.target.closest("[data-gal-abrir]");
      if (gal) { focarPecaDetalhada(gal.dataset.galAbrir); return; }
      const cmp = ev.target.closest("[data-comparar-peca]");
      if (cmp) { const p = lista.find(q => q.id === cmp.dataset.compararPeca); if (p) abrirComparadorVersoes(p); return; }
      if (ev.target.closest('[data-x="mostrar-mais"]')) { limite += LIMITE_PAGINA_PECAS; render(); return; }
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
      const editBtn = ev.target.closest('[data-x="editar-peca"], [data-x="reenviar"]');
      if (editBtn) {
        const id = editBtn.dataset.id || editBtn.closest("[data-id]")?.dataset.id;
        const p = lista.find(q => q.id === id);
        if (!p) return;
        if (modoVisao === "grade") focarPecaDetalhada(id);
        const alvo = el.querySelector(`[data-box="re-${CSS.escape(id)}"]`) || el.querySelector(`[data-box="edit-${CSS.escape(id)}"]`) || box("form");
        if (!alvo) return;
        if (alvo.children.length > 0 && alvo !== box("form")) { alvo.innerHTML = ""; return; }
        try { await carregarBase(); } catch (e) { ctx.toast(e.message); return; }
        formEnvio(alvo, {
          titulo: p.status === "aprovada" ? `Editar material - ${p.titulo} (v${p.versao + 1})` : `Nova versão de "${p.titulo}" (v${p.versao + 1})`,
          peca: p,
          aoEnviar: novaPeca => {
            ctx.toast(`Versão v${novaPeca?.versao || (p.versao + 1)} enviada`);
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
        try { await api("peca.excluir", { id, senhaMestre }); ctx.toast("Peça apagada"); carregar(); }
        catch (e) { ctx.toast(e.message); }
        return;
      }
      if (ev.target.closest('[data-x="nova"]')) {
        try { await carregarBase(); } catch (e) { ctx.toast(e.message); return; }
        formEnvio(box("form"), { titulo: "Nova peça", aoEnviar: () => { ctx.toast("Peça enviada para a fila"); carregar(); } });
      }
    });

    el.addEventListener("change", ev => { if (ev.target.dataset.x && ev.target.dataset.x !== "busca") { limite = LIMITE_PAGINA_PECAS; render(); } });
    return carregar;
  }
