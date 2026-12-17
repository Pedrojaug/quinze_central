// 03 Administrativo > Avisos (só mestre e gestão).
// Cadastro de comunicados pop-up com público (todos, perfil ou pessoa), período e controle nominal de leituras ("Li e entendi").
(function () {
  if (window.__qzAvisosAdm) return;
  window.__qzAvisosAdm = true;

  const { esc, br, brHora } = QZ.fmt;
  const { carregando, vazio, erroBox, badge, armarConfirmacao } = QZ.ui;
  const api = QZ.criarApi("avi");

  const ST_META = {
    vigente: { label: "Em exibição", tom: "ok" },
    agendado: { label: "Agendado", tom: "info" },
    encerrado: { label: "Encerrado", tom: "neutro" },
  };

  function injetarEstilos() {
    if (document.getElementById("qzAvisosAdmCss")) return;
    const st = document.createElement("style");
    st.id = "qzAvisosAdmCss";
    st.textContent = `
      .av-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
      .av-kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
      .av-kpi b{display:block;font:700 24px/1.1 var(--display);font-variant-numeric:tabular-nums}
      .av-kpi span{font-size:12.5px;color:var(--ink2)}
      .av-kpi.ok b{color:var(--ok)}.av-kpi.warn b{color:var(--amber)}.av-kpi.info b{color:var(--blue)}
      .av-form{background:var(--card);border:1px solid var(--blue);border-radius:12px;padding:16px 18px;margin-bottom:14px}
      .av-form h3{margin:0 0 12px;font-size:16px}
      .av-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
      .av-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink2)}
      .av-grid .full{grid-column:1/-1}
      .av-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
      .av-pill{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--ink);font-size:13px;cursor:pointer;user-select:none}
      .av-pill input{width:15px;height:15px;min-height:0;margin:0}
      .av-pill:has(input:checked){border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk);font-weight:600}
      .av-pessoas-box{border:1px solid var(--line);border-radius:10px;padding:10px;background:var(--surface);margin-top:4px}
      .av-pessoas-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;max-height:190px;overflow-y:auto;margin-top:8px}
      .av-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:14px}
      .av-filtros{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
      .av-wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:12px}
      .av-tbl{width:100%;border-collapse:collapse;font-size:14px}
      .av-tbl th{font-size:12.5px;color:var(--ink2);font-weight:600;text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
      .av-tbl td{padding:10px;border-bottom:1px solid var(--line2);vertical-align:top}
      .av-tbl tr:last-child td{border-bottom:0}
      .av-tbl .acts{white-space:nowrap;text-align:right}
      .av-tbl .acts .btn{padding:4px 9px;min-height:0;font-size:12.5px;margin-left:4px}
      .av-prev{font-size:12.5px;color:var(--ink2);margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line}
      .av-prog{width:110px;height:6px;background:var(--line2);border-radius:99px;overflow:hidden;margin:4px 0}
      .av-prog i{display:block;height:100%;background:var(--ok);border-radius:99px}
      .av-leit-panel{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin-bottom:14px}
      .av-leit-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-top:12px}
      .av-leit-col{background:var(--surface);border:1px solid var(--line2);border-radius:10px;padding:12px}
      .av-leit-col h4{margin:0 0 8px;font-size:13.5px}
      .av-leit-list{list-style:none;margin:0;padding:0;max-height:220px;overflow-y:auto;font-size:13px}
      .av-leit-list li{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--line2)}
      .av-leit-list li:first-child{border-top:0}
    `;
    document.head.appendChild(st);
  }

  function montarAvisos(ctx) {
    injetarEstilos();
    const el = ctx.el;
    let meta = null;
    let lista = [];
    let resumo = { total: 0, vigentes: 0, agendados: 0, encerrados: 0, leiturasPendentes: 0 };
    let filtroStatus = "";
    let busca = "";

    el.innerHTML = `
      <div class="qz-head">
        <div>
          <h2>Avisos</h2>
          <div class="qz-sub">Comunicados que abrem em pop-up ao entrar na Central e somem após cada pessoa confirmar “Li e entendi”.</div>
        </div>
        <div class="sp"></div>
        <button class="btn primary" type="button" id="avNovo">+ Novo aviso</button>
      </div>
      <div class="av-kpis" id="avKpis"></div>
      <div id="avFormBox"></div>
      <div id="avLeiturasBox"></div>
      <div class="av-filtros">
        <select id="avFiltroStatus" aria-label="Filtrar por situação">
          <option value="">Todas as situações</option>
          <option value="vigente">Em exibição</option>
          <option value="agendado">Agendados</option>
          <option value="encerrado">Encerrados</option>
        </select>
        <input id="avBusca" type="search" placeholder="Buscar por título, mensagem ou público…" style="min-width:240px;flex:1;max-width:360px">
      </div>
      <div class="av-wrap" id="avListaBox">${carregando()}</div>
    `;

    const $ = s => el.querySelector(s);

    function notificarSininho() {
      if (typeof window.QZ_atualizarNotificacoesGlobais === "function") {
        window.QZ_atualizarNotificacoesGlobais();
      }
    }

    async function carregar() {
      try {
        if (!meta) meta = await api("inicio");
        const d = await api("listar");
        if (d.hoje) meta.hoje = d.hoje;
        lista = Array.isArray(d.avisos) ? d.avisos : [];
        resumo = d.resumo || resumo;
        renderKpis();
        renderLista();
      } catch (e) {
        $("#avListaBox").innerHTML = erroBox(e.message || "Não foi possível carregar os avisos.");
      }
    }

    function renderKpis() {
      $("#avKpis").innerHTML = `
        <div class="av-kpi ok"><b>${resumo.vigentes || 0}</b><span>Em exibição agora</span></div>
        <div class="av-kpi info"><b>${resumo.agendados || 0}</b><span>Agendados</span></div>
        <div class="av-kpi warn"><b>${resumo.leiturasPendentes || 0}</b><span>Confirmações pendentes</span></div>
        <div class="av-kpi"><b>${resumo.encerrados || 0}</b><span>Encerrados</span></div>
      `;
    }

    function textoPeriodo(a) {
      if (a.dataFim) return `${br(a.dataInicio)} a ${br(a.dataFim)}`;
      return `A partir de ${br(a.dataInicio)} <div class="qz-sub">Sem data final</div>`;
    }

    function renderLista() {
      const filtrados = lista.filter(a => {
        if (filtroStatus && a.status !== filtroStatus) return false;
        if (busca) {
          const alvo = `${a.titulo} ${a.texto} ${a.publicoResumo}`.toLowerCase();
          if (!alvo.includes(busca)) return false;
        }
        return true;
      });

      if (!filtrados.length) {
        $("#avListaBox").innerHTML = vazio(
          lista.length ? "Nenhum aviso com esse filtro." : "Nenhum aviso cadastrado ainda.",
          lista.length ? "" : "Clique em “+ Novo aviso” para enviar o primeiro comunicado para a equipe."
        );
        return;
      }

      $("#avListaBox").innerHTML = `
        <table class="av-tbl">
          <thead>
            <tr>
              <th>Aviso</th>
              <th>Público</th>
              <th>Período</th>
              <th>Status</th>
              <th>Leituras (“Li e entendi”)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${filtrados.map(a => {
              const st = ST_META[a.status] || ST_META.encerrado;
              const pct = Number(a.pctLido) || 0;
              return `<tr data-id="${esc(a.id)}">
                <td>
                  <b>${esc(a.titulo)}</b>
                  <div class="av-prev">${esc(a.texto)}</div>
                  <div class="qz-sub" style="margin-top:4px">Por ${esc(a.criadoPor?.nome || a.criadoPor?.login || "Gestão")} · ${brHora(a.criadoEm)}</div>
                </td>
                <td><b>${esc(a.publicoResumo)}</b></td>
                <td style="white-space:nowrap">${textoPeriodo(a)}</td>
                <td>${badge(st.label, st.tom)}</td>
                <td style="white-space:nowrap">
                  <div><b>${a.totalLidos}</b> de ${a.totalDestinatarios} (${pct}%)</div>
                  <div class="av-prog"><i style="width:${pct}%"></i></div>
                  <button class="btn small" type="button" data-a="leituras" style="padding:2px 8px;min-height:0;font-size:12px">Ver leituras</button>
                </td>
                <td class="acts">
                  <button class="btn" type="button" data-a="editar">Editar</button>
                  <button class="btn" type="button" data-a="alternar">${a.ativo ? "Encerrar" : "Reativar"}</button>
                  <button class="btn danger" type="button" data-a="excluir">Excluir</button>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>`;
    }

    function abrirForm(aviso = null) {
      if (!meta) return;
      $("#avLeiturasBox").innerHTML = "";
      const ed = aviso || {
        titulo: "",
        texto: "",
        publicoTipo: "todos",
        publicoAlvo: [],
        dataInicio: meta.hoje || QZ.fmt.hojeSP(),
        dataFim: "",
      };
      const perfisEntries = Object.entries(meta.perfis || {});
      const usuarios = meta.usuarios || [];
      const alvosSet = new Set((ed.publicoAlvo || []).map(x => String(x).toLowerCase()));

      $("#avFormBox").innerHTML = `
        <form class="av-form" id="avFrm" novalidate>
          <h3>${ed.id ? "Editar aviso" : "Novo aviso"}</h3>
          <div class="av-grid">
            <label class="full">Título do aviso *
              <input id="avTit" maxlength="160" required value="${esc(ed.titulo)}" placeholder="Ex.: Fechamento da carteira de dezembro">
            </label>
            <label class="full"><span class="qz-emoji-lbl-row"><span>Mensagem *</span>${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: "#avTxt", classe: "sm", titulo: "Inserir emoji na mensagem" }) : ""}</span>
              <textarea id="avTxt" rows="4" maxlength="4000" required placeholder="Escreva o comunicado que vai aparecer no pop-up e no sininho de notificações…">${esc(ed.texto)}</textarea>
            </label>
            <label>Público-alvo *
              <select id="avPubTipo">
                <option value="todos"${ed.publicoTipo === "todos" ? " selected" : ""}>Todos da equipe</option>
                <option value="perfil"${ed.publicoTipo === "perfil" ? " selected" : ""}>Por perfil</option>
                <option value="pessoa"${ed.publicoTipo === "pessoa" ? " selected" : ""}>Por pessoa</option>
              </select>
            </label>
            <label>Data de início *
              <input id="avIni" type="date" required value="${esc(ed.dataInicio || meta.hoje || "")}">
            </label>
            <label>Data final (opcional)
              <input id="avFim" type="date" value="${esc(ed.dataFim || "")}">
              <span class="qz-sub">Em branco = fica ativo até você encerrar ou todos lerem.</span>
            </label>

            <div class="full" id="avBoxPerfil"${ed.publicoTipo === "perfil" ? "" : " hidden"}>
              <div style="font-size:13px;color:var(--ink2);margin-bottom:4px">Selecione os perfis que receberão o aviso *</div>
              <div class="av-pills">
                ${perfisEntries.map(([k, nome]) => `
                  <label class="av-pill">
                    <input type="checkbox" data-av-perfil="${esc(k)}"${ed.publicoTipo === "perfil" && alvosSet.has(k) ? " checked" : ""}>
                    <span>${esc(nome)}</span>
                  </label>`).join("")}
              </div>
            </div>

            <div class="full" id="avBoxPessoa"${ed.publicoTipo === "pessoa" ? "" : " hidden"}>
              <div style="font-size:13px;color:var(--ink2);margin-bottom:4px">Selecione as pessoas que receberão o aviso *</div>
              <div class="av-pessoas-box">
                <input id="avFiltroPessoa" type="search" placeholder="Filtrar pessoa por nome ou login…" style="width:100%;max-width:320px">
                <div class="av-pessoas-grid" id="avGridPessoas">
                  ${usuarios.map(u => {
                    const lg = String(u.login || "").toLowerCase();
                    const pNome = (meta.perfis || {})[u.funcao] || u.funcao || "";
                    return `<label class="av-pill" data-p-busca="${esc(`${u.nome} ${lg} ${pNome}`.toLowerCase())}">
                      <input type="checkbox" data-av-pessoa="${esc(lg)}"${ed.publicoTipo === "pessoa" && alvosSet.has(lg) ? " checked" : ""}>
                      <span>${esc(u.nome)}${pNome ? ` <small class="qz-sub">(${esc(pNome)})</small>` : ""}</span>
                    </label>`;
                  }).join("")}
                </div>
              </div>
            </div>

            ${ed.id ? `<label class="full" style="flex-direction:row;align-items:center;gap:8px;color:var(--ink);cursor:pointer">
              <input type="checkbox" id="avReiniciar" style="width:16px;height:16px;min-height:0">
              <span>Solicitar nova confirmação (“Li e entendi”) mesmo de quem já leu antes</span>
            </label>` : ""}
          </div>
          <div class="av-bar">
            <button class="btn primary" type="submit" id="avSalvar">${ed.id ? "Salvar alterações" : "Publicar aviso"}</button>
            <button class="btn" type="button" id="avCancelar">Cancelar</button>
            <span id="avMsg" class="qz-sub" style="color:var(--danger);font-weight:600"></span>
          </div>
        </form>
      `;

      const selTipo = $("#avPubTipo");
      const atualizarBlocos = () => {
        $("#avBoxPerfil").hidden = selTipo.value !== "perfil";
        $("#avBoxPessoa").hidden = selTipo.value !== "pessoa";
      };
      selTipo.addEventListener("change", atualizarBlocos);

      $("#avFiltroPessoa")?.addEventListener("input", ev => {
        const q = ev.target.value.trim().toLowerCase();
        $("#avGridPessoas").querySelectorAll("[data-p-busca]").forEach(lbl => {
          lbl.hidden = Boolean(q && !lbl.dataset.pBusca.includes(q));
        });
      });

      $("#avCancelar").addEventListener("click", () => { $("#avFormBox").innerHTML = ""; });

      $("#avFrm").addEventListener("submit", async ev => {
        ev.preventDefault();
        const msg = $("#avMsg");
        msg.textContent = "";
        const publicoTipo = selTipo.value;
        let publicoAlvo = [];
        if (publicoTipo === "perfil") {
          publicoAlvo = [...el.querySelectorAll("[data-av-perfil]:checked")].map(x => x.dataset.avPerfil);
        } else if (publicoTipo === "pessoa") {
          publicoAlvo = [...el.querySelectorAll("[data-av-pessoa]:checked")].map(x => x.dataset.avPessoa);
        }

        const btn = $("#avSalvar");
        btn.disabled = true;
        try {
          await api("salvar", {
            id: ed.id || undefined,
            titulo: $("#avTit").value,
            texto: $("#avTxt").value,
            publicoTipo,
            publicoAlvo,
            dataInicio: $("#avIni").value,
            dataFim: $("#avFim").value || "",
            reiniciarLeituras: Boolean($("#avReiniciar")?.checked),
          });
          ctx.toast(ed.id ? "Aviso atualizado" : "Aviso publicado");
          $("#avFormBox").innerHTML = "";
          await carregar();
          notificarSininho();
        } catch (e) {
          msg.textContent = e.message || "Não foi possível salvar o aviso.";
          btn.disabled = false;
        }
      });

      $("#avFormBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
      setTimeout(() => $("#avTit")?.focus(), 20);
    }

    async function abrirLeituras(id) {
      $("#avFormBox").innerHTML = "";
      $("#avLeiturasBox").innerHTML = `<div class="av-leit-panel">${carregando("Carregando confirmações de leitura…")}</div>`;
      try {
        const d = await api("leituras", undefined, { query: { id } });
        const perfis = meta?.perfis || {};
        $("#avLeiturasBox").innerHTML = `
          <div class="av-leit-panel">
            <div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px">
              <div>
                <h3 style="margin:0;font-size:16px">Leituras · ${esc(d.aviso?.titulo || "")}</h3>
                <div class="qz-sub">${esc(d.aviso?.publicoResumo || "")} · <b>${d.totalLidos}</b> de <b>${d.totalDestinatarios}</b> confirmaram “Li e entendi” (${d.pctLido}%)</div>
              </div>
              <button class="btn small" type="button" id="avFecharLeit">Fechar</button>
            </div>
            <div class="av-leit-cols">
              <div class="av-leit-col">
                <h4>✓ Confirmaram (${d.lidos.length})</h4>
                <ul class="av-leit-list">
                  ${d.lidos.length
                    ? d.lidos.map(x => `<li><span><b>${esc(x.nome)}</b></span><span class="qz-sub">${brHora(x.lidoEm)}</span></li>`).join("")
                    : `<li class="qz-sub">Ninguém confirmou ainda.</li>`}
                </ul>
              </div>
              <div class="av-leit-col">
                <h4>⏳ Pendentes (${d.pendentes.length})</h4>
                <ul class="av-leit-list">
                  ${d.pendentes.length
                    ? d.pendentes.map(x => `<li><span>${esc(x.nome)}</span><span class="qz-sub">${esc(perfis[x.funcao] || x.funcao || "")}</span></li>`).join("")
                    : `<li class="qz-sub">Todos os destinatários já leram este aviso.</li>`}
                </ul>
              </div>
            </div>
          </div>`;
        $("#avFecharLeit")?.addEventListener("click", () => { $("#avLeiturasBox").innerHTML = ""; });
        $("#avLeiturasBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
      } catch (e) {
        $("#avLeiturasBox").innerHTML = erroBox(e.message);
      }
    }

    $("#avNovo").addEventListener("click", () => abrirForm(null));
    $("#avFiltroStatus").addEventListener("change", ev => { filtroStatus = ev.target.value; renderLista(); });
    $("#avBusca").addEventListener("input", ev => { busca = ev.target.value.trim().toLowerCase(); renderLista(); });

    el.addEventListener("click", async ev => {
      const btn = ev.target.closest("[data-a]");
      if (!btn) return;
      const tr = btn.closest("tr[data-id]");
      const id = tr?.dataset.id;
      const aviso = lista.find(a => a.id === id);
      if (!aviso) return;

      const acao = btn.dataset.a;
      if (acao === "editar") { abrirForm(aviso); return; }
      if (acao === "leituras") { abrirLeituras(id); return; }
      if (acao === "alternar") {
        btn.disabled = true;
        try {
          await api("alternar", { id, ativo: !aviso.ativo });
          ctx.toast(aviso.ativo ? "Aviso encerrado" : "Aviso reativado");
          await carregar();
          notificarSininho();
        } catch (e) {
          ctx.toast(e.message);
          btn.disabled = false;
        }
        return;
      }
      if (acao === "excluir") {
        if (!armarConfirmacao(btn, { rotulo: "Confirmar exclusão?" })) return;
        btn.disabled = true;
        try {
          await api("excluir", { id });
          ctx.toast("Aviso excluído");
          $("#avLeiturasBox").innerHTML = "";
          await carregar();
          notificarSininho();
        } catch (e) {
          ctx.toast(e.message);
          btn.disabled = false;
        }
      }
    });

    return carregar;
  }

  let recarregar = null;
  QZ.modulo({
    id: "avisos",
    iniciar(ctx) {
      if (!ctx.el) return;
      recarregar = montarAvisos(ctx);
      if (!ctx.el.hidden) recarregar();
    },
    aoMostrar() {
      if (recarregar) recarregar();
    },
  });
})();
