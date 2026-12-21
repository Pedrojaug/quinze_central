// Tarefas > Kanban — 03e-aprovacao.js: visualização integrada "Aprovação de Peças" (subtarefas do mês com arte enviada).
const KB_APROV_CATS = [
  { id: "em_revisao", rotulo: "Em revisão" },
  { id: "aguardando_cliente", rotulo: "Aguard. cliente" },
  { id: "aprovada_cliente", rotulo: "Aprovadas" },
  { id: "para_alteracao", rotulo: "Para alteração" },
  { id: "todas", rotulo: "Todas do mês" },
];

const KB_APROV_ACAO = {
  envio: "enviou arte",
  reenvio: "reenviou arte",
  edicao_aprovada: "editou material aprovado",
  edicao: "editou material",
  aprovada: "aprovou",
  reprovada: "reprovou",
  alteracao_solicitada: "pediu alteração",
  aprovada_cliente: "registrou aprovação do cliente",
  recusada_cliente: "registrou ajuste do cliente",
  comentario: "comentou",
};

function kbAprovArqUrl(pecaId, verNum, arq, thumb = false) {
  return `/api/m?r=pec/peca.arquivo&id=${encodeURIComponent(pecaId)}&v=${verNum}&i=${arq.i}${thumb && arq?.temThumb ? "&thumb=1" : ""}`;
}

function kbAprovExtrairDriveId(url) {
  const s = String(url || "");
  const m = /\/d\/([A-Za-z0-9_-]{15,})|[?&]id=([A-Za-z0-9_-]{15,})/.exec(s);
  return m ? (m[1] || m[2]) : "";
}

