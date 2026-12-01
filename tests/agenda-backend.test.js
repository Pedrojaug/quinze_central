process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { dividirComandosSql, listarMigrations } from "../scripts/migrate.js";
import {
  TIPOS_AGENDA,
  agNormalizarFim,
  agSlotBounds,
  detectarConflitos,
  extrairUrlOnline,
  normalizarParticipantesInput,
  podeGerenciarEvento,
  podeGerenciarTodosAgenda,
  podeVerAgenda,
  resolverParticipanteLegado,
  validarEventoAgenda,
  validarMovimentacaoAgenda,
  validarUrlIcal,
} from "../api/_agenda_regras.js";
import {
  MIGRACAO_AGENDA_PATH,
  converterDocLegadoParaEvento,
  mesclarFeedsParaResposta,
} from "../api/_agenda_migracao.js";
import { criarRotasAgenda } from "../api/_agenda.js";

const USUARIOS_BASE = [
  { login: "equipe.inteligentte", nome: "Equipe Inteligentte", funcao: "mestre", avatar: null },
  { login: "eduardo@quinze.com", nome: "Eduardo", funcao: "mestre", avatar: null },
  { login: "igor.calado", nome: "Igor Calado", funcao: "coordenador", avatar: null },
  { login: "lais@quinze.com", nome: "Laís Marinho", funcao: "atendimento", avatar: null },
  { login: "rilli@quinze.com", nome: "Rilli", funcao: "atendimento", avatar: null },
  { login: "gabriel.da", nome: "Gabriel Silva", funcao: "diretor_arte", avatar: null },
  { login: "gabriel.at", nome: "Gabriel Costa", funcao: "atendimento", avatar: null },
];

function criarResMock() {
  const res = { statusCode: 200, body: null, headersSent: false };
  res.status = c => { res.statusCode = c; return res; };
  res.json = b => { res.body = b; res.headersSent = true; return res; };
  return res;
}

