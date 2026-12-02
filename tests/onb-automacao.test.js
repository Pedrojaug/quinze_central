import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  deveAbrirOnboarding,
  resolverAtendimentoInicial,
  montarDocOnboardingDaProposta,
  resolverMesesAlvoCarteira,
  montarDadosClienteCarteira,
  garantirOnboardingDaProposta,
  inserirCarteiraAoAnexarContrato,
  enriquecerCarteiraComFicha,
} = await import("../api/_onb_automacao.js");

function deepMerge(target, src) {
  const out = { ...(target || {}) };
  for (const [k, v] of Object.entries(src || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object" && !Array.isArray(out[k])) {
      out[k] = deepMerge(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function criarDbAutomacaoMock({ meses = ["2026-11", "2026-12"], atendimentos = ["ANA", "PEDRO"], tipos = ["FEE MENSAL", "JOB"] } = {}) {
  const docs = new Map();
  const propostas = new Map();

  docs.set("config/geral", { path: "config/geral", parent: "config", id: "geral", deleted: false, data: { atendimentos, tipos } });
  for (const m of meses) {
    docs.set(`meses/${m}`, { path: `meses/${m}`, parent: "meses", id: m, deleted: false, data: {} });
  }

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    if (/SELECT id FROM docs WHERE path = \? AND NOT deleted/i.test(q)) {
      const r = docs.get(values[0]);
      return r && !r.deleted ? [{ id: r.id }] : [];
    }
    if (/SELECT id FROM docs WHERE parent = 'onboarding' AND NOT deleted AND data->>'propostaRegistroId' = \?/i.test(q)) {
      const propId = values[0];
      const achado = [...docs.values()].find(d => d.parent === "onboarding" && !d.deleted && d.data?.propostaRegistroId === propId);
      return achado ? [{ id: achado.id }] : [];
    }
    if (/SELECT data FROM docs WHERE path = 'config\/geral'/i.test(q)) {
      const r = docs.get("config/geral");
      return r ? [{ data: r.data }] : [];
    }
    if (/SELECT id FROM docs WHERE parent = 'meses' AND NOT deleted/i.test(q)) {
      return [...docs.values()].filter(d => d.parent === "meses" && !d.deleted).map(d => ({ id: d.id }));
    }
    if (/SELECT path, parent, id, data FROM docs WHERE parent = ANY\(\?\) AND NOT deleted/i.test(q)) {
      const parents = new Set(values[0] || []);
      return [...docs.values()].filter(d => parents.has(d.parent) && !d.deleted);
    }
    if (/SELECT path, parent, id, data FROM docs WHERE parent LIKE 'meses\/%\/clientes' AND parent >= \? AND id = \? AND NOT deleted/i.test(q)) {
      const [desde, cid] = values;
      return [...docs.values()].filter(d => d.parent.startsWith("meses/") && d.parent.endsWith("/clientes") && d.parent >= desde && d.id === cid && !d.deleted);
    }
    if (/INSERT INTO docs \(path, parent, id, data, deleted/i.test(q)) {
      const [path, id, jsonStr] = values;
      docs.set(path, { path, parent: "onboarding", id, deleted: false, data: JSON.parse(jsonStr) });
      return [];
    }
    if (/INSERT INTO docs \(path, parent, id, data\) SELECT x\.path/i.test(q)) {
      const linhas = JSON.parse(values[0]);
      for (const l of linhas) {
        const atual = docs.get(l.path);
        const merged = atual && !atual.deleted ? deepMerge(atual.data, l.data) : l.data;
        docs.set(l.path, { path: l.path, parent: l.parent, id: l.id, deleted: false, data: merged });
      }
      return [];
    }
    if (/UPDATE propostas_registro SET onboarding_id = \?/i.test(q)) {
      const [onbId, propId] = values;
      const p = propostas.get(propId);
      if (p) p.onboarding_id = onbId;
      return [];
    }
    if (/UPDATE propostas_registro SET cliente_id = \?/i.test(q)) {
      const [cliId, propId] = values;
      const p = propostas.get(propId);
      if (p && !p.cliente_id) p.cliente_id = cliId;
      return [];
    }
    return [];
  };

  return { db, docs, propostas };
}

test("deveAbrirOnboarding aceita somente propostas do tipo contrato com status aceita", () => {
  assert.equal(deveAbrirOnboarding({ tipo: "contrato", status: "aceita", cliente_nome: "Clínica Vida" }), true);
  assert.equal(deveAbrirOnboarding({ tipo: "contrato", status: "enviada", cliente_nome: "Clínica Vida" }), false);
  assert.equal(deveAbrirOnboarding({ tipo: "job_extra", status: "aceita", cliente_nome: "Clínica Vida" }), false);
  assert.equal(deveAbrirOnboarding({ tipo: "sebraetec", status: "aceita", cliente_nome: "Clínica Vida" }), false);
  assert.equal(deveAbrirOnboarding({ tipo: "contrato", status: "aceita", cliente_nome: "   " }), false);
});

test("resolverAtendimentoInicial atribui atendimento quando responsável está na lista da agência", () => {
  const lista = ["ANA", "MARIA CLARA", "PEDRO"];
  assert.equal(resolverAtendimentoInicial("Ana", lista), "ANA");
  assert.equal(resolverAtendimentoInicial("Ana Paula", lista), "ANA");
  assert.equal(resolverAtendimentoInicial("Maria Clara", lista), "MARIA CLARA");
  assert.equal(resolverAtendimentoInicial("Eduardo (Gestão)", lista), "");
  // Empate de primeiro nome não atribui errado
  assert.equal(resolverAtendimentoInicial("Maria", ["MARIA CLARA", "MARIA EDUARDA"]), "");
});

test("resolverMesesAlvoCarteira escolhe mês atual e futuros ou último mês disponível", () => {
  assert.deepEqual(resolverMesesAlvoCarteira(["2026-10", "2026-11", "2026-12", "2027-01"], "2026-12"), ["2026-12", "2027-01"]);
  assert.deepEqual(resolverMesesAlvoCarteira(["2026-10", "2026-11"], "2026-12"), ["2026-11"]);
  assert.deepEqual(resolverMesesAlvoCarteira([], "2026-12"), []);
});

test("garantirOnboardingDaProposta cria onboarding uma única vez (idempotente) com etapa proposta concluída", async () => {
  const mock = criarDbAutomacaoMock();
  const proposta = {
    id: "pr-100",
    tipo: "contrato",
    status: "aceita",
    cliente_id: "",
    cliente_nome: "Padaria Estrela",
    valor: 3800,
    obs: "Pacote social media + tráfego",
    responsavel_nome: "Ana Silva",
    onboarding_id: "",
  };
  mock.propostas.set(proposta.id, proposta);

  const auditorias = [];
  const u = { login: "ana", nome: "Ana Silva", papel: "atendimento" };

  const r1 = await garantirOnboardingDaProposta(proposta, u, {
    db: mock.db,
    hojeFn: () => "2026-12-02",
    agoraFn: () => "2026-12-02T17:15:00.000Z",
    slugFn: () => "padaria-estrela-a1b2",
    registrarAuditoria: async (...args) => auditorias.push(args),
  });

  assert.equal(r1.criado, true);
  assert.equal(r1.onboardingId, "padaria-estrela-a1b2");
  assert.equal(r1.atendimento, "ANA");
  assert.equal(proposta.onboarding_id, "padaria-estrela-a1b2");

  const doc = mock.docs.get("onboarding/padaria-estrela-a1b2")?.data;
  assert.ok(doc);
  assert.equal(doc.status, "andamento");
  assert.equal(doc.atendimento, "ANA");
  assert.equal(doc.ficha.valorMensal, 3800);
  assert.equal(doc.etapas.proposta.ok, true);
  assert.equal(auditorias.length, 1);

  // Segunda chamada (edição ou duplo clique) não duplica onboarding
  const r2 = await garantirOnboardingDaProposta(proposta, u, {
    db: mock.db,
    hojeFn: () => "2026-12-02",
    agoraFn: () => "2026-12-02T17:16:00.000Z",
    slugFn: () => "padaria-estrela-novo",
    registrarAuditoria: async (...args) => auditorias.push(args),
  });
  assert.equal(r2.criado, false);
  assert.equal(r2.onboardingId, "padaria-estrela-a1b2");
  assert.equal(auditorias.length, 1);
});

test("inserirCarteiraAoAnexarContrato coloca cliente na carteira mantendo onboarding em andamento e enriquecendo após IA", async () => {
  const mock = criarDbAutomacaoMock({ meses: ["2026-11", "2026-12", "2027-01"] });
  const proposta = { id: "pr-200", cliente_id: "", onboarding_id: "clinica-sol-1122" };
  mock.propostas.set(proposta.id, proposta);

  const onb = {
    id: "clinica-sol-1122",
    ...montarDocOnboardingDaProposta(
      { id: "pr-200", tipo: "contrato", status: "aceita", cliente_nome: "Clínica Sol", valor: 4500 },
      { hoje: "2026-12-02", em: "2026-12-02T17:00:00.000Z", atendimento: "PEDRO" }
    ),
  };
  mock.docs.set(`onboarding/${onb.id}`, { path: `onboarding/${onb.id}`, parent: "onboarding", id: onb.id, deleted: false, data: onb });

  const u = { login: "pedro", nome: "Pedro", papel: "atendimento" };
  const res = await inserirCarteiraAoAnexarContrato(onb, u, {
    db: mock.db,
    hojeFn: () => "2026-12-02",
    agoraFn: () => "2026-12-02T17:20:00.000Z",
    slugFn: () => "clinica-sol-99aa",
    registrarAuditoria: async () => {},
  });

  assert.equal(res.ok, true);
  assert.equal(res.criado, true);
  assert.equal(res.clienteId, "clinica-sol-99aa");
  assert.deepEqual(res.meses, ["2026-12", "2027-01"]);

  // Cliente inserido em dezembro e janeiro, não em novembro passado
  assert.equal(mock.docs.has("meses/2026-11/clientes/clinica-sol-99aa"), false);
  const cliDez = mock.docs.get("meses/2026-12/clientes/clinica-sol-99aa")?.data;
  assert.equal(cliDez.nome, "CLINICA SOL");
  assert.equal(cliDez.atendimento, "PEDRO");
  assert.equal(cliDez.tipo, "FEE MENSAL");
  assert.equal(cliDez.status, "ativo");

  // Onboarding permanece em andamento (ponto 2 validado) com etapas contrato e carteira marcadas
  const onbAtual = mock.docs.get("onboarding/clinica-sol-1122")?.data;
  assert.equal(onbAtual.status, "andamento");
  assert.equal(onbAtual.etapas.contrato.ok, true);
  assert.equal(onbAtual.etapas.carteira.ok, true);
  assert.equal(onbAtual.carteira.inserido.id, "clinica-sol-99aa");
  assert.equal(proposta.cliente_id, "clinica-sol-99aa");

  // Após leitura por IA, enriquece apenas campos vazios sem apagar o que já foi editado
  cliDez.obs = "Observação manual do atendimento";
  const onbComFicha = {
    ...onbAtual,
    id: onb.id,
    ficha: { ...onbAtual.ficha, postsSemana: 3, gravacoes: 4, cidade: "mossoro", uf: "rn", vigencia: 12 },
  };
  const enr = await enriquecerCarteiraComFicha(onbComFicha, { db: mock.db, agoraFn: () => "2026-12-02T17:25:00.000Z" });
  assert.equal(enr.atualizados, 2);

  const cliDezPos = mock.docs.get("meses/2026-12/clientes/clinica-sol-99aa")?.data;
  assert.equal(cliDezPos.conteudos, 12);
  assert.equal(cliDezPos.gravacao, 4);
  assert.equal(cliDezPos.cidade, "Mossoro");
  assert.equal(cliDezPos.uf, "RN");
  assert.equal(cliDezPos.obs, "Observação manual do atendimento");

  const dadosPreview = montarDadosClienteCarteira(onbComFicha, { tipos: ["FEE MENSAL"] });
  assert.equal(dadosPreview.conteudos, 12);
});