function kbAprovMidiaHtml(p) {
  const v = Array.isArray(p?.versoes) && p.versoes.length ? p.versoes[p.versoes.length - 1] : null;
  if (!v) return `<div class="kb-vazio-col">Sem arte anexada</div>`;
  const arqs = Array.isArray(v.arquivos) ? v.arquivos : [];
  const links = Array.isArray(v.links) ? v.links : [];
  const slides = [];
  const videos = [];
  const drives = [];
  const outros = [];

  for (const a of arqs) {
    if (a.expirado) { slides.push({ expirado: true, nome: a.nome }); continue; }
    const urlFull = kbAprovArqUrl(p.id, v.n, a, false);
    if (String(a.tipo || "").startsWith("video/")) {
      videos.push({ nome: a.nome, url: urlFull });
    } else if (a.tipo === "application/pdf") {
      slides.push({ pdf: true, nome: a.nome, url: urlFull });
    } else {
      slides.push({ img: true, nome: a.nome, thumb: kbAprovArqUrl(p.id, v.n, a, true), full: urlFull });
    }
  }

  for (const l of links) {
    const fid = kbAprovExtrairDriveId(l);
    if (!fid) { outros.push(l); continue; }
    const meta = (v.linksMeta && v.linksMeta[fid]) || {};
    const prev = `https://drive.google.com/file/d/${fid}/preview`;
    if (meta.tipo === "imagem") {
      slides.push({
        img: true,
        nome: meta.nome || "Imagem (Google Drive)",
        thumb: `https://drive.google.com/thumbnail?id=${fid}&sz=w720`,
        full: `https://drive.google.com/thumbnail?id=${fid}&sz=w2000`,
        fallback: `/api/m?r=pec/peca.drive-img&id=${encodeURIComponent(p.id)}&fid=${encodeURIComponent(fid)}`,
        extUrl: l,
      });
    } else {
      drives.push({ prev, extUrl: l, nome: meta.nome || "Arquivo no Google Drive" });
    }
  }

  const partes = [];
  if (slides.length) {
    const idxAtivo = Math.min(slides.length - 1, Math.max(0, Number(kbState.aprovSlides?.[p.id]) || 0));
    const it = slides[idxAtivo];
    let palco = "";
    if (it.expirado) {
      palco = `<div class="kb-aprov-file-box"><span>Arquivo expirado</span><small>${esc(it.nome)}</small></div>`;
    } else if (it.pdf) {
      palco = `<a class="kb-aprov-file-box" href="${esc(it.url)}" target="_blank" rel="noopener">📄 <b>Abrir PDF</b><small>${esc(it.nome)}</small></a>`;
    } else {
      const ext = it.extUrl || it.full;
      palco = `<img class="kb-aprov-img" loading="lazy" referrerpolicy="no-referrer" src="${esc(it.thumb)}" alt="${esc(it.nome)}" data-kb-aprov-zoom="${esc(it.full)}" data-kb-aprov-zoom-tit="${esc(it.nome)}" data-kb-aprov-zoom-ext="${esc(ext)}"${it.fallback ? ` onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='${esc(it.fallback)}';}"` : ""}>`;
    }
    const navHtml = slides.length > 1 ? `
      <div class="kb-aprov-nav">
        <button type="button" class="btn small" data-kb-aprov-slide="${esc(p.id)}" data-dir="-1" title="Anterior">‹</button>
        <span class="kb-sub">${idxAtivo + 1} / ${slides.length}</span>
        <button type="button" class="btn small" data-kb-aprov-slide="${esc(p.id)}" data-dir="1" title="Próxima">›</button>
      </div>` : "";
    const linkOrig = it.expirado ? "" : `<a class="kb-sub" href="${esc(it.extUrl || it.full || it.url)}" target="_blank" rel="noopener" style="font-weight:600">Abrir original ↗</a>`;
    partes.push(`<div class="kb-aprov-stage">${palco}</div><div class="kb-aprov-stage-foot">${navHtml}<span class="kb-sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.nome || "")}</span><span style="flex:1"></span>${linkOrig}</div>`);
  }

  for (const vd of videos) {
    partes.push(`<div class="kb-aprov-vid"><video controls preload="metadata" src="${esc(vd.url)}"></video><div class="kb-aprov-stage-foot"><span class="kb-sub">🎬 ${esc(vd.nome)}</span><a class="kb-sub" href="${esc(vd.url)}" target="_blank" rel="noopener">Baixar ↗</a></div></div>`);
  }

  for (const dr of drives) {
    partes.push(`<div class="kb-aprov-drive"><iframe src="${esc(dr.prev)}" allow="autoplay; fullscreen" allowfullscreen loading="lazy" title="${esc(dr.nome)}"></iframe><div class="kb-aprov-stage-foot"><span class="kb-sub">📁 ${esc(dr.nome)}</span><a class="kb-sub" href="${esc(dr.extUrl)}" target="_blank" rel="noopener" style="font-weight:600">Abrir no Drive ↗</a></div></div>`);
  }

  for (const l of outros) {
    partes.push(`<a class="btn small" href="${esc(l)}" target="_blank" rel="noopener">🔗 Abrir link anexado ↗</a>`);
  }

  return partes.join("") || `<div class="kb-vazio-col">Sem mídia disponível</div>`;
}

function kbAprovBadgeStatus(item) {
  const cat = item.categoriaFila;
  if (cat === "em_revisao") return `<span class="kb-des-pill em_revisao">✓ EM REVISÃO</span>`;
  if (cat === "aguardando_cliente") return `<span class="kb-status-pill aprov">⏳ Aguard. cliente</span>`;
  if (cat === "aprovada_cliente") return `<span class="kb-status-pill ok">✅ Aprovada pelo cliente</span>`;
  return `<span class="kb-status-pill alteracao">◉ Para alteração</span>`;
}

function kbAprovFiltrarItens(itens) {
  const f = kbState.filtros;
  const q = String(f.busca || "").trim().toLowerCase();
  return (itens || []).filter(it => {
    const t = it.tarefa || {};
    if (f.clienteId && t.clienteId !== f.clienteId) return false;
    if (f.planejamentoId) {
      if (f.planejamentoId === "__avulsas__") { if (t.planejamentoId) return false; }
      else if (t.planejamentoId !== f.planejamentoId) return false;
    }
    if (f.responsavel && t.responsavelLogin !== f.responsavel) return false;
    if (f.da && t.diretorArteLogin !== f.da) return false;
    if (f.tipoMidia && t.tipoMidia !== f.tipoMidia) return false;
    if (f.prioridade && (t.prioridade || "normal") !== f.prioridade) return false;
    if (q) {
      const alvo = `${t.tituloCard} ${t.clienteNome} ${t.formato} ${t.responsavelNome} ${t.diretorArteNome} ${it.planejamentoTitulo}`.toLowerCase();
      if (!alvo.includes(q)) return false;
    }
    return true;
  });
}

