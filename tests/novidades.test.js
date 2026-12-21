import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { AREAS } from "../api/_modules.js";

function extrairScriptIndex() {
  const html = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 2, "index.html deve conter o script anti-FOUC e o script principal");
  return { html, script: scripts[scripts.length - 1][1] };
}

function criarDomMock() {
  const storageMap = new Map();
  const storage = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
  };
  const mkEl = (id) => ({
    id,
    hidden: false,
    open: false,
    innerHTML: "",
    textContent: "",
    title: "",
    value: "",
    attrs: {},
    listeners: {},
    classList: {
      set: new Set(),
      toggle(c, f) { if (f === undefined ? !this.set.has(c) : f) this.set.add(c); else this.set.delete(c); },
    },
    setAttribute(k, v) { this.attrs[k] = v; if (k === "open") this.open = true; },
    removeAttribute(k) { delete this.attrs[k]; if (k === "open") this.open = false; },
    addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
    click() { (this.listeners.click || []).forEach(fn => fn({ target: this })); },
    showModal() { this.open = true; },
    close() { this.open = false; },
    focus() {},
    select() {},
  });

  const ids = [
    "#homeNovBtn", "#homeNovDot", "#homeNotifWrap", "#homeNotifBtn", "#homeNotifBadge", "#homeNotifPop",
    "#novDlg", "#novList", "#novCount", "#novSideNote",
    "#novBody", "#novClose", "#novOk", "#loginBox", "#pwdBox", "#homeBox", "#homeRole",
    "#homeLead", "#hello", "#homeAv", "#apps", "#appsLbl", "#profileBox", "#profHomeCancel",
    "#profHomePick", "#profHomeRm", "#profHomeFile", "#frmHomeProfile", "#frmPwd",
    "#pwCancel", "#myPwd", "#myProfile", "#show", "#frm", "#out", "#pass", "#user",
    "#homeDevLink", "#homeSupLink",
  ];
  const mapa = Object.fromEntries(ids.map(s => [s, mkEl(s)]));
  const themeBtns = [mkEl("theme-top")];
  const doc = {
    documentElement: { dataset: { theme: "light" } },
    querySelector: sel => {
      if (sel === 'meta[name="color-scheme"]') return { content: "light" };
      return mapa[sel] || null;
    },
    querySelectorAll: sel => (sel === "[data-theme-toggle]" ? themeBtns : []),
  };
  const winListeners = {};
  const win = {
    addEventListener(ev, fn) { (winListeners[ev] ||= []).push(fn); },
  };

  return { mapa, themeBtns, doc, win, storage, storageMap };
}

