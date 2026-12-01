// Regras puras do Registro de Propostas (Task #15).

export const TIPOS_PROPOSTA = [
  { id: "contrato", rotulo: "Contrato" },
  { id: "job_extra", rotulo: "Job extra" },
  { id: "sebraetec", rotulo: "Sebraetec" },
];

export const STATUS_PROPOSTA = [
  { id: "enviada", rotulo: "Enviada" },
  { id: "aceita", rotulo: "Aceita" },
  { id: "recusada", rotulo: "Recusada" },
];

const TIPOS_SET = new Set(TIPOS_PROPOSTA.map(t => t.id));
const STATUS_SET = new Set(STATUS_PROPOSTA.map(s => s.id));
const DATA_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function idPropostaValido(id) {
  return /^pr-[A-Za-z0-9_-]{4,80}$/.test(String(id || "").trim());
}

function dataRealValida(iso) {
  if (!DATA_ISO_RE.test(String(iso || ""))) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseValorProposta(v) {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  let s = String(v ?? "").trim().replace(/[^\d,.-]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function validarPropostaInput(body = {}, { hoje = "" } = {}) {
  const b = body && typeof body === "object" ? body : {};
  const tipo = String(b.tipo || "").trim().toLowerCase();
  if (!TIPOS_SET.has(tipo)) {
    return { ok: false, code: "dados_invalidos", campo: "tipo", erro: "Selecione o tipo da proposta (Contrato, Job extra ou Sebraetec)." };
  }

  const clienteNome = String(b.clienteNome || "").trim().slice(0, 200);
  if (!clienteNome) {
    return { ok: false, code: "dados_invalidos", campo: "clienteNome", erro: "Informe o nome do cliente." };
  }

  const valor = parseValorProposta(b.valor);
  if (valor == null || valor < 0 || valor > 99999999) {
    return { ok: false, code: "dados_invalidos", campo: "valor", erro: "Informe um valor válido para a proposta." };
  }

  const dataEnvio = String(b.dataEnvio || hoje || "").trim();
  if (!dataRealValida(dataEnvio)) {
    return { ok: false, code: "dados_invalidos", campo: "dataEnvio", erro: "Informe uma data de envio válida." };
  }

  const status = String(b.status || "enviada").trim().toLowerCase();
  if (!STATUS_SET.has(status)) {
    return { ok: false, code: "dados_invalidos", campo: "status", erro: "Status inválido (use Enviada, Aceita ou Recusada)." };
  }

  return {
    ok: true,
    dados: {
      tipo,
      clienteId: String(b.clienteId || "").trim().slice(0, 120),
      clienteNome,
      valor,
      dataEnvio,
      status,
      origemDocId: String(b.origemDocId || "").trim().slice(0, 120),
      responsavelLogin: String(b.responsavelLogin || "").trim().toLowerCase().slice(0, 120),
      responsavelNome: String(b.responsavelNome || "").trim().slice(0, 120),
      obs: String(b.obs || "").trim().slice(0, 2000),
    },
  };
}

export function calcularKpisPropostas(lista = []) {
  let enviadas = 0, aceitas = 0, recusadas = 0;
  let valorEnviadas = 0, valorAceitas = 0, valorRecusadas = 0;

  for (const p of Array.isArray(lista) ? lista : []) {
    if (!p || p.excluido) continue;
    const v = Number(p.valor) || 0;
    if (p.status === "aceita") {
      aceitas += 1;
      valorAceitas += v;
    } else if (p.status === "recusada") {
      recusadas += 1;
      valorRecusadas += v;
    } else {
      enviadas += 1;
      valorEnviadas += v;
    }
  }

  const arred = n => Math.round(n * 100) / 100;
  const decididas = aceitas + recusadas;
  return {
    total: enviadas + aceitas + recusadas,
    enviadas,
    aceitas,
    recusadas,
    valorEnviadas: arred(valorEnviadas),
    valorAceitas: arred(valorAceitas),
    valorRecusadas: arred(valorRecusadas),
    taxaConversao: decididas ? Math.round((aceitas / decididas) * 100) : 0,
  };
}

export function serializarProposta(row) {
  if (!row) return null;
  return {
    id: row.id,
    tipo: row.tipo,
    clienteId: row.cliente_id || "",
    clienteNome: row.cliente_nome || "",
    valor: Number(row.valor) || 0,
    dataEnvio: row.data_envio || "",
    status: row.status || "enviada",
    origemDocId: row.origem_doc_id || "",
    onboardingId: row.onboarding_id || "",
    responsavelLogin: row.responsavel_login || "",
    responsavelNome: row.responsavel_nome || "",
    obs: row.obs || "",
    decisaoEm: row.decisao_em || null,
    criadoPorLogin: row.criado_por_login || "",
    criadoPorNome: row.criado_por_nome || "",
    criadoEm: row.criado_em || null,
    atualizadoEm: row.atualizado_em || null,
  };
}
