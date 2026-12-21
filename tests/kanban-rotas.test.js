import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const { criarRotasKanban } = await import("../api/_kanban.js");
const {
  sincronizarKanbanAposDecisaoInterna,
  aplicarDecisaoCliente,
  pecaTemArteEnviada,
  montarFilaAprovacaoKanban,
} = await import("../api/_kanban_pecas.js");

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

function criarDbKanbanMock() {
  const tarefas = new Map();
  const eventos = [];

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    if (/SELECT \* FROM kanban_tarefas WHERE mes_producao = \? AND NOT excluido AND peca_id <> ''/i.test(q)) {
      return [...tarefas.values()].filter(t => t.mes_producao === values[0] && !t.excluido && Boolean(t.peca_id));
    }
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
    if (/SELECT id, coluna FROM kanban_tarefas WHERE id = \? AND NOT excluido/i.test(q)) {
      const t = tarefas.get(values[0]);
      return t && !t.excluido ? [{ id: t.id, coluna: t.coluna }] : [];
    }
    if (/SELECT \* FROM kanban_tarefas WHERE peca_id = \? AND NOT excluido/i.test(q)) {
      const t = [...tarefas.values()].find(x => x.peca_id === values[0] && !x.excluido);
      return t ? [t] : [];
    }
    if (/SELECT id, titulo_card, coluna, mes_producao FROM kanban_tarefas WHERE cliente_id = \?/i.test(q)) {
      return [...tarefas.values()].filter(t => t.cliente_id === values[0] && t.coluna !== "aprovado_cliente" && !t.excluido);
    }
    if (/SELECT id, cliente_nome, criado_por_login FROM kanban_tarefas WHERE id = \?/i.test(q)) {
      const t = tarefas.get(values[0]);
      return t && !t.excluido ? [t] : [];
    }
    if (/SELECT \* FROM kanban_eventos WHERE tarefa_id = \?/i.test(q)) {
      return eventos.filter(e => e.tarefa_id === values[0]);
    }
    if (/INSERT INTO kanban_tarefas/i.test(q)) {
      const [
        id, mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudoJson, criado_por_login, criado_por_nome,
      ] = values;
      const row = {
        id, mes_producao, cliente_id, cliente_nome, planejamento_id, peca_id: "", coluna, status_design: "para_fazer",
        iniciado_design_em: null, produzido_por_login: "", produzido_por_nome: "", produzido_em: null, ordem: 0, tipo_midia,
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
        mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, status_design, , tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudoJson, , , id,
      ] = values;
      const t = tarefas.get(id);
      if (!t || t.excluido) return [];
      Object.assign(t, {
        mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, status_design, tipo_midia,
        data_peca, formato, titulo_resumo, titulo_card,
        responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
        prazo, prazo_hora, prioridade, conteudo: JSON.parse(conteudoJson),
      });
      if (status_design === "em_andamento" && !t.iniciado_design_em) t.iniciado_design_em = "2026-12-04T14:30:00.000Z";
      return [t];
    }
    if (/UPDATE kanban_tarefas SET status_design = \?/i.test(q)) {
      const [status_design, , , , id] = values;
      const t = tarefas.get(id);
      if (!t || t.excluido) return [];
      t.status_design = status_design;
      if (status_design === "em_andamento" && !t.iniciado_design_em) t.iniciado_design_em = "2026-12-04T14:30:00.000Z";
      return [t];
    }
    if (/UPDATE kanban_tarefas SET coluna = 'aprovacao_interna'/i.test(q)) {
      const [peca_id, produzido_por_login, produzido_por_nome, , , id] = values;
      const t = tarefas.get(id);
      Object.assign(t, {
        coluna: "aprovacao_interna",
        status_design: "em_revisao",
        peca_id,
        produzido_por_login,
        produzido_por_nome,
        produzido_em: "2026-12-04T14:45:00.000Z",
        ultimo_motivo_recusa: "",
        ultima_origem_recusa: "",
      });
      return [t];
    }
    if (/UPDATE kanban_tarefas SET coluna = 'aprovacao_cliente'/i.test(q)) {
      const [, , id] = values;
      const t = tarefas.get(id);
      Object.assign(t, { coluna: "aprovacao_cliente", status_design: "em_revisao", aprovado_interno_em: "2026-12-04T15:00:00.000Z", ultimo_motivo_recusa: "", ultima_origem_recusa: "" });
      return [t];
    }
    if (/UPDATE kanban_tarefas SET coluna = 'aprovado_cliente'/i.test(q)) {
      const [, , id] = values;
      const t = tarefas.get(id);
      Object.assign(t, { coluna: "aprovado_cliente", status_design: "em_revisao", aprovado_cliente_em: "2026-12-04T16:00:00.000Z", ultimo_motivo_recusa: "", ultima_origem_recusa: "" });
      return [t];
    }
    if (/UPDATE kanban_tarefas SET coluna = 'direcao_arte'/i.test(q)) {
      const [motivo, , , id] = values;
      const t = tarefas.get(id);
      const ehCli = /ultima_origem_recusa = 'cliente'/i.test(q);
      Object.assign(t, {
        coluna: "direcao_arte",
        status_design: "para_alteracao",
        ultimo_motivo_recusa: motivo,
        ultima_origem_recusa: ehCli ? "cliente" : "interna",
        total_recusas_internas: t.total_recusas_internas + (ehCli ? 0 : 1),
        total_recusas_cliente: t.total_recusas_cliente + (ehCli ? 1 : 0),
      });
      return [t];
    }
    if (/UPDATE kanban_tarefas SET coluna = \?/i.test(q)) {
      const [coluna, status_design, voltando, motivo, , , id] = values;
      const t = tarefas.get(id);
      t.coluna = coluna;
      t.status_design = status_design;
      if (voltando) t.ultimo_motivo_recusa = motivo;
      return [t];
    }
    if (/UPDATE kanban_tarefas SET excluido = true.*WHERE cliente_id = \?/i.test(q)) {
      const [, , cid] = values;
      const afetadas = [];
      for (const t of tarefas.values()) {
        if (t.cliente_id === cid && t.coluna !== "aprovado_cliente" && !t.excluido) {
          t.excluido = true;
          afetadas.push({ id: t.id });
        }
      }
      return afetadas;
    }
    if (/INSERT INTO kanban_eventos/i.test(q)) {
      eventos.push({ id: values[0], tarefa_id: values[1], tipo: values[2] });
      return [];
    }
    return [];
  };

  return { db, tarefas, eventos };
}

