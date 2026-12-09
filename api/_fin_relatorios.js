// Task #19: Relatórios financeiros e de pessoal (06 Financeiro, exclusivo Mestre e Gestão).
// Funções puras de consolidação (financeiro + desempenho por pessoa no Kanban) + agregador de rota.
import { sql } from "./_lib.js";
import { listar, auditar } from "./_mdados.js";
import { hojeSP, somarMeses, somarDias } from "./_datas.js";
import { PERFIS, perfilDe } from "./_modules.js";
import { pessoaAtiva } from "./_adm_pessoal.js";

const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
const r1 = v => Math.round((Number(v) || 0) * 10) / 10;
const fmtSP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export function fimDoMesYm(ym) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym || ""))) return "";
  return somarDias(somarMeses(`${ym}-01`, 1), -1);
}

export function diaIsoSP(val) {
  if (!val) return "";
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return val.trim();
  const dt = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(dt.getTime())) return "";
  return fmtSP.format(dt);
}

function ehCategoriaPessoal(nome) {
  return /sal[áa]ri|folha|pessoal|equipe|pr[óo]-?labore|encargo|f[ée]rias|13[ºo]/i.test(String(nome || ""));
}

// Consolida números financeiros do período (competência + resumo de caixa realizado).
export function consolidarFinanceiroPeriodo({ dashboard, fluxo }) {
  const t = dashboard?.totais || { receitas: 0, despesas: 0, resultado: 0, quantidade: 0 };
  const ta = dashboard?.anteriorTotais || { receitas: 0, despesas: 0, resultado: 0, quantidade: 0 };
  const margemPct = t.receitas > 0 ? r1((t.resultado / t.receitas) * 100) : null;
  const despesasCat = Array.isArray(dashboard?.despesasPorCategoria) ? dashboard.despesasPorCategoria : [];
  const receitasCat = Array.isArray(dashboard?.receitasPorCategoria) ? dashboard.receitasPorCategoria : [];
  const topClientes = Array.isArray(dashboard?.receitaPorCliente) ? dashboard.receitaPorCliente : [];
  const despesasPessoal = r2(despesasCat.filter(c => ehCategoriaPessoal(c.nome)).reduce((s, c) => s + (Number(c.valor) || 0), 0));
  const pesoPessoalPct = t.despesas > 0 ? r1((despesasPessoal / t.despesas) * 100) : null;
  const recebido = r2(dashboard?.recebido || 0);
  const pago = r2(dashboard?.pago || 0);
  const meses = (dashboard?.meses || []).map(m => ({
    ...m,
    margemPct: m.receitas > 0 ? r1((m.resultado / m.receitas) * 100) : null,
  }));
  const tf = fluxo?.totais || { entradas: 0, saidas: 0, prevEntradas: 0, prevSaidas: 0, saldoFinal: 0, saldoFinalPrevisto: 0 };
  return {
    totais: {
      ...t,
      margemPct,
      recebido,
      pago,
      emAbertoReceber: r2(Math.max(0, t.receitas - recebido)),
      emAbertoPagar: r2(Math.max(0, t.despesas - pago)),
      despesasPessoal,
      pesoPessoalPct,
    },
    anteriorTotais: ta,
    variacao: dashboard?.variacao || { receitas: null, despesas: null, resultado: null },
    inadimplencia: dashboard?.inadimplencia || { valor: 0, quantidade: 0 },
    caixa: {
      entradas: r2(tf.entradas),
      saidas: r2(tf.saidas),
      saldoLiquido: r2((tf.entradas || 0) - (tf.saidas || 0)),
      prevEntradas: r2(tf.prevEntradas),
      prevSaidas: r2(tf.prevSaidas),
      saldoFinal: r2(tf.saldoFinal),
      saldoFinalPrevisto: r2(tf.saldoFinalPrevisto),
    },
    meses,
    despesasPorCategoria: despesasCat,
    receitasPorCategoria: receitasCat,
    receitaPorCliente: topClientes,
  };
}

function avaliarPrazoTarefa(t, hoje) {
  const prazo = diaIsoSP(t?.prazo);
  if (!prazo) return "sem_prazo";
  const entregue = t?.coluna === "aprovado_cliente";
  if (entregue) {
    const dtEntrega = diaIsoSP(t.aprovado_cliente_em || t.aprovadoClienteEm || t.aprovado_interno_em || t.atualizado_em) || hoje;
    return dtEntrega <= prazo ? "no_prazo" : "entregue_atraso";
  }
  return prazo < hoje ? "aberta_atraso" : "aberta_no_prazo";
}