// Simulador SQL em memória para validar contratos completos de api/_agenda.js sem banco real.
function criarDbMock({ docsIniciais = [] } = {}) {
  const docs = new Map(docsIniciais.map(d => [d.path, { ...d, deleted: false }]));
  const eventos = new Map();
  const participantes = [];
  let seqPart = 1;
  let consultasMigracao = 0;

  const db = async (strings, ...vals) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    if (q.startsWith("SELECT 1 FROM docs WHERE path =")) {
      const p = vals[0];
      const doc = docs.get(p);
      return doc && !doc.deleted ? [{ "?column?": 1 }] : [];
    }

    if (q.startsWith("SELECT id, data FROM docs WHERE parent = 'agenda'")) {
      consultasMigracao++;
      return [...docs.values()]
        .filter(d => d.parent === "agenda" && !d.deleted)
        .map(d => ({ id: d.id, data: d.data }));
    }

    if (q.startsWith("SELECT data FROM docs WHERE path = 'config/agenda'")) {
      const doc = docs.get("config/agenda");
      return doc && !doc.deleted ? [{ data: doc.data }] : [];
    }

    if (q.startsWith("INSERT INTO docs (path, parent, id, data)")) {
      if (q.includes("'config/agenda'")) {
        docs.set("config/agenda", { path: "config/agenda", parent: "config", id: "agenda", data: JSON.parse(vals[0]), deleted: false });
      } else {
        docs.set(vals[0], { path: vals[0], parent: "config", id: "agenda_migrado_v1", data: JSON.parse(vals[1]), deleted: false });
      }
      return [];
    }

    if (q.startsWith("INSERT INTO agenda_eventos") && q.includes("ON CONFLICT (id) DO NOTHING")) {
      const [id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em] = vals;
      if (eventos.has(id)) return [];
      const row = {
        id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em, excluido: false,
      };
      eventos.set(id, row);
      return [{ id }];
    }

    if (q.startsWith("INSERT INTO agenda_eventos")) {
      const [id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome] = vals;
      const agora = new Date().toISOString();
      const row = {
        id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
        criado_em: agora, atualizado_em: agora, excluido: false,
      };
      eventos.set(id, row);
      return [{ ...row }];
    }

    if (q.startsWith("UPDATE agenda_eventos SET titulo =")) {
      const [titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        atualizado_por_login, atualizado_por_nome, id] = vals;
      const atual = eventos.get(id);
      if (!atual || atual.excluido) return [];
      Object.assign(atual, {
        titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim, local, url_online, obs,
        atualizado_por_login, atualizado_por_nome, atualizado_em: new Date().toISOString(),
      });
      return [{ ...atual }];
    }

    if (q.startsWith("UPDATE agenda_eventos SET data_dia =")) {
      const [data_dia, hora_inicio, hora_fim, atualizado_por_login, atualizado_por_nome, id] = vals;
      const atual = eventos.get(id);
      if (!atual || atual.excluido) return [];
      Object.assign(atual, {
        data_dia, hora_inicio, hora_fim, atualizado_por_login, atualizado_por_nome,
        atualizado_em: new Date().toISOString(),
      });
      return [{ ...atual }];
    }

    if (q.startsWith("UPDATE agenda_eventos SET excluido = true")) {
      const [atualizado_por_login, atualizado_por_nome, id] = vals;
      const atual = eventos.get(id);
      if (!atual || atual.excluido) return [];
      atual.excluido = true;
      atual.atualizado_por_login = atualizado_por_login;
      atual.atualizado_por_nome = atualizado_por_nome;
      atual.atualizado_em = new Date().toISOString();
      return [];
    }

    if (q.startsWith("DELETE FROM agenda_participantes WHERE evento_id =")) {
      const eventoId = vals[0];
      for (let i = participantes.length - 1; i >= 0; i--) {
        if (participantes[i].evento_id === eventoId) participantes.splice(i, 1);
      }
      return [];
    }

    if (q.startsWith("INSERT INTO agenda_participantes")) {
      const [eventoId, jsonStr] = vals;
      const arr = JSON.parse(jsonStr);
      for (const x of arr) {
        participantes.push({
          id: seqPart++,
          evento_id: eventoId,
          usuario_login: x.usuario_login ? x.usuario_login : null,
          nome_exibicao: x.nome_exibicao,
        });
      }
      return [];
    }

    if (q.startsWith("SELECT evento_id, usuario_login, nome_exibicao FROM agenda_participantes")) {
      const ids = new Set(vals[0]);
      return participantes.filter(p => ids.has(p.evento_id)).sort((a, b) => a.id - b.id);
    }

    if (q.includes("FROM agenda_eventos WHERE id =")) {
      const ev = eventos.get(vals[0]);
      return ev && !ev.excluido ? [{ ...ev }] : [];
    }

    if (q.includes("FROM agenda_eventos WHERE NOT excluido")) {
      const [de, ate] = vals;
      return [...eventos.values()]
        .filter(e => !e.excluido && e.data_dia >= de && e.data_dia <= ate)
        .sort((a, b) => a.data_dia.localeCompare(b.data_dia) || a.hora_inicio.localeCompare(b.hora_inicio) || a.id.localeCompare(b.id))
        .map(e => ({ ...e }));
    }

    throw new Error("Consulta SQL não tratada no mock: " + q);
  };

  return { db, docs, eventos, participantes, getConsultasMigracao: () => consultasMigracao };
}

test("migration 009_criar_agenda.sql segue convenção e contém apenas comandos SQL válidos", () => {
  const lista = listarMigrations(path.join(process.cwd(), "migrations"));
  const m009 = lista.find(m => m.versao === 9);
  assert.ok(m009, "Migration 009 deve existir");
  assert.equal(m009.arquivo, "009_criar_agenda.sql");
  const sqlTxt = fs.readFileSync(m009.caminho, "utf8");
  const cmds = dividirComandosSql(sqlTxt);
  assert.ok(cmds.length >= 6);
  assert.match(sqlTxt, /CREATE TABLE IF NOT EXISTS agenda_eventos/i);
  assert.match(sqlTxt, /CREATE TABLE IF NOT EXISTS agenda_participantes/i);
});

