import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

test("Chat Interno compila em public/modulos/chat.js e está integrado às 5 páginas HTML e ao sininho", () => {
  const bundlePath = path.join(process.cwd(), "public", "modulos", "chat.js");
  if (!fs.existsSync(bundlePath)) {
    execFileSync(process.execPath, ["build.js"], { cwd: process.cwd(), stdio: "pipe" });
  }
  assert.equal(fs.existsSync(bundlePath), true, "public/modulos/chat.js deve ser compilado pelo build.js");
  const bundle = fs.readFileSync(bundlePath, "utf8");
  assert.match(bundle, /window\.__qzMod_chat/);
  assert.match(bundle, /window\.QZ_Chat\s*=/);
  assert.match(bundle, /EventSource\("\/api\/chat\/stream"\)/);
  assert.match(bundle, /MediaRecorder/);
  assert.match(bundle, /data-qzc-audio-speed/);
  assert.match(bundle, /window\.QZ_Emoji/);

  // Todas as páginas autenticadas carregam chat.js e emoji.js com cache busting ?v=
  for (const pag of ["app.html", "index.html", "pop.html", "suporte.html", "dev.html"]) {
    const html = fs.readFileSync(path.join(process.cwd(), "public", pag), "utf8");
    assert.match(html, /src="\/modulos\/chat\.js\?v=[a-f0-9]{8}"/, `${pag} deve carregar /modulos/chat.js com hash`);
    assert.match(html, /src="\/modulos\/emoji\.js\?v=[a-f0-9]{8}"/, `${pag} deve carregar /modulos/emoji.js com hash`);
  }

  // Sininho integra origem "chat" e abertura direta da gaveta sem recarregar a página
  const notif = fs.readFileSync(path.join(process.cwd(), "modulos", "notificacoes.js"), "utf8");
  assert.match(notif, /orig === "chat"/);
  assert.match(notif, /window\.QZ_Chat\.abrir/);
  assert.match(notif, /window\.QZ_Chat\.iniciar/);
});

test("QZ_Chat.iniciar() concorrente não duplica listeners e clicar no botão abre a gaveta", async () => {
  const bundlePath = path.join(process.cwd(), "public", "modulos", "chat.js");
  if (!fs.existsSync(bundlePath)) {
    execFileSync(process.execPath, ["build.js"], { cwd: process.cwd(), stdio: "pipe" });
  }
  const bundle = fs.readFileSync(bundlePath, "utf8");

  const porId = new Map();
  function mkEl(tag, id = "") {
    const cls = new Set();
    const el = {
      tagName: String(tag || "div").toUpperCase(),
      id,
      className: "",
      hidden: false,
      value: "",
      textContent: "",
      dataset: {},
      children: [],
      parentElement: null,
      listeners: {},
      classList: {
        add(...xs) { xs.forEach(x => cls.add(x)); },
        remove(...xs) { xs.forEach(x => cls.delete(x)); },
        toggle(x, f) { if (f === undefined ? !cls.has(x) : f) cls.add(x); else cls.delete(x); },
        contains(x) { return cls.has(x); },
      },
      setAttribute() {},
      focus() { el._focused = (el._focused || 0) + 1; },
      remove() { if (el.id) porId.delete(el.id); },
      addEventListener(ev, fn) { (el.listeners[ev] ||= []).push(fn); },
      appendChild(child) {
        child.parentElement = el;
        el.children.push(child);
        if (child.id) porId.set(child.id, child);
        return child;
      },
      insertBefore(child) { return el.appendChild(child); },
      set innerHTML(html) {
        this._innerHTML = String(html || "");
        for (const m of this._innerHTML.matchAll(/id="([^"]+)"/g)) {
          if (!porId.has(m[1])) porId.set(m[1], mkEl("div", m[1]));
        }
      },
      get innerHTML() { return this._innerHTML || ""; },
    };
    if (id) porId.set(id, el);
    return el;
  }

  const head = mkEl("head");
  const body = mkEl("body");
  const actions = mkEl("div", "headActions");
  const notifWrap = mkEl("div", "qzNotifWrap");
  actions.appendChild(notifWrap);
  body.appendChild(actions);

  const docListeners = {};
  const doc = {
    readyState: "complete",
    hidden: false,
    head,
    body,
    getElementById: id => porId.get(id) || null,
    createElement: tag => mkEl(tag),
    addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
  };
  const win = { location: { hash: "" } };

  const fetchMock = async url => {
    const s = String(url);
    if (s === "/api/me") {
      await new Promise(r => setTimeout(r, 15));
      return { ok: true, json: async () => ({ login: "ana", nome: "Ana", funcao: "atendimento" }) };
    }
    if (s.includes("chat%2Fresumo") || s.includes("chat/resumo")) {
      return { ok: true, json: async () => ({ totalNaoLidas: 1, totalDiretas: 0, online: ["ana"] }) };
    }
    if (s.includes("chat%2Fcanais") || s.includes("chat/canais")) {
      return { ok: true, json: async () => ({ canais: [{ id: "geral", tipo: "geral", nome: "Geral", naoLidas: 1 }], equipe: [], online: ["ana"], eu: { login: "ana", nome: "Ana", funcao: "atendimento" } }) };
    }
    if (s.includes("chat%2Fmensagens") || s.includes("chat/mensagens")) {
      return { ok: true, json: async () => ({ canal: { id: "geral", tipo: "geral", nome: "Geral" }, mensagens: [], temMais: false }) };
    }
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const ctx = vm.createContext({
    window: win,
    document: doc,
    fetch: fetchMock,
    URLSearchParams,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
  });

  // Executa bundle (dispara chatIniciar() automaticamente) e simula chamada concorrente de QZ_Notif.iniciar()
  vm.runInContext(bundle, ctx, { filename: "public/modulos/chat.js" });
  const p2 = win.QZ_Chat.iniciar();
  await p2;
  await new Promise(r => setTimeout(r, 25));

  const btn = porId.get("qzChatBtn");
  assert.ok(btn, "#qzChatBtn deve existir");
  assert.equal((btn.listeners.click || []).length, 1, "deve registrar exatamente 1 listener de clique mesmo com iniciar() concorrente");

  // 1º clique abre a gaveta, permanece aberta e foca automaticamente o campo de digitação
  btn.listeners.click[0]({ stopPropagation() {} });
  await new Promise(r => setTimeout(r, 25));
  const drawer = porId.get("qzChatDrawer");
  assert.ok(drawer, "#qzChatDrawer deve ser montado ao abrir");
  assert.equal(drawer.classList.contains("open"), true, "gaveta deve abrir no primeiro clique");
  const inpChat = porId.get("qzcInput");
  assert.ok(inpChat && inpChat._focused >= 1, "#qzcInput deve receber foco automático ao abrir o chat");

  // 2º clique fecha a gaveta
  btn.listeners.click[0]({ stopPropagation() {} });
  assert.equal(drawer.classList.contains("open"), false, "gaveta deve fechar no segundo clique");
});