function acumularMetricas(acc, t, estadoPrazo) {
  const entregue = t.coluna === "aprovado_cliente";
  const online = String(t.tipo_midia || t.tipoMidia || "online").toLowerCase() !== "offline";
  const recInt = Math.max(0, Number(t.total_recusas_internas ?? t.totalRecusasInternas) || 0);
  const recCli = Math.max(0, Number(t.total_recusas_cliente ?? t.totalRecusasCliente) || 0);
  acc.totalTarefas += 1;
  if (entregue) {
    acc.entregues += 1;
    if (online) acc.entreguesOnline += 1;
    else acc.entreguesOffline += 1;
    if (recInt + recCli === 0) acc.aprovadasPrimeira += 1;
  } else {
    acc.emAndamento += 1;
  }
  acc.recusasInternas += recInt;
  acc.recusasCliente += recCli;
  acc.totalRecusas += recInt + recCli;
  if (recInt + recCli > 0) acc.tarefasComRecusa += 1;
  if (estadoPrazo === "sem_prazo") acc.semPrazo += 1;
  else {
    acc.comPrazo += 1;
    if (estadoPrazo === "no_prazo") acc.noPrazo += 1;
    else if (estadoPrazo === "entregue_atraso") acc.entreguesAtraso += 1;
    else if (estadoPrazo === "aberta_atraso") acc.abertasAtraso += 1;
    else acc.abertasNoPrazo += 1;
  }
}

function fecharPercentuais(acc) {
  const totalAtraso = acc.entreguesAtraso + acc.abertasAtraso;
  const avaliaveis = acc.noPrazo + totalAtraso;
  return {
    ...acc,
    totalAtraso,
    taxaPrimeiraPct: acc.entregues > 0 ? r1((acc.aprovadasPrimeira / acc.entregues) * 100) : null,
    pontualidadePct: avaliaveis > 0 ? r1((acc.noPrazo / avaliaveis) * 100) : null,
  };
}

function novoAcumulador(base = {}) {
  return {
    ...base,
    totalTarefas: 0,
    entregues: 0,
    entreguesOnline: 0,
    entreguesOffline: 0,
    emAndamento: 0,
    recusasInternas: 0,
    recusasCliente: 0,
    totalRecusas: 0,
    tarefasComRecusa: 0,
    aprovadasPrimeira: 0,
    comPrazo: 0,
    semPrazo: 0,
    noPrazo: 0,
    entreguesAtraso: 0,
    abertasAtraso: 0,
    abertasNoPrazo: 0,
  };
}

