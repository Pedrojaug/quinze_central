import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const {
  processarAvisoNovaCarteira,
  processarAvisoContratosFaltantes,
  processarAvisosPendenciasVencidas,
  processarAvisoReclamacoesSemanal,
} = await import("../api/_avisos_automacoes.js");

test("processarAvisoNovaCarteira não dispara fora do penúltimo dia do mês", async () => {
  let publicou = false;
  const r = await processarAvisoNovaCarteira({
    hoje: "2026-11-28",
    publicarAviso: async () => { publicou = true; return { ok: true }; },
  });
  assert.equal(r.executado, false);
  assert.equal(r.motivo, "nao_e_penultimo_dia");
  assert.equal(publicou, false);
});

test("processarAvisoNovaCarteira dispara no penúltimo dia com popup, chave idempotente e WhatsApp sem duplicar", async () => {
  const publicados = [];
  const mensagens = [];
  const travas = new Set();

  const deps = {
    hoje: "2026-11-29",
    db: {},
    publicarAviso: async (payload) => {
      publicados.push(payload);
      return { ok: true, aviso: { id: "av-cart-1" } };
    },
    listarClientesCarteira: async () => [{ id: "c1" }, { id: "c2" }],
    listarUsuarios: async () => [],
    whatsappAtivo: () => true,
    lerDoc: async () => ({ destino: "5585999990001, 5585999990002", numeroTeste: "5585888880000" }),
    criarTrava: async (_a, _c, chave) => {
      if (travas.has(chave)) return false;
      travas.add(chave);
      return true;
    },
    enviarWhatsApp: async (destino, texto) => {
      mensagens.push({ destino, texto });
      return { ok: true };
    },
    env: { VERCEL_ENV: "production" },
  };

  const r1 = await processarAvisoNovaCarteira(deps);
  assert.equal(r1.executado, true);
  assert.equal(r1.mesAlvo, "2026-12");
  assert.equal(r1.whatsapp.enviado, true);
  assert.equal(r1.whatsapp.sucessos, 2);
  assert.equal(publicados.length, 1);
  assert.equal(publicados[0].publicoTipo, "perfil");
  assert.deepEqual(publicados[0].publicoAlvo, ["coordenador"]);
  assert.equal(publicados[0].exigePopup, true);
  assert.equal(publicados[0].origem, "carteira");
  assert.equal(publicados[0].chaveOrigem, "nova_carteira:2026-12");
  assert.equal(publicados[0].acaoUrl, "/app?m=atendimento#cli");
  assert.equal(mensagens.length, 2);

  // Segunda execução no mesmo dia não reenvia WhatsApp
  const r2 = await processarAvisoNovaCarteira(deps);
  assert.equal(r2.executado, true);
  assert.equal(r2.whatsapp.enviado, false);
  assert.equal(r2.whatsapp.motivo, "ja_enviado");
  assert.equal(mensagens.length, 2);
});

test("processarAvisoNovaCarteira em preview usa apenas número de teste", async () => {
  const mensagens = [];
  const r = await processarAvisoNovaCarteira({
    hoje: "2026-12-30", // penúltimo dia de dezembro (31 dias)
    db: {},
    publicarAviso: async () => ({ ok: true, aviso: { id: "av-cart-2" } }),
    listarClientesCarteira: async () => [],
    listarUsuarios: async () => [],
    whatsappAtivo: () => true,
    lerDoc: async () => ({ destino: "5585999990001", numeroTeste: "5585888880000" }),
    criarTrava: async () => true,
    enviarWhatsApp: async (destino, texto) => {
      mensagens.push({ destino, texto });
      return { ok: true };
    },
    env: { VERCEL_ENV: "preview" },
  });
  assert.equal(r.mesAlvo, "2027-01");
  assert.equal(r.whatsapp.teste, true);
  assert.deepEqual(mensagens.map(m => m.destino), ["5585888880000"]);
});

