import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  SECOES_BRIEFING,
  IDS_SECOES_BRIEFING,
  calcularCompletudeBriefing,
  validarBriefingInput,
  resumirAlteracoesSecoes,
  normalizarSecoesIA,
} = await import("../api/_briefings_regras.js");
const { criarRotasBriefings, obterBriefingCliente } = await import("../api/_briefings.js");

test("migration 013_criar_briefings.sql contém tabelas briefings_clientes, briefings_versoes e GRANTs", () => {
  const sqlText = fs.readFileSync(path.join(process.cwd(), "migrations/013_criar_briefings.sql"), "utf8");
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS briefings_clientes/i);
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS briefings_versoes/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE briefings_clientes, briefings_versoes/i);
});

test("SECOES_BRIEFING possui as 9 seções fixas exigidas no plano", () => {
  assert.deepEqual(IDS_SECOES_BRIEFING, [
    "negocio",
    "publico",
    "tom_voz",
    "objetivos",
    "identidade_visual",
    "referencias",
    "o_que_evitar",
    "datas",
    "aprendizados",
  ]);
  assert.equal(SECOES_BRIEFING.length, 9);
});

test("validarBriefingInput exige clienteId e pelo menos uma seção preenchida", () => {
  assert.equal(validarBriefingInput({}).ok, false);
  assert.equal(validarBriefingInput({ clienteId: "c1", secoes: {} }).ok, false);

  const ok = validarBriefingInput({
    clienteId: "c1",
    clienteNome: "Cliente Alfa",
    secoes: { negocio: "Loja de cafés especiais", publico: "Jovens adultos" },
    resumoAlteracao: "Primeira versão",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.completude.preenchidas, 2);
  assert.equal(ok.dados.completude.status, "parcial");
});

test("calcularCompletudeBriefing e resumirAlteracoesSecoes funcionam corretamente", () => {
  const todas = Object.fromEntries(IDS_SECOES_BRIEFING.map(id => [id, "Conteúdo"]));
  const comp = calcularCompletudeBriefing(todas);
  assert.equal(comp.preenchidas, 9);
  assert.equal(comp.percentual, 100);
  assert.equal(comp.status, "completa");

  assert.equal(resumirAlteracoesSecoes({}, { negocio: "Café" }), "Criação inicial da ficha");
  assert.equal(
    resumirAlteracoesSecoes({ negocio: "Café" }, { negocio: "Café", tom_voz: "Leve" }),
    "Atualizou: Tom de voz"
  );
});

test("normalizarSecoesIA aceita aliases comuns e arrays", () => {
  const norm = normalizarSecoesIA({
    negocio: "Padaria artesanal",
    tomDeVoz: "Acolhedor",
    oQueEvitar: ["Gírias", "Preços sem contexto"],
    datasImportantes: "Dia do Pão",
  });
  assert.equal(norm.negocio, "Padaria artesanal");
  assert.equal(norm.tom_voz, "Acolhedor");
  assert.equal(norm.o_que_evitar, "Gírias\nPreços sem contexto");
  assert.equal(norm.datas, "Dia do Pão");
});

function criarDbBriefingsMock() {
  const fichas = new Map();
  const versoes = [];
  let seq = 1;

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (/FROM briefings_clientes WHERE cliente_id =/i.test(q)) {
      const f = fichas.get(values[0]);
      return f ? [f] : [];
    }
    if (/FROM briefings_clientes/i.test(q) && !/INSERT/i.test(q)) {
      return [...fichas.values()];
    }
    if (/FROM briefings_versoes WHERE cliente_id =/i.test(q)) {
      return versoes.filter(v => v.cliente_id === values[0]).slice().sort((a, b) => b.versao - a.versao);
    }
    if (/FROM docs/i.test(q)) {
      return [];
    }
    if (/INSERT INTO briefings_clientes/i.test(q)) {
      const [cid, cnome, secoesJson, versao, login, nome] = values;
      const existente = fichas.get(cid);
      const row = {
        cliente_id: cid,
        cliente_nome: cnome,
        secoes: JSON.parse(secoesJson),
        versao_atual: versao,
        atualizado_por_login: login,
        atualizado_por_nome: nome,
        criado_em: existente?.criado_em || "2026-12-01T15:00:00Z",
        atualizado_em: "2026-12-01T15:00:00Z",
      };
      fichas.set(cid, row);
      return [row];
    }
    if (/INSERT INTO briefings_versoes/i.test(q)) {
      const [cid, versao, secoesJson, resumo, login, nome] = values;
      versoes.push({
        id: seq++,
        cliente_id: cid,
        versao,
        secoes: JSON.parse(secoesJson),
        resumo_alteracao: resumo,
        criado_por_login: login,
        criado_por_nome: nome,
        criado_em: "2026-12-01T15:00:00Z",
      });
      return [];
    }
    return [];
  };
  return { db, fichas, versoes };
}

