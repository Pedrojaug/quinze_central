process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import {
  eventoNotificaUsuario,
  mencoesNaoLidasPara,
  marcarMencoesLidasNaPeca,
} from "../api/_pecas_mencoes.js";
import {
  montarNotificacoesKanbanSalvar,
  montarNotificacoesKanbanMover,
  montarNotificacoesKanbanDecisaoCliente,
  montarNotificacaoSuporteNovo,
  montarNotificacaoSuporteReaberto,
  montarNotificacaoSuporteAtualizado,
} from "../api/_notificacoes_eventos.js";
import { ORIGENS_AVISO } from "../api/_avisos_regras.js";
import { criarRotasAvisos } from "../api/_avisos.js";

test("ORIGENS_AVISO inclui kanban e suporte", () => {
  assert.equal(ORIGENS_AVISO.includes("kanban"), true);
  assert.equal(ORIGENS_AVISO.includes("suporte"), true);
});

test("Fila de Peças: envio e reenvio pendentes notificam aprovadores selecionados ou gerais, e somem após decisão", () => {
  const pecaComAprov = {
    id: "p-fila-1",
    titulo: "Post Dia das Mães",
    clienteNome: "Cliente A",
    status: "pendente",
    versao: 1,
    remetente: { login: "artur.da", nome: "Artur" },
    aprovadores: [{ login: "coord1", nome: "Coord 1" }],
    historico: [
      { id: "h-env", tipo: "envio", versao: 1, em: "2026-12-17T10:00:00Z", por: { login: "artur.da", nome: "Artur" }, comentario: "", mencoes: [], vistoPor: ["artur.da"] },
    ],
  };

  // Aprovador selecionado é notificado; outro coordenador não selecionado e o próprio DA não são
  const nCoord1 = mencoesNaoLidasPara(pecaComAprov, "coord1", { ehAprovadorGeral: true });
  assert.equal(nCoord1.length, 1);
  assert.equal(nCoord1[0].tipo, "envio");
  assert.equal(nCoord1[0].ehFilaPendente, true);
  assert.equal(mencoesNaoLidasPara(pecaComAprov, "coord2", { ehAprovadorGeral: true }).length, 0);
  assert.equal(mencoesNaoLidasPara(pecaComAprov, "artur.da", { ehAprovadorGeral: false }).length, 0);

  // Marcar como lida limpa para coord1
  assert.equal(marcarMencoesLidasNaPeca(pecaComAprov, "coord1", null, { ehAprovadorGeral: true }), true);
  assert.equal(mencoesNaoLidasPara(pecaComAprov, "coord1", { ehAprovadorGeral: true }).length, 0);

  // Sem aprovadores selecionados: notifica qualquer aprovador geral enquanto pendente
  const pecaGeral = {
    id: "p-fila-2",
    titulo: "Story Promo",
    clienteNome: "Cliente B",
    status: "pendente",
    versao: 2,
    remetente: { login: "artur.da", nome: "Artur" },
    aprovadores: [],
    historico: [
      { id: "h-v1", tipo: "envio", versao: 1, em: "2026-12-16T10:00:00Z", por: { login: "artur.da", nome: "Artur" }, comentario: "", mencoes: [], vistoPor: ["artur.da"] },
      { id: "h-v2", tipo: "reenvio", versao: 2, em: "2026-12-17T11:00:00Z", por: { login: "artur.da", nome: "Artur" }, comentario: "Ajustado", mencoes: [], vistoPor: ["artur.da"] },
    ],
  };

  // Apenas v2 (versão atual) notifica aprovador geral; perfil comum não recebe
  const nGeral = mencoesNaoLidasPara(pecaGeral, "gestao1", { ehAprovadorGeral: true });
  assert.deepEqual(nGeral.map(x => x.hid), ["h-v2"]);
  assert.equal(mencoesNaoLidasPara(pecaGeral, "social1", { ehAprovadorGeral: false }).length, 0);

  // Depois que a peça deixa de ser pendente, o alerta de fila some automaticamente
  const pecaAprovada = { ...pecaGeral, status: "aprovada" };
  assert.equal(eventoNotificaUsuario(pecaAprovada, pecaAprovada.historico[1], "gestao1", { ehAprovadorGeral: true }), false);
});

