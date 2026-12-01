process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { dividirComandosSql } from "../scripts/migrate.js";
import { criarRotasAvisos, publicarAvisoSistema } from "../api/_avisos.js";
import {
  PUBLICO_TIPOS,
  PERFIS_AVISO,
  ORIGENS_AVISO,
  ehContaTecnicaAviso,
  idAvisoValido,
  dataRealValidaAviso,
  normalizarUrlAcao,
  normalizarAlvoPublico,
  validarAvisoInput,
  statusAviso,
  avisoEstaVigente,
  avisoAplicaAoUsuario,
  destinatariosDoAviso,
  resumirLeiturasAviso,
  descreverPublicoAviso,
  serializarAvisoGestao,
  serializarAvisoFeed,
} from "../api/_avisos_regras.js";

const USUARIOS = [
  { login: "eduardo@quinzecomunicacao.com.br", nome: "Eduardo Pedrosa", funcao: "mestre", papel: "master" },
  { login: "gestao@quinzecomunicacao.com.br", nome: "Carla Gestão", funcao: "gestao" },
  { login: "coord@quinzecomunicacao.com.br", nome: "Marcos Coord", funcao: "coordenador" },
  { login: "lais@quinzecomunicacao.com.br", nome: "Laís Marinho", funcao: "atendimento" },
  { login: "ana.social", nome: "Ana Social", funcao: "social" },
  { login: "artur.da", nome: "Artur Design", funcao: "diretor_arte" },
  { login: "equipe.inteligentte", nome: "Equipe Dev", funcao: "mestre" },
];

test("migration 010_criar_avisos.sql contém tabelas avisos, avisos_leituras, índices e GRANTs", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "migrations", "010_criar_avisos.sql"), "utf8");
  const cmds = dividirComandosSql(sql);
  assert.ok(cmds.length >= 6, "migration 010 deve ter tabelas, índices e bloco DO de GRANTs");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS avisos\b/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS avisos_leituras\b/i);
  assert.match(sql, /PRIMARY KEY\s*\(aviso_id,\s*usuario_login\)/i);
  assert.match(sql, /idx_avisos_chave_origem/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE avisos, avisos_leituras/i);
});

test("helpers básicos validam ids, datas, conta técnica e URLs internas", () => {
  assert.deepEqual(PUBLICO_TIPOS, ["todos", "perfil", "pessoa"]);
  assert.equal(PERFIS_AVISO.includes("coordenador"), true);
  assert.equal(ORIGENS_AVISO.includes("manual"), true);

  assert.equal(ehContaTecnicaAviso("equipe.inteligentte"), true);
  assert.equal(ehContaTecnicaAviso("EQUIPE.INTELIGENTTE "), true);
  assert.equal(ehContaTecnicaAviso("lais@quinzecomunicacao.com.br"), false);

  assert.equal(idAvisoValido("av-12345"), true);
  assert.equal(idAvisoValido(".."), false);
  assert.equal(idAvisoValido("av/123"), false);

  assert.equal(dataRealValidaAviso("2026-12-01"), true);
  assert.equal(dataRealValidaAviso("2026-02-29"), false);
  assert.equal(dataRealValidaAviso("2028-02-29"), true);
  assert.equal(dataRealValidaAviso("01/12/2026"), false);

  assert.deepEqual(normalizarUrlAcao(""), { ok: true, url: "" });
  assert.deepEqual(normalizarUrlAcao("/app?m=administrativo#contratos"), { ok: true, url: "/app?m=administrativo#contratos" });
  assert.equal(normalizarUrlAcao("//evil.com").ok, false);
  assert.equal(normalizarUrlAcao("javascript:alert(1)").ok, false);
  assert.equal(normalizarUrlAcao("https://site.externo").ok, false);
});