function criarResMock() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  return res;
}

test("rotas de api/_briefings.js salvam versões, bloqueiam edição de diretor_arte e estruturam com IA", async () => {
  const mock = criarDbBriefingsMock();
  const rotas = criarRotasBriefings({
    db: mock.db,
    listarClientes: async () => [{ id: "cli-1", nome: "Café Quinze", atendimento: "ANA", social: "BIA" }],
    registrarAuditoria: async () => {},
    iaAtiva: () => true,
    chamarIA: async () => ({ negocio: "Cafeteria artesanal", tomDeVoz: "Acolhedor" }),
  });

  const uAtend = { login: "ana", nome: "Ana", funcao: "atendimento", abas: ["briefings"] };
  const uDa = { login: "da", nome: "Designer", funcao: "diretor_arte", abas: ["briefings"] };

  // Diretor de arte só lê (403 ao salvar)
  const rNeg = criarResMock();
  await rotas.salvar(uDa, { method: "POST", body: { clienteId: "cli-1", secoes: { negocio: "Teste" } } }, rNeg);
  assert.equal(rNeg.statusCode, 403);

  // Salvar v1 e v2
  const r1 = criarResMock();
  await rotas.salvar(uAtend, { method: "POST", body: { clienteId: "cli-1", clienteNome: "Café Quinze", secoes: { negocio: "Cafeteria" } } }, r1);
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.body.versao, 1);

  const r2 = criarResMock();
  await rotas.salvar(uAtend, { method: "POST", body: { clienteId: "cli-1", clienteNome: "Café Quinze", secoes: { negocio: "Cafeteria", publico: "Jovens" } } }, r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.body.versao, 2);
  assert.equal(r2.body.resumoAlteracao, "Atualizou: Público");

  // Leitura retorna ficha atual, 2 versões e helper obterBriefingCliente funciona
  const rLer = criarResMock();
  await rotas.ler(uDa, { method: "GET", query: { clienteId: "cli-1" } }, rLer);
  assert.equal(rLer.statusCode, 200);
  assert.equal(rLer.body.podeEditar, false);
  assert.equal(rLer.body.versoes.length, 2);
  assert.equal(rLer.body.versoes[0].versao, 2);

  const fichaDireta = await obterBriefingCliente("cli-1", { db: mock.db });
  assert.equal(fichaDireta.versaoAtual, 2);
  assert.equal(fichaDireta.secoes.publico, "Jovens");

  // Estruturação com IA
  const rIa = criarResMock();
  await rotas.estruturar(uAtend, { method: "POST", body: { clienteNome: "Café Quinze", texto: "Cafeteria artesanal com tom acolhedor." } }, rIa);
  assert.equal(rIa.statusCode, 200);
  assert.equal(rIa.body.secoes.negocio, "Cafeteria artesanal");
  assert.equal(rIa.body.secoes.tom_voz, "Acolhedor");
});