test("Kanban: salvar, mover e decisão do cliente geram notificações direcionadas sem auto-notificar", () => {
  const nova = {
    id: "kb-abc123",
    cliente_nome: "LOJA X",
    titulo_card: "20/12 - POST - NATAL",
    coluna: "direcao_arte",
    responsavel_login: "ana.social",
    diretor_arte_login: "artur.da",
  };

  const avsSalvar = montarNotificacoesKanbanSalvar({
    antes: null,
    depois: nova,
    autorLogin: "coord1",
    autorNome: "Marcos",
    hoje: "2026-12-17",
  });
  assert.equal(avsSalvar.length, 2);
  assert.deepEqual(avsSalvar[0].publicoAlvo, ["ana.social"]);
  assert.equal(avsSalvar[0].origem, "kanban");
  assert.equal(avsSalvar[0].exigePopup, false);
  assert.deepEqual(avsSalvar[1].publicoAlvo, ["artur.da"]);

  // Auto-atribuição não gera notificação
  const avsAuto = montarNotificacoesKanbanSalvar({
    antes: null,
    depois: { ...nova, responsavel_login: "coord1", diretor_arte_login: "" },
    autorLogin: "coord1",
    autorNome: "Marcos",
    hoje: "2026-12-17",
  });
  assert.equal(avsAuto.length, 0);

  // Devolver de aprovação para direção de arte notifica DA com o motivo
  const avsMover = montarNotificacoesKanbanMover({
    antes: { ...nova, coluna: "aprovacao_interna" },
    depois: { ...nova, coluna: "direcao_arte" },
    motivo: "Corrigir contraste do texto",
    autorLogin: "coord1",
    autorNome: "Marcos",
    hoje: "2026-12-17",
  });
  assert.equal(avsMover.length, 1);
  assert.deepEqual(avsMover[0].publicoAlvo, ["artur.da"]);
  assert.match(avsMover[0].texto, /Corrigir contraste/);

  // Aprovação do cliente notifica responsável e DA (excluindo quem registrou)
  const avsCli = montarNotificacoesKanbanDecisaoCliente({
    tarefa: nova,
    aprovado: true,
    autorLogin: "ana.social",
    autorNome: "Ana",
    hoje: "2026-12-17",
  });
  assert.equal(avsCli.length, 1);
  assert.deepEqual(avsCli[0].publicoAlvo, ["artur.da"]);
  assert.match(avsCli[0].titulo, /Aprovado pelo cliente/);
});

test("Suporte: novo chamado, reabertura e atualização do dev montam notificações corretas", () => {
  const chamado = {
    id: 42,
    usuario_login: "lais",
    tipo: "bug",
    area: "pecas",
    urgente: true,
    descricao: "Botão de download não abre no celular",
    status: "enviado",
    resposta_usuario: "",
    reaberturas_count: 1,
  };

  const nNovo = montarNotificacaoSuporteNovo({
    chamado,
    devLogins: ["inteligentte", "equipe.inteligentte"],
    autorLogin: "lais",
    autorNome: "Laís",
    hoje: "2026-12-17",
  });
  assert.ok(nNovo);
  assert.deepEqual(nNovo.publicoAlvo, ["inteligentte"]); // conta técnica filtrada
  assert.equal(nNovo.origem, "suporte");
  assert.equal(nNovo.exigePopup, false);
  assert.equal(nNovo.acaoUrl, "/dev");
  assert.match(nNovo.titulo, /URGENTE.*#42/);

  const nReab = montarNotificacaoSuporteReaberto({
    chamado,
    motivo: "Voltou a acontecer no Safari",
    devLogins: ["inteligentte"],
    autorLogin: "lais",
    autorNome: "Laís",
    hoje: "2026-12-17",
  });
  assert.ok(nReab);
  assert.match(nReab.texto, /Safari/);

  // Sem mudança de status nem resposta -> null
  assert.equal(
    montarNotificacaoSuporteAtualizado({
      antes: chamado,
      depois: chamado,
      autorLogin: "inteligentte",
      hoje: "2026-12-17",
    }),
    null
  );

  // Finalizado com resposta -> notifica o autor do chamado
  const nAt = montarNotificacaoSuporteAtualizado({
    antes: chamado,
    depois: { ...chamado, status: "finalizado", resposta_usuario: "Corrigido na atualização de hoje!" },
    autorLogin: "inteligentte",
    autorNome: "Inteligentte",
    hoje: "2026-12-17",
  });
  assert.ok(nAt);
  assert.deepEqual(nAt.publicoAlvo, ["lais"]);
  assert.equal(nAt.acaoUrl, "/suporte");
  assert.match(nAt.titulo, /Finalizado/);
  assert.match(nAt.texto, /Corrigido na atualização/);
});

test("avi/ler-todos marca apenas notificações não obrigatórias (exige_popup = false) do usuário", async () => {
  const inseridos = [];
  const fakeDb = async (strings, ...values) => {
    const q = strings.join(" ");
    if (/FROM avisos\b/i.test(q) && /exige_popup = false/i.test(q)) {
      return [
        { id: "av-kb-1", publico_tipo: "pessoa", publico_alvo: ["lais"], exige_popup: false },
        { id: "av-sup-1", publico_tipo: "pessoa", publico_alvo: ["lais"], exige_popup: false },
        { id: "av-outro", publico_tipo: "pessoa", publico_alvo: ["artur"], exige_popup: false },
      ];
    }
    if (/FROM avisos_leituras/i.test(q)) {
      return [{ aviso_id: "av-sup-1" }];
    }
    if (/INSERT INTO avisos_leituras/i.test(q)) {
      inseridos.push({ avisoId: values[0], login: values[1] });
      return [];
    }
    return [];
  };

  const rotas = criarRotasAvisos({ db: fakeDb, hojeFn: () => "2026-12-17" });
  let statusCode = 200;
  let body = null;
  const res = {
    status(c) { statusCode = c; return this; },
    json(d) { body = d; return this; },
  };
  await rotas["ler-todos"](
    { login: "lais", nome: "Laís", funcao: "atendimento" },
    { method: "POST", body: {} },
    res
  );

  assert.equal(statusCode, 200);
  assert.equal(body.ok, true);
  assert.equal(body.marcadas, 1);
  assert.deepEqual(body.ids, ["av-kb-1"]);
  assert.deepEqual(inseridos, [{ avisoId: "av-kb-1", login: "lais" }]);
});
