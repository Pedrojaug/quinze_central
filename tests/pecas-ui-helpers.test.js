import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function carregarHelpersPecas() {
  const dirMod = path.join(process.cwd(), "modulos", "pecas");
  const arqs = fs.readdirSync(dirMod).filter(f => f.endsWith(".js")).sort();
  const body = arqs.map(f => `// ===== ${f} =====\n` + fs.readFileSync(path.join(dirMod, f), "utf8")).join("\n");
  const code = `(function () {\n${body}\n})();\n`;

  const win = {
    QZ: {
      fmt: { esc: s => String(s ?? ""), brHora: s => String(s || ""), hojeSP: () => "2026-12-07", somarDias: s => s, copiar: async () => true },
      criarApi: () => async () => ({}),
      modulo: () => {},
    },
  };
  const doc = {
    hidden: false,
    getElementById: () => null,
    createElement: () => ({ style: {}, textContent: "" }),
    head: { appendChild: () => {} },
    body: { appendChild: () => {} },
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const ctx = vm.createContext({
    window: win,
    document: doc,
    QZ: win.QZ,
    URL,
    setTimeout: () => 0,
    clearTimeout: () => {},
    Intl,
  });
  vm.runInContext(code, ctx, { filename: "modulos/pecas/*.js" });
  assert.ok(win.__qzPecHelpers, "módulo pecas deve expor __qzPecHelpers");
  return { helpers: win.__qzPecHelpers, code };
}

const { helpers, code } = carregarHelpersPecas();

test("parsearObsPeca separa Ideia, Redação em páginas de carrossel e Legenda do Kanban", () => {
  const obsKanban = [
    "Ideia: Mostrar bastidores do scanner 3D",
    "Redação: [Pág 1] Chega de molde desconfortável | [Pág 2] Conheça o scanner 3D | [Pág 3] Agende sua avaliação",
    "Legenda: Sorrir com conforto é prioridade.\nAgende pelo link da bio!",
  ].join("\n");

  const r = helpers.parsearObsPeca(obsKanban);
  assert.equal(r.estruturado, true);
  assert.equal(r.ideia, "Mostrar bastidores do scanner 3D");
  assert.equal(r.paginas.length, 3);
  assert.deepEqual({ ...r.paginas[1] }, { num: 2, texto: "Conheça o scanner 3D" });
  assert.equal(r.legenda, "Sorrir com conforto é prioridade.\nAgende pelo link da bio!");

  const livre = helpers.parsearObsPeca("Ajustar contraste do logo no canto direito.");
  assert.equal(livre.estruturado, false);
  assert.equal(livre.textoBruto, "Ajustar contraste do logo no canto direito.");
});

test("pecaBateBusca encontra por título, cliente, remetente e legenda sem sensibilidade a acento", () => {
  const p = {
    titulo: "Peça #14 | Clínica São José",
    clienteNome: "Clínica São José",
    remetente: { login: "lucas.da", nome: "Lucas Direção" },
    versao: 2,
    versoes: [{ n: 2, obs: "Legenda: Promoção especial de verão" }],
  };
  assert.equal(helpers.pecaBateBusca(p, "clinica sao"), true);
  assert.equal(helpers.pecaBateBusca(p, "promocao verao"), true);
  assert.equal(helpers.pecaBateBusca(p, "lucas v2"), true);
  assert.equal(helpers.pecaBateBusca(p, "inexistente"), false);
});

test("contarStatusPecas, ordenarPecasFila e dicionário ACAO cobrem os status reais e retorno do cliente", () => {
  const lista = [
    { id: "1", status: "aprovada", atualizadoEm: "2026-12-07T15:00:00Z" },
    { id: "2", status: "pendente", atualizadoEm: "2026-12-07T11:00:00Z" },
    { id: "3", status: "alteracao_solicitada", atualizadoEm: "2026-12-07T16:00:00Z" },
    { id: "4", status: "pendente", atualizadoEm: "2026-12-07T09:00:00Z" },
    { id: "5", status: "reprovada", atualizadoEm: "2026-12-07T12:00:00Z" },
  ];

  assert.deepEqual({ ...helpers.contarStatusPecas(lista) }, {
    todas: 5,
    pendente: 2,
    aprovada: 1,
    alteracao_solicitada: 1,
    reprovada: 1,
  });

  // Em "Todas", pendentes ficam no topo (mais antiga primeiro), seguidas pelas demais mais recentes primeiro
  const ordTodas = [...helpers.ordenarPecasFila(lista, "").map(x => x.id)];
  assert.deepEqual(ordTodas, ["4", "2", "3", "1", "5"]);

  assert.ok(helpers.ACAO.aprovada_cliente.includes("cliente"));
  assert.ok(helpers.ACAO.recusada_cliente.includes("cliente"));

  // Contratos visuais e funcionais da remodelagem presentes no módulo
  assert.equal(code.includes("renderBarraTriagem"), true);
  assert.equal(code.includes("abrirComparadorVersoes"), true);
  assert.equal(code.includes("renderListaUploadPreview"), true);
  assert.equal(code.includes("extrairImagensDoPaste"), true);
});

test("classeEstadoCardPeca aplica destaque amarelo para pendente e alteracao_solicitada", () => {
  assert.equal(helpers.classeEstadoCardPeca("pendente"), "st-pendente");
  assert.equal(helpers.classeEstadoCardPeca("alteracao_solicitada"), "st-alteracao");
  assert.equal(helpers.classeEstadoCardPeca("aprovada"), "decidida");
  assert.equal(helpers.classeEstadoCardPeca("reprovada"), "decidida");
  assert.equal(helpers.classeEstadoCardPeca("pendente", { grade: true }), "st-pendente");
  assert.equal(helpers.classeEstadoCardPeca("alteracao_solicitada", { grade: true }), "st-alteracao");
  assert.equal(helpers.classeEstadoCardPeca("aprovada", { grade: true }), "");
  assert.equal(code.includes(".pc-card.st-pendente,.pc-card.st-alteracao{border-left:3px solid var(--amber-bd)}"), true);
});
