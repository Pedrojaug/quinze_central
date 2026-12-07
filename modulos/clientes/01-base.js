// Cadastro único de clientes (Task #24) — 01-base.js: API compartilhada e helpers puros.
const { esc, br, brHora, brl } = window.QZ.fmt;
const ccUi = window.QZ.ui;
const ccApi = window.QZ.criarApi("cli");

function ccParamDaUrl(chave) {
  const q = new URLSearchParams(location.search).get(chave);
  if (q) return q;
  const h = String(location.hash || "");
  const idx = h.indexOf("?");
  if (idx >= 0) return new URLSearchParams(h.slice(idx + 1)).get(chave) || "";
  return "";
}

function ccBadgeCompletude(comp, rotuloVazio) {
  if (!comp || comp.status === "vazio" || comp.status === "vazia") {
    return `<span class="qz-badge qz-badge-warn">${esc(rotuloVazio || "Vazio")}</span>`;
  }
  if (comp.status === "completo" || comp.status === "completa") {
    return `<span class="qz-badge qz-badge-ok">${comp.preenchidos ?? comp.preenchidas}/${comp.total}</span>`;
  }
  return `<span class="qz-badge qz-badge-info">${comp.preenchidos ?? comp.preenchidas}/${comp.total}</span>`;
}

function ccNormalizarHref(valor, tipo) {
  const v = String(valor || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (tipo === "instagram") {
    const clean = v.replace(/^@/, "").replace(/\/$/, "");
    return clean ? `https://www.instagram.com/${encodeURIComponent(clean)}/` : "";
  }
  if (tipo === "site" && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(v)) return `https://${v}`;
  return "";
}

function ccBotaoAbrirLink(valor, tipo, rotulo) {
  const href = ccNormalizarHref(valor, tipo);
  if (!href) return "";
  return `<a class="btn small" href="${esc(href)}" target="_blank" rel="noopener" style="text-decoration:none;white-space:nowrap">${esc(rotulo || "Abrir ↗")}</a>`;
}

const CC_STATUS_CONTRATO = {
  vigente: ["Vigente", "ok"],
  vencendo: ["Vencendo", "warn"],
  vencido: ["Vencido", "danger"],
  pendente_renovacao: ["Pendente renovação", "warn"],
  renovado_automaticamente: ["Renovado auto", "info"],
  sem_datas: ["Sem datas", "neutro"],
};