test("fluxo completo do Kanban: criação, travas, envio para Aprovação de Peças, recusa, aprovação cliente e saída da carteira", async () => {
  const mock = criarDbKanbanMock();
  const pecasMem = new Map();
  let cfgFormatos = { extras: [] };

  const usuarios = [
    { login: "social1", nome: "Maria Social", funcao: "social" },
    { login: "artur.da", nome: "Artur DA", funcao: "diretor_arte" },
    { login: "coord1", nome: "Carla Coord", funcao: "coordenador" },
    { login: "atend1", nome: "Ana Atend", funcao: "atendimento" },
  ];

  const rotas = criarRotasKanban({
    db: mock.db,
    listarClientesComMes: async () => ({
      mes: "2026-12",
      clientes: [{ id: "cli-alfa", nome: "ALFA", conteudos: 8, motions: 2 }],
    }),
    listarUsuarios: async () => usuarios,
    lerConfigFormatos: async () => cfgFormatos,
    gravarConfigFormatos: async doc => { cfgFormatos = doc; },
    conferirArquivos: async (_u, arr) => ({ arquivos: arr || [] }),
    conferirLinks: arr => ({ links: arr || [] }),
    enviarParaPecas: async ({ tarefa, u }) => {
      const pid = tarefa.peca_id || "pec-1";
      const prev = pecasMem.get(pid);
      const versao = prev ? prev.versao + 1 : 1;
      pecasMem.set(pid, { id: pid, kanbanTarefaId: tarefa.id, status: "pendente", versao, historico: [], remetente: { login: u.login, nome: u.nome } });
      return { pecaId: pid, versao, reenvio: !!prev };
    },
    decidirCliente: args => aplicarDecisaoCliente({
      ...args,
      lerPeca: async id => pecasMem.get(id) || null,
      gravarPeca: async (id, doc) => { pecasMem.set(id, doc); },
    }),
    registrarAuditoria: async () => {},
    hojeFn: () => "2026-12-04",
  });

  const uSocial = usuarios[0];
  const uDa = usuarios[1];
  const uCoord = usuarios[2];
  const uAtend = usuarios[3];

  // 1) Bloqueia cliente que não está na Carteira (ex.: em onboarding)
  const rFora = criarResMock();
  await rotas.salvar(uSocial, {
    method: "POST",
    body: { clienteId: "lead-onb", tipoMidia: "online", mesProducao: "2026-12" },
  }, rFora);
  assert.equal(rFora.statusCode, 400);
  assert.equal(rFora.body.code, "cliente_fora_carteira");

  // 2) Cria card em A fazer com campos ainda em branco
  const rCriar = criarResMock();
  await rotas.salvar(uSocial, {
    method: "POST",
    body: { clienteId: "cli-alfa", tipoMidia: "online", mesProducao: "2026-12" },
  }, rCriar);
  assert.equal(rCriar.statusCode, 200);
  const tid = rCriar.body.tarefa.id;
  assert.equal(rCriar.body.tarefa.coluna, "a_fazer");

  // 3) Tenta mover para Direção de arte incompleto -> bloqueado
  const rBloq = criarResMock();
  await rotas.mover(uSocial, { method: "POST", body: { id: tid, coluna: "direcao_arte" } }, rBloq);
  assert.equal(rBloq.statusCode, 400);
  assert.equal(rBloq.body.code, "padrao_incompleto");

  // 4) Completa padrão Online + escolhe DA e move para Direção de arte
  const rEdit = criarResMock();
  await rotas.salvar(uSocial, {
    method: "POST",
    body: {
      id: tid,
      clienteId: "cli-alfa",
      tipoMidia: "online",
      mesProducao: "2026-12",
      coluna: "direcao_arte",
      dataPeca: "2026-12-10",
      formato: "Post",
      tituloResumo: "Natal Alfa",
      diretorArteLogin: "artur.da",
      conteudo: {
        ideia: "Post comemorativo",
        paginas: [{ pagina: 1, texto: "Feliz Natal!" }],
        fotoSugestao: "Foto equipe Drive",
        legenda: "Boas festas! Fale conosco no link da bio.",
      },
    },
  }, rEdit);
  assert.equal(rEdit.statusCode, 200);
  assert.equal(rEdit.body.tarefa.coluna, "direcao_arte");
  assert.equal(rEdit.body.tarefa.statusDesign, "para_fazer");
  assert.equal(rEdit.body.tarefa.produzidoPorLogin, "");
  assert.equal(rEdit.body.tarefa.tituloCard, "10/12 - POST - NATAL ALFA");

  // 4b) Designer marca como EM ANDAMENTO antes de subir a arte
  const rAnd = criarResMock();
  await rotas["status-design"](uDa, {
    method: "POST",
    body: { id: tid, statusDesign: "em_andamento" },
  }, rAnd);
  assert.equal(rAnd.statusCode, 200);
  assert.equal(rAnd.body.tarefa.statusDesign, "em_andamento");
  assert.ok(rAnd.body.tarefa.iniciadoDesignEm);

  // Tentar mudar direto para em_revisao sem subir arte é bloqueado
  const rRevBloq = criarResMock();
  await rotas["status-design"](uDa, {
    method: "POST",
    body: { id: tid, statusDesign: "em_revisao" },
  }, rRevBloq);
  assert.equal(rRevBloq.statusCode, 400);
  assert.equal(rRevBloq.body.code, "em_revisao_requer_arte");

  // 5) DA envia arte para Aprovação interna -> cria peça, grava produtor real e muda status para EM REVISÃO (100% no planejamento)
  const rEnv = criarResMock();
  await rotas["enviar-aprovacao"](uDa, {
    method: "POST",
    body: { id: tid, links: ["https://drive.google.com/file/d/abc123456789/view"] },
  }, rEnv);
  assert.equal(rEnv.statusCode, 200);
  assert.equal(rEnv.body.tarefa.coluna, "aprovacao_interna");
  assert.equal(rEnv.body.tarefa.statusDesign, "em_revisao");
  assert.equal(rEnv.body.tarefa.produzidoPorLogin, "artur.da");
  assert.equal(rEnv.body.tarefa.produzidoPorNome, "Artur DA");
  assert.equal(rEnv.body.tarefa.progresso, 100);
  assert.equal(rEnv.body.pecaId, "pec-1");

  // 6) Coordenador pede alteração em Aprovação de Peças -> volta sozinho para Direção de arte em PARA ALTERAÇÃO
  const syncRec = await sincronizarKanbanAposDecisaoInterna({
    peca: pecasMem.get("pec-1"),
    decisao: "alteracao_solicitada",
    comentario: "Aumentar contraste do logo",
    autor: { login: uCoord.login, nome: uCoord.nome },
    db: mock.db,
  });
  assert.equal(syncRec.sincronizado, true);
  assert.equal(syncRec.paraColuna, "direcao_arte");
  assert.equal(mock.tarefas.get(tid).status_design, "para_alteracao");
  assert.equal(mock.tarefas.get(tid).ultimo_motivo_recusa, "Aumentar contraste do logo");

  // 7) DA reenvia v2 -> Coordenador aprova -> anda sozinho para Aprovação do cliente
  const rEnv2 = criarResMock();
  await rotas["enviar-aprovacao"](uDa, {
    method: "POST",
    body: { id: tid, links: ["https://drive.google.com/file/d/def123456789/view"] },
  }, rEnv2);
  assert.equal(rEnv2.body.versao, 2);

  const syncApr = await sincronizarKanbanAposDecisaoInterna({
    peca: pecasMem.get("pec-1"),
    decisao: "aprovada",
    comentario: "",
    autor: { login: uCoord.login, nome: uCoord.nome },
    db: mock.db,
  });
  assert.equal(syncApr.paraColuna, "aprovacao_cliente");

  // 8) Atendimento registra aprovação do cliente -> coluna 6 (Aprovado pelo cliente) e entra na entrega mensal
  const rCli = criarResMock();
  await rotas["decisao-cliente"](uAtend, { method: "POST", body: { id: tid, decisao: "aprovada" } }, rCli);
  assert.equal(rCli.statusCode, 200);
  assert.equal(rCli.body.tarefa.coluna, "aprovado_cliente");
  assert.equal(pecasMem.get("pec-1").statusCliente, "aprovada_cliente");

  // 9) Cria uma segunda tarefa aberta e testa retirada de cliente da carteira (excluir abertas)
  const rCriar2 = criarResMock();
  await rotas.salvar(uSocial, { method: "POST", body: { clienteId: "cli-alfa", tipoMidia: "online", mesProducao: "2026-12" } }, rCriar2);
  const rAbertas = criarResMock();
  await rotas["cliente.tarefas-abertas"](uAtend, { method: "GET", query: { clienteId: "cli-alfa" } }, rAbertas);
  assert.equal(rAbertas.body.total, 1);

  const rRetirar = criarResMock();
  await rotas["cliente.ao-retirar"](uAtend, { method: "POST", body: { clienteId: "cli-alfa", acao: "excluir" } }, rRetirar);
  assert.equal(rRetirar.body.afetadas, 1);
  // A tarefa já aprovada pelo cliente continua intacta (não excluída)!
  assert.equal(mock.tarefas.get(tid).excluido, false);
});

