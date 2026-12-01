// 01 Atendimento > Briefings (Task #23): Ficha de briefing por cliente com 9 seções fixas, IA e histórico de versões.
(function () {
  const { esc, brHora } = window.QZ.fmt;
  const ui = window.QZ.ui;
  const api = window.QZ.criarApi("bri");

  if (!document.getElementById("bri-styles")) {
    const st = document.createElement("style");
    st.id = "bri-styles";
    st.textContent = `
      .bri-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
      .bri-head h2{margin:0;font:700 20px/1.2 var(--display)}.bri-sub{font-size:12.5px;color:var(--ink2)}
      .bri-layout{display:grid;grid-template-columns:290px minmax(0,1fr);gap:14px;align-items:start}
      @media(max-width:860px){.bri-layout{grid-template-columns:1fr}}
      .bri-side{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;position:sticky;top:12px}
      .bri-clist{display:flex;flex-direction:column;gap:6px;max-height:62vh;overflow:auto;margin-top:10px}
      .bri-cbtn{display:flex;flex-direction:column;gap:4px;text-align:left;width:100%;padding:9px 10px;border:1px solid var(--line2);border-radius:8px;background:var(--surface);cursor:pointer;color:var(--ink);font:inherit;transition:border-color .15s,background .15s}
      .bri-cbtn:hover{border-color:var(--blue)}
      .bri-cbtn.sel{border-color:var(--blue);background:var(--blue-soft)}
      .bri-cmeta{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:var(--ink2)}
      .bri-bar{height:5px;background:var(--line2);border-radius:99px;overflow:hidden;margin-top:2px}
      .bri-bar i{display:block;height:100%;background:var(--blue);border-radius:99px}
      .bri-main{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px 18px}
      .bri-ia{background:var(--blue-soft);border:1.5px dashed var(--blue);border-radius:10px;padding:12px 14px;margin-bottom:14px}
      .bri-sec-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
      .bri-sec{display:flex;flex-direction:column;gap:4px;background:var(--surface);border:1px solid var(--line2);border-radius:8px;padding:10px 12px}
      .bri-sec label{font-weight:700;font-size:13.5px;color:var(--ink)}
      .bri-sec small{font-size:12px;color:var(--ink2);line-height:1.35}
      .bri-sec textarea{min-height:86px;resize:vertical;font-size:13.5px;line-height:1.45}
      .bri-hist{display:flex;flex-direction:column;gap:8px;margin-top:10px}
      .bri-ver{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--line2);border-radius:8px;background:var(--surface)}
    `;
    document.head.appendChild(st);
  }

  function cliInicialDaUrl() {
    const q = new URLSearchParams(location.search).get("cli");
    if (q) return q;
    const h = String(location.hash || "");
    const idx = h.indexOf("?");
    if (idx >= 0) return new URLSearchParams(h.slice(idx + 1)).get("cli") || "";
    return "";
  }

  let recarregarBriefings = null;
  window.QZ.modulo({
    id: "briefings",
    iniciar(ctx) {
      const el = ctx.el;
    let listaClientes = [];
    let secoesDef = [];
    let podeEditar = false;
    let iaAtiva = false;
    let busca = "";
    let filtroStatus = "";
    let cliSelId = cliInicialDaUrl();
    let fichaAtual = null;
    let versoes = [];
    let onboardingSug = null;
    let iaAberta = false;

    el.innerHTML = `
      <div class="bri-head">
        <div>
          <h2>Fichas de Briefing</h2>
          <div class="bri-sub">Cadastro fixo por cliente (independente do mês e do onboarding), com histórico de versões para o Planejamento e Kanban.</div>
        </div>
        <span style="flex:1"></span>
        <span id="briResumoTop" class="bri-sub"></span>
      </div>
      <div class="bri-layout">
        <aside class="bri-side">
          <input id="briBusca" placeholder="Buscar cliente…" style="width:100%;margin-bottom:8px">
          <select id="briFiltro" style="width:100%">
            <option value="">Todos os clientes</option>
            <option value="vazia">Sem ficha</option>
            <option value="parcial">Parciais</option>
            <option value="completa">Completas (9/9)</option>
          </select>
          <div id="briLista" class="bri-clist">${ui.carregando("Carregando clientes…")}</div>
        </aside>
        <section id="briDetalhe" class="bri-main">${ui.vazio("Selecione um cliente à esquerda para visualizar ou editar a ficha de briefing.")}</section>
      </div>`;

    const $ = s => el.querySelector(s);

    function statusBadge(comp) {
      if (!comp || comp.status === "vazia") return `<span class="qz-badge warn">Sem ficha</span>`;
      if (comp.status === "completa") return `<span class="qz-badge ok">9/9</span>`;
      return `<span class="qz-badge">${comp.preenchidas}/${comp.total}</span>`;
    }

    function renderLista() {
      const filtrados = listaClientes.filter(c => {
        if (filtroStatus && (c.completude?.status || "vazia") !== filtroStatus) return false;
        if (busca && !String(c.nome || "").toLowerCase().includes(busca)) return false;
        return true;
      });
      const comFicha = listaClientes.filter(c => c.temFicha).length;
      $("#briResumoTop").textContent = `${comFicha} de ${listaClientes.length} cliente(s) com ficha`;

      if (!filtrados.length) {
        $("#briLista").innerHTML = ui.vazio("Nenhum cliente encontrado.");
        return;
      }
      $("#briLista").innerHTML = filtrados.map(c => {
        const pct = c.completude?.percentual || 0;
        const cor = pct === 100 ? "var(--green)" : pct > 0 ? "var(--blue)" : "transparent";
        return `<button type="button" class="bri-cbtn${c.id === cliSelId ? " sel" : ""}" data-cid="${esc(c.id)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <b style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.nome)}</b>
            ${statusBadge(c.completude)}
          </div>
          <div class="bri-cmeta">
            <span>${esc(c.atendimento || "Sem atendimento")}${c.versaoAtual ? ` · v${c.versaoAtual}` : ""}</span>
            <span>${pct}%</span>
          </div>
          <div class="bri-bar"><i style="width:${pct}%;background:${cor}"></i></div>
        </button>`;
      }).join("");
    }

    function renderDetalhe() {
      const cli = listaClientes.find(c => c.id === cliSelId);
      if (!cli) {
        $("#briDetalhe").innerHTML = ui.vazio("Selecione um cliente à esquerda para visualizar ou editar a ficha de briefing.");
        return;
      }

      const sec = fichaAtual?.secoes || {};
      const comp = fichaAtual?.completude || { preenchidas: 0, total: secoesDef.length || 9, percentual: 0, status: "vazia" };
      const ro = podeEditar ? "" : " readonly";

      const onbHint = onboardingSug && (onboardingSug.clickupUrl || onboardingSug.obs || onboardingSug.segmento)
        ? `<div class="note" style="margin-bottom:14px">
            <b>Referência do Onboarding:</b>
            ${onboardingSug.segmento ? `<span>Segmento: ${esc(onboardingSug.segmento)}.</span> ` : ""}
            ${onboardingSug.clickupUrl ? `<a href="${esc(onboardingSug.clickupUrl)}" target="_blank" rel="noopener">Abrir briefing no ClickUp</a> ` : ""}
            ${onboardingSug.pastaUrl ? `· <a href="${esc(onboardingSug.pastaUrl)}" target="_blank" rel="noopener">Pasta no Drive</a>` : ""}
            ${onboardingSug.obs ? `<div class="bri-sub" style="margin-top:4px">${esc(onboardingSug.obs.slice(0, 300))}</div>` : ""}
          </div>`
        : "";

      const iaBox = podeEditar && iaAtiva && iaAberta
        ? `<div class="bri-ia">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
              <b>✨ Organizar briefing existente com IA</b>
              <button type="button" class="btn small" id="briIaFechar">Fechar</button>
            </div>
            <div class="bri-sub" style="margin-bottom:8px">Cole abaixo o texto do briefing atual (do ClickUp, documento ou WhatsApp). A IA distribui nas 9 seções para você revisar antes de salvar.</div>
            <textarea id="briIaTxt" rows="5" style="width:100%" placeholder="Cole o texto completo do briefing aqui…"></textarea>
            <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap">
              <button type="button" class="btn primary" id="briIaRun">Distribuir nas seções</button>
              ${onboardingSug?.obs ? `<button type="button" class="btn" id="briIaOnb">Puxar observações do Onboarding</button>` : ""}
              <span id="briIaMsg" class="bri-sub"></span>
            </div>
          </div>`
        : "";

      const histHtml = versoes.length
        ? `<details style="margin-top:18px" ${versoes.length <= 3 ? "" : ""}>
            <summary style="cursor:pointer;font-weight:700;font-size:14px">🕒 Histórico de versões (${versoes.length})</summary>
            <div class="bri-hist">
              ${versoes.map(v => `<div class="bri-ver">
                <div>
                  <b>v${v.versao}</b> · <span class="bri-sub">${brHora(v.criadoEm)} por ${esc(v.criadoPorNome || v.criadoPorLogin || "—")}</span>
                  <div class="bri-sub">${esc(v.resumoAlteracao || "Alteração registrada")}</div>
                </div>
                ${podeEditar ? `<button type="button" class="btn small" data-restaurar="${v.versao}">Carregar no editor</button>` : ""}
              </div>`).join("")}
            </div>
          </details>`
        : "";

      $("#briDetalhe").innerHTML = `
        <div class="bri-head" style="margin-bottom:10px">
          <div>
            <h2 style="font-size:18px">${esc(cli.nome)}</h2>
            <div class="bri-sub">
              ${fichaAtual ? `Versão <b>v${fichaAtual.versaoAtual}</b> · atualizado em ${brHora(fichaAtual.atualizadoEm)} por ${esc(fichaAtual.atualizadoPorNome || "—")}` : "Ficha ainda não criada"}
              · ${comp.preenchidas}/${comp.total} seções (${comp.percentual}%)
            </div>
          </div>
          <span style="flex:1"></span>
          ${!podeEditar ? `<span class="qz-badge">Modo leitura</span>` : ""}
          ${podeEditar && iaAtiva ? `<button type="button" class="btn" id="briIaToggle">✨ Organizar com IA</button>` : ""}
        </div>
        ${onbHint}
        ${iaBox}
        <div class="bri-sec-grid">
          ${secoesDef.map(s => `<div class="bri-sec">
            <label for="bri_s_${esc(s.id)}">${esc(s.titulo)}</label>
            <small>${esc(s.dica)}</small>
            <textarea id="bri_s_${esc(s.id)}" data-sec="${esc(s.id)}"${ro} placeholder="${podeEditar ? "Escreva aqui…" : "Não preenchido"}">${esc(sec[s.id] || "")}</textarea>
          </div>`).join("")}
        </div>
        ${podeEditar ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line2)">
          <input id="briResumo" placeholder="Resumo desta alteração (opcional, ex.: Ajuste pós-reunião)" style="flex:1;min-width:220px">
          <button type="button" class="btn primary" id="briSalvar">Salvar nova versão</button>
          <span id="briMsg" class="bri-sub"></span>
        </div>` : ""}
        ${histHtml}`;

      if (podeEditar) {
        $("#briIaToggle")?.addEventListener("click", () => { iaAberta = !iaAberta; renderDetalhe(); });
        $("#briIaFechar")?.addEventListener("click", () => { iaAberta = false; renderDetalhe(); });
        $("#briIaOnb")?.addEventListener("click", () => {
          if ($("#briIaTxt") && onboardingSug?.obs) $("#briIaTxt").value = onboardingSug.obs;
        });
        $("#briIaRun")?.addEventListener("click", async () => {
          const texto = ($("#briIaTxt")?.value || "").trim();
          if (texto.length < 15) { $("#briIaMsg").textContent = "Cole pelo menos 15 caracteres do briefing."; return; }
          $("#briIaRun").disabled = true;
          $("#briIaMsg").textContent = "Organizando nas 9 seções…";
          try {
            const r = await api.post("estruturar", { clienteNome: cli.nome, texto });
            for (const s of secoesDef) {
              const inp = $(`#bri_s_${s.id}`);
              if (inp && r.secoes?.[s.id] != null) inp.value = r.secoes[s.id];
            }
            $("#briIaMsg").textContent = "Pronto! Revise as seções abaixo e clique em Salvar nova versão.";
          } catch (e) {
            $("#briIaMsg").textContent = e.message;
          } finally {
            $("#briIaRun").disabled = false;
          }
        });
        $("#briSalvar")?.addEventListener("click", async () => {
          const secoes = {};
          for (const s of secoesDef) secoes[s.id] = $(`#bri_s_${s.id}`)?.value || "";
          $("#briSalvar").disabled = true;
          $("#briMsg").textContent = "Salvando…";
          try {
            const r = await api.post("salvar", {
              clienteId: cli.id,
              clienteNome: cli.nome,
              secoes,
              resumoAlteracao: $("#briResumo")?.value || "",
            });
            ctx.toast(`Briefing salvo (v${r.versao})`);
            iaAberta = false;
            await carregarInicio();
            await abrirCliente(cli.id);
          } catch (e) {
            $("#briMsg").textContent = e.message;
            $("#briSalvar").disabled = false;
          }
        });
      }
    }

    async function abrirCliente(clienteId) {
      cliSelId = clienteId;
      renderLista();
      $("#briDetalhe").innerHTML = ui.carregando("Carregando ficha de briefing…");
      try {
        const r = await api.get("ler", { clienteId });
        fichaAtual = r.ficha || null;
        versoes = r.versoes || [];
        onboardingSug = r.onboardingSugestao || null;
        renderDetalhe();
      } catch (e) {
        $("#briDetalhe").innerHTML = ui.erroBox(e);
      }
    }

    async function carregarInicio() {
      try {
        const r = await api.get("inicio");
        listaClientes = r.clientes || [];
        secoesDef = r.secoes || [];
        podeEditar = !!r.podeEditar;
        iaAtiva = !!r.ia;
        if (!cliSelId && listaClientes.length) cliSelId = listaClientes[0].id;
        renderLista();
        if (cliSelId) await abrirCliente(cliSelId);
        else renderDetalhe();
      } catch (e) {
        $("#briLista").innerHTML = ui.erroBox(e);
      }
    }

    $("#briBusca").addEventListener("input", e => { busca = e.target.value.trim().toLowerCase(); renderLista(); });
    $("#briFiltro").addEventListener("change", e => { filtroStatus = e.target.value; renderLista(); });
    el.addEventListener("click", ev => {
      const btn = ev.target.closest("[data-cid]");
      if (btn) {
        iaAberta = false;
        abrirCliente(btn.dataset.cid);
        return;
      }
      const rest = ev.target.closest("[data-restaurar]");
      if (rest && podeEditar) {
        const vNum = Number(rest.dataset.restaurar);
        const vObj = versoes.find(x => x.versao === vNum);
        if (vObj) {
          for (const s of secoesDef) {
            const inp = $(`#bri_s_${s.id}`);
            if (inp) inp.value = vObj.secoes?.[s.id] || "";
          }
          if ($("#briResumo")) $("#briResumo").value = `Restaurado da versão v${vNum}`;
          ctx.toast(`Conteúdo da v${vNum} carregado no editor. Clique em Salvar para confirmar.`);
        }
      }
    });

    recarregarBriefings = carregarInicio;
    carregarInicio();
    },
    aoMostrar() {
      if (recarregarBriefings) recarregarBriefings();
    },
  });
})();
