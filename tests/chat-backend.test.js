process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import EventEmitter from "node:events";
import { criarRotasChat } from "../api/_chat.js";
import { resetarCacheSyncChat } from "../api/_chat_sync.js";
import {
  registrarConexaoSse,
  publicarEventoChat,
  listarOnline,
  resetarHubChat,
} from "../api/_chat_realtime.js";
import { guardar, enviar } from "../api/_arquivos.js";
import { criarServidor, validarPathnameUploadLocal } from "../server.js";

function criarResMock() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    raw: null,
    headersSent: false,
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; this.headersSent = true; return this; },
    end(b) { this.raw = b; this.headersSent = true; return this; },
  };
  return res;
}

function criarResSseMock() {
  const em = new EventEmitter();
  em.headers = {};
  em.chunks = [];
  em.headersSent = false;
  em.writableEnded = false;
  em.destroyed = false;
  em.setHeader = (k, v) => { em.headers[String(k).toLowerCase()] = v; };
  em.flushHeaders = () => { em.headersSent = true; };
  em.write = chunk => { em.chunks.push(String(chunk)); return true; };
  return em;
}

function criarDbChatMock() {
  const canais = new Map();
  const membros = new Map(); // `${canal_id}|${usuario_login}` -> row
  const mensagens = new Map();
  const leituras = new Map();

  const db = async (strings, ...vals) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    if (/^INSERT INTO chat_canais/i.test(q)) {
      if (q.includes("'geral'")) {
        canais.set("geral", {
          id: "geral", tipo: "geral", nome: "Geral", descricao: "Canal geral",
          equipe_slug: "", cliente_id: "", dm_chave: null, privado: false,
          arquivado: false, excluido: false, criado_por_login: "sistema", criado_por_nome: "Central Quinze",
          ultima_msg_em: null, ultima_msg_preview: "", ultima_msg_autor: "",
        });
        return [];
      }
      if (q.includes("'equipe'")) {
        const [id, nome, descricao, slug] = vals;
        canais.set(id, {
          id, tipo: "equipe", nome, descricao, equipe_slug: slug, cliente_id: "",
          dm_chave: null, privado: true, arquivado: false, excluido: false,
          criado_por_login: "sistema", criado_por_nome: "Central Quinze",
          ultima_msg_em: null, ultima_msg_preview: "", ultima_msg_autor: "",
        });
        return [];
      }
      if (q.includes("'cliente'")) {
        const [id, nome, descricao, clienteId] = vals;
        canais.set(id, {
          id, tipo: "cliente", nome, descricao, equipe_slug: "", cliente_id: clienteId,
          dm_chave: null, privado: false, arquivado: false, excluido: false,
          criado_por_login: "sistema", criado_por_nome: "Central Quinze",
          ultima_msg_em: null, ultima_msg_preview: "", ultima_msg_autor: "",
        });
        return [];
      }
      if (q.includes("'dm'")) {
        const [id, nome, chave, criadorLogin, criadorNome] = vals;
        const existente = [...canais.values()].find(c => c.dm_chave === chave && !c.excluido);
        if (existente) return [existente];
        const row = {
          id, tipo: "dm", nome, descricao: "", equipe_slug: "", cliente_id: "",
          dm_chave: chave, privado: true, arquivado: false, excluido: false,
          criado_por_login: criadorLogin, criado_por_nome: criadorNome,
          ultima_msg_em: null, ultima_msg_preview: "", ultima_msg_autor: "",
        };
        canais.set(id, row);
        return [row];
      }
      if (q.includes("'grupo'")) {
        const [id, nome, descricao, criadorLogin, criadorNome] = vals;
        const row = {
          id, tipo: "grupo", nome, descricao, equipe_slug: "", cliente_id: "",
          dm_chave: null, privado: true, arquivado: false, excluido: false,
          criado_por_login: criadorLogin, criado_por_nome: criadorNome,
          ultima_msg_em: null, ultima_msg_preview: "", ultima_msg_autor: "",
        };
        canais.set(id, row);
        return [row];
      }
    }

    if (/^INSERT INTO chat_membros/i.test(q)) {
      if (q.includes("DO UPDATE SET silenciado")) {
        const [canalId, login, silenciado, por] = vals;
        const k = `${canalId}|${login}`;
        const prev = membros.get(k);
        membros.set(k, {
          canal_id: canalId, usuario_login: login, papel: prev?.papel || "membro",
          silenciado: Boolean(silenciado), adicionado_por: por,
        });
        return [];
      }
      const [canalId, login, papelOrPor, maybePor] = vals;
      const papel = q.includes("'membro'") ? "membro" : papelOrPor;
      const por = q.includes("'membro'") ? papelOrPor : maybePor;
      const k = `${canalId}|${login}`;
      if (!membros.has(k)) {
        membros.set(k, { canal_id: canalId, usuario_login: login, papel, silenciado: false, adicionado_por: por });
      }
      return [];
    }

    if (/^DELETE FROM chat_membros/i.test(q)) {
      const [canalId, login] = vals;
      membros.delete(`${canalId}|${login}`);
      return [];
    }

    if (/^INSERT INTO chat_mensagens/i.test(q)) {
      const [id, canalId, autorLogin, autorNome, texto, mencoesJson, anexosJson, respostaAId] = vals;
      const row = {
        id, canal_id: canalId, autor_login: autorLogin, autor_nome: autorNome,
        texto, mencoes: JSON.parse(mencoesJson), anexos: JSON.parse(anexosJson),
        reacoes: {}, resposta_a_id: respostaAId || null,
        editada_em: null, excluida: false, criado_em: new Date().toISOString(),
      };
      mensagens.set(id, row);
      return [row];
    }

    if (/^INSERT INTO chat_leituras/i.test(q)) {
      const [canalId, login] = vals;
      const ultimaMsgId = vals.length >= 4 ? vals[3] : vals[2];
      leituras.set(`${canalId}|${login}`, {
        canal_id: canalId, usuario_login: login,
        ultimo_lido_em: new Date().toISOString(), ultima_msg_id: ultimaMsgId || "",
      });
      return [];
    }

    if (/^UPDATE chat_canais SET nome/i.test(q)) {
      const [nome, descricao, id] = vals;
      const c = canais.get(id);
      if (c) { c.nome = nome; c.descricao = descricao; }
      return c ? [c] : [];
    }

    if (/^UPDATE chat_canais SET excluido = true/i.test(q)) {
      const [id] = vals;
      const c = canais.get(id);
      if (c) c.excluido = true;
      return [];
    }

    if (/^UPDATE chat_canais SET ultima_msg_em/i.test(q)) {
      const [em, preview, autor, id] = vals;
      const c = canais.get(id);
      if (c) { c.ultima_msg_em = em; c.ultima_msg_preview = preview; c.ultima_msg_autor = autor; }
      return [];
    }

    if (/^UPDATE chat_mensagens SET texto/i.test(q)) {
      const [texto, id] = vals;
      const m = mensagens.get(id);
      if (m) { m.texto = texto; m.editada_em = new Date().toISOString(); }
      return m ? [m] : [];
    }

    if (/^UPDATE chat_mensagens SET excluida = true/i.test(q)) {
      const [id] = vals;
      const m = mensagens.get(id);
      if (m) { m.excluida = true; m.texto = ""; m.anexos = []; m.reacoes = {}; }
      return [];
    }

    if (/^UPDATE chat_mensagens SET reacoes/i.test(q)) {
      const [reacoesJson, id] = vals;
      const m = mensagens.get(id);
      if (m) m.reacoes = JSON.parse(reacoesJson);
      return [];
    }

    if (/^SELECT id FROM chat_canais WHERE tipo = 'cliente'/i.test(q)) {
      return [...canais.values()].filter(c => c.tipo === "cliente" && !c.excluido && !c.arquivado);
    }

    if (/^SELECT .* FROM chat_canais WHERE id = \?/i.test(q)) {
      const c = canais.get(vals[0]);
      return c && !c.excluido ? [c] : [];
    }

    if (/^SELECT .* FROM chat_canais WHERE dm_chave = \?/i.test(q)) {
      const c = [...canais.values()].find(x => x.dm_chave === vals[0] && !x.excluido);
      return c ? [c] : [];
    }

    if (/^SELECT .* FROM chat_canais WHERE NOT excluido/i.test(q)) {
      return [...canais.values()].filter(c => !c.excluido);
    }

    if (/^SELECT .* FROM chat_membros WHERE canal_id = \?/i.test(q)) {
      return [...membros.values()].filter(m => m.canal_id === vals[0]);
    }

    if (/^SELECT .* FROM chat_membros WHERE usuario_login = \?/i.test(q)) {
      return [...membros.values()].filter(m => m.usuario_login === vals[0]);
    }

    if (/^SELECT .* FROM chat_leituras WHERE usuario_login = \?/i.test(q)) {
      return [...leituras.values()].filter(l => l.usuario_login === vals[0]);
    }

    if (/^SELECT m\.canal_id/i.test(q)) {
      const [mencaoJson, login1, ids, login2] = vals;
      const alvoMencao = JSON.parse(mencaoJson)[0];
      const byCanal = new Map();
      for (const m of mensagens.values()) {
        if (!ids.includes(m.canal_id) || m.excluida || m.autor_login === login2) continue;
        const l = leituras.get(`${m.canal_id}|${login1}`);
        if (l && m.criado_em <= l.ultimo_lido_em) continue;
        const cur = byCanal.get(m.canal_id) || { canal_id: m.canal_id, nao_lidas: 0, mencoes_nao_lidas: 0 };
        cur.nao_lidas++;
        if ((m.mencoes || []).includes(alvoMencao)) cur.mencoes_nao_lidas++;
        byCanal.set(m.canal_id, cur);
      }
      return [...byCanal.values()];
    }

    if (/^SELECT .* FROM chat_mensagens WHERE id = \?/i.test(q)) {
      const m = mensagens.get(vals[0]);
      return m ? [m] : [];
    }

    if (/^SELECT .* FROM chat_mensagens WHERE id = ANY/i.test(q)) {
      const [ids, canalId] = vals;
      return [...mensagens.values()].filter(m => ids.includes(m.id) && m.canal_id === canalId);
    }

    if (/to_tsvector\('portuguese'/i.test(q)) {
      const [ids, termo] = vals;
      const needle = String(termo || "").toLowerCase();
      return [...mensagens.values()].filter(
        m => ids.includes(m.canal_id) && !m.excluida && m.texto.toLowerCase().includes(needle)
      );
    }

    if (/^SELECT .* FROM chat_mensagens WHERE canal_id = \?/i.test(q)) {
      const canalId = vals[0];
      return [...mensagens.values()].filter(m => m.canal_id === canalId).reverse();
    }

    return [];
  };

  return { db, canais, membros, mensagens, leituras };
}

