process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import {
  fimDoMesYm,
  diaIsoSP,
  consolidarFinanceiroPeriodo,
  calcularDesempenhoPessoalKanban,
  calcularRelatorioConsolidado,
} from "../api/_fin_relatorios.js";
import { pdfRelatorioConsolidado } from "../api/_finpdf_relatorios.js";
import { rotas as finRotas } from "../api/_fin.js";

function criarResMock() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    endedBody: undefined,
    setHeader(k, v) { headers[String(k).toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end(b) { this.endedBody = b; return this; },
  };
}

test("fimDoMesYm e diaIsoSP tratam fim de mês (incluindo bissexto) e fuso de São Paulo", () => {
  assert.equal(fimDoMesYm("2026-12"), "2026-12-31");
  assert.equal(fimDoMesYm("2026-02"), "2026-02-28");
  assert.equal(fimDoMesYm("2028-02"), "2028-02-29");
  assert.equal(fimDoMesYm("invalido"), "");
  assert.equal(diaIsoSP("2026-12-10"), "2026-12-10");
  assert.equal(diaIsoSP("2026-12-11T01:30:00.000Z"), "2026-12-10");
});

test("consolidarFinanceiroPeriodo calcula margem, peso de pessoal e caixa líquido realizado", () => {
  const dashboard = {
    periodo: { periodo: "mes", de: "2026-12", ate: "2026-12", label: "dez/2026", anterior: { de: "2026-11", ate: "2026-11", label: "nov/2026" } },
    totais: { receitas: 50000, despesas: 30000, resultado: 20000, quantidade: 10 },
    anteriorTotais: { receitas: 40000, despesas: 28000, resultado: 12000, quantidade: 9 },
    variacao: { receitas: 25, despesas: 7.14, resultado: 66.67 },
    meses: [{ mes: "2026-12", label: "dez/2026", receitas: 50000, despesas: 30000, resultado: 20000, quantidade: 10 }],
    despesasPorCategoria: [
      { nome: "Salários", valor: 18000 },
      { nome: "Software", valor: 12000 },
    ],
    receitasPorCategoria: [{ nome: "Fee mensal", valor: 50000 }],
    receitaPorCliente: [{ nome: "Clínica Vida", valor: 15000 }],
    inadimplencia: { valor: 3500, quantidade: 2 },
    recebido: 42000,
    pago: 26000,
  };
  const fluxo = {
    totais: { entradas: 42000, saidas: 26000, prevEntradas: 8000, prevSaidas: 4000, saldoFinal: 66000, saldoFinalPrevisto: 70000 },
  };

  const f = consolidarFinanceiroPeriodo({ dashboard, fluxo });
  assert.equal(f.totais.margemPct, 40);
  assert.equal(f.totais.despesasPessoal, 18000);
  assert.equal(f.totais.pesoPessoalPct, 60);
  assert.equal(f.totais.emAbertoReceber, 8000);
  assert.equal(f.totais.emAbertoPagar, 4000);
  assert.equal(f.caixa.saldoLiquido, 16000);
  assert.equal(f.meses[0].margemPct, 40);
});

