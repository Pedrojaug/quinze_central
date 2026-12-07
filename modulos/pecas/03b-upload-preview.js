  // ---------- Preview Visual Ordenável de Uploads e Colagem Ctrl+V ----------
  function criarPreviewLocalArquivo(file) {
    const nome = String(file?.name || "");
    const tipoMime = String(file?.type || "");
    const ehImg = /\.(jpe?g|jfif|png|webp|gif)$/i.test(nome) || tipoMime.startsWith("image/");
    if (ehImg) return { tipo: "img", url: URL.createObjectURL(file) };
    const ehVid = /\.(mp4|mov|webm)$/i.test(nome) || tipoMime.startsWith("video/");
    if (ehVid) return { tipo: "video", url: URL.createObjectURL(file) };
    return { tipo: "pdf", url: "" };
  }

  function revogarPreviewArquivo(a) {
    if (a?.previewUrl) {
      try { URL.revokeObjectURL(a.previewUrl); } catch {}
      a.previewUrl = "";
    }
  }

  function renderListaUploadPreview(container, arquivos, { aoReordenar, aoRemover, aoRetry }) {
    if (!container) return;
    if (!arquivos.length) {
      container.className = "";
      container.innerHTML = "";
      return;
    }
    container.className = "pc-up-grid";
    const total = arquivos.length;
    arquivos.forEach((a, idx) => {
      if (!a.el) a.el = document.createElement("div");
      a.el.className = "pc-up-item" + (a.erro ? " erro" : a.chave ? " ok" : "");
      const numTxt = String(idx + 1).padStart(2, "0");
      const thumbHtml = a.previewTipo === "img" && a.previewUrl
        ? `<img src="${esc(a.previewUrl)}" alt="${esc(a.file.name)}">`
        : a.previewTipo === "video" && a.previewUrl
          ? `<video muted preload="metadata" src="${esc(a.previewUrl)}"></video>`
          : `<div style="text-align:center;padding:8px"><div style="font-size:26px">📄</div><div style="font-size:11px;margin-top:3px;word-break:break-word">${esc(a.file.name.slice(0, 24))}</div></div>`;
      const statusTxt = a.erro ? "Erro" : a.chave ? "✓ Pronto" : (a.statusTxt || `${Math.round(a.prog * 100)}%`);
      const ordHtml = total > 1
        ? `<div class="pc-up-ord">
            <button type="button" data-up-mv="-1" ${idx === 0 ? "disabled" : ""} title="Mover para esquerda">◀</button>
            <button type="button" data-up-mv="1" ${idx === total - 1 ? "disabled" : ""} title="Mover para direita">▶</button>
          </div>`
        : "";
      a.el.innerHTML = `<div class="pc-up-thumb" title="${esc(a.file.name)} (${mb(a.file.size)})">
          ${thumbHtml}
          <span class="pc-up-num">${numTxt}</span>
          <button type="button" class="pc-up-rm" data-up-rm="1" title="Remover arquivo">✕</button>
        </div>
        <div class="pc-up-prog"><i style="width:${Math.round(a.prog * 100)}%"></i></div>
        <div class="pc-up-foot">
          <span title="${esc(a.file.name)}">${esc(statusTxt)}</span>
          ${ordHtml}
        </div>
        ${a.erro ? `<div class="pc-up-err">${esc(a.erro)} <button type="button" class="pc-btn-link" data-up-retry="1">↻ Tentar de novo</button></div>` : ""}`;

      a.el.querySelector("[data-up-rm]").onclick = () => aoRemover(a);
      const retryBtn = a.el.querySelector("[data-up-retry]");
      if (retryBtn) retryBtn.onclick = () => aoRetry(a);
      a.el.querySelectorAll("[data-up-mv]").forEach(btn => {
        btn.onclick = () => aoReordenar(idx, idx + Number(btn.dataset.upMv));
      });
      if (container.children[idx] !== a.el) container.insertBefore(a.el, container.children[idx] || null);
    });
    while (container.children.length > arquivos.length) {
      container.lastElementChild.remove();
    }
  }

  function extrairImagensDoPaste(ev) {
    const items = ev?.clipboardData?.items;
    if (!items || !items.length) return [];
    const out = [];
    let seq = 1;
    for (const item of items) {
      if (item.kind === "file" && String(item.type || "").startsWith("image/")) {
        const blob = item.getAsFile();
        if (!blob) continue;
        const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace(/[^a-z0-9]/gi, "") || "png";
        const nome = blob.name && /\.[a-z0-9]{2,5}$/i.test(blob.name) ? blob.name : `imagem-colada-${Date.now()}-${seq++}.${ext}`;
        out.push(new File([blob], nome, { type: blob.type || "image/png" }));
      }
    }
    return out;
  }
