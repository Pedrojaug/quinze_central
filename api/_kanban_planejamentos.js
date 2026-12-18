// Planejamentos mensais do Kanban (Task #10):
// Tarefa-pai "MÊS - CLIENTE" que agrupa as subtarefas (cards de kanban_tarefas) de produção do mês.
import { sql } from "./_lib.js";
import { perfilDe } from "./_modules.js";
import { novoId, auditar, txt } from "./_mdados.js";
import { corpo, erro, negado, ok, quem } from "./_http.js";
import { mesIsoValido, progressoSubtarefa, emAlteracaoAtiva, resolverStatusDesignEfetivo } from "./_kanban_regras.js";

const MESES_UPPER = [
  "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO",
  "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO",
];

const limparTexto = (v, max = 3000) => String(v ?? "").trim().slice(0, max);
const normalizarChaveNome = s => String(s || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim()
  .toLowerCase();

export const idPlanejamentoValido = id => /^kp-[A-Za-z0-9_-]{4,40}$/.test(String(id || ""));

export function ehErroTabelaPlanejamentoAusente(e) {
  return e?.code === "42P01" || /relation ["']?kanban_planejamentos["']? does not exist/i.test(String(e?.message || ""));
}

export function montarTituloPlanejamento({ mesProducao = "", clienteNome = "" } = {}) {
  const mesNum = mesIsoValido(mesProducao) ? Number(String(mesProducao).slice(5, 7)) : 0;
  const nomeMes = mesNum >= 1 && mesNum <= 12 ? MESES_UPPER[mesNum - 1] : "";
  const cli = limparTexto(clienteNome, 120).toUpperCase();
  return [nomeMes, cli].filter(Boolean).join(" - ");
}

export function validarEntradaPlanejamento(input, { mesPadrao = "" } = {}) {
  const b = input && typeof input === "object" ? input : {};
  const clienteId = limparTexto(b.clienteId, 120);
  if (!clienteId) {
    return { ok: false, code: "cliente", campo: "clienteId", erro: "Escolha um cliente ativo da Carteira." };
  }
  const mesProducao = mesIsoValido(b.mesProducao) ? String(b.mesProducao) : mesPadrao;
  if (!mesIsoValido(mesProducao)) {
    return { ok: false, code: "mes_producao", campo: "mesProducao", erro: "Informe um mês de produção válido (AAAA-MM)." };
  }
  return {
    ok: true,
    dados: {
      mesProducao,
      clienteId,
      titulo: limparTexto(b.titulo, 180),
      responsavelLogin: limparTexto(b.responsavelLogin, 80),
      descricao: limparTexto(b.descricao, 3000),
      arquivado: Boolean(b.arquivado),
    },
  };
}

// Encontra o usuário correspondente ao Social Media (ou Atendimento) configurado na Carteira do cliente.
export function resolverResponsavelCliente(cliente, equipe = []) {
  const lista = Array.isArray(equipe) ? equipe : [];
  const candidatos = [cliente?.social, cliente?.atendimento]
    .map(v => String(v || "").trim())
    .filter(Boolean);
  for (const cand of candidatos) {
    const chave = normalizarChaveNome(cand);
    const exato = lista.find(u =>
      normalizarChaveNome(u.login) === chave || normalizarChaveNome(u.nome) === chave
    );
    if (exato) return exato;
    const parcial = lista.find(u => {
      const n = normalizarChaveNome(u.nome);
      return n && (n.startsWith(chave + " ") || chave.startsWith(n + " "));
    });
    if (parcial) return parcial;
  }
  return null;
}

export function serializarPlanejamento(r) {
  if (!r) return null;
  return {
    id: r.id,
    mesProducao: r.mes_producao || "",
    clienteId: r.cliente_id || "",
    clienteNome: r.cliente_nome || "",
    titulo: r.titulo || montarTituloPlanejamento({ mesProducao: r.mes_producao, clienteNome: r.cliente_nome }),
    responsavelLogin: r.responsavel_login || "",
    responsavelNome: r.responsavel_nome || "",
    descricao: r.descricao || "",
    arquivado: Boolean(r.arquivado),
    criadoPorLogin: r.criado_por_login || "",
    criadoPorNome: r.criado_por_nome || "",
    criadoEm: r.criado_em ? new Date(r.criado_em).toISOString() : null,
    atualizadoEm: r.atualizado_em ? new Date(r.atualizado_em).toISOString() : null,
  };
}

// Consolida progresso (subtarefas concluídas / total) e contadores por planejamento.
export function calcularProgressoPlanejamentos(planejamentos = [], tarefas = [], carteira = []) {
  const metaPorCliente = new Map();
  for (const cl of Array.isArray(carteira) ? carteira : []) {
    if (cl?.id) metaPorCliente.set(cl.id, (Number(cl.conteudos) || 0) + (Number(cl.motions) || 0));
  }

  const porPlan = new Map();
  for (const t of Array.isArray(tarefas) ? tarefas : []) {
    if (!t || t.excluido) continue;
    const pid = String(t.planejamentoId ?? t.planejamento_id ?? "").trim();
    if (!pid) continue;
    let st = porPlan.get(pid);
    if (!st) {
      st = {
        totalSubtarefas: 0,
        concluidas: 0,
        aprovadasCliente: 0,
        emRevisao: 0,
        aguardandoCliente: 0,
        emAndamento: 0,
        emAlteracao: 0,
        emProducao: 0,
        onlineConcluidas: 0,
        offlineConcluidas: 0,
      };
      porPlan.set(pid, st);
    }
    st.totalSubtarefas++;
    const col = String(t.coluna || "");
    const prog = progressoSubtarefa(t);
    const ehOff = String(t.tipoMidia ?? t.tipo_midia ?? "online").toLowerCase() === "offline";
    if (prog === 100) {
      st.concluidas++;
      if (ehOff) st.offlineConcluidas++;
      else st.onlineConcluidas++;
      if (col === "aprovado_cliente") st.aprovadasCliente++;
      else if (col === "aprovacao_cliente") st.aguardandoCliente++;
      else st.emRevisao++;
    } else {
      st.emProducao++;
      if (col === "direcao_arte" && resolverStatusDesignEfetivo(t) === "em_andamento") st.emAndamento++;
      if (emAlteracaoAtiva(t)) st.emAlteracao++;
    }
  }

  return (Array.isArray(planejamentos) ? planejamentos : []).map(p => {
    const st = porPlan.get(p.id) || {
      totalSubtarefas: 0,
      concluidas: 0,
      aprovadasCliente: 0,
      emRevisao: 0,
      aguardandoCliente: 0,
      emAndamento: 0,
      emAlteracao: 0,
      emProducao: 0,
      onlineConcluidas: 0,
      offlineConcluidas: 0,
    };
    const progresso = st.totalSubtarefas > 0 ? Math.round((st.concluidas / st.totalSubtarefas) * 100) : 0;
    return {
      ...p,
      ...st,
      progresso,
      metaConteudos: metaPorCliente.get(p.clienteId) || 0,
    };
  });
}

export async function listarPlanejamentosMes(mes, { db = sql } = {}) {
  try {
    const rows = await db`
      SELECT *
      FROM kanban_planejamentos
      WHERE mes_producao = ${String(mes || "")} AND NOT excluido
      ORDER BY responsavel_nome ASC, cliente_nome ASC, criado_em ASC
    `;
    return (rows || []).map(serializarPlanejamento);
  } catch (e) {
    if (ehErroTabelaPlanejamentoAusente(e)) return [];
    throw e;
  }
}

export async function listarMesesPlanejamentos({ db = sql } = {}) {
  try {
    const rows = await db`
      SELECT DISTINCT mes_producao
      FROM kanban_planejamentos
      WHERE NOT excluido
      ORDER BY mes_producao DESC
    `;
    return (rows || []).map(r => r.mes_producao).filter(mesIsoValido);
  } catch (e) {
    if (ehErroTabelaPlanejamentoAusente(e)) return [];
    throw e;
  }
}

export function criarHandlersPlanejamentos({
  db = sql,
  listarClientesComMes,
  listarUsuarios,
  registrarAuditoria = auditar,
  hojeFn,
}) {
  async function salvar(u, req, res) {
    const b = corpo(req);
    const idInf = b.id ? String(b.id).trim() : "";
    if (idInf && !idPlanejamentoValido(idInf)) {
      return erro(res, 400, "id_invalido", "Identificador de planejamento inválido.");
    }

    const hoje = hojeFn();
    const v = validarEntradaPlanejamento(b, { mesPadrao: hoje.slice(0, 7) });
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;

    let atual = null;
    if (idInf) {
      const rAtual = await db`SELECT * FROM kanban_planejamentos WHERE id = ${idInf} AND NOT excluido LIMIT 1`;
      if (!rAtual.length) return erro(res, 404, "nao_encontrado", "Planejamento não encontrado.");
      atual = rAtual[0];
    }

    const [cartRes, todosUsers] = await Promise.all([listarClientesComMes(d.mesProducao), listarUsuarios()]);
    const cli = (cartRes.clientes || []).find(c => c.id === d.clienteId);
    if (!cli && !(atual && atual.cliente_id === d.clienteId)) {
      return erro(res, 400, "cliente_fora_carteira", "Só é possível criar planejamentos para clientes ativos da Carteira.");
    }
    const clienteNome = cli ? cli.nome : (atual?.cliente_nome || "");

    const ativos = (todosUsers || []).filter(x => x.login && x.login !== "equipe.inteligentte");
    const respAuto = !d.responsavelLogin && !atual && cli ? resolverResponsavelCliente(cli, ativos) : null;
    const loginResp = d.responsavelLogin || atual?.responsavel_login || respAuto?.login || u.login;
    const uResp = ativos.find(x => x.login === loginResp);
    if (!uResp && !(atual && atual.responsavel_login === loginResp)) {
      return erro(res, 400, "responsavel_invalido", "O responsável do planejamento precisa ser um usuário ativo.");
    }
    const respNome = uResp ? (uResp.nome || uResp.login) : (atual?.responsavel_nome || u.nome || u.login);

    const titulo = d.titulo || montarTituloPlanejamento({ mesProducao: d.mesProducao, clienteNome });
    const autor = quem(u);
    const id = idInf || `kp-${novoId()}`;

    let salvo;
    try {
      if (atual) {
        const [row] = await db`
          UPDATE kanban_planejamentos
          SET mes_producao = ${d.mesProducao},
              cliente_id = ${d.clienteId},
              cliente_nome = ${clienteNome},
              titulo = ${titulo},
              responsavel_login = ${loginResp},
              responsavel_nome = ${respNome},
              descricao = ${d.descricao},
              arquivado = ${d.arquivado},
              atualizado_por_login = ${autor.login},
              atualizado_por_nome = ${autor.nome},
              atualizado_em = now()
          WHERE id = ${id} AND NOT excluido
          RETURNING *
        `;
        salvo = row;
      } else {
        const [row] = await db`
          INSERT INTO kanban_planejamentos (
            id, mes_producao, cliente_id, cliente_nome, titulo,
            responsavel_login, responsavel_nome, descricao, arquivado,
            criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
          )
          VALUES (
            ${id}, ${d.mesProducao}, ${d.clienteId}, ${clienteNome}, ${titulo},
            ${loginResp}, ${respNome}, ${d.descricao}, ${d.arquivado},
            ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
          )
          RETURNING *
        `;
        salvo = row;
      }
    } catch (e) {
      if (ehErroTabelaPlanejamentoAusente(e)) {
        return erro(res, 503, "migration_pendente", "Os planejamentos aguardam a aplicação da migration 020 no banco de dados.");
      }
      throw e;
    }

    await registrarAuditoria(u, "operacao", atual ? "kanban.plan.alterar" : "kanban.plan.criar", id, {
      cliente: clienteNome,
      mes: d.mesProducao,
      responsavel: loginResp,
    });

    return ok(res, { planejamento: serializarPlanejamento(salvo) });
  }

  async function gerarMes(u, req, res) {
    const b = corpo(req);
    const hoje = hojeFn();
    const mes = mesIsoValido(b.mesProducao || b.mes) ? String(b.mesProducao || b.mes) : hoje.slice(0, 7);

    const [cartRes, todosUsers] = await Promise.all([listarClientesComMes(mes), listarUsuarios()]);
    const clientes = cartRes.clientes || [];
    if (!clientes.length) {
      return ok(res, { mes, criados: 0, jaExistiam: 0, planejamentos: [] });
    }

    let existentes;
    try {
      existentes = await db`
        SELECT cliente_id
        FROM kanban_planejamentos
        WHERE mes_producao = ${mes} AND NOT excluido
      `;
    } catch (e) {
      if (ehErroTabelaPlanejamentoAusente(e)) {
        return erro(res, 503, "migration_pendente", "Os planejamentos aguardam a aplicação da migration 020 no banco de dados.");
      }
      throw e;
    }

    const jaTem = new Set((existentes || []).map(r => r.cliente_id));
    const ativos = (todosUsers || []).filter(x => x.login && x.login !== "equipe.inteligentte");
    const autor = quem(u);
    const criados = [];

    for (const cli of clientes) {
      if (!cli?.id || jaTem.has(cli.id)) continue;
      const resp = resolverResponsavelCliente(cli, ativos);
      const respLogin = resp?.login || u.login;
      const respNome = resp?.nome || u.nome || u.login;
      const titulo = montarTituloPlanejamento({ mesProducao: mes, clienteNome: cli.nome });
      const id = `kp-${novoId()}`;
      const [row] = await db`
        INSERT INTO kanban_planejamentos (
          id, mes_producao, cliente_id, cliente_nome, titulo,
          responsavel_login, responsavel_nome, descricao, arquivado,
          criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${mes}, ${cli.id}, ${cli.nome}, ${titulo},
          ${respLogin}, ${respNome}, '', false,
          ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
        )
        RETURNING *
      `;
      if (row) criados.push(serializarPlanejamento(row));
    }

    await registrarAuditoria(u, "operacao", "kanban.plan.gerar_mes", mes, {
      criados: criados.length,
      jaExistiam: jaTem.size,
    });

    return ok(res, {
      mes,
      criados: criados.length,
      jaExistiam: jaTem.size,
      planejamentos: criados,
    });
  }

  async function excluir(u, req, res) {
    const b = corpo(req);
    const id = txt(b.id, 80);
    if (!idPlanejamentoValido(id)) return erro(res, 400, "id_invalido", "Planejamento inválido.");

    let rows;
    try {
      rows = await db`SELECT id, cliente_nome, criado_por_login FROM kanban_planejamentos WHERE id = ${id} AND NOT excluido LIMIT 1`;
    } catch (e) {
      if (ehErroTabelaPlanejamentoAusente(e)) {
        return erro(res, 503, "migration_pendente", "Os planejamentos aguardam a aplicação da migration 020 no banco de dados.");
      }
      throw e;
    }
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Planejamento não encontrado.");

    const p = perfilDe(u);
    if (!["mestre", "gestao", "coordenador"].includes(p) && rows[0].criado_por_login !== u.login) {
      return negado(res, "Só quem criou o planejamento, a Coordenação ou a Gestão pode excluí-lo.");
    }

    const autor = quem(u);
    await db`
      UPDATE kanban_planejamentos
      SET excluido = true,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id}
    `;
    // Mantém todas as subtarefas preservadas (apenas desvincula do planejamento excluído).
    await db`
      UPDATE kanban_tarefas
      SET planejamento_id = '',
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE planejamento_id = ${id} AND NOT excluido
    `;

    await registrarAuditoria(u, "operacao", "kanban.plan.excluir", id, { cliente: rows[0].cliente_nome });
    return ok(res, { id });
  }

  return { salvar, gerarMes, excluir };
}
