import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  COLUNAS_KANBAN,
  FORMATOS_PADRAO,
  normalizarFormatos,
  montarTituloCard,
  validarPadraoCompleto,
  validarEntradaTarefa,
  validarTransicaoColuna,
  montarObsParaPeca,
  calcularEntregaKanbanMes,
  extrairDataIso,
  serializarTarefaKanban,
} from "../api/_kanban_regras.js";

test("migration 016_criar_kanban.sql define kanban_tarefas, kanban_eventos, índices e GRANTs", () => {
  const sqlText = fs.readFileSync(path.join(process.cwd(), "migrations/016_criar_kanban.sql"), "utf8");
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS kanban_tarefas/i);
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS kanban_eventos/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_tarefas/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_eventos/i);
});

test("COLUNAS_KANBAN tem as 6 colunas na ordem exata e formatos padrão aceitam extras da gestão", () => {
  assert.deepEqual(
    COLUNAS_KANBAN.map(c => c.id),
    ["a_fazer", "elaborando", "direcao_arte", "aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"]
  );
  assert.deepEqual(FORMATOS_PADRAO, ["Post", "Carrossel", "Reels", "Story", "TAG"]);
  assert.deepEqual(normalizarFormatos(["Outdoor", "post", "Folder"]), ["Post", "Carrossel", "Reels", "Story", "TAG", "Outdoor", "Folder"]);
});

test("montarTituloCard segue o padrão DATA - FORMATO - TÍTULO RESUMO para online e offline", () => {
  assert.equal(
    montarTituloCard({ dataPeca: "2026-06-13", formato: "TAG", tituloResumo: "Estamos contratando" }),
    "13/06 - TAG - ESTAMOS CONTRATANDO"
  );
  assert.equal(
    montarTituloCard({ dataPeca: "2026-12-05", formato: "Carrossel", tituloResumo: "Dicas de Natal" }),
    "05/12 - CARROSSEL - DICAS DE NATAL"
  );
});

test("validarPadraoCompleto exige todos os campos obrigatórios de Online (incluindo páginas) e Offline", () => {
  // Online incompleto
  const onInc = validarPadraoCompleto({
    tipoMidia: "online",
    dataPeca: "2026-12-10",
    formato: "Carrossel",
    tituloResumo: "Promoção",
    conteudo: { ideia: "Divulgar", paginas: [{ pagina: 1, texto: "Capa" }, { pagina: 2, texto: "" }], fotoSugestao: "https://...", legenda: "" },
  });
  assert.equal(onInc.ok, false);
  assert.ok(onInc.faltantes.some(f => /páginas/i.test(f)));
  assert.ok(onInc.faltantes.some(f => /Legenda/i.test(f)));

  // Online completo
  const onOk = validarPadraoCompleto({
    tipoMidia: "online",
    dataPeca: "2026-12-10",
    formato: "Carrossel",
    tituloResumo: "Promoção",
    conteudo: {
      ideia: "Divulgar oferta de natal",
      paginas: [{ pagina: 1, texto: "Capa" }, { pagina: 2, texto: "Benefícios" }],
      fotoSugestao: "Pasta autorizada do cliente no Drive",
      legenda: "Aproveite até sexta! Clique no link da bio.",
    },
  });
  assert.equal(onOk.ok, true);

  // Offline incompleto
  const offInc = validarPadraoCompleto({
    tipoMidia: "offline",
    dataPeca: "2026-12-12",
    formato: "TAG",
    tituloResumo: "Panfleto loja",
    conteudo: { ideia: "Panfleto", objetivo: "Aumentar visitas", localAplicacao: "", publicoAlvo: "Bairro", formatosMedidas: "" },
  });
  assert.equal(offInc.ok, false);
  assert.equal(offInc.faltantes.length, 2);

  // Offline completo
  const offOk = validarPadraoCompleto({
    tipoMidia: "offline",
    dataPeca: "2026-12-12",
    formato: "TAG",
    tituloResumo: "Panfleto loja",
    conteudo: {
      ideia: "Panfleto promocional",
      objetivo: "Atrair clientes",
      localAplicacao: "Balcão e arredores",
      publicoAlvo: "Moradores da região",
      formatosMedidas: "A5 frente e verso, 3mm sangria",
    },
  });
  assert.equal(offOk.ok, true);
});

test("validarTransicaoColuna aplica todas as travas das 6 colunas e fluxo automático", () => {
  const cardIncompleto = { coluna: "elaborando", tipoMidia: "online", diretorArteLogin: "", conteudo: {} };
  const r1 = validarTransicaoColuna(cardIncompleto, "direcao_arte");
  assert.equal(r1.ok, false);
  assert.equal(r1.code, "padrao_incompleto");

  const cardSemDa = {
    coluna: "elaborando",
    tipoMidia: "online",
    dataPeca: "2026-12-10",
    formato: "Post",
    tituloResumo: "Aviso",
    diretorArteLogin: "",
    conteudo: { ideia: "A", paginas: [{ pagina: 1, texto: "B" }], fotoSugestao: "C", legenda: "D" },
  };
  const r2 = validarTransicaoColuna(cardSemDa, "direcao_arte");
  assert.equal(r2.ok, false);
  assert.equal(r2.code, "sem_diretor_arte");

  const cardComDa = { ...cardSemDa, diretorArteLogin: "artur.da" };
  assert.equal(validarTransicaoColuna(cardComDa, "direcao_arte").ok, true);

  // Aprovação interna exige anexo
  const rSemAnexo = validarTransicaoColuna({ ...cardComDa, coluna: "direcao_arte" }, "aprovacao_interna", { temAnexo: false });
  assert.equal(rSemAnexo.ok, false);
  assert.equal(rSemAnexo.code, "sem_anexo");
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "direcao_arte" }, "aprovacao_interna", { temAnexo: true }).ok, true);

  // Coluna 5 e 6 são automáticas
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_interna" }, "aprovacao_cliente").ok, false);
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_interna" }, "aprovacao_cliente", { origemSistema: "aprovacao_interna" }).ok, true);
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_cliente" }, "aprovado_cliente").ok, false);
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_cliente" }, "aprovado_cliente", { origemSistema: "aprovacao_cliente" }).ok, true);

  // Recusa volta para Direção de arte exigindo motivo
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_cliente" }, "direcao_arte", { motivo: "" }).ok, false);
  assert.equal(validarTransicaoColuna({ ...cardComDa, coluna: "aprovacao_cliente" }, "direcao_arte", { motivo: "Ajustar cor da fonte" }).ok, true);
});

