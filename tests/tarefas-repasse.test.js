process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  ehContaTecnicaTarefa,
  loginIgual,
  filtrarPessoasRepasse,
  resolverRepasseAoSalvar,
  validarRespostaRepasse,
  validarCancelamentoRepasse,
  serializarRepasseNotificacao,
  montarAvisoRespostaRepasse,
} from "../api/_tarefas_regras.js";
import { criarRotasTarefas, usaTarefas, podeRepasseTarefas, montarRelatorio } from "../api/_tarefas.js";
import { criarRotasAvisos } from "../api/_avisos.js";

const USUARIOS = [
  { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)", funcao: "atendimento" },
  { login: "andre@quinzecomunicacao.com.br", nome: "André", funcao: "atendimento" },
  { login: "lais@quinzecomunicacao.com.br", nome: "Laís Marinho", funcao: "atendimento" },
  { login: "coord@quinzecomunicacao.com.br", nome: "Well", funcao: "coordenador" },
  { login: "gestao@quinzecomunicacao.com.br", nome: "Eduardo", funcao: "mestre", papel: "master" },
  { login: "ana.social", nome: "Ana Social", funcao: "social" },
  { login: "dudu.da", nome: "Dudu", funcao: "diretor_arte" },
  { login: "equipe.inteligentte", nome: "Equipe Dev", funcao: "mestre" },
];

const CLIENTES = [
  { id: "cli-doces", nome: "DOCES E SALGADOS" },
  { id: "cli-dom", nome: "DOMMALT" },
];

