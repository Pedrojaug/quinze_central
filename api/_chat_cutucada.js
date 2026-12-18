// Backend do recurso "Chamar atenção" (alerta urgente em tempo real via SSE + registro na DM e no Sininho).
import { novoId } from "./_mdados.js";
import { corpo, exigirMetodo, erro, ok } from "./_http.js";
import { normLoginChat, chaveDm, idCanalValido, serializarMensagem } from "./_chat_regras.js";

export const COOLDOWN_CHAMAR_MS = 30000;
export const TTL_CHAMADO_PENDENTE_MS = 60000;
export const MAX_MOTIVO_CHAMAR = 140;
export const PREFIXO_CHAMAR_MSG = "👋 Chamou atenção";

const cooldownGlobal = new Map();
const pendentesGlobal = new Map(); // Map<alvoLogin, Array<chamado>>

export function registrarChamadoPendente(mapa, alvoLogin, chamado, agoraMs = Date.now(), ttlMs = TTL_CHAMADO_PENDENTE_MS) {
  const lg = normLoginChat(alvoLogin);
  if (!lg || !chamado) return;
  const atuais = (mapa.get(lg) || []).filter(c => c && c.expiraEm > agoraMs && c.deLogin !== chamado.deLogin);
  atuais.push({ ...chamado, expiraEm: agoraMs + ttlMs });
  mapa.set(lg, atuais);
}

export function obterChamadosPendentes(alvoLogin, { mapa = pendentesGlobal, agoraMs = Date.now() } = {}) {
  const lg = normLoginChat(alvoLogin);
  if (!lg) return [];
  const lista = mapa.get(lg);
  if (!lista || !lista.length) return [];
  const validos = lista.filter(c => c && c.expiraEm > agoraMs);
  if (validos.length) mapa.set(lg, validos);
  else mapa.delete(lg);
  return validos.map(({ expiraEm, ...pub }) => pub);
}

export function limparChamadosPendentes(alvoLogin, { mapa = pendentesGlobal, deLogin = "", canalId = "", id = "" } = {}) {
  const lg = normLoginChat(alvoLogin);
  if (!lg) return;
  const lista = mapa.get(lg);
  if (!lista || !lista.length) return;
  const de = normLoginChat(deLogin);
  const cid = String(canalId || "").trim();
  const cidId = String(id || "").trim();
  const restantes = lista.filter(c => {
    if (cidId && c.id === cidId) return false;
    if (de && c.deLogin === de) return false;
    if (cid && c.canalId === cid) return false;
    return !(!cidId && !de && !cid);
  });
  if (restantes.length) mapa.set(lg, restantes);
  else mapa.delete(lg);
}

export function limparMotivoChamar(raw) {
  return String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_MOTIVO_CHAMAR);
}

export function montarTextoChamar(motivo = "") {
  const m = limparMotivoChamar(motivo);
  return m ? `${PREFIXO_CHAMAR_MSG}: ${m}` : `${PREFIXO_CHAMAR_MSG}!`;
}

export function verificarCooldownChamar(mapa, deLogin, paraLogin, agoraMs = Date.now(), cooldownMs = COOLDOWN_CHAMAR_MS) {
  const chave = `${normLoginChat(deLogin)}->${normLoginChat(paraLogin)}`;
  const ult = Number(mapa.get(chave) || 0);
  const diff = agoraMs - ult;
  if (ult > 0 && diff >= 0 && diff < cooldownMs) {
    return {
      ok: false,
      restanteMs: cooldownMs - diff,
      restanteSeg: Math.max(1, Math.ceil((cooldownMs - diff) / 1000)),
    };
  }
  mapa.set(chave, agoraMs);
  // Limpeza leve de entradas antigas para não crescer em memória
  if (mapa.size > 400) {
    for (const [k, ts] of mapa.entries()) {
      if (agoraMs - ts > cooldownMs * 4) mapa.delete(k);
    }
  }
  return { ok: true, restanteMs: 0, restanteSeg: 0 };
}