test("validarEventoAgenda aceita segunda a domingo e horários 00h-23h59, rejeitando entradas inválidas", () => {
  const base = {
    titulo: "Gravação externa de sábado",
    tipo: "gravacao",
    dataDia: "2026-11-28", // sábado
    horaInicio: "04:45",
    horaFim: "07:20",
    participantes: [{ usuarioLogin: "rilli@quinze.com" }],
    local: "meet.google.com/abc-defg-hij",
  };
  const okSab = validarEventoAgenda(base, USUARIOS_BASE);
  assert.equal(okSab.ok, true);
  assert.equal(okSab.dados.urlOnline, "https://meet.google.com/abc-defg-hij");
  assert.equal(okSab.dados.participantes[0].usuarioLogin, "rilli@quinze.com");

  const okDom = validarEventoAgenda({ ...base, dataDia: "2026-11-29", horaInicio: "22:00", horaFim: "23:59" }, USUARIOS_BASE);
  assert.equal(okDom.ok, true);

  assert.equal(validarEventoAgenda({ ...base, titulo: "   " }, USUARIOS_BASE).campo, "titulo");
  assert.equal(validarEventoAgenda({ ...base, tipo: "inexistente" }, USUARIOS_BASE).campo, "tipo");
  assert.equal(validarEventoAgenda({ ...base, dataDia: "2026-02-30" }, USUARIOS_BASE).campo, "dataDia");
  assert.equal(validarEventoAgenda({ ...base, horaInicio: "25:00" }, USUARIOS_BASE).campo, "horaInicio");
  assert.equal(validarEventoAgenda({ ...base, horaInicio: "10:00", horaFim: "10:00" }, USUARIOS_BASE).campo, "horaFim");
  assert.equal(validarEventoAgenda({ ...base, participantes: [] }, USUARIOS_BASE).campo, "participantes");

  assert.equal(validarMovimentacaoAgenda({ id: "r-1", dataDia: "2026-11-29", horaInicio: "08:00", horaFim: "09:00" }).ok, true);
  assert.equal(validarMovimentacaoAgenda({ id: "../x", dataDia: "2026-11-29", horaInicio: "08:00", horaFim: "09:00" }).ok, false);
});

test("permissões da Agenda: todos com aba acessam; edição restrita a criador, mestre, gestão e coordenação", () => {
  const mestre = { login: "eduardo@quinze.com", funcao: "mestre", abas: [] };
  const gestao = { login: "gestora", funcao: "gestao", abas: ["agenda"] };
  const coord = { login: "igor.calado", funcao: "coordenador", abas: ["agenda"] };
  const atend = { login: "lais@quinze.com", funcao: "atendimento", abas: ["agenda"] };
  const da = { login: "gabriel.da", funcao: "diretor_arte", abas: ["agenda"] };
  const semAba = { login: "pers", funcao: "personalizado", abas: ["fila"] };

  assert.equal(podeVerAgenda(mestre), true);
  assert.equal(podeVerAgenda(da), true);
  assert.equal(podeVerAgenda(semAba), false);

  assert.equal(podeGerenciarTodosAgenda(mestre), true);
  assert.equal(podeGerenciarTodosAgenda(gestao), true);
  assert.equal(podeGerenciarTodosAgenda(coord), true);
  assert.equal(podeGerenciarTodosAgenda(atend), false);
  assert.equal(podeGerenciarTodosAgenda(da), false);

  const evDaLais = { id: "r-1", criado_por_login: "lais@quinze.com" };
  assert.equal(podeGerenciarEvento(atend, evDaLais), true);
  assert.equal(podeGerenciarEvento(da, evDaLais), false);
  assert.equal(podeGerenciarEvento(coord, evDaLais), true);
  assert.equal(podeGerenciarEvento(gestao, evDaLais), true);
  assert.equal(podeGerenciarEvento(mestre, evDaLais), true);

  // Evento legado sem criador gravado: apenas Mestre, Gestão e Coordenação
  const evLegado = { id: "r-old", criado_por_login: "" };
  assert.equal(podeGerenciarEvento(atend, evLegado), false);
  assert.equal(podeGerenciarEvento(da, evLegado), false);
  assert.equal(podeGerenciarEvento(coord, evLegado), true);
  assert.equal(podeGerenciarEvento(gestao, evLegado), true);
  assert.equal(podeGerenciarEvento(mestre, evLegado), true);
});