test("processarAvisoContratosFaltantes dispara apenas às segundas-feiras e encerra quando zera", async () => {
  const rTerca = await processarAvisoContratosFaltantes({ hoje: "2026-12-01" }); // terça-feira
  assert.equal(rTerca.executado, false);
  assert.equal(rTerca.motivo, "nao_e_segunda");

  const publicados = [];
  const rSegunda = await processarAvisoContratosFaltantes({
    hoje: "2026-11-30", // segunda-feira
    db: {},
    listarClientes: async () => [
      { id: "c1", nome: "Empresa Um" },
      { id: "c2", nome: "Empresa Dois" },
    ],
    listarContratos: async () => [{ id: "ct1", clienteId: "c1", contraparte: "Empresa Um", dataFinal: "2027-01-01", prazoMeses: 12 }],
    listarUsuarios: async () => [],
    publicarAviso: async (payload) => {
      publicados.push(payload);
      return { ok: true, aviso: { id: "av-ct-1" } };
    },
    desativarAviso: async () => ({ ok: true, count: 0 }),
  });
  assert.equal(rSegunda.executado, true);
  assert.equal(rSegunda.totalFaltantes, 1);
  assert.equal(publicados.length, 1);
  assert.deepEqual(publicados[0].publicoAlvo, ["gestao", "mestre"]);
  assert.equal(publicados[0].exigePopup, true);
  assert.equal(publicados[0].origem, "contratos");
  assert.equal(publicados[0].chaveOrigem, "contratos_faltantes:2026-11-30");
  assert.equal(publicados[0].acaoUrl, "/app?m=administrativo#contratos");

  let desativado = false;
  const rZerado = await processarAvisoContratosFaltantes({
    hoje: "2026-11-30",
    db: {},
    listarClientes: async () => [{ id: "c1", nome: "Empresa Um" }],
    listarContratos: async () => [{ id: "ct1", clienteId: "c1", contraparte: "Empresa Um", dataFinal: "2027-01-01", prazoMeses: 12 }],
    desativarAviso: async () => { desativado = true; return { ok: true, count: 1 }; },
  });
  assert.equal(rZerado.totalFaltantes, 0);
  assert.equal(desativado, true);
});

test("processarAvisosPendenciasVencidas consolida atrasos por responsável apenas no sininho em dias úteis", async () => {
  const rSabado = await processarAvisosPendenciasVencidas({ hoje: "2026-12-05" });
  assert.equal(rSabado.executado, false);
  assert.equal(rSabado.motivo, "nao_e_dia_util");

  const publicados = [];
  const rUtil = await processarAvisosPendenciasVencidas({
    hoje: "2026-12-01",
    db: {},
    listarUsuarios: async () => [
      { login: "ana", nome: "Ana", perfil: "atendimento" },
      { login: "bruno", nome: "Bruno", perfil: "atendimento" },
    ],
    listarPendencias: async () => [
      { id: "p1", status: "aguardando_retorno", prazo: "2026-11-28", clienteNome: "Cliente A", titulo: "Orçamento", responsavel: { login: "ana" } },
      { id: "p2", status: "aguardando_retorno", prazo: "2026-11-30", clienteNome: "Cliente B", titulo: "Layout", responsavel: { login: "ana" } },
      { id: "p3", status: "aguardando_retorno", prazo: "2026-12-01", clienteNome: "Cliente C", titulo: "Hoje não venceu", responsavel: { login: "bruno" } },
      { id: "p4", status: "respondida", prazo: "2026-11-20", clienteNome: "Cliente D", titulo: "Já respondida", responsavel: { login: "bruno" } },
    ],
    publicarAviso: async (payload) => {
      publicados.push(payload);
      return { ok: true, aviso: { id: `av-pend-${publicados.length}` } };
    },
  });
  assert.equal(rUtil.executado, true);
  assert.equal(rUtil.totalResponsaveis, 1);
  assert.equal(publicados.length, 1);
  assert.equal(publicados[0].publicoTipo, "pessoa");
  assert.deepEqual(publicados[0].publicoAlvo, ["ana"]);
  assert.equal(publicados[0].exigePopup, false);
  assert.equal(publicados[0].origem, "pendencias");
  assert.equal(publicados[0].chaveOrigem, "pendencias_vencidas:ana:2026-12-01");
  assert.equal(publicados[0].acaoUrl, "/app?m=minhas_tarefas#pendencias");
});

test("processarAvisoReclamacoesSemanal dispara apenas às sextas-feiras para o perfil atendimento", async () => {
  const rQuinta = await processarAvisoReclamacoesSemanal({ hoje: "2026-12-03" });
  assert.equal(rQuinta.executado, false);
  assert.equal(rQuinta.motivo, "nao_e_sexta");

  const publicados = [];
  const rSexta = await processarAvisoReclamacoesSemanal({
    hoje: "2026-12-04",
    db: {},
    listarUsuarios: async () => [],
    publicarAviso: async (payload) => {
      publicados.push(payload);
      return { ok: true, aviso: { id: "av-rec-1" } };
    },
  });
  assert.equal(rSexta.executado, true);
  assert.equal(publicados.length, 1);
  assert.equal(publicados[0].publicoTipo, "perfil");
  assert.deepEqual(publicados[0].publicoAlvo, ["atendimento"]);
  assert.equal(publicados[0].exigePopup, true);
  assert.equal(publicados[0].origem, "reclamacoes");
  assert.equal(publicados[0].dataFim, "2026-12-07");
  assert.equal(publicados[0].chaveOrigem, "reclamacoes_semana:2026-12-04");
  assert.equal(publicados[0].acaoUrl, "/app?m=atendimento#reclamacoes");
});
