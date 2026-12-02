import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  TIPOS_PROPOSTA,
  STATUS_PROPOSTA,
  idPropostaValido,
  parseValorProposta,
  validarPropostaInput,
  calcularKpisPropostas,
} = await import("../api/_propostas_regras.js");
const { criarRotasPropostas } = await import("../api/_propostas.js");

test("migration 014_criar_propostas.sql contém tabela propostas_registro, índices e GRANTs", () => {
  const sqlText = fs.readFileSync(path.join(process.cwd(), "migrations/014_criar_propostas.sql"), "utf8");
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS propostas_registro/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE propostas_registro/i);
});

test("tipos, status, id e parseValorProposta validam entradas comerciais", () => {
  assert.deepEqual(TIPOS_PROPOSTA.map(t => t.id), ["contrato", "job_extra", "sebraetec"]);
  assert.deepEqual(STATUS_PROPOSTA.map(s => s.id), ["enviada", "aceita", "recusada"]);
  assert.equal(idPropostaValido("pr-abc123"), true);
  assert.equal(idPropostaValido("invalido"), false);
  assert.equal(parseValorProposta("R$ 3.500,50"), 3500.5);
  assert.equal(parseValorProposta(1200), 1200);
});

test("validarPropostaInput valida tipo, clienteNome, valor, dataEnvio e status", () => {
  assert.equal(validarPropostaInput({}, { hoje: "2026-12-01" }).ok, false);
  assert.equal(validarPropostaInput({ tipo: "outro", clienteNome: "A", valor: 100 }, { hoje: "2026-12-01" }).ok, false);
  assert.equal(validarPropostaInput({ tipo: "contrato", clienteNome: "A", valor: -10 }, { hoje: "2026-12-01" }).ok, false);

  const ok = validarPropostaInput(
    {
      tipo: "sebraetec",
      clienteNome: "Padaria Central",
      valor: "4.200,00",
      dataEnvio: "2026-12-01",
      status: "aceita",
    },
    { hoje: "2026-12-01" }
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.tipo, "sebraetec");
  assert.equal(ok.dados.valor, 4200);
  assert.equal(ok.dados.status, "aceita");
});

test("calcularKpisPropostas consolida quantidades, valores e taxa de conversão", () => {
  const k = calcularKpisPropostas([
    { status: "enviada", valor: 3000 },
    { status: "aceita", valor: 5000 },
    { status: "aceita", valor: 2500 },
    { status: "recusada", valor: 1500 },
    { status: "aceita", valor: 9999, excluido: true },
  ]);
  assert.equal(k.total, 4);
  assert.equal(k.enviadas, 1);
  assert.equal(k.aceitas, 2);
  assert.equal(k.recusadas, 1);
  assert.equal(k.valorEnviadas, 3000);
  assert.equal(k.valorAceitas, 7500);
  assert.equal(k.valorRecusadas, 1500);
  assert.equal(k.taxaConversao, 67);
});

function criarDbPropostasMock() {
  const rows = new Map();
  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (/FROM propostas_registro WHERE id =/i.test(q)) {
      const r = rows.get(values[0]);
      return r && !r.excluido ? [r] : [];
    }
    if (/FROM propostas_registro WHERE NOT excluido/i.test(q)) {
      return [...rows.values()].filter(r => !r.excluido);
    }
    if (/INSERT INTO propostas_registro/i.test(q)) {
      const [id, tipo, cliente_id, cliente_nome, valor, data_envio, status, origem_doc_id, responsavel_login, responsavel_nome, obs, decisao_em, criado_por_login, criado_por_nome] = values;
      const row = {
        id, tipo, cliente_id, cliente_nome, valor, data_envio, status, origem_doc_id, onboarding_id: "",
        responsavel_login, responsavel_nome, obs, decisao_em, criado_por_login, criado_por_nome,
        criado_em: "2026-12-01T16:00:00Z", atualizado_em: "2026-12-01T16:00:00Z", excluido: false,
      };
      rows.set(id, row);
      return [row];
    }
    if (/UPDATE propostas_registro SET status =/i.test(q)) {
      const [status, decisao_em, , , id] = values;
      const r = rows.get(id);
      if (!r || r.excluido) return [];
      r.status = status;
      r.decisao_em = decisao_em;
      return [r];
    }
    if (/UPDATE propostas_registro SET excluido = true/i.test(q)) {
      const [, , id] = values;
      const r = rows.get(id);
      if (!r || r.excluido) return [];
      r.excluido = true;
      return [r];
    }
    return [];
  };
  return { db, rows };
}

