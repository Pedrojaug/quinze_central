// 03 Administrativo > Avisos (gestão) + Feed Unificado de Notificações (todos os perfis): /api/m?r=avi/<acao>
// Tabelas SQL próprias (migrations/010_criar_avisos.sql): avisos e avisos_leituras.
import crypto from "node:crypto";
import { sql, ehGestao } from "./_lib.js";
import { PERFIS, perfilDe } from "./_modules.js";
import { novoId, usuariosAtivos, auditar } from "./_mdados.js";
import { hojeSP } from "./_datas.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import { obterNotificacoesPecas, obterVersaoNotificacoesPecas } from "./_pecas.js";
import { obterNotificacoesTarefas, obterVersaoNotificacoesTarefas } from "./_tarefas.js";
import {
  ehContaTecnicaAviso,
  idAvisoValido,
  validarAvisoInput,
  avisoAplicaAoUsuario,
  resumirLeiturasAviso,
  serializarAvisoGestao,
  serializarAvisoFeed,
} from "./_avisos_regras.js";

function ehErroTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?avisos(_leituras)?["']? does not exist/i.test(String(e?.message || ""));
}

function hashVersaoFeed(partes) {
  return crypto.createHash("sha1").update(partes.join("|")).digest("hex").slice(0, 16);
}

// Helper interno reutilizável por outros módulos e crons (#7 nova carteira, #8 contratos, #20 agenda, #21 reclamações, #22 pendências).
export async function publicarAvisoSistema(
  payload,
  { db = sql, listarUsuarios = usuariosAtivos, hojeFn = hojeSP, autor = { login: "sistema", nome: "Central Quinze" } } = {}
) {
  const hoje = hojeFn();
  const usuarios = payload?.publicoTipo === "pessoa" || payload?.publico_tipo === "pessoa"
    ? await listarUsuarios()
    : [];
  const v = validarAvisoInput(payload, { hoje, usuarios });
  if (!v.ok) return v;
  const d = v.dados;
  const chaveOrigem = payload?.chaveOrigem ? String(payload.chaveOrigem).trim().slice(0, 160) : null;
  const id = `av-${novoId()}`;

  if (chaveOrigem) {
    const [row] = await db`
      INSERT INTO avisos (
        id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim,
        exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
        criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
      )
      VALUES (
        ${id}, ${d.titulo}, ${d.texto}, ${d.publicoTipo}, ${JSON.stringify(d.publicoAlvo)}::jsonb,
        ${d.dataInicio}::date, ${d.dataFim}::date,
        ${d.exigePopup}, ${d.origem}, ${chaveOrigem}, ${d.acaoRotulo}, ${d.acaoUrl}, true, false,
        ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
      )
      ON CONFLICT (chave_origem) WHERE chave_origem IS NOT NULL AND NOT excluido
      DO UPDATE SET
        titulo = EXCLUDED.titulo,
        texto = EXCLUDED.texto,
        publico_tipo = EXCLUDED.publico_tipo,
        publico_alvo = EXCLUDED.publico_alvo,
        data_inicio = EXCLUDED.data_inicio,
        data_fim = EXCLUDED.data_fim,
        exige_popup = EXCLUDED.exige_popup,
        acao_rotulo = EXCLUDED.acao_rotulo,
        acao_url = EXCLUDED.acao_url,
        ativo = true,
        atualizado_por_login = EXCLUDED.atualizado_por_login,
        atualizado_por_nome = EXCLUDED.atualizado_por_nome,
        atualizado_em = now()
      RETURNING id, titulo, texto, publico_tipo, publico_alvo,
                to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
                to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
                exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
                criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
                criado_em, atualizado_em
    `;
    return { ok: true, aviso: row };
  }

  const [row] = await db`
    INSERT INTO avisos (
      id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim,
      exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
      criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
    )
    VALUES (
      ${id}, ${d.titulo}, ${d.texto}, ${d.publicoTipo}, ${JSON.stringify(d.publicoAlvo)}::jsonb,
      ${d.dataInicio}::date, ${d.dataFim}::date,
      ${d.exigePopup}, ${d.origem}, NULL, ${d.acaoRotulo}, ${d.acaoUrl}, true, false,
      ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
    )
    RETURNING id, titulo, texto, publico_tipo, publico_alvo,
              to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
              to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
              exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
              criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
              criado_em, atualizado_em
  `;
  return { ok: true, aviso: row };
}

