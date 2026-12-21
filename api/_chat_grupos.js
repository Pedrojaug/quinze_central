// Rotas de gerenciamento de canais, DMs, grupos personalizados, membros e silenciamento do Chat Interno.
import { novoId } from "./_mdados.js";
import { corpo, exigirMetodo, erro, negado, ok } from "./_http.js";
import {
  GRUPOS_CARGO,
  normLoginChat,
  idCanalValido,
  chaveDm,
  podeAcessarCanal,
  podeGerenciarGrupo,
  validarGrupoInput,
  serializarCanal,
} from "./_chat_regras.js";

export function criarRotasGruposChat({
  db,
  carregarEquipe,
  carregarCanalComMembros,
  calcularDestinatariosCanal,
  publicarEvento,
  obterOnline,
}) {
  return {
    // Abre ou cria chat individual (1:1) sem duplicação
    dm: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const meuLogin = normLoginChat(u.login);
      const alvoLogin = normLoginChat(b.login);
      const chave = chaveDm(meuLogin, alvoLogin);
      if (!chave) return erro(res, 400, "dm_invalida", "Escolha outra pessoa válida para conversar.");

      const equipe = await carregarEquipe();
      const alvo = equipe.find(p => p.login === alvoLogin);
      if (!alvo) return erro(res, 404, "usuario_nao_encontrado", "Usuário não encontrado ou inativo.");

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
          VALUES (${id}, 'dm', ${alvo.nome}, '', ${chave}, true, ${meuLogin}, ${u.nome || u.login})
          ON CONFLICT (dm_chave) WHERE dm_chave IS NOT NULL AND NOT excluido
          DO UPDATE SET atualizado_em = now()
          RETURNING id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
                    privado, arquivado, excluido, criado_por_login, criado_por_nome,
                    ultima_msg_em, ultima_msg_preview, ultima_msg_autor
        `;
        canal = criado;
      }

      for (const lg of [meuLogin, alvoLogin]) {
        await db`
          INSERT INTO chat_membros (canal_id, usuario_login, papel, adicionado_por)
          VALUES (${canal.id}, ${lg}, 'membro', ${meuLogin})
          ON CONFLICT (canal_id, usuario_login) DO NOTHING
        `;
      }

      publicarEvento([meuLogin, alvoLogin], { tipo: "canal_atualizado", canalId: canal.id });
      return ok(res, {
        ok: true,
        canal: {
          ...serializarCanal(canal, { outroUsuario: alvo }),
          outroAvatar: alvo.avatar || null,
        },
      });
    },

    // Criar grupo personalizado
    "grupo.criar": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const valid = validarGrupoInput(b, { exigirNome: true });
      if (!valid.ok) return erro(res, 400, valid.code, valid.erro, { campo: valid.campo });

      const meuLogin = normLoginChat(u.login);
      const equipe = await carregarEquipe();
      const validos = new Set(equipe.map(p => p.login));
      const membros = [...new Set([meuLogin, ...valid.dados.membros.filter(lg => validos.has(lg))])];

      const id = `grp-${novoId()}`;
      const [canal] = await db`
        INSERT INTO chat_canais (id, tipo, nome, descricao, privado, criado_por_login, criado_por_nome)
        VALUES (${id}, 'grupo', ${valid.dados.nome}, ${valid.dados.descricao}, true, ${meuLogin}, ${u.nome || u.login})
        RETURNING id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
                  privado, arquivado, excluido, criado_por_login, criado_por_nome,
                  ultima_msg_em, ultima_msg_preview, ultima_msg_autor
      `;

      for (const lg of membros) {
        const papel = lg === meuLogin ? "admin" : "membro";
        await db`
          INSERT INTO chat_membros (canal_id, usuario_login, papel, adicionado_por)
          VALUES (${id}, ${lg}, ${papel}, ${meuLogin})
          ON CONFLICT (canal_id, usuario_login) DO NOTHING
        `;
      }

      const dests = calcularDestinatariosCanal(canal, new Set(membros), equipe);
      publicarEvento(dests, { tipo: "canal_atualizado", canalId: id });
      return ok(res, { ok: true, canal: serializarCanal(canal, { totalMembros: membros.length }) });
    },

    // Editar nome/descrição de grupo personalizado
    "grupo.editar": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Grupo inválido.");
      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Grupo não encontrado.");

      const papel = info.membrosMap.get(normLoginChat(u.login))?.papel || "";
      if (!podeAcessarCanal(info.canal, u, info.membrosSet) || !podeGerenciarGrupo(info.canal, u, papel)) {
        return negado(res, "Apenas criador ou admin podem editar este grupo.");
      }
      const valid = validarGrupoInput(b, { exigirNome: true });
      if (!valid.ok) return erro(res, 400, valid.code, valid.erro, { campo: valid.campo });

      const [atualizado] = await db`
        UPDATE chat_canais
        SET nome = ${valid.dados.nome}, descricao = ${valid.dados.descricao}, atualizado_em = now()
        WHERE id = ${canalId}
        RETURNING id, tipo, nome, descricao, equipe_slug, cliente_id, dm_chave,
                  privado, arquivado, excluido, criado_por_login, criado_por_nome,
                  ultima_msg_em, ultima_msg_preview, ultima_msg_autor
      `;
      const equipe = await carregarEquipe();
      publicarEvento(calcularDestinatariosCanal(atualizado, info.membrosSet, equipe), { tipo: "canal_atualizado", canalId });
      return ok(res, { ok: true, canal: serializarCanal(atualizado) });
    },

    // Excluir grupo personalizado (soft delete)
    "grupo.excluir": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Grupo inválido.");
      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Grupo não encontrado.");

      const papel = info.membrosMap.get(normLoginChat(u.login))?.papel || "";
      if (!podeAcessarCanal(info.canal, u, info.membrosSet) || !podeGerenciarGrupo(info.canal, u, papel)) {
        return negado(res, "Sem permissão para excluir este grupo.");
      }

      await db`UPDATE chat_canais SET excluido = true, atualizado_em = now() WHERE id = ${canalId}`;
      const equipe = await carregarEquipe();
      publicarEvento(calcularDestinatariosCanal(info.canal, info.membrosSet, equipe), { tipo: "canal_excluido", canalId });
      return ok(res, { ok: true, canalId });
    },

    // Listar membros (GET) ou adicionar/remover/sair (POST)
    "grupo.membros": async (u, req, res) => {
      const login = normLoginChat(u.login);
      if (req.method === "GET") {
        const canalId = String(req.query?.canalId || "").trim();
        if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");
        const info = await carregarCanalComMembros(canalId);
        if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
        if (!podeAcessarCanal(info.canal, u, info.membrosSet)) return negado(res, "Sem acesso a este canal.");

        const equipe = await carregarEquipe();
        const onlineSet = new Set(obterOnline());
        const defCargo = GRUPOS_CARGO.find(g => g.slug === info.canal.equipe_slug || g.id === info.canal.id);

        const membros = equipe
          .filter(p => {
            if (info.canal.tipo === "geral" || info.canal.tipo === "cliente") return true;
            if (info.canal.tipo === "dm") {
              return String(info.canal.dm_chave || "").split("|").map(normLoginChat).includes(p.login);
            }
            if (info.canal.tipo === "equipe") {
              return Boolean(
                defCargo?.perfis.includes(p.funcao) ||
                ["mestre", "gestao", "coordenador"].includes(p.funcao) ||
                info.membrosSet.has(p.login)
              );
            }
            if (info.canal.tipo === "grupo") {
              return info.membrosSet.has(p.login);
            }
            return false;
          })
          .map(p => ({
            ...p,
            papel: info.membrosMap.get(p.login)?.papel || (info.canal.tipo === "equipe" && ["mestre", "gestao", "coordenador"].includes(p.funcao) ? "supervisao" : "membro"),
            direto: info.membrosSet.has(p.login),
            online: onlineSet.has(p.login),
          }));

        const meuPapel = info.membrosMap.get(login)?.papel || "";
        return ok(res, {
          canalId,
          tipo: info.canal.tipo,
          podeGerenciar: podeGerenciarGrupo(info.canal, u, meuPapel),
          membros,
        });
      }

      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      const acao = String(b.acao || "").trim().toLowerCase();
      const alvoLogin = normLoginChat(b.login);
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Grupo inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Grupo não encontrado.");
      if (info.canal.tipo !== "grupo") {
        return erro(res, 400, "tipo_nao_editavel", "Apenas grupos personalizados permitem alterar membros.");
      }

      const equipe = await carregarEquipe();
      const destAntes = calcularDestinatariosCanal(info.canal, info.membrosSet, equipe);

      if (acao === "sair") {
        await db`DELETE FROM chat_membros WHERE canal_id = ${canalId} AND usuario_login = ${login}`;
        publicarEvento([...new Set([...(destAntes || []), login])], { tipo: "canal_atualizado", canalId });
        return ok(res, { ok: true });
      }

      const meuPapel = info.membrosMap.get(login)?.papel || "";
      if (!podeAcessarCanal(info.canal, u, info.membrosSet) || !podeGerenciarGrupo(info.canal, u, meuPapel)) {
        return negado(res, "Sem permissão para gerenciar membros deste grupo.");
      }

      if (acao === "adicionar") {
        if (!equipe.some(p => p.login === alvoLogin)) {
          return erro(res, 404, "usuario_nao_encontrado", "Pessoa não encontrada na equipe ativa.");
        }
        await db`
          INSERT INTO chat_membros (canal_id, usuario_login, papel, adicionado_por)
          VALUES (${canalId}, ${alvoLogin}, 'membro', ${login})
          ON CONFLICT (canal_id, usuario_login) DO NOTHING
        `;
        publicarEvento([...new Set([...(destAntes || []), alvoLogin])], { tipo: "canal_atualizado", canalId });
        return ok(res, { ok: true });
      }

      if (acao === "remover") {
        if (!alvoLogin) return erro(res, 400, "login_obrigatorio", "Informe a pessoa para remover.");
        await db`DELETE FROM chat_membros WHERE canal_id = ${canalId} AND usuario_login = ${alvoLogin}`;
        publicarEvento([...new Set([...(destAntes || []), alvoLogin])], { tipo: "canal_atualizado", canalId });
        return ok(res, { ok: true });
      }

      return erro(res, 400, "acao_invalida", "Ação inválida (use adicionar, remover ou sair).");
    },

    // Silenciar/dessilenciar notificações de um canal
    silenciar: async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");
      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
      if (!podeAcessarCanal(info.canal, u, info.membrosSet)) return negado(res, "Sem acesso a este canal.");

      const login = normLoginChat(u.login);
      const silenciado = Boolean(b.silenciado);
      await db`
        INSERT INTO chat_membros (canal_id, usuario_login, papel, silenciado, adicionado_por)
        VALUES (${canalId}, ${login}, 'membro', ${silenciado}, ${login})
        ON CONFLICT (canal_id, usuario_login) DO UPDATE SET silenciado = EXCLUDED.silenciado
      `;
      return ok(res, { ok: true, canalId, silenciado });
    },
  };
}