test("kan/aprovacoes filtra por mês, exige arte enviada, protege chaves internas e restringe podeDecidir", async () => {
  assert.equal(pecaTemArteEnviada(null), false);
  assert.equal(pecaTemArteEnviada({ versoes: [{ n: 1, arquivos: [], links: [] }] }), false);
  assert.equal(pecaTemArteEnviada({ versoes: [{ n: 1, arquivos: [{ nome: "arte.png", chave: "pecas/a/1.png" }], links: [] }] }), true);
  assert.equal(pecaTemArteEnviada({ versoes: [{ n: 1, arquivos: [], links: ["https://drive.google.com/file/d/abc123456789012345/view"] }] }), true);

  const mock = criarDbKanbanMock();
  const usuarios = [
    { login: "social1", nome: "Maria Social", funcao: "social" },
    { login: "artur.da", nome: "Artur DA", funcao: "diretor_arte" },
    { login: "well.coord", nome: "Well Coord", funcao: "coordenador" },
  ];
  const pecas = [
    {
      id: "pec-jan-rev",
      kanbanTarefaId: "kb-jan-1",
      titulo: "10/01 - POST - CAMPANHA",
      clienteId: "cli-alfa",
      clienteNome: "ALFA",
      status: "pendente",
      versao: 1,
      remetente: { login: "artur.da", nome: "Artur DA" },
      versoes: [{ n: 1, enviadaEm: "2027-01-05T12:00:00.000Z", arquivos: [{ chave: "pecas/artur/segredo.png", thumbChave: "pecas/artur/th.jpg", nome: "arte.png", tipo: "image/png", tamanho: 1024 }], links: [] }],
      historico: [],
      atualizadoEm: "2027-01-05T12:00:00.000Z",
    },
    {
      id: "pec-jan-sem-arte",
      kanbanTarefaId: "kb-jan-2",
      titulo: "12/01 - POST - SEM ARTE",
      status: "pendente",
      versao: 1,
      versoes: [{ n: 1, arquivos: [], links: [] }],
      historico: [],
    },
    {
      id: "pec-dez-avulsa",
      kanbanTarefaId: "",
      titulo: "Avulsa Dezembro",
      status: "pendente",
      versao: 1,
      versoes: [{ n: 1, arquivos: [{ chave: "pecas/x/y.png", nome: "y.png", tipo: "image/png", tamanho: 512 }], links: [] }],
      historico: [],
    },
  ];

  // Insere 2 subtarefas de janeiro (uma com arte, outra sem arte) e 1 de dezembro
  mock.tarefas.set("kb-jan-1", {
    id: "kb-jan-1", mes_producao: "2027-01", cliente_id: "cli-alfa", cliente_nome: "ALFA",
    planejamento_id: "kp-jan", peca_id: "pec-jan-rev", coluna: "aprovacao_interna", status_design: "em_revisao",
    tipo_midia: "online", titulo_card: "10/01 - POST - CAMPANHA", conteudo: {}, excluido: false,
  });
  mock.tarefas.set("kb-jan-2", {
    id: "kb-jan-2", mes_producao: "2027-01", cliente_id: "cli-alfa", cliente_nome: "ALFA",
    planejamento_id: "kp-jan", peca_id: "pec-jan-sem-arte", coluna: "aprovacao_interna", status_design: "em_revisao",
    tipo_midia: "online", titulo_card: "12/01 - POST - SEM ARTE", conteudo: {}, excluido: false,
  });
  mock.tarefas.set("kb-dez-1", {
    id: "kb-dez-1", mes_producao: "2026-12", cliente_id: "cli-alfa", cliente_nome: "ALFA",
    planejamento_id: "", peca_id: "pec-jan-rev", coluna: "aprovacao_interna", status_design: "em_revisao",
    tipo_midia: "online", titulo_card: "20/12 - POST - DEZ", conteudo: {}, excluido: false,
  });

  // Helper puro
  const filaPura = montarFilaAprovacaoKanban({
    tarefas: [mock.tarefas.get("kb-jan-1"), mock.tarefas.get("kb-jan-2")],
    pecas,
    planejamentos: [{ id: "kp-jan", titulo: "JANEIRO - ALFA" }],
    loginAtual: "artur.da",
  });
  assert.equal(filaPura.itens.length, 1);
  assert.equal(filaPura.itens[0].categoriaFila, "em_revisao");
  assert.equal(filaPura.itens[0].planejamentoTitulo, "JANEIRO - ALFA");
  assert.equal(filaPura.itens[0].peca.versoes[0].arquivos[0].chave, undefined, "não deve vazar chave interna de armazenamento");
  assert.equal(filaPura.itens[0].peca.versoes[0].arquivos[0].temThumb, true);

  // Rota GET kan/aprovacoes?mes=2027-01
  const rotas = criarRotasKanban({
    db: mock.db,
    listarClientesComMes: async () => ({ mes: "2027-01", clientes: [] }),
    listarUsuarios: async () => usuarios,
    listarPecas: async () => pecas,
    hojeFn: () => "2026-12-21",
  });

  const rSocial = criarResMock();
  await rotas.aprovacoes(usuarios[0], { method: "GET", query: { mes: "2027-01" } }, rSocial);
  assert.equal(rSocial.statusCode, 200);
  assert.equal(rSocial.body.itens.length, 1);
  assert.equal(rSocial.body.itens[0].tarefa.id, "kb-jan-1");
  assert.equal(rSocial.body.contadores.em_revisao, 1);
  assert.equal(rSocial.body.permissoes.podeDecidir, false, "Social Media acompanha mas não aprova/reprova");

  const rCoord = criarResMock();
  await rotas.aprovacoes(usuarios[2], { method: "GET", query: { mes: "2027-01" } }, rCoord);
  assert.equal(rCoord.statusCode, 200);
  assert.equal(rCoord.body.permissoes.podeDecidir, true, "Coordenação pode aprovar/pedir alteração");
});
