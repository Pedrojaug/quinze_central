import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  PRIORIDADES_KANBAN,
  normalizarPrioridade,
  validarEntradaTarefa,
  serializarTarefaKanban,
} = await import("../api/_kanban_regras.js");
const {
  montarTituloPlanejamento,
  validarEntradaPlanejamento,
  resolverResponsavelCliente,
  calcularProgressoPlanejamentos,
} = await import("../api/_kanban_planejamentos.js");
const { criarRotasKanban } = await import("../api/_kanban.js");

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

function criarDbCompletoMock() {
  const tarefas = new Map();
  const planejamentos = new Map();
  const eventos = [];

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    // Planejamentos
    if (/SELECT \* FROM kanban_planejamentos WHERE mes_producao = \? AND NOT excluido/i.test(q)) {
      return [...planejamentos.values()].filter(p => p.mes_producao === values[0] && !p.excluido);
    }
    if (/SELECT DISTINCT mes_producao FROM kanban_planejamentos/i.test(q)) {
      return [...new Set([...planejamentos.values()].filter(p => !p.excluido).map(p => p.mes_producao))].map(m => ({ mes_producao: m }));
    }
    if (/SELECT cliente_id FROM kanban_planejamentos WHERE mes_producao = \?/i.test(q)) {
      return [...planejamentos.values()].filter(p => p.mes_producao === values[0] && !p.excluido).map(p => ({ cliente_id: p.cliente_id }));
    }
    if (/SELECT \* FROM kanban_planejamentos WHERE id = \? AND NOT excluido/i.test(q)) {
      const p = planejamentos.get(values[0]);
      return p && !p.excluido ? [p] : [];
    }
    if (/SELECT id, cliente_nome, criado_por_login FROM kanban_planejamentos WHERE id = \?/i.test(q)) {
      const p = planejamentos.get(values[0]);
      return p && !p.excluido ? [p] : [];
    }
    if (/INSERT INTO kanban_planejamentos/i.test(q)) {
      const [
        id, mes_producao, cliente_id, cliente_nome, titulo,
        responsavel_login, responsavel_nome, descricao, arquivado,
        criado_por_login, criado_por_nome,
      ] = values;
      const row = {
        id, mes_producao, cliente_id, cliente_nome, titulo,
        responsavel_login, responsavel_nome, descricao, arquivado: Boolean(arquivado),
        criado_por_login, criado_por_nome,
        criado_em: "2026-12-01T10:00:00.000Z", atualizado_em: "2026-12-01T10:00:00.000Z", excluido: false,
      };
      planejamentos.set(id, row);
      return [row];
    }
    if (/UPDATE kanban_planejamentos SET mes_producao =/i.test(q)) {
      const [
        mes_producao, cliente_id, cliente_nome, titulo,
        responsavel_login, responsavel_nome, descricao, arquivado, , , id,
      ] = values;
      const p = planejamentos.get(id);
      if (!p || p.excluido) return [];
      Object.assign(p, {
        mes_producao, cliente_id, cliente_nome, titulo,
        responsavel_login, responsavel_nome, descricao, arquivado: Boolean(arquivado),
      });
      return [p];
    }
    if (/UPDATE kanban_planejamentos SET excluido = true/i.test(q)) {
      const [, , id] = values;
      const p = planejamentos.get(id);
      if (p) p.excluido = true;
      return [];
    }

    // Tarefas
    if (/SELECT \* FROM kanban_tarefas WHERE mes_producao = \? AND NOT excluido/i.test(q)) {
      return [...tarefas.values()].filter(t => t.mes_producao === values[0] && !t.excluido);
    }
    if (/SELECT DISTINCT mes_producao FROM kanban_tarefas/i.test(q)) {
      return [...new Set([...tarefas.values()].filter(t => !t.excluido).map(t => t.mes_producao))].map(m => ({ mes_producao: m }));
    }
    if (/SELECT \* FROM kanban_tarefas WHERE id = \? AND NOT excluido/i.test(q)) {
      const t = tarefas.get(values[0]);
      return t && !t.excluido ? [t] : [];
    }
    if (/INSERT INTO kanban_tarefas/i.test(q)) {
      const [
        id, mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudoJson, criado_por_login, criado_por_nome,
      ] = values;
      const row = {
        id, mes_producao, cliente_id, cliente_nome, planejamento_id, peca_id: "", coluna, ordem: 0, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudo: JSON.parse(conteudoJson),
        ultimo_motivo_recusa: "", ultima_origem_recusa: "",
        total_recusas_internas: 0, total_recusas_cliente: 0,
        enviado_aprovacao_em: null, aprovado_interno_em: null, aprovado_cliente_em: null,
        criado_por_login, criado_por_nome,
        criado_em: "2026-12-04T14:00:00.000Z", atualizado_em: "2026-12-04T14:00:00.000Z", excluido: false,
      };
      tarefas.set(id, row);
      return [row];
    }
    if (/UPDATE kanban_tarefas SET mes_producao =/i.test(q)) {
      const [
        mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudoJson, , , id,
      ] = values;
      const t = tarefas.get(id);
      if (!t || t.excluido) return [];
      Object.assign(t, {
        mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudo: JSON.parse(conteudoJson),
      });
      return [t];
    }
    if (/UPDATE kanban_tarefas SET diretor_arte_login =/i.test(q)) {
      const [daLogin, daNome, , , id] = values;
      const t = tarefas.get(id);
      if (!t || t.excluido) return [];
      t.diretor_arte_login = daLogin;
      t.diretor_arte_nome = daNome;
      return [t];
    }
    if (/UPDATE kanban_tarefas SET planejamento_id = ''/i.test(q)) {
      const [, , pid] = values;
      for (const t of tarefas.values()) {
        if (t.planejamento_id === pid && !t.excluido) t.planejamento_id = "";
      }
      return [];
    }
    if (/INSERT INTO kanban_eventos/i.test(q)) {
      const mTipo = /VALUES\s*\(\?,\s*\?,\s*'([^']+)'/i.exec(q);
      eventos.push({ id: values[0], tarefa_id: values[1], tipo: mTipo ? mTipo[1] : String(values[2] || ""), motivo: values[4] || "" });
      return [];
    }
    return [];
  };

  return { db, tarefas, planejamentos, eventos };
}

