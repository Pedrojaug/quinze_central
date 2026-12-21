import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_TABS,
  AREAS,
  MODULOS,
  perfilDe,
  podeEnviarPecas,
  abasDe,
  areasDe,
  podeCaminho,
  SO_API,
  soApi,
} from "../api/_modules.js";

test("perfilDe normaliza cargos e grafias variadas", () => {
  assert.equal(perfilDe(null), null);
  assert.equal(perfilDe({ papel: "master", funcao: "atendimento" }), "mestre");
  assert.equal(perfilDe({ funcao: "Mestre" }), "mestre");
  assert.equal(perfilDe({ funcao: "Gestão" }), "gestao");
  assert.equal(perfilDe({ funcao: "admin" }), "gestao");
  assert.equal(perfilDe({ funcao: "Gerente" }), "gestao");
  assert.equal(perfilDe({ funcao: "Atendimento" }), "atendimento");
  assert.equal(perfilDe({ funcao: "Coordenadora" }), "coordenador");
  assert.equal(perfilDe({ funcao: "Social Media" }), "social");
  assert.equal(perfilDe({ funcao: "sm" }), "social");
  assert.equal(perfilDe({ funcao: "Diretor de arte" }), "diretor_arte");
  assert.equal(perfilDe({ funcao: "Designer" }), "diretor_arte");
  assert.equal(perfilDe({ funcao: "da" }), "diretor_arte");
  assert.equal(perfilDe({ funcao: "personalizado" }), "personalizado");
});

test("podeEnviarPecas libera todos os cargos por padrão e respeita bloqueio/personalizado", () => {
  assert.equal(podeEnviarPecas(null), false);
  assert.equal(podeEnviarPecas({ funcao: "mestre" }), true);
  assert.equal(podeEnviarPecas({ funcao: "gestao" }), true);
  assert.equal(podeEnviarPecas({ funcao: "coordenador" }), true);
  assert.equal(podeEnviarPecas({ funcao: "diretor_arte" }), true);
  assert.equal(podeEnviarPecas({ funcao: "social" }), true);
  assert.equal(podeEnviarPecas({ funcao: "atendimento" }), true);
  assert.equal(podeEnviarPecas({ funcao: "social", abas_bloqueadas: ["envio"] }), false);
  assert.equal(podeEnviarPecas({ funcao: "personalizado" }), false);
  assert.equal(podeEnviarPecas({ funcao: "personalizado", abas: ["envio"] }), true);
  assert.equal(podeEnviarPecas({ funcao: "personalizado", pode_enviar_pecas: true }), true);
});