test("hub SSE (_chat_realtime) gerencia presença online, múltiplas abas e eventos direcionados", () => {
  resetarHubChat();
  const rAna1 = criarResSseMock();
  const rAna2 = criarResSseMock();
  const rArtur = criarResSseMock();

  const offAna1 = registrarConexaoSse("ana", rAna1, { intervaloPingMs: 0 });
  assert.deepEqual(listarOnline(), ["ana"]);
  assert.equal(rAna1.headers["content-type"], "text/event-stream; charset=utf-8");
  assert.equal(rAna1.headers["x-accel-buffering"], "no");
  assert.match(rAna1.chunks[0], /event: hello/);

  const offArtur = registrarConexaoSse("artur", rArtur, { intervaloPingMs: 0 });
  assert.deepEqual(listarOnline(), ["ana", "artur"]);
  assert.match(rAna1.chunks.at(-1), /event: presenca/);

  const offAna2 = registrarConexaoSse("ana", rAna2, { intervaloPingMs: 0 });
  const entregues = publicarEventoChat(["ana"], { tipo: "mensagem", canalId: "geral" });
  assert.equal(entregues, 2); // duas abas da Ana receberam

  // Fechar uma aba da Ana mantém Ana online
  offAna1();
  assert.deepEqual(listarOnline(), ["ana", "artur"]);
  // Fechar última aba da Ana notifica offline para Artur
  offAna2();
  assert.deepEqual(listarOnline(), ["artur"]);
  assert.match(rArtur.chunks.at(-1), /"online":false/);

  offArtur();
  assert.deepEqual(listarOnline(), []);
  resetarHubChat();
});

