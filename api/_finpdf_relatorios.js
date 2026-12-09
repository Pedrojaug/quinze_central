// PDF executivo consolidado da aba Relatórios (Financeiro + Desempenho de Pessoal no Kanban).
// Reutiliza a engine nativa Documento de api/_finpdf.js sem dependências externas.
import { Documento, AZUL, brl, pct, mesBr, agoraBr } from "./_finpdf.js";

const pctSimples = v => (v == null ? "—" : `${String(Number(v).toFixed(1)).replace(".", ",")}%`);
const PAPEL_LBL = { todos: "Todos os papéis", diretor_arte: "Direção de arte", responsavel: "Responsável (Social / Atend.)" };

export async function pdfRelatorioConsolidado(d, u) {
  const p = d.periodo;
  const f = d.financeiro;
  const t = f.totais;
  const cx = f.caixa;
  const kp = d.pessoal;
  const kr = kp.resumo;

  const doc = new Documento("Relatório consolidado — Financeiro e Pessoal");
  doc.cabecalho([
    `Período: ${p.label} · Competência: ${mesBr(p.de)} a ${mesBr(p.ate)} (comparado com ${p.anterior.label})`,
    `Papel no Kanban: ${PAPEL_LBL[kp.filtroPapel] || PAPEL_LBL.todos} · Gerado em ${agoraBr()} por ${u.nome || u.login}`,
    "Combina resultados financeiros (competência e caixa) com o desempenho da equipe nas tarefas do Kanban.",
  ]);

  doc.secao("1. Resumo financeiro do período");
  doc.resumo([
    { rotulo: "Receitas (competência)", valor: brl(t.receitas), detalhe: `anterior ${brl(f.anteriorTotais.receitas)} · ${pct(f.variacao.receitas)}` },
    { rotulo: "Despesas (competência)", valor: brl(t.despesas), detalhe: `pessoal ${brl(t.despesasPessoal)} (${pctSimples(t.pesoPessoalPct)})` },
    { rotulo: "Resultado e margem", valor: brl(t.resultado), cor: t.resultado < 0 ? [0.75, 0.15, 0.1] : AZUL, detalhe: `margem ${pctSimples(t.margemPct)} · ${pct(f.variacao.resultado)}` },
    { rotulo: "Caixa líquido realizado", valor: brl(cx.saldoLiquido), detalhe: `inadimplência ${brl(f.inadimplencia.valor)} (${f.inadimplencia.quantidade})` },
  ]);

  doc.tabela(
    [
      { titulo: "Mês", largura: 1.8 },
      { titulo: "Receitas", largura: 2, alinhar: "direita" },
      { titulo: "Despesas", largura: 2, alinhar: "direita" },
      { titulo: "Resultado", largura: 2, alinhar: "direita" },
      { titulo: "Margem", largura: 1.4, alinhar: "direita" },
    ],
    f.meses.map(m => [m.label, brl(m.receitas), brl(m.despesas), brl(m.resultado), pctSimples(m.margemPct)]),
    ["Total", brl(t.receitas), brl(t.despesas), brl(t.resultado), pctSimples(t.margemPct)]
  );

  if (f.despesasPorCategoria.length) {
    doc.secao("Despesas por categoria");
    doc.tabela(
      [{ titulo: "Categoria", largura: 4 }, { titulo: "Valor", largura: 2, alinhar: "direita" }, { titulo: "%", largura: 1.2, alinhar: "direita" }],
      f.despesasPorCategoria.map(c => [c.nome, brl(c.valor), t.despesas ? pctSimples((c.valor / t.despesas) * 100) : "—"]),
      ["Total", brl(t.despesas), ""]
    );
  }

  doc.secao("2. Desempenho de pessoal nas tarefas do Kanban");
  doc.resumo([
    { rotulo: "Peças entregues", valor: String(kr.entregues), cor: AZUL, detalhe: `${kr.entreguesOnline} online · ${kr.entreguesOffline} offline · ${kr.emAndamento} em and.` },
    { rotulo: "Aprovação de 1ª", valor: pctSimples(kr.taxaPrimeiraPct), detalhe: `${kr.aprovadasPrimeira} de ${kr.entregues} entregues sem recusa` },
    { rotulo: "Total de recusas", valor: String(kr.totalRecusas), detalhe: `${kr.recusasInternas} internas · ${kr.recusasCliente} do cliente` },
    { rotulo: "Cumprimento de prazos", valor: pctSimples(kr.pontualidadePct), detalhe: `${kr.noPrazo} no prazo · ${kr.totalAtraso} com atraso` },
  ]);

  doc.tabela(
    [
      { titulo: "Pessoa", largura: 2.5 },
      { titulo: "Modelo / Papel", largura: 1.8 },
      { titulo: "Entreg.", largura: 1.0, alinhar: "direita" },
      { titulo: "And.", largura: 0.8, alinhar: "direita" },
      { titulo: "Rec. Int.", largura: 1.0, alinhar: "direita" },
      { titulo: "Rec. Cli.", largura: 1.0, alinhar: "direita" },
      { titulo: "1ª (%)", largura: 1.1, alinhar: "direita" },
      { titulo: "No prazo", largura: 1.1, alinhar: "direita" },
      { titulo: "Atraso", largura: 1.0, alinhar: "direita" },
      { titulo: "Prazo (%)", largura: 1.2, alinhar: "direita" },
    ],
    kp.porPessoa.map(x => [
      x.nome,
      [x.modelo, x.papelTexto].filter(Boolean).join(" · "),
      String(x.entregues),
      String(x.emAndamento),
      String(x.recusasInternas),
      String(x.recusasCliente),
      pctSimples(x.taxaPrimeiraPct),
      String(x.noPrazo),
      String(x.totalAtraso),
      pctSimples(x.pontualidadePct),
    ]),
    kp.porPessoa.length
      ? [
          "Equipe (tarefas únicas)",
          `${kr.totalTarefas} tarefa(s)`,
          String(kr.entregues),
          String(kr.emAndamento),
          String(kr.recusasInternas),
          String(kr.recusasCliente),
          pctSimples(kr.taxaPrimeiraPct),
          String(kr.noPrazo),
          String(kr.totalAtraso),
          pctSimples(kr.pontualidadePct),
        ]
      : null
  );

  if (!kp.temDadosNoPeriodo) {
    doc.nota("Nenhuma tarefa registrada no Kanban para os meses deste período.");
  } else {
    doc.nota("A linha totalizadora conta cada tarefa do Kanban uma única vez, mesmo quando há Responsável e Diretor de arte distintos.");
  }
  return doc.gerar();
}
