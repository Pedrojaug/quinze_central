// Agenda e Tarefas > Kanban (Task #9): rotas /api/m?r=kan/<acao>.
import crypto from "node:crypto";
import { sql } from "./_lib.js";
import { perfilDe, ehGestao, podeEnviarPecas, temAba } from "./_modules.js";
import { novoId, clientesCarteiraComMes, usuariosAtivos, ler, gravar, auditar, txt } from "./_mdados.js";
import { tokenEnvioDireto, guardar } from "./_arquivos.js";
import { MAX_BYTES_DIRETO, MAX_BYTES_SERVIDOR, montarChavePeca, validarUploadBase64 } from "./_pecas_upload.js";
import { guardarBlobNoBanco } from "./_pecas_blobs_db.js";
import { hojeSP } from "./_datas.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import {
  COLUNAS_KANBAN,
  STATUS_DESIGN_KANBAN,
  PRIORIDADES_KANBAN,
  FORMATOS_PADRAO,
  INSTRUCOES_CAMPOS,
  idKanbanValido,
  mesIsoValido,
  proximoMesIso,
  normalizarFormatos,
  resolverStatusDesignEfetivo,
  validarEntradaTarefa,
  validarTransicaoColuna,
  calcularEntregaKanbanMes,
  serializarTarefaKanban,
  serializarEventoKanban,
} from "./_kanban_regras.js";
import {
  idPlanejamentoValido,
  resolverResponsavelCliente,
  calcularProgressoPlanejamentos,
  listarPlanejamentosMes,
  listarMesesPlanejamentos,
  criarHandlersPlanejamentos,
} from "./_kanban_planejamentos.js";
import {
  conferirArquivosKanban,
  conferirLinksKanban,
  enviarTarefaParaAprovacaoPecas,
  aplicarDecisaoCliente,
  listarPecasParaSincronizar,
  montarFilaAprovacaoKanban,
} from "./_kanban_pecas.js";
import { resolverMencoes } from "./_pecas_mencoes.js";
import { validarComentario, idComentarioValido, serializarComentarioKanban, podeExcluirComentario } from "./_kanban_comentarios.js";
import { obterBriefingCliente } from "./_briefings.js";
import { SECOES_BRIEFING } from "./_briefings_regras.js";
import { publicarAvisoSistema } from "./_avisos.js";
import { montarNotificacoesKanbanSalvar, montarNotificacoesKanbanMover, montarNotificacoesKanbanComentario } from "./_notificacoes_eventos.js";

const podeKanban = u => temAba(u, "kanban");
const podeDecidirAprovacao = u => ["mestre", "gestao", "coordenador"].includes(perfilDe(u));
const podeDecidirCliente = u => ["mestre", "gestao", "coordenador", "atendimento", "social"].includes(perfilDe(u));
const podeGerirCarteira = u => temAba(u, "cli");

function ehErroTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?kanban_(tarefas|eventos)["']? does not exist/i.test(String(e?.message || ""));
}