function kbAprovCardHtml(item, perms) {
  const t = item.tarefa;
  const p = item.peca;
  const verAtual = p.versoes?.[p.versoes.length - 1] || null;
  const ehOff = t.tipoMidia === "offline";
  const histRecente = (p.historico || []).slice(-5);
  const designerNome = p.remetente?.nome || t.produzidoPorNome || t.diretorArteNome || "Designer";
  const designerLogin = p.remetente?.login || t.produzidoPorLogin || t.diretorArteLogin || "";
  const dataPub = t.dataPeca ? ` · Pub: ${br(t.dataPeca)}` : "";

  const histHtml = histRecente.length
    ? `<ul class="kb-hist">${histRecente.map(h => `<li><b>${esc(h.por?.nome || h.por?.login || "Equipe")}</b> ${esc(KB_APROV_ACAO[h.tipo] || h.tipo)}${h.versao && h.tipo !== "comentario" ? ` (v${h.versao})` : ""} · <span class="kb-sub">${brHora(h.em)}</span>${h.comentario ? `<div style="margin-top:3px;white-space:pre-wrap">${esc(h.comentario)}</div>` : ""}</li>`).join("")}</ul>`
    : "";

  let acaoPrincipalHtml = "";
  if (perms.podeDecidir && p.status === "pendente") {
    acaoPrincipalHtml = `
      <div class="kb-aprov-dec">
        <div class="kb-sec-h"><b>Decisão interna</b><span class="kb-sub">Comentário obrigatório para alteração ou reprovação</span></div>
        <textarea class="kb-aprov-ta" data-kb-aprov-com="${esc(p.id)}" placeholder="Escreva um parecer ou ajuste (opcional para aprovar)…"></textarea>
        <div class="kb-aprov-stamps">
          <button type="button" class="btn primary small" data-kb-aprov-decidir="${esc(p.id)}" data-dec="aprovada">✓ Aprovar</button>
          <button type="button" class="btn small" data-kb-aprov-decidir="${esc(p.id)}" data-dec="alteracao_solicitada">✏️ Pedir alteração</button>
          <button type="button" class="btn small danger" data-kb-aprov-decidir="${esc(p.id)}" data-dec="reprovada">✕ Reprovar</button>
        </div>
        <div class="kb-sub" data-kb-aprov-msg="${esc(p.id)}" style="color:var(--danger)"></div>
      </div>`;
  } else if (t.coluna === "aprovacao_cliente" && perms.podeDecidirCliente) {
    acaoPrincipalHtml = `
      <div class="kb-aprov-dec">
        <div class="kb-sec-h"><b>🤝 Retorno do cliente</b><span class="kb-sub">Aprovação online contabiliza na entrega do mês</span></div>
        <textarea class="kb-aprov-ta" data-kb-aprov-climot="${esc(t.id)}" placeholder="Motivo obrigatório caso o cliente peça ajuste…"></textarea>
        <div class="kb-aprov-stamps">
          <button type="button" class="btn primary small" data-kb-aprov-cli="${esc(t.id)}" data-dec="aprovada">✅ Cliente aprovou</button>
          <button type="button" class="btn small danger" data-kb-aprov-cli="${esc(t.id)}" data-dec="recusada">↩️ Cliente pediu ajuste</button>
        </div>
        <div class="kb-sub" data-kb-aprov-climsg="${esc(t.id)}" style="color:var(--danger)"></div>
      </div>`;
  } else if (t.coluna === "direcao_arte" && perms.podeEnviarAprovacao) {
    acaoPrincipalHtml = `
      <div class="kb-aprov-dec">
        <div class="kb-sec-h"><b>↩️ Aguardando ajuste do design</b></div>
        ${t.ultimoMotivoRecusa ? `<div class="kb-recusa-box">${esc(t.ultimoMotivoRecusa)}</div>` : ""}
        <div><button type="button" class="btn primary small" data-kb-subir="${esc(t.id)}">📎 Subir nova versão (v${p.versao + 1})</button></div>
      </div>`;
  } else if (p.status === "pendente") {
    acaoPrincipalHtml = `<div class="kb-sub" style="padding:8px 10px;border-radius:8px;background:var(--surface);border:1px solid var(--line)">⏳ Aguardando aprovação de <b>Coordenação / Gestão</b>.</div>`;
  }

  return `
    <article class="kb-aprov-card" id="kb-aprov-${esc(t.id)}" data-kb-aprov-card="${esc(t.id)}">
      <header class="kb-aprov-head">
        <div class="kb-aprov-head-l">
          <div class="kb-aprov-tit-row">
            ${kbPillClienteHtml(t.clienteNome)}
            <b class="kb-aprov-tit">${esc(t.tituloCard || p.titulo || "Tarefa")}</b>
            <span class="kb-midia ${ehOff ? "offline" : "online"}">${ehOff ? "📦 Offline" : "🌐 Online"}</span>
            ${p.versao > 1 ? `<span class="kb-mes-badge">v${p.versao}</span>` : ""}
          </div>
          <div class="kb-aprov-meta">
            ${kbAvatarMini(designerLogin, designerNome, "Designer")}
            <span><b>${esc(designerNome)}</b> · ${verAtual?.enviadaEm ? brHora(verAtual.enviadaEm) : ""}${item.planejamentoTitulo ? ` · 📄 ${esc(item.planejamentoTitulo)}` : ""}${dataPub}</span>
          </div>
        </div>
        <div class="kb-aprov-head-r">
          ${kbAprovBadgeStatus(item)}
          <button type="button" class="btn small" data-kb-card="${esc(t.id)}" title="Abrir todos os detalhes, textos e histórico desta tarefa">📋 Abrir tarefa ↗</button>
        </div>
      </header>
      <div class="kb-aprov-body">
        <div class="kb-aprov-media">${kbAprovMidiaHtml(p)}</div>
        <div class="kb-aprov-info">
          ${acaoPrincipalHtml}
          ${histHtml ? `<div class="kb-sec" style="padding:10px"><div class="kb-sec-h"><b>Histórico</b></div>${histHtml}</div>` : ""}
          <div class="kb-aprov-com-row">
            <input type="text" class="kb-aprov-com-inp" data-kb-aprov-chat="${esc(p.id)}" placeholder="Adicionar comentário rápido…">
            <button type="button" class="btn small" data-kb-aprov-comentar="${esc(p.id)}">Comentar</button>
          </div>
        </div>
      </div>
    </article>`;
}

