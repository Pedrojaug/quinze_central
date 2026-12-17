// Upload/download seguro de anexos (imagens, vídeos, docs e áudios) e busca full-text (PT-BR) do Chat Interno.
import { novoId } from "./_mdados.js";
import { guardar, enviar, nomeSeguro, tokenEnvioDireto } from "./_arquivos.js";
import { corpo, exigirMetodo, erro, negado, ok } from "./_http.js";
import {
  idCanalValido,
  normLoginChat,
  podeAcessarCanal,
  podeEnviarNoCanal,
  validarUploadAnexoChat,
  serializarMensagem,
} from "./_chat_regras.js";

const MAX_BASE64_RAW_BYTES = 5 * 1024 * 1024;

export function montarChaveAnexoChat(login, canalId, nome, aid = novoId()) {
  const lgSeg = nomeSeguro(normLoginChat(login)).toLowerCase() || "usr";
  const canalSeg = nomeSeguro(canalId).toLowerCase() || "canal";
  const arqSeg = nomeSeguro(nome || "arquivo");
  return `chat/${lgSeg}/${canalSeg}/${aid}-${arqSeg}`;
}

export function chavePertenceAoCanal(chave, canalId) {
  const c = String(chave || "");
  const canalSeg = nomeSeguro(canalId).toLowerCase();
  if (!c.startsWith("chat/") || c.includes("..") || !canalSeg) return false;
  const partes = c.split("/");
  return partes.length === 4 && partes[0] === "chat" && partes[2] === canalSeg && Boolean(partes[3]);
}

