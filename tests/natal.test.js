import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function criarNo(tag, { id = "", className = "" } = {}) {
  const no = {
    tagName: tag.toUpperCase(),
    id,
    className,
    innerHTML: "",
    textContent: "",
    title: "",
    type: "",
    width: 0,
    height: 0,
    dataset: {},
    attrs: {},
    children: [],
    parentNode: null,
    listeners: {},
    classList: {
      set: new Set(),
      toggle(c, f) { if (f === undefined ? !this.set.has(c) : f) this.set.add(c); else this.set.delete(c); },
      has(c) { return this.set.has(c); },
    },
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
    },
    appendChild(child) {
      if (child.parentNode) {
        const i = child.parentNode.children.indexOf(child);
        if (i >= 0) child.parentNode.children.splice(i, 1);
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (child.parentNode) {
        const i = child.parentNode.children.indexOf(child);
        if (i >= 0) child.parentNode.children.splice(i, 1);
      }
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    },
    remove() {
      if (!this.parentNode) return;
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
    click() { (this.listeners.click || []).forEach(fn => fn({ target: this })); },
    querySelector(sel) {
      if (sel === "[data-theme-toggle]") return this.children.find(c => c.attrs["data-theme-toggle"] !== undefined) || null;
      return null;
    },
    getContext() {
      return {
        clearRect() {},
        setTransform() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        fill() {},
        stroke() {},
        fillStyle: "",
        strokeStyle: "",
        lineWidth: 1,
        lineCap: "round",
      };
    },
  };
  return no;
}

function percorrer(raiz, fn) {
  fn(raiz);
  for (const c of raiz.children || []) percorrer(c, fn);
}

function criarAmbiente({ modoPagina = "home", modoSalvo = null, reducedMotion = false } = {}) {
  const storageMap = new Map();
  if (modoSalvo !== null) storageMap.set("qz-natal-modo", modoSalvo);
  const storage = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
  };

  const head = criarNo("head");
  const body = criarNo("body");
  let headerApp = null;
  let brandHome = null;
  let topTools = null;
  let userPop = null;

  if (modoPagina === "home") {
    brandHome = criarNo("section", { className: "brand" });
    const logoImg = criarNo("img");
    brandHome.appendChild(logoImg);
    body.appendChild(brandHome);

    topTools = criarNo("div", { className: "top-tools" });
    const themeBtn = criarNo("button");
    themeBtn.setAttribute("data-theme-toggle", "");
    topTools.appendChild(themeBtn);
    body.appendChild(topTools);

    const homeHead = criarNo("div", { className: "home-head" });
    const avBtn = criarNo("button", { id: "myProfile", className: "av-btn" });
    homeHead.appendChild(avBtn);
    body.appendChild(homeHead);
  } else {
    headerApp = criarNo("header", { className: "top" });
    const logoLink = criarNo("a", { className: "brand-logo" });
    logoLink.appendChild(criarNo("img"));
    headerApp.appendChild(logoLink);

    userPop = criarNo("div", { id: "qzUserMenuPop" });
    const perfilBtn = criarNo("button", { id: "whoamiBtn" });
    const temaBtn = criarNo("button", { id: "qzThemeBtn" });
    const sep = criarNo("div", { className: "qz-um-sep" });
    userPop.appendChild(perfilBtn);
    userPop.appendChild(temaBtn);
    userPop.appendChild(sep);
    headerApp.appendChild(userPop);
    body.appendChild(headerApp);
  }

  const docListeners = {};
  const doc = {
    readyState: "complete",
    hidden: false,
    documentElement: { dataset: { theme: "light" } },
    head,
    body,
    createElement: tag => criarNo(tag),
    getElementById(id) {
      let achado = null;
      percorrer(head, n => { if (n.id === id) achado = n; });
      if (!achado) percorrer(body, n => { if (n.id === id) achado = n; });
      return achado;
    },
    querySelector(sel) {
      if (sel === "header.top") return headerApp;
      if (sel === "section.brand") return brandHome;
      if (sel === ".top-tools") return topTools;
      if (sel === "section.brand > img") return brandHome?.children.find(c => c.tagName === "IMG") || null;
      if (sel === ".brand-logo img") {
        let img = null;
        if (headerApp) percorrer(headerApp, n => { if (n.tagName === "IMG") img = n; });
        return img;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      if (sel === "[data-qz-natal-toggle]") {
        percorrer(body, n => { if (n.attrs["data-qz-natal-toggle"]) out.push(n); });
      }
      return out;
    },
    addEventListener(ev, fn) { (docListeners[ev] ||= []).push(fn); },
  };

  let rafCount = 0;
  let cancelCount = 0;
  const winListeners = {};
  const win = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    localStorage: storage,
    matchMedia: () => ({ matches: reducedMotion }),
    requestAnimationFrame: () => ++rafCount,
    cancelAnimationFrame: () => { cancelCount++; },
    addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
    dispatchStorage(key, newValue) {
      storageMap.set(key, newValue);
      (winListeners.storage || []).forEach(fn => fn({ key, newValue }));
    },
  };

  const src = fs.readFileSync(path.join(process.cwd(), "modulos", "natal.js"), "utf8");
  const ctx = vm.createContext({ window: win, document: doc, Math });
  vm.runInContext(src, ctx, { filename: "modulos/natal.js" });

  return { win, doc, storageMap, topTools, userPop, getRafCount: () => rafCount, getCancelCount: () => cancelCount };
}

