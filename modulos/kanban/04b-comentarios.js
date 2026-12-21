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
      <div class="kb-fld" style="position:relative">
        <textarea id="kbComTexto" placeholder="Escreva um comentário, use @ para marcar alguém ou cole o link da arte pronta (Google Drive)…" maxlength="4000"></textarea>
        <div id="kbComSug" class="kb-com-sug" hidden></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn primary" id="kbComEnviar">Comentar</button>
        <span id="kbComMsg" class="kb-sub"></span>
      </div>
    </div>`;
}

// Autocomplete de @menção: sugere a equipe enquanto a pessoa digita "@nome".
function kbMencaoTrecho(ta) {
  const antes = ta.value.slice(0, ta.selectionStart);
  const m = /(^|\s)@([^\s@]{0,30})$/.exec(antes);
  return m ? { termo: m[2], inicio: antes.length - m[2].length - 1 } : null;
}

function kbMostrarSugestoesMencao(dlg) {
  const ta = dlg.querySelector("#kbComTexto");
  const box = dlg.querySelector("#kbComSug");
  if (!ta || !box) return;
  const tr = kbMencaoTrecho(ta);
  if (!tr) { box.hidden = true; return; }
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const t = norm(tr.termo);
  const eu = kbState.dados?.permissoes?.login;
  const lista = (kbState.dados?.equipe || [])
    .filter(x => x.login !== eu && (norm(x.nome).includes(t) || norm(x.login).includes(t)))
    .slice(0, 6);
  if (!lista.length) { box.hidden = true; return; }
  box.innerHTML = lista.map(x => `<button type="button" class="kb-com-sug-it" data-kb-menc="${esc(x.login)}" data-kb-menc-nome="${esc(x.nome)}">${esc(x.nome)}</button>`).join("");
  box.hidden = false;
}

function kbInserirMencao(dlg, nome) {
  const ta = dlg.querySelector("#kbComTexto");
  const tr = ta && kbMencaoTrecho(ta);
  if (!tr) return;
  const depois = ta.value.slice(ta.selectionStart);
  const ins = `@${nome} `;
  ta.value = ta.value.slice(0, tr.inicio) + ins + depois;
  ta.selectionStart = ta.selectionEnd = tr.inicio + ins.length;
  ta.focus();
  dlg.querySelector("#kbComSug").hidden = true;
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
      const mencoes = (kbState.dados?.equipe || []).filter(x => texto.toLowerCase().includes(`@${String(x.nome || "").toLowerCase()}`)).map(x => x.login);
      await kbApi.post("comentar", { id: tarefa.id, texto, mencoes });
      ta.value = "";
      msg.textContent = "";
      await kbCarregarComentarios(dlg, tarefa.id);
    } catch (e) {
      msg.textContent = e.message;
    }
    btn.disabled = false;
    return true;
  }
  const sug = ev.target.closest("[data-kb-menc]");
  if (sug) { kbInserirMencao(dlg, sug.dataset.kbMencNome); return true; }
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
