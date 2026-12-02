// 01 Atendimento > Propostas (Task #15): registro comercial de propostas em tabela SQL própria.
import { sql } from "./_lib.js";
import { perfilDe } from "./_modules.js";
import { novoId, clientesCarteira, auditar } from "./_mdados.js";
import { hojeSP } from "./_datas.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import {
  TIPOS_PROPOSTA,
  STATUS_PROPOSTA,
  idPropostaValido,
  validarPropostaInput,
  calcularKpisPropostas,
  serializarProposta,
} from "./_propostas_regras.js";
import { garantirOnboardingDaProposta } from "./_onb_automacao.js";

const podePropostas = u => ["mestre", "gestao", "atendimento"].includes(perfilDe(u)) || (u?.abas || []).includes("prop");

function ehErroTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?propostas_registro["']? does not exist/i.test(String(e?.message || ""));
}

export function criarRotasPropostas({
  db = sql,
  listarClientes = clientesCarteira,
  registrarAuditoria = auditar,
  hojeFn = hojeSP,
  abrirOnboarding = (p, u) => garantirOnboardingDaProposta(p, u, { db, registrarAuditoria }),
} = {}) {
  const comAcesso = (metodo, fn) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    if (!podePropostas(u)) return negado(res, "Sem acesso ao registro de Propostas.");
    try {
      return await fn(u, req, res);
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "O Registro de Propostas aguarda a aplicação da migration 014 no banco de dados.");
      }
      throw e;
    }
  };

  async function inicio(u, req, res) {
    const [rows, clientes] = await Promise.all([
      db`
        SELECT id, tipo, cliente_id, cliente_nome, valor,
               to_char(data_envio, 'YYYY-MM-DD') AS data_envio,
               status, origem_doc_id, onboarding_id,
               responsavel_login, responsavel_nome, obs,
               decisao_em, criado_por_login, criado_por_nome,
               criado_em, atualizado_em
        FROM propostas_registro
        WHERE NOT excluido
        ORDER BY data_envio DESC, criado_em DESC, id DESC
      `,
      listarClientes(),
    ]);

    const propostas = (rows || []).map(serializarProposta);
    return ok(res, {
      propostas,
      kpis: calcularKpisPropostas(propostas),
      tipos: TIPOS_PROPOSTA,
      status: STATUS_PROPOSTA,
      clientes: (clientes || []).map(c => ({ id: c.id, nome: c.nome, atendimento: c.atendimento || "" })),
      hoje: hojeFn(),
    });
  }

  async function salvar(u, req, res) {
    const b = corpo(req);
    const idInformado = b.id ? String(b.id).trim() : "";
    if (idInformado && !idPropostaValido(idInformado)) {
      return erro(res, 400, "dados_invalidos", "Identificador de proposta inválido.", { campo: "id" });
    }

    const v = validarPropostaInput(b, { hoje: hojeFn() });
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;
    const autor = quem(u);

    let atual = null;
    if (idInformado) {
      const rows = await db`
        SELECT id, status, decisao_em
        FROM propostas_registro
        WHERE id = ${idInformado} AND NOT excluido
        LIMIT 1
      `;
      if (!rows.length) return erro(res, 404, "nao_encontrado", "Proposta não encontrada.");
      atual = rows[0];
    }

    const respLogin = d.responsavelLogin || autor.login;
    const respNome = d.responsavelNome || autor.nome;
    const mudouDecisao = d.status !== "enviada" && (!atual || atual.status !== d.status);
    const decisaoEm = d.status === "enviada" ? null : (mudouDecisao ? new Date().toISOString() : (atual?.decisao_em || new Date().toISOString()));
    const id = idInformado || `pr-${novoId()}`;

    let salva;
    if (atual) {
      const [row] = await db`
        UPDATE propostas_registro
        SET tipo = ${d.tipo},
            cliente_id = ${d.clienteId},
            cliente_nome = ${d.clienteNome},
            valor = ${d.valor},
            data_envio = ${d.dataEnvio}::date,
            status = ${d.status},
            origem_doc_id = ${d.origemDocId},
            responsavel_login = ${respLogin},
            responsavel_nome = ${respNome},
            obs = ${d.obs},
            decisao_em = ${decisaoEm},
            atualizado_por_login = ${autor.login},
            atualizado_por_nome = ${autor.nome},
            atualizado_em = now()
        WHERE id = ${id} AND NOT excluido
        RETURNING id, tipo, cliente_id, cliente_nome, valor,
                  to_char(data_envio, 'YYYY-MM-DD') AS data_envio,
                  status, origem_doc_id, onboarding_id,
                  responsavel_login, responsavel_nome, obs,
                  decisao_em, criado_por_login, criado_por_nome,
                  criado_em, atualizado_em
      `;
      salva = row;
    } else {
      const [row] = await db`
        INSERT INTO propostas_registro (
          id, tipo, cliente_id, cliente_nome, valor, data_envio, status,
          origem_doc_id, responsavel_login, responsavel_nome, obs, decisao_em,
          criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${d.tipo}, ${d.clienteId}, ${d.clienteNome}, ${d.valor}, ${d.dataEnvio}::date, ${d.status},
          ${d.origemDocId}, ${respLogin}, ${respNome}, ${d.obs}, ${decisaoEm},
          ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
        )
        RETURNING id, tipo, cliente_id, cliente_nome, valor,
                  to_char(data_envio, 'YYYY-MM-DD') AS data_envio,
                  status, origem_doc_id, onboarding_id,
                  responsavel_login, responsavel_nome, obs,
                  decisao_em, criado_por_login, criado_por_nome,
                  criado_em, atualizado_em
      `;
      salva = row;
    }

    let onb = { criado: false, onboardingId: salva.onboarding_id || "" };
    if (salva.status === "aceita") {
      onb = await abrirOnboarding(salva, u);
      if (onb?.onboardingId) salva = { ...salva, onboarding_id: onb.onboardingId };
    }

    await registrarAuditoria(u, "atendimento", atual ? "proposta.alterar" : "proposta.criar", id, {
      cliente: d.clienteNome,
      tipo: d.tipo,
      status: d.status,
      onboardingCriado: !!onb?.criado,
    });

    return ok(res, {
      proposta: serializarProposta(salva),
      onboardingCriado: !!onb?.criado,
      onboardingId: onb?.onboardingId || "",
    });
  }

  async function status(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    const novoStatus = String(b.status || "").trim().toLowerCase();
    if (!idPropostaValido(id)) {
      return erro(res, 400, "dados_invalidos", "Proposta inválida.", { campo: "id" });
    }
    if (!STATUS_PROPOSTA.some(s => s.id === novoStatus)) {
      return erro(res, 400, "dados_invalidos", "Status inválido.", { campo: "status" });
    }
    const autor = quem(u);
    const decisaoEm = novoStatus === "enviada" ? null : new Date().toISOString();
    const rows = await db`
      UPDATE propostas_registro
      SET status = ${novoStatus},
          decisao_em = ${decisaoEm},
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING id, tipo, cliente_id, cliente_nome, valor,
                to_char(data_envio, 'YYYY-MM-DD') AS data_envio,
                status, origem_doc_id, onboarding_id,
                responsavel_login, responsavel_nome, obs,
                decisao_em, criado_por_login, criado_por_nome,
                criado_em, atualizado_em
    `;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Proposta não encontrada.");

    let salva = rows[0];
    let onb = { criado: false, onboardingId: salva.onboarding_id || "" };
    if (salva.status === "aceita") {
      onb = await abrirOnboarding(salva, u);
      if (onb?.onboardingId) salva = { ...salva, onboarding_id: onb.onboardingId };
    }

    await registrarAuditoria(u, "atendimento", "proposta.status", id, {
      status: novoStatus,
      onboardingCriado: !!onb?.criado,
    });
    return ok(res, {
      proposta: serializarProposta(salva),
      onboardingCriado: !!onb?.criado,
      onboardingId: onb?.onboardingId || "",
    });
  }

  async function excluir(u, req, res) {
    const id = String(corpo(req).id || "").trim();
    if (!idPropostaValido(id)) {
      return erro(res, 400, "dados_invalidos", "Proposta inválida.", { campo: "id" });
    }
    const autor = quem(u);
    const rows = await db`
      UPDATE propostas_registro
      SET excluido = true,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
      RETURNING id, cliente_nome
    `;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Proposta não encontrada.");

    await registrarAuditoria(u, "atendimento", "proposta.excluir", id, { cliente: rows[0].cliente_nome });
    return ok(res, { id });
  }

  return {
    inicio: comAcesso("GET", inicio),
    salvar: comAcesso("POST", salvar),
    status: comAcesso("POST", status),
    excluir: comAcesso("POST", excluir),
  };
}

export const rotas = criarRotasPropostas();