function criarResMock() {
  return {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("filtrarPessoasRepasse inclui todos os cargos com Meu to-do liberado, respeita bloqueios e exclui conta técnica", () => {
  assert.equal(ehContaTecnicaTarefa("equipe.inteligentte"), true);
  assert.equal(loginIgual("Rilli@X.com", "rilli@x.com"), true);

  const comBloqueado = [
    ...USUARIOS,
    { login: "sem.todo", nome: "Sem Todo", funcao: "personalizado", abas: ["agenda"] },
  ];
  const elegiveis = filtrarPessoasRepasse(comBloqueado, podeRepasseTarefas);
  const logins = elegiveis.map(p => p.login);
  assert.equal(logins.includes("rilli@quinzecomunicacao.com.br"), true);
  assert.equal(logins.includes("andre@quinzecomunicacao.com.br"), true);
  assert.equal(logins.includes("coord@quinzecomunicacao.com.br"), true);
  assert.equal(logins.includes("gestao@quinzecomunicacao.com.br"), true);
  assert.equal(logins.includes("ana.social"), false);
  assert.equal(logins.includes("dudu.da"), false);
  assert.equal(logins.includes("sem.todo"), false);
  assert.equal(logins.includes("equipe.inteligentte"), false);
});

test("resolverRepasseAoSalvar cobre criação, troca de responsável, manutenção, cancelamento e bloqueio de concluída", () => {
  const pessoas = filtrarPessoasRepasse(USUARIOS, usaTarefas);
  const rilli = { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)" };
  const gestao = { login: "gestao@quinzecomunicacao.com.br", nome: "Eduardo" };
  const em = "2026-12-14T15:00:00.000Z";

  // Atendimento criando tarefa já direcionada para André -> mantém Rilli como dona e cria repasse pendente
  const cAtend = resolverRepasseAoSalvar({
    tarefaAtual: null,
    donoSolicitado: "andre@quinzecomunicacao.com.br",
    usuario: rilli,
    ehGestor: false,
    pessoas,
    novoIdFn: () => "1",
    em,
  });
  assert.equal(cAtend.ok, true);
  assert.equal(cAtend.acaoRepasse, "solicitado");
  assert.equal(cAtend.dono.login, rilli.login);
  assert.equal(cAtend.repasse.status, "pendente");
  assert.equal(cAtend.repasse.para.login, "andre@quinzecomunicacao.com.br");

  // Gestão criando tarefa para André -> atribuição direta preservada
  const cGest = resolverRepasseAoSalvar({
    tarefaAtual: null,
    donoSolicitado: "andre@quinzecomunicacao.com.br",
    usuario: gestao,
    ehGestor: true,
    pessoas,
    novoIdFn: () => "2",
    em,
  });
  assert.equal(cGest.ok, true);
  assert.equal(cGest.acaoRepasse, "atribuicao_direta");
  assert.equal(cGest.dono.login, "andre@quinzecomunicacao.com.br");
  assert.equal(cGest.repasse, null);

  // Edição mantendo mesmo destinatário pendente -> mantém repasse intacto
  const tarefaComRep = {
    id: "t1",
    status: "pendente",
    dono: rilli,
    repasse: cAtend.repasse,
  };
  const eMant = resolverRepasseAoSalvar({
    tarefaAtual: tarefaComRep,
    donoSolicitado: "andre@quinzecomunicacao.com.br",
    usuario: rilli,
    ehGestor: false,
    pessoas,
    novoIdFn: () => "3",
    em: "2026-12-14T15:05:00.000Z",
  });
  assert.equal(eMant.ok, true);
  assert.equal(eMant.acaoRepasse, "mantido");
  assert.equal(eMant.repasse.id, cAtend.repasse.id);

  // Edição voltando responsável para a dona atual -> cancela repasse pendente
  const eCanc = resolverRepasseAoSalvar({
    tarefaAtual: tarefaComRep,
    donoSolicitado: rilli.login,
    usuario: rilli,
    ehGestor: false,
    pessoas,
    novoIdFn: () => "4",
    em,
  });
  assert.equal(eCanc.ok, true);
  assert.equal(eCanc.acaoRepasse, "cancelado");
  assert.equal(eCanc.repasse, null);

  // Bloqueia repasse de tarefa concluída
  const eConc = resolverRepasseAoSalvar({
    tarefaAtual: { id: "t2", status: "concluida", dono: rilli },
    donoSolicitado: "andre@quinzecomunicacao.com.br",
    usuario: rilli,
    ehGestor: false,
    pessoas,
    em,
  });
  assert.equal(eConc.ok, false);
  assert.equal(eConc.statusHttp, 409);
});

test("validarRespostaRepasse, validarCancelamentoRepasse e montarAvisoRespostaRepasse aplicam regras de negócio", () => {
  const tarefa = {
    id: "t1",
    titulo: "2ª Capt. Doces e Salg - 14:00",
    clienteNome: "DOCES E SALGADOS",
    prazo: "2026-12-15",
    status: "pendente",
    dono: { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)" },
    repasse: {
      id: "rep-abc",
      status: "pendente",
      de: { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)" },
      para: { login: "andre@quinzecomunicacao.com.br", nome: "André" },
      solicitadoEm: "2026-12-14T15:00:00.000Z",
    },
  };

  // Terceiro não pode responder
  const rTerceiro = validarRespostaRepasse(tarefa, { decisao: "aceitar" }, { login: "lais@quinzecomunicacao.com.br", nome: "Laís" });
  assert.equal(rTerceiro.ok, false);
  assert.equal(rTerceiro.statusHttp, 403);

  // André aceita -> dono vira André e aviso notifica Rilli
  const rAc = validarRespostaRepasse(tarefa, { decisao: "aceitar" }, { login: "andre@quinzecomunicacao.com.br", nome: "André" }, "2026-12-14T15:10:00.000Z");
  assert.equal(rAc.ok, true);
  assert.equal(rAc.tarefaAtualizada.dono.login, "andre@quinzecomunicacao.com.br");
  assert.equal(rAc.tarefaAtualizada.repasse.status, "aceito");

  const avAc = montarAvisoRespostaRepasse({
    tarefa,
    decisao: "aceitar",
    respondente: { login: "andre@quinzecomunicacao.com.br", nome: "André" },
    hoje: "2026-12-14",
  });
  assert.equal(avAc.origem, "tarefas");
  assert.equal(avAc.exigePopup, true);
  assert.deepEqual(avAc.publicoAlvo, ["rilli@quinzecomunicacao.com.br"]);
  assert.match(avAc.titulo, /aceita por André/i);

  // André recusa com motivo -> dono permanece Rilli e aviso informa motivo
  const rRec = validarRespostaRepasse(tarefa, { decisao: "recusar", motivo: "Estarei em outra captação" }, { login: "andre@quinzecomunicacao.com.br", nome: "André" }, "2026-12-14T15:12:00.000Z");
  assert.equal(rRec.ok, true);
  assert.equal(rRec.tarefaAtualizada.dono.login, "rilli@quinzecomunicacao.com.br");
  assert.equal(rRec.tarefaAtualizada.repasse.status, "recusado");
  assert.equal(rRec.tarefaAtualizada.repasse.motivoRecusa, "Estarei em outra captação");

  const avRec = montarAvisoRespostaRepasse({
    tarefa,
    decisao: "recusar",
    respondente: { login: "andre@quinzecomunicacao.com.br", nome: "André" },
    motivo: "Estarei em outra captação",
    hoje: "2026-12-14",
  });
  assert.match(avRec.titulo, /recusada por André/i);
  assert.match(avRec.texto, /Estarei em outra captação/);

  // Cancelamento: terceiro bloqueado, Rilli permitida
  assert.equal(validarCancelamentoRepasse(tarefa, { login: "lais@quinzecomunicacao.com.br" }, false).statusHttp, 403);
  const rCanc = validarCancelamentoRepasse(tarefa, { login: "rilli@quinzecomunicacao.com.br" }, false);
  assert.equal(rCanc.ok, true);
  assert.equal(rCanc.tarefaAtualizada.repasse, null);

  // Serialização de notificação
  const ser = serializarRepasseNotificacao(tarefa);
  assert.equal(ser.tarefaId, "t1");
  assert.equal(ser.repasseId, "rep-abc");
  assert.equal(ser.de.nome, "Rilli :)");
});

test("rotas de api/_tarefas.js executam fluxo completo: repassar, listar convite, aceitar, recusar e cancelar", async () => {
  const mem = new Map();
  let seq = 1;
  const avisosEnviados = [];

  const rotas = criarRotasTarefas({
    listarFn: async () => [...mem.values()].map(x => ({ ...x })),
    lerFn: async (_m, _col, id) => (mem.has(id) ? { ...mem.get(id) } : null),
    gravarFn: async (_m, _col, id, data) => {
      const doc = { ...data, id };
      mem.set(id, doc);
      return { ...doc };
    },
    apagarFn: async (_m, _col, id) => { mem.delete(id); },
    listarPessoasFn: async () => USUARIOS,
    listarClientesFn: async () => CLIENTES,
    sincronizarFn: async () => {},
    hojeFn: () => "2026-12-14",
    agoraFn: () => "2026-12-14T15:00:00.000Z",
    novoIdFn: () => `id${seq++}`,
    notificarRespostaFn: async payload => { avisosEnviados.push(payload); return { ok: true }; },
  });

  const rilli = USUARIOS[0];
  const andre = USUARIOS[1];

  // 1. inicio retorna lista de colegas elegíveis (Atendimento, Coordenação, Gestão e Mestre; sem Social/DA padrão nem conta técnica)
  const rIni = criarResMock();
  await rotas.inicio(rilli, { method: "GET", query: {} }, rIni);
  assert.equal(rIni.statusCode, 200);
  assert.equal(rIni.body.pessoas.some(p => p.login === andre.login), true);
  assert.equal(rIni.body.pessoas.some(p => p.login === "coord@quinzecomunicacao.com.br"), true);
  assert.equal(rIni.body.pessoas.some(p => p.login === "ana.social"), false);
  assert.equal(rIni.body.pessoas.some(p => p.login === "dudu.da"), false);
  assert.equal(rIni.body.pessoas.some(p => p.login === "equipe.inteligentte"), false);

  // 2. Rilli cria uma tarefa para si
  const rCriar = criarResMock();
  await rotas["tarefa.salvar"](rilli, {
    method: "POST",
    body: { titulo: "2ª Capt. Doces e Salg", clienteId: "cli-doces", prazo: "2026-12-15", prioridade: "normal" },
  }, rCriar);
  assert.equal(rCriar.statusCode, 200);
  const tid = rCriar.body.tarefa.id;

  // 3. Rilli edita a tarefa trocando o responsável para André
  const rRep = criarResMock();
  await rotas["tarefa.salvar"](rilli, {
    method: "POST",
    body: { id: tid, titulo: "2ª Capt. Doces e Salg", clienteId: "cli-doces", prazo: "2026-12-16", prioridade: "alta", dono: andre.login },
  }, rRep);
  assert.equal(rRep.statusCode, 200);
  assert.equal(rRep.body.acaoRepasse, "solicitado");
  assert.equal(rRep.body.tarefa.dono.login, rilli.login);
  assert.equal(rRep.body.tarefa.repasse.status, "pendente");

  // 4. André consulta Meu to-do (visão hoje) e já recebe o convite em repassesRecebidos
  const rTarAndre = criarResMock();
  await rotas.tarefas(andre, { method: "GET", query: { visao: "hoje" } }, rTarAndre);
  assert.equal(rTarAndre.body.repassesRecebidos.length, 1);
  assert.equal(rTarAndre.body.repassesRecebidos[0].tarefaId, tid);
  assert.equal(rTarAndre.body.tarefas.length, 0);

  // 5. André aceita o repasse -> tarefa migra para André e Rilli é notificada
  const rAceite = criarResMock();
  await rotas["tarefa.repasse.responder"](andre, {
    method: "POST",
    body: { id: tid, decisao: "aceitar" },
  }, rAceite);
  assert.equal(rAceite.statusCode, 200);
  assert.equal(rAceite.body.tarefa.dono.login, andre.login);
  assert.equal(avisosEnviados.length, 1);
  assert.deepEqual(avisosEnviados[0].publicoAlvo, [rilli.login]);
  assert.match(avisosEnviados[0].titulo, /aceita por André/i);

  const rTarAndreTodas = criarResMock();
  await rotas.tarefas(andre, { method: "GET", query: { visao: "todas" } }, rTarAndreTodas);
  assert.equal(rTarAndreTodas.body.repassesRecebidos.length, 0);
  assert.equal(rTarAndreTodas.body.tarefas.length, 1);
  assert.equal(rTarAndreTodas.body.tarefas[0].id, tid);

  const rTarRilliTodas = criarResMock();
  await rotas.tarefas(rilli, { method: "GET", query: { visao: "todas" } }, rTarRilliTodas);
  assert.equal(rTarRilliTodas.body.tarefas.length, 0);

  // 6. Rilli cria nova tarefa direto para André -> André recusa com motivo -> tarefa permanece com Rilli
  const rCriar2 = criarResMock();
  await rotas["tarefa.salvar"](rilli, {
    method: "POST",
    body: { titulo: "Captação Dommalt", clienteId: "cli-dom", prazo: "2026-12-17", dono: andre.login },
  }, rCriar2);
  const tid2 = rCriar2.body.tarefa.id;
  assert.equal(rCriar2.body.acaoRepasse, "solicitado");

  const rRecusa = criarResMock();
  await rotas["tarefa.repasse.responder"](andre, {
    method: "POST",
    body: { id: tid2, decisao: "recusar", motivo: "Sem agenda nesse horário" },
  }, rRecusa);
  assert.equal(rRecusa.statusCode, 200);
  assert.equal(rRecusa.body.tarefa.dono.login, rilli.login);
  assert.equal(rRecusa.body.tarefa.repasse.status, "recusado");
  assert.equal(avisosEnviados.length, 2);
  assert.match(avisosEnviados[1].texto, /Sem agenda nesse horário/);

  // 7. Rilli repassa novamente e cancela antes da resposta
  await rotas["tarefa.salvar"](rilli, {
    method: "POST",
    body: { id: tid2, titulo: "Captação Dommalt", clienteId: "cli-dom", prazo: "2026-12-17", dono: andre.login },
  }, criarResMock());
  const rCanc = criarResMock();
  await rotas["tarefa.repasse.cancelar"](rilli, { method: "POST", body: { id: tid2 } }, rCanc);
  assert.equal(rCanc.statusCode, 200);
  assert.equal(rCanc.body.tarefa.repasse, null);
});

test("feed unificado (api/_avisos.js) e modulos/notificacoes.js integram repasses de atividades com aceite/recusa", async () => {
  // 1. Backend feed soma repassesPendentes no totalNaoLidas
  const dbStub = async (strings) => {
    const q = strings.join("?");
    if (q.includes("av_max")) return [{ av_max: "", av_cnt: "0", l_cnt: "0", l_max: "" }];
    return [];
  };
  const rotasAvi = criarRotasAvisos({
    db: dbStub,
    listarUsuarios: async () => USUARIOS,
    hojeFn: () => "2026-12-14",
    obterPecasVersao: async () => "p0",
    obterPecasNotif: async () => ({ acesso: false, mencoes: [], pendentes: 0 }),
    obterTarefasVersao: async () => "10:1",
    obterTarefasNotif: async () => ({
      acesso: true,
      repassesPendentes: [{
        tarefaId: "t1",
        repasseId: "rep-1",
        titulo: "2ª Capt. Doces e Salg",
        descricao: "Levar microfone",
        clienteNome: "DOCES E SALGADOS",
        prazo: "2026-12-15",
        de: { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)" },
        solicitadoEm: "2026-12-14T15:00:00.000Z",
      }],
    }),
  });
  const rFeed = criarResMock();
  await rotasAvi.feed(USUARIOS[1], { method: "GET", query: {} }, rFeed);
  assert.equal(rFeed.statusCode, 200);
  assert.equal(rFeed.body.totalNaoLidas, 1);
  assert.equal(rFeed.body.tarefas.repassesPendentes.length, 1);

  // 2. Frontend modulos/notificacoes.js renderiza seção de repasses, abre pop-up e envia aceite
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
      classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, has(c) { return this.set.has(c); } },
      setAttribute(k, v) { this.attrs[k] = v; if (k === "open") this.open = true; },
      removeAttribute(k) { delete this.attrs[k]; if (k === "open") this.open = false; },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      querySelector() { return null; },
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

  let aceito = false;
  const chamadas = [];
  const eventosDisparados = [];
  const fetchMock = async (url, opt) => {
    chamadas.push({ url, opt });
    if (url.startsWith("/api/m?r=avi/feed")) {
      return {
        ok: true,
        json: async () => ({
          ok: true,
          versao: aceito ? "v2" : "v1",
          avisosPendentes: [],
          avisosLidosVigentes: [],
          pecas: { acesso: false, mencoes: [], pendentes: 0 },
          tarefas: {
            acesso: true,
            repassesPendentes: aceito ? [] : [{
              tarefaId: "t1",
              repasseId: "rep-1",
              titulo: "2ª Capt. Doces e Salg",
              descricao: "Levar microfone",
              clienteNome: "DOCES E SALGADOS",
              prazo: "2026-12-15",
              de: { login: "rilli@quinzecomunicacao.com.br", nome: "Rilli :)" },
              solicitadoEm: "2026-12-14T15:00:00.000Z",
            }],
          },
        }),
      };
    }
    if (url === "/api/m?r=tar/tarefa.repasse.responder") {
      aceito = true;
      return { ok: true, json: async () => ({ ok: true, decisao: "aceitar" }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const win = {
    dispatchEvent(ev) { eventosDisparados.push(ev.type); },
  };
  const ctx = vm.createContext({
    window: win,
    document: doc,
    sessionStorage,
    fetch: fetchMock,
    CustomEvent: class CustomEvent { constructor(type) { this.type = type; } },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout,
    clearTimeout,
    encodeURIComponent,
  });
  vm.runInContext(src, ctx, { filename: "modulos/notificacoes.js" });

  win.QZ_Notif.iniciar({ usuario: { login: "andre@quinzecomunicacao.com.br", nome: "André" } });
  await new Promise(r => setTimeout(r, 15));

  assert.equal(elementos.qzNotifBadge.textContent, "1");
  assert.match(elementos.qzNotifPop.innerHTML, /Atividades repassadas \(1\)/);
  assert.equal(elementos.qzAvisoDlg.open, true);
  assert.match(elementos.qzAvisoDlg.innerHTML, /Atividade repassada/);
  assert.match(elementos.qzAvisoDlg.innerHTML, /Aceitar atividade/);

  // Clicar Aceitar no diálogo
  const btnAc = {
    dataset: { repResponder: "aceitar", repTid: "t1" },
    closest: sel => (sel === "[data-rep-responder]" ? btnAc : null),
  };
  (elementos.qzAvisoDlg.listeners.click || []).forEach(fn => fn({ target: btnAc }));
  await new Promise(r => setTimeout(r, 20));

  assert.equal(chamadas.some(c => c.url === "/api/m?r=tar/tarefa.repasse.responder"), true);
  assert.equal(elementos.qzAvisoDlg.open, false);
  assert.equal(elementos.qzNotifBadge.hidden, true);
  assert.equal(eventosDisparados.includes("qz:tarefas-atualizadas"), true);

  win.QZ_Notif.parar();
});

test("tarefas privadas no Meu to-do: isoladas até de mestre/coordenação, obrigatórias p/ social/DA e excluídas do Relatório das 20h", async () => {
  const banco = new Map();
  let seq = 1;
  const rotas = criarRotasTarefas({
    listarFn: async () => [...banco.values()],
    lerFn: async (_m, _col, id) => banco.get(id) || null,
    gravarFn: async (_m, _col, id, doc) => {
      const salvo = { ...doc, id };
      banco.set(id, salvo);
      return salvo;
    },
    apagarFn: async (_m, _col, id) => { banco.delete(id); },
    listarPessoasFn: async () => USUARIOS,
    listarClientesFn: async () => CLIENTES,
    sincronizarFn: async () => {},
    hojeFn: () => "2026-12-21",
    agoraFn: () => "2026-12-21T15:00:00.000Z",
    novoIdFn: () => `priv${seq++}`,
  });

  const uAtend = USUARIOS[0]; // rilli (atendimento)
  const uCoord = USUARIOS[3]; // well (coordenador)
  const uMestre = USUARIOS[4]; // edu (mestre)
  const uSocial = USUARIOS[5]; // ana.social (social)

  // 1. Social Media recebe somentePrivada: true e qualquer tarefa criada é forçada como privada
  const rIniSm = criarResMock();
  await rotas.inicio(uSocial, { method: "GET", query: {} }, rIniSm);
  assert.equal(rIniSm.statusCode, 200);
  assert.equal(rIniSm.body.somentePrivada, true);
  assert.deepEqual(rIniSm.body.pessoas, []);

  const rSmCriar = criarResMock();
  await rotas["tarefa.salvar"](uSocial, {
    method: "POST",
    body: { titulo: "Lembrete pessoal da Ana", privada: false, prazo: "2026-12-21" },
  }, rSmCriar);
  assert.equal(rSmCriar.statusCode, 200);
  assert.equal(rSmCriar.body.tarefa.privada, true, "Social Media sempre cria tarefa privada");
  const idSm = rSmCriar.body.tarefa.id;

  // 2. Atendimento cria 1 tarefa normal (relatório) e 1 tarefa privada
  const rAtPub = criarResMock();
  await rotas["tarefa.salvar"](uAtend, {
    method: "POST",
    body: { titulo: "Ligar para cliente Doces", clienteId: "cli-doces", prazo: "2026-12-21", privada: false },
  }, rAtPub);
  assert.equal(rAtPub.body.tarefa.privada, false);

  const rAtPriv = criarResMock();
  await rotas["tarefa.salvar"](uAtend, {
    method: "POST",
    body: { titulo: "Lembrete privado da Rilli", prazo: "2026-12-21", privada: true },
  }, rAtPriv);
  assert.equal(rAtPriv.body.tarefa.privada, true);
  const idAtPriv = rAtPriv.body.tarefa.id;

  // 3. Mestre (Edu) e Coordenador (Well) NÃO veem tarefas privadas de ninguém na listagem nem conseguem editar/excluir
  const rListMestre = criarResMock();
  await rotas.tarefas(uMestre, { method: "GET", query: { visao: "todas" } }, rListMestre);
  assert.deepEqual(rListMestre.body.tarefas.map(t => t.titulo), ["Ligar para cliente Doces"]);

  const rListCoord = criarResMock();
  await rotas.tarefas(uCoord, { method: "GET", query: { visao: "todas", pessoa: uSocial.login } }, rListCoord);
  assert.equal(rListCoord.body.tarefas.length, 0);

  const rEditBloq = criarResMock();
  await rotas["tarefa.salvar"](uMestre, { method: "POST", body: { id: idSm, titulo: "Hack" } }, rEditBloq);
  assert.equal(rEditBloq.statusCode, 403);

  const rDelBloq = criarResMock();
  await rotas["tarefa.excluir"](uCoord, { method: "POST", body: { id: idAtPriv } }, rDelBloq);
  assert.equal(rDelBloq.statusCode, 403);

  // 4. Filtro por tipo (equipe vs privadas) funciona para a dona
  const rSoPriv = criarResMock();
  await rotas.tarefas(uAtend, { method: "GET", query: { visao: "todas", tipo: "privadas" } }, rSoPriv);
  assert.deepEqual(rSoPriv.body.tarefas.map(t => t.id), [idAtPriv]);

  const rSoEq = criarResMock();
  await rotas.tarefas(uAtend, { method: "GET", query: { visao: "todas", tipo: "equipe" } }, rSoEq);
  assert.deepEqual(rSoEq.body.tarefas.map(t => t.titulo), ["Ligar para cliente Doces"]);

  // 5. Relatório das 20h exclui todas as tarefas privadas e não lista Social Media sem tarefas públicas
  const rel = await montarRelatorio("2026-12-21", {
    listarPessoasFn: async () => USUARIOS.filter(u => u.login !== "equipe.inteligentte"),
    listarFn: async () => [...banco.values()],
    sincronizarFn: async () => {},
  });
  const textoRel = rel.partes.join("\n");
  assert.match(textoRel, /Ligar para cliente Doces/);
  assert.doesNotMatch(textoRel, /Lembrete privado da Rilli/);
  assert.doesNotMatch(textoRel, /Lembrete pessoal da Ana/);
  assert.doesNotMatch(textoRel, /Ana Social/);
});