test("validarAvisoInput valida título, texto, público, período (com dataFim opcional) e link", () => {
  // Título obrigatório
  const semTit = validarAvisoInput({ texto: "Oi" }, { hoje: "2026-12-01", usuarios: USUARIOS });
  assert.equal(semTit.ok, false);
  assert.equal(semTit.campo, "titulo");

  // Texto obrigatório
  const semTxt = validarAvisoInput({ titulo: "Reunião geral" }, { hoje: "2026-12-01", usuarios: USUARIOS });
  assert.equal(semTxt.ok, false);
  assert.equal(semTxt.campo, "texto");

  // Público todos com dataFim opcional vazia -> válido e dataInicio usa hoje
  const okTodos = validarAvisoInput(
    { titulo: "  Novo fluxo  ", texto: "Linha 1\r\nLinha 2", publicoTipo: "todos" },
    { hoje: "2026-12-01", usuarios: USUARIOS }
  );
  assert.equal(okTodos.ok, true);
  assert.equal(okTodos.dados.titulo, "Novo fluxo");
  assert.equal(okTodos.dados.texto, "Linha 1\nLinha 2");
  assert.equal(okTodos.dados.dataInicio, "2026-12-01");
  assert.equal(okTodos.dados.dataFim, null);
  assert.equal(okTodos.dados.exigePopup, true);
  assert.deepEqual(okTodos.dados.publicoAlvo, []);

  // Perfil exige ao menos 1 perfil válido
  const perfilVazio = validarAvisoInput(
    { titulo: "Aviso", texto: "Corpo", publicoTipo: "perfil", publicoAlvo: ["inexistente"] },
    { hoje: "2026-12-01", usuarios: USUARIOS }
  );
  assert.equal(perfilVazio.ok, false);
  assert.equal(perfilVazio.campo, "publicoAlvo");

  const okPerfil = validarAvisoInput(
    { titulo: "Aviso", texto: "Corpo", publicoTipo: "perfil", publicoAlvo: ["coordenador", "ATENDIMENTO", "coordenador"] },
    { hoje: "2026-12-01", usuarios: USUARIOS }
  );
  assert.equal(okPerfil.ok, true);
  assert.deepEqual(okPerfil.dados.publicoAlvo, ["coordenador", "atendimento"]);

  // Pessoa filtra apenas usuários ativos válidos e ignora conta técnica
  const okPessoa = validarAvisoInput(
    {
      titulo: "Aviso individual",
      texto: "Confira sua carteira",
      publicoTipo: "pessoa",
      publicoAlvo: ["LAIS@quinzecomunicacao.com.br", "equipe.inteligentte", "fantasma@x.com"],
      dataInicio: "2026-12-02",
      dataFim: "2026-12-10",
      acaoUrl: "/app?m=atendimento#cli",
      acaoRotulo: "Ver carteira",
    },
    { hoje: "2026-12-01", usuarios: USUARIOS }
  );
  assert.equal(okPessoa.ok, true);
  assert.deepEqual(okPessoa.dados.publicoAlvo, ["lais@quinzecomunicacao.com.br"]);
  assert.equal(okPessoa.dados.dataFim, "2026-12-10");
  assert.equal(okPessoa.dados.acaoRotulo, "Ver carteira");

  // Data final anterior à inicial -> erro
  const periodoRuim = validarAvisoInput(
    { titulo: "Aviso", texto: "Corpo", publicoTipo: "todos", dataInicio: "2026-12-10", dataFim: "2026-12-05" },
    { hoje: "2026-12-01", usuarios: USUARIOS }
  );
  assert.equal(periodoRuim.ok, false);
  assert.equal(periodoRuim.code, "periodo_invalido");

  assert.deepEqual(normalizarAlvoPublico("todos", ["coord"]), []);
});

test("statusAviso e avisoEstaVigente calculam agendado, vigente, encerrado e sem data final", () => {
  const hoje = "2026-12-05";
  assert.equal(statusAviso({ ativo: true, dataInicio: "2026-12-06", dataFim: "2026-12-10" }, hoje), "agendado");
  assert.equal(statusAviso({ ativo: true, dataInicio: "2026-12-01", dataFim: "2026-12-05" }, hoje), "vigente");
  assert.equal(statusAviso({ ativo: true, dataInicio: "2026-12-01", dataFim: null }, hoje), "vigente");
  assert.equal(statusAviso({ ativo: true, dataInicio: "2026-12-01", dataFim: "2026-12-04" }, hoje), "encerrado");
  assert.equal(statusAviso({ ativo: false, dataInicio: "2026-12-01", dataFim: "2026-12-20" }, hoje), "encerrado");
  assert.equal(statusAviso({ ativo: true, excluido: true, dataInicio: "2026-12-01", dataFim: null }, hoje), "excluido");

  assert.equal(avisoEstaVigente({ ativo: true, data_inicio: "2026-12-05", data_fim: null }, hoje), true);
  assert.equal(avisoEstaVigente({ ativo: true, data_inicio: "2026-12-06", data_fim: null }, hoje), false);
});

