import test from "node:test";
import assert from "node:assert/strict";
import { normalizarNomeClienteNps, mesAnteriorYm, resolverMesReferenciaNps, analisarCarteiraNps } from "../api/_cs_carteira.js";

test("resolverMesReferenciaNps prioriza mês da pesquisa selecionada, depois filtro até e mês atual", () => {
  const pesquisas = [{ id: "p1", mes: "2026-10" }, { id: "p2", mes: "" }];
  assert.equal(resolverMesReferenciaNps({ pesquisa: "p1", ate: "2026-12" }, pesquisas, "2026-12"), "2026-10");
  assert.equal(resolverMesReferenciaNps({ pesquisa: "p2", ate: "2026-11" }, pesquisas, "2026-12"), "2026-11");
  assert.equal(resolverMesReferenciaNps({}, pesquisas, "2026-12"), "2026-12");
});

test("mesAnteriorYm calcula mês anterior incluindo virada de ano", () => {
  assert.equal(mesAnteriorYm("2026-12"), "2026-11");
  assert.equal(mesAnteriorYm("2026-01"), "2025-12");
  assert.equal(mesAnteriorYm(""), "");
});

test("normalizarNomeClienteNps remove acentos e pontuação", () => {
  assert.equal(normalizarNomeClienteNps("Café & Pão LTDA."), "cafe pao ltda");
});

test("analisarCarteiraNps separa responderam vs naoResponderam e sinaliza mereceAtencao pelos 3 critérios", () => {
  const carteiraMes = [
    { id: "c1", nome: "Cliente Promotor", atendimento: "Ana" },
    { id: "c2", nome: "Cliente Detrator", atendimento: "Ana" },
    { id: "c3", nome: "Cliente Em Queda", atendimento: "Bruno" },
    { id: "c4", nome: "Cliente Sumido", atendimento: "Bruno" },
    { id: "c5", nome: "Cliente Falhou Só Esse Mês", atendimento: "Ana" },
    { id: "c6", nome: "Cliente Inativo", atendimento: "Ana", inativo: true },
  ];

  const respostas = [
    // c1: promotor em nov e dez
    { clienteId: "c1", clienteNome: "Cliente Promotor", mes: "2026-11", nota: 9, recebidaEm: "2026-11-10T10:00:00Z" },
    { clienteId: "c1", clienteNome: "Cliente Promotor", mes: "2026-12", nota: 10, notaServicos: 9, recebidaEm: "2026-12-01T10:00:00Z" },
    // c2: detrator em dez (casamento por nome normalizado sem clienteId)
    { clienteId: "", clienteNome: "Cliente Detrator", mes: "2026-12", nota: 5, recebidaEm: "2026-12-01T11:00:00Z" },
    // c3: caiu de 10 em nov para 8 em dez
    { clienteId: "c3", clienteNome: "Cliente Em Queda", mes: "2026-11", nota: 10, recebidaEm: "2026-11-12T10:00:00Z" },
    { clienteId: "c3", clienteNome: "Cliente Em Queda", mes: "2026-12", nota: 8, recebidaEm: "2026-12-01T12:00:00Z" },
    // c4: última resposta em setembro -> 2 meses sem responder (nov e dez)
    { clienteId: "c4", clienteNome: "Cliente Sumido", mes: "2026-09", nota: 9, recebidaEm: "2026-09-15T10:00:00Z" },
    // c5: respondeu em nov, não respondeu em dez -> não entra em "2 meses sem responder"
    { clienteId: "c5", clienteNome: "Cliente Falhou Só Esse Mês", mes: "2026-11", nota: 9, recebidaEm: "2026-11-15T10:00:00Z" },
    // resposta de teste deve ser ignorada
    { clienteId: "c4", clienteNome: "Cliente Sumido", mes: "2026-12", nota: 2, teste: true, recebidaEm: "2026-12-01T13:00:00Z" },
  ];

  const r = analisarCarteiraNps({
    carteiraMes,
    respostas,
    mesReferencia: "2026-12",
  });

  assert.equal(r.mesReferencia, "2026-12");
  assert.equal(r.mesAnterior, "2026-11");
  assert.equal(r.totalCarteira, 5);
  assert.equal(r.totalResponderam, 3);
  assert.equal(r.totalNaoResponderam, 2);
  assert.equal(r.taxaAdesao, 60);

  assert.deepEqual(r.responderam.map(x => x.id), ["c2", "c3", "c1"]);
  assert.deepEqual(r.naoResponderam.map(x => x.id), ["c5", "c4"]);
  assert.equal(r.naoResponderam.find(x => x.id === "c4")?.ultimaRespostaMes, "2026-09");

  assert.deepEqual(r.mereceAtencao.map(x => x.id), ["c2", "c3", "c4"]);
  assert.deepEqual(r.mereceAtencao[0].motivos.map(m => m.tipo), ["detrator"]);
  assert.deepEqual(r.mereceAtencao[1].motivos.map(m => m.tipo), ["queda"]);
  assert.deepEqual(r.mereceAtencao[2].motivos.map(m => m.tipo), ["sem_resposta_2m"]);
});

test("analisarCarteiraNps respeita filtro de atendimento e pesquisaId", () => {
  const carteiraMes = [
    { id: "c1", nome: "Alfa", atendimento: "Ana" },
    { id: "c2", nome: "Beta", atendimento: "Bruno" },
  ];
  const respostas = [
    { clienteId: "c1", pesquisaId: "p1", mes: "2026-12", nota: 4, recebidaEm: "2026-12-01T10:00:00Z" },
    { clienteId: "c2", pesquisaId: "p2", mes: "2026-12", nota: 10, recebidaEm: "2026-12-01T10:00:00Z" },
  ];

  const rAna = analisarCarteiraNps({
    carteiraMes,
    respostas,
    mesReferencia: "2026-12",
    atendimento: "ana",
    pesquisaId: "p1",
  });
  assert.equal(rAna.totalCarteira, 1);
  assert.equal(rAna.totalResponderam, 1);
  assert.equal(rAna.mereceAtencao.length, 1);
  assert.equal(rAna.mereceAtencao[0].id, "c1");
});
