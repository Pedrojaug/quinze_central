// Cadastro único de clientes (Task #24 — Atendimento e Administrativo): rotas /api/m?r=cli/<acao>.
// Integra dados cadastrais, contatos, responsáveis, links (sem senhas), Ficha de Briefing (#23) e Comercial/Contratos (só Gestão/Mestre).
import { sql } from "./_lib.js";
import { perfilDe } from "./_modules.js";
import { listar, usuariosAtivos, auditar } from "./_mdados.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import { statusContrato } from "./_adm.js";
import { normalizarNomeEmpresa } from "./_adm_contratos.js";
import { gerarSlug } from "./_onb_automacao.js";
import { perguntarJSON, iaDisponivel, ErroIA, MSG_IA } from "./_ia.js";
import {
  SECOES_BRIEFING,
  normalizarSecoes,
  calcularCompletudeBriefing,
  validarBriefingInput,
  resumirAlteracoesSecoes,
  normalizarSecoesIA,
} from "./_briefings_regras.js";
import {
  STATUS_CLIENTE,
  UFS_BRASIL,
  idClienteCadastroValido,
  podeVerComercialCliente,
  podeVerContatoFinanceiro,
  podeEditarCadastroCliente,
  validarCadastroClienteInput,
  serializarClienteParaPerfil,
  normalizarContatosCliente,
} from "./_clientes_regras.js";
import { sincronizarCadastroClientesExistentes } from "./_clientes_sync.js";

const TODOS_PERFIS = ["mestre", "gestao", "coordenador", "atendimento", "social", "diretor_arte"];
export const podeAcessarCadastroClientes = u =>
  TODOS_PERFIS.includes(perfilDe(u)) ||
  (u?.abas || []).some(a => ["briefings", "clientes_adm", "cli"].includes(a)) ||
  (u?.areas || []).some(a => ["atendimento", "administrativo"].includes(a));

