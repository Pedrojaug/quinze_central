// Cadastro único de clientes (Task #24) — 04-aba-cadastro.js: sub-abas Dados & Contatos e Responsáveis & Links.
function ccCriarRascunho(cli) {
  const c = cli || {};
  const cont = c.contatos || {};
  const lnk = c.links || {};
  const com = c.comercial || {};
  return {
    id: c.id || "",
    nome: c.nome || "",
    nomeFantasia: c.nomeFantasia || "",
    razaoSocial: c.razaoSocial || "",
    documento: c.documento || "",
    segmento: c.segmento || "",
    endereco: c.endereco || "",
    cidade: c.cidade || "",
    uf: c.uf || "",
    status: c.status || "ativo",
    contatos: {
      decisor: { nome: cont.decisor?.nome || "", cargo: cont.decisor?.cargo || "", telefone: cont.decisor?.telefone || "", email: cont.decisor?.email || "" },
      aprovacaoPecas: { nome: cont.aprovacaoPecas?.nome || "", telefone: cont.aprovacaoPecas?.telefone || "", email: cont.aprovacaoPecas?.email || "", canalPreferido: cont.aprovacaoPecas?.canalPreferido || "" },
      financeiro: { nome: cont.financeiro?.nome || "", telefone: cont.financeiro?.telefone || "", email: cont.financeiro?.email || "" },
    },
    atendimentoLogin: c.atendimentoLogin || "",
    atendimentoNome: c.atendimentoNome || "",
    socialLogin: c.socialLogin || "",
    socialNome: c.socialNome || "",
    diretorArteLogin: c.diretorArteLogin || "",
    diretorArteNome: c.diretorArteNome || "",
    gestorTrafegoNome: c.gestorTrafegoNome || "",
    links: {
      instagram: lnk.instagram || "",
      outrasRedes: lnk.outrasRedes || "",
      site: lnk.site || "",
      googleMaps: lnk.googleMaps || "",
      pastaDrive: lnk.pastaDrive || "",
      grupoWhatsapp: lnk.grupoWhatsapp || "",
      docAcessos: lnk.docAcessos || "",
    },
    comercial: {
      valorFeeMensal: com.valorFeeMensal ?? "",
      tipoContrato: com.tipoContrato || "",
      formaPagamento: com.formaPagamento || "",
      diaPagamento: com.diaPagamento ?? "",
      indiceReajuste: com.indiceReajuste || "",
      inicioRelacionamento: com.inicioRelacionamento || "",
      observacoesComerciais: com.observacoesComerciais || "",
    },
  };
}

function ccAplicarCampoRascunho(rascunho, caminho, valor) {
  const partes = String(caminho || "").split(".");
  if (partes.length === 1) {
    rascunho[partes[0]] = valor;
  } else if (partes.length === 2 && rascunho[partes[0]]) {
    rascunho[partes[0]][partes[1]] = valor;
  } else if (partes.length === 3 && rascunho[partes[0]]?.[partes[1]]) {
    rascunho[partes[0]][partes[1]][partes[2]] = valor;
  }
}

