// 01 Atendimento > Briefings (Task #23): ficha fixa por cliente com histórico de versões e estruturação via IA.
// Tabelas SQL próprias (migrations/013_criar_briefings.sql): briefings_clientes e briefings_versoes.
import { sql } from "./_lib.js";
import { perfilDe } from "./_modules.js";
import { clientesCarteira, auditar } from "./_mdados.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import { perguntarJSON, iaDisponivel, ErroIA, MSG_IA } from "./_ia.js";
import {
  SECOES_BRIEFING,
  normalizarSecoes,
  calcularCompletudeBriefing,
  validarBriefingInput,
  resumirAlteracoesSecoes,
  normalizarSecoesIA,
} from "./_briefings_regras.js";

const PERFIS_EDICAO = new Set(["mestre", "gestao", "coordenador", "atendimento", "social"]);
export const podeEditarBriefing = u => PERFIS_EDICAO.has(perfilDe(u));

function ehErroTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?briefings_(clientes|versoes)["']? does not exist/i.test(String(e?.message || ""));
}

const SISTEMA_BRIEFING_IA = `Você organiza briefings de clientes de uma agência de comunicação (Quinze) nas 9 seções fixas abaixo.
Regras:
1. Distribua SOMENTE as informações presentes no texto enviado. Nunca invente fatos, marcas, metas ou datas.
2. Se alguma seção não tiver informação no texto, retorne string vazia "".
3. Escreva de forma clara, objetiva e pronta para uso pelo social media, atendimento e direção de arte.

Responda EXCLUSIVAMENTE em JSON válido com estas 9 chaves exatas:
{
  "negocio": "",
  "publico": "",
  "tom_voz": "",
  "objetivos": "",
  "identidade_visual": "",
  "referencias": "",
  "o_que_evitar": "",
  "datas": "",
  "aprendizados": ""
}`;

function serializarFicha(row) {
  if (!row) return null;
  const secoes = normalizarSecoes(row.secoes);
  return {
    clienteId: row.cliente_id,
    clienteNome: row.cliente_nome,
    secoes,
    versaoAtual: Number(row.versao_atual) || 1,
    completude: calcularCompletudeBriefing(secoes),
    atualizadoPorLogin: row.atualizado_por_login || "",
    atualizadoPorNome: row.atualizado_por_nome || "",
    criadoEm: row.criado_em || null,
    atualizadoEm: row.atualizado_em || null,
  };
}

// Helper interno reutilizável por Planejamento (#10) e Kanban (#9).
export async function obterBriefingCliente(clienteId, { db = sql } = {}) {
  const cid = String(clienteId || "").trim();
  if (!cid) return null;
  const rows = await db`
    SELECT cliente_id, cliente_nome, secoes, versao_atual,
           atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em
    FROM briefings_clientes
    WHERE cliente_id = ${cid}
    LIMIT 1
  `;
  return rows[0] ? serializarFicha(rows[0]) : null;
}

