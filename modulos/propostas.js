// 01 Atendimento > Propostas (Task #15): Registro comercial de propostas + acesso ao Gerador de PDF legado.
(function () {
  const { esc, br, brl } = window.QZ.fmt;
  const ui = window.QZ.ui;
  const api = window.QZ.criarApi("pro");

  if (!document.getElementById("pro-styles")) {
    const st = document.createElement("style");
    st.id = "pro-styles";
    st.textContent = `
      .pro-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
      .pro-h h2{margin:0;font:700 20px/1.2 var(--display)}.pro-sub{font-size:12.5px;color:var(--ink2)}
      .pro-tabs{display:inline-flex;gap:4px;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:3px}
      .pro-tabs button{border:0;background:transparent;color:var(--ink2);font:600 13px var(--font);padding:6px 12px;border-radius:7px;cursor:pointer}
      .pro-tabs button[aria-selected="true"]{background:var(--blue);color:#fff}
      .pro-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
      .pro-kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
      .pro-kpi b{display:block;font:700 22px/1.1 var(--display);font-variant-numeric:tabular-nums}
      .pro-kpi span{font-size:12.5px;color:var(--ink2)}
      .pro-fbar{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:14px}
      .pro-form{background:var(--card);border:1px solid var(--blue);border-radius:10px;padding:16px;margin-bottom:14px}
      .pro-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
      .pro-grid label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:var(--ink2);font-weight:600}
      .pro-grid .full{grid-column:1/-1}
      .pro-tbl-wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:10px}
      .pro-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
      .pro-tbl th{font-size:12px;color:var(--ink2);font-weight:600;text-align:left;padding:9px 10px;border-bottom:1px solid var(--line)}
      .pro-tbl td{padding:9px 10px;border-bottom:1px solid var(--line2);vertical-align:middle}
      .pro-tbl .num{text-align:right;font-variant-numeric:tabular-nums}
      .pro-acts{display:flex;gap:5px;justify-content:flex-end;flex-wrap:wrap}
    `;
    document.head.appendChild(st);
  }

  let recarregar = null;

  window.QZ.modulo({
    id: "prop",
    iniciar(ctx) {
      const mount = ctx.el.querySelector("#propRegistroMount");
      const legacy = ctx.el.querySelector("#propLegacyWrap");
      if (!mount) return;

      let modo = "registro"; // 'registro' | 'gerador'
      let dados = null;
      let filtroStatus = "";
      let filtroTipo = "";
      let filtroMes = "";
      let busca = "";

      mount.innerHTML = `
        <div class="pro-h">
          <div>
            <h2>Propostas</h2>
            <div class="pro-sub">Controle comercial de propostas enviadas (Contrato, Job extra e Sebraetec) e acesso ao gerador de PDF.</div>
          </div>
          <span style="flex:1"></span>
          <div class="pro-tabs" role="tablist">
            <button type="button" data-modo="registro" aria-selected="true">📋 Registro de Propostas</button>
            <button type="button" data-modo="gerador" aria-selected="false">📄 Gerador de PDF</button>
          </div>
          <button type="button" class="btn primary" id="proNovaBtn">+ Nova proposta</button>
        </div>
        <div id="proRegBox">
          <div id="proKpis" class="pro-kpis"></div>
          <div id="proFormBox"></div>
          <div class="pro-fbar">
            <select id="proFStatus"><option value="">Todos os status</option></select>
            <select id="proFTipo"><option value="">Todos os tipos</option></select>
            <input id="proFMes" type="month" aria-label="Filtrar por mês">
            <input id="proFBusca" placeholder="Buscar cliente ou observação…">
          </div>
          <div id="proLista" class="pro-tbl-wrap">${ui.carregando("Carregando propostas…")}</div>
        </div>`;

      const $ = s => mount.querySelector(s);

      function alternarModo(m) {
        modo = m;
        mount.querySelectorAll("[data-modo]").forEach(b => b.setAttribute("aria-selected", b.dataset.modo === m ? "true" : "false"));
        $("#proRegBox").hidden = m !== "registro";
        $("#proNovaBtn").hidden = m !== "registro";
        if (legacy) legacy.hidden = m !== "gerador";
      }

      const rotuloTipo = id => (dados?.tipos || []).find(t => t.id === id)?.rotulo || id;
      const rotuloStatus = id => (dados?.status || []).find(s => s.id === id)?.rotulo || id;
      const clsStatus = id => (id === "aceita" ? "ok" : id === "recusada" ? "bad" : "warn");

      function renderLista() {
        if (!dados) return;
        const k = dados.kpis || {};
        $("#proKpis").innerHTML = `
          <div class="pro-kpi"><b>${k.enviadas || 0}</b><span>Enviadas (${brl(k.valorEnviadas || 0)})</span></div>
          <div class="pro-kpi"><b style="color:var(--green)">${k.aceitas || 0}</b><span>Aceitas (${brl(k.valorAceitas || 0)})</span></div>
          <div class="pro-kpi"><b style="color:var(--danger)">${k.recusadas || 0}</b><span>Recusadas (${brl(k.valorRecusadas || 0)})</span></div>
          <div class="pro-kpi"><b>${k.taxaConversao || 0}%</b><span>Conversão (aceitas/decididas)</span></div>`;

        const lista = (dados.propostas || []).filter(p => {
          if (filtroStatus && p.status !== filtroStatus) return false;
          if (filtroTipo && p.tipo !== filtroTipo) return false;
          if (filtroMes && !String(p.dataEnvio || "").startsWith(filtroMes)) return false;
          if (busca) {
            const txt = `${p.clienteNome} ${p.obs} ${p.responsavelNome}`.toLowerCase();
            if (!txt.includes(busca)) return false;
          }
          return true;
        });

        if (!lista.length) {
          $("#proLista").innerHTML = ui.vazio("Nenhuma proposta encontrada neste filtro.");
          return;
        }

        $("#proLista").innerHTML = `<table class="pro-tbl">
          <thead><tr><th>Cliente</th><th>Tipo</th><th class="num">Valor</th><th>Envio</th><th>Status</th><th>Responsável</th><th></th></tr></thead>
          <tbody>
            ${lista.map(p => `<tr data-id="${esc(p.id)}">
              <td><b>${esc(p.clienteNome)}</b>${p.obs ? `<div class="pro-sub">${esc(p.obs.slice(0, 90))}</div>` : ""}</td>
              <td><span class="qz-badge">${esc(rotuloTipo(p.tipo))}</span></td>
              <td class="num"><b>${brl(p.valor)}</b></td>
              <td>${br(p.dataEnvio)}</td>
              <td><span class="qz-badge ${clsStatus(p.status)}">${esc(rotuloStatus(p.status))}</span></td>
              <td>${esc(p.responsavelNome || p.criadoPorNome || "—")}</td>
              <td>
                <div class="pro-acts">
                  ${p.status === "enviada" ? `<button type="button" class="btn small" data-st="aceita" title="Marcar como aceita">Aceita</button><button type="button" class="btn small" data-st="recusada" title="Marcar como recusada">Recusada</button>` : ""}
                  ${p.onboardingId ? `<button type="button" class="btn small primary" data-onb="${esc(p.onboardingId)}" title="Abrir cliente no Onboarding">Abrir Onboarding</button>` : ""}
                  <button type="button" class="btn small" data-ed="${esc(p.id)}">Editar</button>
                  <button type="button" class="btn small danger" data-del="${esc(p.id)}">Excluir</button>
                </div>
              </td>
            </tr>`).join("")}
          </tbody>
        </table>`;
      }

      function abrirForm(p) {
        p = p || { tipo: "contrato", status: "enviada", dataEnvio: dados?.hoje || "" };
        const cliOpts = (dados?.clientes || []).map(c => `<option value="${esc(c.nome)}" data-id="${esc(c.id)}">`).join("");
        $("#proFormBox").innerHTML = `<div class="pro-form">
          <h3 style="margin:0 0 10px;font-size:15px">${p.id ? "Editar proposta" : "Registrar proposta enviada"}</h3>
          <div class="pro-grid">
            <label>Tipo<select id="pfTipo">${(dados?.tipos || []).map(t => `<option value="${esc(t.id)}"${p.tipo === t.id ? " selected" : ""}>${esc(t.rotulo)}</option>`).join("")}</select></label>
            <label>Cliente (da Carteira ou prospect)<input id="pfCli" list="pfCliList" value="${esc(p.clienteNome || "")}" placeholder="Nome do cliente"><datalist id="pfCliList">${cliOpts}</datalist></label>
            <label>Valor (R$)<input id="pfVal" type="number" step="0.01" min="0" value="${p.valor ?? ""}"></label>
            <label>Data de envio<input id="pfData" type="date" value="${esc(p.dataEnvio || dados?.hoje || "")}"></label>
            <label>Status<select id="pfSt">${(dados?.status || []).map(s => `<option value="${esc(s.id)}"${p.status === s.id ? " selected" : ""}>${esc(s.rotulo)}</option>`).join("")}</select></label>
            <label class="full">Observações (opcional)<textarea id="pfObs" rows="2">${esc(p.obs || "")}</textarea></label>
          </div>
          <div style="display:flex;gap:8px;align-items:center;margin-top:12px">
            <button type="button" class="btn primary" id="pfSalvar">Salvar</button>
            <button type="button" class="btn" id="pfCancelar">Cancelar</button>
            <span id="pfMsg" class="pro-sub"></span>
          </div>
        </div>`;

        $("#pfCancelar").onclick = () => { $("#proFormBox").innerHTML = ""; };
        $("#pfSalvar").onclick = async () => {
          const nome = ($("#pfCli").value || "").trim();
          const cli = (dados?.clientes || []).find(c => c.nome === nome);
          $("#pfSalvar").disabled = true;
          $("#pfMsg").textContent = "Salvando…";
          try {
            const resp = await api.post("salvar", {
              id: p.id || "",
              tipo: $("#pfTipo").value,
              clienteId: cli ? cli.id : (p.clienteId || ""),
              clienteNome: nome,
              valor: $("#pfVal").value,
              dataEnvio: $("#pfData").value,
              status: $("#pfSt").value,
              obs: $("#pfObs").value,
            });
            ctx.toast(resp?.onboardingCriado ? "Proposta aceita! Onboarding aberto automaticamente" : (p.id ? "Proposta atualizada" : "Proposta registrada"));
            $("#proFormBox").innerHTML = "";
            await carregar();
          } catch (e) {
            $("#pfMsg").textContent = e.message;
            $("#pfSalvar").disabled = false;
          }
        };
      }

      async function carregar() {
        try {
          dados = await api.get("inicio");
          const sAtual = $("#proFStatus").value;
          $("#proFStatus").innerHTML = `<option value="">Todos os status</option>` + (dados.status || []).map(s => `<option value="${esc(s.id)}">${esc(s.rotulo)}</option>`).join("");
          $("#proFStatus").value = sAtual;
          const tAtual = $("#proFTipo").value;
          $("#proFTipo").innerHTML = `<option value="">Todos os tipos</option>` + (dados.tipos || []).map(t => `<option value="${esc(t.id)}">${esc(t.rotulo)}</option>`).join("");
          $("#proFTipo").value = tAtual;
          renderLista();
        } catch (e) {
          $("#proLista").innerHTML = ui.erroBox(e);
        }
      }

      $("#proNovaBtn").onclick = () => abrirForm(null);
      $("#proFStatus").onchange = e => { filtroStatus = e.target.value; renderLista(); };
      $("#proFTipo").onchange = e => { filtroTipo = e.target.value; renderLista(); };
      $("#proFMes").onchange = e => { filtroMes = e.target.value; renderLista(); };
      $("#proFBusca").oninput = e => { busca = e.target.value.trim().toLowerCase(); renderLista(); };

      mount.addEventListener("click", async ev => {
        const mBtn = ev.target.closest("[data-modo]");
        if (mBtn) { alternarModo(mBtn.dataset.modo); return; }

        const tr = ev.target.closest("tr[data-id]");
        if (!tr) return;
        const id = tr.dataset.id;

        const onbBtn = ev.target.closest("[data-onb]");
        if (onbBtn) {
          const onbId = onbBtn.dataset.onb;
          try { localStorage.setItem("onb-sel", onbId); } catch {}
          window.dispatchEvent(new CustomEvent("qz:abrir-onboarding", { detail: { id: onbId } }));
          const tab = document.querySelector('nav.tabs button[data-tab="onb"]');
          if (tab && !tab.hidden) { tab.click(); window.scrollTo({ top: 0 }); }
          return;
        }

        const stBtn = ev.target.closest("[data-st]");
        if (stBtn) {
          try {
            const resp = await api.post("status", { id, status: stBtn.dataset.st });
            ctx.toast(resp?.onboardingCriado
              ? "Proposta aceita! Onboarding aberto automaticamente"
              : `Proposta marcada como ${rotuloStatus(stBtn.dataset.st).toLowerCase()}`);
            await carregar();
          } catch (e) { ctx.toast(e.message); }
          return;
        }

        const edBtn = ev.target.closest("[data-ed]");
        if (edBtn) {
          const p = (dados?.propostas || []).find(x => x.id === id);
          if (p) abrirForm(p);
          return;
        }

        const delBtn = ev.target.closest("[data-del]");
        if (delBtn) {
          if (!delBtn.dataset.armado) { delBtn.dataset.armado = "1"; delBtn.textContent = "Confirmar?"; return; }
          try { await api.post("excluir", { id }); ctx.toast("Proposta excluída"); await carregar(); }
          catch (e) { ctx.toast(e.message); }
        }
      });

      recarregar = carregar;
      carregar();
    },
    aoMostrar() {
      if (recarregar) recarregar();
    },
  });
})();
