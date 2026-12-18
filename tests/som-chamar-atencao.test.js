import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  COOLDOWN_CHAMAR_MS,
  limparMotivoChamar,
  montarTextoChamar,
  verificarCooldownChamar,
  obterChamadosPendentes,
  criarRotasCutucadaChat,
} = await import("../api/_chat_cutucada.js");

function criarResMock() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("modulos/som.js está integrado às 5 páginas HTML e gerencia som, volume, desktop e título da aba", async () => {
  const somPublicPath = path.join(process.cwd(), "public", "modulos", "som.js");
  if (!fs.existsSync(somPublicPath)) {
    execFileSync(process.execPath, ["build.js"], { cwd: process.cwd(), stdio: "pipe" });
  }
  assert.equal(fs.existsSync(somPublicPath), true, "public/modulos/som.js deve existir após build");
  for (const pag of ["app.html", "index.html", "pop.html", "suporte.html", "dev.html"]) {
    const html = fs.readFileSync(path.join(process.cwd(), "public", pag), "utf8");
    assert.match(html, /src="\/modulos\/som\.js\?v=[a-f0-9]{8}"/, `${pag} deve carregar /modulos/som.js com hash`);
  }

  const somCode = fs.readFileSync(path.join(process.cwd(), "modulos", "som.js"), "utf8");
  const storageMap = new Map();
  const storage = {
    getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => { storageMap.set(k, String(v)); },
  };

  const osciladores = [];
  class FakeAudioContext {
    constructor() { this.state = "running"; this.currentTime = 1; this.destination = {}; }
    resume() { return Promise.resolve(); }
    createOscillator() {
      const osc = {
        type: "sine",
        freqs: [],
        frequency: {
          setValueAtTime: f => osc.freqs.push(f),
          exponentialRampToValueAtTime: f => osc.freqs.push(f),
        },
        connect() {},
        start() { osc.started = true; },
        stop() { osc.stopped = true; },
      };
      osciladores.push(osc);
      return osc;
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
  }

  const desktopNotifs = [];
  class FakeNotification {
    constructor(title, opts) {
      this.title = title;
      this.opts = opts;
      desktopNotifs.push(this);
    }
    close() {}
    static permission = "default";
    static async requestPermission() {
      FakeNotification.permission = "granted";
      return "granted";
    }
  }

  const doc = {
    title: "Central Quinze",
    hidden: true,
    hasFocus: () => false,
    addEventListener() {},
  };
  const win = {
    AudioContext: FakeAudioContext,
    Notification: FakeNotification,
    focus() {},
    addEventListener() {},
  };

  const ctx = vm.createContext({
    window: win,
    document: doc,
    localStorage: storage,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
  });
  vm.runInContext(somCode, ctx, { filename: "modulos/som.js" });

  const som = win.QZ_Som;
  assert.ok(som, "window.QZ_Som deve ser exposto");
  assert.equal(som.ativo(), true);
  assert.equal(som.volumeNivel(), "medio");

  // Toca os diferentes perfis sonoros
  assert.equal(som.tocar("chat", { forcar: true }), true);
  assert.equal(som.tocar("dm", { forcar: true }), true);
  assert.equal(som.tocar("notificacao", { forcar: true }), true);
  assert.equal(som.tocar("chamar_atencao", { forcar: true }), true);
  assert.ok(osciladores.length >= 12, "deve sintetizar múltiplas notas nos perfis sonoros");

  // Alterna volume e mudo
  assert.equal(som.ciclarVolume(), "alto");
  assert.equal(som.definirAtivo(false), false);
  assert.equal(som.tocar("dm"), false, "não deve tocar quando silenciado");
  assert.equal(som.definirAtivo(true), true);

  // Toque contínuo estilo ligação: inicia em loop e para ao chamar pararToqueChamado
  assert.equal(som.iniciarToqueChamado({ duracaoMaxMs: 10000, intervaloMs: 2000 }), true);
  assert.equal(som.tocandoChamado(), true);
  som.pararToqueChamado();
  assert.equal(som.tocandoChamado(), false);

  // Ativa alertas desktop e dispara quando a aba está oculta
  const rDesk = await som.ativarDesktop();
  assert.equal(rDesk.ok, true);
  assert.equal(som.desktopAtivo(), true);
  assert.equal(som.notificarDesktop({ titulo: "Teste", corpo: "Oi" }), true);
  assert.equal(desktopNotifs.length, 1);
  assert.equal(desktopNotifs[0].title, "Teste");

  // Atualiza contador combinado na aba (Chat + Sininho)
  som.atualizarContadorAba("chat", 2);
  som.atualizarContadorAba("sino", 3);
  assert.equal(doc.title, "(5) Central Quinze");
  som.piscarTituloAba("👋 Well chamou sua atenção!", 5000);
  assert.equal(doc.title, "👋 Well chamou sua atenção!");
  som.pararPiscarTitulo();
  assert.equal(doc.title, "(5) Central Quinze");
});

test("regras puras de Chamar atenção: limpeza de motivo, texto da DM e cooldown de 30s", () => {
  assert.equal(limparMotivoChamar("   Urgente   na peça  "), "Urgente na peça");
  assert.equal(montarTextoChamar(""), "👋 Chamou atenção!");
  assert.equal(montarTextoChamar("Ver arte da Unicatólica"), "👋 Chamou atenção: Ver arte da Unicatólica");

  const mapa = new Map();
  const r1 = verificarCooldownChamar(mapa, "well", "artur", 10000);
  assert.equal(r1.ok, true);

  const r2 = verificarCooldownChamar(mapa, "well", "artur", 22000);
  assert.equal(r2.ok, false);
  assert.equal(r2.restanteSeg, 18);

  // Outro destinatário não é bloqueado
  assert.equal(verificarCooldownChamar(mapa, "well", "carlos", 22000).ok, true);

  // Após 30s libera novamente
  assert.equal(verificarCooldownChamar(mapa, "well", "artur", 10000 + COOLDOWN_CHAMAR_MS).ok, true);
});

test("rotas chat/chamar e chat/chamar.responder: cria DM, dispara SSE, aplica cooldown, gera aviso e confirma retorno", async () => {
  const canais = new Map();
  const msgs = [];
  const eventosSse = [];
  const avisosPublicados = [];
  const avisosDesativados = [];
  const cooldownMap = new Map();
  const pendentesMap = new Map();
  let agora = 100000;

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (/SELECT .* FROM chat_canais WHERE dm_chave =/i.test(q)) {
      const c = [...canais.values()].find(x => x.dm_chave === values[0]);
      return c ? [c] : [];
    }
    if (/INSERT INTO chat_canais/i.test(q)) {
      const [id, nome, dm_chave, criado_por_login, criado_por_nome] = values;
      const c = { id, tipo: "dm", nome, descricao: "", dm_chave, privado: true, criado_por_login, criado_por_nome };
      canais.set(id, c);
      return [c];
    }
    if (/INSERT INTO chat_mensagens/i.test(q)) {
      const [id, canal_id, autor_login, autor_nome, texto, mencoes] = values;
      const m = {
        id, canal_id, autor_login, autor_nome, texto,
        mencoes: JSON.parse(mencoes), anexos: [], reacoes: {},
        resposta_a_id: null, editada_em: null, excluida: false,
        criado_em: "2026-12-18T16:00:00.000Z",
      };
      msgs.push(m);
      return [m];
    }
    return [];
  };

  const equipe = [
    { login: "well", nome: "Well Coord", funcao: "coordenador", avatar: null },
    { login: "artur", nome: "Artur Abdon", funcao: "diretor_arte", avatar: null },
  ];

  const rotas = criarRotasCutucadaChat({
    db,
    carregarEquipe: async () => equipe,
    publicarEvento: (dests, ev) => {
      eventosSse.push({ dests, ev });
      return Array.isArray(dests) ? dests.length : 1;
    },
    obterOnline: () => ["well", "artur"],
    publicarAviso: async payload => { avisosPublicados.push(payload); },
    desativarAviso: async chave => { avisosDesativados.push(chave); },
    listarUsuarios: async () => equipe,
    hojeFn: () => "2026-12-18",
    cooldownMap,
    pendentesMap,
    agoraMsFn: () => agora,
  });

  const uWell = equipe[0];
  const uArtur = equipe[1];

  // Não permite chamar a si mesmo
  const rSelf = criarResMock();
  await rotas.chamar(uWell, { method: "POST", body: { login: "well" } }, rSelf);
  assert.equal(rSelf.statusCode, 400);
  assert.equal(rSelf.body.code, "alvo_invalido");

  // Chama atenção de Artur com motivo
  const rOk = criarResMock();
  await rotas.chamar(uWell, { method: "POST", body: { login: "artur", motivo: "Pode ver a peça agora?" } }, rOk);
  assert.equal(rOk.statusCode, 200);
  assert.equal(rOk.body.ok, true);
  assert.equal(rOk.body.alvoLogin, "artur");
  assert.equal(rOk.body.alvoOnline, true);
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].texto, "👋 Chamou atenção: Pode ver a peça agora?");
  assert.ok(eventosSse.some(x => x.ev.tipo === "chamar_atencao" && x.dests.includes("artur")));
  assert.equal(obterChamadosPendentes("artur", { mapa: pendentesMap, agoraMs: agora }).length, 1);
  assert.equal(avisosPublicados.length, 1);
  assert.match(avisosPublicados[0].titulo, /Well Coord chamou sua atenção/);

  // Segunda chamada imediata bloqueada por cooldown (429)
  agora += 5000;
  const rCd = criarResMock();
  await rotas.chamar(uWell, { method: "POST", body: { login: "artur" } }, rCd);
  assert.equal(rCd.statusCode, 429);
  assert.equal(rCd.body.code, "cooldown");
  assert.equal(rCd.body.restanteSeg, 25);

  // Artur responde "Já vi / Estou indo" -> limpa sininho, limpa pendentes, encerra toque em outras abas e avisa Well
  const rResp = criarResMock();
  await rotas["chamar.responder"](uArtur, {
    method: "POST",
    body: { id: rOk.body.id, deLogin: "well", canalId: rOk.body.canalId, resposta: "Já vi! Estou indo." },
  }, rResp);
  assert.equal(rResp.statusCode, 200);
  assert.equal(obterChamadosPendentes("artur", { mapa: pendentesMap, agoraMs: agora }).length, 0);
  assert.ok(avisosDesativados.includes(`chamar:${rOk.body.canalId}:artur`));
  assert.ok(eventosSse.some(x => x.ev.tipo === "chamar_encerrado" && x.dests.includes("artur")));
  assert.ok(eventosSse.some(x => x.ev.tipo === "chamar_confirmado" && x.dests.includes("well") && x.ev.porLogin === "artur"));

  // Após cooldown, novo chamado pode ser dispensado via chamar.dispensar
  agora += COOLDOWN_CHAMAR_MS;
  const rOk2 = criarResMock();
  await rotas.chamar(uWell, { method: "POST", body: { login: "artur" } }, rOk2);
  assert.equal(rOk2.statusCode, 200);
  assert.equal(obterChamadosPendentes("artur", { mapa: pendentesMap, agoraMs: agora }).length, 1);
  const rDisp = criarResMock();
  await rotas["chamar.dispensar"](uArtur, {
    method: "POST",
    body: { id: rOk2.body.id, deLogin: "well", canalId: rOk2.body.canalId },
  }, rDisp);
  assert.equal(rDisp.statusCode, 200);
  assert.equal(obterChamadosPendentes("artur", { mapa: pendentesMap, agoraMs: agora }).length, 0);
});
