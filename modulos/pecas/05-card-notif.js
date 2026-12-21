  // ---------- Cartão Studio (Detalhado), Cartão Grade, Barra de Triagem e Polling Incremental ----------
  function renderBarraTriagem({ contadores, statusAtual = "", busca = "", filtrosAtivos = 0, filtrosAbertos = false, modo = "detalhada" }) {
    const c = contadores || { todas: 0, pendente: 0, aprovada: 0, alteracao_solicitada: 0, reprovada: 0 };
    const tabs = [
      ["", "Todas", c.todas],
      ["pendente", "Pendentes", c.pendente],
      ["aprovada", "Aprovadas", c.aprovada],
      ["alteracao_solicitada", "Alteração", c.alteracao_solicitada],
      ["reprovada", "Reprovadas", c.reprovada],
    ];
    return `<div class="pc-tb-row">
      <div class="pc-seg" role="tablist" aria-label="Filtrar por status">
        ${tabs.map(([val, lbl, qtd]) => `<button type="button" role="tab" aria-selected="${statusAtual === val ? "true" : "false"}" class="pc-seg-btn${statusAtual === val ? " on" : ""}" data-seg-st="${val}">
          <span>${lbl}</span><span class="pc-seg-cnt">${qtd}</span>
        </button>`).join("")}
      </div>
      <div class="pc-tb-controls">
        <div class="pc-search-wrap">
          <svg class="pc-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" data-x="busca" value="${esc(busca)}" placeholder="Buscar peça, cliente ou legenda…">
        </div>
        <button type="button" class="pc-flt-btn${filtrosAbertos || filtrosAtivos > 0 ? " on" : ""}" data-x="toggle-filtros" aria-expanded="${filtrosAbertos ? "true" : "false"}">
          <span>Filtros</span>${filtrosAtivos > 0 ? `<span class="pc-flt-badge">${filtrosAtivos}</span>` : ""}<span>${filtrosAbertos ? "▴" : "▾"}</span>
        </button>
        <div class="pc-view-seg" role="group" aria-label="Modo de visualização">
          <button type="button" class="pc-view-btn${modo === "detalhada" ? " on" : ""}" data-modo-visao="detalhada" title="Revisão detalhada">☷ Detalhada</button>
          <button type="button" class="pc-view-btn${modo === "grade" ? " on" : ""}" data-modo-visao="grade" title="Visão em grade compacta">⊞ Grade</button>
        </div>
      </div>
    </div>`;
  }

  function cartao(p, extra) {
    atualizarMapaPerfis();
    const atual = p.versoes[p.versoes.length - 1], anteriores = p.versoes.slice(0, -1).reverse();
    const { mediaHtml, metaHtml, temMidia } = versaoPartes(p, atual, false);
    const meuLogin = base?.login || "";
    const hist = (p.historico || []).map((h, idx) => ({ h, idx })).filter(({ h }) => h.tipo !== "envio" || h.comentario || h.emNomeDe).map(({ h, idx }) => {
      const hidItem = h.id || `${p.id}_${idx}`;
      const ehCom = h.tipo === "comentario";
      const acao = ehCom ? "comentou" : (ACAO[h.tipo] || esc(h.tipo));
      const det = ehCom ? "" : ` a v${h.versao}`;
      const emNomeTxt = h.emNomeDe && h.emNomeDe.login && h.emNomeDe.login !== h.por?.login
        ? ` em nome de <b>${esc(resolverInfoUsuario(h.emNomeDe).nome)}</b>`
        : "";
      const mencoesEv = Array.isArray(h.mencoes) ? h.mencoes : [];
      const mencionouEu = mencoesEv.some(m => (m.login || m) === meuLogin);
      const autorInfo = resolverInfoUsuario(h.por);
      const pillsExtras = mencoesEv
        .filter(m => {
          const nm = (m.nome || m.login || "").toLowerCase();
          const cm = (h.comentario || "").toLowerCase();
          return nm && !cm.includes("@" + nm) && !cm.includes("@" + (m.login || "").toLowerCase());
        })
        .map(m => `<span class="pc-tag-mencao${(m.login || m) === meuLogin ? " eu" : ""}">@${esc(resolverInfoUsuario(m).nome)}</span>`)
        .join(" ");
      return `<li style="${mencionouEu ? "background:var(--amber-soft);padding:6px 9px;border-radius:8px;border-left:3px solid var(--amber-bd)" : ""}">
        <div class="pc-hist-item">
          ${avatarHtml(autorInfo, "md")}
          <div class="pc-hist-body">
            <div><b>${esc(autorInfo.nome)}</b> ${acao}${det}${emNomeTxt} · <span class="pc-sub">${brHora(h.em)}</span>${pillsExtras ? ` ${pillsExtras}` : ""}</div>
            ${h.comentario ? `<span class="c">${formatarTextoComMencoes(h.comentario, mencoesEv)}</span>` : ""}
            ${renderBarraReacoes(h.reacoes, { pecaId: p.id, hid: hidItem, compacto: true })}
          </div>
        </div>
      </li>`;
    }).join("");

    const aprovTxt = (p.aprovadores && p.aprovadores.length)
      ? ` · Aprovador: <b>${esc(p.aprovadores.map(a => resolverInfoUsuario(a).nome).join(", "))}</b>`
      : "";
    const podeApagarPeca = !!(base && (base.ehGestao || base.funcao === "mestre"));
    const souRemetente = !!(p.minha || (base && p.remetente && p.remetente.login === base.login) || (base && p.enviadoPor && p.enviadoPor.login === base.login));
    const podeEditarPeca = Boolean((base?.podeEnviar && souRemetente) || (base && (base.podeDecidir || base.ehGestao || base.funcao === "mestre")));
    const podeComentar = true;
    const mencoesNaoLidas = mencoesNaoLidasDaPecaNoCliente(p);
    const temAlteracaoNaoLida = mencoesNaoLidas.some(h => h.tipo === "alteracao_solicitada" || h.tipo === "recusada_cliente");
    const temReprovacaoNaoLida = mencoesNaoLidas.some(h => h.tipo === "reprovada");
    const rotuloBannerCard = temAlteracaoNaoLida
      ? "🛠️ <b>Alteração solicitada neste material</b> por"
      : temReprovacaoNaoLida
        ? "❌ <b>Este material foi reprovado</b> por"
        : souRemetente
          ? "💬 <b>Novo comentário no seu material</b> por"
          : "🔔 <b>Você foi marcado neste material</b> por";
    const bannerMencao = mencoesNaoLidas.length ? `<div class="pc-card-mencao-banner">
      <span>${rotuloBannerCard} ${esc(mencoesNaoLidas.map(m => resolverInfoUsuario(m.por).nome).filter((v, i, a) => a.indexOf(v) === i).join(", "))}</span>
      <button class="btn small" type="button" data-marcar-mencao-lida="${esc(p.id)}" style="padding:2px 9px;min-height:0">✓ Visto</button>
    </div>` : "";

    const placeholderComent = p.status === "aprovada"
      ? "Elogiar, comentar ou @mencionar…"
      : "Escrever comentário ou @mencionar…";
    const btnEmojiComent = window.QZ_Emoji
      ? window.QZ_Emoji.botaoHtml({ alvo: `[data-inp-coment="${esc(p.id)}"]`, titulo: "Inserir emoji no comentário" })
      : "";
    const boxComentario = podeComentar ? `<div class="pc-coment-area">
      <div class="pc-chat-row">
        <textarea rows="1" data-inp-coment="${esc(p.id)}" placeholder="${placeholderComent}"></textarea>
        ${btnEmojiComent}
        <button class="btn small primary" type="button" data-enviar-coment="${esc(p.id)}">Enviar</button>
      </div>
    </div>` : "";

    const barraReacoesPeca = renderBarraReacoes(p.reacoes, { pecaId: p.id });

    const ehOffline = (p.tipoMidia || "").toLowerCase() === "offline";
    const tagTipo = ehOffline
      ? `<span class="pc-tag-offline">📦 Offline</span>`
      : `<span class="pc-tag-online">Online</span>`;
    const exp = atual.arquivos.length && !atual.arquivos.every(a => a.expirado) ? ` · até ${brDia(atual.expiraEm)}` : "";

    const infoCol = `${metaHtml}
      ${barraReacoesPeca}
      ${hist ? `<div class="pc-ver"><span class="pc-brief-lbl">Histórico</span><ul class="pc-hist">${hist}</ul></div>` : ""}
      ${boxComentario}
      ${anteriores.length ? `<details class="pc-ver"><summary>Versões anteriores (${anteriores.length})</summary>${anteriores.map(v => `<div style="margin-top:8px">${versaoHtml(p, v)}</div>`).join("")}</details>` : ""}
      ${extra || ""}`;

    const corpoCard = temMidia
      ? `<div class="pc-split">
          <div class="pc-media-pane">${mediaHtml}</div>
          <div class="pc-info-pane">${infoCol}</div>
        </div>`
      : `<div class="pc-info-pane" style="margin-top:10px">${infoCol}</div>`;

    const remInfo = resolverInfoUsuario(p.remetente);
    const envPorTxt = p.enviadoPor && p.enviadoPor.login && p.enviadoPor.login !== p.remetente?.login
      ? ` · <span title="Enviado fisicamente por ${esc(resolverInfoUsuario(p.enviadoPor).nome)}">enviado por <b>${esc(resolverInfoUsuario(p.enviadoPor).nome)}</b></span>`
      : "";
    const clsEstado = classeEstadoCardPeca(p.status);
    const seloCliente = p.kanbanTarefaId && p.status === "aprovada"
      ? (p.statusCliente === "aprovada_cliente" ? `<span class="st aprovada">✓ Aprovado pelo cliente</span>`
        : p.statusCliente === "recusada_cliente" ? `<span class="st reprovada">↩ Ajuste do cliente</span>`
          : `<span class="st pendente">Aguardando cliente</span>`)
      : "";

    return `<div class="pc-card${clsEstado ? ` ${clsEstado}` : ""}${mencoesNaoLidas.length ? " mencionado-nao-lido" : ""}" id="peca-card-${esc(p.id)}" data-id="${esc(p.id)}">
      ${bannerMencao}
      <div class="pc-top">
        <div class="t">
          <div class="pc-top-title">
            <span class="pc-cli">${esc(p.clienteNome)}</span>
            <b>${esc(p.titulo)}</b>
            ${tagTipo}
          </div>
          <div class="pc-top-meta">
            ${avatarHtml(remInfo, "sm")}
            <span><b>${esc(remInfo.nome)}</b>${envPorTxt} · ${brHora(atual.enviadaEm)}${p.versao > 1 ? ` · <b>v${p.versao}</b>` : ""}${exp}${aprovTxt}</span>
          </div>
        </div>
        <div class="pc-top-acts">
          <span class="st ${p.status}">${ST[p.status]}</span>
          ${seloCliente}
          ${p.kanbanTarefaId ? `<a class="pc-icon-act" href="/app?m=operacao#kanban?tarefa=${encodeURIComponent(p.kanbanTarefaId)}${p.mesProducao ? `&mes=${encodeURIComponent(p.mesProducao)}` : ""}" title="Abrir detalhes completos da tarefa no Kanban" style="text-decoration:none">📋 Abrir tarefa ↗</a>` : ""}
          ${podeEditarPeca ? `<button class="pc-icon-act" type="button" data-x="editar-peca" data-id="${esc(p.id)}" title="Enviar nova versão">✏️ Editar</button>` : ""}
          ${podeApagarPeca ? `<button class="pc-icon-act del" type="button" data-del-peca="${esc(p.id)}" title="Apagar peça (senha mestre)">🗑️</button>` : ""}
        </div>
      </div>
      ${corpoCard}
      <div data-box="edit-${esc(p.id)}"></div>
    </div>`;
  }

  function cartaoGrade(p) {
    atualizarMapaPerfis();
    const atual = p.versoes[p.versoes.length - 1];
    const { itens, drivePlayers, videos } = extrairMidiasVersao(p, atual);
    const primImg = itens.find(x => x.img);
    const totalMidias = itens.length + videos.length + drivePlayers.length;
    let thumbInner = `<span class="pc-sub">Sem mídia</span>`;
    if (primImg) {
      const fbImg = primImg.fallbackImgUrl ? ` data-drive-img-fallback="${esc(primImg.fallbackImgUrl)}"` : "";
      thumbInner = `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(primImg.thumbUrl)}" alt="${esc(p.titulo)}"${fbImg}>`;
    } else if (videos.length || drivePlayers.length) {
      thumbInner = `<span style="font-size:28px">🎬</span>`;
    } else if (itens.some(x => x.pdf)) {
      thumbInner = `<span style="font-size:28px">📄</span>`;
    }
    const remInfo = resolverInfoUsuario(p.remetente);
    const mencoesNaoLidas = mencoesNaoLidasDaPecaNoCliente(p);
    const clsEstado = classeEstadoCardPeca(p.status, { grade: true });
    return `<div class="pc-card pc-gal-card${clsEstado ? ` ${clsEstado}` : ""}${mencoesNaoLidas.length ? " mencionado-nao-lido" : ""}" id="peca-card-${esc(p.id)}" data-id="${esc(p.id)}" data-gal-abrir="${esc(p.id)}">
      <div class="pc-gal-thumb">
        ${thumbInner}
        <span class="st ${p.status} pc-gal-st">${ST[p.status]}</span>
        ${totalMidias > 1 ? `<span class="pc-gal-slides">❐ ${totalMidias}</span>` : ""}
      </div>
      <div class="pc-gal-body">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span class="pc-cli">${esc(p.clienteNome)}</span>
          ${p.versao > 1 ? `<span class="pc-sub"><b>v${p.versao}</b></span>` : ""}
        </div>
        <div class="pc-gal-title" title="${esc(p.titulo)}">${esc(p.titulo)}</div>
        ${renderResumoReacoesGrade(p.reacoes)}
        <div class="pc-gal-foot">
          <span style="display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden">${avatarHtml(remInfo, "xs")}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(remInfo.nome)}</span></span>
          <span>${brDia(atual.enviadaEm)}</span>
        </div>
      </div>
    </div>`;
  }

  const LIMITE_PAGINA_PECAS = 25;
  function rodapePaginacao(total, exibindo) {
    if (exibindo >= total) return "";
    const faltam = total - exibindo;
    const prox = Math.min(LIMITE_PAGINA_PECAS, faltam);
    return `<div class="pc-card pc-paginacao-rodape" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
      <span class="pc-sub">Exibindo <b>${exibindo}</b> de <b>${total}</b> materiais</span>
      <button class="btn primary" type="button" data-x="mostrar-mais">Mostrar mais ${prox} (${faltam} restante${faltam > 1 ? "s" : ""})</button>
    </div>`;
  }

  function assinaturaMidiaPeca(p) {
    const atual = p?.versoes?.[p.versoes.length - 1];
    if (!atual) return "";
    const arqs = (atual.arquivos || []).map(a => `${a.i}:${a.nome}:${a.expirado ? 1 : 0}:${a.temThumb ? 1 : 0}`).join(",");
    const lnks = (atual.links || []).join(",");
    const meta = Object.entries(atual.linksMeta || {})
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, m]) => `${k}=${m?.tipo || ""}:${m?.nome || ""}`)
      .join(",");
    return `${atual.n}|${arqs}|${lnks}|${meta}`;
  }

  function assinaturaCardPeca(p, extraSig = "") {
    atualizarMapaPerfis();
    const autores = new Set([p?.remetente?.login, p?.enviadoPor?.login, ...(p?.aprovadores || []).map(a => a?.login), ...(p?.historico || []).map(h => h?.por?.login)].filter(Boolean));
    const avSig = [...autores].sort().map(lg => {
      const info = mapaPerfisUsuarios[lg];
      return `${lg}:${info?.nome || ""}:${(info?.avatar || "").length}`;
    }).join(",");
    const histSig = (p?.historico || []).map(h => `${h.id || h.em}:${h.tipo}:${(h.mencoes || []).length}:${(h.vistoPor || []).join(",")}:${assinaturaReacoesCliente(h.reacoes)}`).join(";");
    const reacSig = assinaturaReacoesCliente(p?.reacoes);
    return `${p?.id}|${p?.titulo}|${p?.clienteNome}|${p?.tipoMidia}|${p?.status}|${p?.statusCliente || ""}|${p?.versao}|${p?.atualizadoEm || ""}|${reacSig}|${assinaturaMidiaPeca(p)}|${histSig}|${avSig}|${extraSig}`;
  }

  function renderizarListaPecasIncremental(container, visiveis, { montarCard, extraSigFn, rodapeHtml = "", vazioHtml = "", modoGrade = false }) {
    if (!container) return;
    container.classList.toggle("pc-gallery", !!modoGrade);
    if (!Array.isArray(visiveis) || !visiveis.length) {
      container.innerHTML = vazioHtml;
      return;
    }
    container.querySelectorAll(":scope > .pc-vazio, :scope > .pc-paginacao-rodape").forEach(el => el.remove());
    const mapaExistentes = new Map();
    container.querySelectorAll(":scope > .pc-card[data-id]").forEach(c => {
      mapaExistentes.set(c.dataset.id, c);
    });
    const novosNos = [];
    for (const p of visiveis) {
      const cardSig = assinaturaCardPeca(p, `${modoGrade ? "G" : "D"}:${extraSigFn ? extraSigFn(p) : ""}`);
      const mediaSig = assinaturaMidiaPeca(p);
      const existente = mapaExistentes.get(p.id);
      if (existente && existente.dataset.cardSig === cardSig) {
        existente._pecaRef = p;
        vincularCarrosselCard(existente, p);
        mapaExistentes.delete(p.id);
        novosNos.push(existente);
        continue;
      }
      const tpl = document.createElement("template");
      tpl.innerHTML = montarCard(p).trim();
      const novoCard = tpl.content.firstElementChild;
      if (!novoCard) continue;
      if (existente) {
        if (!modoGrade && !existente.classList.contains("pc-gal-card") && existente.dataset.mediaSig === mediaSig) {
          const mediaAntiga = existente.querySelector(".pc-media-pane");
          const mediaNova = novoCard.querySelector(".pc-media-pane");
          if (mediaAntiga && mediaNova) mediaNova.replaceWith(mediaAntiga);
        }
        mapaExistentes.delete(p.id);
        existente.replaceWith(novoCard);
      }
      novoCard.dataset.cardSig = cardSig;
      novoCard.dataset.mediaSig = mediaSig;
      novoCard._pecaRef = p;
      vincularCarrosselCard(novoCard, p);
      novosNos.push(novoCard);
    }
    for (const sobrando of mapaExistentes.values()) sobrando.remove();
    novosNos.forEach((node, idx) => {
      const atualNaPos = container.children[idx] || null;
      if (atualNaPos !== node) container.insertBefore(node, atualNaPos);
    });
    if (rodapeHtml) {
      const tplRod = document.createElement("template");
      tplRod.innerHTML = rodapeHtml.trim();
      const rodEl = tplRod.content.firstElementChild;
      if (rodEl) {
        rodEl.classList.add("pc-paginacao-rodape");
        container.appendChild(rodEl);
      }
    }
  }

  // ---------- Badges nas abas e Notificações de menções ----------
  function atualizarBadgeFila(pecasLista) {
    if (!Array.isArray(pecasLista)) return;
    const qtdPendentes = pecasLista.filter(p => p && p.status === "pendente").length;
    const tabBtn = document.querySelector('nav.tabs button[data-tab="fila"]');
    if (tabBtn) {
      let badge = tabBtn.querySelector(".pc-tab-badge");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "pc-tab-badge";
        tabBtn.appendChild(badge);
      }
      if (qtdPendentes > 0) {
        badge.textContent = String(qtdPendentes);
        badge.title = `${qtdPendentes} peça${qtdPendentes === 1 ? "" : "s"} pendente${qtdPendentes === 1 ? "" : "s"} de aprovação`;
        badge.hidden = false;
      } else {
        badge.textContent = "0";
        badge.hidden = true;
      }
    }
    const tabEnvio = document.querySelector('nav.tabs button[data-tab="envio"]');
    if (tabEnvio) {
      const minhasComAlerta = pecasLista.filter(p => p && p.minha && (p.status === "alteracao_solicitada" || p.statusCliente === "recusada_cliente" || mencoesNaoLidasDaPecaNoCliente(p).length > 0)).length;
      let badgeEnv = tabEnvio.querySelector(".pc-tab-badge");
      if (!badgeEnv) {
        badgeEnv = document.createElement("span");
        badgeEnv.className = "pc-tab-badge";
        tabEnvio.appendChild(badgeEnv);
      }
      if (minhasComAlerta > 0) {
        badgeEnv.textContent = String(minhasComAlerta);
        badgeEnv.title = `${minhasComAlerta} peça${minhasComAlerta === 1 ? "" : "s"} sua${minhasComAlerta === 1 ? "" : "s"} com pedido de alteração ou comentário novo`;
        badgeEnv.hidden = false;
      } else {
        badgeEnv.textContent = "0";
        badgeEnv.hidden = true;
      }
    }
  }

  const assinaturaListaPecas = arr => {
    const pSig = Object.entries(mapaPerfisUsuarios || {}).map(([lg, u]) => `${lg}:${u.nome}:${(u.avatar || "").length}`).join(",");
    return pSig + "||" + (arr || []).map(p => {
      const hSig = (p.historico || []).map(h => `${h.id || h.em}:${(h.mencoes || []).length}:${(h.vistoPor || []).join(",")}:${assinaturaReacoesCliente(h.reacoes)}`).join(";");
      return `${p.id}:${p.status}:${p.statusCliente || ""}:${p.versao}:${p.atualizadoEm || ""}:${assinaturaReacoesCliente(p.reacoes)}:${hSig}`;
    }).join("|");
  };

  const mencoesJaNotificadas = new Set();
  let primeiraCargaNotifConcluida = false;

  function verificarNovasMencoesNotificar(todasPecas, toastFn) {
    if (!base?.login || !Array.isArray(todasPecas)) return;
    const novasParaNotificar = [];
    for (const p of todasPecas) {
      const naoLidas = mencoesNaoLidasDaPecaNoCliente(p);
      for (const h of naoLidas) {
        const key = `${p.id}_${h.id || h.em}`;
        if (!mencoesJaNotificadas.has(key)) {
          mencoesJaNotificadas.add(key);
          if (primeiraCargaNotifConcluida) novasParaNotificar.push({ peca: p, hist: h });
        }
      }
    }
    primeiraCargaNotifConcluida = true;
    if (!novasParaNotificar.length) return;
    const ult = novasParaNotificar[novasParaNotificar.length - 1];
    const rot = rotuloEventoNotificacao(ult.peca, ult.hist);
    const msg = `${rot.icone} ${ult.hist.por?.nome || "Alguém"} ${rot.verbo} "${ult.peca.titulo}" (${ult.peca.clienteNome})`;
    if (typeof toastFn === "function") toastFn(msg);
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        const n = new Notification(`Central Quinze · ${rot.badge}`, {
          body: `${ult.hist.por?.nome || "Alguém"} ${rot.verbo} "${ult.peca.titulo}": ${(ult.hist.comentario || "").slice(0, 120)}`,
          tag: `qz-mencao-${ult.peca.id}`,
        });
        n.onclick = () => {
          window.focus();
          const card = document.getElementById(`peca-card-${ult.peca.id}`);
          if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
        };
      }
    } catch {}
  }

  function renderPainelNotificacoesMencoes(todasPecas) {
    if (!base?.login || !Array.isArray(todasPecas)) return "";
    const itens = [];
    for (const p of todasPecas) {
      for (const h of mencoesNaoLidasDaPecaNoCliente(p)) itens.push({ peca: p, hist: h });
    }
    if (!itens.length) return "";
    itens.sort((a, b) => (b.hist.em || "").localeCompare(a.hist.em || ""));
    const permNav = ("Notification" in window && Notification.permission === "default")
      ? `<button class="btn small" type="button" data-x="ativar-notif-nav">🔔 Ativar alertas</button>`
      : "";
    return `<div class="pc-notif-panel">
      <div class="pc-notif-head">
        <b>🔔 ${itens.length} notificação${itens.length === 1 ? "" : "ões"} pendente${itens.length === 1 ? "" : "s"}</b>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          ${permNav}
          <button class="btn small" type="button" data-x="ler-todas-mencoes">✓ Marcar todas como vistas</button>
        </div>
      </div>
      <div class="pc-notif-list">
        ${itens.slice(0, 6).map(({ peca, hist }) => {
          const autorInfo = resolverInfoUsuario(hist.por);
          const rot = rotuloEventoNotificacao(peca, hist);
          return `<div class="pc-notif-item">
          <div style="display:flex;align-items:flex-start;gap:10px;flex:1;min-width:200px">
            ${avatarHtml(autorInfo, "md")}
            <div style="flex:1;min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span style="font-size:11px;font-weight:700;padding:1px 7px;border-radius:6px;background:${rot.bg};color:${rot.cor}">${rot.icone} ${esc(rot.badge)}</span>
                <span><b>${esc(autorInfo.nome)}</b> ${esc(rot.verbo)} <b>${esc(peca.titulo)}</b></span>
                <span class="pc-cli">${esc(peca.clienteNome)}</span>
                <span class="pc-sub">· ${brHora(hist.em)}</span>
              </div>
              <div style="margin-top:3px;color:var(--ink)">${formatarTextoComMencoes(hist.comentario || "", hist.mencoes || [])}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-shrink:0">
            <button class="btn small primary" type="button" data-ir-peca="${esc(peca.id)}">Ver peça</button>
            <button class="btn small" type="button" data-marcar-mencao-lida="${esc(peca.id)}">✓ Visto</button>
          </div>
        </div>`;
        }).join("")}
      </div>
    </div>`;
  }

  function usuarioInteragindoEm(rootEl) {
    if (!rootEl) return false;
    const dlgMidia = document.getElementById("qzDlgMidiaPecas");
    const dlgMestre = document.getElementById("qzDlgMestrePecas");
    const dlgCmp = document.getElementById("qzDlgCmpPecas");
    if ((dlgMidia && dlgMidia.open) || (dlgMestre && dlgMestre.open) || (dlgCmp && dlgCmp.open)) return true;
    const ae = document.activeElement;
    if (ae && rootEl.contains(ae) && ["TEXTAREA", "INPUT", "SELECT"].includes(ae.tagName)) {
      if (ae.closest(".pc-card, .pc-dec, .pc-coment-area")) return true;
    }
    for (const ta of rootEl.querySelectorAll('textarea[data-c="com"], textarea[data-inp-coment]')) {
      if (ta.value && ta.value.trim()) return true;
    }
    for (const det of rootEl.querySelectorAll("details[open]")) {
      if (det.closest(".pc-card")) return true;
    }
    for (const boxEdit of rootEl.querySelectorAll('[data-box^="edit-"], [data-box^="re-"]')) {
      if (boxEdit.children.length > 0) return true;
    }
    for (const vid of rootEl.querySelectorAll("video")) {
      if (!vid.paused && !vid.ended) return true;
    }
    return false;
  }
