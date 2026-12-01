// Regras puras de Pessoal e Férias (Tasks #11 e #14).
import { hojeSP, somarDias, somarMeses, diasEntre } from "./_datas.js";

export const MODELOS_CONTRATACAO = ["CLT", "PJ", "Estágio", "Freelancer"];

export function normalizarModeloContratacao(tipo) {
  const limpo = String(tipo || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (limpo === "clt") return "CLT";
  if (limpo === "pj") return "PJ";
  if (limpo === "estagio") return "Estágio";
  if (limpo === "freelancer" || limpo === "freela") return "Freelancer";
  return "";
}

export function pessoaAtiva(p, hoje = hojeSP()) {
  if (!p) return false;
  return !p.saida || String(p.saida) >= hoje;
}

export function validarVinculoPessoaUsuario(pessoaId, pessoasMap, ativoSolicitado = true, hoje = hojeSP()) {
  const pid = String(pessoaId || "").trim();
  if (!pid) return { ok: true, pessoaId: null, pessoa: null };
  const pessoa = pessoasMap instanceof Map ? pessoasMap.get(pid) : pessoasMap?.[pid];
  if (!pessoa) {
    return { ok: false, error: "Pessoa selecionada não encontrada no cadastro de Pessoal." };
  }
  if (!pessoaAtiva(pessoa, hoje) && ativoSolicitado !== false) {
    return { ok: false, error: `${pessoa.nome || "Esta pessoa"} já possui saída registrada em Pessoal e não pode ficar ativa.` };
  }
  return { ok: true, pessoaId: pid, pessoa };
}

// ---------- 13º salário (só CLT) ----------
// Conta o mês em que a pessoa trabalhou 15 dias ou mais no ano. Valor = salário / 12 x meses.
export function decimoTerceiro(p, ano) {
  if (p?.tipo !== "CLT") return { aplica: false };
  const ini = p.entrada || `${ano}-01-01`;
  const fim = p.saida || `${ano}-12-31`;
  let meses = 0;
  for (let m = 1; m <= 12; m++) {
    const a = `${ano}-${String(m).padStart(2, "0")}-01`;
    const b = somarDias(somarMeses(a, 1), -1);
    const de = ini > a ? ini : a;
    const ate = fim < b ? fim : b;
    if (de <= ate && diasEntre(de, ate) + 1 >= 15) meses++;
  }
  const salario = Number(p.salario) || 0;
  const valor = Math.round((salario / 12) * meses * 100) / 100;
  const p1 = Math.round((valor / 2) * 100) / 100;
  return {
    aplica: true,
    ano,
    meses,
    valor,
    parcela1: p1,
    parcela2: Math.round((valor - p1) * 100) / 100,
    vencimento1: `${ano}-11-30`,
    vencimento2: `${ano}-12-20`,
  };
}

// ---------- Projeção de férias (CLT) ----------
export function calcularProjecaoFeriasClt(pessoas = [], ferias = [], hoje = hojeSP()) {
  const ativasClt = (Array.isArray(pessoas) ? pessoas : [])
    .filter(p => p && p.tipo === "CLT" && p.entrada && pessoaAtiva(p, hoje));

  const diasPorPessoa = new Map();
  for (const f of Array.isArray(ferias) ? ferias : []) {
    if (!f || !f.pessoaId || !f.inicio || !f.fim || f.fim < f.inicio) continue;
    const d = diasEntre(f.inicio, f.fim) + 1;
    diasPorPessoa.set(f.pessoaId, (diasPorPessoa.get(f.pessoaId) || 0) + d);
  }

  const PRIORIDADE = { vencida: 0, atencao: 1, disponivel: 2, em_aquisicao: 3 };
  const out = [];

  for (const p of ativasClt) {
    let saldoGozado = diasPorPessoa.get(p.id) || 0;
    let ciclo = 0;
    let aqInicio = p.entrada;
    let aqFim = somarDias(somarMeses(p.entrada, 12), -1);

    // Avança ciclos aquisitivos já quitados (>= 30 dias gozados no ciclo)
    while (aqFim < hoje && saldoGozado >= 30 && ciclo < 50) {
      saldoGozado -= 30;
      ciclo += 1;
      aqInicio = somarMeses(p.entrada, ciclo * 12);
      aqFim = somarDias(somarMeses(p.entrada, (ciclo + 1) * 12), -1);
    }

    const prazoLimite = somarDias(somarMeses(p.entrada, (ciclo + 2) * 12), -1);
    const adquirido = aqFim < hoje;
    const diasGozados = Math.min(30, saldoGozado);
    const diasRestantes = adquirido ? Math.max(0, 30 - diasGozados) : 0;
    const diasAteLimite = diasEntre(hoje, prazoLimite);

    let status = "em_aquisicao";
    if (adquirido) {
      if (hoje > prazoLimite) status = "vencida";
      else if (diasAteLimite <= 60) status = "atencao";
      else status = "disponivel";
    }

    out.push({
      pessoaId: p.id,
      nome: p.nome,
      entrada: p.entrada,
      aquisitivoInicio: aqInicio,
      aquisitivoFim: aqFim,
      prazoLimite,
      adquirido,
      diasGozados,
      diasRestantes,
      diasAteLimite,
      status,
    });
  }

  out.sort((a, b) =>
    (PRIORIDADE[a.status] ?? 9) - (PRIORIDADE[b.status] ?? 9) ||
    a.prazoLimite.localeCompare(b.prazoLimite) ||
    String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR")
  );
  return out;
}