test("abasDe e areasDe para mestre, social e personalizado", () => {
  const mestre = { funcao: "mestre" };
  assert.deepEqual(new Set(abasDe(mestre)), new Set(ALL_TABS));
  assert.deepEqual(areasDe(mestre), AREAS.map(a => a.id));

  const social = { funcao: "social" };
  const abasSocial = abasDe(social);
  const areasSocial = areasDe(social);
  assert.equal(abasSocial.includes("envio"), true);
  assert.equal(abasSocial.includes("kanban"), true);
  assert.equal(abasSocial.includes("tarefas"), true);
  assert.equal(abasSocial.includes("agenda"), false);
  assert.equal(abasSocial.includes("pendencias"), false);
  assert.equal(abasSocial.includes("relatorio20h"), false);
  assert.equal(abasSocial.includes("cli"), true);
  assert.equal(abasSocial.includes("fila"), true);
  assert.equal(abasSocial.includes("pecasdash"), true);
  assert.equal(abasSocial.includes("npsmedia"), true);
  assert.equal(abasSocial.includes("reclamacoes"), true);
  assert.equal(abasSocial.includes("etica"), false);
  assert.equal(abasSocial.includes("assinaturas"), false);
  assert.equal(ALL_TABS.includes("assinaturas"), false);
  assert.equal(abasDe(mestre).includes("assinaturas"), false);
  assert.equal(AREAS.some(a => a.id === "politicas"), false);
  assert.equal(AREAS.some(a => a.id === "cs"), false);
  assert.equal(areasSocial.includes("administrativo"), false);
  assert.equal(areasSocial.includes("financeiro"), false);

  const tarMod = MODULOS.find(m => m.id === "tarefas");
  assert.equal(tarMod?.nome, "Meu to-do");
  assert.equal(tarMod?.modulo, "minhas_tarefas");
  assert.equal(tarMod?.card?.titulo, "Meu to-do");
  assert.match(tarMod?.card?.texto || "", /Lista pessoal, não é tarefa de produção/);

  const opArea = AREAS.find(a => a.id === "operacao");
  assert.equal(opArea?.nome, "Produção Online");
  assert.equal(opArea?.entrada, "kanban");
  assert.equal(MODULOS.find(m => m.id === "kanban")?.nome, "Produção");
  assert.equal(MODULOS.find(m => m.id === "kanban")?.modulo, "operacao");

  const mtArea = AREAS.find(a => a.id === "minhas_tarefas");
  assert.equal(mtArea?.nome, "Minhas Tarefas e Agenda");
  assert.equal(mtArea?.entrada, "tarefas");
  assert.equal(MODULOS.find(m => m.id === "pendencias")?.modulo, "minhas_tarefas");
  assert.equal(MODULOS.find(m => m.id === "agenda")?.modulo, "minhas_tarefas");
  assert.equal(MODULOS.find(m => m.id === "relatorio20h")?.modulo, "minhas_tarefas");
  assert.equal(MODULOS.find(m => m.id === "briefings")?.modulo, "atendimento");

  const npsMod = MODULOS.find(m => m.id === "npsmedia");
  const reclMod = MODULOS.find(m => m.id === "reclamacoes");
  assert.equal(npsMod?.modulo, "atendimento");
  assert.equal(reclMod?.modulo, "atendimento");

  for (const perfil of ["mestre", "gestao", "atendimento", "coordenador", "social"]) {
    const abas = abasDe({ funcao: perfil });
    assert.equal(abas.includes("npsmedia"), true, `${perfil} deve ver npsmedia`);
    assert.equal(abas.includes("reclamacoes"), true, `${perfil} deve ver reclamacoes`);
    assert.equal(abas.includes("kanban"), true, `${perfil} deve ver producao (kanban)`);
  }
  for (const perfil of ["mestre", "gestao", "atendimento", "coordenador"]) {
    const abas = abasDe({ funcao: perfil });
    assert.equal(abas.includes("agenda"), true, `${perfil} deve ver agenda`);
    assert.equal(abas.includes("tarefas"), true, `${perfil} deve ver tarefas`);
    assert.equal(areasDe({ funcao: perfil }).includes("minhas_tarefas"), true, `${perfil} deve ver Minhas Tarefas e Agenda`);
  }
  assert.equal(areasDe({ funcao: "social" }).includes("minhas_tarefas"), true);
  assert.equal(areasDe({ funcao: "diretor_arte" }).includes("minhas_tarefas"), true);
  const agMod = MODULOS.find(m => m.id === "agenda");
  assert.equal(agMod?.arquivo, "/modulos/agenda.js");
  assert.deepEqual(agMod?.colecoes, []);

  const avMod = MODULOS.find(m => m.id === "avisos");
  assert.equal(avMod?.modulo, "administrativo");
  assert.equal(avMod?.arquivo, "/modulos/avisos.js");
  assert.equal(abasDe({ funcao: "mestre" }).includes("avisos"), true);
  assert.equal(abasDe({ funcao: "gestao" }).includes("avisos"), true);
  assert.equal(abasDe({ funcao: "atendimento" }).includes("avisos"), false);
  assert.equal(abasDe({ funcao: "coordenador" }).includes("avisos"), false);
  assert.equal(abasDe({ funcao: "social" }).includes("avisos"), false);
  assert.equal(abasDe({ funcao: "diretor_arte" }).includes("avisos"), false);
  assert.equal(abasDe({ funcao: "personalizado", abas: ["avisos", "fila"] }).includes("avisos"), false);

  const da = { funcao: "diretor_arte" };
  assert.equal(abasDe(da).includes("kanban"), true);
  assert.equal(abasDe(da).includes("agenda"), false);
  assert.equal(abasDe(da).includes("tarefas"), true);
  assert.equal(abasDe(da).includes("envio"), true);
  assert.equal(abasDe(da).includes("npsmedia"), false);
  assert.equal(abasDe(da).includes("reclamacoes"), false);
  assert.deepEqual(areasDe(da), ["atendimento", "operacao", "minhas_tarefas", "pecas"]);
  assert.equal(abasDe(da).includes("cli"), false);
  assert.equal(abasDe(da).includes("dash"), false);
  assert.equal(abasDe(da).includes("briefings"), true);

  const pers = {
    funcao: "personalizado",
    abas: ["receber", "relatorios", "contratos", "pessoal", "fila", "prod"],
  };
  const abasPers = abasDe(pers);
  assert.equal(abasPers.includes("receber"), false);
  assert.equal(abasPers.includes("relatorios"), false);
  assert.equal(abasDe({ funcao: "mestre" }).includes("relatorios"), true);
  assert.equal(abasDe({ funcao: "gestao" }).includes("relatorios"), true);
  assert.equal(abasDe({ funcao: "coordenador" }).includes("relatorios"), false);
  assert.equal(abasPers.includes("contratos"), false);
  assert.equal(abasPers.includes("pessoal"), false);
  assert.equal(abasPers.includes("fila"), true);
  assert.equal(abasPers.includes("prod"), true);
  assert.equal(abasPers.includes("envio"), false);
  assert.deepEqual(areasDe(pers), ["pecas"]);

  const persComEnvio = { funcao: "personalizado", abas: [], pode_enviar_pecas: true };
  assert.equal(abasDe(persComEnvio).includes("envio"), true);
  assert.deepEqual(areasDe(persComEnvio), ["pecas"]);
});