// Calcula desempenho da equipe no Kanban (entregas, recusas e prazos) no período compDe..compAte.
export function calcularDesempenhoPessoalKanban({
  tarefas = [],
  pessoas = [],
  usuarios = [],
  compDe = "",
  compAte = "",
  hoje = hojeSP(),
  papel = "todos",
} = {}) {
  const filtroPapel = ["diretor_arte", "responsavel"].includes(papel) ? papel : "todos";
  const mapaPessoas = new Map((pessoas || []).filter(p => p && p.id).map(p => [String(p.id), p]));
  const mapaUsuarios = new Map();
  for (const u of usuarios || []) {
    const lg = String(u?.login || "").trim().toLowerCase();
    if (!lg) continue;
    const pes = u.pessoa_id ? mapaPessoas.get(String(u.pessoa_id)) : null;
    const pf = perfilDe(u);
    mapaUsuarios.set(lg, {
      login: u.login,
      nome: pes?.nome || u.nome || u.login,
      cargo: pes?.cargo || PERFIS[pf] || pf || "",
      funcao: PERFIS[pf] || pf || "",
      modelo: pes?.tipo || "",
      ativo: u.ativo !== false && (!pes || pessoaAtiva(pes, hoje)),
    });
  }

  const validas = (tarefas || []).filter(t => {
    if (!t || t.excluido) return false;
    const ym = String(t.mes_producao || t.mesProducao || "");
    if (compDe && ym && ym < compDe) return false;
    if (compAte && ym && ym > compAte) return false;
    return true;
  });

  const resumo = novoAcumulador();
  const mesesSet = new Set();
  const porLogin = new Map();
  let semResponsavel = 0;

  const obterPessoa = (loginBruto, nomeFallback) => {
    const key = String(loginBruto || "").trim().toLowerCase();
    if (!key) return null;
    if (!porLogin.has(key)) {
      const info = mapaUsuarios.get(key);
      porLogin.set(key, novoAcumulador({
        login: info?.login || String(loginBruto).trim(),
        nome: info?.nome || nomeFallback || String(loginBruto).trim(),
        cargo: info?.cargo || "",
        funcao: info?.funcao || "",
        modelo: info?.modelo || "",
        ativo: info ? info.ativo : true,
        comoResp: false,
        comoDa: false,
      }));
    }
    return porLogin.get(key);
  };

  for (const t of validas) {
    const ym = String(t.mes_producao || t.mesProducao || "");
    if (ym) mesesSet.add(ym);
    const estPrazo = avaliarPrazoTarefa(t, hoje);
    acumularMetricas(resumo, t, estPrazo);

    const respLg = String(t.responsavel_login || t.responsavelLogin || "").trim();
    const daLg = String(t.diretor_arte_login || t.diretorArteLogin || "").trim();
    const respNm = String(t.responsavel_nome || t.responsavelNome || "").trim();
    const daNm = String(t.diretor_arte_nome || t.diretorArteNome || "").trim();

    const alvos = new Map();
    if (filtroPapel !== "diretor_arte" && respLg) alvos.set(respLg.toLowerCase(), { login: respLg, nome: respNm, resp: true, da: false });
    if (filtroPapel !== "responsavel" && daLg) {
      const k = daLg.toLowerCase();
      if (alvos.has(k)) alvos.get(k).da = true;
      else alvos.set(k, { login: daLg, nome: daNm, resp: false, da: true });
    }
    if (!alvos.size) {
      if (!respLg && !daLg) semResponsavel += 1;
      continue;
    }
    for (const alvo of alvos.values()) {
      const pAcc = obterPessoa(alvo.login, alvo.nome);
      if (!pAcc) continue;
      if (alvo.resp) pAcc.comoResp = true;
      if (alvo.da) pAcc.comoDa = true;
      acumularMetricas(pAcc, t, estPrazo);
    }
  }

  const porPessoa = [...porLogin.values()]
    .map(p => {
      const papelTexto = p.comoResp && p.comoDa ? "Resp. e DA" : p.comoDa ? "Direção de arte" : "Responsável";
      return fecharPercentuais({ ...p, papelTexto });
    })
    .sort((a, b) => b.entregues - a.entregues || b.totalTarefas - a.totalTarefas || a.nome.localeCompare(b.nome, "pt-BR"));

  return {
    filtroPapel,
    temDadosNoPeriodo: validas.length > 0,
    mesesComDados: [...mesesSet].sort(),
    semResponsavel,
    resumo: fecharPercentuais(resumo),
    porPessoa,
  };
}

function ehTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?kanban_tarefas["']? does not exist/i.test(String(e?.message || ""));
}

// Monta o payload completo para a rota fin/relatorios e para a exportação PDF consolidada.
export async function calcularRelatorioConsolidado(q, {
  calcularDashboard,
  calcularFluxo,
  db = sql,
  listarPessoal = () => listar("administrativo", "pessoal"),
  hoje = hojeSP(),
} = {}) {
  const dashboard = await calcularDashboard(q);
  const p = dashboard.periodo;
  const deData = `${p.de}-01`;
  const ateData = fimDoMesYm(p.ate) || `${p.ate}-28`;
  const papel = ["diretor_arte", "responsavel"].includes(q?.papel) ? q.papel : "todos";

  const [fluxo, pessoas, usuarios, kanbanRes] = await Promise.all([
    calcularFluxo({ de: deData, ate: ateData, agrupar: "mes" }),
    listarPessoal().catch(() => []),
    db`SELECT login, nome, funcao, papel, pessoa_id, ativo FROM usuarios ORDER BY nome`.catch(() => []),
    db`
      SELECT id, mes_producao, cliente_id, cliente_nome, coluna, tipo_midia,
             responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
             prazo, total_recusas_internas, total_recusas_cliente,
             aprovado_interno_em, aprovado_cliente_em, atualizado_em, excluido
      FROM kanban_tarefas
      WHERE NOT excluido AND mes_producao >= ${p.de} AND mes_producao <= ${p.ate}
    `.then(rows => ({ disponivel: true, rows: rows || [] })).catch(e => {
      if (ehTabelaAusente(e)) return { disponivel: false, rows: [] };
      throw e;
    }),
  ]);

  const financeiro = consolidarFinanceiroPeriodo({ dashboard, fluxo });
  const pessoal = calcularDesempenhoPessoalKanban({
    tarefas: kanbanRes.rows,
    pessoas,
    usuarios,
    compDe: p.de,
    compAte: p.ate,
    hoje,
    papel,
  });

  return {
    periodo: p,
    hoje,
    kanbanDisponivel: kanbanRes.disponivel,
    financeiro,
    pessoal,
  };
}

export async function auditarRelatorio(u, acao, detalhe) {
  await auditar(u, "financeiro", acao, null, detalhe).catch(() => {});
}
