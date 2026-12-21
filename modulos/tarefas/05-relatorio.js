// Relatório das 20h (configuração, prévia e histórico: Mestre e gestão).

function relatorio(ctx) {
  const el = ctx.el;
  let ultimaPrevia = null, ultimoHistorico = [], histAberto = null;

  function renderHistorico() {
    const box = el.querySelector('[data-box="hist"]'); if (!box) return;
    if (!ultimoHistorico.length) { box.innerHTML = `<div class="tr-vazio">Nenhum envio ainda.</div>`; return; }
    box.innerHTML = `<table class="tr-tbl"><thead><tr><th>Dia</th><th>Tipo</th><th>Status</th><th>Mensagens</th><th>Quando</th><th>Erro</th><th style="text-align:right">Relatório</th></tr></thead><tbody>
      ${ultimoHistorico.map((x, idx) => {
        const aberto = histAberto === idx;
        const msgs = Array.isArray(x.mensagens) ? x.mensagens : [];
        return `<tr>
          <td>${brAno(x.data)}</td>
          <td>${x.tipo === "teste" ? "Teste" + (x.por ? " (" + esc(x.por.nome) + ")" : "") : x.somenteTeste ? "Diário (só nº de teste)" : "Diário"}</td>
          <td><span class="tr-st ${esc(x.status)}">${esc(x.status)}</span></td>
          <td>${x.partes || msgs.length || ""}</td>
          <td>${dataHora(x.fim || x.em || x.inicio)}</td>
          <td class="tr-sub">${esc(x.erro || (x.resultados || []).find(r => !r.ok)?.erro || "")}</td>
          <td style="text-align:right;white-space:nowrap"><button class="btn small" type="button" data-x="ver-hist" data-hidx="${idx}">${aberto ? "Ocultar" : "Ver relatório"}</button></td>
        </tr>${aberto ? `<tr><td colspan="7" style="background:var(--surface);padding:12px 14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
            <b style="font-size:13.5px">Relatório de ${brAno(x.data)} (${x.tipo === "teste" ? "Envio de teste" : "Envio diário"})</b>
            <div style="display:flex;gap:6px">
              <button class="btn small primary" type="button" data-x="copiar-hist" data-hidx="${idx}">Copiar este relatório</button>
              <button class="btn small" type="button" data-x="ver-hist" data-hidx="${idx}">Fechar</button>
            </div>
          </div>
          ${msgs.map(m => `<pre class="tr-pre" style="margin-bottom:8px">${esc(m)}</pre>`).join("")}
        </td></tr>` : ""}`;
      }).join("")}</tbody></table>`;
  }

  async function carregar() {
    let c, p, h;
    try { [c, p, h] = await Promise.all([api("relatorio.config"), api("relatorio.previa"), api("relatorio.historico")]); }
    catch (e) { el.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
    ultimaPrevia = p; ultimoHistorico = h.historico || []; histAberto = null;
    const cfg = c.config;
    el.innerHTML = `<div class="tr-h"><div><h2>Relatório das 20h</h2><div class="tr-sub">Resumo diário no WhatsApp do Meu to-do (lista pessoal, não é tarefa de produção) e pendências.</div></div></div>
      ${c.whatsapp ? "" : `<div class="note warn" style="margin-bottom:12px"><b>Envio automático via API aguardando credenciais no servidor</b> (faltam <code>WHATSAPP_API_URL</code> e <code>WHATSAPP_TOKEN</code>).<br>O envio manual está liberado: use o botão <b>Copiar relatório</b> abaixo para colar no WhatsApp a qualquer momento.</div>`}
      ${c.producao ? "" : `<div class="note" style="margin-bottom:12px">Este é um ambiente de teste: o envio automático vai só para o número de teste, nunca para o destino real.</div>`}
      <form class="tr-card" data-x="cfg"><h3 style="margin:0 0 10px;font-size:15px">Configuração</h3><div class="tr-grid">
        <label style="flex-direction:row;align-items:center;gap:8px;color:var(--ink)"><input type="checkbox" data-c="ativo"${cfg.ativo ? " checked" : ""}> Envio automático ligado</label>
        <label>Horário (Fortaleza)<select data-c="hora">${c.horas.map(x => `<option${x === cfg.hora ? " selected" : ""}>${x}</option>`).join("")}</select></label>
        <div><div class="tr-sub" style="margin-bottom:4px">Dias</div><div class="tr-dias">${DIAS.map((d, i) => `<label><input type="checkbox" data-dia="${i}"${cfg.dias.includes(i) ? " checked" : ""}> ${d}</label>`).join("")}</div></div>
        <label>Destino (números com DDI e DDD, separados por vírgula)<input data-c="destino" value="${esc(cfg.destino)}" placeholder="${c.destinoVercel.length ? "Vazio = padrão (" + esc(c.destinoVercel.join(", ")) + ")" : "Ex.: 5585999999999 ou id-do-grupo@g.us"}"></label>
        <label>Número de teste (para onde vai o botão de teste)<input data-c="numeroTeste" value="${esc(cfg.numeroTeste)}" placeholder="${c.testeVercel.length ? "Vazio = padrão (" + esc(c.testeVercel.join(", ")) + ")" : "Ex.: 5585999999999 ou id-do-grupo@g.us"}"></label></div>
        <p class="tr-sub" style="margin:10px 0 0">O envio sai na primeira passada da rotina depois do horário escolhido. Nunca sai duas vezes no mesmo dia.</p>
        <div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button class="btn primary" type="submit">Salvar configuração</button><span class="tr-sub" data-c="msg" style="color:var(--danger)"></span></div></form>
      <div class="tr-card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0;font-size:15px">Prévia do relatório de hoje</h3><span class="tr-sub">${p.partes.length > 1 ? `${p.partes.length} mensagens (dividido para caber no WhatsApp)` : "1 mensagem"}</span><span style="flex:1"></span>
        <button class="btn primary" type="button" data-x="copiar-tudo">Copiar relatório</button>
        <button class="btn" type="button" data-x="teste"${c.whatsapp ? "" : " disabled"} title="${c.whatsapp ? "Enviar teste para o número de teste" : "Requer WHATSAPP_API_URL e WHATSAPP_TOKEN"}">Enviar agora (teste)</button>
        <button class="btn" type="button" data-x="enviar-oficial"${c.whatsapp ? "" : " disabled"} title="${c.whatsapp ? "Enviar relatório oficial do dia para os números de Destino" : "Requer WHATSAPP_API_URL e WHATSAPP_TOKEN"}">Enviar relatório oficial</button><span class="tr-sub" data-x="tmsg" style="color:var(--danger)"></span></div>
        ${p.partes.map((x, idx) => `<div style="margin-bottom:12px"><pre class="tr-pre">${esc(x)}</pre>${p.partes.length > 1 ? `<div style="margin-top:4px;display:flex;justify-content:flex-end"><button class="btn small" type="button" data-x="copiar-parte" data-idx="${idx}">Copiar parte ${idx + 1}</button></div>` : ""}</div>`).join("")}</div>
      <div class="tr-card"><h3 style="margin:0 0 10px;font-size:15px">Histórico de envios</h3><div data-box="hist"></div></div>`;
    renderHistorico();

    el.querySelector('[data-x="cfg"]').addEventListener("submit", async ev => {
      ev.preventDefault();
      const q = n => el.querySelector(`[data-c="${n}"]`);
      const ativo = q("ativo").checked;
      const destino = q("destino").value.trim();
      if (ativo && !destino && !c.destinoVercel.length) {
        q("msg").textContent = "Para ligar o envio automático, preencha os números de destino.";
        q("destino").focus();
        return;
      }
      q("msg").textContent = "";
      const b = { ativo, hora: q("hora").value, dias: [...el.querySelectorAll("[data-dia]")].filter(x => x.checked).map(x => +x.dataset.dia), destino, numeroTeste: q("numeroTeste").value };
      try { await api("relatorio.config.salvar", b); ctx.toast("Configuração salva"); carregar(); } catch (e) { q("msg").textContent = e.message; }
    });
  }

  el.addEventListener("click", async ev => {
    const btn = ev.target.closest("[data-x]");
    if (!btn || !ultimaPrevia) return;
    const x = btn.dataset.x;
    if (x === "copiar-tudo") {
      const ok = await copiar(ultimaPrevia.partes.join("\n\n---\n\n"));
      ctx.toast(ok ? "Relatório copiado! Cole no WhatsApp." : "Não foi possível copiar. Selecione o texto manualmente.");
      return;
    }
    if (x === "copiar-parte") {
      const idx = Number(btn.dataset.idx);
      const ok = await copiar(ultimaPrevia.partes[idx] || "");
      ctx.toast(ok ? `Parte ${idx + 1} copiada!` : "Não foi possível copiar.");
      return;
    }
    if (x === "teste") {
      btn.disabled = true; el.querySelector('[data-x="tmsg"]').textContent = "Enviando…";
      try { const r = await api("relatorio.teste", {}); ctx.toast(`Teste enviado (${r.partes} mensagem${r.partes > 1 ? "s" : ""})`); carregar(); }
      catch (e) { el.querySelector('[data-x="tmsg"]').textContent = e.message; btn.disabled = false; }
      return;
    }
    if (x === "ver-hist") {
      const idx = Number(btn.dataset.hidx);
      if (histAberto === idx) { histAberto = null; renderHistorico(); return; }
      const item = ultimoHistorico[idx]; if (!item) return;
      if (!Array.isArray(item.mensagens) || !item.mensagens.length) {
        btn.disabled = true; btn.textContent = "Carregando…";
        try {
          const r = await api("relatorio.ver", { id: item.id, tipo: item.tipo, data: item.data });
          item.mensagens = r.mensagens || [];
        } catch (e) { ctx.toast(e.message); btn.disabled = false; btn.textContent = "Ver relatório"; return; }
      }
      histAberto = idx;
      renderHistorico();
      return;
    }
    if (x === "copiar-hist") {
      const item = ultimoHistorico[Number(btn.dataset.hidx)];
      const ok = await copiar((item?.mensagens || []).join("\n\n---\n\n"));
      ctx.toast(ok ? "Relatório do histórico copiado!" : "Não foi possível copiar.");
      return;
    }
    if (x === "enviar-oficial") {
      if (!confirm("Enviar agora o relatório oficial de hoje para os números de Destino configurados?")) return;
      btn.disabled = true; el.querySelector('[data-x="tmsg"]').textContent = "Enviando relatório oficial…";
      try { const r = await api("relatorio.enviar", {}); ctx.toast(`Relatório oficial enviado (${r.partes} mensagem${r.partes > 1 ? "s" : ""})`); carregar(); }
      catch (e) { el.querySelector('[data-x="tmsg"]').textContent = e.message; btn.disabled = false; }
    }
  });
  return carregar;
}
