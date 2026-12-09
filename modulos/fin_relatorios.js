// 06 Financeiro › Relatórios (Task #19): números financeiros do período + desempenho de pessoal no Kanban.
// Restrito a Mestre e Gestão (conferido no servidor em /api/m?r=fin/relatorios e fin/pdf&qual=relatorios).
(function () {
  if (window.__qzFinRel) return;
  window.__qzFinRel = true;

  const { esc, brl, mesBr, hojeSP } = QZ.fmt;
  const api = QZ.criarApi("fin");
  const pctVar = v => (v == null ? "—" : `${v > 0 ? "+" : ""}${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
  const pctSim = v => (v == null ? "—" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

  if (!document.getElementById("qzFinRelCss")) {
    const st = document.createElement("style");
    st.id = "qzFinRelCss";
    st.textContent = `
      .frel-h{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px}
      .frel-h h2{margin:0}.frel-h .sp{flex:1}
      .frel-sub{font-size:12.5px;color:var(--ink2)}
      .frel-filtros{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:16px}
      .frel-filtros label{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:600;color:var(--ink2)}
      .frel-filtros input,.frel-filtros select{min-height:34px;padding:4px 8px;font-size:13px}
      .frel-sec{margin-top:20px}
      .frel-sec-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
      .frel-sec-h h3{margin:0;font:700 16.5px/1.2 var(--display);color:var(--ink)}
      .frel-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;margin-bottom:14px}
      .frel-kpi{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:12px 14px}
      .frel-kpi b{display:block;font:700 22px/1.1 var(--display);font-variant-numeric:tabular-nums;color:var(--ink)}
      .frel-kpi span{font-size:12.5px;color:var(--ink2)}
      .frel-kpi em{display:block;font-style:normal;font-size:12px;color:var(--ink2);margin-top:4px;line-height:1.35}
      .frel-kpi.pos b{color:var(--green)}.frel-kpi.neg b{color:var(--danger)}.frel-kpi.blue b{color:var(--blue)}
      .frel-card{background:var(--card);border:1px solid var(--line);border-radius:11px;padding:14px 16px;margin-bottom:14px}
      .frel-card h4{margin:0 0 10px;font-size:14.5px;color:var(--ink)}
      .frel-wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:11px;margin-bottom:14px}
      .frel-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
      .frel-tbl th{font-size:12px;color:var(--ink2);font-weight:600;text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);background:var(--surface);white-space:nowrap}
      .frel-tbl td{padding:8px 10px;border-bottom:1px solid var(--line2);vertical-align:middle}
      .frel-tbl .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
      .frel-tbl tfoot td{font-weight:700;background:var(--surface);border-top:1px solid var(--line);border-bottom:0}
      .frel-2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
      @media(max-width:900px){.frel-2{grid-template-columns:1fr}}
      .frel-bar-track{height:8px;background:var(--line2);border-radius:999px;overflow:hidden;min-width:70px}
      .frel-bar-fill{height:100%;background:var(--blue);border-radius:999px}
      .frel-seg{display:inline-flex;gap:2px;padding:3px;border-radius:9px;background:var(--muted-bg);border:1px solid var(--line);flex-wrap:wrap}
      .frel-seg button{border:0;background:transparent;padding:5px 11px;border-radius:6px;font-size:12.5px;font-weight:600;color:var(--ink2);cursor:pointer;white-space:nowrap}
      .frel-seg button.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(15,23,42,.1)}
      .frel-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
      .frel-pill.ok{background:var(--green-soft);color:var(--green)}
      .frel-pill.warn{background:var(--amber-soft);color:var(--amber)}
      .frel-pill.bad{background:var(--danger-soft);color:var(--danger)}
      .frel-pill.neu{background:var(--muted-bg);color:var(--ink2)}
      .frel-modelo{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:5px;font-size:11px;font-weight:700;background:var(--blue-soft);color:var(--blue-dk)}
      .frel-nota{background:var(--blue-soft);border:1px solid var(--blue-bd);color:var(--blue-dk);border-radius:9px;padding:8px 12px;font-size:13px;margin-bottom:12px}`;
    document.head.appendChild(st);
  }

  function pillPct(v, bom = 80, medio = 60) {
    if (v == null) return `<span class="frel-pill neu">—</span>`;
    const cls = v >= bom ? "ok" : v >= medio ? "warn" : "bad";
    return `<span class="frel-pill ${cls}">${pctSim(v)}</span>`;
  }

  function baixarCsv(d) {
    if (!d) return;
    const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const linhas = [
      ["RELATÓRIO CONSOLIDADO — CENTRAL QUINZE"],
      ["Período", d.periodo.label, "Competência", `${d.periodo.de} a ${d.periodo.ate}`],
      [],
      ["1. FINANCEIRO POR MÊS (COMPETÊNCIA)"],
      ["Mês", "Receitas", "Despesas", "Resultado", "Margem (%)"],
      ...d.financeiro.meses.map(m => [m.label, m.receitas, m.despesas, m.resultado, m.margemPct ?? ""]),
      ["Total", d.financeiro.totais.receitas, d.financeiro.totais.despesas, d.financeiro.totais.resultado, d.financeiro.totais.margemPct ?? ""],
      [],
      ["2. DESEMPENHO DE PESSOAL NO KANBAN"],
      ["Pessoa", "Cargo", "Modelo", "Papel", "Tarefas", "Entregues", "Online", "Offline", "Em andamento", "Recusas internas", "Recusas cliente", "Aprovação 1ª (%)", "No prazo", "Com atraso", "Sem prazo", "Pontualidade (%)"],
      ...d.pessoal.porPessoa.map(p => [
        p.nome, p.cargo, p.modelo, p.papelTexto, p.totalTarefas, p.entregues, p.entreguesOnline, p.entreguesOffline,
        p.emAndamento, p.recusasInternas, p.recusasCliente, p.taxaPrimeiraPct ?? "", p.noPrazo, p.totalAtraso, p.semPrazo, p.pontualidadePct ?? "",
      ]),
    ];
    const conteudo = "\uFEFF" + linhas.map(r => r.map(csvCell).join(";")).join("\r\n");
    const blob = new Blob([conteudo], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorios-quinze-${d.periodo.de}-a-${d.periodo.ate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function montarRelatorios(ctx) {
    const el = ctx.el;
    const hojeIso = hojeSP();
    const anoAtual = Number(hojeIso.slice(0, 4)) || new Date().getFullYear();
    const mesAtual = Number(hojeIso.slice(5, 7)) || (new Date().getMonth() + 1);
    let dados = null;
    let papelAtual = "todos";

    el.innerHTML = `<div class="frel-h">
        <div>
          <h2>Relatórios</h2>
          <div class="frel-sub">Visão executiva consolidando os números financeiros do período e o desempenho da equipe no Kanban.</div>
        </div>
        <span class="sp"></span>
        <button class="btn" type="button" data-x="csv" disabled>Exportar CSV</button>
        <a class="btn primary" data-x="pdf" target="_blank" rel="noopener">Exportar PDF</a>
      </div>
      <div class="frel-filtros">
        <label>Período
          <select data-f="periodo">
            <option value="mes">Mês</option>
            <option value="trimestre">Trimestre</option>
            <option value="semestre">Semestre</option>
            <option value="ano">Ano</option>
            <option value="personalizado">Competência personalizada</option>
          </select>
        </label>
        <label data-p="ano">Ano<input type="number" data-f="ano" value="${anoAtual}" min="2000" max="2100" style="width:92px"></label>
        <label data-p="n">Qual<select data-f="n"></select></label>
        <label data-p="comp" hidden>Competência de<input type="month" data-f="compDe" value="${anoAtual}-01"></label>
        <label data-p="comp" hidden>até<input type="month" data-f="compAte" value="${anoAtual}-12"></label>
      </div>
      <div data-box="erro"></div>
      <div data-box="conteudo"><div class="frel-card"><span class="frel-sub">Carregando relatórios…</span></div></div>`;

    const box = n => el.querySelector(`[data-box="${n}"]`);
    const fv = n => el.querySelector(`[data-f="${n}"]`)?.value || "";

    function opcoesN() {
      const p = fv("periodo");
      const sel = el.querySelector('[data-f="n"]');
      el.querySelector('[data-p="n"]').hidden = p === "ano" || p === "personalizado";
      el.querySelector('[data-p="ano"]').hidden = p === "personalizado";
      el.querySelectorAll('[data-p="comp"]').forEach(x => { x.hidden = p !== "personalizado"; });
      const ops = p === "mes"
        ? ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]
        : p === "trimestre"
          ? ["1º trimestre", "2º trimestre", "3º trimestre", "4º trimestre"]
          : p === "semestre"
            ? ["1º semestre", "2º semestre"]
            : [];
      const atual = p === "mes" ? mesAtual : p === "trimestre" ? Math.ceil(mesAtual / 3) : Math.ceil(mesAtual / 6);
      sel.innerHTML = ops.map((o, i) => `<option value="${i + 1}"${i + 1 === atual ? " selected" : ""}>${o}</option>`).join("");
    }

    const params = () => new URLSearchParams({
      periodo: fv("periodo"),
      ano: fv("ano"),
      n: fv("n") || "1",
      compDe: fv("compDe"),
      compAte: fv("compAte"),
      papel: papelAtual,
    });

    function renderBarras(lista, total) {
      if (!lista.length) return `<p class="frel-sub" style="margin:0">Sem lançamentos no período.</p>`;
      return `<table class="frel-tbl"><tbody>${lista.map(c => {
        const w = total > 0 ? Math.max(2, Math.min(100, (c.valor / total) * 100)) : 0;
        const pctItem = total > 0 ? pctSim((c.valor / total) * 100) : "—";
        return `<tr>
          <td style="width:42%">${esc(c.nome)}</td>
          <td><div class="frel-bar-track"><div class="frel-bar-fill" style="width:${w}%"></div></div></td>
          <td class="num">${brl(c.valor)} <span class="frel-sub">(${pctItem})</span></td>
        </tr>`;
      }).join("")}</tbody></table>`;
    }

    function renderConteudo() {
      if (!dados) return;
      const p = dados.periodo;
      const f = dados.financeiro;
      const t = f.totais;
      const cx = f.caixa;
      const kp = dados.pessoal;
      const kr = kp.resumo;

      const avisoHist = !kp.temDadosNoPeriodo
        ? `<div class="frel-nota">Ainda não há tarefas registradas no Kanban para <b>${esc(p.label)}</b>. Assim que os cards do mês forem movimentados, os indicadores aparecem aqui automaticamente.</div>`
        : (p.de !== p.ate && kp.mesesComDados.length < f.meses.length
            ? `<div class="frel-nota">Histórico parcial no Kanban: neste período há tarefas registradas em <b>${kp.mesesComDados.map(mesBr).join(", ")}</b>.</div>`
            : "");

      const papeis = [
        ["todos", "Todos os papéis"],
        ["diretor_arte", "Direção de arte"],
        ["responsavel", "Responsável (Social / Atend.)"],
      ];

      box("conteudo").innerHTML = `
        <div class="frel-sec" style="margin-top:0">
          <div class="frel-sec-h">
            <h3>1. Números financeiros · ${esc(p.label)}</h3>
            <span class="frel-sub">Competência ${esc(mesBr(p.de))} a ${esc(mesBr(p.ate))} · comparado com ${esc(p.anterior.label)}</span>
          </div>
          <div class="frel-kpis">
            <div class="frel-kpi pos">
              <b>${brl(t.receitas)}</b>
              <span>Receitas (competência)</span>
              <em>${pctVar(f.variacao.receitas)} vs. anterior · recebido ${brl(t.recebido)}</em>
            </div>
            <div class="frel-kpi neg">
              <b>${brl(t.despesas)}</b>
              <span>Despesas (competência)</span>
              <em>${pctVar(f.variacao.despesas)} vs. anterior · pessoal ${brl(t.despesasPessoal)} (${pctSim(t.pesoPessoalPct)})</em>
            </div>
            <div class="frel-kpi ${t.resultado < 0 ? "neg" : "blue"}">
              <b>${brl(t.resultado)}</b>
              <span>Resultado e margem</span>
              <em>Margem ${pctSim(t.margemPct)} · ${pctVar(f.variacao.resultado)} vs. anterior</em>
            </div>
            <div class="frel-kpi ${cx.saldoLiquido < 0 ? "neg" : ""}">
              <b>${brl(cx.saldoLiquido)}</b>
              <span>Caixa líquido realizado</span>
              <em>+${brl(cx.entradas)} / −${brl(cx.saidas)} pagos no período</em>
            </div>
            <div class="frel-kpi ${f.inadimplencia.valor > 0 ? "neg" : ""}">
              <b>${brl(f.inadimplencia.valor)}</b>
              <span>Inadimplência em atraso</span>
              <em>${f.inadimplencia.quantidade} título(s) vencido(s)</em>
            </div>
          </div>

          <div class="frel-wrap">
            <table class="frel-tbl">
              <thead><tr><th>Mês (competência)</th><th class="num">Receitas</th><th class="num">Despesas</th><th class="num">Resultado</th><th class="num">Margem</th></tr></thead>
              <tbody>
                ${f.meses.map(m => `<tr>
                  <td>${esc(m.label)}</td>
                  <td class="num">${brl(m.receitas)}</td>
                  <td class="num">${brl(m.despesas)}</td>
                  <td class="num" style="color:${m.resultado < 0 ? "var(--danger)" : "var(--ink)"}"><b>${brl(m.resultado)}</b></td>
                  <td class="num">${pctSim(m.margemPct)}</td>
                </tr>`).join("")}
              </tbody>
              <tfoot><tr><td>Total do período</td><td class="num">${brl(t.receitas)}</td><td class="num">${brl(t.despesas)}</td><td class="num">${brl(t.resultado)}</td><td class="num">${pctSim(t.margemPct)}</td></tr></tfoot>
            </table>
          </div>

          <div class="frel-2">
            <div class="frel-card"><h4>Despesas por categoria</h4>${renderBarras(f.despesasPorCategoria, t.despesas)}</div>
            <div class="frel-card"><h4>Top clientes por receita</h4>${renderBarras(f.receitaPorCliente, t.receitas)}</div>
          </div>
        </div>

        <div class="frel-sec">
          <div class="frel-sec-h">
            <h3>2. Desempenho de pessoal no Kanban</h3>
            <div class="frel-seg" role="tablist" aria-label="Filtrar papel no Kanban">
              ${papeis.map(([id, rot]) => `<button type="button" role="tab" aria-selected="${papelAtual === id ? "true" : "false"}" class="${papelAtual === id ? "on" : ""}" data-papel="${id}">${rot}</button>`).join("")}
            </div>
          </div>
          ${avisoHist}
          <div class="frel-kpis">
            <div class="frel-kpi blue">
              <b>${kr.entregues}</b>
              <span>Peças entregues</span>
              <em>${kr.entreguesOnline} online · ${kr.entreguesOffline} offline · ${kr.emAndamento} em andamento</em>
            </div>
            <div class="frel-kpi pos">
              <b>${pctSim(kr.taxaPrimeiraPct)}</b>
              <span>Aprovação de 1ª</span>
              <em>${kr.aprovadasPrimeira} de ${kr.entregues} entregues sem recusa</em>
            </div>
            <div class="frel-kpi ${kr.totalRecusas > 0 ? "neg" : ""}">
              <b>${kr.totalRecusas}</b>
              <span>Recusas no período</span>
              <em>${kr.recusasInternas} internas · ${kr.recusasCliente} do cliente</em>
            </div>
            <div class="frel-kpi ${kr.pontualidadePct != null && kr.pontualidadePct < 70 ? "neg" : "pos"}">
              <b>${pctSim(kr.pontualidadePct)}</b>
              <span>Cumprimento de prazos</span>
              <em>${kr.noPrazo} no prazo · ${kr.totalAtraso} com atraso${kr.semPrazo ? ` · ${kr.semPrazo} sem prazo` : ""}</em>
            </div>
          </div>

          <div class="frel-wrap">
            <table class="frel-tbl">
              <thead><tr>
                <th>Pessoa</th>
                <th>Papel</th>
                <th class="num">Entregues</th>
                <th class="num">Em and.</th>
                <th class="num">Rec. internas</th>
                <th class="num">Rec. cliente</th>
                <th class="num">Aprov. 1ª</th>
                <th class="num">No prazo</th>
                <th class="num">Atraso</th>
                <th class="num">Pontualidade</th>
              </tr></thead>
              <tbody>
                ${kp.porPessoa.length ? kp.porPessoa.map(x => `<tr>
                  <td>
                    <b>${esc(x.nome)}</b>${x.modelo ? `<span class="frel-modelo">${esc(x.modelo)}</span>` : ""}
                    ${x.cargo ? `<div class="frel-sub">${esc(x.cargo)}</div>` : ""}
                  </td>
                  <td><span class="frel-sub">${esc(x.papelTexto)}</span></td>
                  <td class="num"><b>${x.entregues}</b><div class="frel-sub">${x.entreguesOnline} on · ${x.entreguesOffline} off</div></td>
                  <td class="num">${x.emAndamento}</td>
                  <td class="num">${x.recusasInternas}</td>
                  <td class="num">${x.recusasCliente}</td>
                  <td class="num">${pillPct(x.taxaPrimeiraPct, 80, 60)}</td>
                  <td class="num">${x.noPrazo}</td>
                  <td class="num" style="color:${x.totalAtraso > 0 ? "var(--danger)" : "inherit"}">${x.totalAtraso}${x.abertasAtraso > 0 ? `<div class="frel-sub">${x.abertasAtraso} aberta(s)</div>` : ""}</td>
                  <td class="num">${pillPct(x.pontualidadePct, 85, 65)}${x.semPrazo ? `<div class="frel-sub">${x.semPrazo} s/ prazo</div>` : ""}</td>
                </tr>`).join("") : `<tr><td colspan="10" class="frel-sub" style="text-align:center;padding:18px">Nenhuma pessoa com tarefas neste recorte.</td></tr>`}
              </tbody>
              ${kp.porPessoa.length ? `<tfoot><tr>
                <td colspan="2">Total da equipe (tarefas únicas: ${kr.totalTarefas})${kp.semResponsavel ? ` · ${kp.semResponsavel} sem responsável` : ""}</td>
                <td class="num">${kr.entregues}</td>
                <td class="num">${kr.emAndamento}</td>
                <td class="num">${kr.recusasInternas}</td>
                <td class="num">${kr.recusasCliente}</td>
                <td class="num">${pctSim(kr.taxaPrimeiraPct)}</td>
                <td class="num">${kr.noPrazo}</td>
                <td class="num">${kr.totalAtraso}</td>
                <td class="num">${pctSim(kr.pontualidadePct)}</td>
              </tr></tfoot>` : ""}
            </table>
          </div>
        </div>`;
    }

    async function carregar() {
      box("erro").innerHTML = "";
      const qs = params();
      el.querySelector('[data-x="pdf"]').href = "/api/m?r=fin/pdf&qual=relatorios&" + qs;
      try {
        dados = await api("relatorios&" + qs);
        el.querySelector('[data-x="csv"]').disabled = false;
        renderConteudo();
      } catch (e) {
        box("erro").innerHTML = QZ.ui.erroBox(e);
      }
    }

    el.addEventListener("change", ev => {
      if (ev.target?.dataset?.f === "periodo") opcoesN();
      if (ev.target?.dataset?.f) carregar();
    });
    el.addEventListener("click", ev => {
      const btnPapel = ev.target.closest("[data-papel]");
      if (btnPapel) {
        papelAtual = btnPapel.dataset.papel || "todos";
        carregar();
        return;
      }
      if (ev.target.closest('[data-x="csv"]')) baixarCsv(dados);
    });

    opcoesN();
    return carregar;
  }

  let recarregar = null;
  QZ.modulo({
    id: "relatorios",
    iniciar(ctx) {
      recarregar = montarRelatorios(ctx);
      if (!ctx.el.hidden) recarregar();
    },
    aoMostrar() {
      if (recarregar) recarregar();
    },
  });
})();
