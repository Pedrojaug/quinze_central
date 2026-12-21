process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ANEXOS_TAREFA,
  MAX_LINKS_TAREFA,
  montarChaveAnexoTarefa,
  validarUploadBase64Tarefa,
  chavePertenceAoUsuario,
  normalizarLinksTarefa,
  serializarAnexosPublicos,
} from "../api/_tarefas_anexos.js";
import { criarRotasTarefas } from "../api/_tarefas.js";
import { validarPathnameUploadLocal } from "../server.js";

const USUARIOS = [
  { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli", funcao: "atendimento" },
  { login: "andre@quinzecomunicacao.com.br", nome: "André", funcao: "atendimento" },
  { login: "coord@quinzecomunicacao.com.br", nome: "Well", funcao: "coordenador" },
  { login: "gestao@quinzecomunicacao.com.br", nome: "Eduardo", funcao: "mestre" },
  { login: "ana.social", nome: "Ana Social", funcao: "social" },
];

function criarResMock() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end(b) { this.raw = b; return this; },
  };
}

test("helpers de api/_tarefas_anexos.js validam tipos, chaves, links e ocultam chave interna", () => {
  const m = montarChaveAnexoTarefa({ login: "ana.social", nome: "Print Tela.PNG", dia: "2026-12-21", randHex: "aabb11" });
  assert.equal(m.chave, "tarefas/ana.social/20261221/aabb11-Print-Tela.png");
  assert.equal(m.categoria, "imagem");
  assert.equal(m.tipo, "image/png");

  const bloq = montarChaveAnexoTarefa({ login: "ana.social", nome: "script.exe", dia: "2026-12-21" });
  assert.equal(bloq.erro, "tipo_invalido");

  assert.equal(chavePertenceAoUsuario(m.chave, "ana.social"), true);
  assert.equal(chavePertenceAoUsuario(m.chave, "rilli@quinzecomunicacao.com.br"), false);
  assert.equal(chavePertenceAoUsuario("tarefas/ana.social/../outro/a.png", "ana.social"), false);
  assert.equal(chavePertenceAoUsuario("tarefas/ana.social/20261221/virus.exe", "ana.social"), false);

  const b64Png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString("base64");
  const vPng = validarUploadBase64Tarefa({ nome: "print.png", b64: `data:image/png;base64,${b64Png}` });
  assert.equal(vPng.categoria, "imagem");
  assert.equal(vPng.buf.length, 8);

  const vPdfRuim = validarUploadBase64Tarefa({ nome: "doc.pdf", b64: Buffer.from("nao-eh-pdf").toString("base64") });
  assert.equal(vPdfRuim.erro, "pdf_invalido");

  const vPdfOk = validarUploadBase64Tarefa({ nome: "doc.pdf", b64: Buffer.from("%PDF-1.7\n").toString("base64") });
  assert.equal(vPdfOk.categoria, "arquivo");

  const links = normalizarLinksTarefa([
    { url: "www.google.com/drive", rotulo: "Drive" },
    { url: "https://figma.com/file/123", rotulo: "Figma" },
    { url: "javascript:alert(1)", rotulo: "XSS" },
    { url: "https://figma.com/file/123", rotulo: "Duplicado" },
  ]);
  assert.equal(links.length, 2);
  assert.equal(links[0].url, "https://www.google.com/drive");
  assert.equal(links[0].rotulo, "Drive");
  assert.equal(links[1].url, "https://figma.com/file/123");

  const pub = serializarAnexosPublicos([
    { id: "anx-1", chave: "tarefas/ana.social/20261221/abc-foto.png", nome: "foto.png", tipo: "image/png", categoria: "imagem", tamanho: 1234 },
  ]);
  assert.equal(pub.length, 1);
  assert.equal("chave" in pub[0], false);
  assert.equal(pub[0].id, "anx-1");
  assert.equal(pub[0].tamanho, 1234);
});

test("server.js validarPathnameUploadLocal libera tarefas/<login>/ para extensões permitidas e bloqueia terceiros", () => {
  const u = { login: "ana.social", areas: ["minhas_tarefas"] };
  assert.equal(validarPathnameUploadLocal("tarefas/ana.social/20261221/abc-print.png", u).ok, true);
  assert.equal(validarPathnameUploadLocal("tarefas/ana.social/20261221/abc-relatorio.pdf", u).ok, true);
  assert.equal(validarPathnameUploadLocal("tarefas/ana.social/20261221/abc-planilha.xlsx", u).ok, true);
  assert.equal(validarPathnameUploadLocal("tarefas/rilli/20261221/abc-print.png", u).ok, false);
  assert.equal(validarPathnameUploadLocal("tarefas/ana.social/20261221/abc.exe", u).ok, false);
  assert.equal(validarPathnameUploadLocal("tarefas/ana.social/../rilli/a.png", u).ok, false);
});