test("rotas de api/_chat.js cobrem grupos, DMs, mensagens, reações, menções no sininho e busca", async () => {
  resetarCacheSyncChat();
  const mock = criarDbChatMock();
  const eventos = [];
  const avisos = [];
  const desativados = [];
  const arquivosSalvos = new Map();

  const equipe = [
    { login: "edu", nome: "Eduardo", funcao: "mestre", avatar: null },
    { login: "ana", nome: "Ana", funcao: "atendimento", avatar: null },
    { login: "artur", nome: "Artur", funcao: "diretor_arte", avatar: null },
    { login: "lais", nome: "Laís", funcao: "social", avatar: null },
  ];

  const rotas = criarRotasChat({
    db: mock.db,
    listarUsuarios: async () => equipe,
    listarCarteira: async () => [{ id: "ipp", nome: "IPP" }],
    publicarEvento: (dests, ev) => { eventos.push({ dests, ev }); return 1; },
    obterOnline: () => ["ana", "artur"],
    publicarAviso: async payload => { avisos.push(payload); return { ok: true }; },
    desativarAviso: async chave => { desativados.push(chave); return { ok: true }; },
    guardarArquivo: async (chave, buf, nome, tipo) => {
      arquivosSalvos.set(chave, { buf, nome, tipo });
      return { chave, tamanho: buf.length, tipo };
    },
    enviarArquivo: async (res, chave) => res.status(200).json({ baixado: chave }),
  });

  const uAna = { login: "ana", nome: "Ana", funcao: "atendimento" };
  const uEdu = { login: "edu", nome: "Eduardo", funcao: "mestre" };
  const uArtur = { login: "artur", nome: "Artur", funcao: "diretor_arte" };

  // 1. Listar canais para Ana (deve ver geral e eq:atendimento; NÃO eq:diretor_arte nem canais de cliente)
  const rCanaisAna = criarResMock();
  await rotas.canais(uAna, { method: "GET" }, rCanaisAna);
  assert.equal(rCanaisAna.statusCode, 200);
  const idsAna = rCanaisAna.body.canais.map(c => c.id);
  assert.ok(idsAna.includes("geral"));
  assert.ok(idsAna.includes("eq:atendimento"));
  assert.ok(!idsAna.includes("cli:ipp"));
  assert.ok(!rCanaisAna.body.canais.some(c => c.tipo === "cliente"));
  assert.ok(!idsAna.includes("eq:diretor_arte"));

  // Mestre vê todos os grupos de cargo
  const rCanaisEdu = criarResMock();
  await rotas.canais(uEdu, { method: "GET" }, rCanaisEdu);
  assert.ok(rCanaisEdu.body.canais.some(c => c.id === "eq:diretor_arte"));

  // 2. Criar grupo personalizado com Ana + Artur (mestre Edu NÃO entra automaticamente)
  const rGrupo = criarResMock();
  await rotas["grupo.criar"](uAna, { method: "POST", body: { nome: "Campanha Natal", membros: ["artur"] } }, rGrupo);
  assert.equal(rGrupo.statusCode, 200);
  const grupoId = rGrupo.body.canal.id;

  // Membros listados devem conter apenas os escolhidos (ana e artur), sem edu (mestre)
  const rMembros = criarResMock();
  await rotas["grupo.membros"](uAna, { method: "GET", query: { canalId: grupoId } }, rMembros);
  assert.equal(rMembros.statusCode, 200);
  assert.deepEqual(rMembros.body.membros.map(m => m.login).sort(), ["ana", "artur"]);

  // Edu (mestre) não vê o grupo na listagem de canais nem acessa seus membros
  const rCanaisEduDepois = criarResMock();
  await rotas.canais(uEdu, { method: "GET" }, rCanaisEduDepois);
  assert.ok(!rCanaisEduDepois.body.canais.some(c => c.id === grupoId));
  const rMembrosEdu = criarResMock();
  await rotas["grupo.membros"](uEdu, { method: "GET", query: { canalId: grupoId } }, rMembrosEdu);
  assert.equal(rMembrosEdu.statusCode, 403);

  // 3. Enviar mensagem com @Artur e anexo de áudio
  const rAnexo = criarResMock();
  await rotas.anexo(uAna, {
    method: "POST",
    body: {
      canalId: grupoId,
      nome: "voz.webm",
      tipo: "audio/webm",
      categoria: "audio",
      duracaoSeg: 12,
      dados: Buffer.from("audio-fake").toString("base64"),
    },
  }, rAnexo);
  assert.equal(rAnexo.statusCode, 200);
  assert.equal(rAnexo.body.anexo.categoria, "audio");

  const rEnv = criarResMock();
  await rotas.enviar(uAna, {
    method: "POST",
    body: {
      canalId: grupoId,
      texto: "Oi @Artur, confere esse áudio da campanha!",
      mencoes: ["artur"],
      anexos: [rAnexo.body.anexo],
    },
  }, rEnv);
  assert.equal(rEnv.statusCode, 200);
  const msgId = rEnv.body.mensagem.id;
  // Gerou notificação no sininho para Artur (menção)
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].origem, "chat");
  assert.deepEqual(avisos[0].publicoAlvo, ["artur"]);

  // 4. Reagir à mensagem e buscar por texto
  const rReag = criarResMock();
  await rotas.reagir(uArtur, { method: "POST", body: { id: msgId, emoji: "🔥" } }, rReag);
  assert.equal(rReag.statusCode, 200);
  assert.equal(rReag.body.reacoes["🔥"][0].login, "artur");

  const rBusca = criarResMock();
  await rotas.buscar(uArtur, { method: "GET", query: { q: "campanha" } }, rBusca);
  assert.equal(rBusca.statusCode, 200);
  assert.equal(rBusca.body.itens.length, 1);

  // 5. Marcar como lido desativa aviso do sininho
  const rLer = criarResMock();
  await rotas.ler(uArtur, { method: "POST", body: { canalId: grupoId, ultimaMsgId: msgId } }, rLer);
  assert.equal(rLer.statusCode, 200);
  assert.ok(desativados.includes(`chat:${grupoId}:artur`));

  // 6. DM idempotente (não duplica)
  const rDm1 = criarResMock();
  await rotas.dm(uAna, { method: "POST", body: { login: "artur" } }, rDm1);
  const rDm2 = criarResMock();
  await rotas.dm(uArtur, { method: "POST", body: { login: "ana" } }, rDm2);
  assert.equal(rDm1.body.canal.id, rDm2.body.canal.id);

  // 7. Membro não-admin (Artur) e mestre fora do grupo (Edu) não podem excluir grupo da Ana; criadora (Ana) pode
  const rExcNeg = criarResMock();
  await rotas["grupo.excluir"](uArtur, { method: "POST", body: { canalId: grupoId } }, rExcNeg);
  assert.equal(rExcNeg.statusCode, 403);
  const rExcEduNeg = criarResMock();
  await rotas["grupo.excluir"](uEdu, { method: "POST", body: { canalId: grupoId } }, rExcEduNeg);
  assert.equal(rExcEduNeg.statusCode, 403);
  const rExcOk = criarResMock();
  await rotas["grupo.excluir"](uAna, { method: "POST", body: { canalId: grupoId } }, rExcOk);
  assert.equal(rExcOk.statusCode, 200);
  assert.ok(eventos.length > 0);
});