async function kbCarregarAprovacoes({ forcar = false } = {}) {
  const mes = kbState.mes || kbState.dados?.mes || "";
  if (!mes) return;
  if (!forcar && kbState.aprovacoes.mes === mes && !kbState.aprovacoes.erro) return;
  kbState.aprovacoes.carregando = true;
  kbState.aprovacoes.erro = "";
  if (kbState.visao === "aprovacao") kbRenderAprovacao();
  try {
    const r = await kbApi.get("aprovacoes", { mes });
    kbState.aprovacoes.mes = r.mes || mes;
    kbState.aprovacoes.itens = Array.isArray(r.itens) ? r.itens : [];
    kbState.aprovacoes.contadores = r.contadores || null;
    if (r.permissoes) kbState.aprovacoes.permissoes = r.permissoes;
  } catch (e) {
    kbState.aprovacoes.erro = e.message || "Erro ao carregar aprovações do mês.";
  } finally {
    kbState.aprovacoes.carregando = false;
    if (kbState.visao === "aprovacao") kbRenderAprovacao();
  }
}

function kbRenderAprovacao() {
  const el = kbState.el;
  const d = kbState.dados;
  if (!el || !d) return;
  const stage = el.querySelector("#kbStage");
  if (!stage) return;

  if (kbState.aprovacoes.mes !== d.mes && !kbState.aprovacoes.carregando) {
    kbCarregarAprovacoes({ forcar: true });
  }

  const baseFiltrada = kbAprovFiltrarItens(kbState.aprovacoes.itens);
  const cnt = { em_revisao: 0, aguardando_cliente: 0, aprovada_cliente: 0, para_alteracao: 0, todas: baseFiltrada.length };
  for (const it of baseFiltrada) if (cnt[it.categoriaFila] !== undefined) cnt[it.categoriaFila]++;

  const filtroSt = kbState.aprovacoes.filtro || "em_revisao";
  const visiveis = filtroSt === "todas" ? baseFiltrada : baseFiltrada.filter(it => it.categoriaFila === filtroSt);
  const perms = kbState.aprovacoes.permissoes || d.permissoes || {};

  const toolbar = `
    <div class="kb-aprov-bar">
      <div class="kb-aprov-tabs" role="tablist" aria-label="Filtrar aprovações por status">
        ${KB_APROV_CATS.map(c => `
          <button type="button" class="kb-da-pill${filtroSt === c.id ? " ativo" : ""}" data-kb-aprov-st="${esc(c.id)}">
            ${esc(c.rotulo)} <span class="kb-view-cnt">${cnt[c.id] || 0}</span>
          </button>`).join("")}
      </div>
      <span style="flex:1"></span>
      <button type="button" class="btn small" data-kb-aprov-reload title="Atualizar fila de aprovação">↻ Atualizar</button>
      <a class="btn small" href="/app?m=pecas#fila" style="text-decoration:none" title="Abrir módulo completo de Aprovação de Peças (envios avulsos)">Fila avulsa ↗</a>
    </div>`;

  let corpo = "";
  if (kbState.aprovacoes.carregando && !kbState.aprovacoes.itens.length) {
    corpo = kbUi.carregando(`Carregando peças em revisão de ${kbFormatarMes(d.mes)}…`);
  } else if (kbState.aprovacoes.erro) {
    corpo = kbUi.erroBox(new Error(kbState.aprovacoes.erro));
  } else if (!visiveis.length) {
    corpo = `<div class="kb-des-grp" style="padding:28px;text-align:center">
      <div style="font-weight:700;font-size:15px;margin-bottom:6px">Nenhuma peça ${filtroSt === "em_revisao" ? "em revisão" : "neste filtro"} em ${esc(kbFormatarMes(d.mes))}</div>
      <div class="kb-sub">As subtarefas aparecem aqui automaticamente assim que o designer anexa a arte e envia para <b>Em revisão</b>.</div>
    </div>`;
  } else {
    corpo = `<div class="kb-aprov-list">${visiveis.map(it => kbAprovCardHtml(it, perms)).join("")}</div>`;
  }

  stage.innerHTML = `${toolbar}${corpo}`;
}

function kbAbrirLightboxMidia(url, titulo, extUrl) {
  document.getElementById("kbMediaLb")?.remove();
  const lb = document.createElement("div");
  lb.id = "kbMediaLb";
  lb.className = "kb-aprov-lb";
  lb.innerHTML = `
    <div class="kb-aprov-lb-box">
      <div class="kb-aprov-lb-h">
        <b>${esc(titulo || "Visualização da arte")}</b>
        <div style="display:flex;gap:8px;align-items:center">
          ${extUrl ? `<a class="btn small" href="${esc(extUrl)}" target="_blank" rel="noopener" style="text-decoration:none">Abrir original ↗</a>` : ""}
          <button type="button" class="btn small" data-kb-lb-fechar>✕</button>
        </div>
      </div>
      <img src="${esc(url)}" alt="${esc(titulo || "")}">
    </div>`;
  lb.addEventListener("click", ev => {
    if (ev.target === lb || ev.target.closest("[data-kb-lb-fechar]")) lb.remove();
  });
  document.body.appendChild(lb);
}