test("modulos/natal.js injeta decorações e botão na Home/Login e alterna Completo -> Reduzido -> Desativado", () => {
  const env = criarAmbiente({ modoPagina: "home" });
  const { win, doc, storageMap, topTools } = env;

  assert.ok(win.QZ_Natal, "deve expor window.QZ_Natal");
  assert.equal(doc.documentElement.dataset.natal, "on");
  assert.ok(doc.getElementById("qzNatalCss"), "deve injetar CSS isolado");
  assert.ok(doc.getElementById("qzNatalLights"), "deve montar fio de luzinhas");
  assert.ok(doc.getElementById("qzNatalHatLogo"), "deve montar gorrinho no logo");
  assert.ok(doc.getElementById("qzNatalSkyline"), "deve montar silhueta no painel azul");
  assert.ok(doc.getElementById("qzNatalHatAv"), "deve montar gorrinho no avatar da home");
  assert.ok(doc.getElementById("qzNatalSnow"), "deve montar canvas de neve");
  assert.ok(doc.getElementById("qzNatalSnowBrand"), "deve montar canvas de neve no painel azul da home");
  assert.match(doc.getElementById("qzNatalCss").textContent, /\.qz-nat-snow\{[^}]*z-index:0/, "neve deve ficar no background (z-index:0)");
  assert.match(doc.getElementById("qzNatalCss").textContent, /main\.wrap[^}]*z-index:1/, "conteúdo principal deve ficar acima da neve");
  assert.match(doc.getElementById("qzNatalLights").innerHTML, /height="28"/, "luzinhas devem renderizar em 1:1 com altura 28px sem cortar");
  assert.ok(win.QZ_Natal.TIPOS_FLOCO.includes("crystal"), "deve incluir flocos cristalinos");
  assert.ok(win.QZ_Natal.TIPOS_FLOCO.includes("star"), "deve incluir estrelas de neve");
  assert.ok(win.QZ_Natal.TIPOS_FLOCO.includes("sparkle"), "deve incluir brilhos de inverno");
  assert.ok(env.getRafCount() >= 1, "neve deve iniciar no modo Completo");

  const btn = doc.getElementById("qzNatalBtn");
  assert.ok(btn, "botão de Natal deve ser inserido em .top-tools");
  assert.equal(topTools.children[0], btn, "botão deve ficar junto aos controles do topo antes do tema");
  assert.equal(btn.textContent, "🎄");

  // Clique 1: on -> reduced (para animações)
  btn.click();
  assert.equal(doc.documentElement.dataset.natal, "reduced");
  assert.equal(storageMap.get("qz-natal-modo"), "reduced");
  assert.equal(btn.textContent, "❄️");
  assert.ok(env.getCancelCount() >= 1, "reduzir deve pausar neve");

  // Clique 2: reduced -> off (desativa tudo)
  btn.click();
  assert.equal(doc.documentElement.dataset.natal, "off");
  assert.equal(storageMap.get("qz-natal-modo"), "off");
  assert.equal(btn.classList.has("is-off"), true);

  // Clique 3: off -> on
  btn.click();
  assert.equal(doc.documentElement.dataset.natal, "on");
  assert.equal(storageMap.get("qz-natal-modo"), "on");
  assert.equal(btn.classList.has("is-off"), false);
});

test("modulos/natal.js no /app insere controle dentro do menu do avatar após Tema e respeita prefers-reduced-motion", () => {
  const env = criarAmbiente({ modoPagina: "app", reducedMotion: true });
  const { win, doc, userPop } = env;

  assert.equal(doc.documentElement.dataset.natal, "reduced", "sem preferência salva, respeita prefers-reduced-motion");
  assert.ok(doc.getElementById("qzNatalLights"), "deve montar luzinhas no header");
  assert.ok(doc.getElementById("qzNatalHatLogo"), "deve montar gorrinho no logo do header");
  assert.ok(doc.getElementById("qzNatalSnow"), "deve montar canvas de neve no /app");
  assert.equal(doc.getElementById("qzNatalSkyline"), null, "silhueta é apenas da Home/Login");
  assert.equal(doc.getElementById("qzNatalHatAv"), null, "gorrinho do avatar é apenas da Home");

  const menuBtn = doc.getElementById("qzNatalMenuBtn");
  assert.ok(menuBtn, "deve inserir item no menu do perfil (#qzUserMenuPop)");
  assert.equal(userPop.children[1].id, "qzThemeBtn");
  assert.equal(userPop.children[2], menuBtn, "item deve aparecer logo após Tema no menu do perfil");
  assert.equal(menuBtn.textContent, "❄️ Natal: Reduzido");

  // Sincronização entre abas via storage
  win.dispatchStorage("qz-natal-modo", "off");
  assert.equal(doc.documentElement.dataset.natal, "off");
  assert.equal(menuBtn.textContent, "🎄 Natal: Desativado");

  // Desmontagem limpa remove todos os elementos
  win.QZ_Natal.desmontar(doc);
  assert.equal(doc.getElementById("qzNatalLights"), null);
  assert.equal(doc.getElementById("qzNatalMenuBtn"), null);
  assert.equal(doc.documentElement.dataset.natal, undefined);
});

test("index.html, src/app.html e build.js carregam modulos/natal.js com cache busting", () => {
  const idx = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
  const app = fs.readFileSync(path.join(process.cwd(), "src", "app.html"), "utf8");
  const bld = fs.readFileSync(path.join(process.cwd(), "build.js"), "utf8");
  assert.match(idx, /<script defer src="\/modulos\/natal\.js"><\/script>/);
  assert.match(app, /<script defer src="\/modulos\/natal\.js"><\/script>/);
  assert.match(bld, /src="\/modulos\/natal\.js"/);
});
