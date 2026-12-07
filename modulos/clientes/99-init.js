// Cadastro único de clientes (Task #24) — 99-init.js: inicializa a tela unificada em Atendimento (#briefings) e Administrativo (#clientes_adm).
function ccCriarControlador(ctx, { titulo = "Cadastro de clientes", abaPadrao = "dados" } = {}) {
  ccInjetarEstilos();
  const el = ctx.el;

  const st = {
    ctx,
    el,
    dados: null,
    selId: ccParamDaUrl("cli") || "",
    subAba: ccParamDaUrl("aba") || abaPadrao,
    busca: "",
    filtroStatus: "ativo",
    filtroExtra: "",
    modoNovo: false,
    detalhe: null,
    rascunho: ccCriarRascunho(null),
    iaAberta: false,
  };

  el.innerHTML = `
    <div class="cc-head">
      <div>
        <h2>${esc(titulo)}</h2>
        <div class="cc-sub">Ficha única por cliente: dados cadastrais, contatos, responsáveis, links (sem senhas) e briefing integrados.</div>
      </div>
      <span style="flex:1"></span>
      <span class="cc-sub" data-cc="resumo-top"></span>
      <button type="button" class="btn" data-cc="sync" hidden title="Importar clientes novos da Carteira/Onboarding sem sobrescrever edições">🔄 Sincronizar</button>
      <button type="button" class="btn primary" data-cc="novo" hidden>+ Novo cliente</button>
    </div>
    <div class="cc-layout">
      <aside class="cc-side">
        <div class="cc-side-f">
          <input type="search" data-cc="busca" placeholder="Buscar por nome, CNPJ ou cidade…">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
            <select data-cc="f-status">
              <option value="ativo" selected>Ativos</option>
              <option value="inativo">Inativos</option>
              <option value="">Todos</option>
            </select>
            <select data-cc="f-extra">
              <option value="">Filtro extra…</option>
              <option value="cad_incompleto">Cadastro incompleto</option>
              <option value="sem_briefing">Sem briefing</option>
              <option value="sem_contrato" hidden>Sem contrato vigente</option>
            </select>
          </div>
        </div>
        <div class="cc-clist" data-cc="lista">${ccUi.carregando("Carregando cadastro…")}</div>
      </aside>
      <section class="cc-main" data-cc="detalhe">${ccUi.vazio("Selecione um cliente à esquerda para visualizar ou editar o cadastro.")}</section>
    </div>`;

  function renderDetalhe() {
    const box = el.querySelector("[data-cc='detalhe']");
    if (!box || !st.dados) return;
    if (!st.modoNovo && !st.selId) {
      box.innerHTML = ccUi.vazio("Selecione um cliente à esquerda para visualizar ou editar o cadastro.");
      return;
    }

    const perms = st.dados.permissoes || {};
    const cli = st.detalhe?.cliente;
    if (!st.modoNovo && !cli) {
      box.innerHTML = ccUi.carregando("Carregando ficha do cliente…");
      return;
    }

    const subAbas = [
      ["dados", "🏢 Dados & Contatos"],
      ["links", "🔗 Responsáveis & Links"],
      ["briefing", `📝 Briefing (${st.detalhe?.briefing?.completude?.preenchidas || 0}/${st.dados.secoesBriefing?.length || 9})`],
      ...(perms.podeVerComercial ? [["comercial", "💼 Comercial & Contratos"]] : []),
    ];
    if (!subAbas.some(([id]) => id === st.subAba)) st.subAba = "dados";

    let corpo = "";
    if (st.subAba === "dados") corpo = ccRenderAbaDados(st);
    else if (st.subAba === "links") corpo = ccRenderAbaLinks(st);
    else if (st.subAba === "briefing") corpo = ccRenderAbaBriefing(st);
    else if (st.subAba === "comercial") corpo = ccRenderAbaComercial(st);

    const topoNome = st.modoNovo ? "Novo cliente" : (cli?.nome || st.rascunho.nome);
    const topoSub = st.modoNovo
      ? "Preencha os dados iniciais e clique em Criar cliente."
      : [cli?.razaoSocial, cli?.documento, cli?.cidade && `${cli.cidade}${cli.uf ? "/" + cli.uf : ""}`].filter(Boolean).join(" · ") || "Cadastro pronto para completar";

    box.innerHTML = `
      <div class="cc-cli-top">
        <div>
          <h3>${esc(topoNome)}</h3>
          <div class="cc-sub">${esc(topoSub)}</div>
        </div>
        ${!st.modoNovo && cli ? `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="qz-badge qz-badge-${cli.status === "ativo" ? "ok" : "neutro"}">${cli.status === "ativo" ? "Ativo" : "Inativo"}</span>
          ${ccBadgeCompletude(cli.completudeCadastro, "Cadastro vazio")}
        </div>` : ""}
      </div>
      <div class="cc-subtabs" role="tablist">
        ${subAbas.map(([id, rot]) => `<button type="button" role="tab" data-cc-sub="${esc(id)}" aria-selected="${st.subAba === id ? "true" : "false"}">${esc(rot)}</button>`).join("")}
      </div>
      <div data-cc="sub-corpo">${corpo}</div>`;
  }

  async function selecionarCliente(id, subAbaOpcional) {
    st.modoNovo = false;
    st.selId = id;
    st.iaAberta = false;
    if (subAbaOpcional) st.subAba = subAbaOpcional;
    st.detalhe = null;
    ccRenderLista(st);
    renderDetalhe();
    try {
      st.detalhe = await ccApi.get("ler", { id });
      st.rascunho = ccCriarRascunho(st.detalhe.cliente);
      renderDetalhe();
    } catch (e) {
      const box = el.querySelector("[data-cc='detalhe']");
      if (box) box.innerHTML = ccUi.erroBox(e);
    }
  }

  async function carregar(opcoes = {}) {
    try {
      st.dados = await ccApi.get("inicio", opcoes.sync ? { sync: "1" } : {});
      if (!st.modoNovo) {
        const existeSel = st.selId && (st.dados.clientes || []).some(c => c.id === st.selId);
        if (!existeSel) st.selId = st.dados.clientes?.[0]?.id || "";
      }
      ccRenderLista(st);
      if (!st.modoNovo && st.selId) await selecionarCliente(st.selId);
      else renderDetalhe();
    } catch (e) {
      const box = el.querySelector("[data-cc='lista']");
      if (box) box.innerHTML = ccUi.erroBox(e);
    }
  }

  el.addEventListener("input", ev => {
    if (ev.target.matches("[data-cc='busca']")) { st.busca = ev.target.value; ccRenderLista(st); return; }
    if (ev.target.dataset.ccF) ccAplicarCampoRascunho(st.rascunho, ev.target.dataset.ccF, ev.target.value);
  });

  el.addEventListener("change", ev => {
    if (ev.target.matches("[data-cc='f-status']")) { st.filtroStatus = ev.target.value; ccRenderLista(st); return; }
    if (ev.target.matches("[data-cc='f-extra']")) { st.filtroExtra = ev.target.value; ccRenderLista(st); return; }
    if (ev.target.dataset.ccF) ccAplicarCampoRascunho(st.rascunho, ev.target.dataset.ccF, ev.target.value);
  });

  el.addEventListener("click", async ev => {
    const btnSel = ev.target.closest("[data-cc-sel]");
    if (btnSel) { await selecionarCliente(btnSel.dataset.ccSel); return; }

    const btnSub = ev.target.closest("[data-cc-sub]");
    if (btnSub) { st.subAba = btnSub.dataset.ccSub; renderDetalhe(); return; }

    if (ev.target.closest("[data-cc='novo']")) {
      st.modoNovo = true;
      st.selId = "";
      st.detalhe = null;
      st.subAba = "dados";
      st.rascunho = ccCriarRascunho(null);
      ccRenderLista(st);
      renderDetalhe();
      return;
    }

    if (ev.target.closest("[data-cc='sync']")) {
      const btn = ev.target.closest("[data-cc='sync']");
      btn.disabled = true;
      try {
        const r = await ccApi.post("sincronizar", {});
        ctx.toast(`Sincronizado: ${r.importados || 0} importado(s), ${r.contratosVinculados || 0} contrato(s) vinculado(s).`);
        await carregar();
      } catch (e) { ctx.toast(e.message); }
      finally { btn.disabled = false; }
      return;
    }

    if (ev.target.closest("[data-cc='salvar-cadastro']")) {
      const btn = ev.target.closest("[data-cc='salvar-cadastro']");
      const msg = el.querySelector("[data-cc='msg-cadastro']");
      btn.disabled = true;
      if (msg) msg.textContent = "Salvando…";
      try {
        const payload = { ...st.rascunho };
        if (!st.dados?.permissoes?.podeVerComercial) delete payload.comercial;
        const r = await ccApi.post("salvar", payload);
        ctx.toast(st.modoNovo ? "Cliente cadastrado!" : "Cadastro atualizado!");
        st.modoNovo = false;
        st.selId = r.cliente.id;
        await carregar();
      } catch (e) {
        if (msg) msg.textContent = e.message;
        ctx.toast(e.message);
        btn.disabled = false;
      }
      return;
    }

    if (ev.target.closest("[data-cc='bri-ia-toggle']")) { st.iaAberta = !st.iaAberta; renderDetalhe(); return; }
    if (ev.target.closest("[data-cc='bri-ia-fechar']")) { st.iaAberta = false; renderDetalhe(); return; }

    if (ev.target.closest("[data-cc='bri-ia-run']")) {
      const btn = ev.target.closest("[data-cc='bri-ia-run']");
      const msg = el.querySelector("[data-cc='bri-ia-msg']");
      const texto = el.querySelector("[data-cc='bri-ia-txt']")?.value.trim() || "";
      if (texto.length < 15) { if (msg) msg.textContent = "Cole pelo menos 15 caracteres do briefing."; return; }
      btn.disabled = true;
      if (msg) msg.textContent = "Organizando com a IA…";
      try {
        const r = await ccApi.post("briefing.estruturar", { clienteNome: st.rascunho.nome, texto });
        for (const [k, v] of Object.entries(r.secoes || {})) {
          const ta = el.querySelector(`[data-cc-bri="${k}"]`);
          if (ta && v) ta.value = v;
        }
        st.iaAberta = false;
        ctx.toast("Briefing distribuído! Revise e clique em Salvar ficha.");
      } catch (e) {
        if (msg) msg.textContent = e.message;
        btn.disabled = false;
      }
      return;
    }

    const verBtn = ev.target.closest("[data-cc-bri-ver]");
    if (verBtn) {
      const vNum = Number(verBtn.dataset.ccBriVer);
      const ver = (st.detalhe?.briefing?.versoes || []).find(x => x.versao === vNum);
      if (ver) {
        for (const [k, val] of Object.entries(ver.secoes || {})) {
          const ta = el.querySelector(`[data-cc-bri="${k}"]`);
          if (ta) ta.value = val || "";
        }
        ctx.toast(`Versão v${vNum} carregada no editor. Clique em Salvar para confirmar.`);
      }
      return;
    }

    if (ev.target.closest("[data-cc='bri-salvar']")) {
      const btn = ev.target.closest("[data-cc='bri-salvar']");
      const msg = el.querySelector("[data-cc='bri-msg']");
      const secoes = {};
      el.querySelectorAll("[data-cc-bri]").forEach(ta => { secoes[ta.dataset.ccBri] = ta.value.trim(); });
      const resumoAlteracao = el.querySelector("[data-cc='bri-resumo']")?.value.trim() || "";
      btn.disabled = true;
      if (msg) msg.textContent = "Salvando versão…";
      try {
        const r = await ccApi.post("briefing.salvar", {
          clienteId: st.selId,
          clienteNome: st.rascunho.nome,
          secoes,
          resumoAlteracao,
        });
        ctx.toast(`Briefing salvo (v${r.versaoAtual})!`);
        await carregar();
      } catch (e) {
        if (msg) msg.textContent = e.message;
        btn.disabled = false;
      }
    }
  });

  window.addEventListener("qz:abrir-cliente", ev => {
    const cid = ev?.detail?.id;
    if (!cid) return;
    selecionarCliente(cid, ev?.detail?.aba || "dados");
  });

  carregar();
  return { recarregar: () => carregar(), selecionarCliente };
}

let ccInstAtend = null;
let ccInstAdm = null;

window.QZ.modulo({
  id: "briefings",
  iniciar(ctx) {
    ccInstAtend = ccCriarControlador(ctx, { titulo: "Cadastro de clientes", abaPadrao: "dados" });
  },
  aoMostrar() {
    if (ccInstAtend) ccInstAtend.recarregar();
  },
});

window.QZ.modulo({
  id: "clientes_adm",
  iniciar(ctx) {
    ccInstAdm = ccCriarControlador(ctx, { titulo: "Clientes (Cadastro único)", abaPadrao: "dados" });
  },
  aoMostrar() {
    if (ccInstAdm) ccInstAdm.recarregar();
  },
});