function ccRenderAbaDados(st) {
  const r = st.rascunho;
  const perms = st.dados?.permissoes || {};
  const ro = perms.podeEditar ? "" : " disabled";
  const ufs = st.dados?.ufs || [];
  const d = r.contatos.decisor;
  const ap = r.contatos.aprovacaoPecas;
  const fin = r.contatos.financeiro;

  return `
    <div class="cc-sec">
      <h4>🏢 Dados cadastrais</h4>
      <div class="cc-grid">
        <div class="cc-fld"><label>Nome usual (Carteira / Kanban) *</label><input data-cc-f="nome" value="${esc(r.nome)}" placeholder="Ex.: CLÍNICA SOL"${ro}></div>
        <div class="cc-fld"><label>Nome fantasia</label><input data-cc-f="nomeFantasia" value="${esc(r.nomeFantasia)}" placeholder="Nome comercial"${ro}></div>
        <div class="cc-fld"><label>CNPJ ou CPF</label><input data-cc-f="documento" value="${esc(r.documento)}" placeholder="00.000.000/0000-00"${ro}></div>
        <div class="cc-fld"><label>Status</label>
          <select data-cc-f="status"${ro}>
            <option value="ativo"${r.status === "ativo" ? " selected" : ""}>Ativo</option>
            <option value="inativo"${r.status === "inativo" ? " selected" : ""}>Inativo</option>
          </select>
        </div>
        <div class="cc-fld full"><label>Razão social</label><input data-cc-f="razaoSocial" value="${esc(r.razaoSocial)}" placeholder="Razão social conforme contrato"${ro}></div>
        <div class="cc-fld"><label>Segmento</label><input data-cc-f="segmento" value="${esc(r.segmento)}" placeholder="Ex.: Clínica odontológica"${ro}></div>
        <div class="cc-fld"><label>Cidade</label><input data-cc-f="cidade" value="${esc(r.cidade)}" placeholder="Ex.: Mossoró"${ro}></div>
        <div class="cc-fld"><label>UF</label>
          <select data-cc-f="uf"${ro}>
            <option value="">—</option>
            ${ufs.map(u => `<option value="${esc(u)}"${r.uf === u ? " selected" : ""}>${esc(u)}</option>`).join("")}
          </select>
        </div>
        <div class="cc-fld full"><label>Endereço completo</label><input data-cc-f="endereco" value="${esc(r.endereco)}" placeholder="Rua, número, bairro, CEP"${ro}></div>
      </div>
    </div>

    <div class="cc-sec">
      <h4>📞 Contatos do cliente</h4>
      <div class="cc-contatos-grid">
        <div class="cc-contato-card">
          <b>🎯 Decisor</b>
          <div class="cc-fld"><label>Nome</label><input data-cc-f="contatos.decisor.nome" value="${esc(d.nome)}" placeholder="Quem decide / assina"${ro}></div>
          <div class="cc-fld"><label>Cargo</label><input data-cc-f="contatos.decisor.cargo" value="${esc(d.cargo)}" placeholder="Ex.: Sócio-diretor"${ro}></div>
          <div class="cc-fld"><label>WhatsApp / Telefone</label><input data-cc-f="contatos.decisor.telefone" value="${esc(d.telefone)}" placeholder="(84) 99999-0000"${ro}></div>
          <div class="cc-fld"><label>E-mail</label><input type="email" data-cc-f="contatos.decisor.email" value="${esc(d.email)}" placeholder="decisor@empresa.com"${ro}></div>
        </div>

        <div class="cc-contato-card">
          <b>✅ Aprovação de peças</b>
          <div class="cc-fld"><label>Nome</label><input data-cc-f="contatos.aprovacaoPecas.nome" value="${esc(ap.nome)}" placeholder="Quem aprova conteúdos"${ro}></div>
          <div class="cc-fld"><label>Canal preferido</label><input data-cc-f="contatos.aprovacaoPecas.canalPreferido" value="${esc(ap.canalPreferido)}" placeholder="Ex.: Grupo WhatsApp, E-mail"${ro}></div>
          <div class="cc-fld"><label>WhatsApp / Telefone</label><input data-cc-f="contatos.aprovacaoPecas.telefone" value="${esc(ap.telefone)}" placeholder="(84) 99999-0000"${ro}></div>
          <div class="cc-fld"><label>E-mail</label><input type="email" data-cc-f="contatos.aprovacaoPecas.email" value="${esc(ap.email)}" placeholder="marketing@empresa.com"${ro}></div>
        </div>

        ${perms.podeVerContatoFinanceiro ? `
        <div class="cc-contato-card">
          <b>💳 Financeiro <span class="qz-badge qz-badge-info" style="font-size:10.5px">Gestão / Atend.</span></b>
          <div class="cc-fld"><label>Nome</label><input data-cc-f="contatos.financeiro.nome" value="${esc(fin.nome)}" placeholder="Responsável por notas/boletos"${ro}></div>
          <div class="cc-fld"><label>WhatsApp / Telefone</label><input data-cc-f="contatos.financeiro.telefone" value="${esc(fin.telefone)}" placeholder="(84) 99999-0000"${ro}></div>
          <div class="cc-fld"><label>E-mail de cobrança</label><input type="email" data-cc-f="contatos.financeiro.email" value="${esc(fin.email)}" placeholder="financeiro@empresa.com"${ro}></div>
        </div>` : ""}
      </div>
    </div>

    ${perms.podeEditar ? `<div class="cc-bar-acts"><button type="button" class="btn primary" data-cc="salvar-cadastro">${st.modoNovo ? "Criar cliente" : "Salvar cadastro"}</button><span class="cc-sub" data-cc="msg-cadastro"></span></div>` : ""}`;
}