test("calcularDesempenhoPessoalKanban mede entregas, recusas, prazos, deduplicação e filtro por papel", () => {
  const pessoas = [
    { id: "p1", nome: "Lucas Arte", cargo: "Diretor de Arte", tipo: "PJ", entrada: "2025-01-10" },
    { id: "p2", nome: "Ana Social", cargo: "Social Media", tipo: "CLT", entrada: "2024-06-01" },
  ];
  const usuarios = [
    { login: "lucas.da", nome: "Lucas Arte", funcao: "diretor_arte", pessoa_id: "p1", ativo: true },
    { login: "ana.sm", nome: "Ana Social", funcao: "social", pessoa_id: "p2", ativo: true },
  ];
  const tarefas = [
    // T1: Entregue no prazo de 1ª (SM = Ana, DA = Lucas)
    {
      id: "t1", mes_producao: "2026-12", coluna: "aprovado_cliente", tipo_midia: "online",
      responsavel_login: "ana.sm", diretor_arte_login: "lucas.da",
      prazo: "2026-12-08", aprovado_cliente_em: "2026-12-07T18:00:00Z",
      total_recusas_internas: 0, total_recusas_cliente: 0, excluido: false,
    },
    // T2: Entregue offline com atraso e 2 recusas (1 interna + 1 cliente) — mesma pessoa como Resp e DA (não duplicar!)
    {
      id: "t2", mes_producao: "2026-12", coluna: "aprovado_cliente", tipo_midia: "offline",
      responsavel_login: "lucas.da", diretor_arte_login: "lucas.da",
      prazo: "2026-12-05", aprovado_cliente_em: "2026-12-07T18:00:00Z",
      total_recusas_internas: 1, total_recusas_cliente: 1, excluido: false,
    },
    // T3: Aberta atrasada hoje (hoje = 2026-12-09), com 1 recusa interna
    {
      id: "t3", mes_producao: "2026-12", coluna: "direcao_arte", tipo_midia: "online",
      responsavel_login: "ana.sm", diretor_arte_login: "lucas.da",
      prazo: "2026-12-08", aprovado_cliente_em: null,
      total_recusas_internas: 1, total_recusas_cliente: 0, excluido: false,
    },
    // T4: Aberta sem prazo e fora do filtro? Não, dezembro mesmo
    {
      id: "t4", mes_producao: "2026-12", coluna: "a_fazer", tipo_midia: "online",
      responsavel_login: "", diretor_arte_login: "",
      prazo: null, total_recusas_internas: 0, total_recusas_cliente: 0, excluido: false,
    },
    // T5: Outro mês (novembro) — deve ser ignorada
    {
      id: "t5", mes_producao: "2026-11", coluna: "aprovado_cliente", tipo_midia: "online",
      responsavel_login: "ana.sm", diretor_arte_login: "lucas.da",
      prazo: "2026-11-10", aprovado_cliente_em: "2026-11-09T15:00:00Z",
      total_recusas_internas: 0, total_recusas_cliente: 0, excluido: false,
    },
  ];

  const rTodos = calcularDesempenhoPessoalKanban({
    tarefas, pessoas, usuarios, compDe: "2026-12", compAte: "2026-12", hoje: "2026-12-09", papel: "todos",
  });

  // Resumo da equipe (tarefas únicas em dez/2026: t1, t2, t3, t4)
  assert.equal(rTodos.resumo.totalTarefas, 4);
  assert.equal(rTodos.resumo.entregues, 2);
  assert.equal(rTodos.resumo.entreguesOnline, 1);
  assert.equal(rTodos.resumo.entreguesOffline, 1);
  assert.equal(rTodos.resumo.emAndamento, 2);
  assert.equal(rTodos.resumo.recusasInternas, 2);
  assert.equal(rTodos.resumo.recusasCliente, 1);
  assert.equal(rTodos.resumo.totalRecusas, 3);
  assert.equal(rTodos.resumo.aprovadasPrimeira, 1);
  assert.equal(rTodos.resumo.taxaPrimeiraPct, 50);
  assert.equal(rTodos.resumo.noPrazo, 1);
  assert.equal(rTodos.resumo.entreguesAtraso, 1);
  assert.equal(rTodos.resumo.abertasAtraso, 1);
  assert.equal(rTodos.resumo.totalAtraso, 2);
  assert.equal(rTodos.resumo.semPrazo, 1);
  assert.equal(rTodos.resumo.pontualidadePct, 33.3);
  assert.equal(rTodos.semResponsavel, 1);

  // Lucas: atuou em t1, t2 (deduplicada!), t3 => 3 tarefas (não 4!)
  const lucas = rTodos.porPessoa.find(x => x.login === "lucas.da");
  assert.equal(lucas.modelo, "PJ");
  assert.equal(lucas.papelTexto, "Resp. e DA");
  assert.equal(lucas.totalTarefas, 3);
  assert.equal(lucas.entregues, 2);
  assert.equal(lucas.recusasInternas, 2);
  assert.equal(lucas.recusasCliente, 1);
  assert.equal(lucas.taxaPrimeiraPct, 50);
  assert.equal(lucas.noPrazo, 1);
  assert.equal(lucas.totalAtraso, 2);

  // Ana: atuou em t1 e t3 => 2 tarefas
  const ana = rTodos.porPessoa.find(x => x.login === "ana.sm");
  assert.equal(ana.modelo, "CLT");
  assert.equal(ana.papelTexto, "Responsável");
  assert.equal(ana.totalTarefas, 2);
  assert.equal(ana.entregues, 1);
  assert.equal(ana.taxaPrimeiraPct, 100);

  // Filtro por papel: diretor_arte traz apenas Lucas
  const rDa = calcularDesempenhoPessoalKanban({
    tarefas, pessoas, usuarios, compDe: "2026-12", compAte: "2026-12", hoje: "2026-12-09", papel: "diretor_arte",
  });
  assert.deepEqual(rDa.porPessoa.map(x => x.login), ["lucas.da"]);
});