export function criarRotasKanban({
  db = sql,
  listarClientesComMes = mes => clientesCarteiraComMes(mes, db),
  listarUsuarios = usuariosAtivos,
  lerConfigFormatos = () => ler("kanban", "config", "formatos"),
  gravarConfigFormatos = doc => gravar("kanban", "config", "formatos", doc),
  enviarParaPecas = enviarTarefaParaAprovacaoPecas,
  listarPecas = listarPecasParaSincronizar,
  conferirArquivos = conferirArquivosKanban,
  conferirLinks = conferirLinksKanban,
  decidirCliente = aplicarDecisaoCliente,
  registrarAuditoria = auditar,
  notificar = publicarAvisoSistema,
  hojeFn = hojeSP,
} = {}) {
  async function dispararNotificacoes(lista, autor) {
    if (!Array.isArray(lista) || !lista.length || typeof notificar !== "function") return;
    for (const payload of lista) {
      try {
        await notificar(payload, { db, listarUsuarios, hojeFn, autor });
      } catch {
        // Falha na notificação não impede a operação principal do Kanban.
      }
    }
  }
  const comAcesso = (metodo, fn, checarPerm = podeKanban) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    if (!checarPerm(u)) return negado(res, "Sem acesso ao Kanban de tarefas.");
    try {
      return await fn(u, req, res);
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "O Kanban aguarda a aplicação da migration 016 no banco de dados.");
      }
      throw e;
    }
  };

  async function obterFormatos() {
    const cfg = (await lerConfigFormatos()) || {};
    return normalizarFormatos(cfg.extras || []);
  }

  async function inicio(u, req, res) {
    const hoje = hojeFn();
    const mesParam = String(req.query?.mes || "");
    const mes = mesIsoValido(mesParam) ? mesParam : hoje.slice(0, 7);

    const [cartRes, todosUsers, formatos, rowsMes, rMeses, planMes, mesesPlan] = await Promise.all([
      listarClientesComMes(mes),
      listarUsuarios(),
      obterFormatos(),
      db`
        SELECT *
        FROM kanban_tarefas
        WHERE mes_producao = ${mes} AND NOT excluido
        ORDER BY ordem ASC, criado_em DESC
      `,
      db`SELECT DISTINCT mes_producao FROM kanban_tarefas WHERE NOT excluido ORDER BY mes_producao DESC`,
      listarPlanejamentosMes(mes, { db }),
      listarMesesPlanejamentos({ db }),
    ]);

    const equipe = (todosUsers || [])
      .filter(x => x.login && x.login !== "equipe.inteligentte")
      .map(x => ({
        login: x.login,
        nome: x.nome || x.login,
        funcao: perfilDe(x),
        avatar: x.avatar || null,
        ehDa: ["diretor_arte", "coordenador", "gestao", "mestre"].includes(perfilDe(x)),
        podeDecidir: ["coordenador", "gestao", "mestre"].includes(perfilDe(x)),
      }));

    const tarefas = (rowsMes || []).map(serializarTarefaKanban);
    const entrega = calcularEntregaKanbanMes(tarefas, cartRes.clientes || []);
    const planejamentos = calcularProgressoPlanejamentos(planMes, tarefas, cartRes.clientes || []);
    const mesHoje = hoje.slice(0, 7);
    const mesProximo = proximoMesIso(mesHoje);
    const meses = [...new Set([
      mesProximo,
      mesHoje,
      mes,
      ...(rMeses || []).map(x => x.mes_producao).filter(mesIsoValido),
      ...(mesesPlan || []),
    ].filter(Boolean))].sort().reverse();

    return ok(res, {
      mes,
      meses,
      hoje,
      colunas: COLUNAS_KANBAN,
      statusDesign: STATUS_DESIGN_KANBAN,
      prioridades: PRIORIDADES_KANBAN,
      formatos,
      formatosPadrao: FORMATOS_PADRAO,
      instrucoes: INSTRUCOES_CAMPOS,
      clientes: (cartRes.clientes || []).map(c => {
        const resp = resolverResponsavelCliente(c, equipe);
        return {
          id: c.id,
          nome: c.nome,
          atendimento: c.atendimento || "",
          social: c.social || "",
          socialLogin: resp?.login || "",
          conteudos: Number(c.conteudos) || 0,
          motions: Number(c.motions) || 0,
        };
      }),
      equipe,
      diretoresArte: equipe.filter(x => x.funcao === "diretor_arte" || x.ehDa),
      planejamentos,
      tarefas,
      entrega,
      permissoes: {
        login: u.login,
        nome: u.nome || u.login,
        funcao: perfilDe(u),
        ehGestao: ehGestao(u),
        podeDecidir: podeDecidirAprovacao(u),
        podeEnviarAprovacao: podeEnviarPecas(u),
        podeDecidirCliente: podeDecidirCliente(u),
      },
    });
  }

  async function detalhe(u, req, res) {
    const id = String(req.query?.id || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");
    const rows = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const eventos = await db`
      SELECT * FROM kanban_eventos
      WHERE tarefa_id = ${id}
      ORDER BY criado_em DESC
      LIMIT 40
    `;
    return ok(res, {
      tarefa: serializarTarefaKanban(rows[0]),
      eventos: (eventos || []).map(serializarEventoKanban),
    });
  }

  async function salvar(u, req, res) {
    const b = corpo(req);
    const idInf = b.id ? String(b.id).trim() : "";
    if (idInf && !idKanbanValido(idInf)) return erro(res, 400, "id_invalido", "Identificador de tarefa inválido.");

    const hoje = hojeFn();
    const formatos = await obterFormatos();
    const v = validarEntradaTarefa(b, { mesPadrao: hoje.slice(0, 7), formatosPermitidos: formatos });
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;

    let atual = null;
    if (idInf) {
      const rAtual = await db`SELECT * FROM kanban_tarefas WHERE id = ${idInf} AND NOT excluido LIMIT 1`;
      if (!rAtual.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
      atual = rAtual[0];
    }

    // Valida cliente ativo da Carteira (bloqueia clientes em onboarding fora da carteira e texto livre).
    const [cartRes, todosUsers] = await Promise.all([listarClientesComMes(d.mesProducao), listarUsuarios()]);
    const cli = (cartRes.clientes || []).find(c => c.id === d.clienteId);
    if (!cli && !(atual && atual.cliente_id === d.clienteId)) {
      return erro(res, 400, "cliente_fora_carteira", "Só é possível criar tarefas para clientes ativos da Carteira (clientes em onboarding entram após o contrato).");
    }
    const clienteNome = cli ? cli.nome : (atual?.cliente_nome || "");

    // Valida responsável (usuário ativo do sistema).
    const ativos = (todosUsers || []).filter(x => x.login && x.login !== "equipe.inteligentte");
    const loginResp = d.responsavelLogin || atual?.responsavel_login || u.login;
    const uResp = ativos.find(x => x.login === loginResp);
    if (!uResp && !(atual && atual.responsavel_login === loginResp)) {
      return erro(res, 400, "responsavel_invalido", "O responsável precisa ser um usuário ativo da Central.");
    }
    const respNome = uResp ? (uResp.nome || uResp.login) : (atual?.responsavel_nome || u.nome || u.login);

    // Valida Diretor de Arte (quando informado).
    let daLogin = d.diretorArteLogin;
    let daNome = "";
    if (daLogin) {
      const uDa = ativos.find(x => x.login === daLogin);
      if (!uDa && !(atual && atual.diretor_arte_login === daLogin)) {
        return erro(res, 400, "da_invalido", "Diretor de arte não encontrado nos usuários ativos.");
      }
      daNome = uDa ? (uDa.nome || uDa.login) : (atual?.diretor_arte_nome || daLogin);
    }

    const autor = quem(u);
    const id = idInf || `kb-${novoId()}`;
    const dataPecaSql = d.dataPeca || null;
    const prazoSql = d.prazo || null;
    const planejamentoId = Object.prototype.hasOwnProperty.call(b, "planejamentoId")
      ? d.planejamentoId
      : (atual?.planejamento_id || "");
    if (planejamentoId && !idPlanejamentoValido(planejamentoId)) {
      return erro(res, 400, "planejamento_invalido", "Planejamento informado é inválido.");
    }
    if (planejamentoId) {
      try {
        const rPlan = await db`SELECT * FROM kanban_planejamentos WHERE id = ${planejamentoId} AND NOT excluido LIMIT 1`;
        if (rPlan?.length && mesIsoValido(rPlan[0].mes_producao)) {
          d.mesProducao = rPlan[0].mes_producao;
        }
      } catch {}
    }
    const colunaDesejada = b.coluna ? String(b.coluna).trim() : (atual ? atual.coluna : "a_fazer");

    // Se pediu mudança de coluna junto com salvar, valida as travas antes de gravar!
    if (atual && colunaDesejada !== atual.coluna) {
      const candidato = {
        ...atual,
        tipo_midia: d.tipoMidia,
        data_peca: d.dataPeca,
        formato: d.formato,
        titulo_resumo: d.tituloResumo,
        diretor_arte_login: daLogin,
        conteudo: d.conteudo,
      };
      const tr = validarTransicaoColuna(candidato, colunaDesejada);
      if (!tr.ok) return erro(res, 400, tr.code, tr.erro, { faltantes: tr.faltantes });
    } else if (!atual && !["a_fazer", "elaborando"].includes(colunaDesejada)) {
      return erro(res, 400, "coluna_inicial", "Novas tarefas devem começar em A fazer ou Elaborando.");
    }

    let salva;
    if (atual) {
      const sdInformado = String(b.statusDesign || "").trim().toLowerCase();
      let proximoStatusDesign = atual.status_design || "para_fazer";
      if (["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(colunaDesejada)) {
        proximoStatusDesign = "em_revisao";
      } else if (colunaDesejada === "direcao_arte") {
        if (["para_fazer", "em_andamento", "para_alteracao"].includes(sdInformado)) {
          proximoStatusDesign = sdInformado;
        } else if (["a_fazer", "elaborando"].includes(atual.coluna)) {
          proximoStatusDesign = "para_fazer";
        } else if (["aprovacao_interna", "aprovacao_cliente"].includes(atual.coluna)) {
          proximoStatusDesign = "para_alteracao";
        }
      } else {
        proximoStatusDesign = "para_fazer";
      }
      const [row] = await db`
        UPDATE kanban_tarefas
        SET mes_producao = ${d.mesProducao},
            cliente_id = ${d.clienteId},
            cliente_nome = ${clienteNome},
            planejamento_id = ${planejamentoId},
            coluna = ${colunaDesejada},
            status_design = ${proximoStatusDesign},
            iniciado_design_em = CASE WHEN ${proximoStatusDesign} = 'em_andamento' AND iniciado_design_em IS NULL THEN now() ELSE iniciado_design_em END,
            tipo_midia = ${d.tipoMidia},
            data_peca = ${dataPecaSql}::date,
            formato = ${d.formato},
            titulo_resumo = ${d.tituloResumo},
            titulo_card = ${d.tituloCard},
            responsavel_login = ${loginResp},
            responsavel_nome = ${respNome},
            diretor_arte_login = ${daLogin},
            diretor_arte_nome = ${daNome},
            prazo = ${prazoSql}::date,
            prazo_hora = ${d.prazoHora},
            prioridade = ${d.prioridade},
            conteudo = ${JSON.stringify(d.conteudo)}::jsonb,
            atualizado_por_login = ${autor.login},
            atualizado_por_nome = ${autor.nome},
            atualizado_em = now()
        WHERE id = ${id} AND NOT excluido
        RETURNING *
      `;
      salva = row;
      if (colunaDesejada !== atual.coluna) {
        await db`
          INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, autor_login, autor_nome)
          VALUES (${`kev-${novoId()}`}, ${id}, 'mover', ${atual.coluna}, ${colunaDesejada}, ${autor.login}, ${autor.nome})
        `;
      }
    } else {
      const [row] = await db`
        INSERT INTO kanban_tarefas (
          id, mes_producao, cliente_id, cliente_nome, planejamento_id, coluna, tipo_midia,
          data_peca, formato, titulo_resumo, titulo_card,
          responsavel_login, responsavel_nome, diretor_arte_login, diretor_arte_nome,
          prazo, prazo_hora, prioridade, conteudo, criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${d.mesProducao}, ${d.clienteId}, ${clienteNome}, ${planejamentoId}, ${colunaDesejada}, ${d.tipoMidia},
          ${dataPecaSql}::date, ${d.formato}, ${d.tituloResumo}, ${d.tituloCard},
          ${loginResp}, ${respNome}, ${daLogin}, ${daNome},
          ${prazoSql}::date, ${d.prazoHora}, ${d.prioridade}, ${JSON.stringify(d.conteudo)}::jsonb, ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
        )
        RETURNING *
      `;
      salva = row;
      await db`
        INSERT INTO kanban_eventos (id, tarefa_id, tipo, para_coluna, autor_login, autor_nome)
        VALUES (${`kev-${novoId()}`}, ${id}, 'criar', ${colunaDesejada}, ${autor.login}, ${autor.nome})
      `;
    }

    await registrarAuditoria(u, "operacao", atual ? "kanban.alterar" : "kanban.criar", id, {
      cliente: clienteNome,
      tipoMidia: d.tipoMidia,
      coluna: colunaDesejada,
    });

    await dispararNotificacoes(
      montarNotificacoesKanbanSalvar({
        antes: atual,
        depois: salva,
        autorLogin: autor.login,
        autorNome: autor.nome,
        hoje,
      }),
      autor
    );

    return ok(res, { tarefa: serializarTarefaKanban(salva) });
  }

  async function mover(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    const destino = String(b.coluna || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");

    const rows = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const atual = rows[0];

    const tr = validarTransicaoColuna(atual, destino, {
      temAnexo: false,
      motivo: txt(b.motivo, 1000),
    });
    if (!tr.ok) return erro(res, 400, tr.code, tr.erro, { faltantes: tr.faltantes });

    if (atual.coluna === destino) {
      return ok(res, { tarefa: serializarTarefaKanban(atual) });
    }

    const autor = quem(u);
    const motivoLimpo = txt(b.motivo, 1000);
    const voltandoParaAlteracao = ["aprovacao_interna", "aprovacao_cliente"].includes(atual.coluna) && destino === "direcao_arte";
    const proximoStatusDesign = ["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(destino)
      ? "em_revisao"
      : voltandoParaAlteracao
        ? "para_alteracao"
        : "para_fazer";
    const [salva] = await db`
      UPDATE kanban_tarefas
      SET coluna = ${destino},
          status_design = ${proximoStatusDesign},
          ultimo_motivo_recusa = CASE WHEN ${voltandoParaAlteracao} THEN ${motivoLimpo} ELSE ultimo_motivo_recusa END,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING *
    `;
    await db`
      INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, autor_login, autor_nome)
      VALUES (${`kev-${novoId()}`}, ${id}, 'mover', ${atual.coluna}, ${destino}, ${motivoLimpo}, ${autor.login}, ${autor.nome})
    `;
    await registrarAuditoria(u, "operacao", "kanban.mover", id, { de: atual.coluna, para: destino });
    await dispararNotificacoes(
      montarNotificacoesKanbanMover({
        antes: atual,
        depois: salva,
        motivo: txt(b.motivo, 1000),
        autorLogin: autor.login,
        autorNome: autor.nome,
        hoje: hojeFn(),
      }),
      autor
    );
    return ok(res, { tarefa: serializarTarefaKanban(salva) });
  }

  async function atribuirDa(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    const daLogin = txt(b.diretorArteLogin, 80);
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");

    const rows = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const atual = rows[0];

    if (atual.coluna === "aprovado_cliente") {
      return erro(res, 400, "ja_aprovado_cliente", "Esta tarefa já foi aprovada pelo cliente.");
    }
    if (!daLogin && !["a_fazer", "elaborando"].includes(atual.coluna)) {
      return erro(res, 400, "sem_diretor_arte", "Tarefas em Direção de arte ou Aprovação precisam manter um Designer responsável.");
    }

    let daNome = "";
    if (daLogin) {
      const todosUsers = await listarUsuarios();
      const ativos = (todosUsers || []).filter(x => x.login && x.login !== "equipe.inteligentte");
      const uDa = ativos.find(x => x.login === daLogin);
      if (!uDa) return erro(res, 400, "da_invalido", "Designer não encontrado nos usuários ativos.");
      daNome = uDa.nome || uDa.login;
    }

    if (daLogin === String(atual.diretor_arte_login || "")) {
      return ok(res, { tarefa: serializarTarefaKanban(atual) });
    }

    const autor = quem(u);
    const [salva] = await db`
      UPDATE kanban_tarefas
      SET diretor_arte_login = ${daLogin},
          diretor_arte_nome = ${daNome},
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING *
    `;
    await db`
      INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, autor_login, autor_nome)
      VALUES (${`kev-${novoId()}`}, ${id}, 'atribuir_da', ${atual.coluna}, ${atual.coluna}, ${daNome ? `Designer alterado para ${daNome}` : "Designer removido"}, ${autor.login}, ${autor.nome})
    `;
    await registrarAuditoria(u, "operacao", "kanban.atribuir_da", id, { de: atual.diretor_arte_login || "", para: daLogin });
    await dispararNotificacoes(
      montarNotificacoesKanbanSalvar({
        antes: atual,
        depois: salva,
        autorLogin: autor.login,
        autorNome: autor.nome,
        hoje: hojeFn(),
      }),
      autor
    );
    return ok(res, { tarefa: serializarTarefaKanban(salva) });
  }

  async function alterarStatusDesign(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    const novoStatus = String(b.statusDesign || b.status || "").trim().toLowerCase();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");
    if (novoStatus === "em_revisao") {
      return erro(
        res,
        400,
        "em_revisao_requer_arte",
        "Para mudar para Em revisão, anexe a arte ou link pelo botão “Subir arte”."
      );
    }
    if (!["para_fazer", "em_andamento", "para_alteracao"].includes(novoStatus)) {
      return erro(res, 400, "status_design_invalido", "Status de design inválido.");
    }

    const rows = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const atual = rows[0];

    if (atual.coluna === "aprovado_cliente") {
      return erro(res, 400, "ja_aprovado_cliente", "Esta tarefa já foi aprovada pelo cliente.");
    }
    if (atual.coluna !== "direcao_arte") {
      return erro(
        res,
        400,
        "fora_direcao_arte",
        "O status de produção do designer só pode ser alterado quando a tarefa estiver em Direção de arte."
      );
    }

    const statusAnterior = resolverStatusDesignEfetivo(atual);
    if (statusAnterior === novoStatus && atual.status_design === novoStatus) {
      return ok(res, { tarefa: serializarTarefaKanban(atual) });
    }

    const autor = quem(u);
    const [salva] = await db`
      UPDATE kanban_tarefas
      SET status_design = ${novoStatus},
          iniciado_design_em = CASE WHEN ${novoStatus} = 'em_andamento' AND iniciado_design_em IS NULL THEN now() ELSE iniciado_design_em END,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING *
    `;

    const rotuloNovo = STATUS_DESIGN_KANBAN.find(s => s.id === novoStatus)?.nome || novoStatus;
    await db`
      INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, autor_login, autor_nome)
      VALUES (${`kev-${novoId()}`}, ${id}, 'status_design', ${atual.coluna}, ${atual.coluna}, ${`Status de design: ${rotuloNovo}`}, ${autor.login}, ${autor.nome})
    `;
    await registrarAuditoria(u, "operacao", "kanban.status_design", id, { de: statusAnterior, para: novoStatus });
    return ok(res, { tarefa: serializarTarefaKanban(salva) });
  }

  async function enviarAprovacao(u, req, res) {
    if (!podeEnviarPecas(u)) {
      return negado(res, "Apenas Direção de arte, Coordenação, Gestão e Mestre podem anexar artes e enviar para Aprovação interna.");
    }
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");

    const rows = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const atual = rows[0];

    const a = await conferirArquivos(u, b.arquivos);
    if (a.erro) return erro(res, 400, "arquivos", a.erro);
    const l = conferirLinks(b.links);
    if (l.erro) return erro(res, 400, "links", l.erro);
    const temAnexo = a.arquivos.length > 0 || l.links.length > 0;

    const tr = validarTransicaoColuna(atual, "aprovacao_interna", { temAnexo });
    if (!tr.ok) return erro(res, 400, tr.code, tr.erro, { faltantes: tr.faltantes });

    const todosUsers = await listarUsuarios();
    const loginsAprov = Array.isArray(b.aprovadores) ? b.aprovadores.map(x => String(x).trim()) : [];
    const aprovadores = (todosUsers || [])
      .filter(x => loginsAprov.includes(x.login) && ["coordenador", "gestao", "mestre"].includes(perfilDe(x)))
      .map(quem);

    const envio = await enviarParaPecas({
      tarefa: atual,
      u,
      arquivos: a.arquivos,
      links: l.links,
      obsExtra: txt(b.obs, 1000),
      aprovadores,
    });

    const autor = quem(u);
    const [salva] = await db`
      UPDATE kanban_tarefas
      SET coluna = 'aprovacao_interna',
          status_design = 'em_revisao',
          peca_id = ${envio.pecaId},
          enviado_aprovacao_em = now(),
          produzido_por_login = ${autor.login},
          produzido_por_nome = ${autor.nome},
          produzido_em = now(),
          ultimo_motivo_recusa = '',
          ultima_origem_recusa = '',
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING *
    `;

    await db`
      INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, peca_id, versao_peca, autor_login, autor_nome)
      VALUES (${`kev-${novoId()}`}, ${id}, ${envio.reenvio ? "reenvio_aprovacao" : "envio_aprovacao"}, ${atual.coluna}, 'aprovacao_interna', ${txt(b.obs, 500)}, ${envio.pecaId}, ${envio.versao}, ${autor.login}, ${autor.nome})
    `;

    await registrarAuditoria(u, "operacao", "kanban.enviar_aprovacao", id, { pecaId: envio.pecaId, versao: envio.versao });
    return ok(res, { tarefa: serializarTarefaKanban(salva), pecaId: envio.pecaId, versao: envio.versao });
  }

  async function decisaoCliente(u, req, res) {
    if (!podeDecidirCliente(u)) {
      return negado(res, "Apenas Atendimento, Social media, Coordenação e Gestão registram a decisão do cliente.");
    }
    const b = corpo(req);
    const id = String(b.id || "").trim();
    const aprovado = b.decisao === "aprovada" || b.aprovado === true;
    const recusado = b.decisao === "recusada" || b.aprovado === false;
    if (!idKanbanValido(id) || (!aprovado && !recusado)) {
      return erro(res, 400, "dados_invalidos", "Informe a tarefa e se o cliente aprovou ou recusou.");
    }

    const r = await decidirCliente({
      tarefaId: id,
      aprovado,
      motivo: txt(b.motivo, 1000),
      autor: quem(u),
      db,
    });
    if (!r.ok) return erro(res, r.status || 400, r.code, r.erro);

    await registrarAuditoria(u, "operacao", aprovado ? "kanban.cliente_aprovou" : "kanban.cliente_recusou", id, {
      pecaId: r.tarefa?.peca_id || "",
    });
    return ok(res, { tarefa: serializarTarefaKanban(r.tarefa) });
  }

  async function excluir(u, req, res) {
    const id = String(corpo(req).id || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");
    const rows = await db`SELECT id, cliente_nome, criado_por_login FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const p = perfilDe(u);
    if (!["mestre", "gestao", "coordenador"].includes(p) && rows[0].criado_por_login !== u.login) {
      return negado(res, "Só quem criou a tarefa, a Coordenação ou a Gestão pode excluí-la.");
    }
    const autor = quem(u);
    await db`
      UPDATE kanban_tarefas
      SET excluido = true, atualizado_por_login = ${autor.login}, atualizado_por_nome = ${autor.nome}, atualizado_em = now()
      WHERE id = ${id}
    `;
    await registrarAuditoria(u, "operacao", "kanban.excluir", id, { cliente: rows[0].cliente_nome });
    return ok(res, { id });
  }

  async function comentarios(u, req, res) {
    const id = String(req.query?.id || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");
    const t = await db`SELECT id FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!t.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const rows = await db`
      SELECT * FROM kanban_comentarios
      WHERE tarefa_id = ${id} AND NOT excluido
      ORDER BY criado_em ASC
      LIMIT 300
    `;
    const funcao = perfilDe(u);
    return ok(res, {
      comentarios: (rows || []).map(r => ({ ...serializarComentarioKanban(r), podeExcluir: podeExcluirComentario(u, r, funcao) })),
    });
  }

  async function comentar(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idKanbanValido(id)) return erro(res, 400, "id_invalido", "Tarefa inválida.");
    const v = validarComentario(b.texto);
    if (v.erro) return erro(res, 400, v.erro, v.msg);
    const tarefas = await db`SELECT * FROM kanban_tarefas WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!tarefas.length) return erro(res, 404, "nao_encontrado", "Tarefa não encontrada.");
    const autor = quem(u);
    const cid = `kc-${novoId()}`;
    const rows = await db`
      INSERT INTO kanban_comentarios (id, tarefa_id, texto, autor_login, autor_nome)
      VALUES (${cid}, ${id}, ${v.texto}, ${autor.login}, ${autor.nome})
      RETURNING *
    `;
    let mencionados = [];
    try {
      mencionados = resolverMencoes(v.texto, b.mencoes, await listarUsuarios(), autor.login).map(m => m.login);
    } catch {
      // Falha ao resolver menções não impede o comentário.
    }
    await dispararNotificacoes(
      montarNotificacoesKanbanComentario({ tarefa: tarefas[0], texto: v.texto, autorLogin: autor.login, autorNome: autor.nome, hoje: hojeFn(), mencionados }),
      u,
    );
    return ok(res, { comentario: { ...serializarComentarioKanban(rows[0]), podeExcluir: true } });
  }

  async function excluirComentario(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idComentarioValido(id)) return erro(res, 400, "id_invalido", "Comentário inválido.");
    const rows = await db`SELECT * FROM kanban_comentarios WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Comentário não encontrado.");
    if (!podeExcluirComentario(u, rows[0], perfilDe(u))) {
      return negado(res, "Só o autor, a Coordenação ou a Gestão pode excluir o comentário.");
    }
    await db`UPDATE kanban_comentarios SET excluido = true WHERE id = ${id}`;
    return ok(res, { id });
  }

  async function formatosSalvar(u, req, res) {
    if (!ehGestao(u)) return negado(res, "Apenas Gestão e Mestre podem acrescentar formatos de card.");
    const b = corpo(req);
    const extras = Array.isArray(b.extras) ? b.extras : [];
    const todos = normalizarFormatos(extras);
    const apenasExtras = todos.filter(f => !FORMATOS_PADRAO.some(p => p.toLowerCase() === f.toLowerCase()));
    await gravarConfigFormatos({ extras: apenasExtras, atualizadoEm: new Date().toISOString(), atualizadoPor: quem(u) });
    await registrarAuditoria(u, "operacao", "kanban.formatos", "formatos", { qtd: apenasExtras.length });
    return ok(res, { formatos: todos, extras: apenasExtras });
  }

  async function clienteTarefasAbertas(u, req, res) {
    const clienteId = txt(req.query?.clienteId, 120);
    if (!clienteId) return ok(res, { total: 0, tarefas: [] });
    const rows = await db`
      SELECT id, titulo_card, coluna, mes_producao
      FROM kanban_tarefas
      WHERE cliente_id = ${clienteId} AND coluna <> 'aprovado_cliente' AND NOT excluido
      ORDER BY mes_producao DESC, criado_em DESC
    `;
    return ok(res, {
      total: (rows || []).length,
      tarefas: (rows || []).map(r => ({ id: r.id, tituloCard: r.titulo_card, coluna: r.coluna, mesProducao: r.mes_producao })),
    });
  }

  async function clienteAoRetirar(u, req, res) {
    const b = corpo(req);
    const clienteId = txt(b.clienteId, 120);
    const acao = String(b.acao || "").trim(); // 'manter' | 'excluir'
    if (!clienteId || !["manter", "excluir"].includes(acao)) {
      return erro(res, 400, "dados_invalidos", "Informe o cliente e a decisão para as tarefas abertas.");
    }
    if (acao === "manter") {
      await registrarAuditoria(u, "operacao", "kanban.cliente_retirado_manter", clienteId);
      return ok(res, { acao: "manter", afetadas: 0 });
    }
    const autor = quem(u);
    const rows = await db`
      UPDATE kanban_tarefas
      SET excluido = true, atualizado_por_login = ${autor.login}, atualizado_por_nome = ${autor.nome}, atualizado_em = now()
      WHERE cliente_id = ${clienteId} AND coluna <> 'aprovado_cliente' AND NOT excluido
      RETURNING id
    `;
    await registrarAuditoria(u, "operacao", "kanban.cliente_retirado_excluir", clienteId, { excluidas: (rows || []).length });
    return ok(res, { acao: "excluir", afetadas: (rows || []).length });
  }

  async function aprovacoes(u, req, res) {
    const hoje = hojeFn();
    const mesParam = String(req.query?.mes || "");
    const mes = mesIsoValido(mesParam) ? mesParam : hoje.slice(0, 7);

    const [rowsMes, planMes, todasPecas] = await Promise.all([
      db`
        SELECT *
        FROM kanban_tarefas
        WHERE mes_producao = ${mes} AND NOT excluido AND peca_id <> ''
        ORDER BY enviado_aprovacao_em DESC NULLS LAST, atualizado_em DESC
      `,
      listarPlanejamentosMes(mes, { db }),
      listarPecas(),
    ]);

    const { itens, contadores } = montarFilaAprovacaoKanban({
      tarefas: rowsMes || [],
      pecas: todasPecas || [],
      planejamentos: planMes || [],
      loginAtual: u.login,
    });

    return ok(res, {
      mes,
      itens,
      contadores,
      permissoes: {
        login: u.login,
        nome: u.nome || u.login,
        funcao: perfilDe(u),
        ehGestao: ehGestao(u),
        podeDecidir: podeDecidirAprovacao(u),
        podeEnviarAprovacao: podeEnviarPecas(u),
        podeDecidirCliente: podeDecidirCliente(u),
      },
    });
  }

  async function briefing(u, req, res) {
    const clienteId = txt(req.query?.clienteId, 120);
    if (!clienteId) return erro(res, 400, "cliente", "Informe o cliente.");
    let ficha = null;
    try { ficha = await obterBriefingCliente(clienteId, { db }); } catch {}
    return ok(res, { briefing: ficha, secoes: SECOES_BRIEFING });
  }

  async function uploadToken(u, req, res) {
    if (!podeEnviarPecas(u)) return negado(res, "Seu usuário não envia peças.");
    const b = corpo(req);
    const tamanho = Number(b.tamanho);
    const dia = hojeFn().replace(/-/g, "");
    const montado = montarChavePeca({ login: u.login, nome: b.nome, dia, randHex: crypto.randomBytes(6).toString("hex") });
    if (montado.erro) return erro(res, 400, montado.erro, montado.msg);
    if (!(tamanho > 0)) return erro(res, 400, "arquivo_vazio", "O arquivo está vazio.");
    if (tamanho > MAX_BYTES_DIRETO) return erro(res, 400, "arquivo_grande", `O arquivo passa de ${MAX_BYTES_DIRETO / 1048576} MB.`);
    const envio = await tokenEnvioDireto(montado.chave, { tipos: [montado.tipo], maxBytes: MAX_BYTES_DIRETO });
    return ok(res, { chave: montado.chave, tipo: montado.tipo, ...envio });
  }

  async function uploadArquivo(u, req, res) {
    if (!podeEnviarPecas(u)) return negado(res, "Seu usuário não envia peças.");
    const b = corpo(req);
    const v = validarUploadBase64({ nome: b.nome, b64: b.b64, maxBytes: MAX_BYTES_SERVIDOR });
    if (v.erro) return erro(res, 400, v.erro, v.msg);
    const dia = hojeFn().replace(/-/g, "");
    const montado = montarChavePeca({ login: u.login, nome: v.nomeLimpo, dia, randHex: crypto.randomBytes(6).toString("hex") });
    if (montado.erro) return erro(res, 400, montado.erro, montado.msg);
    try {
      const g = await guardar(montado.chave, v.buf, montado.nomeLimpo, v.tipo);
      return ok(res, { chave: g.chave, nome: montado.nomeLimpo, tipo: g.tipo, tamanho: g.tamanho, armazenamento: "blob" });
    } catch {
      const montadoDb = montarChavePeca({ login: u.login, nome: v.nomeLimpo, dia, randHex: crypto.randomBytes(6).toString("hex"), prefixoPasta: "db-" });
      const gDb = await guardarBlobNoBanco({ chave: montadoDb.chave, buf: v.buf, nome: montadoDb.nomeLimpo, tipo: v.tipo });
      return ok(res, { chave: gDb.chave, nome: montadoDb.nomeLimpo, tipo: gDb.tipo, tamanho: gDb.tamanho, armazenamento: "banco" });
    }
  }

  const plan = criarHandlersPlanejamentos({
    db,
    listarClientesComMes,
    listarUsuarios,
    registrarAuditoria,
    hojeFn,
  });

  return {
    inicio: comAcesso("GET", inicio),
    aprovacoes: comAcesso("GET", aprovacoes),
    detalhe: comAcesso("GET", detalhe),
    salvar: comAcesso("POST", salvar),
    mover: comAcesso("POST", mover),
    "atribuir-da": comAcesso("POST", atribuirDa),
    "status-design": comAcesso("POST", alterarStatusDesign),
    "enviar-aprovacao": comAcesso("POST", enviarAprovacao),
    "decisao-cliente": comAcesso("POST", decisaoCliente),
    excluir: comAcesso("POST", excluir),
    comentarios: comAcesso("GET", comentarios),
    comentar: comAcesso("POST", comentar),
    "comentario.excluir": comAcesso("POST", excluirComentario),
    "plan.salvar": comAcesso("POST", plan.salvar),
    "plan.gerar-mes": comAcesso("POST", plan.gerarMes),
    "plan.excluir": comAcesso("POST", plan.excluir),
    "formatos.salvar": comAcesso("POST", formatosSalvar),
    "cliente.tarefas-abertas": comAcesso("GET", clienteTarefasAbertas, podeGerirCarteira),
    "cliente.ao-retirar": comAcesso("POST", clienteAoRetirar, podeGerirCarteira),
    briefing: comAcesso("GET", briefing),
    "upload.token": comAcesso("POST", uploadToken),
    "upload.arquivo": comAcesso("POST", uploadArquivo),
  };
}

export const rotas = criarRotasKanban();
