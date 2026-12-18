// Backend do Chat Interno da Central Quinze: /api/m?r=chat/<acao>
// Tabelas SQL (migrations/018_criar_chat.sql): chat_canais, chat_membros, chat_mensagens, chat_leituras.
import { sql } from "./_lib.js";
import { perfilDe } from "./_modules.js";
import { novoId, usuariosAtivos, clientesCarteira } from "./_mdados.js";
import { hojeSP } from "./_datas.js";
import { corpo, exigirMetodo, erro, negado, ok } from "./_http.js";
import { publicarAvisoSistema, desativarAvisoPorChave } from "./_avisos.js";
import { publicarEventoChat, listarOnline } from "./_chat_realtime.js";
import { sincronizarCanaisBase } from "./_chat_sync.js";
import { criarRotasMidiaBuscaChat, chavePertenceAoCanal } from "./_chat_midia.js";
import { criarRotasGruposChat } from "./_chat_grupos.js";
import { criarRotasCutucadaChat, obterChamadosPendentes, limparChamadosPendentes } from "./_chat_cutucada.js";
import {
  normLoginChat,
  ehSupervisaoChat,
  ehContaIgnoradaChat,
  idCanalValido,
  idMsgValido,
  podeAcessarCanal,
  podeEnviarNoCanal,
  podeEditarMensagem,
  podeExcluirMensagem,
  validarMensagemInput,
  resumirPreviewMensagem,
  serializarCanal,
  serializarMensagem,
  alternarReacao,
} from "./_chat_regras.js";