test("calcularRelatorioConsolidado, PDF consolidado e trava de permissão em fin/relatorios", async () => {
  // Perfis não-gestão recebem 403
  for (const funcao of ["atendimento", "coordenador", "social", "diretor_arte"]) {
    const res = criarResMock();
    await finRotas.relatorios({ login: "u", funcao }, { query: {} }, res);
    assert.equal(res.statusCode, 403, `${funcao} não pode acessar fin/relatorios`);
  }

  // Fallback gracioso quando tabela kanban_tarefas não existe + geração de PDF válido
  const dados = await calcularRelatorioConsolidado(
    { periodo: "mes", ano: "2026", n: "12" },
    {
      hoje: "2026-12-09",
      calcularDashboard: async () => ({
        periodo: { periodo: "mes", de: "2026-12", ate: "2026-12", label: "dez/2026", anterior: { de: "2026-11", ate: "2026-11", label: "nov/2026" } },
        totais: { receitas: 10000, despesas: 6000, resultado: 4000, quantidade: 2 },
        anteriorTotais: { receitas: 9000, despesas: 6000, resultado: 3000, quantidade: 2 },
        variacao: { receitas: 11.1, despesas: 0, resultado: 33.3 },
        meses: [{ mes: "2026-12", label: "dez/2026", receitas: 10000, despesas: 6000, resultado: 4000, quantidade: 2 }],
        despesasPorCategoria: [{ nome: "Salários", valor: 6000 }],
        receitasPorCategoria: [{ nome: "Fee mensal", valor: 10000 }],
        receitaPorCliente: [{ nome: "Cliente A", valor: 10000 }],
        inadimplencia: { valor: 0, quantidade: 0 },
        recebido: 10000,
        pago: 6000,
      }),
      calcularFluxo: async () => ({ totais: { entradas: 10000, saidas: 6000, prevEntradas: 0, prevSaidas: 0, saldoFinal: 14000, saldoFinalPrevisto: 14000 } }),
      listarPessoal: async () => [],
      db: async (strings) => {
        const q = strings.join(" ");
        if (q.includes("kanban_tarefas")) {
          const e = new Error('relation "kanban_tarefas" does not exist');
          e.code = "42P01";
          throw e;
        }
        return [];
      },
    }
  );
  assert.equal(dados.kanbanDisponivel, false);
  assert.equal(dados.pessoal.temDadosNoPeriodo, false);
  assert.equal(dados.financeiro.totais.margemPct, 40);

  const buf = await pdfRelatorioConsolidado(dados, { login: "gestao", nome: "Gestão Quinze" });
  assert.ok(Buffer.isBuffer(buf) && buf.length > 400);
  assert.equal(buf.subarray(0, 8).toString("latin1"), "%PDF-1.4");
});