export async function desativarAvisoPorChave(chaveOrigem, { db = sql, prefixo = false } = {}) {
  const chave = String(chaveOrigem || "").trim();
  if (!chave) return { ok: false, count: 0 };
  if (prefixo) {
    const rows = await db`
      UPDATE avisos
      SET ativo = false,
          atualizado_por_login = 'sistema',
          atualizado_por_nome = 'Central Quinze',
          atualizado_em = now()
      WHERE chave_origem LIKE ${chave + "%"}
        AND ativo = true
        AND NOT excluido
      RETURNING id
    `;
    return { ok: true, count: rows.length };
  }
  const rows = await db`
    UPDATE avisos
    SET ativo = false,
        atualizado_por_login = 'sistema',
        atualizado_por_nome = 'Central Quinze',
        atualizado_em = now()
    WHERE chave_origem = ${chave}
      AND ativo = true
      AND NOT excluido
    RETURNING id
  `;
  return { ok: true, count: rows.length };
}

export function criarRotasAvisos({
  db = sql,
  listarUsuarios = usuariosAtivos,
  registrarAuditoria = auditar,
  hojeFn = hojeSP,
  obterPecasNotif = obterNotificacoesPecas,
  obterPecasVersao = obterVersaoNotificacoesPecas,
  obterTarefasNotif = obterNotificacoesTarefas,
  obterTarefasVersao = obterVersaoNotificacoesTarefas,
} = {}) {
  async function carregarLeiturasPorAvisos(ids) {
    const mapa = new Map();
    if (!ids.length) return mapa;
    const rows = await db`
      SELECT aviso_id, usuario_login, usuario_nome, lido_em
      FROM avisos_leituras
      WHERE aviso_id = ANY(${ids}::text[])
      ORDER BY lido_em DESC
    `;
    for (const r of rows) {
      let arr = mapa.get(r.aviso_id);
      if (!arr) {
        arr = [];
        mapa.set(r.aviso_id, arr);
      }
      arr.push(r);
    }
    return mapa;
  }

  async function carregarAvisoPorId(id) {
    const rows = await db`
      SELECT id, titulo, texto, publico_tipo, publico_alvo,
             to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
             to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
             exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
             criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
             criado_em, atualizado_em
      FROM avisos
      WHERE id = ${id} AND NOT excluido
      LIMIT 1
    `;
    return rows[0] || null;
  }

  async function carregarUsuariosLimpos() {
    const lista = await listarUsuarios();
    return (lista || [])
      .filter(u => u && u.login && !ehContaTecnicaAviso(u.login))
      .map(u => ({
        login: String(u.login).trim().toLowerCase(),
        nome: u.nome || u.login,
        funcao: perfilDe(u) || "",
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }

  const comGestao = (metodo, fn) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    if (!ehGestao(u)) return negado(res, "Apenas Mestre e Gestão gerenciam os avisos.");
    try {
      return await fn(u, req, res);
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "O módulo de Avisos aguarda a aplicação da migration 010 no banco de dados.");
      }
      throw e;
    }
  };

  const comSessao = (metodo, fn) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    return await fn(u, req, res);
  };

  // ---------- Rotas para todos os usuários logados ----------
  async function feed(u, req, res) {
    const hoje = hojeFn();
    const login = String(u.login || "").trim().toLowerCase();
    const versaoCliente = String(req.query?.v || "").trim();

    let pecasVersao = "";
    try {
      pecasVersao = String((await obterPecasVersao(u)) || "");
    } catch {
      pecasVersao = "";
    }

    let tarefasVersao = "";
    try {
      tarefasVersao = String((await obterTarefasVersao(u)) || "");
    } catch {
      tarefasVersao = "";
    }

    let avisosMeta = null;
    let migracaoPendente = false;
    try {
      const metaRows = await db`
        SELECT
          coalesce((SELECT max(atualizado_em)::text FROM avisos WHERE NOT excluido), '') AS av_max,
          coalesce((SELECT count(*)::text FROM avisos WHERE NOT excluido AND ativo), '0') AS av_cnt,
          coalesce((SELECT count(*)::text FROM avisos_leituras WHERE usuario_login = ${login}), '0') AS l_cnt,
          coalesce((SELECT max(lido_em)::text FROM avisos_leituras WHERE usuario_login = ${login}), '') AS l_max
      `;
      avisosMeta = metaRows[0] || { av_max: "", av_cnt: "0", l_cnt: "0", l_max: "" };
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        migracaoPendente = true;
        avisosMeta = { av_max: "pending", av_cnt: "0", l_cnt: "0", l_max: "" };
      } else {
        throw e;
      }
    }

    const versao = hashVersaoFeed([
      hoje,
      avisosMeta.av_max || "",
      avisosMeta.av_cnt || "0",
      avisosMeta.l_cnt || "0",
      avisosMeta.l_max || "",
      pecasVersao,
      tarefasVersao,
    ]);

    if (versaoCliente && versaoCliente === versao) {
      return ok(res, { semAlteracao: true, versao });
    }

    let avisosPendentes = [];
    let avisosLidosVigentes = [];

    if (!migracaoPendente) {
      const [vigentesRows, leiturasRows] = await Promise.all([
        db`
          SELECT id, titulo, texto, publico_tipo, publico_alvo,
                 to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
                 to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
                 exige_popup, origem, acao_rotulo, acao_url, ativo, excluido,
                 criado_por_login, criado_por_nome, criado_em, atualizado_em
          FROM avisos
          WHERE NOT excluido
            AND ativo
            AND data_inicio <= ${hoje}::date
            AND (data_fim IS NULL OR data_fim >= ${hoje}::date)
          ORDER BY criado_em DESC, id DESC
        `,
        db`
          SELECT aviso_id, lido_em
          FROM avisos_leituras
          WHERE usuario_login = ${login}
        `,
      ]);

      const mapaLidos = new Map((leiturasRows || []).map(l => [l.aviso_id, l.lido_em]));
      for (const row of vigentesRows || []) {
        if (!avisoAplicaAoUsuario(row, u)) continue;
        const lidoEm = mapaLidos.get(row.id) || null;
        const item = serializarAvisoFeed(row, { lidoEm });
        if (lidoEm) avisosLidosVigentes.push(item);
        else avisosPendentes.push(item);
      }
    }

    let pecas = { acesso: false, mencoes: [], pendentes: 0 };
    try {
      const rPec = await obterPecasNotif(u);
      if (rPec && rPec.acesso) {
        pecas = {
          acesso: true,
          mencoes: Array.isArray(rPec.mencoes) ? rPec.mencoes : [],
          pendentes: Number(rPec.pendentes) || 0,
        };
      }
    } catch {
      pecas = { acesso: false, mencoes: [], pendentes: 0 };
    }

    let tarefas = { acesso: false, repassesPendentes: [] };
    try {
      const rTar = await obterTarefasNotif(u);
      if (rTar && rTar.acesso) {
        tarefas = {
          acesso: true,
          repassesPendentes: Array.isArray(rTar.repassesPendentes) ? rTar.repassesPendentes : [],
        };
      }
    } catch {
      tarefas = { acesso: false, repassesPendentes: [] };
    }

    return ok(res, {
      versao,
      hoje,
      migracaoPendente,
      avisosPendentes,
      avisosLidosVigentes,
      pecas,
      tarefas,
      totalNaoLidas: avisosPendentes.length + pecas.mencoes.length + tarefas.repassesPendentes.length,
    });
  }

  async function ler(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idAvisoValido(id)) {
      return erro(res, 400, "dados_invalidos", "Aviso inválido.", { campo: "id" });
    }
    try {
      const aviso = await carregarAvisoPorId(id);
      if (!aviso) {
        return erro(res, 404, "nao_encontrado", "Aviso não encontrado.");
      }
      if (!avisoAplicaAoUsuario(aviso, u) && !ehGestao(u)) {
        return negado(res, "Este aviso não é destinado ao seu usuário.");
      }
      const login = String(u.login || "").trim().toLowerCase();
      const nome = String(u.nome || u.login || "").trim().slice(0, 120);
      const rows = await db`
        INSERT INTO avisos_leituras (aviso_id, usuario_login, usuario_nome)
        VALUES (${id}, ${login}, ${nome})
        ON CONFLICT (aviso_id, usuario_login) DO NOTHING
        RETURNING lido_em
      `;
      const lidoEm = rows[0]?.lido_em || new Date().toISOString();
      return ok(res, { id, lidoEm });
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "O módulo de Avisos aguarda a aplicação da migration 010 no banco de dados.");
      }
      throw e;
    }
  }

  async function lerTodos(u, req, res) {
    const hoje = hojeFn();
    const login = String(u.login || "").trim().toLowerCase();
    const nome = String(u.nome || u.login || "").trim().slice(0, 120);
    if (!login) return ok(res, { marcadas: 0, ids: [] });
    try {
      const [vigentesRows, leiturasRows] = await Promise.all([
        db`
          SELECT id, publico_tipo, publico_alvo, exige_popup
          FROM avisos
          WHERE NOT excluido
            AND ativo
            AND exige_popup = false
            AND data_inicio <= ${hoje}::date
            AND (data_fim IS NULL OR data_fim >= ${hoje}::date)
        `,
        db`
          SELECT aviso_id
          FROM avisos_leituras
          WHERE usuario_login = ${login}
        `,
      ]);
      const jaLidos = new Set((leiturasRows || []).map(r => r.aviso_id));
      const idsAlvo = [];
      for (const row of vigentesRows || []) {
        if (jaLidos.has(row.id)) continue;
        if (!avisoAplicaAoUsuario(row, u)) continue;
        idsAlvo.push(row.id);
      }
      for (const id of idsAlvo) {
        await db`
          INSERT INTO avisos_leituras (aviso_id, usuario_login, usuario_nome)
          VALUES (${id}, ${login}, ${nome})
          ON CONFLICT (aviso_id, usuario_login) DO NOTHING
        `;
      }
      return ok(res, { marcadas: idsAlvo.length, ids: idsAlvo });
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return ok(res, { marcadas: 0, ids: [] });
      }
      throw e;
    }
  }

  // ---------- Rotas da Gestão (03 Administrativo > Avisos) ----------
  async function inicio(u, req, res) {
    const usuarios = await carregarUsuariosLimpos();
    return ok(res, {
      hoje: hojeFn(),
      perfis: PERFIS,
      usuarios,
    });
  }

  async function listar(u, req, res) {
    const hoje = hojeFn();
    const [rows, usuarios] = await Promise.all([
      db`
        SELECT id, titulo, texto, publico_tipo, publico_alvo,
               to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
               to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
               exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
               criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
               criado_em, atualizado_em
        FROM avisos
        WHERE NOT excluido
        ORDER BY criado_em DESC, id DESC
      `,
      carregarUsuariosLimpos(),
    ]);

    const leiturasMap = await carregarLeiturasPorAvisos((rows || []).map(r => r.id));
    const avisos = (rows || []).map(r =>
      serializarAvisoGestao(r, { hoje, usuarios, leituras: leiturasMap.get(r.id) || [] })
    );

    const resumo = {
      total: avisos.length,
      vigentes: avisos.filter(a => a.status === "vigente").length,
      agendados: avisos.filter(a => a.status === "agendado").length,
      encerrados: avisos.filter(a => a.status === "encerrado").length,
      leiturasPendentes: avisos
        .filter(a => a.status === "vigente")
        .reduce((acc, a) => acc + (a.totalPendentes || 0), 0),
    };

    return ok(res, { hoje, avisos, resumo });
  }

  async function salvar(u, req, res) {
    const b = corpo(req);
    const idInformado = b.id ? String(b.id).trim() : "";
    if (idInformado && !idAvisoValido(idInformado)) {
      return erro(res, 400, "dados_invalidos", "Identificador de aviso inválido.", { campo: "id" });
    }

    const hoje = hojeFn();
    const [usuarios, atual] = await Promise.all([
      carregarUsuariosLimpos(),
      idInformado ? carregarAvisoPorId(idInformado) : Promise.resolve(null),
    ]);
    if (idInformado && !atual) {
      return erro(res, 404, "nao_encontrado", "Aviso não encontrado.");
    }

    const v = validarAvisoInput(b, { hoje, usuarios });
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;
    const autor = quem(u);
    const id = idInformado || `av-${novoId()}`;

    let rowSalva;
    if (atual) {
      const [row] = await db`
        UPDATE avisos
        SET titulo = ${d.titulo},
            texto = ${d.texto},
            publico_tipo = ${d.publicoTipo},
            publico_alvo = ${JSON.stringify(d.publicoAlvo)}::jsonb,
            data_inicio = ${d.dataInicio}::date,
            data_fim = ${d.dataFim}::date,
            exige_popup = ${d.exigePopup},
            acao_rotulo = ${d.acaoRotulo},
            acao_url = ${d.acaoUrl},
            atualizado_por_login = ${autor.login},
            atualizado_por_nome = ${autor.nome},
            atualizado_em = now()
        WHERE id = ${id} AND NOT excluido
        RETURNING id, titulo, texto, publico_tipo, publico_alvo,
                  to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
                  to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
                  exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
                  criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
                  criado_em, atualizado_em
      `;
      rowSalva = row;
      if (d.reiniciarLeituras) {
        await db`DELETE FROM avisos_leituras WHERE aviso_id = ${id}`;
      }
    } else {
      const [row] = await db`
        INSERT INTO avisos (
          id, titulo, texto, publico_tipo, publico_alvo, data_inicio, data_fim,
          exige_popup, origem, acao_rotulo, acao_url, ativo, excluido,
          criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${d.titulo}, ${d.texto}, ${d.publicoTipo}, ${JSON.stringify(d.publicoAlvo)}::jsonb,
          ${d.dataInicio}::date, ${d.dataFim}::date,
          ${d.exigePopup}, 'manual', ${d.acaoRotulo}, ${d.acaoUrl}, true, false,
          ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
        )
        RETURNING id, titulo, texto, publico_tipo, publico_alvo,
                  to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
                  to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
                  exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
                  criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
                  criado_em, atualizado_em
      `;
      rowSalva = row;
    }

    const leiturasMap = await carregarLeiturasPorAvisos([id]);
    await registrarAuditoria(u, "administrativo", atual ? "aviso.alterar" : "aviso.criar", id, {
      titulo: d.titulo,
      publicoTipo: d.publicoTipo,
      reiniciarLeituras: atual ? d.reiniciarLeituras : undefined,
    });

    return ok(res, {
      aviso: serializarAvisoGestao(rowSalva, { hoje, usuarios, leituras: leiturasMap.get(id) || [] }),
    });
  }

  async function alternar(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idAvisoValido(id)) {
      return erro(res, 400, "dados_invalidos", "Aviso inválido.", { campo: "id" });
    }
    const atual = await carregarAvisoPorId(id);
    if (!atual) return erro(res, 404, "nao_encontrado", "Aviso não encontrado.");

    const novoAtivo = typeof b.ativo === "boolean" ? b.ativo : !atual.ativo;
    const autor = quem(u);
    const [row] = await db`
      UPDATE avisos
      SET ativo = ${novoAtivo},
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING id, titulo, texto, publico_tipo, publico_alvo,
                to_char(data_inicio, 'YYYY-MM-DD') AS data_inicio,
                to_char(data_fim, 'YYYY-MM-DD') AS data_fim,
                exige_popup, origem, chave_origem, acao_rotulo, acao_url, ativo, excluido,
                criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome,
                criado_em, atualizado_em
    `;

    const [usuarios, leiturasMap] = await Promise.all([
      carregarUsuariosLimpos(),
      carregarLeiturasPorAvisos([id]),
    ]);
    await registrarAuditoria(u, "administrativo", novoAtivo ? "aviso.reativar" : "aviso.encerrar", id, {
      titulo: atual.titulo,
    });

    return ok(res, {
      aviso: serializarAvisoGestao(row, { hoje: hojeFn(), usuarios, leituras: leiturasMap.get(id) || [] }),
    });
  }

  async function excluir(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idAvisoValido(id)) {
      return erro(res, 400, "dados_invalidos", "Aviso inválido.", { campo: "id" });
    }
    const atual = await carregarAvisoPorId(id);
    if (!atual) return erro(res, 404, "nao_encontrado", "Aviso não encontrado.");

    const autor = quem(u);
    await db`
      UPDATE avisos
      SET excluido = true,
          ativo = false,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
    `;
    await registrarAuditoria(u, "administrativo", "aviso.excluir", id, { titulo: atual.titulo });
    return ok(res, { id });
  }

  async function leituras(u, req, res) {
    const id = String(req.query?.id || "").trim();
    if (!idAvisoValido(id)) {
      return erro(res, 400, "dados_invalidos", "Aviso inválido.", { campo: "id" });
    }
    const aviso = await carregarAvisoPorId(id);
    if (!aviso) return erro(res, 404, "nao_encontrado", "Aviso não encontrado.");

    const [usuarios, leiturasMap] = await Promise.all([
      carregarUsuariosLimpos(),
      carregarLeiturasPorAvisos([id]),
    ]);
    const listaL = leiturasMap.get(id) || [];
    const resumo = resumirLeiturasAviso(aviso, usuarios, listaL);

    return ok(res, {
      aviso: serializarAvisoGestao(aviso, { hoje: hojeFn(), usuarios, leituras: listaL }),
      ...resumo,
    });
  }

  return {
    feed: comSessao("GET", feed),
    ler: comSessao("POST", ler),
    "ler-todos": comSessao("POST", lerTodos),
    inicio: comGestao("GET", inicio),
    listar: comGestao("GET", listar),
    salvar: comGestao("POST", salvar),
    alternar: comGestao("POST", alternar),
    excluir: comGestao("POST", excluir),
    leituras: comGestao("GET", leituras),
  };
}

async function avisosCron(req, res) {
  const segredo = process.env.CRON_SECRET || "";
  const veio = String(req.headers.authorization || "");
  const ua = String(req.headers["user-agent"] || "");
  const autorizado = segredo
    ? (veio.length === `Bearer ${segredo}`.length && crypto.timingSafeEqual(Buffer.from(veio), Buffer.from(`Bearer ${segredo}`)))
    : (ua.startsWith("vercel-cron/") || req.headers["x-vercel-cron"] === "1");
  if (!autorizado) return res.status(401).json({ code: "unauthorized" });

  try {
    const { executarAutomacoesAvisos } = await import("./_avisos_automacoes.js");
    const r = await executarAutomacoesAvisos();
    return res.json(r);
  } catch (e) {
    if (ehErroTabelaAusente(e)) {
      return res.status(503).json({ code: "migration_pendente", msg: "O módulo de Avisos aguarda a aplicação da migration 010." });
    }
    throw e;
  }
}

export const rotas = criarRotasAvisos();
export const publicas = {
  "avisos.cron": avisosCron,
};
