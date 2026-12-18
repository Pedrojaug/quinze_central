import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

test("modulos/emoji.js expõe QZ_Emoji, insere emoji na posição do cursor e dispara evento input", () => {
  const src = fs.readFileSync(path.join(process.cwd(), "modulos", "emoji.js"), "utf8");
  const listeners = {};
  const fakeDoc = {
    documentElement: { dataset: { theme: "light" } },
    head: { appendChild() {} },
    body: { appendChild() {} },
    getElementById: () => null,
    createElement: () => ({ id: "", className: "", textContent: "", style: {}, setAttribute() {}, addEventListener() {} }),
    addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
  };
  const win = {};
  const ctx = vm.createContext({
    window: win,
    document: fakeDoc,
    Event: class FakeEvent { constructor(type, opts) { this.type = type; this.bubbles = !!opts?.bubbles; } },
  });
  vm.runInContext(src, ctx, { filename: "modulos/emoji.js" });

  assert.ok(win.QZ_Emoji, "window.QZ_Emoji deve estar registrado");
  assert.equal(typeof win.QZ_Emoji.abrir, "function");
  assert.equal(typeof win.QZ_Emoji.fechar, "function");
  assert.equal(typeof win.QZ_Emoji.inserirNoCampo, "function");
  assert.equal(typeof win.QZ_Emoji.botaoHtml, "function");

  let disparouInput = false;
  let focado = false;
  let selPos = null;
  const campo = {
    value: "Ficou top demais",
    selectionStart: 9,
    selectionEnd: 9,
    focus() { focado = true; },
    setSelectionRange(a, b) { selPos = [a, b]; },
    dispatchEvent(ev) { if (ev.type === "input") disparouInput = true; },
  };

  assert.equal(win.QZ_Emoji.inserirNoCampo(campo, " 🔥"), true);
  assert.equal(campo.value, "Ficou top 🔥 demais");
  assert.equal(focado, true);
  assert.equal(disparouInput, true);
  assert.deepEqual(selPos, [12, 12]);

  const htmlBtn = win.QZ_Emoji.botaoHtml({ alvo: "#kbOnLeg", classe: "sm", titulo: "Inserir emoji" });
  assert.match(htmlBtn, /data-qz-emoji-for="#kbOnLeg"/);
  assert.match(htmlBtn, /class="qz-emoji-btn sm"/);
  assert.match(htmlBtn, /<svg/);
  assert.equal(typeof win.QZ_Emoji.estaAberto, "function");
});

test("QZ_Emoji mantém seletor aberto ao inserir múltiplos emojis em campos e fecha ao escolher reação", async () => {
  const src = fs.readFileSync(path.join(process.cwd(), "modulos", "emoji.js"), "utf8");
  const popListeners = {};
  const popElMock = {
    id: "",
    className: "",
    hidden: true,
    innerHTML: "",
    style: {},
    parentElement: null,
    offsetWidth: 356,
    offsetHeight: 380,
    setAttribute() {},
    contains: () => false,
    appendChild() {},
    addEventListener(ev, fn) { (popListeners[ev] ||= []).push(fn); },
  };
  const fakeDoc = {
    documentElement: { dataset: { theme: "light" } },
    head: { appendChild() {} },
    body: { appendChild(el) { el.parentElement = fakeDoc.body; } },
    getElementById: () => null,
    createElement: tag => (tag === "div" ? popElMock : { id: "", textContent: "", setAttribute() {} }),
    addEventListener() {},
  };
  const win = { innerWidth: 1200, innerHeight: 800 };
  const ctx = vm.createContext({
    window: win,
    document: fakeDoc,
    Event: class FakeEvent { constructor(type, opts) { this.type = type; this.bubbles = !!opts?.bubbles; } },
  });
  vm.runInContext(src, ctx, { filename: "modulos/emoji.js" });

  const anchor = { getBoundingClientRect: () => ({ left: 100, right: 140, top: 200, bottom: 238 }), contains: () => false };
  const campo = { value: "Oi ", selectionStart: 3, selectionEnd: 3, focus() {}, setSelectionRange(a) { this.selectionStart = a; this.selectionEnd = a; }, dispatchEvent() {} };

  // Modo campo de mensagem: permanece aberto após vários cliques
  await win.QZ_Emoji.abrir(anchor, { campo });
  assert.equal(win.QZ_Emoji.estaAberto(), true);
  const clicarEmojiFb = emoji => {
    const btnFake = { dataset: { qzFbEmoji: emoji }, closest: sel => (sel === "[data-qz-fb-emoji]" ? btnFake : null) };
    (popListeners.click || []).forEach(fn => fn({ target: btnFake, stopPropagation() {} }));
  };
  clicarEmojiFb("🔥");
  clicarEmojiFb("🚀");
  clicarEmojiFb("👏");
  assert.equal(campo.value, "Oi 🔥🚀👏");
  assert.equal(win.QZ_Emoji.estaAberto(), true, "deve continuar aberto para inserir vários emojis seguidos");
  win.QZ_Emoji.fechar();
  assert.equal(win.QZ_Emoji.estaAberto(), false);

  // Modo reação (onSelect): fecha automaticamente após 1 clique
  let escolhido = "";
  await win.QZ_Emoji.abrir(anchor, { onSelect: em => { escolhido = em; } });
  assert.equal(win.QZ_Emoji.estaAberto(), true);
  clicarEmojiFb("❤️");
  assert.equal(escolhido, "❤️");
  assert.equal(win.QZ_Emoji.estaAberto(), false, "modo reação deve fechar após escolher o emoji");
});

test("build.js publica vendor self-hosted de emojis em PT-BR e injeta modulos/emoji.js nas páginas", () => {
  const vendorDir = path.join(process.cwd(), "public", "vendor", "emoji");
  for (const arq of ["index.js", "picker.js", "database.js", "pt_BR.js", "data-pt.json"]) {
    assert.equal(fs.existsSync(path.join(vendorDir, arq)), true, `public/vendor/emoji/${arq} deve existir após build`);
  }
  const appHtml = fs.readFileSync(path.join(process.cwd(), "public", "app.html"), "utf8");
  const supHtml = fs.readFileSync(path.join(process.cwd(), "public", "suporte.html"), "utf8");
  const devHtml = fs.readFileSync(path.join(process.cwd(), "public", "dev.html"), "utf8");
  assert.match(appHtml, /\/modulos\/emoji\.js\?v=/);
  assert.match(supHtml, /\/modulos\/emoji\.js\?v=/);
  assert.match(devHtml, /\/modulos\/emoji\.js\?v=/);
});