test("resolução de participantes legados, deduplicação e bloqueio de conta técnica", () => {
  assert.deepEqual(resolverParticipanteLegado("LAÍS", USUARIOS_BASE), {
    usuarioLogin: "lais@quinze.com",
    nomeExibicao: "Laís Marinho",
  });
  assert.deepEqual(resolverParticipanteLegado("RILLI", USUARIOS_BASE), {
    usuarioLogin: "rilli@quinze.com",
    nomeExibicao: "Rilli",
  });
  // Primeiro nome ambíguo ("Gabriel") não vincula no chute
  assert.deepEqual(resolverParticipanteLegado("Gabriel", USUARIOS_BASE), {
    usuarioLogin: null,
    nomeExibicao: "Gabriel",
  });
  // Nome completo desambigua corretamente
  assert.deepEqual(resolverParticipanteLegado("Gabriel Silva", USUARIOS_BASE), {
    usuarioLogin: "gabriel.da",
    nomeExibicao: "Gabriel Silva",
  });
  // Conta técnica nunca é vinculada
  assert.equal(resolverParticipanteLegado("equipe.inteligentte", USUARIOS_BASE).usuarioLogin, null);

  const norm = normalizarParticipantesInput(
    ["LAÍS", { usuarioLogin: "lais@quinze.com" }, "Cliente Convidado", "cliente convidado"],
    USUARIOS_BASE
  );
  assert.equal(norm.length, 2);
  assert.equal(norm[0].usuarioLogin, "lais@quinze.com");
  assert.equal(norm[1].usuarioLogin, null);
});