test("rotas de anexos, observações, links, privacidade estrita e limpeza de binários em api/_tarefas.js", async () => {
  const docs = new Map();
  const arquivos = new Map();
  const apagados = [];
  let seq = 1;

  const rotas = criarRotasTarefas({
    listarFn: async () => [...docs.values()],
    lerFn: async (_m, _col, id) => docs.get(id) || null,
    gravarFn: async (_m, _col, id, data) => {
      const salvo = { ...data, id };
      docs.set(id, salvo);
      return salvo;
    },
    apagarFn: async (_m, _col, id) => { docs.delete(id); },
    listarPessoasFn: async () => USUARIOS,
    listarClientesFn: async () => [{ id: "cli-1", nome: "CLIENTE X" }],
    sincronizarFn: async () => {},
    hojeFn: () => "2026-12-21",
    agoraFn: () => "2026-12-21T15:30:00.000Z",
    novoIdFn: () => `id${seq++}`,
    guardarFn: async (chave, buf, _nome, tipo) => {
      arquivos.set(chave, { buf, tipo, tamanho: buf.length });
      return { chave, tipo, tamanho: buf.length };
    },
    tokenEnvioDiretoFn: async chave => ({ url: `/__blob/?pathname=${encodeURIComponent(chave)}`, headers: {}, storeId: "local" }),
    infoArquivoFn: async chave => (arquivos.has(chave) ? { tamanho: arquivos.get(chave).tamanho, tipo: arquivos.get(chave).tipo } : null),
    enviarFn: async (res, chave, nomeDownload, inline) => {
      const f = arquivos.get(chave);
      if (!f) return res.status(404).json({ code: "sem_arquivo" });
      return res.status(200).json({ enviado: true, chave, nomeDownload, inline, tamanho: f.tamanho });
    },
    apagarArquivosFn: async chaves => {
      for (const c of chaves) {
        apagados.push(c);
        arquivos.delete(c);
      }
    },
  });

  const uRilli = USUARIOS[0];
  const uAndre = USUARIOS[1];
  const uCoord = USUARIOS[2];
  const uMestre = USUARIOS[3];
  const uSocial = USUARIOS[4];

  // 1. inicio expõe limites de anexos e links
  const rIni = criarResMock();
  await rotas.inicio(uRilli, { method: "GET", query: {} }, rIni);
  assert.equal(rIni.body.maxAnexos, MAX_ANEXOS_TAREFA);
  assert.equal(rIni.body.maxLinks, MAX_LINKS_TAREFA);

  // 2. Social Media sobe print via base64 e cria tarefa privada com observações, link e anexo
  const rUp = criarResMock();
  await rotas["anexo.upload"](uSocial, {
    method: "POST",
    body: { nome: "print-ideia.png", b64: Buffer.from("PNGDATA12345").toString("base64") },
  }, rUp);
  assert.equal(rUp.statusCode, 200);
  assert.match(rUp.body.chave, /^tarefas\/ana\.social\//);

  const rCriarPriv = criarResMock();
  await rotas["tarefa.salvar"](uSocial, {
    method: "POST",
    body: {
      titulo: "Anotação secreta com print",
      descricao: "Detalhes da referência",
      observacoes: "Lembrar de conferir paleta",
      prazo: "2026-12-21",
      repetir: "semanal",
      links: [{ url: "https://example.com/ref", rotulo: "Referência" }],
      anexos: [{ chave: rUp.body.chave, nome: "print-ideia.png" }],
    },
  }, rCriarPriv);
  assert.equal(rCriarPriv.statusCode, 200);
  const tPriv = rCriarPriv.body.tarefa;
  assert.equal(tPriv.privada, true);
  assert.equal(tPriv.observacoes, "Lembrar de conferir paleta");
  assert.equal(tPriv.links.length, 1);
  assert.equal(tPriv.anexos.length, 1);
  assert.equal("chave" in tPriv.anexos[0], false, "resposta pública nunca deve vazar chave de disco");
  const aidPriv = tPriv.anexos[0].id;

  // 3. Privacidade blindada no GET tar/anexo: dona acessa, Mestre/Coordenação tomam 403!
  const rVerDona = criarResMock();
  await rotas.anexo(uSocial, { method: "GET", query: { id: tPriv.id, aid: aidPriv } }, rVerDona);
  assert.equal(rVerDona.statusCode, 200);
  assert.equal(rVerDona.body.enviado, true);
  assert.equal(rVerDona.body.inline, true);

  const rVerMestre = criarResMock();
  await rotas.anexo(uMestre, { method: "GET", query: { id: tPriv.id, aid: aidPriv } }, rVerMestre);
  assert.equal(rVerMestre.statusCode, 403);

  const rVerCoord = criarResMock();
  await rotas.anexo(uCoord, { method: "GET", query: { id: tPriv.id, aid: aidPriv } }, rVerCoord);
  assert.equal(rVerCoord.statusCode, 403);

  // 4. Recorrência preserva observacoes e links na próxima ocorrência
  const rConc = criarResMock();
  await rotas["tarefa.concluir"](uSocial, { method: "POST", body: { id: tPriv.id } }, rConc);
  assert.equal(rConc.statusCode, 200);
  assert.equal(rConc.body.proxima.observacoes, "Lembrar de conferir paleta");
  assert.equal(rConc.body.proxima.links.length, 1);
  assert.equal(rConc.body.proxima.anexos.length, 0);

  // 5. Tentativa de anexar chave de outro usuário falha com 403
  const rRoubo = criarResMock();
  await rotas["tarefa.salvar"](uRilli, {
    method: "POST",
    body: { titulo: "Tentativa", anexos: [{ chave: rUp.body.chave, nome: "roubo.png" }] },
  }, rRoubo);
  assert.equal(rRoubo.statusCode, 403);

  // 6. Fluxo com anexo.preparar (envio direto) + remoção de anexo na edição + limpeza ao excluir tarefa
  const rPrep = criarResMock();
  await rotas["anexo.preparar"](uRilli, {
    method: "POST",
    body: { nome: "proposta.pdf", tamanho: 4096 },
  }, rPrep);
  assert.equal(rPrep.statusCode, 200);
  arquivos.set(rPrep.body.chave, { buf: Buffer.from("%PDF-1.7"), tipo: "application/pdf", tamanho: 4096 });

  const rUp2 = criarResMock();
  await rotas["anexo.upload"](uRilli, {
    method: "POST",
    body: { nome: "foto2.jpg", b64: Buffer.from("JPGDATA").toString("base64") },
  }, rUp2);

  const rCriarEq = criarResMock();
  await rotas["tarefa.salvar"](uRilli, {
    method: "POST",
    body: {
      titulo: "Enviar proposta",
      clienteId: "cli-1",
      anexos: [
        { chave: rPrep.body.chave, nome: "proposta.pdf" },
        { chave: rUp2.body.chave, nome: "foto2.jpg" },
      ],
    },
  }, rCriarEq);
  assert.equal(rCriarEq.statusCode, 200);
  const tEq = rCriarEq.body.tarefa;
  assert.equal(tEq.anexos.length, 2);

  // Outro atendimento sem repasse não pode ver anexo da Rilli; Coordenador pode (tarefa não privada)
  const rAndreBloq = criarResMock();
  await rotas.anexo(uAndre, { method: "GET", query: { id: tEq.id, aid: tEq.anexos[0].id } }, rAndreBloq);
  assert.equal(rAndreBloq.statusCode, 403);

  const rCoordOk = criarResMock();
  await rotas.anexo(uCoord, { method: "GET", query: { id: tEq.id, aid: tEq.anexos[0].id } }, rCoordOk);
  assert.equal(rCoordOk.statusCode, 200);

  // Edição mantendo apenas o 1º anexo apaga o 2º arquivo do armazenamento
  const rEdit = criarResMock();
  await rotas["tarefa.salvar"](uRilli, {
    method: "POST",
    body: {
      id: tEq.id,
      titulo: "Enviar proposta v2",
      anexos: [{ id: tEq.anexos[0].id }],
    },
  }, rEdit);
  assert.equal(rEdit.statusCode, 200);
  assert.equal(rEdit.body.tarefa.anexos.length, 1);
  assert.equal(apagados.includes(rUp2.body.chave), true);

  // Exclusão da tarefa apaga o anexo restante
  const rDel = criarResMock();
  await rotas["tarefa.excluir"](uRilli, { method: "POST", body: { id: tEq.id } }, rDel);
  assert.equal(rDel.statusCode, 200);
  assert.equal(apagados.includes(rPrep.body.chave), true);
});