test("podeCaminho e soApi protegem coleções restritas e rotas só-API", () => {
  const mestre = { funcao: "mestre" };
  const gestao = { funcao: "gestao" };
  const coord = { funcao: "coordenador" };
  const social = { funcao: "social" };
  const da = { funcao: "diretor_arte" };
  const pers = { funcao: "personalizado", abas: ["fila", "prod"] };

  for (const pathRestrito of ["financeiro/lanc1", "administrativo/c1", "rh/folha"]) {
    assert.equal(podeCaminho(mestre, pathRestrito, true), true);
    assert.equal(podeCaminho(gestao, pathRestrito, true), true);
    assert.equal(podeCaminho(coord, pathRestrito, false), false);
    assert.equal(podeCaminho(pers, pathRestrito, false), false);
  }

  assert.equal(podeCaminho(social, "meses/2026-11/clientes/cli_1", true), true);
  assert.equal(podeCaminho(da, "meses/2026-11/clientes/cli_1", false), false);
  assert.equal(podeCaminho(da, "m/pecas/pecas/p1", true), true);
  assert.equal(podeCaminho(pers, "m/pecas/pecas/p1", false), true);
  assert.equal(podeCaminho(pers, "m/financeiro/lanc/1", false), false);

  assert.equal(soApi("m/pecas/pecas/1"), true);
  assert.equal(soApi("m/financeiro/x"), true);
  assert.equal(soApi("m/administrativo/y"), true);
  assert.equal(soApi("m/cs/respostas/1"), true);
  assert.equal(soApi("m/politicas/etica/1"), true);
  assert.equal(soApi("meses/2026-11/clientes/c1"), false);
  assert.equal(soApi("config/geral"), false);

  for (const area of AREAS) {
    assert.equal(SO_API.includes(`m/${area.id}/`), true);
    assert.equal(soApi(`m/${area.id}/doc1`), true);
  }
});