test("avisoAplicaAoUsuario segmenta todos, perfil e pessoa corretamente (incluindo mestre)", () => {
  const avTodos = { publico_tipo: "todos", publico_alvo: [] };
  const avCoord = { publico_tipo: "perfil", publico_alvo: ["coordenador"] };
  const avLais = { publico_tipo: "pessoa", publico_alvo: ["lais@quinzecomunicacao.com.br"] };

  const mestre = USUARIOS[0];
  const coord = USUARIOS[2];
  const lais = USUARIOS[3];
  const tecnica = USUARIOS[6];

  assert.equal(avisoAplicaAoUsuario(avTodos, mestre), true);
  assert.equal(avisoAplicaAoUsuario(avTodos, lais), true);
  assert.equal(avisoAplicaAoUsuario(avTodos, tecnica), false);

  // Aviso exclusivo para perfil coordenador não dispara pop-up para o mestre nem atendimento
  assert.equal(avisoAplicaAoUsuario(avCoord, coord), true);
  assert.equal(avisoAplicaAoUsuario(avCoord, mestre), false);
  assert.equal(avisoAplicaAoUsuario(avCoord, lais), false);

  // Aviso individual só vai para a pessoa alvo
  assert.equal(avisoAplicaAoUsuario(avLais, lais), true);
  assert.equal(avisoAplicaAoUsuario(avLais, coord), false);
  assert.equal(avisoAplicaAoUsuario(avLais, mestre), false);
});

test("destinatariosDoAviso, resumirLeiturasAviso, descreverPublicoAviso e serializers", () => {
  const av = {
    id: "av-001",
    titulo: "Revisar carteira de dezembro",
    texto: "Confiram os clientes ativos até sexta.",
    publico_tipo: "perfil",
    publico_alvo: ["coordenador", "atendimento"],
    data_inicio: "2026-12-01",
    data_fim: "2026-12-05",
    exige_popup: true,
    origem: "manual",
    ativo: true,
    excluido: false,
    criado_por_login: "gestao@quinzecomunicacao.com.br",
    criado_por_nome: "Carla Gestão",
    criado_em: "2026-12-01T11:00:00.000Z",
  };

  const dests = destinatariosDoAviso(av, USUARIOS);
  assert.deepEqual(dests.map(d => d.login), ["lais@quinzecomunicacao.com.br", "coord@quinzecomunicacao.com.br"]);

  const leituras = [
    { usuario_login: "coord@quinzecomunicacao.com.br", usuario_nome: "Marcos Coord", lido_em: "2026-12-01T12:00:00.000Z" },
  ];
  const resumo = resumirLeiturasAviso(av, USUARIOS, leituras);
  assert.equal(resumo.totalDestinatarios, 2);
  assert.equal(resumo.totalLidos, 1);
  assert.equal(resumo.totalPendentes, 1);
  assert.equal(resumo.pctLido, 50);
  assert.equal(resumo.lidos[0].login, "coord@quinzecomunicacao.com.br");
  assert.equal(resumo.pendentes[0].login, "lais@quinzecomunicacao.com.br");

  assert.equal(descreverPublicoAviso(av), "Perfil: Coordenador, Atendimento");
  assert.equal(descreverPublicoAviso({ publicoTipo: "todos" }), "Todos da equipe");
  assert.equal(
    descreverPublicoAviso({ publicoTipo: "pessoa", publicoAlvo: ["lais@quinzecomunicacao.com.br"] }, { "lais@quinzecomunicacao.com.br": "Laís Marinho" }),
    "Pessoa: Laís Marinho"
  );

  const g = serializarAvisoGestao(av, { hoje: "2026-12-01", usuarios: USUARIOS, leituras });
  assert.equal(g.status, "vigente");
  assert.equal(g.totalLidos, 1);
  assert.equal(g.totalPendentes, 1);
  assert.equal(g.publicoResumo, "Perfil: Coordenador, Atendimento");

  const f = serializarAvisoFeed(av, { lidoEm: "2026-12-01T12:00:00.000Z" });
  assert.equal(f.lido, true);
  assert.equal(f.exigePopup, true);
  assert.equal(f.criadoPor.nome, "Carla Gestão");
});