test("Chat composer enfileira envios rápidos consecutivos sem descartar mensagens nem destruir #qzcInput", async () => {
  const src = fs.readFileSync(path.join(process.cwd(), "modulos", "chat", "05-composer.js"), "utf8");
  const enviadas = [];
  const pendentes = [];
  let reRenderComposer = 0;

  const inp = { value: "", style: { height: "" }, focus() {} };
  const pop = { hidden: false };
  const CHAT_ST = {
    enviando: false,
    canalAtualId: "geral",
    replyTo: null,
    anexosPendentes: [],
    mensagens: { geral: [] },
    equipe: [],
    eu: { login: "well", nome: "Well" },
  };

  const ctx = vm.createContext({
    CHAT_ST,
    window: { QZ_Emoji: { fechar() {} }, toast() {} },
    document: {
      getElementById: id => (id === "qzcInput" ? inp : id === "qzcMentionPop" ? pop : null),
    },
    chatObterCanal: () => ({ id: "geral", nome: "Geral", arquivado: false }),
    chatRenderizarMensagens() {},
    chatApiPost: (_acao, body) => new Promise(resolve => {
      enviadas.push(body.texto);
      pendentes.push(() => resolve({ mensagem: { id: `m-${enviadas.length}`, texto: body.texto } }));
    }),
  });

  vm.runInContext(src, ctx, { filename: "modulos/chat/05-composer.js" });
  ctx.chatRenderizarComposer = () => { reRenderComposer++; };

  // Envia 3 mensagens seguidas antes mesmo da 1ª responder do servidor
  inp.value = "primeira";
  ctx.chatEnviarMensagemAtual();
  assert.equal(inp.value, "");

  inp.value = "segunda";
  ctx.chatEnviarMensagemAtual();
  assert.equal(inp.value, "");

  inp.value = "terceira";
  ctx.chatEnviarMensagemAtual();
  assert.equal(inp.value, "");

  assert.equal(reRenderComposer, 0, "envios de texto puro não devem reconstruir o composer nem perder o foco");
  assert.deepEqual(enviadas, ["primeira"], "fila deve enviar sequencialmente aguardando a anterior");

  // Libera cada resposta em sequência
  pendentes.shift()();
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(enviadas, ["primeira", "segunda"]);

  pendentes.shift()();
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(enviadas, ["primeira", "segunda", "terceira"]);

  pendentes.shift()();
  await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(CHAT_ST.mensagens.geral.map(m => m.texto), ["primeira", "segunda", "terceira"]);
});
