import test from "node:test";
import assert from "node:assert/strict";
import {
  MODELOS_CONTRATACAO,
  normalizarModeloContratacao,
  pessoaAtiva,
  decimoTerceiro,
  calcularProjecaoFeriasClt,
  validarVinculoPessoaUsuario,
} from "../api/_adm_pessoal.js";

test("normalizarModeloContratacao aceita CLT, PJ, Estágio e Freelancer", () => {
  assert.deepEqual(MODELOS_CONTRATACAO, ["CLT", "PJ", "Estágio", "Freelancer"]);
  assert.equal(normalizarModeloContratacao("clt"), "CLT");
  assert.equal(normalizarModeloContratacao("PJ"), "PJ");
  assert.equal(normalizarModeloContratacao("estagio"), "Estágio");
  assert.equal(normalizarModeloContratacao("Estágio"), "Estágio");
  assert.equal(normalizarModeloContratacao("freelancer"), "Freelancer");
  assert.equal(normalizarModeloContratacao("Freela"), "Freelancer");
  assert.equal(normalizarModeloContratacao("Outro"), "");
});

test("pessoaAtiva verifica data de saída em relação a hoje", () => {
  assert.equal(pessoaAtiva({ nome: "Ana" }, "2026-12-01"), true);
  assert.equal(pessoaAtiva({ nome: "Ana", saida: "2026-12-01" }, "2026-12-01"), true);
  assert.equal(pessoaAtiva({ nome: "Ana", saida: "2026-11-30" }, "2026-12-01"), false);
});

test("decimoTerceiro aplica apenas para CLT e ignora PJ, Estágio e Freelancer", () => {
  assert.equal(decimoTerceiro({ tipo: "PJ", salario: 5000 }, 2026).aplica, false);
  assert.equal(decimoTerceiro({ tipo: "Estágio", salario: 1500 }, 2026).aplica, false);
  assert.equal(decimoTerceiro({ tipo: "Freelancer", salario: 2000 }, 2026).aplica, false);

  const r = decimoTerceiro({ tipo: "CLT", entrada: "2026-07-01", salario: 2400 }, 2026);
  assert.equal(r.aplica, true);
  assert.equal(r.meses, 6);
  assert.equal(r.valor, 1200);
  assert.equal(r.parcela1, 600);
  assert.equal(r.parcela2, 600);
});

test("calcularProjecaoFeriasClt calcula período aquisitivo, prazo limite, dias gozados e status apenas para CLT ativo", () => {
  const pessoas = [
    { id: "p1", nome: "Ana Vencida", tipo: "CLT", entrada: "2024-01-01" },
    { id: "p2", nome: "Bruno Saldo Parcial", tipo: "CLT", entrada: "2025-11-01" },
    { id: "p3", nome: "Carla Em Aquisição", tipo: "CLT", entrada: "2026-06-01" },
    { id: "p4", nome: "Daniel PJ", tipo: "PJ", entrada: "2024-01-01" },
    { id: "p5", nome: "Eva Desligada", tipo: "CLT", entrada: "2024-01-01", saida: "2026-10-01" },
  ];
  const ferias = [
    // Ana tirou 30 dias no 1º ciclo (2024) e ainda tem 0 dias no 2º ciclo (2025 -> vence 31/12/2026, hoje 2026-12-01 = atenção!)
    { pessoaId: "p1", inicio: "2025-02-01", fim: "2025-03-02" }, // 30 dias
    // Bruno tirou 10 dias no 1º ciclo -> saldo 20 dias, prazoLimite 2027-10-31 -> disponivel
    { pessoaId: "p2", inicio: "2026-11-10", fim: "2026-11-19" }, // 10 dias
  ];

  const proj = calcularProjecaoFeriasClt(pessoas, ferias, "2026-12-01");
  assert.deepEqual(proj.map(x => x.pessoaId), ["p1", "p2", "p3"]);

  assert.equal(proj[0].aquisitivoInicio, "2025-01-01");
  assert.equal(proj[0].aquisitivoFim, "2025-12-31");
  assert.equal(proj[0].prazoLimite, "2026-12-31");
  assert.equal(proj[0].diasGozados, 0);
  assert.equal(proj[0].diasRestantes, 30);
  assert.equal(proj[0].status, "atencao");

  assert.equal(proj[1].diasGozados, 10);
  assert.equal(proj[1].diasRestantes, 20);
  assert.equal(proj[1].status, "disponivel");

  assert.equal(proj[2].adquirido, false);
  assert.equal(proj[2].status, "em_aquisicao");
});

test("validarVinculoPessoaUsuario bloqueia ativação de usuário ligado a pessoa desligada", () => {
  const map = new Map([
    ["p1", { id: "p1", nome: "Ana", saida: "" }],
    ["p2", { id: "p2", nome: "Bruno", saida: "2026-11-20" }],
  ]);

  assert.equal(validarVinculoPessoaUsuario("", map, true, "2026-12-01").ok, true);
  assert.equal(validarVinculoPessoaUsuario("p1", map, true, "2026-12-01").ok, true);
  assert.equal(validarVinculoPessoaUsuario("nao_existe", map, true, "2026-12-01").ok, false);
  assert.equal(validarVinculoPessoaUsuario("p2", map, true, "2026-12-01").ok, false);
  assert.equal(validarVinculoPessoaUsuario("p2", map, false, "2026-12-01").ok, true);
});