function criarResMock() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("rotas de api/_propostas.js criam, atualizam status, abrem onboarding automático e bloqueiam perfil sem acesso", async () => {
  const mock = criarDbPropostasMock();
  const aberturas = [];
  const rotas = criarRotasPropostas({
    db: mock.db,
    listarClientes: async () => [{ id: "c1", nome: "Cliente Alfa", atendimento: "ANA" }],
    registrarAuditoria: async () => {},
    hojeFn: () => "2026-12-01",
    abrirOnboarding: async (p) => {
      if (p.tipo !== "contrato" || p.status !== "aceita") return { criado: false, onboardingId: "" };
      if (p.onboarding_id) return { criado: false, onboardingId: p.onboarding_id };
      const oid = `onb-${p.id}`;
      p.onboarding_id = oid;
      aberturas.push(oid);
      return { criado: true, onboardingId: oid };
    },
  });

  const uAtend = { login: "ana", nome: "Ana", funcao: "atendimento", abas: ["prop"] };
  const uDa = { login: "da", nome: "Designer", funcao: "diretor_arte", abas: ["agenda"] };

  const rNeg = criarResMock();
  await rotas.inicio(uDa, { method: "GET", query: {} }, rNeg);
  assert.equal(rNeg.statusCode, 403);

  const rCriar = criarResMock();
  await rotas.salvar(uAtend, {
    method: "POST",
    body: { tipo: "contrato", clienteNome: "Lead Novo", valor: 3500, dataEnvio: "2026-12-01" },
  }, rCriar);
  assert.equal(rCriar.statusCode, 200);
  const id = rCriar.body.proposta.id;
  assert.equal(rCriar.body.proposta.status, "enviada");
  assert.equal(rCriar.body.onboardingCriado, false);

  const rStatus = criarResMock();
  await rotas.status(uAtend, { method: "POST", body: { id, status: "aceita" } }, rStatus);
  assert.equal(rStatus.statusCode, 200);
  assert.equal(rStatus.body.proposta.status, "aceita");
  assert.equal(rStatus.body.onboardingCriado, true);
  assert.equal(rStatus.body.proposta.onboardingId, `onb-${id}`);
  assert.ok(rStatus.body.proposta.decisaoEm);

  // Job extra aceita NÃO abre onboarding automático
  const rJob = criarResMock();
  await rotas.salvar(uAtend, {
    method: "POST",
    body: { tipo: "job_extra", clienteNome: "Cliente Alfa", valor: 900, dataEnvio: "2026-12-01", status: "aceita" },
  }, rJob);
  assert.equal(rJob.statusCode, 200);
  assert.equal(rJob.body.onboardingCriado, false);
  assert.equal(aberturas.length, 1);

  const rIni = criarResMock();
  await rotas.inicio(uAtend, { method: "GET", query: {} }, rIni);
  assert.equal(rIni.statusCode, 200);
  assert.equal(rIni.body.kpis.aceitas, 2);
  assert.equal(rIni.body.kpis.valorAceitas, 4400);

  const rExc = criarResMock();
  await rotas.excluir(uAtend, { method: "POST", body: { id } }, rExc);
  assert.equal(rExc.statusCode, 200);
});
