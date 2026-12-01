// Cruzamento entre clientes ativos da carteira e contratos cadastrados no Administrativo (Task #8).
import { sql } from "./_lib.js";
import { hojeSP, diasEntre, somarDias, somarMeses } from "./_datas.js";
import { desativarAvisoPorChave } from "./_avisos.js";

const SUFIXOS_EMPRESA = new Set(["ltda", "me", "epp", "eireli", "sa", "cia", "sociedade", "anonima"]);

export function normalizarNomeEmpresa(nome) {
  const limpo = String(nome || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\bs\s*\/\s*a\b/g, " sa ")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
  if (!limpo) return "";
  const tokens = limpo.split(/\s+/).filter(Boolean);
  while (tokens.length > 1 && SUFIXOS_EMPRESA.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }
  return tokens.join(" ");
}

function statusContratoSimples(c, hoje) {
  if (c.status) return c.status;
  if (!c.dataFinal) return "vigente";
  const dias = diasEntre(hoje, c.dataFinal);
  if (dias < 0) {
    if (c.renovacaoAutomatica && c.prazoMeses > 0) return "renovado_automaticamente";
    return c.naoRenovar ? "vencido" : "pendente_renovacao";
  }
  const df = (ini, p) => (ini && p > 0 ? somarDias(somarMeses(ini, p), -1) : "");
  void df;
  return dias <= 60 ? (c.renovacaoAutomatica || c.naoRenovar ? "vencendo" : "pendente_renovacao") : "vigente";
}

export function cruzarCarteiraComContratos(clientes = [], contratos = [], hoje = hojeSP()) {
  const ativos = (Array.isArray(clientes) ? clientes : []).filter(
    c => c && !c.inativo && !c.retirado && String(c.nome || c.empresa || "").trim()
  );
  const contratosValidos = (Array.isArray(contratos) ? contratos : []).filter(
    c => c && statusContratoSimples(c, hoje) !== "vencido"
  );

  const idsComContrato = new Set();
  const nomesComContrato = new Set();
  for (const c of contratosValidos) {
    const cid = String(c.clienteId || "").trim();
    if (cid) idsComContrato.add(cid);
    const norm = normalizarNomeEmpresa(c.contraparte);
    if (norm) nomesComContrato.add(norm);
  }

  const faltantes = [];
  for (const cli of ativos) {
    const cid = String(cli.id || "").trim();
    const nome = String(cli.nome || cli.empresa || "").trim();
    const norm = normalizarNomeEmpresa(nome);
    const temPorId = cid && idsComContrato.has(cid);
    const temPorNome = norm && nomesComContrato.has(norm);
    if (!temPorId && !temPorNome) {
      faltantes.push({
        id: cid,
        nome,
        atendimento: String(cli.atendimento || "").trim(),
      });
    }
  }

  faltantes.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return {
    totalCarteira: ativos.length,
    totalFaltantes: faltantes.length,
    faltantes,
  };
}

export async function atualizarAvisoContratosFaltantes({
  db = sql,
  listarClientes,
  listarContratos,
  hoje = hojeSP(),
  desativarAviso = desativarAvisoPorChave,
} = {}) {
  const [clientes, contratos] = await Promise.all([listarClientes(), listarContratos()]);
  const res = cruzarCarteiraComContratos(clientes, contratos, hoje);
  if (res.totalFaltantes === 0) {
    await desativarAviso("contratos_faltantes:", { db, prefixo: true });
  }
  return res;
}