export function criarRotasMidiaBuscaChat({
  db,
  carregarCanalComMembros,
  guardarArquivo = guardar,
  enviarArquivo = enviar,
  gerarTokenDireto = tokenEnvioDireto,
  listarCanaisAcessiveis,
}) {
  return {
    // Prepara envio direto via PUT /__blob/ para arquivos maiores (vídeos até 15 MB, imagens/PDFs até 10 MB)
    "anexo.preparar": async (u, req, res) => {
      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
      if (!podeEnviarNoCanal(info.canal, u, info.membrosSet)) {
        return negado(res, "Sem permissão para enviar arquivos neste canal.");
      }

      const valid = validarUploadAnexoChat({
        nome: b.nome,
        mime: b.tipo || b.mime,
        tamanho: Number(b.tamanho) || 0,
        categoriaHint: b.categoria || "",
      });
      if (!valid.ok) return erro(res, 400, valid.code, valid.erro);

      const aid = `ca-${novoId()}`;
      const nomeBase = String(b.nome || `anexo.${valid.ext}`).trim().slice(0, 140);
      const nomeComExt = /\.[a-z0-9]{1,5}$/i.test(nomeBase) ? nomeBase : `${nomeBase}.${valid.ext}`;
      const chave = montarChaveAnexoChat(u.login, canalId, nomeComExt, aid);
      const tok = await gerarTokenDireto(chave, {
        tipos: [valid.tipo],
        maxBytes: 15 * 1024 * 1024,
      });

      return ok(res, {
        ok: true,
        anexo: {
          id: aid,
          chave,
          nome: nomeComExt,
          tipo: valid.tipo,
          categoria: valid.categoria,
          tamanho: Number(b.tamanho) || 0,
          duracaoSeg: b.duracaoSeg != null && Number.isFinite(Number(b.duracaoSeg))
            ? Math.max(0, Math.round(Number(b.duracaoSeg)))
            : null,
        },
        upload: tok,
      });
    },

    // Upload direto via base64 (áudios de voz, prints colados com Ctrl+V e arquivos até 5 MB) ou download autenticado (GET)
    anexo: async (u, req, res) => {
      if (req.method === "GET") {
        const canalId = String(req.query?.canalId || "").trim();
        const chave = String(req.query?.chave || "").trim();
        const nome = String(req.query?.nome || chave.split("/").pop() || "arquivo").trim();
        const inline = req.query?.inline !== "0";

        if (!idCanalValido(canalId) || !chavePertenceAoCanal(chave, canalId)) {
          return erro(res, 400, "anexo_invalido", "Referência de anexo inválida.");
        }
        const info = await carregarCanalComMembros(canalId);
        if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
        if (!podeAcessarCanal(info.canal, u, info.membrosSet)) {
          return negado(res, "Sem acesso a este canal.");
        }
        return enviarArquivo(res, chave, nome, inline, { req, cacheavel: true });
      }

      if (!exigirMetodo(req, res, "POST")) return;
      const b = corpo(req);
      const canalId = String(b.canalId || "").trim();
      if (!idCanalValido(canalId)) return erro(res, 400, "canal_invalido", "Canal inválido.");

      const info = await carregarCanalComMembros(canalId);
      if (!info) return erro(res, 404, "nao_encontrado", "Canal não encontrado.");
      if (!podeEnviarNoCanal(info.canal, u, info.membrosSet)) {
        return negado(res, "Sem permissão para enviar arquivos neste canal.");
      }

      const dadosB64 = String(b.dados || b.base64 || "");
      if (!dadosB64) return erro(res, 400, "arquivo_vazio", "Conteúdo do arquivo não informado.");
      const buf = Buffer.from(dadosB64.replace(/^data:[^,]*,/, ""), "base64");
      if (!buf.length) return erro(res, 400, "arquivo_vazio", "Arquivo vazio.");
      if (buf.length > MAX_BASE64_RAW_BYTES) {
        return erro(res, 400, "arquivo_grande", "Use o envio direto para arquivos acima de 5 MB.");
      }

      const valid = validarUploadAnexoChat({
        nome: b.nome,
        mime: b.tipo || b.mime,
        tamanho: buf.length,
        categoriaHint: b.categoria || "",
      });
      if (!valid.ok) return erro(res, 400, valid.code, valid.erro);

      const aid = `ca-${novoId()}`;
      const nomeBase = String(b.nome || `anexo.${valid.ext}`).trim().slice(0, 140);
      const nomeComExt = /\.[a-z0-9]{1,5}$/i.test(nomeBase) ? nomeBase : `${nomeBase}.${valid.ext}`;
      const chave = montarChaveAnexoChat(u.login, canalId, nomeComExt, aid);
      await guardarArquivo(chave, buf, nomeComExt, valid.tipo);

      return ok(res, {
        ok: true,
        anexo: {
          id: aid,
          chave,
          nome: nomeComExt,
          tipo: valid.tipo,
          categoria: valid.categoria,
          tamanho: buf.length,
          duracaoSeg: b.duracaoSeg != null && Number.isFinite(Number(b.duracaoSeg))
            ? Math.max(0, Math.round(Number(b.duracaoSeg)))
            : null,
        },
      });
    },

    // Busca full-text (português) + fallback ILIKE apenas nos canais acessíveis ao usuário
    buscar: async (u, req, res) => {
      if (!exigirMetodo(req, res, "GET")) return;
      const q = String(req.query?.q || "").trim().slice(0, 120);
      const canalFiltro = String(req.query?.canalId || "").trim();
      const limite = Math.min(50, Math.max(1, parseInt(req.query?.limite || "25", 10) || 25));

      if (q.length < 2) return ok(res, { itens: [], total: 0 });

      const acessiveis = await listarCanaisAcessiveis(u);
      const mapaCanais = new Map(acessiveis.map(c => [c.id, c]));
      let idsBusca = [...mapaCanais.keys()];
      if (canalFiltro) {
        if (!mapaCanais.has(canalFiltro)) return negado(res, "Sem acesso a este canal.");
        idsBusca = [canalFiltro];
      }
      if (!idsBusca.length) return ok(res, { itens: [], total: 0 });

      const padraoIlike = `%${q.replace(/[%_\\]/g, m => "\\" + m)}%`;
      const rows = await db`
        SELECT id, canal_id, autor_login, autor_nome, texto, mencoes, anexos, reacoes,
               resposta_a_id, editada_em, excluida, criado_em
        FROM chat_mensagens
        WHERE canal_id = ANY(${idsBusca}::text[])
          AND NOT excluida
          AND (
            to_tsvector('portuguese', texto) @@ plainto_tsquery('portuguese', ${q})
            OR texto ILIKE ${padraoIlike}
          )
        ORDER BY criado_em DESC, id DESC
        LIMIT ${limite}
      `;

      const itens = (rows || []).map(r => ({
        ...serializarMensagem(r),
        canalNome: mapaCanais.get(r.canal_id)?.nome || r.canal_id,
        canalTipo: mapaCanais.get(r.canal_id)?.tipo || "",
      }));
      return ok(res, { itens, total: itens.length });
    },
  };
}
