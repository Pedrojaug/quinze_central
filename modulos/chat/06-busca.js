// Painel de busca full-text nas mensagens do Chat Interno (global ou no canal atual).
let chatBuscaTermo = "";
let chatBuscaEscopo = "todos"; // "todos" | "atual"
let chatBuscaResultados = [];
let chatBuscaTimer = null;

function chatRenderizarPainelBusca(slot) {
  const c = chatObterCanal(CHAT_ST.canalAtualId);
  slot.innerHTML = `
    <aside class="qzc-panel is-wide-panel">
      <h3>
        <span>🔍 Buscar mensagens</span>
        <button type="button" class="qzc-icbtn" data-qzc-painel="${(Number(window.innerWidth) || 1440) > 900 ? "usuarios" : ""}" title="Fechar busca">✕</button>
      </h3>
      <input class="qzc-filter" id="qzcBuscaInp" value="${chatEsc(chatBuscaTermo)}" placeholder="Digite uma palavra ou assunto…">
      <div style="display:flex;gap:6px">
        <button type="button" class="qzc-btn-sm${chatBuscaEscopo === "todos" ? " pri" : ""}" data-qzc-busca-escopo="todos" style="flex:1">Todos os canais</button>
        <button type="button" class="qzc-btn-sm${chatBuscaEscopo === "atual" ? " pri" : ""}" data-qzc-busca-escopo="atual" style="flex:1">${c ? "Neste canal" : "Atual"}</button>
      </div>
      <div id="qzcBuscaRes" style="display:flex;flex-direction:column;gap:7px">
        ${chatHtmlResultadosBusca()}
      </div>
    </aside>
  `;

  const inp = document.getElementById("qzcBuscaInp");
  inp?.focus();
  inp?.addEventListener("input", () => {
    chatBuscaTermo = inp.value;
    clearTimeout(chatBuscaTimer);
    chatBuscaTimer = setTimeout(chatExecutarBusca, 280);
  });
}

function chatHtmlResultadosBusca() {
  if (chatBuscaTermo.trim().length < 2) {
    return `<div style="font-size:12.5px;color:var(--ink2);text-align:center;padding:18px 6px">Digite ao menos 2 letras para buscar no histórico.</div>`;
  }
  if (!chatBuscaResultados.length) {
    return `<div style="font-size:12.5px;color:var(--ink2);text-align:center;padding:18px 6px">Nenhuma mensagem encontrada.</div>`;
  }
  return chatBuscaResultados.map(r => `
    <button type="button" class="qzc-busca-item" data-qzc-busca-ir="${chatEsc(r.canalId)}" data-qzc-busca-msg="${chatEsc(r.id)}">
      <div style="display:flex;justify-content:space-between;gap:6px;font-size:11.5px;color:var(--ink2)">
        <b>${chatEsc(r.canalNome || r.canalId)}</b>
        <span>${chatDiaChave(r.criadoEm)} ${chatHoraBr(r.criadoEm)}</span>
      </div>
      <div style="font-size:12.5px;font-weight:700">${chatEsc(r.autorNome)}</div>
      <div style="font-size:12.5px;color:var(--ink2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${chatEsc(r.texto)}</div>
    </button>
  `).join("");
}

async function chatExecutarBusca() {
  const q = chatBuscaTermo.trim();
  const resEl = document.getElementById("qzcBuscaRes");
  if (q.length < 2) {
    chatBuscaResultados = [];
    if (resEl) resEl.innerHTML = chatHtmlResultadosBusca();
    return;
  }
  if (resEl) resEl.innerHTML = `<div style="font-size:12.5px;color:var(--ink2);text-align:center;padding:14px">Buscando…</div>`;
  try {
    const params = { q };
    if (chatBuscaEscopo === "atual" && CHAT_ST.canalAtualId) params.canalId = CHAT_ST.canalAtualId;
    const d = await chatApiGet("buscar", params);
    chatBuscaResultados = Array.isArray(d.itens) ? d.itens : [];
  } catch {
    chatBuscaResultados = [];
  }
  if (resEl) resEl.innerHTML = chatHtmlResultadosBusca();
}
