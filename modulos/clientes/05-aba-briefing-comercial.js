// Cadastro único de clientes (Task #24) — 05-aba-briefing-comercial.js: sub-aba Briefing (9 seções + IA) e Comercial & Contratos (só Gestão).
function ccRenderAbaBriefing(st) {
  if (st.modoNovo) {
    return ccUi.vazio("Salve o cliente primeiro na aba Dados & Contatos para preencher a Ficha de Briefing.");
  }
  const bri = st.detalhe?.briefing || {};
  const secoesDef = st.dados?.secoesBriefing || [];
  const sec = bri.secoes || {};
  const comp = bri.completude || { preenchidas: 0, total: secoesDef.length || 9, percentual: 0 };
  const perms = st.dados?.permissoes || {};
  const ro = perms.podeEditar ? "" : " readonly";
  const versoes = bri.versoes || [];

  const iaBox = perms.podeEditar && st.dados?.ia && st.iaAberta
    ? `<div class="cc-ia">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
          <b>✨ Distribuir briefing antigo com IA</b>
          <button type="button" class="btn small" data-cc="bri-ia-fechar">Fechar</button>
        </div>
        <div class="cc-sub" style="margin-bottom:8px">Cole o texto do briefing atual (Docs, ClickUp, PDF copiado ou notas). A IA organiza nas 9 seções abaixo para você revisar antes de salvar.</div>
        <textarea data-cc="bri-ia-txt" rows="5" style="width:100%;box-sizing:border-box" placeholder="Cole aqui o briefing existente do cliente…"></textarea>
        <div class="cc-bar-acts">
          <button type="button" class="btn primary small" data-cc="bri-ia-run">Distribuir nas 9 seções</button>
          <span class="cc-sub" data-cc="bri-ia-msg"></span>
        </div>
      </div>`
    : "";

  const histHtml = versoes.length
    ? `<div class="cc-sec" style="margin-top:14px">
        <h4>🕒 Histórico de versões (${versoes.length})</h4>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${versoes.map(v => `<div class="cc-ver">
            <div>
              <b>v${v.versao}</b> · <span class="cc-sub">${esc(v.criadoPorNome || "Sistema")} em ${brHora(v.criadoEm)}</span>
              ${v.resumoAlteracao ? `<div class="cc-sub">${esc(v.resumoAlteracao)}</div>` : ""}
            </div>
            <button type="button" class="btn small" data-cc-bri-ver="${v.versao}">Carregar v${v.versao} no editor</button>
          </div>`).join("")}
        </div>
      </div>`
    : "";

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px">
      <div class="cc-sub">${bri.versaoAtual ? `Versão atual <b>v${bri.versaoAtual}</b> · ` : ""}<b>${comp.preenchidas}/${comp.total}</b> seções preenchidas (${comp.percentual}%)${bri.atualizadoPorNome ? ` · por ${esc(bri.atualizadoPorNome)}` : ""}</div>
      ${perms.podeEditar && st.dados?.ia ? `<button type="button" class="btn small" data-cc="bri-ia-toggle">✨ Organizar texto com IA</button>` : ""}
    </div>
    ${iaBox}
    <div class="cc-bri-grid">
      ${secoesDef.map(s => `<div class="cc-bri-sec">
        <label for="cc_bri_${esc(s.id)}">${esc(s.rotulo)}</label>
        <small>${esc(s.dica || "")}</small>
        <textarea id="cc_bri_${esc(s.id)}" data-cc-bri="${esc(s.id)}"${ro}>${esc(sec[s.id] || "")}</textarea>
      </div>`).join("")}
    </div>
    ${perms.podeEditar ? `<div class="cc-bar-acts">
      <input data-cc="bri-resumo" placeholder="Resumo opcional desta alteração (ex.: atualização de campanha)" style="flex:1;min-width:220px">
      <button type="button" class="btn primary" data-cc="bri-salvar">${bri.versaoAtual ? `Salvar v${bri.versaoAtual + 1}` : "Salvar ficha (v1)"}</button>
      <span class="cc-sub" data-cc="bri-msg"></span>
    </div>` : `<div class="note" style="margin-top:12px">Seu perfil possui acesso somente leitura à ficha de briefing.</div>`}
    ${histHtml}`;
}

function ccRenderAbaComercial(st) {
  const perms = st.dados?.permissoes || {};
  if (!perms.podeVerComercial) {
    return `<div class="note warn">Dados comerciais e contratos são restritos à Gestão e ao Mestre.</div>`;
  }
  const r = st.rascunho;
  const com = r.comercial || {};
  const contratos = st.detalhe?.contratos || [];
  const propostas = st.detalhe?.propostas || [];

  const contratosHtml = contratos.length
    ? `<div style="overflow-x:auto"><table class="cc-tbl">
        <thead><tr><th>Contraparte</th><th>Tipo</th><th>Valor mensal</th><th>Vigência</th><th>Status</th><th></th></tr></thead>
        <tbody>${contratos.map(c => {
          const [rot, tom] = CC_STATUS_CONTRATO[c.status] || [c.status, "neutro"];
          return `<tr>
            <td><b>${esc(c.contraparte)}</b></td>
            <td>${esc(c.tipo || "—")}</td>
            <td>${c.valorMensal != null ? brl(c.valorMensal) : "—"}</td>
            <td>${c.inicio ? br(c.inicio) : "—"} até ${c.dataFinal ? br(c.dataFinal) : "—"}</td>
            <td><span class="qz-badge qz-badge-${tom}">${esc(rot)}</span></td>
            <td>${c.temArquivo ? `<a class="btn small" href="/api/m?r=adm/contrato.arquivo&id=${encodeURIComponent(c.id)}" target="_blank" rel="noopener" style="text-decoration:none">PDF ↗</a>` : ""}</td>
          </tr>`;
        }).join("")}</tbody>
      </table></div>`
    : `<div class="cc-sub">Nenhum contrato vinculado a este cliente ainda. <a href="/app?m=administrativo#contratos" style="font-weight:600">Abrir Contratos →</a></div>`;

  const propostasHtml = propostas.length
    ? `<div style="overflow-x:auto"><table class="cc-tbl">
        <thead><tr><th>Tipo</th><th>Valor</th><th>Envio</th><th>Status</th></tr></thead>
        <tbody>${propostas.map(p => `<tr>
          <td>${esc(p.tipo)}</td>
          <td><b>${brl(p.valor)}</b></td>
          <td>${br(p.dataEnvio)}</td>
          <td><span class="qz-badge qz-badge-${p.status === "aceita" ? "ok" : p.status === "recusada" ? "danger" : "warn"}">${esc(p.status)}</span></td>
        </tr>`).join("")}</tbody>
      </table></div>`
    : `<div class="cc-sub">Nenhuma proposta vinculada registrada para este cliente.</div>`;

  return `
    <div class="cc-sec" style="border-color:var(--blue-bd)">
      <h4>💼 Condições comerciais <span class="qz-badge qz-badge-info" style="font-size:10.5px">Exclusivo Gestão</span></h4>
      <div class="cc-grid">
        <div class="cc-fld"><label>Fee mensal (R$)</label><input type="number" step="0.01" min="0" data-cc-f="comercial.valorFeeMensal" value="${esc(com.valorFeeMensal ?? "")}" placeholder="0,00"></div>
        <div class="cc-fld"><label>Tipo de contrato</label><input data-cc-f="comercial.tipoContrato" value="${esc(com.tipoContrato)}" placeholder="Ex.: Fee mensal"></div>
        <div class="cc-fld"><label>Forma de pagamento</label><input data-cc-f="comercial.formaPagamento" value="${esc(com.formaPagamento)}" placeholder="Ex.: Boleto, PIX"></div>
        <div class="cc-fld"><label>Dia de pagamento</label><input type="number" min="1" max="31" data-cc-f="comercial.diaPagamento" value="${esc(com.diaPagamento ?? "")}" placeholder="1 a 31"></div>
        <div class="cc-fld"><label>Índice de reajuste</label><input data-cc-f="comercial.indiceReajuste" value="${esc(com.indiceReajuste)}" placeholder="Ex.: IGP-M, IPCA"></div>
        <div class="cc-fld"><label>Início do relacionamento</label><input type="date" data-cc-f="comercial.inicioRelacionamento" value="${esc(com.inicioRelacionamento)}"></div>
        <div class="cc-fld full"><label>Observações comerciais (confidencial)</label><textarea rows="3" data-cc-f="comercial.observacoesComerciais" placeholder="Acordos de reajuste, descontos temporários, condições especiais…">${esc(com.observacoesComerciais)}</textarea></div>
      </div>
      <div class="cc-bar-acts">
        <button type="button" class="btn primary" data-cc="salvar-cadastro">Salvar dados comerciais</button>
        <span class="cc-sub" data-cc="msg-cadastro"></span>
      </div>
    </div>

    ${!st.modoNovo ? `
    <div class="cc-sec">
      <h4>📄 Contratos vinculados (${contratos.length})</h4>
      ${contratosHtml}
    </div>
    <div class="cc-sec">
      <h4>📑 Propostas comerciais (${propostas.length})</h4>
      ${propostasHtml}
    </div>` : ""}`;
}