test("migration 020_kanban_planejamentos.sql cria kanban_planejamentos, colunas de prioridade/hora, índices e GRANTs", () => {
  const sqlText = fs.readFileSync(path.join(process.cwd(), "migrations/020_kanban_planejamentos.sql"), "utf8");
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS kanban_planejamentos/i);
  assert.match(sqlText, /ADD COLUMN IF NOT EXISTS prioridade/i);
  assert.match(sqlText, /ADD COLUMN IF NOT EXISTS prazo_hora/i);
  assert.match(sqlText, /idx_kanban_tarefas_planejamento/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE kanban_planejamentos/i);
});

test("regras puras de Planejamento: título MÊS - CLIENTE, validação, match de Social Media e progresso (9/14 = 64%)", () => {
  assert.equal(
    montarTituloPlanejamento({ mesProducao: "2026-12", clienteNome: "Unicatólica" }),
    "DEZEMBRO - UNICATÓLICA"
  );
  assert.equal(validarEntradaPlanejamento({ clienteId: "" }, { mesPadrao: "2026-12" }).ok, false);
  const vp = validarEntradaPlanejamento({ clienteId: "cli-uni", mesProducao: "2026-12" }, { mesPadrao: "2026-12" });
  assert.equal(vp.ok, true);

  const equipe = [
    { login: "igor.sm", nome: "Igor Calado", funcao: "social" },
    { login: "maria.at", nome: "Maria Silva", funcao: "atendimento" },
  ];
  assert.equal(resolverResponsavelCliente({ social: "Igor Calado" }, equipe)?.login, "igor.sm");
  assert.equal(resolverResponsavelCliente({ social: "igor" }, equipe)?.login, "igor.sm");

  // 9 de 14 aprovadas pelo cliente => 64% (exatamente como no print do ClickUp)
  const subtarefas = [];
  for (let i = 0; i < 9; i++) {
    subtarefas.push({ id: `kb-${i}`, planejamentoId: "kp-uni", coluna: "aprovado_cliente", tipoMidia: "online" });
  }
  for (let i = 9; i < 14; i++) {
    subtarefas.push({
      id: `kb-${i}`,
      planejamentoId: "kp-uni",
      coluna: i === 13 ? "direcao_arte" : "elaborando",
      ultimoMotivoRecusa: i === 13 ? "Ajustar tipografia" : "",
      tipoMidia: "online",
    });
  }
  const res = calcularProgressoPlanejamentos(
    [{ id: "kp-uni", clienteId: "cli-uni", titulo: "DEZEMBRO - UNICATÓLICA" }],
    subtarefas,
    [{ id: "cli-uni", nome: "UNICATÓLICA", conteudos: 12, motions: 2 }]
  );
  assert.equal(res[0].totalSubtarefas, 14);
  assert.equal(res[0].concluidas, 9);
  assert.equal(res[0].progresso, 64);
  assert.equal(res[0].emAlteracao, 1);
  assert.equal(res[0].metaConteudos, 14);
});