export function criarRotasBriefings({
  db = sql,
  listarClientes = clientesCarteira,
  registrarAuditoria = auditar,
  chamarIA = perguntarJSON,
  iaAtiva = iaDisponivel,
} = {}) {
  const comSessao = (metodo, fn) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    try {
      return await fn(u, req, res);
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "As Fichas de Briefing aguardam a aplicação da migration 013 no banco de dados.");
      }
      throw e;
    }
  };

  async function inicio(u, req, res) {
    const [clientes, fichas] = await Promise.all([
      listarClientes(),
      db`
        SELECT cliente_id, cliente_nome, secoes, versao_atual,
               atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em
        FROM briefings_clientes
      `,
    ]);

    const mapa = new Map((fichas || []).map(r => [r.cliente_id, serializarFicha(r)]));
    const lista = (clientes || []).map(cli => {
      const f = mapa.get(cli.id) || null;
      return {
        id: cli.id,
        nome: cli.nome,
        atendimento: cli.atendimento || "",
        social: cli.social || "",
        temFicha: !!f,
        versaoAtual: f ? f.versaoAtual : 0,
        completude: f ? f.completude : calcularCompletudeBriefing({}),
        atualizadoPorNome: f ? f.atualizadoPorNome : "",
        atualizadoEm: f ? f.atualizadoEm : null,
      };
    });

    return ok(res, {
      clientes: lista,
      secoes: SECOES_BRIEFING,
      podeEditar: podeEditarBriefing(u),
      ia: iaAtiva(),
    });
  }

  async function ler(u, req, res) {
    const clienteId = String(req.query?.clienteId || "").trim();
    if (!clienteId) {
      return erro(res, 400, "dados_invalidos", "Informe o cliente.", { campo: "clienteId" });
    }

    const [fichaRows, versoesRows, onbRows] = await Promise.all([
      db`
        SELECT cliente_id, cliente_nome, secoes, versao_atual,
               atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em
        FROM briefings_clientes
        WHERE cliente_id = ${clienteId}
        LIMIT 1
      `,
      db`
        SELECT id, versao, secoes, resumo_alteracao, criado_por_login, criado_por_nome, criado_em
        FROM briefings_versoes
        WHERE cliente_id = ${clienteId}
        ORDER BY versao DESC
        LIMIT 30
      `,
      db`
        SELECT id, data
        FROM docs
        WHERE parent = 'onboarding'
          AND NOT deleted
          AND data->'carteira'->'inserido'->>'id' = ${clienteId}
        LIMIT 1
      `.catch(() => []),
    ]);

    const onb = onbRows?.[0]?.data || null;
    const onboardingSugestao = onb ? {
      nome: onb.nome || "",
      clickupUrl: onb.links?.clickup || "",
      pastaUrl: onb.links?.pasta || "",
      obs: onb.ficha?.obs || onb.obs || "",
      segmento: onb.ficha?.segmento || "",
    } : null;

    return ok(res, {
      clienteId,
      ficha: fichaRows[0] ? serializarFicha(fichaRows[0]) : null,
      versoes: (versoesRows || []).map(v => ({
        id: v.id,
        versao: Number(v.versao) || 1,
        secoes: normalizarSecoes(v.secoes),
        resumoAlteracao: v.resumo_alteracao || "",
        criadoPorLogin: v.criado_por_login || "",
        criadoPorNome: v.criado_por_nome || "",
        criadoEm: v.criado_em || null,
      })),
      onboardingSugestao,
      secoes: SECOES_BRIEFING,
      podeEditar: podeEditarBriefing(u),
      ia: iaAtiva(),
    });
  }

  async function salvar(u, req, res) {
    if (!podeEditarBriefing(u)) {
      return negado(res, "Seu perfil tem acesso apenas de leitura às fichas de briefing.");
    }
    const v = validarBriefingInput(corpo(req));
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;
    const autor = quem(u);

    const atuais = await db`
      SELECT cliente_id, secoes, versao_atual
      FROM briefings_clientes
      WHERE cliente_id = ${d.clienteId}
      LIMIT 1
    `;
    const atual = atuais[0] || null;
    const proximaVersao = atual ? (Number(atual.versao_atual) || 1) + 1 : 1;
    const resumo = d.resumoAlteracao || resumirAlteracoesSecoes(atual?.secoes || {}, d.secoes);

    const [salva] = await db`
      INSERT INTO briefings_clientes (
        cliente_id, cliente_nome, secoes, versao_atual,
        atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em
      )
      VALUES (
        ${d.clienteId}, ${d.clienteNome}, ${JSON.stringify(d.secoes)}::jsonb, ${proximaVersao},
        ${autor.login}, ${autor.nome}, now(), now()
      )
      ON CONFLICT (cliente_id) DO UPDATE SET
        cliente_nome = EXCLUDED.cliente_nome,
        secoes = EXCLUDED.secoes,
        versao_atual = EXCLUDED.versao_atual,
        atualizado_por_login = EXCLUDED.atualizado_por_login,
        atualizado_por_nome = EXCLUDED.atualizado_por_nome,
        atualizado_em = now()
      RETURNING cliente_id, cliente_nome, secoes, versao_atual,
                atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em
    `;

    await db`
      INSERT INTO briefings_versoes (
        cliente_id, versao, secoes, resumo_alteracao, criado_por_login, criado_por_nome
      )
      VALUES (
        ${d.clienteId}, ${proximaVersao}, ${JSON.stringify(d.secoes)}::jsonb,
        ${resumo}, ${autor.login}, ${autor.nome}
      )
    `;

    await registrarAuditoria(u, "atendimento", "briefing.salvar", d.clienteId, {
      cliente: d.clienteNome,
      versao: proximaVersao,
      resumo,
    });

    return ok(res, {
      ficha: serializarFicha(salva),
      versao: proximaVersao,
      resumoAlteracao: resumo,
    });
  }

  async function estruturar(u, req, res) {
    if (!podeEditarBriefing(u)) {
      return negado(res, "Seu perfil tem acesso apenas de leitura às fichas de briefing.");
    }
    const b = corpo(req);
    const texto = String(b.texto || "").trim().slice(0, 15000);
    const clienteNome = String(b.clienteNome || "").trim().slice(0, 200);
    if (texto.length < 15) {
      return erro(res, 400, "dados_invalidos", "Cole o texto do briefing (pelo menos 15 caracteres) para organizar com IA.", { campo: "texto" });
    }
    try {
      const json = await chamarIA({
        sistema: SISTEMA_BRIEFING_IA,
        usuario: `${clienteNome ? `Cliente: ${clienteNome}\n\n` : ""}Texto do briefing para organizar:\n${texto}`,
        maxTokens: 1800,
      });
      return ok(res, { secoes: normalizarSecoesIA(json) });
    } catch (e) {
      if (e instanceof ErroIA) {
        return erro(res, e.status || 502, e.code, MSG_IA[e.code] || MSG_IA.ia_indisponivel);
      }
      throw e;
    }
  }

  return {
    inicio: comSessao("GET", inicio),
    ler: comSessao("GET", ler),
    salvar: comSessao("POST", salvar),
    estruturar: comSessao("POST", estruturar),
  };
}

export const rotas = criarRotasBriefings();