export function criarRotasCutucadaChat({
  db,
  carregarEquipe,
  publicarEvento,
  obterOnline,
  publicarAviso,
  desativarAviso,
  listarUsuarios,
  hojeFn,
  cooldownMap = cooldownGlobal,
  pendentesMap = pendentesGlobal,
  agoraMsFn = () => Date.now(),
}) {
  async function garantirDm(meuLogin, meuNome, alvo) {
    const chave = chaveDm(meuLogin, alvo.login);
    const existentes = await db`
      SELECT id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
             privado, arquivado, excluido, criado_por_login, criado_por_nome,
             ultima_msg_em, ultima_msg_preview, ultima_msg_autor
      FROM chat_canais
      WHERE dm_chave = ${chave} AND NOT excluido
      LIMIT 1
    `;
    let canal = existentes?.[0];
    if (!canal) {
      const id = `dm-${novoId()}`;
      const [criado] = await db`
        INSERT INTO chat_canais (id, tipo, nome, descricao, dm_chave, privado, criado_por_login, criado_por_nome)
        VALUES (${id}, 'dm', ${alvo.nome}, '', ${chave}, true, ${meuLogin}, ${meuNome})
        ON CONFLICT (dm_chave) WHERE dm_chave IS NOT NULL AND NOT excluido
        DO UPDATE SET atualizado_em = now()
        RETURNING id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
                  privado, arquivado, excluido, criado_por_login, criado_por_nome,
                  ultima_msg_em, ultima_msg_preview, ultima_msg_autor
      `;
      canal = criado;
    }
    for (const lg of [meuLogin, alvo.login]) {
      await db`
        INSERT INTO chat_membros (canal_id, usuario_login, papel, adicionado_por)
        VALUES (${canal.id}, ${lg}, 'membro', ${meuLogin})
        ON CONFLICT (canal_id, usuario_login) DO NOTHING
      `;
    }
    return canal;
  }

  return {
    // Envia um alerta urgente ("Chamar atenção") para outro colaborador
    chamar: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const meuLogin = normLoginChat(u.login);
      const alvoLogin = normLoginChat(b.login);
      if (!alvoLogin || alvoLogin === meuLogin) {
        return erro(res, 400, "alvo_invalido", "Escolha outra pessoa da equipe para chamar atenção.");
      }

      const equipe = await carregarEquipe();
      const alvo = equipe.find(p => p.login === alvoLogin);
      if (!alvo) {
        return erro(res, 404, "usuario_nao_encontrado", "Colaborador não encontrado ou inativo.");
      }
      const euEquipe = equipe.find(p => p.login === meuLogin);
      const meuNome = euEquipe?.nome || u.nome || u.login;
      const meuAvatar = euEquipe?.avatar || u.avatar || null;

      const cd = verificarCooldownChamar(cooldownMap, meuLogin, alvoLogin, agoraMsFn());
      if (!cd.ok) {
        return erro(
          res,
          429,
          "cooldown",
          `Aguarde ${cd.restanteSeg}s para chamar a atenção de ${alvo.nome} novamente.`,
          { restanteSeg: cd.restanteSeg }
        );
      }

      const motivo = limparMotivoChamar(b.motivo);
      const textoMsg = montarTextoChamar(motivo);
      const canal = await garantirDm(meuLogin, meuNome, alvo);
      const msgId = `cm-${novoId()}`;

      const [inserida] = await db`
        INSERT INTO chat_mensagens (id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes, resposta_a_id)
        VALUES (
          ${msgId}, ${canal.id}, ${meuLogin}, ${meuNome},
          ${textoMsg}, ${JSON.stringify([alvoLogin])}::jsonb,
          '[]'::jsonb, '{}'::jsonb, ${null}
        )
        RETURNING id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
                  resposta_a_id, editada_em, excluida, criado_em
      `;

      await db`
        UPDATE chat_canais
        SET ultima_msg_em = ${inserida.criado_em}, ultima_msg_preview = ${textoMsg},
            ultima_msg_autor = ${meuNome}, atualizado_em = now()
        WHERE id = ${canal.id}
      `;
      await db`
        INSERT INTO chat_leituras (canal_id, usuario_login, ultimo_lido_em, ultima_msg_id)
        VALUES (${canal.id}, ${meuLogin}, ${inserida.criado_em}, ${msgId})
        ON CONFLICT (canal_id, usuario_login)
        DO UPDATE SET ultimo_lido_em = EXCLUDED.ultimo_lido_em, ultima_msg_id = EXCLUDED.ultima_msg_id
      `;

      const mensagem = serializarMensagem(inserida);
      const onlineLista = typeof obterOnline === "function" ? obterOnline() : [];
      const alvoOnline = Array.isArray(onlineLista) && onlineLista.includes(alvoLogin);
      const chamadoId = `ch-${novoId()}`;

      // Atualiza timeline da DM para ambos
      publicarEvento([meuLogin, alvoLogin], {
        tipo: "mensagem",
        canalId: canal.id,
        canalTipo: "dm",
        canalNome: meuNome,
        silenciados: [],
        ehChamado: true,
        mensagem,
      });

      // Dispara alerta de destaque imediato para o destinatário via SSE e mantém na fila de entrega (60s)
      const payloadChamado = {
        tipo: "chamar_atencao",
        id: chamadoId,
        canalId: canal.id,
        deLogin: meuLogin,
        deNome: meuNome,
        deAvatar: meuAvatar,
        motivo,
        criadoEm: inserida.criado_em || new Date().toISOString(),
      };
      registrarChamadoPendente(pendentesMap, alvoLogin, payloadChamado, agoraMsFn());
      const entregues = publicarEvento([alvoLogin], payloadChamado);

      // Registra no Sininho para não se perder caso a pessoa esteja offline ou longe da tela
      await publicarAviso({
        titulo: `👋 ${meuNome} chamou sua atenção`,
        texto: motivo || "Abra o chat para responder agora.",
        publicoTipo: "pessoa",
        publicoAlvo: [alvoLogin],
        exigePopup: false,
        origem: "chat",
        chaveOrigem: `chamar:${canal.id}:${alvoLogin}`,
        acaoRotulo: "Abrir chat",
        acaoUrl: `/app#chat:${encodeURIComponent(canal.id)}`,
      }, { db, listarUsuarios, hojeFn, autor: { login: meuLogin, nome: meuNome } }).catch(() => {});

      return ok(res, {
        ok: true,
        id: chamadoId,
        canalId: canal.id,
        alvoLogin,
        alvoNome: alvo.nome,
        alvoOnline: alvoOnline || entregues > 0,
        entregues,
        cooldownSeg: Math.round(COOLDOWN_CHAMAR_MS / 1000),
        mensagem,
      });
    },

    // Confirmação rápida ("👍 Já vi / Estou indo") enviada de volta para quem chamou atenção
    "chamar.responder": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const meuLogin = normLoginChat(u.login);
      const deLogin = normLoginChat(b.deLogin);
      const canalId = String(b.canalId || "").trim();
      if (!deLogin || deLogin === meuLogin) {
        return erro(res, 400, "alvo_invalido", "Destinatário inválido.");
      }

      const equipe = await carregarEquipe();
      const euEquipe = equipe.find(p => p.login === meuLogin);
      const meuNome = euEquipe?.nome || u.nome || u.login;
      const meuAvatar = euEquipe?.avatar || u.avatar || null;
      const resposta = limparMotivoChamar(b.resposta) || "Já vi! Estou indo.";

      if (idCanalValido(canalId)) {
        await desativarAviso(`chamar:${canalId}:${meuLogin}`, { db }).catch(() => {});
      }
      limparChamadosPendentes(meuLogin, { mapa: pendentesMap, deLogin, canalId, id: String(b.id || "") });
      publicarEvento([meuLogin], { tipo: "chamar_encerrado", deLogin, canalId: idCanalValido(canalId) ? canalId : "", id: String(b.id || "") });

      publicarEvento([deLogin], {
        tipo: "chamar_confirmado",
        canalId: idCanalValido(canalId) ? canalId : "",
        porLogin: meuLogin,
        porNome: meuNome,
        porAvatar: meuAvatar,
        resposta,
        confirmadoEm: new Date().toISOString(),
      });

      return ok(res, { ok: true });
    },

    // Dispensa/encerra o alerta de Chamar atenção em todas as abas abertas do destinatário
    "chamar.dispensar": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const meuLogin = normLoginChat(u.login);
      const deLogin = normLoginChat(b.deLogin);
      const canalId = String(b.canalId || "").trim();
      const id = String(b.id || "").trim();

      if (idCanalValido(canalId)) {
        await desativarAviso(`chamar:${canalId}:${meuLogin}`, { db }).catch(() => {});
      }
      limparChamadosPendentes(meuLogin, { mapa: pendentesMap, deLogin, canalId, id });
      publicarEvento([meuLogin], { tipo: "chamar_encerrado", deLogin, canalId: idCanalValido(canalId) ? canalId : "", id });
      return ok(res, { ok: true });
    },
  };
}