function ehErroTabelaAusente(e) {
  return e?.code === "42P01" || /relation ["']?clientes_cadastro["']? does not exist/i.test(String(e?.message || ""));
}

const SISTEMA_BRIEFING_IA = `Você organiza briefings de clientes de uma agência de comunicação (Quinze) nas 9 seções fixas abaixo.
Regras:
1. Distribua SOMENTE as informações presentes no texto enviado. Nunca invente fatos, marcas, metas ou datas.
2. Se alguma seção não tiver informação no texto, retorne string vazia "".
3. Escreva de forma clara, objetiva e pronta para uso pelo social media, atendimento e direção de arte.

Responda EXCLUSIVAMENTE em JSON válido com estas 9 chaves exatas:
{"negocio":"","publico":"","tom_voz":"","objetivos":"","identidade_visual":"","referencias":"","o_que_evitar":"","datas":"","aprendizados":""}`;

export function criarRotasClientes({
  db = sql,
  executarBackfill = () => sincronizarCadastroClientesExistentes({ db }),
  listarUsuarios = usuariosAtivos,
  listarContratos = () => listar("administrativo", "contratos"),
  registrarAuditoria = auditar,
  chamarIA = perguntarJSON,
  iaAtiva = iaDisponivel,
  slugFn = gerarSlug,
} = {}) {
  const comAcesso = (metodo, fn) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    if (!podeAcessarCadastroClientes(u)) return negado(res, "Sem acesso ao Cadastro de clientes.");
    try {
      return await fn(u, req, res);
    } catch (e) {
      if (ehErroTabelaAusente(e)) {
        return erro(res, 503, "migration_pendente", "O Cadastro único de clientes aguarda a aplicação da migration 017 no banco de dados.");
      }
      throw e;
    }
  };

  async function inicio(u, req, res) {
    let rows = await db`SELECT * FROM clientes_cadastro WHERE NOT excluido ORDER BY status ASC, nome ASC`;
    // Na primeira abertura após a migration (ou quando solicitado), importa automaticamente Carteira + Onboardings + Contratos
    if (!rows.length || req.query?.sync === "1") {
      await executarBackfill();
      rows = await db`SELECT * FROM clientes_cadastro WHERE NOT excluido ORDER BY status ASC, nome ASC`;
    }

    const verComercial = podeVerComercialCliente(u);
    const [fichasRows, todosUsers, contratosLista] = await Promise.all([
      db`SELECT cliente_id, secoes, versao_atual FROM briefings_clientes`.catch(() => []),
      listarUsuarios(),
      verComercial ? listarContratos().catch(() => []) : Promise.resolve([]),
    ]);

    const mapaBriefings = new Map(
      (fichasRows || []).map(f => [
        f.cliente_id,
        {
          versaoAtual: Number(f.versao_atual) || 1,
          completude: calcularCompletudeBriefing(normalizarSecoes(f.secoes)),
        },
      ])
    );

    const contPorCli = new Map();
    if (verComercial) {
      for (const c of contratosLista || []) {
        const cid = String(c?.clienteId || "").trim();
        if (!cid) continue;
        const st = c.dataFinal || c.inicio ? statusContrato(c).status : "sem_datas";
        const arr = contPorCli.get(cid) || [];
        arr.push({ id: c.id, status: st, valorMensal: c.valorMensal ?? null });
        contPorCli.set(cid, arr);
      }
    }

    const clientes = (rows || []).map(r => {
      const ser = serializarClienteParaPerfil(r, u);
      const bri = mapaBriefings.get(r.id);
      const item = {
        ...ser,
        temBriefing: !!bri,
        versaoBriefing: bri ? bri.versaoAtual : 0,
        completudeBriefing: bri ? bri.completude : calcularCompletudeBriefing({}),
      };
      if (verComercial) {
        const cts = contPorCli.get(r.id) || [];
        item.resumoContratos = {
          quantidade: cts.length,
          temVigente: cts.some(x => ["vigente", "vencendo", "renovado_automaticamente"].includes(x.status)),
        };
      }
      return item;
    });

    const equipe = (todosUsers || [])
      .filter(x => x.login && x.login !== "equipe.inteligentte")
      .map(x => ({ login: x.login, nome: x.nome || x.login, funcao: perfilDe(x) }));

    return ok(res, {
      clientes,
      equipe,
      ufs: UFS_BRASIL,
      statusOpcoes: STATUS_CLIENTE,
      secoesBriefing: SECOES_BRIEFING,
      ia: iaAtiva(),
      permissoes: {
        podeEditar: podeEditarCadastroCliente(u),
        podeVerComercial: verComercial,
        podeVerContatoFinanceiro: podeVerContatoFinanceiro(u),
      },
    });
  }

  async function lerCliente(u, req, res) {
    const id = String(req.query?.id || req.query?.clienteId || "").trim();
    if (!idClienteCadastroValido(id)) return erro(res, 400, "id_invalido", "Cliente inválido.");

    const rows = await db`SELECT * FROM clientes_cadastro WHERE id = ${id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return erro(res, 404, "nao_encontrado", "Cliente não encontrado no cadastro.");
    const row = rows[0];
    const verComercial = podeVerComercialCliente(u);

    const [fichaRows, versoesRows, contratosLista, propostasRows] = await Promise.all([
      db`SELECT cliente_id, cliente_nome, secoes, versao_atual, atualizado_por_nome, atualizado_em FROM briefings_clientes WHERE cliente_id = ${id} LIMIT 1`.catch(() => []),
      db`SELECT id, versao, secoes, resumo_alteracao, criado_por_nome, criado_em FROM briefings_versoes WHERE cliente_id = ${id} ORDER BY versao DESC LIMIT 30`.catch(() => []),
      verComercial ? listarContratos().catch(() => []) : Promise.resolve([]),
      verComercial
        ? db`SELECT id, tipo, valor, to_char(data_envio, 'YYYY-MM-DD') AS data_envio, status FROM propostas_registro WHERE cliente_id = ${id} AND NOT excluido ORDER BY data_envio DESC LIMIT 20`.catch(() => [])
        : Promise.resolve([]),
    ]);

    const fRow = fichaRows?.[0] || null;
    const secoesNorm = fRow ? normalizarSecoes(fRow.secoes) : normalizarSecoes({});
    const briefing = {
      existe: !!fRow,
      secoes: secoesNorm,
      versaoAtual: fRow ? Number(fRow.versao_atual) || 1 : 0,
      completude: calcularCompletudeBriefing(secoesNorm),
      atualizadoPorNome: fRow?.atualizado_por_nome || "",
      atualizadoEm: fRow?.atualizado_em || null,
      versoes: (versoesRows || []).map(v => ({
        id: v.id,
        versao: Number(v.versao) || 1,
        secoes: normalizarSecoes(v.secoes),
        resumoAlteracao: v.resumo_alteracao || "",
        criadoPorNome: v.criado_por_nome || "",
        criadoEm: v.criado_em || null,
      })),
    };

    const resposta = {
      cliente: serializarClienteParaPerfil(row, u),
      briefing,
      secoesBriefing: SECOES_BRIEFING,
    };

    if (verComercial) {
      const nmAlvo = normalizarNomeEmpresa(row.nome);
      const rzAlvo = normalizarNomeEmpresa(row.razao_social);
      const vinculados = (contratosLista || [])
        .filter(c => {
          if (!c) return false;
          if (String(c.clienteId || "").trim() === id) return true;
          if (c.clienteId) return false;
          const cp = normalizarNomeEmpresa(c.contraparte);
          return Boolean(cp && (cp === nmAlvo || (rzAlvo && cp === rzAlvo)));
        })
        .map(c => {
          const st = c.dataFinal || c.inicio ? statusContrato(c) : { status: "sem_datas", dias: null, proximoVencimento: "" };
          return {
            id: c.id,
            contraparte: c.contraparte || "",
            tipo: c.tipo || "",
            valorMensal: c.valorMensal ?? null,
            inicio: c.inicio || "",
            dataFinal: c.dataFinal || "",
            renovacaoAutomatica: !!c.renovacaoAutomatica,
            temArquivo: !!c.arquivo,
            linkContrato: c.linkContrato || "",
            ...st,
          };
        });
      resposta.contratos = vinculados;
      resposta.propostas = (propostasRows || []).map(p => ({
        id: p.id,
        tipo: p.tipo,
        valor: Number(p.valor) || 0,
        dataEnvio: p.data_envio || "",
        status: p.status,
      }));
    }

    return ok(res, resposta);
  }

  async function salvar(u, req, res) {
    if (!podeEditarCadastroCliente(u)) {
      return negado(res, "Seu perfil possui acesso apenas de leitura ao cadastro de clientes.");
    }
    const b = corpo(req);
    const idInf = b.id ? String(b.id).trim() : "";
    if (idInf && !idClienteCadastroValido(idInf)) {
      return erro(res, 400, "id_invalido", "Identificador de cliente inválido.");
    }

    const verComercial = podeVerComercialCliente(u);
    const verFin = podeVerContatoFinanceiro(u);
    const v = validarCadastroClienteInput(b, { permitirComercial: verComercial });
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;
    const autor = quem(u);

    let atual = null;
    if (idInf) {
      const rAtual = await db`SELECT * FROM clientes_cadastro WHERE id = ${idInf} AND NOT excluido LIMIT 1`;
      if (!rAtual.length) return erro(res, 404, "nao_encontrado", "Cliente não encontrado.");
      atual = rAtual[0];
    }

    // Preserva dados que o perfil atual não enxerga (evita apagar contato financeiro ou comercial ao salvar por Social Media / Atendimento).
    const contatosExistentes = normalizarContatosCliente(atual?.contatos);
    const contatosFinal = {
      decisor: d.contatos.decisor,
      aprovacaoPecas: d.contatos.aprovacaoPecas,
      financeiro: verFin ? d.contatos.financeiro : contatosExistentes.financeiro,
    };
    const comercialFinal = verComercial && d.comercial !== null ? d.comercial : (atual?.comercial || {});
    const id = idInf || slugFn(d.nome);

    let salva;
    if (atual) {
      const [row] = await db`
        UPDATE clientes_cadastro
        SET nome = ${d.nome},
            nome_fantasia = ${d.nomeFantasia},
            razao_social = ${d.razaoSocial},
            documento = ${d.documento},
            segmento = ${d.segmento},
            endereco = ${d.endereco},
            cidade = ${d.cidade},
            uf = ${d.uf},
            status = ${d.status},
            contatos = ${JSON.stringify(contatosFinal)}::jsonb,
            atendimento_login = ${d.atendimentoLogin},
            atendimento_nome = ${d.atendimentoNome},
            social_login = ${d.socialLogin},
            social_nome = ${d.socialNome},
            diretor_arte_login = ${d.diretorArteLogin},
            diretor_arte_nome = ${d.diretorArteNome},
            gestor_trafego_nome = ${d.gestorTrafegoNome},
            links = ${JSON.stringify(d.links)}::jsonb,
            comercial = ${JSON.stringify(comercialFinal)}::jsonb,
            atualizado_por_login = ${autor.login},
            atualizado_por_nome = ${autor.nome},
            atualizado_em = now()
        WHERE id = ${id} AND NOT excluido
        RETURNING *
      `;
      salva = row;
    } else {
      const [row] = await db`
        INSERT INTO clientes_cadastro (
          id, nome, nome_fantasia, razao_social, documento, segmento,
          endereco, cidade, uf, status, contatos,
          atendimento_login, atendimento_nome, social_login, social_nome,
          diretor_arte_login, diretor_arte_nome, gestor_trafego_nome,
          links, comercial, criado_por_login, criado_por_nome, atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${d.nome}, ${d.nomeFantasia}, ${d.razaoSocial}, ${d.documento}, ${d.segmento},
          ${d.endereco}, ${d.cidade}, ${d.uf}, ${d.status}, ${JSON.stringify(contatosFinal)}::jsonb,
          ${d.atendimentoLogin}, ${d.atendimentoNome}, ${d.socialLogin}, ${d.socialNome},
          ${d.diretorArteLogin}, ${d.diretorArteNome}, ${d.gestorTrafegoNome},
          ${JSON.stringify(d.links)}::jsonb, ${JSON.stringify(comercialFinal)}::jsonb,
          ${autor.login}, ${autor.nome}, ${autor.login}, ${autor.nome}
        )
        RETURNING *
      `;
      salva = row;
    }

    // Mantém nome sincronizado em briefings_clientes se já houver ficha criada
    await db`UPDATE briefings_clientes SET cliente_nome = ${d.nome} WHERE cliente_id = ${id}`.catch(() => {});

    await registrarAuditoria(u, "atendimento", atual ? "cliente.alterar" : "cliente.criar", id, {
      nome: d.nome,
      status: d.status,
      comercialAlterado: Boolean(verComercial && b.comercial !== undefined),
    });

    return ok(res, { cliente: serializarClienteParaPerfil(salva, u) });
  }

  async function briefingSalvar(u, req, res) {
    if (!podeEditarCadastroCliente(u)) {
      return negado(res, "Seu perfil tem acesso apenas de leitura às fichas de briefing.");
    }
    const v = validarBriefingInput(corpo(req));
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;
    const autor = quem(u);

    const atuais = await db`SELECT cliente_id, secoes, versao_atual FROM briefings_clientes WHERE cliente_id = ${d.clienteId} LIMIT 1`;
    const atual = atuais[0] || null;
    const proximaVersao = atual ? (Number(atual.versao_atual) || 1) + 1 : 1;
    const resumo = d.resumoAlteracao || resumirAlteracoesSecoes(atual?.secoes || {}, d.secoes);

    await db`
      INSERT INTO briefings_clientes (cliente_id, cliente_nome, secoes, versao_atual, atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em)
      VALUES (${d.clienteId}, ${d.clienteNome}, ${JSON.stringify(d.secoes)}::jsonb, ${proximaVersao}, ${autor.login}, ${autor.nome}, now(), now())
      ON CONFLICT (cliente_id) DO UPDATE SET
        cliente_nome = EXCLUDED.cliente_nome,
        secoes = EXCLUDED.secoes,
        versao_atual = EXCLUDED.versao_atual,
        atualizado_por_login = EXCLUDED.atualizado_por_login,
        atualizado_por_nome = EXCLUDED.atualizado_por_nome,
        atualizado_em = now()
    `;
    await db`
      INSERT INTO briefings_versoes (cliente_id, versao, secoes, resumo_alteracao, criado_por_login, criado_por_nome)
      VALUES (${d.clienteId}, ${proximaVersao}, ${JSON.stringify(d.secoes)}::jsonb, ${resumo}, ${autor.login}, ${autor.nome})
    `;

    await registrarAuditoria(u, "atendimento", atual ? "briefing.alterar" : "briefing.criar", d.clienteId, { versao: proximaVersao });
    return ok(res, {
      versaoAtual: proximaVersao,
      secoes: d.secoes,
      completude: calcularCompletudeBriefing(d.secoes),
      resumoAlteracao: resumo,
    });
  }

  async function briefingEstruturar(u, req, res) {
    if (!podeEditarCadastroCliente(u)) return negado(res, "Sem permissão para editar fichas de briefing.");
    if (!iaAtiva()) return erro(res, 503, "ia_indisponivel", "A IA não está configurada neste ambiente.");
    const b = corpo(req);
    const texto = String(b.texto || "").trim();
    if (texto.length < 15) return erro(res, 400, "dados_invalidos", "Cole o briefing atual (mínimo de 15 caracteres).");
    try {
      const resp = await chamarIA(SISTEMA_BRIEFING_IA, `Cliente: ${String(b.clienteNome || "").slice(0, 140) || "Não informado"}\n\nBriefing bruto:\n${texto.slice(0, 24000)}`, 2500);
      const secoes = normalizarSecoesIA(resp);
      return ok(res, { secoes, completude: calcularCompletudeBriefing(secoes) });
    } catch (e) {
      if (e instanceof ErroIA) return erro(res, 502, e.code, MSG_IA[e.code] || "Não foi possível estruturar o briefing com a IA agora.");
      throw e;
    }
  }

  async function sincronizar(u, req, res) {
    if (!podeEditarCadastroCliente(u)) return negado(res, "Sem permissão para sincronizar clientes.");
    const r = await executarBackfill();
    await registrarAuditoria(u, "atendimento", "clientes.sincronizar", "backfill", r);
    return ok(res, r);
  }

  return {
    inicio: comAcesso("GET", inicio),
    ler: comAcesso("GET", lerCliente),
    salvar: comAcesso("POST", salvar),
    "briefing.salvar": comAcesso("POST", briefingSalvar),
    "briefing.estruturar": comAcesso("POST", briefingEstruturar),
    sincronizar: comAcesso("POST", sincronizar),
  };
}

export const rotas = criarRotasClientes();
