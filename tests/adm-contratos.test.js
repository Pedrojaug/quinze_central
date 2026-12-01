import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const { normalizarNomeEmpresa, cruzarCarteiraComContratos, atualizarAvisoContratosFaltantes } = await import("../api/_adm_contratos.js");

test("normalizarNomeEmpresa remove acentos, pontuação e sufixos societários", () => {
  assert.equal(normalizarNomeEmpresa("Padaria Pão Quente LTDA."), "padaria pao quente");
  assert.equal(normalizarNomeEmpresa("Clínica Sorriso S/A"), "clinica sorriso");
  assert.equal(normalizarNomeEmpresa("Tech & Inovação - ME"), "tech inovacao");
  assert.equal(normalizarNomeEmpresa("Empresa Alpha EIRELI"), "empresa alpha");
});

test("cruzarCarteiraComContratos casa por clienteId e fallback por nome normalizado", () => {
  const clientes = [
    { id: "c1", nome: "Padaria Pão Quente LTDA", atendimento: "Ana" },
    { id: "c2", nome: "Café Central", atendimento: "Bruno" },
    { id: "c3", nome: "Loja Sem Contrato", atendimento: "Carla" },
    { id: "c4", nome: "Cliente Inativo", inativo: true },
    { id: "c5", nome: "Contrato Vencido", atendimento: "Ana" },
  ];
  const contratos = [
    { id: "ct1", clienteId: "c2", contraparte: "Razão Diferente", dataFinal: "2027-01-01", prazoMeses: 12 },
    { id: "ct2", clienteId: "", contraparte: "Padaria Pao Quente", dataFinal: "2027-06-01", prazoMeses: 12 },
    { id: "ct3", clienteId: "c5", contraparte: "Contrato Vencido", dataFinal: "2026-01-01", naoRenovar: true, prazoMeses: 12 },
  ];

  const r = cruzarCarteiraComContratos(clientes, contratos, "2026-11-30");
  assert.equal(r.totalCarteira, 4);
  assert.equal(r.totalFaltantes, 2);
  assert.deepEqual(r.faltantes.map(f => f.id), ["c5", "c3"]);
});

test("atualizarAvisoContratosFaltantes encerra aviso ativo quando faltantes zera", async () => {
  let desativou = "";
  const r = await atualizarAvisoContratosFaltantes({
    db: {},
    listarClientes: async () => [{ id: "c1", nome: "Cliente A" }],
    listarContratos: async () => [{ id: "ct1", clienteId: "c1", contraparte: "Cliente A", dataFinal: "2027-01-01", prazoMeses: 12 }],
    hoje: "2026-11-30",
    desativarAviso: async (chave) => { desativou = chave; return { ok: true, count: 1 }; },
  });
  assert.equal(r.totalFaltantes, 0);
  assert.equal(desativou, "contratos_faltantes:");
});