test("detectarConflitos identifica sobreposições reais sem falso positivo em reuniões adjacentes", () => {
  const existentes = [
    {
      id: "ev-1",
      titulo: "Alinhamento A",
      dataDia: "2026-12-02",
      horaInicio: "09:00",
      horaFim: "10:00",
      clienteNome: "Consult",
      participantes: [{ usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís Marinho" }],
    },
    {
      id: "ev-2",
      titulo: "Reunião cancelada",
      dataDia: "2026-12-02",
      horaInicio: "09:30",
      horaFim: "10:30",
      excluido: true,
      participantes: [{ usuarioLogin: "rilli@quinze.com", nomeExibicao: "Rilli" }],
    },
  ];

  // Sobreposição real
  const conf = detectarConflitos(
    {
      dataDia: "2026-12-02",
      horaInicio: "09:30",
      horaFim: "10:30",
      participantes: [
        { usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís Marinho" },
        { usuarioLogin: "rilli@quinze.com", nomeExibicao: "Rilli" },
      ],
    },
    existentes
  );
  assert.equal(conf.length, 1);
  assert.equal(conf[0].participante.usuarioLogin, "lais@quinze.com");
  assert.equal(conf[0].evento.id, "ev-1");

  // Adjacente (10:00-11:00 depois de 09:00-10:00): sem conflito
  const adj = detectarConflitos(
    {
      dataDia: "2026-12-02",
      horaInicio: "10:00",
      horaFim: "11:00",
      participantes: [{ usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís Marinho" }],
    },
    existentes
  );
  assert.equal(adj.length, 0);

  // Edição do próprio evento não gera auto-conflito
  const proprio = detectarConflitos(
    {
      id: "ev-1",
      dataDia: "2026-12-02",
      horaInicio: "09:00",
      horaFim: "10:30",
      participantes: [{ usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís Marinho" }],
    },
    existentes
  );
  assert.equal(proprio.length, 0);
});

test("URLs online, validação anti-SSRF de iCal, slotBounds, normalização de fim e conversão legada", () => {
  assert.equal(extrairUrlOnline("Sala: https://meet.google.com/xyz-123."), "https://meet.google.com/xyz-123");
  assert.equal(extrairUrlOnline("javascript:alert(1)"), "");

  assert.deepEqual(validarUrlIcal("webcal://calendar.google.com/cal.ics"), {
    ok: true,
    url: "https://calendar.google.com/cal.ics",
  });
  assert.equal(validarUrlIcal("http://calendar.google.com/cal.ics").ok, false);
  assert.equal(validarUrlIcal("https://localhost/cal.ics").ok, false);
  assert.equal(validarUrlIcal("https://127.0.0.1/cal.ics").ok, false);
  assert.equal(validarUrlIcal("https://intranet.local/cal.ics").ok, false);

  assert.deepEqual(agSlotBounds([]), { slotMinTime: "04:00:00", slotMaxTime: "23:00:00" });
  assert.deepEqual(agSlotBounds([{ horaInicio: "02:30", horaFim: "23:30" }]), {
    slotMinTime: "02:00:00",
    slotMaxTime: "24:00:00",
  });
  assert.deepEqual(
    agNormalizarFim(new Date(2026, 10, 25, 23, 0), new Date(2026, 10, 26, 0, 30)),
    { fimHora: "23:59", fimIso: "2026-11-25T23:59" }
  );

  const conv = converterDocLegadoParaEvento(
    "r-legado1",
    {
      titulo: "Alinhamento antigo",
      atendentes: ["LAÍS", "EXTERNO"],
      cliente: "Consult",
      inicio: "2026-11-20T14:00",
      fim: "2026-11-20T15:30",
      local: "meet.jit.si/Quinze-Teste",
      obs: "Pauta antiga",
    },
    USUARIOS_BASE
  );
  assert.ok(conv);
  assert.equal(conv.evento.tipo, "reuniao_cliente");
  assert.equal(conv.evento.criadoPorLogin, "");
  assert.equal(conv.evento.urlOnline, "https://meet.jit.si/Quinze-Teste");
  assert.equal(conv.participantes.length, 2);
  assert.equal(conv.participantes[0].usuarioLogin, "lais@quinze.com");
  assert.equal(conv.participantes[1].usuarioLogin, null);
  assert.equal(converterDocLegadoParaEvento("r-corrompido", { titulo: "" }, USUARIOS_BASE), null);
});

test("mesclarFeedsParaResposta preserva legados e aplica permissão por usuário/gestão", () => {
  const feeds = {
    RILLI: "https://calendar.google.com/rilli.ics",
    "EXTERNO_ANTIGO": "https://calendar.google.com/ext.ics",
  };
  const paraLais = mesclarFeedsParaResposta(feeds, USUARIOS_BASE, { login: "lais@quinze.com", funcao: "atendimento" });
  const itemLais = paraLais.find(f => f.usuarioLogin === "lais@quinze.com");
  const itemRilli = paraLais.find(f => f.usuarioLogin === "rilli@quinze.com");
  const itemExt = paraLais.find(f => f.chave === "EXTERNO_ANTIGO");
  assert.equal(itemLais.podeEditar, true);
  assert.equal(itemRilli.url, "https://calendar.google.com/rilli.ics");
  assert.equal(itemRilli.podeEditar, false);
  assert.equal(itemExt.legado, true);
  assert.equal(itemExt.podeEditar, false);

  const paraCoord = mesclarFeedsParaResposta(feeds, USUARIOS_BASE, { login: "igor.calado", funcao: "coordenador" });
  assert.equal(paraCoord.every(f => f.podeEditar), true);
});

test("rotas de api/_agenda.js executam backfill idempotente, CRUD com permissões, conflitos e feeds", async () => {
  const mock = criarDbMock({
    docsIniciais: [
      {
        path: "agenda/r-antigo",
        parent: "agenda",
        id: "r-antigo",
        data: {
          titulo: "Reunião pré-migração",
          atendentes: ["RILLI"],
          cliente: "Consult",
          inicio: "2026-12-01T09:00",
          fim: "2026-12-01T10:00",
          local: "Sala 1",
        },
      },
      {
        path: "config/agenda",
        parent: "config",
        id: "agenda",
        data: { feeds: { RILLI: "https://calendar.google.com/rilli.ics" } },
      },
    ],
  });
  const auditorias = [];
  const rotas = criarRotasAgenda({
    db: mock.db,
    listarUsuarios: async () => USUARIOS_BASE,
    listarClientes: async () => [{ id: "cli_1", nome: "Consult" }],
    registrarAuditoria: async (...args) => { auditorias.push(args); },
    hojeFn: () => "2026-12-01",
  });

  const uLais = { login: "lais@quinze.com", nome: "Laís Marinho", funcao: "atendimento", abas: ["agenda"] };
  const uGabriel = { login: "gabriel.da", nome: "Gabriel Silva", funcao: "diretor_arte", abas: ["agenda"] };
  const uCoord = { login: "igor.calado", nome: "Igor Calado", funcao: "coordenador", abas: ["agenda"] };
  const uSemAcesso = { login: "pers", nome: "Pers", funcao: "personalizado", abas: ["fila"] };

  // Sem acesso -> 403
  const rNeg = criarResMock();
  await rotas.inicio(uSemAcesso, { method: "GET", query: {} }, rNeg);
  assert.equal(rNeg.statusCode, 403);

  // inicio roda backfill uma única vez e oculta conta técnica
  const rIni1 = criarResMock();
  await rotas.inicio(uLais, { method: "GET", query: {} }, rIni1);
  assert.equal(rIni1.statusCode, 200);
  assert.equal(rIni1.body.ok, true);
  assert.equal(rIni1.body.tipos.length, TIPOS_AGENDA.length);
  assert.equal(rIni1.body.usuarios.some(x => x.login === "equipe.inteligentte"), false);
  assert.equal(mock.docs.has(MIGRACAO_AGENDA_PATH), true);
  assert.equal(mock.eventos.has("r-antigo"), true);
  assert.equal(mock.getConsultasMigracao(), 1);

  // Segunda chamada não refaz backfill
  const rIni2 = criarResMock();
  await rotas.inicio(uGabriel, { method: "GET", query: {} }, rIni2);
  assert.equal(rIni2.statusCode, 200);
  assert.equal(mock.getConsultasMigracao(), 1);

  // Criar evento no sábado sobrepondo ou não com outro
  const rCriar = criarResMock();
  await rotas["evento.salvar"](
    uLais,
    {
      method: "POST",
      body: {
        titulo: "Captação cliente",
        tipo: "gravacao",
        clienteId: "cli_1",
        dataDia: "2026-12-01",
        horaInicio: "09:30",
        horaFim: "10:30",
        participantes: [{ usuarioLogin: "rilli@quinze.com" }, { usuarioLogin: "lais@quinze.com" }],
        local: "https://meet.google.com/abc-defg-hij",
      },
    },
    rCriar
  );
  assert.equal(rCriar.statusCode, 200);
  assert.equal(rCriar.body.evento.clienteNome, "Consult");
  assert.equal(rCriar.body.evento.podeEditar, true);
  assert.equal(rCriar.body.conflitos.length, 1);
  assert.equal(rCriar.body.conflitos[0].evento.id, "r-antigo");
  const novoId = rCriar.body.evento.id;

  // Terceiro (Gabriel) NÃO pode editar, mover ou excluir evento da Laís nem evento legado
  const rEditNeg = criarResMock();
  await rotas["evento.salvar"](
    uGabriel,
    {
      method: "POST",
      body: {
        id: novoId,
        titulo: "Tentativa indevida",
        dataDia: "2026-12-01",
        horaInicio: "11:00",
        horaFim: "12:00",
        participantes: [{ usuarioLogin: "gabriel.da" }],
      },
    },
    rEditNeg
  );
  assert.equal(rEditNeg.statusCode, 403);

  const rMoveNeg = criarResMock();
  await rotas["evento.mover"](
    uGabriel,
    { method: "POST", body: { id: "r-antigo", dataDia: "2026-12-05", horaInicio: "10:00", horaFim: "11:00" } },
    rMoveNeg
  );
  assert.equal(rMoveNeg.statusCode, 403);

  const rDelNeg = criarResMock();
  await rotas["evento.excluir"](uGabriel, { method: "POST", body: { id: novoId } }, rDelNeg);
  assert.equal(rDelNeg.statusCode, 403);

  // Coordenação pode mover evento legado para domingo (2026-12-06)
  const rMoveOk = criarResMock();
  await rotas["evento.mover"](
    uCoord,
    { method: "POST", body: { id: "r-antigo", dataDia: "2026-12-06", horaInicio: "10:00", horaFim: "11:00" } },
    rMoveOk
  );
  assert.equal(rMoveOk.statusCode, 200);
  assert.equal(rMoveOk.body.evento.dataDia, "2026-12-06");

  // Listagem com filtros (somenteMeus, tipo, busca)
  const rList = criarResMock();
  await rotas.eventos(
    uLais,
    { method: "GET", query: { de: "2026-12-01", ate: "2026-12-10", somenteMeus: "1", tipo: "gravacao" } },
    rList
  );
  assert.equal(rList.statusCode, 200);
  assert.equal(rList.body.eventos.length, 1);
  assert.equal(rList.body.eventos[0].id, novoId);

  // Criadora (Laís) exclui o próprio evento -> registra auditoria e sai da listagem
  const rDelOk = criarResMock();
  await rotas["evento.excluir"](uLais, { method: "POST", body: { id: novoId } }, rDelOk);
  assert.equal(rDelOk.statusCode, 200);
  assert.equal(auditorias.length, 1);
  assert.equal(auditorias[0][2], "agenda.excluir");

  const rListApos = criarResMock();
  await rotas.eventos(uLais, { method: "GET", query: { de: "2026-12-01", ate: "2026-12-10" } }, rListApos);
  assert.equal(rListApos.body.eventos.some(e => e.id === novoId), false);

  // Feeds: usuário comum só edita o próprio feed
  const rFeedNeg = criarResMock();
  await rotas["feeds.salvar"](
    uLais,
    { method: "POST", body: { feeds: { "rilli@quinze.com": "https://evil.example/a.ics" } } },
    rFeedNeg
  );
  assert.equal(rFeedNeg.statusCode, 403);

  const rFeedOk = criarResMock();
  await rotas["feeds.salvar"](
    uLais,
    { method: "POST", body: { url: "webcal://calendar.google.com/lais.ics" } },
    rFeedOk
  );
  assert.equal(rFeedOk.statusCode, 200);
  assert.equal(mock.docs.get("config/agenda").data.feeds["lais@quinze.com"], "https://calendar.google.com/lais.ics");
  assert.equal(mock.docs.get("config/agenda").data.feeds.RILLI, "https://calendar.google.com/rilli.ics");

  // Coordenação pode atualizar o mapa completo de feeds
  const rFeedCoord = criarResMock();
  await rotas["feeds.salvar"](
    uCoord,
    {
      method: "POST",
      body: {
        feeds: {
          "lais@quinze.com": "https://calendar.google.com/lais2.ics",
          "rilli@quinze.com": "https://calendar.google.com/rilli2.ics",
        },
      },
    },
    rFeedCoord
  );
  assert.equal(rFeedCoord.statusCode, 200);
  assert.equal(mock.docs.get("config/agenda").data.feeds["rilli@quinze.com"], "https://calendar.google.com/rilli2.ics");
});

test("eventoSalvar notifica apenas participantes recém-adicionados (exceto o autor)", async () => {
  const mock = criarDbMock({
    docsIniciais: [{ path: MIGRACAO_AGENDA_PATH, parent: "config", id: "agenda_migracao_009", data: { ok: true } }],
  });
  const notificacoes = [];
  const uLais = { login: "lais@quinze.com", nome: "Laís Marinho", funcao: "atendimento", abas: ["agenda"] };
  const rotas = criarRotasAgenda({
    db: mock.db,
    listarUsuarios: async () => USUARIOS_BASE,
    listarClientes: async () => [{ id: "cli_1", nome: "Consult" }],
    registrarAuditoria: async () => {},
    hojeFn: () => "2026-12-01",
    notificarParticipantes: async (payload) => {
      notificacoes.push(payload);
      return { ok: true, aviso: { id: `av-${notificacoes.length}` } };
    },
  });

  // Criação: Laís (autora) + Rilli -> apenas Rilli é notificada
  const rCriar = criarResMock();
  await rotas["evento.salvar"](
    uLais,
    {
      method: "POST",
      body: {
        titulo: "Alinhamento Criativo",
        tipo: "gravacao",
        clienteId: "cli_1",
        dataDia: "2026-12-05",
        horaInicio: "10:00",
        horaFim: "11:00",
        participantes: ["lais@quinze.com", "rilli@quinze.com"],
      },
    },
    rCriar
  );
  assert.equal(rCriar.statusCode, 200);
  assert.equal(notificacoes.length, 1);
  assert.deepEqual(notificacoes[0].publicoAlvo, ["rilli@quinze.com"]);
  assert.equal(notificacoes[0].publicoTipo, "pessoa");
  assert.equal(notificacoes[0].exigePopup, true);
  assert.equal(notificacoes[0].origem, "agenda");

  // Edição: mantém Rilli e adiciona Gabriel Silva -> apenas Gabriel Silva é notificado
  const rEditar = criarResMock();
  await rotas["evento.salvar"](
    uLais,
    {
      method: "POST",
      body: {
        id: rCriar.body.evento.id,
        titulo: "Alinhamento Criativo",
        tipo: "gravacao",
        clienteId: "cli_1",
        dataDia: "2026-12-05",
        horaInicio: "10:00",
        horaFim: "11:00",
        participantes: ["lais@quinze.com", "rilli@quinze.com", "gabriel.da"],
      },
    },
    rEditar
  );
  assert.equal(rEditar.statusCode, 200);
  assert.equal(notificacoes.length, 2);
  assert.deepEqual(notificacoes[1].publicoAlvo, ["gabriel.da"]);
});
