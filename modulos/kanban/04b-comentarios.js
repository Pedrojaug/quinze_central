// Tarefas > Kanban — 04b-comentarios.js: comentários da tarefa (link da arte final no Drive, conversa social x designer) e link único.

function kbLinkTarefa(t) {
  const mes = t?.mesProducao ? `&mes=${encodeURIComponent(t.mesProducao)}` : "";
  return `${location.origin}/app?m=operacao#kanban?tarefa=${encodeURIComponent(t.id)}${mes}`;
}

function kbComentarioTextoHtml(c) {
  let html = esc(c.texto);
  for (const l of c.links || []) {
    const u = esc(l.url);
    html = html.split(u).join(`<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
  }
  return html.replace(/\n/g, "<br>");
}

function kbComentarioHtml(c) {
  const drive = (c.links || []).filter(l => l.drive);
  const cards = drive.map(l => `
    <a class="kb-com-drive" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
      <span class="kb-com-drive-ic">📁</span>
      <span class="kb-com-drive-tx"><b>Abrir arte no Google Drive</b><small>${esc(l.url)}</small></span>
    </a>`).join("");
  return `<div class="kb-com" data-kb-com="${esc(c.id)}">
    <div class="kb-com-h">
      <b>${esc(c.autorNome)}</b>
      <span class="kb-sub">${brHora(c.criadoEm)}</span>
      ${c.podeExcluir ? `<button type="button" class="btn small" data-kb-com-del="${esc(c.id)}" title="Excluir comentário" aria-label="Excluir comentário">✕</button>` : ""}
    </div>
    <div class="kb-com-tx">${kbComentarioTextoHtml(c)}</div>
    ${cards}
  </div>`;
}

function kbComentariosSecaoHtml() {
  return `
    <div class="kb-sec" id="kbSecComentarios">
      <div class="kb-sec-h">
        <b>💬 Comentários e link da arte final</b>
        <span class="kb-sub">O designer cola aqui o link do Drive; o social registra os ajustes pedidos</span>
      </div>
      <div id="kbComLista" class="kb-com-lista"><div class="kb-sub">Carregando comentários…</div></div>
      <div class="kb-fld">
        <textarea id="kbComTexto" placeholder="Escreva um comentário ou cole o link da arte pronta (Google Drive)…" maxlength="4000"></textarea>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn primary" id="kbComEnviar">Comentar</button>
        <span id="kbComMsg" class="kb-sub"></span>
      </div>
    </div>`;
}

async function kbCarregarComentarios(dlg, tarefaId) {
  const box = dlg.querySelector("#kbComLista");
  if (!box) return;
  try {
    const r = await kbApi.get("comentarios", { id: tarefaId });
    const lista = r?.comentarios || [];
    box.innerHTML = lista.length
      ? lista.map(kbComentarioHtml).join("")
      : `<div class="kb-sub">Nenhum comentário ainda.</div>`;
    box.scrollTop = box.scrollHeight;
  } catch (e) {
    box.innerHTML = `<div class="kb-sub">${esc(e.message || "Não foi possível carregar os comentários.")}</div>`;
  }
}

// Retorna true quando o clique foi tratado aqui.
async function kbTratarCliqueComentarios(ev, dlg, tarefa) {
  if (ev.target.closest("#kbDlgCopiarLink")) {
    const ok = await window.QZ.fmt.copiar(kbLinkTarefa(tarefa));
    kbState.ctx.toast(ok ? "Link da tarefa copiado!" : "Não foi possível copiar o link.");
    return true;
  }
  if (ev.target.closest("#kbComEnviar")) {
    const ta = dlg.querySelector("#kbComTexto");
    const btn = dlg.querySelector("#kbComEnviar");
    const msg = dlg.querySelector("#kbComMsg");
    const texto = ta?.value.trim() || "";
    if (!texto) { msg.textContent = "Escreva um comentário ou cole o link da arte."; return true; }
    btn.disabled = true;
    msg.textContent = "Enviando…";
    try {
      await kbApi.post("comentar", { id: tarefa.id, texto });
      ta.value = "";
      msg.textContent = "";
      await kbCarregarComentarios(dlg, tarefa.id);
    } catch (e) {
      msg.textContent = e.message;
    }
    btn.disabled = false;
    return true;
  }
  const del = ev.target.closest("[data-kb-com-del]");
  if (del) {
    if (!del.dataset.armado) { del.dataset.armado = "1"; del.textContent = "Excluir?"; return true; }
    try {
      await kbApi.post("comentario.excluir", { id: del.dataset.kbComDel });
      await kbCarregarComentarios(dlg, tarefa.id);
    } catch (e) { kbState.ctx.toast(e.message); }
    return true;
  }
  return false;
}