function criarResMock() {
  const res = { statusCode: 200, body: null };
  res.status = c => { res.statusCode = c; return res; };
  res.json = b => { res.body = b; return res; };
  return res;
}

function criarDbMockAvisos() {
  const avisos = [];
  const leituras = [];
  let tick = 1;
  const proxTs = () => `2026-12-01T12:00:${String(tick++).padStart(2, "0")}.000Z`;

  const db = async (strings, ...vals) => {
    const q = strings.join(" ").replace(/\s+/g, " ").trim();

    if (/SELECT coalesce\(\(SELECT max\(atualizado_em\)/i.test(q)) {
      const login = vals[0];
      const vivos = avisos.filter(a => !a.excluido);
      const ativos = vivos.filter(a => a.ativo);
      const ls = leituras.filter(l => l.usuario_login === login);
      const maxAt = vivos.map(a => a.atualizado_em).sort().at(-1) || "";
      const maxL = ls.map(l => l.lido_em).sort().at(-1) || "";
      return [{ av_max: maxAt, av_cnt: String(ativos.length), l_cnt: String(ls.length), l_max: maxL }];
    }

    if (/FROM avisos WHERE NOT excluido AND ativo AND data_inicio <=/i.test(q)) {
      const hoje = vals[0];
      return avisos
        .filter(a => !a.excluido && a.ativo && a.data_inicio <= hoje && (!a.data_fim || a.data_fim >= hoje))
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    }

    if (/FROM avisos_leituras WHERE usuario_login =/i.test(q)) {
      const login = vals[0];
      return leituras.filter(l => l.usuario_login === login);
    }

    if (/FROM avisos_leituras WHERE aviso_id = ANY/i.test(q)) {
      const ids = vals[0] || [];
      return leituras.filter(l => ids.includes(l.aviso_id));
    }

    if (/FROM avisos WHERE id =/i.test(q)) {
      const id = vals[0];
      return avisos.filter(a => a.id === id && !a.excluido);
    }

    if (/FROM avisos WHERE NOT excluido ORDER BY/i.test(q)) {
      return avisos.filter(a => !a.excluido).sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    }

    if (/INSERT INTO avisos_leituras/i.test(q)) {
      const [aviso_id, usuario_login, usuario_nome] = vals;
      const ja = leituras.find(l => l.aviso_id === aviso_id && l.usuario_login === usuario_login);
      if (ja) return [];
      const row = { aviso_id, usuario_login, usuario_nome, lido_em: proxTs() };
      leituras.push(row);
      return [{ lido_em: row.lido_em }];
    }

    if (/DELETE FROM avisos_leituras WHERE aviso_id =/i.test(q)) {
      const id = vals[0];
      for (let i = leituras.length - 1; i >= 0; i--) {
        if (leituras[i].aviso_id === id) leituras.splice(i, 1);
      }
      return [];
    }

    if (/INSERT INTO avisos/i.test(q)) {
      const temChave = /ON CONFLICT \(chave_origem\)/i.test(q);
      const ts = proxTs();
      let row;
      if (temChave) {
        const [id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim, exige_popup, origem, chave_origem, acao_rotulo, acao_url, cLog, cNom, aLog, aNom] = vals;
        const existente = avisos.find(a => a.chave_origem === chave_origem && !a.excluido);
        if (existente) {
          Object.assign(existente, {
            titulo, texto, publico_tipo, publico_alvo: JSON.parse(publico_alvo),
            data_inicio, data_fim: data_fim || null, exige_popup, acao_rotulo, acao_url,
            ativo: true, atualizado_por_login: aLog, atualizado_por_nome: aNom, atualizado_em: ts,
          });
          return [existente];
        }
        row = {
          id, titulo, texto, publico_tipo, publico_alvo: JSON.parse(publico_alvo),
          data_inicio, data_fim: data_fim || null, exige_popup, origem, chave_origem,
          acao_rotulo, acao_url, ativo: true, excluido: false,
          criado_por_login: cLog, criado_por_nome: cNom, atualizado_por_login: aLog, atualizado_por_nome: aNom,
          criado_em: ts, atualizado_em: ts,
        };
      } else if (/VALUES \([^)]*'manual'/i.test(q)) {
        const [id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim, exige_popup, acao_rotulo, acao_url, cLog, cNom, aLog, aNom] = vals;
        row = {
          id, titulo, texto, publico_tipo, publico_alvo: JSON.parse(publico_alvo),
          data_inicio, data_fim: data_fim || null, exige_popup, origem: "manual", chave_origem: null,
          acao_rotulo, acao_url, ativo: true, excluido: false,
          criado_por_login: cLog, criado_por_nome: cNom, atualizado_por_login: aLog, atualizado_por_nome: aNom,
          criado_em: ts, atualizado_em: ts,
        };
      } else {
        const [id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim, exige_popup, origem, acao_rotulo, acao_url, cLog, cNom, aLog, aNom] = vals;
        row = {
          id, titulo, texto, publico_tipo, publico_alvo: JSON.parse(publico_alvo),
          data_inicio, data_fim: data_fim || null, exige_popup, origem, chave_origem: null,
          acao_rotulo, acao_url, ativo: true, excluido: false,
          criado_por_login: cLog, criado_por_nome: cNom, atualizado_por_login: aLog, atualizado_por_nome: aNom,
          criado_em: ts, atualizado_em: ts,
        };
      }
      avisos.push(row);
      return [row];
    }

    if (/UPDATE avisos SET excluido = true/i.test(q)) {
      const [aLog, aNom, id] = vals;
      const a = avisos.find(x => x.id === id && !x.excluido);
      if (a) {
        a.excluido = true;
        a.ativo = false;
        a.atualizado_por_login = aLog;
        a.atualizado_por_nome = aNom;
        a.atualizado_em = proxTs();
      }
      return [];
    }

    if (/UPDATE avisos SET ativo =/i.test(q)) {
      const [novoAtivo, aLog, aNom, id] = vals;
      const a = avisos.find(x => x.id === id && !x.excluido);
      if (!a) return [];
      a.ativo = novoAtivo;
      a.atualizado_por_login = aLog;
      a.atualizado_por_nome = aNom;
      a.atualizado_em = proxTs();
      return [a];
    }

    if (/UPDATE avisos SET titulo =/i.test(q)) {
      const [titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim, exige_popup, acao_rotulo, acao_url, aLog, aNom, id] = vals;
      const a = avisos.find(x => x.id === id && !x.excluido);
      if (!a) return [];
      Object.assign(a, {
        titulo, texto, publico_tipo, publico_alvo: JSON.parse(publico_alvo),
        data_inicio, data_fim: data_fim || null, exige_popup, acao_rotulo, acao_url,
        atualizado_por_login: aLog, atualizado_por_nome: aNom, atualizado_em: proxTs(),
      });
      return [a];
    }

    throw new Error("SQL não mockado em avisos.test.js: " + q);
  };

  db.avisos = avisos;
  db.leituras = leituras;
  return db;
}

test("rotas de api/_avisos.js aplicam permissões de gestão, CRUD, feed unificado com peças e leitura idempotente", async () => {
  const db = criarDbMockAvisos();
  const auditorias = [];
  const pecasMock = [
    { hid: "h1", pecaId: "p1", pecaTitulo: "Banner Natal", clienteNome: "Gentil", tipo: "comentario", comentario: "@Lais confira" },
  ];

  const rotas = criarRotasAvisos({
    db,
    listarUsuarios: async () => USUARIOS,
    registrarAuditoria: async (_u, mod, acao, alvo) => { auditorias.push({ mod, acao, alvo }); },
    hojeFn: () => "2026-12-01",
    obterPecasVersao: async u => (u.funcao === "atendimento" ? "pec-v1" : ""),
    obterPecasNotif: async u => (u.funcao === "atendimento" ? { acesso: true, mencoes: pecasMock, pendentes: 2 } : { acesso: false, mencoes: [], pendentes: 0 }),
  });

  const gestao = USUARIOS[1];
  const coord = USUARIOS[2];
  const lais = USUARIOS[3];

  // Atendimento não acessa gestão de avisos
  const rNeg = criarResMock();
  await rotas.listar(lais, { method: "GET", query: {} }, rNeg);
  assert.equal(rNeg.statusCode, 403);

  // Gestão carrega tela inicial
  const rIni = criarResMock();
  await rotas.inicio(gestao, { method: "GET", query: {} }, rIni);
  assert.equal(rIni.statusCode, 200);
  assert.equal(rIni.body.usuarios.some(u => u.login === "equipe.inteligentte"), false);

  // Gestão cria aviso para todos (sem dataFim) e outro só para coordenador
  const rCriar1 = criarResMock();
  await rotas.salvar(gestao, {
    method: "POST",
    body: { titulo: "Comunicado geral", texto: "Reunião sexta às 10h.", publicoTipo: "todos", dataInicio: "2026-12-01" },
  }, rCriar1);
  assert.equal(rCriar1.statusCode, 200);
  const idGeral = rCriar1.body.aviso.id;
  assert.equal(rCriar1.body.aviso.totalDestinatarios, 6);

  const rCriar2 = criarResMock();
  await rotas.salvar(gestao, {
    method: "POST",
    body: { titulo: "Fechar carteira", texto: "Revisem a carteira.", publicoTipo: "perfil", publicoAlvo: ["coordenador"], dataInicio: "2026-12-01", dataFim: "2026-12-05" },
  }, rCriar2);
  assert.equal(rCriar2.statusCode, 200);
  const idCoord = rCriar2.body.aviso.id;

  // Feed da Laís (atendimento): vê só o aviso geral + 1 menção de peça = total 2
  const rFeedLais = criarResMock();
  await rotas.feed(lais, { method: "GET", query: {} }, rFeedLais);
  assert.equal(rFeedLais.statusCode, 200);
  assert.equal(rFeedLais.body.avisosPendentes.length, 1);
  assert.equal(rFeedLais.body.avisosPendentes[0].id, idGeral);
  assert.equal(rFeedLais.body.pecas.mencoes.length, 1);
  assert.equal(rFeedLais.body.totalNaoLidas, 2);

  // Poll com mesma versão -> semAlteracao: true
  const rPoll = criarResMock();
  await rotas.feed(lais, { method: "GET", query: { v: rFeedLais.body.versao } }, rPoll);
  assert.equal(rPoll.statusCode, 200);
  assert.equal(rPoll.body.semAlteracao, true);

  // Laís tenta marcar aviso de coordenador como lido -> 403
  const rLerNeg = criarResMock();
  await rotas.ler(lais, { method: "POST", body: { id: idCoord } }, rLerNeg);
  assert.equal(rLerNeg.statusCode, 403);

  // Laís confirma "Li e entendi" no aviso geral (2x para testar idempotência)
  const rLer1 = criarResMock();
  await rotas.ler(lais, { method: "POST", body: { id: idGeral } }, rLer1);
  assert.equal(rLer1.statusCode, 200);
  const rLer2 = criarResMock();
  await rotas.ler(lais, { method: "POST", body: { id: idGeral } }, rLer2);
  assert.equal(rLer2.statusCode, 200);
  assert.equal(db.leituras.length, 1);

  // Novo feed da Laís: aviso saiu de pendentes e foi para avisosLidosVigentes
  const rFeedLais2 = criarResMock();
  await rotas.feed(lais, { method: "GET", query: {} }, rFeedLais2);
  assert.equal(rFeedLais2.body.avisosPendentes.length, 0);
  assert.equal(rFeedLais2.body.avisosLidosVigentes.length, 1);
  assert.equal(rFeedLais2.body.totalNaoLidas, 1);

  // Gestão consulta detalhe nominal de leituras do aviso geral
  const rLeit = criarResMock();
  await rotas.leituras(gestao, { method: "GET", query: { id: idGeral } }, rLeit);
  assert.equal(rLeit.statusCode, 200);
  assert.equal(rLeit.body.totalLidos, 1);
  assert.equal(rLeit.body.totalPendentes, 5);
  assert.equal(rLeit.body.lidos[0].login, lais.login);

  // Edição com reiniciarLeituras limpa confirmações anteriores
  const rEdit = criarResMock();
  await rotas.salvar(gestao, {
    method: "POST",
    body: { id: idGeral, titulo: "Comunicado atualizado", texto: "Mudou para 11h.", publicoTipo: "todos", dataInicio: "2026-12-01", reiniciarLeituras: true },
  }, rEdit);
  assert.equal(rEdit.statusCode, 200);
  assert.equal(rEdit.body.aviso.totalLidos, 0);

  // Encerrar aviso tira do feed de coord
  const rAlt = criarResMock();
  await rotas.alternar(gestao, { method: "POST", body: { id: idCoord, ativo: false } }, rAlt);
  assert.equal(rAlt.statusCode, 200);
  assert.equal(rAlt.body.aviso.status, "encerrado");

  const rFeedCoord = criarResMock();
  await rotas.feed(coord, { method: "GET", query: {} }, rFeedCoord);
  assert.deepEqual(rFeedCoord.body.avisosPendentes.map(a => a.id), [idGeral]);

  // Helper publicarAvisoSistema faz upsert idempotente por chaveOrigem
  const s1 = await publicarAvisoSistema(
    { titulo: "Revisar nova carteira", texto: "Checar clientes de janeiro.", publicoTipo: "perfil", publicoAlvo: ["coordenador"], origem: "carteira", chaveOrigem: "carteira:2026-12" },
    { db, listarUsuarios: async () => USUARIOS, hojeFn: () => "2026-12-01" }
  );
  const s2 = await publicarAvisoSistema(
    { titulo: "Revisar nova carteira (atualizado)", texto: "Texto atualizado.", publicoTipo: "perfil", publicoAlvo: ["coordenador"], origem: "carteira", chaveOrigem: "carteira:2026-12" },
    { db, listarUsuarios: async () => USUARIOS, hojeFn: () => "2026-12-01" }
  );
  assert.equal(s1.ok, true);
  assert.equal(s2.ok, true);
  assert.equal(s1.aviso.id, s2.aviso.id);
  assert.equal(s2.aviso.titulo, "Revisar nova carteira (atualizado)");

  // Soft-delete remove da listagem
  const rExc = criarResMock();
  await rotas.excluir(gestao, { method: "POST", body: { id: idCoord } }, rExc);
  assert.equal(rExc.statusCode, 200);

  const rList = criarResMock();
  await rotas.listar(gestao, { method: "GET", query: {} }, rList);
  assert.equal(rList.body.avisos.some(a => a.id === idCoord), false);
  assert.ok(auditorias.length >= 4);
});

test("modulos/notificacoes.js unifica avisos + menções de peças no sininho e gerencia pop-up Li e entendi / Ler depois", async () => {
  const vm = await import("node:vm");
  const src = fs.readFileSync(path.join(process.cwd(), "modulos", "notificacoes.js"), "utf8");

  const storageMap = new Map();
  const sessionStorage = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
  };

  const elementos = {};
  const mkEl = (id, tag = "div") => {
    const el = {
      id,
      tagName: tag.toUpperCase(),
      hidden: true,
      open: false,
      innerHTML: "",
      textContent: "",
      attrs: {},
      listeners: {},
      classList: {
        set: new Set(),
        add(c) { this.set.add(c); },
        remove(c) { this.set.delete(c); },
        has(c) { return this.set.has(c); },
      },
      setAttribute(k, v) { this.attrs[k] = v; if (k === "open") this.open = true; },
      removeAttribute(k) { delete this.attrs[k]; if (k === "open") this.open = false; },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      showModal() { this.open = true; },
      close() { this.open = false; },
      contains() { return false; },
    };
    if (id) elementos[id] = el;
    return el;
  };

  mkEl("qzNotifWrap");
  mkEl("qzNotifBtn", "button");
  mkEl("qzNotifBadge", "span");
  mkEl("qzNotifPop");

  const doc = {
    hidden: false,
    head: { appendChild(node) { if (node.id) elementos[node.id] = node; } },
    body: { appendChild(node) { if (node.id) elementos[node.id] = node; } },
    createElement(tag) { return mkEl("", tag); },
    getElementById(id) { return elementos[id] || null; },
    querySelector() { return null; },
    addEventListener() {},
  };

  const chamadas = [];
  let avisoConfirmado = false;
  const fetchMock = async (url, opt) => {
    chamadas.push({ url, opt });
    if (url.startsWith("/api/m?r=avi/feed")) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          versao: avisoConfirmado ? "v2" : "v1",
          avisosPendentes: avisoConfirmado ? [] : [{
            id: "av-1",
            titulo: "Comunicado importante",
            texto: "Texto do comunicado",
            dataInicio: "2026-12-01",
            dataFim: null,
            exigePopup: true,
            criadoPor: { login: "gestao", nome: "Gestão" },
            criadoEm: "2026-12-01T10:00:00.000Z",
            lido: false,
          }],
          avisosLidosVigentes: avisoConfirmado ? [{
            id: "av-1",
            titulo: "Comunicado importante",
            texto: "Texto do comunicado",
            dataInicio: "2026-12-01",
            dataFim: null,
            exigePopup: true,
            criadoPor: { login: "gestao", nome: "Gestão" },
            criadoEm: "2026-12-01T10:00:00.000Z",
            lido: true,
            lidoEm: "2026-12-01T10:05:00.000Z",
          }] : [],
          pecas: {
            acesso: true,
            pendentes: 3,
            mencoes: [{
              hid: "h1", pecaId: "p1", pecaTitulo: "Card Dezembro", clienteNome: "Gentil",
              tipo: "comentario", comentario: "@Lais revisar", em: "2026-12-01T10:01:00.000Z",
              por: { login: "coord", nome: "Marcos" },
            }],
          },
        }),
      };
    }
    if (url === "/api/m?r=avi/ler") {
      avisoConfirmado = true;
      return { ok: true, json: async () => ({ ok: true, id: "av-1", lidoEm: "2026-12-01T10:05:00.000Z" }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const win = {};
  const ctx = vm.createContext({
    window: win,
    document: doc,
    sessionStorage,
    fetch: fetchMock,
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout,
    clearTimeout,
    encodeURIComponent,
  });
  vm.runInContext(src, ctx, { filename: "modulos/notificacoes.js" });

  win.QZ_Notif.iniciar({ usuario: { login: "lais@quinzecomunicacao.com.br", nome: "Laís" } });
  await new Promise(r => setTimeout(r, 15));

  // Badge soma 1 aviso + 1 menção de peça = 2, e pop-up abre automaticamente
  assert.equal(elementos.qzNotifWrap.hidden, false);
  assert.equal(elementos.qzNotifBadge.textContent, "2");
  assert.equal(elementos.qzNotifBadge.hidden, false);
  assert.match(elementos.qzNotifPop.innerHTML, /Avisos pendentes \(1\)/);
  assert.match(elementos.qzNotifPop.innerHTML, /Peças e menções \(1\)/);
  assert.equal(elementos.qzAvisoDlg.open, true);
  assert.match(elementos.qzAvisoDlg.innerHTML, /Ler depois/);
  assert.match(elementos.qzAvisoDlg.innerHTML, /Li e entendi/);

  // Clicar "Ler depois": fecha modal, salva em sessionStorage e mantém badge = 2
  const clickDialog = (dataset) => {
    const alvo = { dataset, closest: sel => (sel === `[${Object.keys(dataset)[0]}]` ? alvo : null) };
    (elementos.qzAvisoDlg.listeners.click || []).forEach(fn => fn({ target: alvo }));
  };
  clickDialog({ "data-av-adiar": "" });
  assert.equal(elementos.qzAvisoDlg.open, false);
  assert.equal(elementos.qzNotifBadge.textContent, "2");
  assert.match(storageMap.get("qz-avisos-adiados:lais@quinzecomunicacao.com.br") || "", /av-1/);

  // Confirmar "Li e entendi" direto pelo popover do sininho -> chama avi/ler e baixa contador para 1
  const btnLer = {
    dataset: { notifLerAviso: "av-1" },
    closest: sel => (sel === "[data-notif-ler-aviso]" ? btnLer : null),
  };
  (elementos.qzNotifPop.listeners.click || []).forEach(fn => fn({ target: btnLer, preventDefault() {} }));
  await new Promise(r => setTimeout(r, 20));

  assert.equal(chamadas.some(c => c.url === "/api/m?r=avi/ler"), true);
  assert.equal(elementos.qzNotifBadge.textContent, "1");
  assert.match(elementos.qzNotifPop.innerHTML, /Avisos vigentes já lidos \(1\)/);

  win.QZ_Notif.parar();
  assert.equal(elementos.qzNotifWrap.hidden, true);
});