test("validarEntradaTarefa exige online/offline e cliente; montarObsParaPeca formata resumo", () => {
  assert.equal(validarEntradaTarefa({ clienteId: "c1" }, { mesPadrao: "2026-12" }).ok, false);
  const v = validarEntradaTarefa(
    {
      clienteId: "c1",
      tipoMidia: "online",
      dataPeca: "2026-12-15",
      formato: "Reels",
      tituloResumo: "Bastidores",
      conteudo: { ideia: "Mostrar equipe", paginas: [{ pagina: 1, texto: "Roteiro cena 1" }], fotoSugestao: "Vídeos gravados", legenda: "Veja como fazemos!" },
    },
    { mesPadrao: "2026-12" }
  );
  assert.equal(v.ok, true);
  assert.equal(v.dados.tituloCard, "15/12 - REELS - BASTIDORES");
  const obs = montarObsParaPeca(v.dados);
  assert.match(obs, /Ideia: Mostrar equipe/);
  assert.match(obs, /Legenda: Veja como fazemos!/);
});

test("calcularEntregaKanbanMes conta apenas peças ONLINE em aprovado_cliente no percentual da carteira", () => {
  const carteira = [
    { id: "c1", nome: "Alfa", conteudos: 8, motions: 2 },
    { id: "c2", nome: "Beta", conteudos: 10, motions: 0 },
  ];
  const tarefas = [
    { clienteId: "c1", tipoMidia: "online", coluna: "aprovado_cliente" },
    { clienteId: "c1", tipoMidia: "online", coluna: "aprovado_cliente" },
    { clienteId: "c1", tipoMidia: "offline", coluna: "aprovado_cliente" }, // offline NÃO entra no percentual
    { clienteId: "c1", tipoMidia: "online", coluna: "aprovacao_cliente" }, // ainda não aprovada pelo cliente
    { clienteId: "c2", tipoMidia: "online", coluna: "aprovado_cliente" },
  ];
  const res = calcularEntregaKanbanMes(tarefas, carteira);
  assert.equal(res.onlineEntregues, 3);
  assert.equal(res.offlineEntregues, 1);
  assert.equal(res.metaConteudos, 20);
  assert.equal(res.pctEntrega, 15);
  assert.equal(res.porCliente.c1.onlineEntregues, 2);
  assert.equal(res.porCliente.c1.offlineEntregues, 1);
});

test("extrairDataIso, serializarTarefaKanban e validarTransicaoColuna tratam objetos Date retornados pelo Postgres", () => {
  const dtPeca = new Date(2026, 11, 20); // como @neondatabase/serverless parseia coluna DATE (OID 1082)
  const dtPrazo = new Date("2026-12-19T00:00:00.000Z");

  assert.equal(extrairDataIso(dtPeca), "2026-12-20");
  assert.equal(extrairDataIso(dtPrazo), "2026-12-19");
  assert.equal(extrairDataIso("2026-12-25"), "2026-12-25");
  assert.equal(extrairDataIso(null), "");

  const rowPostgres = {
    id: "kb-date1",
    mes_producao: "2026-12",
    cliente_id: "c1",
    cliente_nome: "Alfa",
    coluna: "elaborando",
    tipo_midia: "online",
    data_peca: dtPeca,
    formato: "Post",
    titulo_resumo: "Natal",
    titulo_card: "20/12 - POST - NATAL",
    responsavel_login: "social1",
    responsavel_nome: "Maria",
    diretor_arte_login: "artur.da",
    diretor_arte_nome: "Artur",
    prazo: dtPrazo,
    conteudo: {
      ideia: "Post de Natal",
      paginas: [{ pagina: 1, texto: "Boas festas!" }],
      fotoSugestao: "Foto do Drive",
      legenda: "Feliz Natal! Saiba mais na bio.",
    },
  };

  const ser = serializarTarefaKanban(rowPostgres);
  assert.equal(ser.dataPeca, "2026-12-20");
  assert.equal(ser.prazo, "2026-12-19");
  assert.equal(ser.padrao.ok, true);
  assert.deepEqual(ser.padrao.faltantes, []);

  // Também funciona quando validarTransicaoColuna recebe a linha crua do Postgres (como em api/_kanban.js -> mover)
  const tr = validarTransicaoColuna(rowPostgres, "direcao_arte");
  assert.equal(tr.ok, true);
});
