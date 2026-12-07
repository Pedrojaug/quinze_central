  // ---------- Mídia, Palco de Carrossel, Briefing Editorial e Drive ----------
  function renderCardDriveIframe({ previewUrl, extUrl, titulo, nome, tipo, fid }) {
    const icone = tipo === "video" ? "🎬" : tipo === "pdf" ? "📄" : "📁";
    const rotuloBase = tipo === "video" ? "Reels / Vídeo (Drive)" : tipo === "pdf" ? "Documento PDF (Drive)" : "Arquivo (Google Drive)";
    const textoFoot = nome ? esc(nome) : rotuloBase;
    const attrPendente = tipo === "desconhecido" && fid ? ` data-drive-pendente="${esc(fid)}"` : "";
    return `<div class="pc-reel-card"${attrPendente}>
      <div class="pc-reel-frame">
        <iframe src="${esc(previewUrl)}" allow="autoplay; fullscreen" allowfullscreen loading="lazy" title="${esc(rotuloBase)}"></iframe>
        <button type="button" class="pc-expand-fab" data-midia-expandir="1" data-midia-tipo="drive" data-midia-url="${esc(previewUrl)}" data-midia-titulo="${esc(titulo)}" data-midia-ext="${esc(extUrl)}" data-midia-ext-label="Abrir no Drive ↗" title="Abrir visualização ampliada">⛶ Ampliar</button>
      </div>
      <div class="pc-reel-foot">
        <span title="${esc(nome || rotuloBase)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${icone} <b>${textoFoot}</b></span>
        <div class="pc-reel-actions">
          <button type="button" class="pc-btn-expand" data-midia-expandir="1" data-midia-tipo="drive" data-midia-url="${esc(previewUrl)}" data-midia-titulo="${esc(titulo)}" data-midia-ext="${esc(extUrl)}" data-midia-ext-label="Abrir no Drive ↗">⛶ Expandir</button>
          <a href="${esc(extUrl)}" target="_blank" rel="noopener" style="color:var(--blue);font-weight:600;text-decoration:none">Abrir no Drive ↗</a>
        </div>
      </div>
    </div>`;
  }

  function extrairMidiasVersao(p, v) {
    const arqsImgPdf = (v?.arquivos || []).filter(a => !String(a.tipo || "").startsWith("video/"));
    const arqsVideo = (v?.arquivos || []).filter(a => String(a.tipo || "").startsWith("video/"));
    const drivePlayers = [];
    const outrosLinks = [];
    const itens = [];

    for (const a of arqsImgPdf) {
      if (a.expirado) { itens.push({ expirado: true, a, nome: a.nome }); continue; }
      const urlFull = arqUrl(p, v, a, false);
      if (a.tipo === "application/pdf") {
        itens.push({ pdf: true, a, nome: a.nome, url: urlFull, extUrl: urlFull });
      } else {
        itens.push({
          img: true,
          nome: a.nome,
          thumbUrl: arqUrl(p, v, a, true),
          fullUrl: urlFull,
          extUrl: urlFull,
          extLabel: "Abrir original ↗",
          linkFootLabel: "Abrir original ↗",
        });
      }
    }

    for (const l of v?.links || []) {
      const fid = extrairDriveFileId(l);
      if (!fid) { outrosLinks.push(l); continue; }
      const meta = obterMetaDrive(v, fid);
      const tipoDrive = meta?.tipo || "desconhecido";
      const nomeDrive = meta?.nome || "";
      const previewUrl = urlPreviewDrive(fid);
      if (tipoDrive === "imagem") {
        itens.push({
          img: true,
          nome: nomeDrive || "Imagem (Google Drive)",
          thumbUrl: urlImagemDrive(fid, 720),
          fullUrl: urlImagemDrive(fid, 2400),
          fallbackImgUrl: urlProxyDrive(p.id, fid),
          drivePreview: previewUrl,
          extUrl: l,
          extLabel: "Abrir no Drive ↗",
          linkFootLabel: "Abrir no Drive ↗",
        });
      } else {
        drivePlayers.push({ previewUrl, extUrl: l, titulo: nomeDrive ? `${p.titulo} · ${nomeDrive}` : `${p.titulo} · Drive`, nome: nomeDrive, tipo: tipoDrive, fid });
      }
    }

    const videos = arqsVideo.map(a => a.expirado ? { expirado: true, nome: a.nome } : { expirado: false, nome: a.nome, url: arqUrl(p, v, a) });
    return { itens, drivePlayers, videos, outrosLinks };
  }

  function renderSlideCanvas(it) {
    if (!it) return "";
    if (it.expirado) return `<div class="pc-stage-pdf"><span>Arquivo expirado</span><small>${esc(it.nome || "")}</small></div>`;
    if (it.pdf) {
      return `<a class="pc-stage-pdf" href="${esc(it.url)}" target="_blank" rel="noopener">
        <span style="font-size:34px">📄</span><span>Abrir documento PDF</span><small>${esc(it.nome || "")}</small>
      </a>`;
    }
    const fbImg = it.fallbackImgUrl ? ` data-drive-img-fallback="${esc(it.fallbackImgUrl)}"` : "";
    const fbPrev = it.drivePreview ? ` data-drive-preview-fallback="${esc(it.drivePreview)}"` : "";
    return `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(it.thumbUrl)}" alt="${esc(it.nome)}" data-midia-expandir="1" data-midia-tipo="img" data-midia-url="${esc(it.fullUrl)}" data-midia-titulo="${esc(it.nome)}" data-midia-ext="${esc(it.extUrl)}" data-midia-ext-label="${esc(it.extLabel)}"${fbImg}${fbPrev}>`;
  }

  function renderBriefingObs(obs, paginaAtiva = 1) {
    const parsed = parsearObsPeca(obs);
    if (!parsed.textoBruto) return "";
    if (!parsed.estruturado) {
      const longo = parsed.textoBruto.length > 260;
      return `<div class="pc-brief-sec">
        <div class="pc-obs-box${longo ? " pc-brief-txt clamped" : ""}" data-brief-texto>${formatarTextoComMencoes(parsed.textoBruto)}</div>
        ${longo ? `<button type="button" class="pc-btn-link" data-brief-toggle style="align-self:flex-start;margin-top:2px">Ver mais</button>` : ""}
      </div>`;
    }
    const blocos = [];
    if (parsed.intro.length) {
      blocos.push(`<div class="pc-brief-sec"><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.intro.join("\n"))}</div></div>`);
    }
    if (parsed.ideia) {
      blocos.push(`<div class="pc-brief-sec"><span class="pc-brief-lbl">Ideia</span><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.ideia)}</div></div>`);
    }
    if (parsed.objetivo) {
      blocos.push(`<div class="pc-brief-sec"><span class="pc-brief-lbl">Objetivo</span><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.objetivo)}</div></div>`);
    }
    if (parsed.aplicacao) {
      blocos.push(`<div class="pc-brief-sec"><span class="pc-brief-lbl">Aplicação</span><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.aplicacao)}</div></div>`);
    }
    if (parsed.formatos) {
      blocos.push(`<div class="pc-brief-sec"><span class="pc-brief-lbl">Formatos</span><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.formatos)}</div></div>`);
    }
    if (parsed.paginas.length) {
      blocos.push(`<div class="pc-brief-sec" data-brief-pags-wrap>
        <span class="pc-brief-lbl">Redação</span>
        <div class="pc-brief-pags">${parsed.paginas.map(pg =>
          `<div class="pc-brief-pag${pg.num === paginaAtiva ? " ativa" : ""}" data-brief-pag="${pg.num}"><b>Pág ${pg.num}</b>${formatarTextoComMencoes(pg.texto)}</div>`
        ).join("")}</div>
      </div>`);
    } else if (parsed.redacaoLivre) {
      blocos.push(`<div class="pc-brief-sec"><span class="pc-brief-lbl">Redação</span><div class="pc-brief-txt">${formatarTextoComMencoes(parsed.redacaoLivre)}</div></div>`);
    }
    if (parsed.legenda) {
      const longa = parsed.legenda.length > 240 || parsed.legenda.split("\n").length > 4;
      blocos.push(`<div class="pc-brief-sec">
        <div class="pc-brief-head">
          <span class="pc-brief-lbl">Legenda</span>
          <button type="button" class="pc-copy-btn" data-copiar-legenda="${esc(parsed.legenda)}">Copiar legenda</button>
        </div>
        <div class="pc-brief-txt${longa ? " clamped" : ""}" data-brief-texto>${formatarTextoComMencoes(parsed.legenda)}</div>
        ${longa ? `<button type="button" class="pc-btn-link" data-brief-toggle style="align-self:flex-start">Ver legenda completa</button>` : ""}
      </div>`);
    }
    return `<div class="pc-brief">${blocos.join("")}</div>`;
  }

  function versaoPartes(p, v, compacto) {
    const { itens, drivePlayers, videos, outrosLinks } = extrairMidiasVersao(p, v);
    const temVersaoAnt = Array.isArray(p?.versoes) && p.versoes.length > 1 && v?.n === p.versoes[p.versoes.length - 1]?.n;

    const videoPlayers = videos.map(vd => {
      if (vd.expirado) return `<div class="pc-th exp" title="${esc(vd.nome)}">vídeo expirado</div>`;
      return `<div class="pc-reel-card">
        <video controls preload="none" src="${vd.url}"></video>
        <div class="pc-reel-foot">
          <span title="${esc(vd.nome)}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">🎬 <b>${esc(vd.nome)}</b></span>
          <div class="pc-reel-actions">
            <button type="button" class="pc-btn-expand" data-midia-expandir="1" data-midia-tipo="video" data-midia-url="${vd.url}" data-midia-titulo="${esc(vd.nome)}" data-midia-ext="${vd.url}" data-midia-ext-label="Baixar ↗">⛶ Expandir</button>
            <a href="${vd.url}" target="_blank" rel="noopener" style="color:var(--blue);font-weight:600;text-decoration:none">Baixar ↗</a>
          </div>
        </div>
      </div>`;
    });

    const driveHtml = drivePlayers.map(d => renderCardDriveIframe(d));

    let thumbsHtml = "";
    if (itens.length) {
      if (compacto) {
        thumbsHtml = `<div class="pc-thumbs">${itens.map(it => {
          if (it.expirado) return `<div class="pc-th exp" title="${esc(it.nome)}">arquivo expirado</div>`;
          if (it.pdf) return `<a class="pc-th" href="${esc(it.url)}" target="_blank" rel="noopener" title="${esc(it.nome)}">PDF<br>${esc(it.nome.slice(0, 22))}</a>`;
          const fbImg = it.fallbackImgUrl ? ` data-drive-img-fallback="${esc(it.fallbackImgUrl)}"` : "";
          const fbPrev = it.drivePreview ? ` data-drive-preview-fallback="${esc(it.drivePreview)}"` : "";
          return `<button type="button" class="pc-th" style="padding:0;cursor:zoom-in" title="${esc(it.nome)}" data-midia-expandir="1" data-midia-tipo="img" data-midia-url="${esc(it.fullUrl)}" data-midia-titulo="${esc(it.nome)}" data-midia-ext="${esc(it.extUrl)}" data-midia-ext-label="${esc(it.extLabel)}"${fbImg}${fbPrev}>
            <img loading="lazy" referrerpolicy="no-referrer" src="${esc(it.thumbUrl)}" alt="${esc(it.nome)}"${fbImg}${fbPrev} data-midia-titulo="${esc(it.nome)}" data-midia-ext="${esc(it.extUrl)}">
          </button>`;
        }).join("")}</div>`;
      } else {
        const prim = itens[0];
        const multi = itens.length > 1;
        const fbImg = prim.fallbackImgUrl ? ` data-drive-img-fallback="${esc(prim.fallbackImgUrl)}"` : "";
        const fbPrev = prim.drivePreview ? ` data-drive-preview-fallback="${esc(prim.drivePreview)}"` : "";
        const filmHtml = multi ? `<div class="pc-filmstrip" data-car-film>${itens.map((it, idx) => {
          const inner = it.expirado ? "Exp." : it.pdf ? "PDF" : `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(it.thumbUrl)}" alt="Lâmina ${idx + 1}">`;
          return `<button type="button" class="pc-film-btn${idx === 0 ? " on" : ""}" data-car-idx="${idx}" title="Lâmina ${idx + 1} de ${itens.length}">${inner}</button>`;
        }).join("")}</div>` : "";
        const btnAmpliar = prim.img
          ? `<button type="button" class="pc-stage-act" data-car-expandir data-midia-expandir="1" data-midia-tipo="img" data-midia-url="${esc(prim.fullUrl)}" data-midia-titulo="${esc(prim.nome)}" data-midia-ext="${esc(prim.extUrl)}" data-midia-ext-label="${esc(prim.extLabel)}"${fbImg}${fbPrev}>⛶ Ampliar</button>`
          : "";
        const btnOrig = prim.extUrl
          ? `<a class="pc-stage-act" data-car-orig href="${esc(prim.extUrl)}" target="_blank" rel="noopener">${esc(prim.linkFootLabel || "Abrir ↗")}</a>`
          : "";
        const btnCmp = temVersaoAnt
          ? `<button type="button" class="pc-stage-act cmp" data-comparar-peca="${esc(p.id)}">⇄ Comparar com v${v.n - 1}</button>`
          : "";
        thumbsHtml = `<div class="pc-stage" data-car-stage="1" data-car-ativo="0">
          <div class="pc-stage-canvas" data-car-canvas>
            ${renderSlideCanvas(prim)}
            ${multi ? `<button type="button" class="pc-stage-nav prev" data-car-nav="-1" aria-label="Lâmina anterior">‹</button>
            <button type="button" class="pc-stage-nav next" data-car-nav="1" aria-label="Próxima lâmina">›</button>
            <span class="pc-stage-count" data-car-count>1 / ${itens.length}</span>` : ""}
          </div>
          ${filmHtml}
          <div class="pc-stage-bar">
            <div class="pc-stage-bar-l">${btnAmpliar}${btnOrig}</div>
            <div class="pc-stage-bar-r">${btnCmp}</div>
          </div>
        </div>`;
      }
    }

    const cmpSomenteVideo = !itens.length && temVersaoAnt && (driveHtml.length || videoPlayers.length)
      ? `<div class="pc-stage-bar"><div class="pc-stage-bar-l"></div><div class="pc-stage-bar-r"><button type="button" class="pc-stage-act cmp" data-comparar-peca="${esc(p.id)}">⇄ Comparar com v${v.n - 1}</button></div></div>`
      : "";
    const playersHtml = (driveHtml.length || videoPlayers.length) ? `<div class="pc-reel-wrap">${videoPlayers.join("")}${driveHtml.join("")}</div>${cmpSomenteVideo}` : "";
    const mediaHtml = `${thumbsHtml}${playersHtml}`;
    const temMidia = Boolean(mediaHtml);

    const linksHtml = outrosLinks.length ? `<ul class="pc-links">${outrosLinks.map(l => `<li><a href="${esc(l)}" target="_blank" rel="noopener">${esc(l.length > 70 ? l.slice(0, 70) + "…" : l)}</a></li>`).join("")}</ul>` : "";
    const briefingHtml = compacto
      ? (v.obs ? `<div class="pc-obs-box" style="margin-top:4px">${formatarTextoComMencoes(v.obs)}</div>` : "")
      : renderBriefingObs(v.obs, 1);
    const metaHtml = `${compacto ? `<div class="pc-sub">Versão ${v.n} · enviada em ${brHora(v.enviadaEm)}</div>` : ""}${briefingHtml}${linksHtml}`;

    return { mediaHtml, metaHtml, temMidia, itens };
  }

  function versaoHtml(p, v) {
    const { mediaHtml, metaHtml } = versaoPartes(p, v, true);
    return `${metaHtml}${mediaHtml ? `<div style="margin-top:8px">${mediaHtml}</div>` : ""}`;
  }

  function vincularCarrosselCard(card, p) {
    if (!card || !p) return;
    const stage = card.querySelector("[data-car-stage]");
    if (!stage) return;
    const atual = p.versoes?.[p.versoes.length - 1];
    if (!atual) return;
    stage._carItens = extrairMidiasVersao(p, atual).itens;
  }

  function atualizarSlideCarrossel(stage, novoIdx) {
    const itens = Array.isArray(stage?._carItens) ? stage._carItens : [];
    if (!itens.length) return;
    const idx = ((novoIdx % itens.length) + itens.length) % itens.length;
    const it = itens[idx];
    stage.dataset.carAtivo = String(idx);
    const canvas = stage.querySelector("[data-car-canvas]");
    if (canvas) {
      const oldMedia = canvas.querySelector("img, .pc-stage-pdf");
      const tpl = document.createElement("template");
      tpl.innerHTML = renderSlideCanvas(it).trim();
      const novoEl = tpl.content.firstElementChild;
      if (oldMedia && novoEl) oldMedia.replaceWith(novoEl);
    }
    const cnt = stage.querySelector("[data-car-count]");
    if (cnt) cnt.textContent = `${idx + 1} / ${itens.length}`;
    stage.querySelectorAll("[data-car-idx]").forEach(b => b.classList.toggle("on", Number(b.dataset.carIdx) === idx));
    const btnExp = stage.querySelector("[data-car-expandir]");
    if (btnExp) {
      if (it.img) {
        btnExp.hidden = false;
        btnExp.dataset.midiaUrl = it.fullUrl;
        btnExp.dataset.midiaTitulo = it.nome;
        btnExp.dataset.midiaExt = it.extUrl || "";
        btnExp.dataset.midiaExtLabel = it.extLabel || "Abrir original ↗";
        btnExp.dataset.driveImgFallback = it.fallbackImgUrl || "";
        btnExp.dataset.drivePreviewFallback = it.drivePreview || "";
        delete btnExp.dataset.driveImgFallbackUsed;
      } else {
        btnExp.hidden = true;
      }
    }
    const linkOrig = stage.querySelector("[data-car-orig]");
    if (linkOrig) {
      if (it.extUrl) {
        linkOrig.hidden = false;
        linkOrig.href = it.extUrl;
        linkOrig.textContent = it.linkFootLabel || "Abrir ↗";
      } else {
        linkOrig.hidden = true;
      }
    }
    const card = stage.closest(".pc-card");
    if (card) {
      card.querySelectorAll("[data-brief-pag]").forEach(el => {
        el.classList.toggle("ativa", Number(el.dataset.briefPag) === idx + 1);
      });
    }
  }

  if (!window.__qzPecCarrosselListener) {
    window.__qzPecCarrosselListener = true;
    document.addEventListener("click", ev => {
      const nav = ev.target?.closest?.("[data-car-nav]");
      if (nav) {
        const stage = nav.closest("[data-car-stage]");
        if (stage) atualizarSlideCarrossel(stage, (Number(stage.dataset.carAtivo) || 0) + Number(nav.dataset.carNav));
        return;
      }
      const thumb = ev.target?.closest?.("[data-car-idx]");
      if (thumb) {
        const stage = thumb.closest("[data-car-stage]");
        if (stage) atualizarSlideCarrossel(stage, Number(thumb.dataset.carIdx) || 0);
        return;
      }
      const tog = ev.target?.closest?.("[data-brief-toggle]");
      if (tog) {
        const sec = tog.closest(".pc-brief-sec");
        const txt = sec?.querySelector("[data-brief-texto]");
        if (txt) {
          const fechado = txt.classList.toggle("clamped");
          tog.textContent = fechado ? (tog.textContent.includes("legenda") ? "Ver legenda completa" : "Ver mais") : "Recolher";
        }
        return;
      }
      const copyBtn = ev.target?.closest?.("[data-copiar-legenda]");
      if (copyBtn) {
        QZ.fmt.copiar(copyBtn.dataset.copiarLegenda || "").then(ok => {
          const prev = copyBtn.textContent;
          copyBtn.textContent = ok ? "✓ Copiada" : "Erro ao copiar";
          setTimeout(() => { copyBtn.textContent = prev; }, 1600);
        });
      }
    });
  }

  async function resolverMetadadosDrivePendentes(pecasVisiveis, rootEl) {
    if (!Array.isArray(pecasVisiveis) || !pecasVisiveis.length || !rootEl) return;
    const idsPendentes = [];
    const vistos = new Set();
    for (const p of pecasVisiveis) {
      for (const v of p?.versoes || []) {
        for (const l of v?.links || []) {
          const fid = extrairDriveFileId(l);
          if (!fid || vistos.has(fid)) continue;
          const meta = obterMetaDrive(v, fid);
          if ((!meta || !meta.tipo) && !driveMetaConsultados.has(fid)) {
            vistos.add(fid);
            idsPendentes.push(fid);
            if (idsPendentes.length >= 30) break;
          }
        }
        if (idsPendentes.length >= 30) break;
      }
      if (idsPendentes.length >= 30) break;
    }
    if (!idsPendentes.length) return;
    idsPendentes.forEach(fid => driveMetaConsultados.add(fid));
    let r;
    try {
      r = await api("drive.meta", { ids: idsPendentes });
    } catch {
      idsPendentes.forEach(fid => driveMetaConsultados.delete(fid));
      return;
    }
    const metaMapa = r && r.meta && typeof r.meta === "object" ? r.meta : {};
    for (const [fid, m] of Object.entries(metaMapa)) {
      if (m && typeof m === "object") cacheMetaDrive[fid] = m;
    }
    for (const p of pecasVisiveis) {
      const atual = p?.versoes?.[p.versoes.length - 1];
      if (!atual || !Array.isArray(atual.links) || !atual.links.length) continue;
      const teveClassificacao = atual.links.some(l => {
        const fid = extrairDriveFileId(l);
        const m = fid && metaMapa[fid];
        return m && (["imagem", "video", "pdf"].includes(m.tipo) || m.nome);
      });
      if (!teveClassificacao) continue;
      const card = rootEl.querySelector(`#peca-card-${CSS.escape(p.id)}`);
      const mediaPane = card ? card.querySelector(".pc-media-pane") : null;
      if (mediaPane) {
        mediaPane.innerHTML = versaoPartes(p, atual, false).mediaHtml;
        vincularCarrosselCard(card, p);
      }
    }
  }
