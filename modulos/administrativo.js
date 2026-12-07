// 03 Administrativo: Contratos, Pessoal e Férias (só mestre e gestão; assinatura de documentos arquivada).
// Os dados não passam pela sincronização: tudo vem e vai pela rota /api/m?r=adm/..., que confere a permissão.
// Um arquivo só para as quatro abas (o carregador chama este script uma vez por aba; o guarda evita duplicar).
(function () {
  if (window.__qzAdm) return; window.__qzAdm = true;

  // ---------- Ajudas ----------
  const { esc, br, brHora } = QZ.fmt;
  const brl = v => (v == null || v === "" ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
  const pct = v => (v == null ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + "%");
  const kb = n => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  async function api(r, body) {
    try { return await QZ.api("adm", r, body); }
    catch (e) {
      const d = e.dados || {};
      const msg = d.msg || MSG[e.code] || (e.status === 404 ? "Rota ou recurso não encontrado (404)." : e.status === 413 ? "Arquivo muito grande para o servidor (413)." : e.status === 504 ? "Tempo limite esgotado ao processar (504)." : e.message);
      throw Object.assign(new Error(msg), { code: e.code, status: e.status, dados: d });
    }
  }
  const MSG = { sem_acesso: "Sem permissão.", arquivo_grande: "O arquivo passa de 3 MB.", tipo_invalido: "Tipo de arquivo não aceito (use PDF, Word, imagem).",
    pdf_invalido: "O arquivo não parece ser um PDF válido.", sem_arquivo: "Anexe o arquivo.", arquivo_vazio: "O arquivo está vazio." };
  const lerArquivo = file => new Promise((ok, erro) => {
    if (!file) return ok(null);
    if (file.size > 3 * 1024 * 1024) return erro(new Error(MSG.arquivo_grande));
    const fr = new FileReader();
    fr.onload = () => ok({ nome: file.name, b64: String(fr.result).split(",")[1] || "" });
    fr.onerror = () => erro(new Error("Não deu para ler o arquivo."));
    fr.readAsDataURL(file);
  });
  const link = (r, texto) => `<a class="btn" href="/api/m?r=adm/${r}" target="_blank" rel="noopener">${texto}</a>`;
  const vazio = (n, txt) => `<tr><td colspan="${n}" class="empty">${txt}</td></tr>`;
  const erroEl = (el, e) => { el.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; };

  if (!document.getElementById("qzAdmCss")) {
    const st = document.createElement("style"); st.id = "qzAdmCss";
    st.textContent = `
      .adm-h{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px}
      .adm-h h2{margin:0}.adm-h .sp{flex:1}
      .adm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
      .adm-kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
      .adm-kpi b{display:block;font:700 26px/1 var(--display);font-variant-numeric:tabular-nums}
      .adm-kpi span{font-size:13px;color:var(--ink2)}
      .adm-kpi.warn b{color:var(--warn)}.adm-kpi.bad b{color:var(--danger)}
      .adm-tbl{width:100%;border-collapse:collapse;font-size:14px}
      .adm-tbl th{font-size:12.5px;color:var(--ink2);font-weight:600;text-align:left;padding:8px;border-bottom:1px solid var(--line);white-space:nowrap}
      .adm-tbl td{padding:8px;border-bottom:1px solid var(--line2);vertical-align:top}
      .adm-tbl .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .adm-tbl .acts{white-space:nowrap;text-align:right}.adm-tbl .acts .btn{padding:4px 9px;font-size:13px;min-height:0;margin-left:4px}
      .adm-wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:10px}
      .st{font-size:12px;padding:2px 8px;border-radius:20px;white-space:nowrap;font-weight:600}
      .st.vigente,.st.assinado,.st.enviado{background:var(--green-soft);color:var(--green)}
      .st.vencendo,.st.pendente{background:var(--amber-soft);color:var(--amber)}
      .st.vencido,.st.erro{background:var(--danger-soft);color:var(--danger)}
      .st.pendente_renovacao{background:var(--warn-soft);color:var(--warn)}
      .st.renovado_automaticamente{background:var(--blue-soft);color:var(--blue-dk)}
      .adm-form{background:var(--card);border:1px solid var(--blue);border-radius:10px;padding:16px 18px;margin-bottom:16px}
      .adm-form h3{margin:0 0 12px}
      .adm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
      .adm-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink2)}
      .adm-grid label.ck{flex-direction:row;align-items:center;gap:8px;color:var(--ink)}
      .adm-grid .full{grid-column:1/-1}
      .adm-bar{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;align-items:center}
      .adm-hist{font-size:13px;color:var(--ink2);margin:10px 0 0;padding-left:18px}
      .adm-cal{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:14px}
      .adm-mes{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px}
      .adm-mes h4{margin:0 0 8px;font-size:14px;text-transform:capitalize}
      .adm-dias{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;font-size:12px;text-align:center}
      .adm-dias span{padding:4px 0;border-radius:4px}.adm-dias .h{color:var(--ink2);font-weight:600}
      .adm-dias .f{background:var(--blue);color:#fff;font-weight:600}
      .adm-ia-box{background:var(--blue-soft);border:1.5px dashed var(--blue);border-radius:10px;padding:12px 16px;margin-bottom:14px;transition:background .15s}
      .adm-ia-box.dragover{background:var(--blue-soft)}
      .campo-ia{border-color:var(--blue)!important;background:var(--blue-soft)!important;box-shadow:0 0 0 2px var(--blue-soft)}
      .adm-sub{font-size:12.5px;color:var(--ink2)}`;
    document.head.appendChild(st);
  }

  // ======================================================================
  // CONTRATOS
  // ======================================================================
  const ST_C = { vigente: "Vigente", vencendo: "Vencendo", vencido: "Vencido", pendente_renovacao: "Pendente de renovação", renovado_automaticamente: "Renovado automaticamente", sem_datas: "Sem datas" };
  function contratos(ctx) {
    const el = ctx.el;
    let dados = null, filtro = "", busca = "";
    el.innerHTML = `
      <div class="adm-h"><div><h2>Contratos</h2><div class="adm-sub">Contratos em controle, status, renovações e reajuste pelo IGP-M.</div></div><span class="sp"></span>
        <button class="btn" type="button" data-a="importar" title="Cria os contratos a partir dos onboardings que já têm contrato anexado, sem duplicar">Importar contratos dos onboardings existentes</button>
        <button class="btn primary" type="button" data-a="novo">Novo contrato</button></div><div id="cImp"></div>
      <div id="cKpis" class="adm-kpis"></div><div id="cProx"></div><div id="cForm"></div>
      <div class="adm-h"><select id="cFiltro"><option value="">Todos os status</option><option value="__conferir">A conferir (veio do onboarding)</option>${Object.entries(ST_C).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
        <input id="cBusca" placeholder="Buscar contraparte" style="min-width:220px"></div>
      <div class="adm-wrap"><table class="adm-tbl"><thead><tr><th>Contraparte</th><th>Tipo</th><th class="num">Valor mensal</th><th>Início</th><th>Data final</th><th>Renov. autom.</th><th>Status</th><th></th></tr></thead><tbody id="cRows"><tr><td colspan="8" class="empty">Carregando…</td></tr></tbody></table></div>`;
    const $ = s => el.querySelector(s);
    async function carregar() {
      try { dados = await api("contratos"); } catch (e) { return erroEl($("#cRows").parentNode.parentNode, e); }
      render();
    }
    function render() {
      const a = dados.alertas;
      const faltantes = Array.isArray(dados.clientesSemContrato) ? dados.clientesSemContrato : [];
      $("#cKpis").innerHTML = `<div class="adm-kpi"><b>${dados.contratos.length}</b><span>Contratos em controle</span></div>
        <div class="adm-kpi warn"><b>${a.vencendo}</b><span>Vencendo (até 60 dias)</span></div>
        <div class="adm-kpi bad"><b>${a.pendentes}</b><span>Pendentes de renovação</span></div>
        <div class="adm-kpi bad"><b>${a.vencidos}</b><span>Vencidos</span></div>
        <div class="adm-kpi ${faltantes.length ? "warn" : ""}"><b>${faltantes.length}</b><span>Carteira sem contrato</span></div>`;
      const blocoFaltantes = faltantes.length ? `<details class="note warn" style="margin-bottom:14px">
        <summary style="cursor:pointer"><b>${faltantes.length} cliente(s) da carteira sem contrato vinculado</b> — clique para ver e anexar</summary>
        <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px">
          ${faltantes.map(cli => `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;padding:4px 0;border-top:1px solid var(--line)">
            <span><b>${esc(cli.nome)}</b>${cli.atendimento ? ` <span class="adm-sub">(${esc(cli.atendimento)})</span>` : ""}</span>
            <button class="btn" type="button" data-a="anexar" data-cid="${esc(cli.id || "")}" data-cnome="${esc(cli.nome || "")}">+ Anexar contrato</button>
          </div>`).join("")}
        </div>
      </details>` : "";
      const blocoProximos = a.proximos.length ? `<div class="note" style="margin-bottom:14px"><b>Próximos vencimentos:</b> ${a.proximos.map(p => `${esc(p.contraparte)} em ${br(p.proximoVencimento)}`).join(" · ")}</div>` : "";
      $("#cProx").innerHTML = blocoFaltantes + blocoProximos;
      const aConferir = c => c.origem === "onboarding" && !c.conferido;
      const lista = dados.contratos.filter(c => (!filtro || (filtro === "__conferir" ? aConferir(c) : c.status === filtro)) && (!busca || (c.contraparte || "").toLowerCase().includes(busca)));
      $("#cRows").innerHTML = lista.length ? lista.map(c => `<tr data-id="${esc(c.id)}">
        <td><b>${esc(c.contraparte)}</b>${aConferir(c) ? ` <span class="st pendente_renovacao" title="Revise, complete e confirme">Veio do onboarding, conferir</span>` : ""}${c.obs ? `<div class="adm-sub">${esc(c.obs.slice(0, 90))}</div>` : ""}</td><td>${esc(c.tipo)}</td>
        <td class="num">${brl(c.valorMensal)}${c.ultimoReajuste ? `<div class="adm-sub">reaj. ${br(c.ultimoReajuste)}</div>` : ""}</td>
        <td>${br(c.inicio)}</td><td>${br(c.dataFinal)}${c.status === "renovado_automaticamente" ? `<div class="adm-sub">próx. ${br(c.proximoVencimento)}</div>` : c.dias != null && c.dias >= 0 && c.dias <= 60 ? `<div class="adm-sub">faltam ${c.dias} dias</div>` : ""}</td>
        <td>${c.renovacaoAutomatica ? "Sim" : "Não"}${c.naoRenovar ? `<div class="adm-sub">não renovar</div>` : ""}</td>
        <td><span class="st ${c.status}">${ST_C[c.status] || c.status}</span></td>
        <td class="acts">${c.clienteId ? `<button class="btn" data-a="cadastro" title="Abrir ficha única do cliente">Cadastro</button>` : ""}${aConferir(c) ? `<button class="btn" data-a="conferir">Confirmar conferência</button>` : ""}${c.arquivo ? link(`contrato.arquivo&id=${encodeURIComponent(c.id)}`, "Arquivo") : ""}${c.linkContrato ? `<a class="btn" href="${esc(c.linkContrato)}" target="_blank" rel="noopener">Drive</a>` : ""}<button class="btn" data-a="reaj">Reajuste</button><button class="btn" data-a="editar">Editar</button></td></tr>`).join("")
        : vazio(8, dados.contratos.length ? "Nenhum contrato com esse filtro." : "Nenhum contrato em controle. Clique em “Novo contrato” e anexe o arquivo.");
    }
    function form(c) {
      c = c || {};
      let arquivoEmMemoria = null, clienteIdSugerido = c.clienteId || "";
      const opts = dados.clientes.map(x => `<option value="${esc(x.nome)}" data-id="${esc(x.id)}">`).join("");
      $("#cForm").innerHTML = `<div class="adm-form"><h3>${c.id ? "Editar contrato" : "Novo contrato"}</h3>
        <div class="adm-ia-box">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <span style="font-size:22px">✨</span>
            <div style="flex:1;min-width:200px">
              <b style="font-size:13.5px;color:var(--blue-dk)">Preencher contrato com IA</b>
              <div class="adm-sub">Envie o contrato em PDF para a IA ler as cláusulas e extrair contraparte, valores, prazos e datas.</div>
            </div>
            <label class="btn primary" id="fIaBtnLabel" style="min-height:36px;padding:6px 14px;cursor:pointer;margin:0;font-size:13px;display:inline-flex;align-items:center;gap:6px">
              <span>Ler contrato (PDF)</span>
              <input id="fIaArq" type="file" accept=".pdf,application/pdf" hidden>
            </label>
          </div>
          <div id="fIaStatus" style="margin-top:8px;font-size:13px;display:none"></div>
        </div>
        <div class="adm-grid">
          <label class="full">Cliente (Cadastro único / Carteira) ou contraparte<input id="fCp" list="fCli" value="${esc(c.contraparte || "")}" required><datalist id="fCli">${opts}</datalist></label>
          <label>Tipo<select id="fTipo">${dados.tipos.map(t => `<option${t === c.tipo ? " selected" : ""}>${t}</option>`).join("")}</select></label>
          <label>Valor mensal (R$)<input id="fValor" type="number" step="0.01" min="0" value="${c.valorMensal ?? ""}"></label>
          <label>Data de início<input id="fIni" type="date" value="${c.inicio || ""}"></label>
          <label>Prazo (meses)<input id="fPrazo" type="number" min="1" max="600" value="${c.prazoMeses || 12}"></label>
          <label>Data final (calculada, pode editar)<input id="fFim" type="date" value="${c.dataFinal || ""}"></label>
          <label>Último reajuste<input id="fReaj" type="date" value="${c.ultimoReajuste || ""}"></label>
          <label class="ck"><input id="fAuto" type="checkbox"${c.renovacaoAutomatica ? " checked" : ""}> Renovação automática</label>
          <label class="full">Observações<textarea id="fObs" rows="2">${esc(c.obs || "")}</textarea></label>
          <label class="full" id="fArqLabel">Arquivo do contrato ${c.arquivo ? `(atual: ${esc(c.arquivo.nome)}; envie outro só para trocar)` : "(obrigatório, até 3 MB)"}<input id="fArq" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"></label>
        </div>
        ${c.id ? `<div class="adm-bar"><b style="font-size:13px">Renovação:</b>
          <button class="btn" type="button" data-r="renovar">Registrar renovação (+${c.prazoMeses} meses)</button>
          ${c.naoRenovar ? `<button class="btn" type="button" data-r="desfazer">Desfazer “não renovar”</button>` : `<button class="btn" type="button" data-r="nao_renovar">Marcar “não renovar”</button>`}</div>` : ""}
        ${(c.historico || []).length ? `<ul class="adm-hist">${c.historico.slice().reverse().map(h => `<li>${brHora(h.em)} · ${esc(h.por?.nome || "")}: ${
          h.tipo === "reajuste" ? `reajuste de ${pct(h.percentual)} (${h.fonte === "igpm" ? "IGP-M" : "manual"}${h.periodo ? ", " + esc(h.periodo) : ""}): ${brl(h.valorAnterior)} → ${brl(h.valorNovo)}, vigente desde ${br(h.data)}`
          : h.tipo === "renovacao" ? `renovação: data final ${br(h.de)} → ${br(h.ate)}` : h.tipo === "nao_renovar" ? "marcado para não renovar" : "decisão de não renovar desfeita"}</li>`).join("")}</ul>` : ""}
        <div class="adm-bar"><button class="btn primary" type="button" data-f="salvar">Salvar</button><button class="btn" type="button" data-f="cancelar">Cancelar</button>
          ${c.id ? `<span style="flex:1"></span><button class="btn" type="button" data-f="excluir" style="color:var(--danger)">Excluir</button>` : ""}<span id="fMsg" class="adm-sub"></span></div></div>`;
      const calc = () => { const i = $("#fIni").value, p = parseInt($("#fPrazo").value, 10); if (i && p > 0) { const [y, m, d] = i.split("-").map(Number); const x = new Date(Date.UTC(y, m - 1 + p, 1)); const ult = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(d, ult)); x.setUTCDate(x.getUTCDate() - 1); $("#fFim").value = x.toISOString().slice(0, 10); } };
      $("#fIni").addEventListener("change", calc); $("#fPrazo").addEventListener("input", calc);

      const iaStatus = html => {
        const el = $("#fIaStatus");
        if (!el) return;
        if (!html) { el.style.display = "none"; el.innerHTML = ""; return; }
        el.style.display = "block";
        el.innerHTML = html;
      };

      const processarArquivoIA = async file => {
        if (!file) return;
        if (!/\.pdf$/i.test(file.name)) {
          iaStatus(`<span style="color:var(--danger)">Por favor, envie o contrato em formato PDF.</span>`);
          return;
        }
        if (file.size > 3 * 1024 * 1024) {
          iaStatus(`<span style="color:var(--danger)">O arquivo ultrapassa 3 MB. Envie um PDF de até 3 MB.</span>`);
          return;
        }
        iaStatus(`<span style="color:var(--blue-dk)">⏳ <b>Lendo contrato com IA…</b> Analisando cláusulas, valores e prazos (pode levar alguns segundos).</span>`);
        const btn = $("#fIaBtnLabel");
        if (btn) btn.style.pointerEvents = "none";
        try {
          const lido = await lerArquivo(file);
          const r = await api("contrato.lerIA", { arquivo: lido });
          arquivoEmMemoria = lido;
          const d = r.dados || {};
          if (d.clienteId) clienteIdSugerido = d.clienteId;

          // Função auxiliar para preencher e destacar campos lidos pela IA
          const setCampo = (id, val) => {
            const input = $(id);
            if (!input || val == null || val === "") return;
            input.value = val;
            input.classList.add("campo-ia");
            input.addEventListener("input", () => input.classList.remove("campo-ia"), { once: true });
            input.addEventListener("change", () => input.classList.remove("campo-ia"), { once: true });
          };

          // 1. Contraparte / Cliente
          const cpVal = d.clienteNome || d.contraparte || "";
          setCampo("#fCp", cpVal);

          // 2. Tipo do contrato
          if (d.tipo && dados.tipos.includes(d.tipo)) {
            setCampo("#fTipo", d.tipo);
          }

          // 3. Valor mensal
          if (d.valorMensal != null) {
            setCampo("#fValor", d.valorMensal);
          }

          // 4. Data de início
          if (d.inicio) {
            setCampo("#fIni", d.inicio);
          }

          // 5. Prazo em meses
          if (d.prazoMeses) {
            setCampo("#fPrazo", d.prazoMeses);
          }

          // 6. Data final (lança os prazos)
          if (d.dataFinal) {
            setCampo("#fFim", d.dataFinal);
          } else {
            calc();
            if ($("#fFim").value) $("#fFim").classList.add("campo-ia");
          }

          // 7. Renovação automática
          if (d.renovacaoAutomatica) {
            $("#fAuto").checked = true;
          }

          // 8. Último reajuste
          if (d.ultimoReajuste) {
            setCampo("#fReaj", d.ultimoReajuste);
          }

          // 9. Observações
          if (d.obs) {
            setCampo("#fObs", d.obs);
          }

          const cp = cpVal ? ` · <b>${esc(cpVal)}</b>` : "";
          const vm = d.valorMensal != null ? ` · ${brl(d.valorMensal)}` : "";
          const pz = d.prazoMeses ? ` · ${d.prazoMeses} meses` : "";
          const df = (d.dataFinal || $("#fFim").value) ? ` · até ${br(d.dataFinal || $("#fFim").value)}` : "";
          iaStatus(`<div style="color:var(--ok)">✓ <b>Contrato lido e campos preenchidos pela IA!</b> (${esc(file.name)})${cp}${vm}${pz}${df}</div>
            <div class="adm-sub" style="margin-top:2px">Campos destacados em azul para sua conferência. Clique em <b>Salvar</b> para confirmar.</div>`);
          const lbl = $("#fArqLabel");
          if (lbl) lbl.innerHTML = `Arquivo do contrato (carregado pela IA: <b>${esc(file.name)}</b>)<input id="fArq" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg">`;
        } catch (e) {
          iaStatus(`<span style="color:var(--danger)">✕ ${esc(e.message || "Não foi possível ler o contrato com IA.")}</span>`);
        } finally {
          if (btn) btn.style.pointerEvents = "auto";
        }
      };

      $("#fIaArq").onchange = () => {
        const file = $("#fIaArq").files[0];
        if (file) processarArquivoIA(file);
        $("#fIaArq").value = "";
      };

      const iaBox = $("#cForm .adm-ia-box");
      if (iaBox) {
        iaBox.ondragover = e => { e.preventDefault(); iaBox.classList.add("dragover"); };
        iaBox.ondragleave = () => { iaBox.classList.remove("dragover"); };
        iaBox.ondrop = e => {
          e.preventDefault();
          iaBox.classList.remove("dragover");
          const file = e.dataTransfer?.files?.[0];
          if (file) processarArquivoIA(file);
        };
      }

      let armado = false;
      $("#cForm").onclick = async ev => {
        const f = ev.target.dataset.f, r = ev.target.dataset.r;
        if (f === "cancelar") { $("#cForm").innerHTML = ""; return; }
        if (r) {
          try { await api("contrato.renovar", { id: c.id, acao: r }); ctx.toast(r === "renovar" ? "Renovação registrada" : "Decisão registrada"); $("#cForm").innerHTML = ""; carregar(); } catch (e) { $("#fMsg").textContent = e.message; }
          return;
        }
        if (f === "excluir") {
          if (!armado) { armado = true; ev.target.textContent = "Clique de novo para excluir"; return; }
          try { await api("contrato.excluir", { id: c.id }); ctx.toast("Contrato excluído"); $("#cForm").innerHTML = ""; carregar(); } catch (e) { $("#fMsg").textContent = e.message; }
          return;
        }
        if (f !== "salvar") return;
        ev.target.disabled = true; $("#fMsg").textContent = "Salvando…";
        try {
          const cp = $("#fCp").value.trim();
          const cpUp = cp.toUpperCase();
          const cli = dados.clientes.find(x => String(x.nome || "").toUpperCase() === cpUp || (x.razaoSocial && String(x.razaoSocial).toUpperCase() === cpUp));
          const clienteId = cli ? cli.id : (clienteIdSugerido || "");
          const arqManual = await lerArquivo($("#fArq")?.files?.[0]);
          const arqSalvar = arqManual || arquivoEmMemoria;
          await api("contrato.salvar", { id: c.id, contraparte: cp, clienteId, tipo: $("#fTipo").value, valorMensal: $("#fValor").value,
            inicio: $("#fIni").value, prazoMeses: $("#fPrazo").value, dataFinal: $("#fFim").value, ultimoReajuste: $("#fReaj").value,
            renovacaoAutomatica: $("#fAuto").checked, obs: $("#fObs").value, arquivo: arqSalvar });
          ctx.toast("Contrato salvo"); $("#cForm").innerHTML = ""; carregar();
        } catch (e) { $("#fMsg").textContent = e.message; ev.target.disabled = false; }
      };
      $("#cForm").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    async function reajuste(c) {
      const desde = (c.ultimoReajuste || c.inicio || "").slice(0, 7);
      $("#cForm").innerHTML = `<div class="adm-form"><h3>Reajuste pelo IGP-M: ${esc(c.contraparte)}</h3><div id="rCorpo" class="adm-sub">Buscando a série oficial do IGP-M no Banco Central…</div></div>`;
      let j = null;
      try { j = await api("igpm&desde=" + desde); } catch { j = null; }
      const sug = j ? j.acumulado : null;
      $("#rCorpo").outerHTML = `<div>
        ${j ? `<p style="margin:0 0 10px">IGP-M acumulado de <b>${j.de.split("-").reverse().join("/")}</b> a <b>${j.ate.split("-").reverse().join("/")}</b> (${j.meses.length} meses, variações compostas): <b>${pct(sug)}</b>.
          <span class="adm-sub">Fonte: ${esc(j.fonte)}.</span></p>
          <details style="margin-bottom:10px"><summary class="adm-sub">Ver os meses</summary><div class="adm-sub">${j.meses.map(m => `${m.mes.split("-").reverse().join("/")}: ${pct(m.valor)}`).join(" · ")}</div></details>`
        : `<div class="note warn" style="margin-bottom:10px">Não deu para buscar o IGP-M no Banco Central agora. Digite o percentual manualmente.</div>`}
        <div class="adm-grid"><label>Percentual a aplicar (%)<input id="rPct" type="number" step="0.0001" value="${sug ?? ""}"></label>
          <label>Valor atual<input value="${brl(c.valorMensal)}" disabled></label><label>Novo valor<input id="rNovo" disabled></label>
          <label>Vigente a partir de<input id="rData" type="date" value="${new Date().toISOString().slice(0, 10)}"></label></div>
        <div class="adm-bar"><button class="btn primary" type="button" id="rOk">Confirmar reajuste</button><button class="btn" type="button" id="rCancel">Cancelar</button><span id="rMsg" class="adm-sub"></span></div></div>`;
      const atual = () => { const p = parseFloat($("#rPct").value); $("#rNovo").value = Number.isFinite(p) ? brl(Math.round(c.valorMensal * (1 + p / 100) * 100) / 100) : ""; };
      $("#rPct").addEventListener("input", atual); atual();
      $("#rCancel").onclick = () => { $("#cForm").innerHTML = ""; };
      $("#rOk").onclick = async () => {
        const p = parseFloat($("#rPct").value);
        if (!Number.isFinite(p)) { $("#rMsg").textContent = "Informe o percentual."; return; }
        try {
          await api("contrato.reajustar", { id: c.id, percentual: p, data: $("#rData").value, sugerido: sug,
            fonte: j && Math.abs(p - sug) < 1e-9 ? "igpm" : "manual", periodo: j ? `${j.de} a ${j.ate}` : "" });
          ctx.toast("Reajuste registrado"); $("#cForm").innerHTML = ""; carregar();
        } catch (e) { $("#rMsg").textContent = e.message; }
      };
    }
    el.addEventListener("click", ev => {
      const a = ev.target.dataset.a; if (!a || !dados) return;
      const c = dados.contratos.find(x => x.id === ev.target.closest("tr")?.dataset.id);
      if (a === "novo") form(null); else if (a === "anexar") form({ contraparte: ev.target.dataset.cnome || "", clienteId: ev.target.dataset.cid || "" }); else if (a === "cadastro" && c?.clienteId) { window.dispatchEvent(new CustomEvent("qz:abrir-cliente", { detail: { id: c.clienteId, aba: "comercial" } })); ctx.irPara("clientes_adm"); } else if (a === "editar" && c) form(c); else if (a === "reaj" && c) reajuste(c);
      else if (a === "conferir" && c) api("contrato.conferir", { id: c.id }).then(() => { ctx.toast("Contrato conferido"); carregar(); }).catch(e => { ctx.toast(e.message); if (e.code === "campos") form(c); });
      else if (a === "importar") { ev.target.disabled = true; api("contratos.importar", {}).then(r => { $("#cImp").innerHTML = `<div class="note" style="margin-bottom:12px">Importação: ${r.criados} contrato(s) criado(s) a conferir, ${r.existentes} já existiam, ${r.semContrato} onboarding(s) sem contrato anexado.</div>`; carregar(); }).catch(e => ctx.toast(e.message)).finally(() => { ev.target.disabled = false; }); }
    });
    $("#cFiltro").addEventListener("change", e => { filtro = e.target.value; render(); });
    $("#cBusca").addEventListener("input", e => { busca = e.target.value.trim().toLowerCase(); render(); });
    return carregar;
  }

  // ======================================================================
  // ASSINATURA DE DOCUMENTOS
  // ======================================================================
  const ST_A = { pendente: "Aguardando assinatura", vencido: "Vencido sem assinatura", assinado: "Assinado" };
  const DRIVE = { pendente: "Drive: aguardando envio", enviado: "Drive: enviado", erro: "Drive: erro no envio" };
  const driveCel = (a, g) => {
    if (!a.assinado) return "";
    if (a.drive_status === "enviado") return `<div class="adm-sub">Drive: enviado${a.drive_nome && a.drive_nome !== a.assinadoArquivo?.nome ? ` como ${esc(a.drive_nome)}` : ""}</div><a class="btn" href="${esc(a.drive_link)}" target="_blank" rel="noopener" style="margin-top:4px">Abrir no Drive</a>`;
    if (a.drive_status === "erro") return `<div class="adm-sub" style="color:var(--danger)">Drive: erro · ${esc(a.drive_erro || "")}</div><button class="btn" data-a="drive" style="margin-top:4px">Tentar de novo</button>`;
    return `<div class="adm-sub">${g.configurado ? "Drive: ainda não enviado" : "Drive: aguardando a integração com o Google"}</div>${g.configurado ? `<button class="btn" data-a="drive" style="margin-top:4px">Enviar ao Drive</button>` : ""}`;
  };
  const seloValidacao = a => {
    if (!a.assinado) return "";
    const v = a.validacao;
    if (!v) return `<div style="margin-top:4px"><button class="btn" type="button" data-a="cert" style="padding:2px 8px;min-height:0;font-size:12px">🛡️ Validar / Gerar certificado</button></div>`;
    const cor = v.nivel === "criptografica" ? "assinado" : v.nivel === "alerta_igual_original" ? "vencido" : v.nivel === "plataforma" ? "renovado_automaticamente" : "vigente";
    const rot = v.nivel === "criptografica" ? "🛡️ Assinatura Criptográfica (ICP/PAdES)"
      : v.nivel === "plataforma" ? `✓ Assinatura Eletrônica (${(v.plataformas || []).join(", ")})`
      : v.nivel === "alerta_igual_original" ? "⚠️ Igual ao arquivo original"
      : "✓ Integridade SHA-256 validada";
    return `<div style="margin-top:5px;display:flex;flex-direction:column;gap:3px;align-items:flex-start">
      <span class="st ${cor}" style="font-size:11.5px">${esc(rot)}</span>
      <span class="adm-sub">Certificado: <code style="font-size:11.5px">${esc(v.codigo)}</code>${v.protocoloExterno ? ` · Prot.: <b>${esc(v.protocoloExterno)}</b>` : ""}</span>
    </div>`;
  };
  function assinaturas(ctx) {
    const el = ctx.el; let dados = null;
    el.innerHTML = `
      <div class="adm-h"><div><h2>Assinatura de documentos</h2><div class="adm-sub">Baixe o original, assine fora do sistema e suba o assinado de volta.</div></div><span class="sp"></span>
        <button class="btn primary" type="button" id="aNovo">Novo documento</button></div>
      <div id="aAlerta"></div><div id="aDrive"></div><div id="aForm"></div><input type="file" id="aUp" hidden accept=".pdf,.doc,.docx,.png,.jpg,.jpeg">
      <div class="adm-wrap"><table class="adm-tbl"><thead><tr><th>Documento</th><th>Prazo</th><th>Status</th><th>Original</th><th>Assinado</th><th></th></tr></thead><tbody id="aRows"><tr><td colspan="6" class="empty">Carregando…</td></tr></tbody></table></div>`;
    const $ = s => el.querySelector(s);
    let alvo = null;
    async function carregar() {
      try { dados = await api("assinaturas"); } catch (e) { return erroEl($("#aRows").parentNode.parentNode, e); }
      const v = dados.alertas.vencidos;
      const g = dados.google || {};
      $("#aDrive").innerHTML = g.configurado && g.driveParaEnviar ? `<div class="note" style="margin-bottom:14px">${g.driveParaEnviar} documento(s) assinado(s) ainda não estão no Drive. <button class="btn" type="button" id="aLote">Enviar todos ao Drive</button></div>` : "";
      $("#aAlerta").innerHTML = v ? `<div class="note warn" style="margin-bottom:14px"><b>${v} documento${v > 1 ? "s" : ""} com prazo vencido sem assinatura:</b> ${dados.assinaturas.filter(a => a.status === "vencido").map(a => esc(a.titulo) + " (prazo " + br(a.prazo) + ")").join(" · ")}</div>` : "";
      $("#aRows").innerHTML = dados.assinaturas.length ? dados.assinaturas.map(a => `<tr data-id="${esc(a.id)}">
        <td><b>${esc(a.titulo)}</b><div class="adm-sub">enviado por ${esc(a.original?.por?.nome || "")} em ${brHora(a.original?.em)}</div>${a.obs ? `<div class="adm-sub">${esc(a.obs)}</div>` : ""}</td>
        <td>${br(a.prazo)}</td><td><span class="st ${a.status}">${ST_A[a.status]}</span>${driveCel(a, dados.google || {})}</td>
        <td>${link(`assinatura.arquivo&id=${encodeURIComponent(a.id)}`, "Baixar")}</td>
        <td>${a.assinadoArquivo ? `${link(`assinatura.arquivo&qual=assinado&id=${encodeURIComponent(a.id)}`, "Baixar")}<div class="adm-sub">${esc(a.assinadoArquivo.nome)}<br>por ${esc(a.assinadoPor?.nome || "")} em ${brHora(a.assinadoEm)}</div>${seloValidacao(a)}` : "—"}</td>
        <td class="acts">${a.assinado ? `<button class="btn" data-a="cert">Certificado</button>` : ""}<button class="btn" data-a="up">${a.assinado ? "Trocar assinado" : "Subir assinado"}</button><button class="btn" data-a="del">Excluir</button></td></tr>`).join("")
        : vazio(6, "Nenhum documento para assinar.");
    }
    function mostrarCertificado(a) {
      const v = a.validacao || {};
      const certs = Array.isArray(v.certificados) ? v.certificados : [];
      const plats = Array.isArray(v.plataformas) ? v.plataformas : [];
      const corSt = v.nivel === "alerta_igual_original" ? "vencido" : v.nivel === "criptografica" ? "assinado" : "vigente";
      const tituloSt = v.nivel === "criptografica" ? "🛡️ Assinatura Digital Criptográfica Verificada"
        : v.nivel === "plataforma" ? `✓ Assinatura Eletrônica Identificada (${plats.join(", ")})`
        : v.nivel === "alerta_igual_original" ? "⚠️ Alerta: Arquivo idêntico ao original sem assinatura"
        : "✓ Documento Assinado Registrado com Hash SHA-256";
      $("#aForm").innerHTML = `<div class="adm-form" style="border-color:var(--blue)">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <div>
            <h3 style="margin:0">Certificado de Validação · ${esc(a.titulo)}</h3>
            <div class="adm-sub" style="margin-top:3px">${esc(v.resumo || "")}</div>
          </div>
          <span class="st ${corSt}" style="font-size:12.5px;padding:4px 10px">${esc(tituloSt)}</span>
        </div>
        <div class="adm-grid" style="background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:12px 14px;margin-bottom:12px">
          <div><div class="adm-sub">Código do Certificado Quinze</div><div style="font-weight:700;font-size:15px;font-family:monospace;margin-top:2px">${esc(v.codigo || "—")} <button class="btn" type="button" id="vCopyCod" style="padding:2px 8px;min-height:0;font-size:11.5px;margin-left:4px">Copiar</button></div></div>
          <div><div class="adm-sub">Assinado enviado por</div><div style="font-weight:600;margin-top:2px">${esc(a.assinadoPor?.nome || "—")} em ${brHora(a.assinadoEm)}</div></div>
          <div><div class="adm-sub">Validação realizada em</div><div style="font-weight:600;margin-top:2px">${brHora(v.validadoEm)}</div></div>
          <div class="full"><div class="adm-sub">Hash Criptográfico SHA-256 do Arquivo Assinado (${esc(a.assinadoArquivo?.nome || "")})</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:2px">
              <code style="font-size:12px;background:var(--input-bg);padding:4px 8px;border:1px solid var(--line2);border-radius:6px;word-break:break-all">${esc(v.hashSha256 || "—")}</code>
              <button class="btn" type="button" id="vCopyHash" style="padding:2px 8px;min-height:0;font-size:11.5px">Copiar Hash</button>
            </div>
          </div>
          ${v.hashOriginal ? `<div class="full"><div class="adm-sub">Comparação com o Arquivo Original</div>
            <div style="font-size:12.5px;margin-top:2px">${v.igualOriginal
              ? `<span style="color:var(--danger);font-weight:600">⚠️ O arquivo enviado possui exatamente o mesmo hash SHA-256 do documento original (verifique se subiu o arquivo correto).</span>`
              : `<span style="color:var(--ok);font-weight:600">✓ Confirmado: o arquivo assinado foi modificado/assinado em relação ao original (SHA-256 original: ${esc(v.hashOriginal.slice(0, 16))}…).</span>`}</div>
          </div>` : ""}
          ${certs.length ? `<div class="full"><div class="adm-sub" style="margin-bottom:6px">Certificados Digitais X.509 extraídos do PDF (${certs.length})</div>
            <div style="display:grid;gap:6px">${certs.map(c => `<div style="background:var(--card);border:1px solid var(--line2);border-radius:6px;padding:8px 10px;font-size:12.5px">
              <div><b>Signatário / Titular:</b> ${esc(c.titular || "—")} ${c.icpBrasil ? `<span class="st assinado" style="font-size:11px;margin-left:4px">ICP-Brasil / Gov.br</span>` : ""}</div>
              <div class="adm-sub"><b>Emissor (AC):</b> ${esc(c.emissor || "—")} · <b>Serial:</b> <code>${esc(c.serial || "—")}</code></div>
              ${c.validoDe || c.validoAte ? `<div class="adm-sub"><b>Validade do certificado:</b> ${esc(c.validoDe)} até ${esc(c.validoAte)}</div>` : ""}
            </div>`).join("")}</div>
          </div>` : ""}
        </div>
        <div class="adm-grid">
          <label class="full">Código / Protocolo do Certificado Externo (opcional — ex.: código Gov.br, Clicksign, Autentique, ZapSign, DocuSign)
            <input id="vProt" value="${esc(v.protocoloExterno || "")}" placeholder="Ex.: Protocolo ou código de verificação da plataforma de assinatura">
          </label>
        </div>
        <div class="adm-bar">
          <button class="btn primary" type="button" id="vSalvar">Salvar protocolo / Revalidar arquivo</button>
          <button class="btn" type="button" id="vPrint">Imprimir Certificado</button>
          <a class="btn" href="https://validar.iti.gov.br" target="_blank" rel="noopener" title="Portal oficial do Governo Federal (ITI) para validar assinaturas ICP-Brasil e Gov.br">Validar no ITI (Gov.br) ↗</a>
          <span style="flex:1"></span>
          <button class="btn" type="button" id="vFechar">Fechar</button>
          <span id="vMsg" class="adm-sub"></span>
        </div>
      </div>`;
      $("#aForm").scrollIntoView({ behavior: "smooth", block: "start" });
      $("#vFechar").onclick = () => { $("#aForm").innerHTML = ""; };
      if ($("#vCopyCod")) $("#vCopyCod").onclick = async () => { try { await navigator.clipboard.writeText(v.codigo || ""); ctx.toast("Código copiado!"); } catch {} };
      if ($("#vCopyHash")) $("#vCopyHash").onclick = async () => { try { await navigator.clipboard.writeText(v.hashSha256 || ""); ctx.toast("Hash SHA-256 copiado!"); } catch {} };
      $("#vSalvar").onclick = async ev => {
        ev.target.disabled = true; $("#vMsg").textContent = "Validando…";
        try {
          const r = await api("assinatura.validar", { id: a.id, protocoloExterno: $("#vProt").value });
          ctx.toast("Certificado atualizado e validado!");
          await carregar();
          mostrarCertificado(r.assinatura);
        } catch (e) { $("#vMsg").textContent = e.message; ev.target.disabled = false; }
      };
      $("#vPrint").onclick = () => {
        const w = window.open("", "_blank");
        if (!w) return ctx.toast("Permita pop-ups para imprimir o certificado.");
        w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Certificado ${esc(v.codigo || a.titulo)}</title>
          <style>body{font-family:system-ui,-apple-system,sans-serif;padding:36px;color:#111;max-width:760px;margin:0 auto;line-height:1.5}
          .box{border:2px solid #0660FF;border-radius:12px;padding:28px}h1{margin:0 0 4px;font-size:20px;color:#0660FF}
          .sub{color:#555;font-size:13px;margin-bottom:20px}.row{margin-bottom:12px;font-size:14px}
          code{background:#F2F5F9;padding:3px 6px;border-radius:4px;font-size:12.5px;word-break:break-all}
          .cert{border:1px solid #DCE3EE;border-radius:8px;padding:10px 12px;margin-top:8px;font-size:13px}</style></head><body>
          <div class="box"><h1>CERTIFICADO DE VALIDAÇÃO DE DOCUMENTO ASSINADO</h1>
          <div class="sub">Central Quinze · Controle Administrativo de Assinaturas</div>
          <div class="row"><b>Documento:</b> ${esc(a.titulo)}</div>
          <div class="row"><b>Código do Certificado:</b> <code>${esc(v.codigo || "—")}</code></div>
          ${v.protocoloExterno ? `<div class="row"><b>Protocolo / Verificador Externo:</b> ${esc(v.protocoloExterno)}</div>` : ""}
          <div class="row"><b>Status da Validação:</b> ${esc(tituloSt)} — ${esc(v.resumo || "")}</div>
          <div class="row"><b>Arquivo Assinado:</b> ${esc(a.assinadoArquivo?.nome || "—")} (enviado por ${esc(a.assinadoPor?.nome || "—")} em ${brHora(a.assinadoEm)})</div>
          <div class="row"><b>Hash de Integridade (SHA-256):</b><br><code>${esc(v.hashSha256 || "—")}</code></div>
          ${certs.length ? `<div class="row"><b>Certificados Digitais X.509 Identificados:</b>${certs.map(c => `<div class="cert"><b>Titular:</b> ${esc(c.titular)}<br><b>Emissor:</b> ${esc(c.emissor)}<br><b>Serial:</b> ${esc(c.serial)}</div>`).join("")}</div>` : ""}
          <div class="row" style="margin-top:20px;font-size:12px;color:#666">Emitido em ${brHora(v.validadoEm || new Date().toISOString())}.</div>
          </div><script>window.onload=()=>window.print()</` + `script></body></html>`);
        w.document.close();
      };
    }
    $("#aNovo").onclick = () => {
      $("#aForm").innerHTML = `<div class="adm-form"><h3>Novo documento a assinar</h3><div class="adm-grid">
        <label class="full">Título<input id="nTit"></label><label>Prazo para assinatura<input id="nPrazo" type="date"></label>
        <label>Arquivo original (até 3 MB)<input id="nArq" type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"></label>
        <label class="full">Observação<input id="nObs"></label></div>
        <div class="adm-bar"><button class="btn primary" id="nOk" type="button">Salvar</button><button class="btn" id="nNo" type="button">Cancelar</button><span id="nMsg" class="adm-sub"></span></div></div>`;
      $("#nNo").onclick = () => { $("#aForm").innerHTML = ""; };
      $("#nOk").onclick = async () => {
        $("#nMsg").textContent = "Enviando…";
        try { await api("assinatura.salvar", { titulo: $("#nTit").value, prazo: $("#nPrazo").value, obs: $("#nObs").value, arquivo: await lerArquivo($("#nArq").files[0]) });
          ctx.toast("Documento cadastrado"); $("#aForm").innerHTML = ""; carregar(); } catch (e) { $("#nMsg").textContent = e.message; }
      };
    };
    let armado = null;
    el.addEventListener("click", async ev => {
      if (ev.target.id === "aLote") {
        ev.target.disabled = true; ev.target.textContent = "Enviando…";
        try { const r = await api("assinatura.drive_lote", {}); ctx.toast(`${r.enviados} enviado(s) ao Drive${r.erros ? `, ${r.erros} com erro` : ""}`); } catch (e) { ctx.toast(e.message); }
        return carregar();
      }
      const a = ev.target.dataset.a, id = ev.target.closest("tr")?.dataset.id; if (!a || !id) return;
      if (a === "drive") {
        ev.target.disabled = true; ev.target.textContent = "Enviando…";
        try { await api("assinatura.drive", { id }); ctx.toast("Enviado ao Drive"); } catch (e) { ctx.toast(e.message); }
        return carregar();
      }
      if (a === "cert") {
        const doc = dados.assinaturas.find(x => x.id === id);
        if (!doc) return;
        if (!doc.validacao) {
          ev.target.disabled = true; ev.target.textContent = "Validando…";
          try {
            const r = await api("assinatura.validar", { id });
            await carregar();
            mostrarCertificado(r.assinatura);
          } catch (e) { ctx.toast(e.message); ev.target.disabled = false; ev.target.textContent = "Certificado"; }
          return;
        }
        mostrarCertificado(doc);
        return;
      }
      if (a === "up") { alvo = id; $("#aUp").value = ""; $("#aUp").click(); }
      if (a === "del") {
        if (armado !== id) { armado = id; ev.target.textContent = "Confirmar"; return; }
        try { await api("assinatura.excluir", { id }); ctx.toast("Excluído"); carregar(); } catch (e) { ctx.toast(e.message); }
      }
    });
    $("#aUp").addEventListener("change", async () => {
      const f = $("#aUp").files[0]; if (!f || !alvo) return;
      try {
        const r = await api("assinatura.assinado", { id: alvo, arquivo: await lerArquivo(f) });
        ctx.toast("Assinado validado (" + (r.assinatura.validacao?.codigo || "OK") + "): " + r.assinatura.assinadoArquivo.nome);
        await carregar();
        mostrarCertificado(r.assinatura);
      }
      catch (e) { ctx.toast(e.message); }
    });
    return carregar;
  }

  // ======================================================================
  // PESSOAL
  // ======================================================================
  function pessoal(ctx) {
    const el = ctx.el; let dados = null; let ano = new Date().getFullYear();
    el.innerHTML = `
      <div class="adm-h"><div><h2>Pessoal</h2><div class="adm-sub">Dados sensíveis: toda consulta e alteração fica registrada no log de auditoria.</div></div><span class="sp"></span>
        <label class="adm-sub">Ano do 13º <select id="pAno">${[0, 1, 2].map(i => `<option>${ano + 1 - i}</option>`).join("")}</select></label>
        <button class="btn" type="button" id="pAud">Log de auditoria</button><button class="btn primary" type="button" id="pNovo">Nova pessoa</button></div>
      <div id="pKpis" class="adm-kpis"></div><div id="pForm"></div><div id="pAudBox"></div>
      <div class="adm-wrap"><table class="adm-tbl"><thead><tr><th>Nome</th><th>Contrato</th><th>Cargo</th><th>Entrada</th><th>Saída</th><th class="num">Salário</th><th class="num">Meses no ano</th><th class="num">13º proporcional</th><th class="num">1ª parcela (até 30/11)</th><th class="num">2ª parcela (até 20/12)</th><th></th></tr></thead><tbody id="pRows"><tr><td colspan="11" class="empty">Carregando…</td></tr></tbody></table></div>`;
    const $ = s => el.querySelector(s);
    $("#pAno").value = String(ano);
    async function carregar() {
      try { dados = await api("pessoal&ano=" + ano); } catch (e) { return erroEl($("#pRows").parentNode.parentNode, e); }
      const t = dados.totais;
      $("#pKpis").innerHTML = `<div class="adm-kpi"><b>${dados.pessoas.filter(p => !p.saida || p.saida >= new Date().toISOString().slice(0, 10)).length}</b><span>Pessoas ativas</span></div>
        <div class="adm-kpi"><b>${t.pessoasClt}</b><span>CLT com 13º em ${dados.ano}</span></div>
        <div class="adm-kpi"><b style="font-size:20px">${brl(t.decimo)}</b><span>Previsão do 13º da equipe</span></div>
        <div class="adm-kpi"><b style="font-size:20px">${brl(t.parcela1)}</b><span>1ª parcela (até 30/11)</span></div>
        <div class="adm-kpi"><b style="font-size:20px">${brl(t.parcela2)}</b><span>2ª parcela (até 20/12)</span></div>`;
      $("#pRows").innerHTML = dados.pessoas.length ? dados.pessoas.map(p => `<tr data-id="${esc(p.id)}">
        <td><b>${esc(p.nome)}</b></td><td>${p.tipo}</td><td>${esc(p.cargo)}</td><td>${br(p.entrada)}</td><td>${br(p.saida) || "—"}</td>
        <td class="num">${p.tipo === "CLT" ? brl(p.salario) : "—"}</td>
        ${p.decimo.aplica ? `<td class="num">${p.decimo.meses}</td><td class="num"><b>${brl(p.decimo.valor)}</b></td><td class="num">${brl(p.decimo.parcela1)}</td><td class="num">${brl(p.decimo.parcela2)}</td>`
          : `<td colspan="4" class="adm-sub" style="text-align:center">13º não se aplica (${esc(p.tipo || "—")})</td>`}
        <td class="acts"><button class="btn" data-a="ed">Editar</button></td></tr>`).join("") : vazio(11, "Nenhuma pessoa cadastrada.");
    }
    function form(p) {
      p = p || { tipo: "CLT" };
      const modelos = dados?.modelos || ["CLT", "PJ", "Estágio", "Freelancer"];
      $("#pForm").innerHTML = `<div class="adm-form"><h3>${p.id ? "Editar pessoa" : "Nova pessoa"}</h3><div class="adm-grid">
        <label>Nome<input id="eNome" value="${esc(p.nome || "")}"></label><label>Data de entrada<input id="eEnt" type="date" value="${p.entrada || ""}"></label>
        <label>Modelo de contratação<select id="eTipo">${modelos.map(m => `<option${p.tipo === m ? " selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
        <label>Cargo<input id="eCargo" value="${esc(p.cargo || "")}"></label>
        <label id="eSalL">Salário (CLT)<input id="eSal" type="number" step="0.01" min="0" value="${p.salario ?? ""}"></label>
        <label>Data de saída (opcional)<input id="eSai" type="date" value="${p.saida || ""}"></label></div>
        <div class="adm-bar"><button class="btn primary" id="eOk" type="button">Salvar</button><button class="btn" id="eNo" type="button">Cancelar</button>
        ${p.id ? `<span style="flex:1"></span><button class="btn" id="eDel" type="button" style="color:var(--danger)">Excluir</button>` : ""}<span id="eMsg" class="adm-sub"></span></div></div>`;
      const tipo = () => { $("#eSalL").hidden = $("#eTipo").value !== "CLT"; };
      $("#eTipo").addEventListener("change", tipo); tipo();
      $("#eNo").onclick = () => { $("#pForm").innerHTML = ""; };
      $("#eOk").onclick = async () => {
        try { await api("pessoa.salvar", { id: p.id, nome: $("#eNome").value, entrada: $("#eEnt").value, tipo: $("#eTipo").value, cargo: $("#eCargo").value, salario: $("#eSal").value, saida: $("#eSai").value });
          ctx.toast("Salvo"); $("#pForm").innerHTML = ""; carregar(); } catch (e) { $("#eMsg").textContent = e.message; }
      };
      let armado = false;
      if (p.id) $("#eDel").onclick = async ev => {
        if (!armado) { armado = true; ev.target.textContent = "Clique de novo para excluir"; return; }
        try { await api("pessoa.excluir", { id: p.id }); ctx.toast("Excluído"); $("#pForm").innerHTML = ""; carregar(); } catch (e) { $("#eMsg").textContent = e.message; }
      };
    }
    $("#pNovo").onclick = () => form(null);
    $("#pAno").onchange = e => { ano = Number(e.target.value); carregar(); };
    $("#pAud").onclick = async () => {
      if ($("#pAudBox").innerHTML) { $("#pAudBox").innerHTML = ""; return; }
      try {
        const j = await api("auditoria");
        const NOMES = { "pessoal.consultar": "consultou", "pessoal.criar": "cadastrou", "pessoal.alterar": "alterou", "pessoal.excluir": "excluiu" };
        $("#pAudBox").innerHTML = `<div class="adm-form" style="border-color:var(--line)"><h3>Log de auditoria (últimos 200)</h3><div style="max-height:300px;overflow:auto"><table class="adm-tbl"><thead><tr><th>Data e hora</th><th>Usuário</th><th>Ação</th><th>Detalhe</th></tr></thead><tbody>
          ${j.registros.map(r => `<tr><td>${brHora(r.at)}</td><td>${esc(r.login)}</td><td>${NOMES[r.acao] || esc(r.acao)}</td><td class="adm-sub">${esc(r.detalhe?.nome || "")}${r.detalhe?.campos ? " · " + esc(r.detalhe.campos.join(", ")) : ""}${r.detalhe?.ano ? "ano " + r.detalhe.ano : ""}</td></tr>`).join("")}</tbody></table></div></div>`;
      } catch (e) { ctx.toast(e.message); }
    };
    el.addEventListener("click", ev => { if (ev.target.dataset.a === "ed") form(dados.pessoas.find(p => p.id === ev.target.closest("tr").dataset.id)); });
    return carregar;
  }

  // ======================================================================
  // FÉRIAS
  // ======================================================================
  function ferias(ctx) {
    const el = ctx.el; let dados = null;
    el.innerHTML = `
      <div class="adm-h"><div><h2>Férias</h2><div class="adm-sub">Só CLT. A lista mostra apenas as férias de hoje em diante.</div></div><span class="sp"></span>
        <button class="btn" type="button" id="fIcs">Exportar calendário (.ics)</button><button class="btn primary" type="button" id="fNovo">Lançar férias</button></div>
      <div id="fIcsBox"></div><div id="fForm"></div>
      <div class="adm-wrap"><table class="adm-tbl"><thead><tr><th>Pessoa</th><th>Início</th><th>Fim</th><th class="num">Dias</th><th>Observação</th><th></th></tr></thead><tbody id="fRows"><tr><td colspan="6" class="empty">Carregando…</td></tr></tbody></table></div>
      <div id="fProj" style="margin-top:16px"></div>
      <div id="fCal" class="adm-cal"></div>`;
    const $ = s => el.querySelector(s);
    const dias = (a, b) => Math.round((new Date(b + "T12:00:00Z") - new Date(a + "T12:00:00Z")) / 864e5) + 1;
    const ST_F = {
      vencida: ["vencido", "Prazo vencido"],
      atencao: ["pendente_renovacao", "Vence em breve"],
      disponivel: ["vigente", "Disponível"],
      em_aquisicao: ["sem_datas", "Em aquisição"],
    };
    async function carregar() {
      try { dados = await api("ferias"); } catch (e) { return erroEl($("#fRows").parentNode.parentNode, e); }
      $("#fRows").innerHTML = dados.ferias.length ? dados.ferias.map(f => `<tr data-id="${esc(f.id)}"><td><b>${esc(f.nome)}</b></td><td>${br(f.inicio)}</td><td>${br(f.fim)}</td>
        <td class="num">${dias(f.inicio, f.fim)}</td><td>${esc(f.obs)}</td><td class="acts"><button class="btn" data-a="del">Excluir</button></td></tr>`).join("") : vazio(6, "Nenhuma férias programada daqui para frente.");
      const proj = Array.isArray(dados.projecoes) ? dados.projecoes : [];
      $("#fProj").innerHTML = proj.length ? `<h3 style="margin:0 0 8px;font-size:15px">Projeção de vencimento e gozo (CLT)</h3>
        <div class="adm-wrap"><table class="adm-tbl"><thead><tr><th>Pessoa</th><th>Admissão</th><th>Período aquisitivo</th><th>Prazo limite</th><th class="num">Dias gozados</th><th class="num">Saldo</th><th>Situação</th></tr></thead><tbody>
        ${proj.map(p => {
          const [cls, lbl] = ST_F[p.status] || ["", p.status];
          const extra = p.status === "atencao" ? ` (${p.diasAteLimite}d)` : "";
          return `<tr><td><b>${esc(p.nome)}</b></td><td>${br(p.entrada)}</td><td>${br(p.aquisitivoInicio)} a ${br(p.aquisitivoFim)}</td><td>${br(p.prazoLimite)}</td>
            <td class="num">${p.diasGozados}</td><td class="num"><b>${p.adquirido ? `${p.diasRestantes}d` : "—"}</b></td>
            <td><span class="st ${cls}">${lbl}${extra}</span></td></tr>`;
        }).join("")}</tbody></table></div>` : "";
      calendario();
    }
    function calendario() {
      const hoje = new Date(dados.hoje + "T12:00:00Z");
      const marcados = new Map();
      dados.ferias.forEach(f => { for (let d = new Date(f.inicio + "T12:00:00Z"); d <= new Date(f.fim + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10); marcados.set(k, [...(marcados.get(k) || []), f.nome]); } });
      const ultimo = dados.ferias.reduce((m, f) => (f.fim > m ? f.fim : m), dados.hoje);
      const nMeses = Math.min(12, Math.max(3, (Number(ultimo.slice(0, 4)) - hoje.getUTCFullYear()) * 12 + Number(ultimo.slice(5, 7)) - hoje.getUTCMonth()));
      let html = "";
      for (let i = 0; i < nMeses; i++) {
        const m = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() + i, 1, 12));
        const nome = m.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
        const total = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
        let cel = ["D", "S", "T", "Q", "Q", "S", "S"].map(x => `<span class="h">${x}</span>`).join("") + "<span></span>".repeat(m.getUTCDay());
        for (let d = 1; d <= total; d++) { const k = `${m.toISOString().slice(0, 8)}${String(d).padStart(2, "0")}`; const q = marcados.get(k); cel += `<span${q ? ` class="f" title="${esc(q.join(", "))}"` : ""}>${d}</span>`; }
        html += `<div class="adm-mes"><h4>${nome}</h4><div class="adm-dias">${cel}</div></div>`;
      }
      $("#fCal").innerHTML = html;
    }
    $("#fNovo").onclick = () => {
      if (!dados) return;
      $("#fForm").innerHTML = `<div class="adm-form"><h3>Lançar férias</h3>${dados.pessoas.length ? "" : `<div class="note warn">Cadastre pessoas CLT na aba Pessoal primeiro.</div>`}<div class="adm-grid">
        <label>Pessoa (CLT)<select id="vP"><option value="">Escolha</option>${dados.pessoas.map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join("")}</select></label>
        <label>Início<input id="vI" type="date"></label><label>Fim<input id="vF" type="date"></label><label class="full">Observação<input id="vO"></label></div>
        <div class="adm-bar"><button class="btn primary" id="vOk" type="button">Salvar</button><button class="btn" id="vNo" type="button">Cancelar</button><span id="vMsg" class="adm-sub"></span></div></div>`;
      $("#vNo").onclick = () => { $("#fForm").innerHTML = ""; };
      $("#vOk").onclick = async () => {
        try { await api("ferias.salvar", { pessoaId: $("#vP").value, inicio: $("#vI").value, fim: $("#vF").value, obs: $("#vO").value });
          ctx.toast("Férias lançadas"); $("#fForm").innerHTML = ""; carregar(); } catch (e) { $("#vMsg").textContent = e.message; }
      };
    };
    let armado = null;
    el.addEventListener("click", async ev => {
      if (ev.target.dataset.a !== "del") return;
      const id = ev.target.closest("tr").dataset.id;
      if (armado !== id) { armado = id; ev.target.textContent = "Confirmar"; return; }
      try { await api("ferias.excluir", { id }); ctx.toast("Excluído"); carregar(); } catch (e) { ctx.toast(e.message); }
    });
    async function mostrarIcs(novo) {
      try {
        const j = novo ? await api("ics.link", { novo: true }) : await api("ics.link");
        const pessoas = dados ? dados.pessoas : [];
        $("#fIcsBox").innerHTML = `<div class="adm-form"><h3>Calendário das férias (.ics)</h3>
          <p class="adm-sub" style="margin-top:0">Link secreto: quem tiver o link vê as férias programadas. Para o Google Agenda: Outras agendas → “+” → “Do URL” e cole o link. Para baixar o arquivo, use “Baixar .ics”.</p>
          <div class="adm-grid"><label>Quem<select id="iP"><option value="">Todas as próximas férias</option>${pessoas.map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join("")}</select></label>
          <label class="full">Link<input id="iUrl" readonly></label></div>
          <div class="adm-bar"><button class="btn primary" id="iCopy" type="button">Copiar link</button><a class="btn" id="iBaixar" target="_blank" rel="noopener">Baixar .ics</a>
          <span style="flex:1"></span><button class="btn" id="iNovo" type="button">Gerar novo link (o antigo para de funcionar)</button><button class="btn" id="iFechar" type="button">Fechar</button></div></div>`;
        const atual = () => { const u = j.base + ($("#iP").value ? "&p=" + encodeURIComponent($("#iP").value) : ""); $("#iUrl").value = u; $("#iBaixar").href = u; };
        $("#iP").onchange = atual; atual();
        $("#iCopy").onclick = async () => { try { await navigator.clipboard.writeText($("#iUrl").value); ctx.toast("Link copiado"); } catch { $("#iUrl").select(); } };
        $("#iNovo").onclick = () => mostrarIcs(true);
        $("#iFechar").onclick = () => { $("#fIcsBox").innerHTML = ""; };
      } catch (e) { ctx.toast(e.message); }
    }
    $("#fIcs").onclick = () => mostrarIcs(false);
    return carregar;
  }

  // ---------- Registro das abas ativas ----------
  const MONTAR = { contratos, pessoal, ferias };
  Object.entries(MONTAR).forEach(([id, montar]) => {
    let recarregar = null;
    // Os dados só são buscados quando a aba está aberta (assim a auditoria de Pessoal registra só consultas de verdade).
    QZ.modulo({ id, iniciar(ctx) { recarregar = montar(ctx); if (!ctx.el.hidden) recarregar(); }, aoMostrar() { if (recarregar) recarregar(); } });
  });
})();