function ccRenderAbaLinks(st) {
  const r = st.rascunho;
  const perms = st.dados?.permissoes || {};
  const ro = perms.podeEditar ? "" : " disabled";
  const eq = st.dados?.equipe || [];
  const L = r.links;

  const datalistEquipe = `<datalist id="ccEqList">${eq.map(u => `<option value="${esc(u.nome)}">`).join("")}</datalist>`;

  return `
    ${datalistEquipe}
    <div class="cc-sec">
      <h4>👥 Responsáveis na agência</h4>
      <div class="cc-grid">
        <div class="cc-fld"><label>Atendimento</label><input data-cc-f="atendimentoNome" list="ccEqList" value="${esc(r.atendimentoNome)}" placeholder="Nome do atendimento"${ro}></div>
        <div class="cc-fld"><label>Social media</label><input data-cc-f="socialNome" list="ccEqList" value="${esc(r.socialNome)}" placeholder="Nome do social media"${ro}></div>
        <div class="cc-fld"><label>Diretor de arte</label><input data-cc-f="diretorArteNome" list="ccEqList" value="${esc(r.diretorArteNome)}" placeholder="Nome do DA principal"${ro}></div>
        <div class="cc-fld"><label>Gestor de tráfego</label><input data-cc-f="gestorTrafegoNome" list="ccEqList" value="${esc(r.gestorTrafegoNome)}" placeholder="Se contratado"${ro}></div>
      </div>
    </div>

    <div class="cc-sec">
      <h4>🔗 Links operacionais do cliente</h4>
      <div class="cc-grid">
        <div class="cc-fld">
          <label>Instagram</label>
          <div class="cc-link-row">
            <input data-cc-f="links.instagram" value="${esc(L.instagram)}" placeholder="@perfil ou https://instagram.com/..."${ro}>
            ${ccBotaoAbrirLink(L.instagram, "instagram", "Abrir ↗")}
          </div>
        </div>
        <div class="cc-fld">
          <label>Site</label>
          <div class="cc-link-row">
            <input data-cc-f="links.site" value="${esc(L.site)}" placeholder="https://..."${ro}>
            ${ccBotaoAbrirLink(L.site, "site", "Abrir ↗")}
          </div>
        </div>
        <div class="cc-fld">
          <label>Pasta do cliente no Google Drive</label>
          <div class="cc-link-row">
            <input data-cc-f="links.pastaDrive" value="${esc(L.pastaDrive)}" placeholder="https://drive.google.com/drive/folders/..."${ro}>
            ${ccBotaoAbrirLink(L.pastaDrive, "url", "Drive ↗")}
          </div>
        </div>
        <div class="cc-fld">
          <label>Grupo do cliente no WhatsApp</label>
          <div class="cc-link-row">
            <input data-cc-f="links.grupoWhatsapp" value="${esc(L.grupoWhatsapp)}" placeholder="https://chat.whatsapp.com/... ou nome"${ro}>
            ${ccBotaoAbrirLink(L.grupoWhatsapp, "url", "Abrir ↗")}
          </div>
        </div>
        <div class="cc-fld">
          <label>Google Maps / Perfil da Empresa</label>
          <div class="cc-link-row">
            <input data-cc-f="links.googleMaps" value="${esc(L.googleMaps)}" placeholder="https://maps.google.com/..."${ro}>
            ${ccBotaoAbrirLink(L.googleMaps, "url", "Maps ↗")}
          </div>
        </div>
        <div class="cc-fld">
          <label>Outras redes sociais</label>
          <input data-cc-f="links.outrasRedes" value="${esc(L.outrasRedes)}" placeholder="TikTok, LinkedIn, YouTube…"${ro}>
        </div>
      </div>

      <div class="cc-acessos-box">
        <b>🔐 Link do documento de acessos (sem senhas!)</b>
        <div class="cc-sub" style="margin:3px 0 8px">Senhas <b>nunca</b> devem ser digitadas na Central. Cole apenas o endereço <code>https://</code> do documento de acessos salvo na pasta do cliente.</div>
        <div class="cc-link-row">
          <input type="url" data-cc-f="links.docAcessos" value="${esc(L.docAcessos)}" placeholder="https://docs.google.com/document/d/..."${ro}>
          ${ccBotaoAbrirLink(L.docAcessos, "url", "Abrir doc de acessos ↗")}
        </div>
      </div>
    </div>

    ${perms.podeEditar ? `<div class="cc-bar-acts"><button type="button" class="btn primary" data-cc="salvar-cadastro">${st.modoNovo ? "Criar cliente" : "Salvar cadastro"}</button><span class="cc-sub" data-cc="msg-cadastro"></span></div>` : ""}`;
}
