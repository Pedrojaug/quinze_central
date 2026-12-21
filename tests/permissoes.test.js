import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://user:pass@ep-test.neon.tech/db";

import {
  PERFIS_EDITAVEIS,
  FUNCOES,
  resolverFuncoes,
  sanitizarOverridesPerfis,
  abasDe,
  areasDe,
  temAba,
  podeEnviarPecas,
} from "../api/_modules.js";
import {
  calcularExcecoesUsuario,
  carregarOverridesPerfis,
  salvarOverridesPerfis,
  restaurarPerfilPadrao,
  limparCacheOverridesPerfis,
} from "../api/_permissoes.js";
import { resolverRemetenteEnvio } from "../api/_pecas.js";
import { podeVerCs } from "../api/_cs.js";

test("matriz editável de perfis aplica overrides e protege Mestre/Gestão e áreas restritas", () => {
  const overrides = {
    social: ["agenda", "tarefas", "pendencias", "contratos", "receber", "users"],
    mestre: ["agenda"],
    gestao: ["agenda"],
  };
  const limpos = sanitizarOverridesPerfis(overrides);
  assert.deepEqual(limpos.social, ["agenda", "tarefas", "pendencias"]);
  assert.equal("mestre" in limpos, false);
  assert.equal("gestao" in limpos, false);

  const matriz = resolverFuncoes(overrides);
  assert.deepEqual(matriz.social, ["agenda", "tarefas", "pendencias"]);
  assert.equal(matriz.gestao.includes("users"), true);
  assert.equal(matriz.gestao.includes("receber"), true);
  assert.equal(matriz.mestre.includes("contratos"), true);

  const sm = { funcao: "social" };
  assert.equal(abasDe(sm, overrides).includes("pendencias"), true);
  assert.equal(abasDe(sm, overrides).includes("contratos"), false);
  assert.equal(abasDe(sm, overrides).includes("envio"), false);
  assert.equal(podeEnviarPecas(sm, overrides), false);
  assert.deepEqual(areasDe(sm, overrides), ["minhas_tarefas"]);
});

test("exceções individuais (abas_extras e abas_bloqueadas) preservam o cargo do usuário", () => {
  const sm = {
    funcao: "social",
    abas_extras: ["pendencias", "onb", "receber"],
    abas_bloqueadas: ["cli"],
  };
  const abas = abasDe(sm);
  assert.equal(abas.includes("pendencias"), true);
  assert.equal(abas.includes("onb"), true);
  assert.equal(abas.includes("cli"), false);
  assert.equal(abas.includes("receber"), false); // módulo restrito nunca vaza
  assert.equal(abas.includes("kanban"), true);
  assert.equal(abas.includes("tarefas"), false);

  const diff = calcularExcecoesUsuario("social", [...FUNCOES.social.filter(x => x !== "cli"), "pendencias"]);
  assert.deepEqual(diff.abasExtras, ["pendencias"]);
  assert.deepEqual(diff.abasBloqueadas, ["cli"]);

  const semDiff = calcularExcecoesUsuario("social", FUNCOES.social);
  assert.deepEqual(semDiff.abasExtras, []);
  assert.deepEqual(semDiff.abasBloqueadas, []);
});

test("temAba e podeVerCs respeitam sessão pré-calculada e overrides por perfil", () => {
  const daPadrao = { funcao: "diretor_arte" };
  assert.equal(podeVerCs(daPadrao, "npsmedia"), false);

  const daComExtra = { funcao: "diretor_arte", abas_extras: ["npsmedia"] };
  assert.equal(temAba(daComExtra, "npsmedia"), true);
  assert.equal(podeVerCs(daComExtra, "npsmedia"), true);

  const sessaoSemEnvio = { funcao: "social", abas: ["tarefas", "agenda"], areas: ["operacao"] };
  assert.equal(temAba(sessaoSemEnvio, "tarefas"), true);
  assert.equal(temAba(sessaoSemEnvio, "envio"), false);
  assert.equal(podeEnviarPecas(sessaoSemEnvio), false);
});

test("carregarOverridesPerfis, salvarOverridesPerfis e restaurarPerfilPadrao operam em memória/banco", async () => {
  limparCacheOverridesPerfis();
  let docSalvo = null;
  const dbMock = async (strings, ...vals) => {
    const q = strings.join("?");
    if (/SELECT data FROM docs/i.test(q)) {
      return docSalvo ? [{ data: docSalvo }] : [];
    }
    if (/INSERT INTO docs/i.test(q)) {
      docSalvo = JSON.parse(vals[3]);
      return [];
    }
    return [];
  };

  assert.deepEqual(await carregarOverridesPerfis(dbMock), {});

  const salvo = await salvarOverridesPerfis(dbMock, { social: ["tarefas", "agenda", "envio"] }, { por: { login: "edu", nome: "Edu" } });
  assert.deepEqual(salvo.overrides.social, ["tarefas", "agenda", "envio"]);
  assert.deepEqual(salvo.funcoes.social, ["tarefas", "agenda", "envio"]);

  const lido = await carregarOverridesPerfis(dbMock, { semCache: true });
  assert.deepEqual(lido.social, ["tarefas", "agenda", "envio"]);

  const rest = await restaurarPerfilPadrao(dbMock, "social", { por: { login: "edu", nome: "Edu" } });
  assert.equal("social" in rest.overrides, false);
  assert.deepEqual(rest.funcoes.social, FUNCOES.social);
  assert.equal(PERFIS_EDITAVEIS.includes("social"), true);
});

test("resolverRemetenteEnvio atribui remetente e enviadoPor corretamente para envios delegados", () => {
  const lais = { login: "lais@quinzecomunicacao.com.br", nome: "Laís" };
  const gabriel = { login: "gabriel.da", nome: "Gabriel" };
  const tech = { login: "equipe.inteligentte", nome: "Equipe Dev" };
  const equipe = [lais, gabriel, tech];

  // Envio próprio
  const proprio = resolverRemetenteEnvio(lais, "", equipe);
  assert.equal(proprio.ok, true);
  assert.equal(proprio.delegado, false);
  assert.equal(proprio.remetente.login, lais.login);
  assert.equal(proprio.enviadoPor, null);

  // Envio em nome de outra pessoa
  const delegado = resolverRemetenteEnvio(lais, "gabriel.da", equipe);
  assert.equal(delegado.ok, true);
  assert.equal(delegado.delegado, true);
  assert.equal(delegado.remetente.login, gabriel.login);
  assert.equal(delegado.remetente.nome, "Gabriel");
  assert.equal(delegado.enviadoPor.login, lais.login);

  // Rejeita usuário inexistente ou conta técnica
  assert.equal(resolverRemetenteEnvio(lais, "nao.existe", equipe).ok, false);
  assert.equal(resolverRemetenteEnvio(lais, "equipe.inteligentte", equipe).ok, false);
});

test("migration 019_usuarios_permissoes_extras.sql adiciona colunas jsonb e bloco GRANT", () => {
  const sqlTxt = fs.readFileSync(path.join(process.cwd(), "migrations", "019_usuarios_permissoes_extras.sql"), "utf8");
  assert.match(sqlTxt, /ADD COLUMN IF NOT EXISTS abas_extras jsonb NOT NULL DEFAULT '\[\]'::jsonb/i);
  assert.match(sqlTxt, /ADD COLUMN IF NOT EXISTS abas_bloqueadas jsonb NOT NULL DEFAULT '\[\]'::jsonb/i);
  assert.match(sqlTxt, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE usuarios/i);
});
