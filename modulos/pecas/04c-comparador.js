  // ---------- Comparador Lado a Lado de Versões (vAnterior ↔ vAtual) ----------
  function renderConteudoComparador(p, v, slideIdx) {
    const { itens, drivePlayers, videos } = extrairMidiasVersao(p, v);
    if (itens.length) {
      const it = itens[Math.min(slideIdx, itens.length - 1)];
      if (it.expirado) return `<div class="pc-sub" style="color:#CBD5E1">Arquivo desta versão expirou</div>`;
      if (it.pdf) return `<a class="btn primary" href="${esc(it.url)}" target="_blank" rel="noopener" style="text-decoration:none">📄 Abrir PDF (${esc(it.nome)})</a>`;
      const fbImg = it.fallbackImgUrl ? ` data-drive-img-fallback="${esc(it.fallbackImgUrl)}"` : "";
      return `<img src="${esc(it.fullUrl)}" alt="${esc(it.nome)}" referrerpolicy="no-referrer"${fbImg}>`;
    }
    if (videos.length) {
      const vd = videos[0];
      if (vd.expirado) return `<div class="pc-sub" style="color:#CBD5E1">Vídeo desta versão expirou</div>`;
      return `<video controls preload="none" src="${esc(vd.url)}"></video>`;
    }
    if (drivePlayers.length) {
      return `<iframe src="${esc(drivePlayers[0].previewUrl)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    }
    return `<div class="pc-sub" style="color:#CBD5E1">Sem mídia nesta versão</div>`;
  }

  function abrirComparadorVersoes(p) {
    const versoes = Array.isArray(p?.versoes) ? p.versoes : [];
    if (versoes.length < 2) return;
    let dlg = document.getElementById("qzDlgCmpPecas");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "qzDlgCmpPecas";
      dlg.className = "pc-cmp-dlg";
      document.body.appendChild(dlg);
      dlg.addEventListener("click", ev => { if (ev.target === dlg) dlg.close(); });
      dlg.addEventListener("close", () => {
        dlg.querySelectorAll("video,iframe").forEach(el => { if (el.tagName === "VIDEO") el.pause(); else el.src = "about:blank"; });
      });
    }

    const vAtual = versoes[versoes.length - 1];
    let idxAnt = versoes.length - 2;
    let slideIdx = 0;

    const ultimoPedidoAjuste = (p.historico || [])
      .slice()
      .reverse()
      .find(h => ["alteracao_solicitada", "reprovada", "recusada_cliente"].includes(h.tipo) && h.comentario);

    const pintar = () => {
      const vAnt = versoes[idxAnt] || versoes[0];
      const maxSlides = Math.max(extrairMidiasVersao(p, vAnt).itens.length, extrairMidiasVersao(p, vAtual).itens.length);
      if (slideIdx >= maxSlides) slideIdx = 0;
      const selAnt = versoes.length > 2
        ? `<select id="qzCmpSelAnt" style="min-height:28px;padding:2px 8px;font-size:12px;border-radius:7px">${versoes.slice(0, -1).map((v, i) => `<option value="${i}"${i === idxAnt ? " selected" : ""}>Versão v${v.n}</option>`).join("")}</select>`
        : `<b>Versão anterior (v${vAnt.n})</b>`;
      const navSlides = maxSlides > 1
        ? `<div style="display:flex;align-items:center;gap:5px">
            <button class="btn small" type="button" id="qzCmpPrev">◀</button>
            <span style="font-size:12px;font-weight:700;font-variant-numeric:tabular-nums">Lâmina ${slideIdx + 1} / ${maxSlides}</span>
            <button class="btn small" type="button" id="qzCmpNext">▶</button>
          </div>`
        : "";
      const noteHtml = ultimoPedidoAjuste
        ? `<div class="pc-cmp-note"><b>Ajuste solicitado por ${esc(resolverInfoUsuario(ultimoPedidoAjuste.por).nome)} (v${ultimoPedidoAjuste.versao}):</b> ${formatarTextoComMencoes(ultimoPedidoAjuste.comentario, ultimoPedidoAjuste.mencoes || [])}</div>`
        : "";

      dlg.innerHTML = `<div class="pc-cmp-head">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
          <b style="font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Comparar versões · ${esc(p.titulo)}</b>
          <span class="pc-cli">${esc(p.clienteNome)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          ${navSlides}
          <button class="btn small" type="button" id="qzCmpFechar">✕ Fechar</button>
        </div>
      </div>
      ${noteHtml}
      <div class="pc-cmp-grid">
        <div class="pc-cmp-col">
          <div class="pc-cmp-col-h">
            <span>${selAnt}</span>
            <span class="pc-sub">${brHora(vAnt.enviadaEm)}</span>
          </div>
          <div class="pc-cmp-canvas">${renderConteudoComparador(p, vAnt, slideIdx)}</div>
        </div>
        <div class="pc-cmp-col">
          <div class="pc-cmp-col-h">
            <b>Versão atual (v${vAtual.n})</b>
            <span class="pc-sub">${brHora(vAtual.enviadaEm)}</span>
          </div>
          <div class="pc-cmp-canvas">${renderConteudoComparador(p, vAtual, slideIdx)}</div>
        </div>
      </div>`;

      dlg.querySelector("#qzCmpFechar").onclick = () => dlg.close();
      const sel = dlg.querySelector("#qzCmpSelAnt");
      if (sel) sel.onchange = () => { idxAnt = Number(sel.value) || 0; slideIdx = 0; pintar(); };
      const prev = dlg.querySelector("#qzCmpPrev");
      const next = dlg.querySelector("#qzCmpNext");
      if (prev) prev.onclick = () => { slideIdx = (slideIdx - 1 + maxSlides) % maxSlides; pintar(); };
      if (next) next.onclick = () => { slideIdx = (slideIdx + 1) % maxSlides; pintar(); };
    };

    pintar();
    if (!dlg.open) dlg.showModal();
  }