test("regras de prioridade, prazoHora e indicadores de alteração na tarefa", () => {
  assert.deepEqual(PRIORIDADES_KANBAN.map(p => p.id), ["urgente", "alta", "normal", "baixa"]);
  assert.equal(normalizarPrioridade("ALTA"), "alta");
  assert.equal(normalizarPrioridade("desconhecida"), "normal");

  const vBadHora = validarEntradaTarefa({ clienteId: "c1", tipoMidia: "online", prazoHora: "25:99" }, { mesPadrao: "2026-12" });
  assert.equal(vBadHora.ok, false);
  assert.equal(vBadHora.code, "prazo_hora");

  const vOk = validarEntradaTarefa({
    clienteId: "c1",
    tipoMidia: "online",
    prazo: "2026-12-18",
    prazoHora: "18:00",
    prioridade: "alta",
    planejamentoId: "kp-1234",
  }, { mesPadrao: "2026-12" });
  assert.equal(vOk.ok, true);
  assert.equal(vOk.dados.prioridade, "alta");
  assert.equal(vOk.dados.prazoHora, "18:00");

  const s = serializarTarefaKanban({
    id: "kb-1",
    coluna: "direcao_arte",
    tipo_midia: "online",
    prioridade: "urgente",
    prazo: "2026-12-18",
    prazo_hora: "14:30",
    ultimo_motivo_recusa: "Trocar cor",
    total_recusas_internas: 1,
    total_recusas_cliente: 1,
    conteudo: {},
  });
  assert.equal(s.prioridade, "urgente");
  assert.equal(s.prazoHora, "14:30");
  assert.equal(s.progresso, 0);
  assert.equal(s.totalAlteracoes, 2);
  assert.equal(s.emAlteracao, true);
});