test("api/_arquivos.js suporta HTTP Range 206 para streaming de áudio/vídeo local e server.js valida SSE + upload chat", async () => {
  const tmpArqs = fs.mkdtempSync(path.join(os.tmpdir(), "qz-chat-range-"));
  const prevTok = process.env.BLOB_READ_WRITE_TOKEN;
  const prevDir = process.env.ARQUIVOS_DIR;
  try {
    delete process.env.BLOB_READ_WRITE_TOKEN;
    process.env.ARQUIVOS_DIR = tmpArqs;

    const conteudo = Buffer.from("0123456789abcdefghij");
    await guardar("chat/ana/geral/ca-1-voz.m4a", conteudo, "voz.m4a", "audio/mp4");

    const res206 = criarResMock();
    await enviar(res206, "chat/ana/geral/ca-1-voz.m4a", "voz.m4a", true, {
      req: { headers: { range: "bytes=4-9" } },
      cacheavel: true,
    });
    assert.equal(res206.statusCode, 206);
    assert.equal(res206.headers["accept-ranges"], "bytes");
    assert.equal(res206.headers["content-range"], "bytes 4-9/20");
    assert.equal(res206.raw.toString(), "456789");

    const res416 = criarResMock();
    await enviar(res416, "chat/ana/geral/ca-1-voz.m4a", "voz.m4a", true, {
      req: { headers: { range: "bytes=99-120" } },
    });
    assert.equal(res416.statusCode, 416);

    // Pathname de upload local no chat
    assert.equal(validarPathnameUploadLocal("chat/ana/geral/ca-1-foto.png", { login: "ana" }).ok, true);
    assert.equal(validarPathnameUploadLocal("chat/outro/geral/ca-1-foto.png", { login: "ana" }).status, 403);
    assert.equal(validarPathnameUploadLocal("chat/ana/geral/ca-1-virus.exe", { login: "ana" }).status, 403);

    // Endpoint /api/chat/stream exige sessão (401 sem login)
    const srv = criarServidor({
      arquivosDir: tmpArqs,
      exigirSessao: async (_req, res) => {
        res.status(401).json({ error: "unauthorized" });
        return null;
      },
    });
    await new Promise(resolve => srv.listen(0, "127.0.0.1", resolve));
    const { port } = srv.address();
    try {
      const r401 = await fetch(`http://127.0.0.1:${port}/api/chat/stream`);
      assert.equal(r401.status, 401);
    } finally {
      await new Promise(resolve => srv.close(resolve));
    }
  } finally {
    if (prevTok === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
    else process.env.BLOB_READ_WRITE_TOKEN = prevTok;
    if (prevDir === undefined) delete process.env.ARQUIVOS_DIR;
    else process.env.ARQUIVOS_DIR = prevDir;
    fs.rmSync(tmpArqs, { recursive: true, force: true });
  }
});