function ehErroTabelaChatAusente(e) {
  return e?.code === "42P01" || /relation ["']?chat_(canais|membros|mensagens|leituras)["']? does not exist/i.test(String(e?.message || ""));
}

export function criarRotasChat({
  db = sql,
  listarUsuarios = usuariosAtivos,
  listarCarteira = clientesCarteira,
  publicarEvento = publicarEventoChat,
  obterOnline = listarOnline,
  publicarAviso = publicarAvisoSistema,
  desativarAviso = desativarAvisoPorChave,
  hojeFn = hojeSP,
  guardarArquivo = undefined,
  enviarArquivo = undefined,
  gerarTokenDireto = undefined,
} = {}) {
  async function carregarEquipe() {
    const lista = (await listarUsuarios().catch(() => [])) || [];
    return lista
      .filter(p => p && p.login && !ehContaIgnoradaChat(p.login))
      .map(p => ({
        login: normLoginChat(p.login),
        nome: p.nome || p.login,
        funcao: perfilDe(p) || p.funcao || "",
        avatar: p.avatar || null,
      }));
  }

  async function carregarCanalComMembros(canalId) {
    const rows = await db`
      SELECT id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
             privado, arquivado, excluido, criado_por_login, criado_por_nome,
             ultima_msg_em, ultima_msg_preview, ultima_msg_autor, criado_em, atualizado_em
      FROM chat_canais
      WHERE id = ${canalId} AND NOT excluido
      LIMIT 1
    `;
    const canal = rows?.[0];
    if (!canal) return null;
    const membrosRows = await db`
      SELECT canal_id, usuario_login, papel, silenciado, adicionado_por, adicionado_em
      FROM chat_membros
      WHERE canal_id = ${canalId}
    `;
    const membrosMap = new Map();
    for (const m of membrosRows || []) membrosMap.set(normLoginChat(m.usuario_login), m);
    return { canal, membrosRows: membrosRows || [], membrosMap, membrosSet: new Set(membrosMap.keys()) };
  }

  function calcularDestinatariosCanal(canal, membrosSet, equipe) {
    if (!canal) return [];
    if (canal.tipo === "geral") return null;
    if (canal.tipo === "dm") {
      const partes = String(canal.dm_chave || "").split("|").map(normLoginChat).filter(Boolean);
      return [...new Set([...membrosSet, ...partes])];
    }
    const logins = new Set(membrosSet);
    for (const p of equipe) {
      if (podeAcessarCanal(canal, { login: p.login, funcao: p.funcao }, membrosSet)) logins.add(p.login);
    }
    return [...logins];
  }

  async function listarCanaisEnriquecidos(u, { incluirEquipe = false } = {}) {
    await sincronizarCanaisBase({ db });
    const login = normLoginChat(u.login);
    const [canaisRows, membrosRows, leiturasRows, equipe] = await Promise.all([
      db`
        SELECT id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
               privado, arquivado, excluido, criado_por_login, criado_por_nome,
               ultima_msg_em, ultima_msg_preview, ultima_msg_autor, criado_em, atualizado_em
        FROM chat_canais
        WHERE NOT excluido AND tipo <> 'cliente'
        ORDER BY tipo ASC, nome ASC
      `,
      db`SELECT canal_id, usuario_login, papel, silenciado FROM chat_membros WHERE usuario_login = ${login}`,
      db`SELECT canal_id, ultimo_lido_em, ultima_msg_id FROM chat_leituras WHERE usuario_login = ${login}`,
      carregarEquipe(),
    ]);

    const mapaEquipe = new Map(equipe.map(p => [p.login, p]));
    const meuMembro = new Map((membrosRows || []).map(m => [m.canal_id, m]));
    const minhasLeituras = new Map((leiturasRows || []).map(l => [l.canal_id, l]));

    const acessiveis = (canaisRows || []).filter(c => podeAcessarCanal(c, u, meuMembro.has(c.id) ? new Set([login]) : new Set()));
    const ids = acessiveis.map(c => c.id);
    const naoLidasMap = new Map();
    const mencoesMap = new Map();

    if (ids.length) {
      const contRows = await db`
        SELECT m.canal_id,
               count(*)::int AS nao_lidas,
               count(*) FILTER (WHERE m.mencoes @> ${JSON.stringify([login])}::jsonb)::int AS mencoes_nao_lidas
        FROM chat_mensagens m
        LEFT JOIN chat_leituras l ON l.canal_id = m.canal_id AND l.usuario_login = ${login}
        WHERE m.canal_id = ANY(${ids}::text[])
          AND NOT m.excluida
          AND m.autor_login <> ${login}
          AND m.criado_em > COALESCE(l.ultimo_lido_em, '1970-01-01'::timestamptz)
        GROUP BY m.canal_id
      `;
      for (const r of contRows || []) {
        naoLidasMap.set(r.canal_id, Number(r.nao_lidas) || 0);
        mencoesMap.set(r.canal_id, Number(r.mencoes_nao_lidas) || 0);
      }
    }

    const canais = acessiveis.map(c => {
      const mb = meuMembro.get(c.id);
      let outro = null;
      if (c.tipo === "dm") {
        const outroLogin = String(c.dm_chave || "").split("|").map(normLoginChat).find(lg => lg && lg !== login) || "";
        outro = mapaEquipe.get(outroLogin) || (outroLogin ? { login: outroLogin, nome: outroLogin, funcao: "", avatar: null } : null);
      }
      return {
        ...serializarCanal(c, {
          naoLidas: naoLidasMap.get(c.id) || 0,
          mencoesNaoLidas: mencoesMap.get(c.id) || 0,
          silenciado: Boolean(mb?.silenciado),
          outroUsuario: outro,
        }),
        papel: mb?.papel || "",
        outroAvatar: outro?.avatar || null,
        ultimoLidoEm: minhasLeituras.get(c.id)?.ultimo_lido_em || null,
      };
    });

    return { canais, equipe: incluirEquipe ? equipe : undefined };
  }

  const rotasMidia = criarRotasMidiaBuscaChat({
    db, carregarCanalComMembros, guardarArquivo, enviarArquivo, gerarTokenDireto,
    listarCanaisAcessiveis: async u => (await listarCanaisEnriquecidos(u)).canais,
  });

  const rotasGrupos = criarRotasGruposChat({
    db, carregarEquipe, carregarCanalComMembros, calcularDestinatariosCanal, publicarEvento, obterOnline,
  });

  const rotasCutucada = criarRotasCutucadaChat({
    db, carregarEquipe, publicarEvento, obterOnline, publicarAviso, desativarAviso, listarUsuarios, hojeFn,
  });

  return {
    ...rotasMidia,
    ...rotasGrupos,
    ...rotasCutucada,

    resumo: async (u, req, res) => {
      if (!exigirMetodo(req, res, "GET")) return;
      try {
        const { canais } = await listarCanaisEnriquecidos(u);
        let totalNaoLidas = 0;
        let totalDiretas = 0;
        for (const c of canais) {
          if (c.silenciado) continue;
          totalNaoLidas += c.naoLidas;
          totalDiretas += c.tipo === "dm" ? c.naoLidas : c.mencoesNaoLidas;
        }
        return ok(res, {
          totalNaoLidas,
          totalDiretas,
          online: obterOnline(),
          chamadosPendentes: obterChamadosPendentes(u.login),
        });
      } catch (e) {
        if (ehErroTabelaChatAusente(e)) return ok(res, { totalNaoLidas: 0, totalDiretas: 0, online: [], indisponivel: true });
        throw e;
      }
    },

    canais: async (u, req, res) => {
      if (!exigirMetodo(req, res, "GET")) return;
      try {
        const { canais, equipe } = await listarCanaisEnriquecidos(u, { incluirEquipe: true });
        return ok(res, {
          canais, equipe, online: obterOnline(),
          chamadosPendentes: obterChamadosPendentes(u.login),
          eu: {
            login: normLoginChat(u.login),
            nome: u.nome || u.login,
            funcao: perfilDe(u) || u.funcao || "",
            supervisao: ehSupervisaoChat(u),
          },
        });
      } catch (e) {
        if (ehErroTabelaChatAusente(e)) return erro(res, 503, "chat_indisponivel", "Tabelas do chat ainda não aplicadas neste banco.");
        throw e;
      }
    },

    mensagens: async (u, req, res) => {
      if (!exigirMetodo(req, res, "GET")) return;
      const canalId = String(req.query?.canalId || "").trim();
      const limite = Math.min(80, Math.max(1, parseInt(req.query?.limite || "40", 10) || 40));
      const antes = String(req.query?.antes || "").trim();
      const depois = String(req.query?.depois || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
      if (!podeAcessarCanal(info.canal, u, info.membrosSet)) return negado(res, "Sem acesso a este canal.");

      let rows;
      if (depois) {
        rows = await db`
          SELECT id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                 resposta_a_id, editada_em, excluida, criado_em
          FROM chat_mensagens
          WHERE canal_id = ${canalId} AND criado_em > ${depois}::timestamptz
          ORDER BY criado_em ASC, id ASC LIMIT ${limite}
        `;
      } else if (antes) {
        rows = await db`
          SELECT id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                 resposta_a_id, editada_em, excluida, criado_em
          FROM chat_mensagens
          WHERE canal_id = ${canalId} AND criado_em < ${antes}::timestamptz
          ORDER BY criado_em DESC, id DESC LIMIT ${limite + 1}
        `;
      } else {
        rows = await db`
          SELECT id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                 resposta_a_id, editada_em, excluida, criado_em
          FROM chat_mensagens
          WHERE canal_id = ${canalId}
          ORDER BY criado_em DESC, id DESC LIMIT ${limite + 1}
        `;
      }

      const lista = [...(rows || [])];
      const temMais = !depois && lista.length > limite;
      if (temMais) lista.pop();
      if (!depois) lista.reverse();

      const respIds = [...new Set(lista.map(m => m.resposta_a_id).filter(Boolean))];
      const respMap = new Map();
      if (respIds.length) {
        const respRows = await db`
          SELECT id, autor_login, autor_nome, texto, anexos, excluida
          FROM chat_mensagens
          WHERE id = ANY(${respIds}::text[]) AND canal_id = ${canalId}
        `;
        for (const r of respRows || []) {
          respMap.set(r.id, {
            id: r.id, autorLogin: r.autor_login, autorNome: r.autor_nome || r.autor_login,
            preview: r.excluida ? "Mensagem apagada" : resumirPreviewMensagem(r.texto, r.anexos),
            excluida: Boolean(r.excluida),
          });
        }
      }

      return ok(res, {
        canal: serializarCanal(info.canal),
        mensagens: lista.map(m => serializarMensagem(m, { respostaResumo: m.resposta_a_id ? (respMap.get(m.resposta_a_id) || null) : null })),
        temMais,
      });
    },

    enviar: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
      if (!podeEnviarNoCanal(info.canal, u, info.membrosSet)) {
        return negado(res, info.canal.arquivado ? "Este canal está arquivado (somente leitura)." : "Sem permissão para enviar neste canal.");
      }

      const equipe = await carregarEquipe();
      const valid = validarMensagemInput(b, { usuarios: equipe, autorLogin: u.login });
      if (!valid.ok) return erro(res, 400, valid.code, valid.erro);
      for (const a of valid.dados.anexos) {
        if (!chavePertenceAoCanal(a.chave, canalId)) return erro(res, 400, "anexo_invalido", "Anexo não pertence a este canal.");
      }

      const login = normLoginChat(u.login);
      const autorNome = u.nome || u.login;
      const msgId = `cm-${novoId()}`;
      const preview = resumirPreviewMensagem(valid.dados.texto, valid.dados.anexos);

      const [inserida] = await db`
        INSERT INTO chat_mensagens (id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes, resposta_a_id)
        VALUES (
          ${msgId}, ${canalId}, ${login}, ${autorNome},
          ${valid.dados.texto}, ${JSON.stringify(valid.dados.mencoes)}::jsonb,
          ${JSON.stringify(valid.dados.anexos)}::jsonb, '{}'::jsonb, ${valid.dados.respostaAId}
        )
        RETURNING id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                  resposta_a_id, editada_em, excluida, criado_em
      `;

      await db`
        UPDATE chat_canais
        SET ultima_msg_em = ${inserida.criado_em}, ultima_msg_preview = ${preview},
            ultima_msg_autor = ${autorNome}, atualizado_em = now()
        WHERE id = ${canalId}
      `;
      await db`
        INSERT INTO chat_leituras (canal_id, usuario_login, ultimo_lido_em, ultima_msg_id)
        VALUES (${canalId}, ${login}, ${inserida.criado_em}, ${msgId})
        ON CONFLICT (canal_id, usuario_login)
        DO UPDATE SET ultimo_lido_em = EXCLUDED.ultimo_lido_em, ultima_msg_id = EXCLUDED.ultima_msg_id
      `;

      let respostaResumo = null;
      if (valid.dados.respostaAId) {
        const [orig] = await db`
          SELECT id, autor_login, autor_nome, texto, anexos, excluida
          FROM chat_mensagens WHERE id = ${valid.dados.respostaAId} AND canal_id = ${canalId} LIMIT 1
        `;
        if (orig) {
          respostaResumo = {
            id: orig.id, autorLogin: orig.autor_login, autorNome: orig.autor_nome || orig.autor_login,
            preview: orig.excluida ? "Mensagem apagada" : resumirPreviewMensagem(orig.texto, orig.anexos),
            excluida: Boolean(orig.excluida),
          };
        }
      }

      const mensagem = serializarMensagem(inserida, { respostaResumo });
      const silenciados = [...info.membrosMap.entries()]
        .filter(([, m]) => Boolean(m?.silenciado))
        .map(([lg]) => lg);
      publicarEvento(calcularDestinatariosCanal(info.canal, info.membrosSet, equipe), {
        tipo: "mensagem", canalId, canalTipo: info.canal.tipo,
        canalNome: info.canal.tipo === "dm" ? autorNome : info.canal.nome,
        silenciados, mensagem,
      });

      const alvosSino = new Set();
      if (info.canal.tipo === "dm") {
        const outro = String(info.canal.dm_chave || "").split("|").map(normLoginChat).find(lg => lg && lg !== login);
        if (outro) alvosSino.add(outro);
      }
      for (const mLogin of valid.dados.mencoes) {
        const lg = normLoginChat(mLogin);
        if (lg && lg !== login) alvosSino.add(lg);
      }
      for (const alvo of alvosSino) {
        if (info.membrosMap.get(alvo)?.silenciado) continue;
        const titulo = info.canal.tipo === "dm"
          ? `Nova mensagem de ${autorNome}`
          : `${autorNome} mencionou você em #${info.canal.nome}`;
        await publicarAviso({
          titulo, texto: preview || "Enviou um anexo no chat interno.",
          publicoTipo: "pessoa", publicoAlvo: [alvo], exigePopup: false, origem: "chat",
          chaveOrigem: `chat:${canalId}:${alvo}`, acaoRotulo: "Abrir chat",
          acaoUrl: `/app#chat:${encodeURIComponent(canalId)}`,
        }, { db, listarUsuarios, hojeFn, autor: { login, nome: autorNome } }).catch(() => {});
      }

      return ok(res, { ok: true, mensagem });
    },

    editar: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const id = String(b.id || "").trim();
      if (!idMsgValido(id)) return erro(res, 400, "id_invalido", "Mensagem inválida.");

      const [atual] = await db`
        SELECT id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
               resposta_a_id, editada_em, excluida, criado_em
        FROM chat_mensagens WHERE id = ${id} LIMIT 1
      `;
      if (!atual) return erro(res, 404, "nao_encontrado", "Mensagem não encontrada.");
      if (!podeEditarMensagem(atual, u)) return negado(res, "Você só pode editar suas próprias mensagens.");

      const texto = String(b.texto ?? "").replace(/\r\n?/g, "\n").trim().slice(0, 4000);
      if (!texto && !(Array.isArray(atual.anexos) && atual.anexos.length)) {
        return erro(res, 400, "mensagem_vazia", "A mensagem não pode ficar vazia.");
      }

      const [editada] = await db`
        UPDATE chat_mensagens SET texto = ${texto}, editada_em = now() WHERE id = ${id}
        RETURNING id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                  resposta_a_id, editada_em, excluida, criado_em
      `;
      const info = await carregarCanalComMembros(atual.canal_id);
      const equipe = await carregarEquipe();
      const mensagem = serializarMensagem(editada);
      if (info) {
        publicarEvento(calcularDestinatariosCanal(info.canal, info.membrosSet, equipe), {
          tipo: "mensagem_editada", canalId: atual.canal_id, mensagem,
        });
      }
      return ok(res, { ok: true, mensagem });
    },

    excluir: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const id = String(b.id || "").trim();
      if (!idMsgValido(id)) return erro(res, 400, "id_invalido", "Mensagem inválida.");

      const [atual] = await db`SELECT id, canal_id, autor_login, excluida FROM chat_mensagens WHERE id = ${id} LIMIT 1`;
      if (!atual) return erro(res, 404, "nao_encontrado", "Mensagem não encontrada.");
      if (!podeExcluirMensagem(atual, u)) return negado(res, "Sem permissão para excluir esta mensagem.");

      await db`UPDATE chat_mensagens SET excluida = true, texto = '', anexos = '[]'::jsonb, reacoes = '{}'::jsonb WHERE id = ${id}`;
      const info = await carregarCanalComMembros(atual.canal_id);
      const equipe = await carregarEquipe();
      if (info) {
        publicarEvento(calcularDestinatariosCanal(info.canal, info.membrosSet, equipe), {
          tipo: "mensagem_excluida", canalId: atual.canal_id, id,
        });
      }
      return ok(res, { ok: true, id, canalId: atual.canal_id });
    },

    reagir: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const id = String(b.id || "").trim();
      const emoji = String(b.emoji || "").trim();
      if (!idMsgValido(id)) return erro(res, 400, "id_invalido", "Mensagem inválida.");

      const [atual] = await db`SELECT id, canal_id, reacoes, excluida FROM chat_mensagens WHERE id = ${id} LIMIT 1`;
      if (!atual || atual.excluida) return erro(res, 404, "nao_encontrado", "Mensagem não encontrada.");

      const info = await carregarCanalComMembros(atual.canal_id);
      if (!info || !podeAcessarCanal(info.canal, u, info.membrosSet)) return negado(res, "Sem acesso a este canal.");

      const r = alternarReacao(atual.reacoes, emoji, { login: normLoginChat(u.login), nome: u.nome || u.login });
      if (!r.ok) return erro(res, 400, r.code || "emoji_invalido", r.msg || "Emoji inválido.");

      await db`UPDATE chat_mensagens SET reacoes = ${JSON.stringify(r.reacoes)}::jsonb WHERE id = ${id}`;
      const equipe = await carregarEquipe();
      publicarEvento(calcularDestinatariosCanal(info.canal, info.membrosSet, equipe), {
        tipo: "mensagem_reacao", canalId: atual.canal_id, id, reacoes: r.reacoes,
      });
      return ok(res, { ok: true, id, reacoes: r.reacoes, ativo: r.ativo });
    },

    ler: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      const ultimaMsgId = String(b.ultimaMsgId || "").trim().slice(0, 60);
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info || !podeAcessarCanal(info.canal, u, info.membrosSet)) return negado(res, "Sem acesso a este canal.");

      const login = normLoginChat(u.login);
      await db`
        INSERT INTO chat_leituras (canal_id, usuario_login, ultimo_lido_em, ultima_msg_id)
        VALUES (${canalId}, ${login}, now(), ${ultimaMsgId})
        ON CONFLICT (canal_id, usuario_login)
        DO UPDATE SET ultimo_lido_em = now(), ultima_msg_id = EXCLUDED.ultima_msg_id
      `;
      await desativarAviso(`chat:${canalId}:${login}`, { db }).catch(() => {});
      await desativarAviso(`chamar:${canalId}:${login}`, { db }).catch(() => {});
      limparChamadosPendentes(login, { canalId });
      publicarEvento([login], { tipo: "lido", canalId });
      publicarEvento([login], { tipo: "chamar_encerrado", canalId });
      return ok(res, { ok: true, canalId });
    },

    digitando: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");
      const info = await carregarCanalComMembros(canalId);
      if (!info || !podeEnviarNoCanal(info.canal, u, info.membrosSet)) return ok(res, { ok: false });

      const login = normLoginChat(u.login);
      const equipe = await carregarEquipe();
      const dests = calcularDestinatariosCanal(info.canal, info.membrosSet, equipe);
      publicarEvento(dests === null ? null : dests.filter(lg => lg !== login), {
        tipo: "digitando", canalId, login, nome: u.nome || u.login,
      });
      return ok(res, { ok: true });
    },
  };
}

export const rotas = criarRotasChat();