test("fluxo de rotas: criar/gerar planejamentos, adicionar subtarefas, reatribuir designer na Pauta e excluir preservando subtarefas", async () => {
  const mock = criarDbCompletoMock();
  const usuarios = [
    { login: "igor.sm", nome: "Igor Calado", funcao: "social" },
    { login: "artur.da", nome: "Artur Abdon", funcao: "diretor_arte" },
    { login: "carlos.da", nome: "Carlos Eduardo", funcao: "diretor_arte" },
    { login: "well.coord", nome: "Well Coord", funcao: "coordenador" },
  ];
  const clientes = [
    { id: "cli-uni", nome: "UNICATÓLICA", social: "Igor Calado", conteudos: 12, motions: 2 },
    { id: "cli-kids", nome: "KIDS SCHOOL", social: "Igor Calado", conteudos: 8, motions: 0 },
  ];

  const rotas = criarRotasKanban({
    db: mock.db,
    listarClientesComMes: async () => ({ mes: "2026-12", clientes }),
    listarUsuarios: async () => usuarios,
    lerConfigFormatos: async () => ({ extras: [] }),
    registrarAuditoria: async () => {},
    notificar: async () => {},
    hojeFn: () => "2026-12-18",
  });

  const uCoord = usuarios[3];
  const uSocial = usuarios[0];

  // 1) Criar planejamento manual para UNICATÓLICA -> gera título automático e puxa Igor Calado
  const rPlan = criarResMock();
  await rotas["plan.salvar"](uCoord, {
    method: "POST",
    body: { clienteId: "cli-uni", mesProducao: "2026-12" },
  }, rPlan);
  assert.equal(rPlan.statusCode, 200);
  assert.equal(rPlan.body.planejamento.titulo, "DEZEMBRO - UNICATÓLICA");
  assert.equal(rPlan.body.planejamento.responsavelLogin, "igor.sm");
  const planUniId = rPlan.body.planejamento.id;

  // 2) Gerar planejamentos do mês pela Carteira -> cria só o que falta (KIDS SCHOOL) e não duplica UNICATÓLICA
  const rGerar = criarResMock();
  await rotas["plan.gerar-mes"](uCoord, { method: "POST", body: { mesProducao: "2026-12" } }, rGerar);
  assert.equal(rGerar.statusCode, 200);
  assert.equal(rGerar.body.criados, 1);
  assert.equal(rGerar.body.jaExistiam, 1);
  assert.equal(rGerar.body.planejamentos[0].titulo, "DEZEMBRO - KIDS SCHOOL");

  // 3) Criar subtarefa dentro do planejamento com prioridade e horário de prazo
  const rSub = criarResMock();
  await rotas.salvar(uSocial, {
    method: "POST",
    body: {
      clienteId: "cli-uni",
      planejamentoId: planUniId,
      tipoMidia: "online",
      mesProducao: "2026-12",
      dataPeca: "2026-12-20",
      formato: "Carrossel",
      tituloResumo: "Programação Natal",
      diretorArteLogin: "artur.da",
      prazo: "2026-12-19",
      prazoHora: "18:00",
      prioridade: "alta",
    },
  }, rSub);
  assert.equal(rSub.statusCode, 200);
  const subId = rSub.body.tarefa.id;
  assert.equal(rSub.body.tarefa.planejamentoId, planUniId);
  assert.equal(rSub.body.tarefa.prioridade, "alta");
  assert.equal(rSub.body.tarefa.prazoHora, "18:00");

  // 4) Inicio retorna planejamentos com contagem de subtarefas e tarefas contendo SOMENTE subtarefas (nunca planejamentos)
  const rIni = criarResMock();
  await rotas.inicio(uCoord, { method: "GET", query: { mes: "2026-12" } }, rIni);
  assert.equal(rIni.statusCode, 200);
  assert.equal(rIni.body.planejamentos.length, 2);
  assert.equal(rIni.body.tarefas.length, 1);
  assert.equal(rIni.body.tarefas[0].id, subId);
  const pUni = rIni.body.planejamentos.find(p => p.id === planUniId);
  assert.equal(pUni.totalSubtarefas, 1);
  assert.equal(pUni.progresso, 0);

  // 5) Reatribuir designer (drag-and-drop na Pauta Designers)
  const rDa = criarResMock();
  await rotas["atribuir-da"](uCoord, {
    method: "POST",
    body: { id: subId, diretorArteLogin: "carlos.da" },
  }, rDa);
  assert.equal(rDa.statusCode, 200);
  assert.equal(rDa.body.tarefa.diretorArteLogin, "carlos.da");
  assert.equal(rDa.body.tarefa.diretorArteNome, "Carlos Eduardo");
  assert.ok(mock.eventos.some(e => e.tipo === "atribuir_da" && e.tarefa_id === subId));

  // Se estiver em direcao_arte, bloqueia remover designer
  mock.tarefas.get(subId).coluna = "direcao_arte";
  const rSemDa = criarResMock();
  await rotas["atribuir-da"](uCoord, { method: "POST", body: { id: subId, diretorArteLogin: "" } }, rSemDa);
  assert.equal(rSemDa.statusCode, 400);
  assert.equal(rSemDa.body.code, "sem_diretor_arte");

  // 6) Excluir planejamento preserva a subtarefa (apenas limpa planejamento_id)
  const rExc = criarResMock();
  await rotas["plan.excluir"](uCoord, { method: "POST", body: { id: planUniId } }, rExc);
  assert.equal(rExc.statusCode, 200);
  assert.equal(mock.planejamentos.get(planUniId).excluido, true);
  assert.equal(mock.tarefas.get(subId).excluido, false);
  assert.equal(mock.tarefas.get(subId).planejamento_id, "");
});