test("index.html organiza home em grid limpo, botões SVG e pop-up Master-Detail de Novidades", () => {
  const { html, script } = extrairScriptIndex();
  for (const id of ["homeNovBtn", "homeNovDot", "homeNotifWrap", "homeNotifBtn", "homeNotifBadge", "homeNotifPop", "novDlg", "novList", "novCount", "novBody", "novClose", "novOk", "homeRole"]) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html deve conter #${id}`);
  }
  assert.match(html, /class="home-head"[\s\S]*?id="myProfile"[\s\S]*?id="homeAv"[\s\S]*?class="av-ov"/);
  assert.match(html, /class="top-tools"[\s\S]*?id="homeNovBtn"[\s\S]*?✨[\s\S]*?id="homeNotifBtn"[\s\S]*?🔔[\s\S]*?data-theme-toggle/);
  assert.match(html, /src="\/modulos\/notificacoes\.js"/);
  assert.match(html, /id="appsLbl"[^>]*>Módulos</);
  assert.equal((html.match(/<button[^>]*data-theme-toggle/g) || []).length, 1, "deve haver botão único de tema no topo direito");
  assert.doesNotMatch(html, /\/api\/sync\?since=0/, "home não deve mais buscar /api/sync?since=0 sem descrições");

  const quickMatch = /<div class="quick">([\s\S]*?)<\/div>/.exec(html);
  assert.ok(quickMatch, "grade .quick deve existir");
  assert.equal((quickMatch[1].match(/<a /g) || []).length, 4, "grade .quick deve conter apenas os 4 atalhos de trabalho");

  const pecasArea = AREAS.find(a => a.id === "pecas");
  assert.equal(pecasArea?.nome, "Aprovação de Peças");

  const dom = criarDomMock();
  const ctx = vm.createContext({
    window: dom.win,
    document: dom.doc,
    localStorage: dom.storage,
    location: { search: "" },
    URLSearchParams,
    fetch: async () => ({ ok: false }),
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(script, ctx, { filename: "index.html" });

  // Botão de tema com emoji alterna claro/escuro
  assert.equal(dom.themeBtns[0].attrs["aria-pressed"], "false");
  assert.equal(dom.themeBtns[0].textContent, "☀️");
  dom.themeBtns[0].click();
  assert.equal(dom.doc.documentElement.dataset.theme, "dark");
  assert.equal(dom.themeBtns[0].attrs["aria-pressed"], "true");
  assert.equal(dom.themeBtns[0].textContent, "🌙");

  const nov = dom.win.__qzNovidades;
  assert.ok(nov, "helpers de novidades devem estar disponíveis");
  assert.equal(nov.NOVIDADES.length, 12, "deve conter 1 edição por data (#12 de 21/12 até #01 de 27/11)");

  const atual = nov.NOVIDADES[0];
  assert.equal(atual.id, "2026-12-21");
  assert.equal(atual.revisao, 1);
  assert.equal(atual.versao, "Edição #12");
  assert.equal(atual.data, "21/12/2026");
  assert.equal(atual.dataCurta, "21 dez 2026");
  assert.ok(atual.tituloCurto);
  assert.match(atual.titulo, /Aprovação de Peças integrada ao Kanban/i);
  assert.ok(Array.isArray(atual.itens) && atual.itens.length >= 6);

  // Guardrail permanente: 1 edição por data, em ordem cronológica decrescente e sem rótulos estáticos "Hoje"/"Ontem"
  const datasVistas = new Set();
  let dataIsoAnterior = null;
  for (let i = 0; i < nov.NOVIDADES.length; i++) {
    const ed = nov.NOVIDADES[i];
    const numEsperado = String(nov.NOVIDADES.length - i).padStart(2, "0");
    assert.equal(ed.versao, `Edição #${numEsperado}`, `edição no índice ${i} deve manter numeração sequencial`);
    assert.match(ed.data, /^\d{2}\/\d{2}\/\d{4}$/, `data da ${ed.versao} deve seguir DD/MM/AAAA`);
    assert.equal(datasVistas.has(ed.data), false, `data ${ed.data} não pode repetir em múltiplas edições`);
    datasVistas.add(ed.data);
    const dataIso = `${ed.data.slice(6, 10)}-${ed.data.slice(3, 5)}-${ed.data.slice(0, 2)}`;
    if (dataIsoAnterior) {
      assert.ok(dataIso < dataIsoAnterior, `edições devem estar em ordem decrescente de data (${dataIso} < ${dataIsoAnterior})`);
    }
    dataIsoAnterior = dataIso;
    assert.doesNotMatch(String(ed.dataCurta || ""), /\b(hoje|ontem)\b/i, `${ed.versao} não deve usar "Hoje"/"Ontem" fixo em dataCurta`);

    for (const item of ed.itens) {
      assert.ok(item.emoji && item.titulo && item.texto, "cada item precisa de emoji, título e texto");
      assert.ok(item.area && item.onde, "cada item deve indicar área e onde fica");
    }
    const textoEd = [ed.titulo, ed.resumo, ...ed.itens.map(x => `${x.titulo} ${x.texto}`)].join(" ");
    assert.doesNotMatch(textoEd, /\b(PR|commit|API|JSONB|SO_API|endpoint)\b/);
  }
  const textoEd1 = [nov.NOVIDADES[11].titulo, nov.NOVIDADES[11].resumo, ...nov.NOVIDADES[11].itens.map(i => `${i.titulo} ${i.texto}`)].join(" ");
  assert.match(textoEd1, /Meu to-do/);
  assert.match(textoEd1, /Suporte/);
  assert.match(textoEd1, /Aprovação de Peças/);

  // Sem leitura prévia: bolinha visível
  nov.atualizarBotaoNovidades();
  assert.equal(nov.temNovidadeNaoLida(), true);
  assert.equal(dom.mapa["#homeNovDot"].hidden, false);

  // Ao clicar para abrir: marca como lido (com revisão), esconde a bolinha e renderiza Master-Detail
  dom.mapa["#homeNovBtn"].click();
  assert.equal(nov.temNovidadeNaoLida(), false);
  assert.equal(dom.mapa["#homeNovDot"].hidden, true);
  assert.equal(dom.storage.getItem(nov.chaveNovidades()), "2026-12-21#r1");
  assert.equal(dom.mapa["#novDlg"].open, true);
  assert.equal(dom.mapa["#novCount"].textContent, "12 edições");
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #12/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #11/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #10/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #09/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #08/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #07/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #06/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #05/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #04/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #03/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #02/);
  assert.match(dom.mapa["#novList"].innerHTML, /Edição #01/);
  assert.match(dom.mapa["#novList"].innerHTML, /Mais recente/);
  assert.match(dom.mapa["#novList"].innerHTML, /is-sel/);
  assert.match(dom.mapa["#novList"].innerHTML, /aria-selected="true"/);
  assert.match(dom.mapa["#novBody"].innerHTML, /Mais recente/);
  assert.match(dom.mapa["#novBody"].innerHTML, /nov-filterbar/);
  assert.match(dom.mapa["#novBody"].innerHTML, /nov-destaques/);
  assert.match(dom.mapa["#novBody"].innerHTML, /nov-onde/);
  assert.match(dom.mapa["#novBody"].innerHTML, /nov-item/);
  assert.match(dom.mapa["#novBody"].innerHTML, /🌟/);

  // Filtra por área específica na Edição #04 (02/12/2026) e volta para Para mim
  nov.selecionarNovidade("2026-12-02");
  assert.match(dom.mapa["#novBody"].innerHTML, /nov-group/);
  nov.filtrarNovidades("administrativo");
  assert.match(dom.mapa["#novBody"].innerHTML, /Contratos do Onboarding/);
  assert.doesNotMatch(dom.mapa["#novBody"].innerHTML, /Carteira de novembro corrigida/);
  nov.filtrarNovidades("mim");

  // Troca para Edição #01 no Master-Detail
  nov.selecionarNovidade("2026-11-27");
  assert.match(dom.mapa["#novBody"].innerHTML, /Chegou o painel de Novidades/);
  assert.match(dom.mapa["#novBody"].innerHTML, /Aprovação de Peças/);
  assert.equal(dom.mapa["#novSideNote"].hidden, true);

  // Fecha pelo botão "Legal, entendi!"
  dom.mapa["#novOk"].click();
  assert.equal(dom.mapa["#novDlg"].open, false);

  // Simula usuário que leu uma edição anterior (2026-12-18#r3) -> bolinha reaparece!
  dom.storage.setItem(nov.chaveNovidades(), "2026-12-18#r3");
  nov.atualizarBotaoNovidades();
  assert.equal(nov.temNovidadeNaoLida(), true);
  assert.equal(dom.mapa["#homeNovDot"].hidden, false);
});
