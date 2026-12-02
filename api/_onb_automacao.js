// Automação do Onboarding (Task #18):
// 1) Proposta de contrato aceita -> abre Onboarding automaticamente (idempotente).
// 2) PDF do contrato assinado anexado -> insere cliente na Carteira, vincula contrato e marca etapas
//    (mantendo o Onboarding em andamento para as etapas operacionais restantes).
// 3) Leitura do contrato pela IA -> enriquece campos vazios do cliente já inserido na Carteira.
import crypto from "node:crypto";
import { sql } from "./_lib.js";
import { auditar, txt } from "./_mdados.js";
import { hojeLocal } from "./_datas.js";

const agora = () => new Date().toISOString();

export const normTexto = s =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

export function resumoNomeEmpresa(r) {
  const s = String(r || "")
    .toUpperCase()
    .replace(/\b(LTDA|EIRELI|EPP|MEI|ME|S\/A|S\.A)\b\.?/g, "")
    .replace(/[\s,.–-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const w = s.split(" ").filter(Boolean);
  return w.length > 2 ? w.slice(0, 2).join(" ") : s;
}

export const titleCity = s =>
  String(s || "")
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, x => x.toLowerCase());

export function gerarSlug(nome, bytes = 2) {
  const base =
    String(nome || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "cliente";
  return `${base}-${crypto.randomBytes(bytes).toString("hex")}`;
}

const vazio = v => v === undefined || v === null || v === "";

// Apenas propostas do tipo "contrato" com status "aceita" disparam Onboarding automático.
export function deveAbrirOnboarding(proposta) {
  if (!proposta || typeof proposta !== "object") return false;
  const tipo = String(proposta.tipo || "").trim().toLowerCase();
  const status = String(proposta.status || "").trim().toLowerCase();
  const nome = String(proposta.cliente_nome ?? proposta.clienteNome ?? "").trim();
  return tipo === "contrato" && status === "aceita" && nome.length > 0;
}

// Se o responsável pela proposta estiver na lista de Atendimentos, o onboarding já nasce atribuído a ele.
export function resolverAtendimentoInicial(responsavelNome, listaAtendimentos = []) {
  const alvo = normTexto(responsavelNome);
  if (!alvo || !Array.isArray(listaAtendimentos) || !listaAtendimentos.length) return "";
  const validos = listaAtendimentos.map(a => String(a || "").trim()).filter(Boolean);
  const exato = validos.find(a => normTexto(a) === alvo);
  if (exato) return exato;
  const primeiroAlvo = alvo.split(" ")[0];
  if (!primeiroAlvo || primeiroAlvo.length < 2) return "";
  const porPrimeiro = validos.filter(a => normTexto(a).split(" ")[0] === primeiroAlvo);
  return porPrimeiro.length === 1 ? porPrimeiro[0] : "";
}

export function montarDocOnboardingDaProposta(proposta, { hoje = hojeLocal(), em = agora(), atendimento = "" } = {}) {
  const nome = txt(proposta.cliente_nome ?? proposta.clienteNome, 140);
  const valor = Number(proposta.valor);
  const ficha = {};
  if (Number.isFinite(valor) && valor > 0) ficha.valorMensal = Math.round(valor * 100) / 100;
  const obs = txt(proposta.obs, 600);
  if (obs) ficha.outrosContrato = obs;

  return {
    nome,
    contato: "",
    inicio: hoje,
    atendimento: txt(atendimento, 80),
    materialOff: "",
    status: "andamento",
    origem: "proposta",
    propostaRegistroId: String(proposta.id || ""),
    clienteId: txt(proposta.cliente_id ?? proposta.clienteId, 120),
    criadoEm: em,
    atualizadoEm: em,
    etapas: {
      proposta: { ok: true, em, automatico: true },
    },
    ficha,
    links: {},
    carteira: {},
    notas: {},
    planejamento: {},
  };
}

export function resolverMesesAlvoCarteira(mesesDisponiveis = [], mesAtual = hojeLocal().slice(0, 7)) {
  const ordenados = [...new Set(mesesDisponiveis.filter(m => /^\d{4}-\d{2}$/.test(String(m || ""))))].sort();
  if (!ordenados.length) return [];
  const futuros = ordenados.filter(m => m >= mesAtual);
  return futuros.length ? futuros : [ordenados[ordenados.length - 1]];
}

export function montarDadosClienteCarteira(o, cfg = {}) {
  const f = o.ficha || {};
  const c0 = o.carteira || {};
  const tipos = Array.isArray(cfg.tipos) ? cfg.tipos : [];
  const nomeCart = normTexto(c0.nome || resumoNomeEmpresa(f.razao) || o.nome);
  const cidade = titleCity(f.cidade || "");
  const conteudos =
    Number(c0.conteudos) ||
    Number(f.conteudosMes) ||
    (Number(f.postsSemana) > 0 ? Number(f.postsSemana) * 4 : 0);
  const atendimento = txt(c0.atendimento && c0.atendimento !== "__novo" ? c0.atendimento : o.atendimento, 80);
  const social = txt(c0.social && c0.social !== "__novo" ? c0.social : "", 80);

  return {
    nome: nomeCart,
    nivel: c0.nivel || "C",
    tipo: c0.tipo || tipos.find(t => /FEE/i.test(t)) || tipos[0] || "FEE MENSAL",
    atendimento,
    social,
    conteudos,
    motions: Number(c0.motions) || 0,
    gravacao: Number(c0.gravacao) || Number(f.gravacoes) || 0,
    cidade,
    uf: cidade ? txt(f.uf, 2).toUpperCase() : "",
    materialOff: c0.materialOff === "sim" || o.materialOff === "sim",
    obs: txt(c0.obs || (f.vigencia ? `Vigência: ${f.vigencia} meses` : ""), 600),
  };
}

// Cria (ou reaproveita) o onboarding vinculado a uma proposta aceita do tipo contrato.
export async function garantirOnboardingDaProposta(
  proposta,
  u,
  {
    db = sql,
    hojeFn = hojeLocal,
    agoraFn = agora,
    slugFn = gerarSlug,
    registrarAuditoria = auditar,
  } = {}
) {
  const existenteId = String(proposta?.onboarding_id ?? proposta?.onboardingId ?? "").trim();
  if (!deveAbrirOnboarding(proposta)) {
    return { criado: false, onboardingId: existenteId, motivo: "nao_elegivel" };
  }

  // 1) Se a proposta já aponta para um onboarding ativo, não duplica.
  if (existenteId) {
    const rExist = await db`SELECT id FROM docs WHERE path = ${"onboarding/" + existenteId} AND NOT deleted LIMIT 1`;
    if (rExist.length) return { criado: false, onboardingId: existenteId, motivo: "ja_vinculado" };
  }

  // 2) Proteção extra contra duplicidade por propostaRegistroId.
  const rPorProp = await db`
    SELECT id FROM docs
    WHERE parent = 'onboarding' AND NOT deleted AND data->>'propostaRegistroId' = ${String(proposta.id)}
    LIMIT 1
  `;
  if (rPorProp.length) {
    const onbId = rPorProp[0].id;
    await db`
      UPDATE propostas_registro
      SET onboarding_id = ${onbId}, atualizado_em = now()
      WHERE id = ${proposta.id} AND NOT excluido
    `;
    return { criado: false, onboardingId: onbId, motivo: "ja_existente" };
  }

  // 3) Resolve atendimento inicial com base na lista de Atendimentos da Central.
  const cfgRow = await db`SELECT data FROM docs WHERE path = 'config/geral' LIMIT 1`;
  const cfg = cfgRow[0]?.data || {};
  const respNome = proposta.responsavel_nome ?? proposta.responsavelNome ?? u?.nome ?? "";
  const atendimento = resolverAtendimentoInicial(respNome, cfg.atendimentos || []);

  const em = agoraFn();
  const doc = montarDocOnboardingDaProposta(proposta, { hoje: hojeFn(), em, atendimento });
  const novoId = slugFn(doc.nome);

  await db`
    INSERT INTO docs (path, parent, id, data, deleted, updated_at, seq)
    VALUES (${"onboarding/" + novoId}, 'onboarding', ${novoId}, ${JSON.stringify(doc)}::jsonb, false, now(), nextval('docs_seq'))
    ON CONFLICT (path) DO UPDATE
      SET data = EXCLUDED.data, deleted = false, updated_at = now(), seq = nextval('docs_seq')
  `;

  await db`
    UPDATE propostas_registro
    SET onboarding_id = ${novoId}, atualizado_em = now()
    WHERE id = ${proposta.id} AND NOT excluido
  `;

  await registrarAuditoria(u, "atendimento", "onboarding.criar.proposta", novoId, {
    propostaId: proposta.id,
    cliente: doc.nome,
    atendimento,
  });

  return { criado: true, onboardingId: novoId, atendimento };
}

// Insere (ou vincula) o cliente na Carteira ao anexar o PDF do contrato assinado.
// Mantém o onboarding em andamento para as etapas operacionais restantes.
export async function inserirCarteiraAoAnexarContrato(
  o,
  u,
  {
    db = sql,
    hojeFn = hojeLocal,
    agoraFn = agora,
    slugFn = gerarSlug,
    registrarAuditoria = auditar,
  } = {}
) {
  if (!o || !o.id) return { ok: false, motivo: "onboarding_invalido" };

  const mesesRows = await db`SELECT id FROM docs WHERE parent = 'meses' AND NOT deleted`;
  const mesAtual = hojeFn().slice(0, 7);
  const alvo = resolverMesesAlvoCarteira((mesesRows || []).map(x => x.id), mesAtual);
  if (!alvo.length) return { ok: false, motivo: "sem_carteira" };

  const cfgRows = await db`SELECT data FROM docs WHERE path = 'config/geral' LIMIT 1`;
  const cfg = cfgRows[0]?.data || {};
  const padrao = montarDadosClienteCarteira(o, cfg);
  if (!padrao.nome) return { ok: false, motivo: "sem_nome" };

  const parents = alvo.map(m => `meses/${m}/clientes`);
  const docsMes = await db`
    SELECT path, parent, id, data
    FROM docs
    WHERE parent = ANY(${parents}) AND NOT deleted
  `;

  const c0 = o.carteira || {};
  let cid = txt(c0.inserido?.id || o.clienteId, 120);
  if (!cid) {
    const achado = (docsMes || []).find(d => normTexto(d.data?.nome) === padrao.nome);
    if (achado) cid = achado.id;
  }

  const existentes = Object.fromEntries(
    (docsMes || []).filter(d => d.id === cid).map(d => [d.parent.split("/")[1], d])
  );
  const criar = !cid || !Object.keys(existentes).length;
  if (!cid) cid = slugFn(padrao.nome);

  const em = agoraFn();
  const linhas = [];
  for (const m of alvo) {
    const d = existentes[m];
    if (d) {
      const patch = {};
      for (const [k, v] of Object.entries(padrao)) {
        if (k === "nome") continue;
        const atualV = d.data?.[k];
        if ((vazio(atualV) || atualV === 0 || atualV === false) && !vazio(v) && v !== 0 && v !== false) {
          patch[k] = v;
        }
      }
      if (Object.keys(patch).length) {
        patch.atualizadoEm = em;
        linhas.push({ path: d.path, parent: d.parent, id: d.id, data: patch });
      }
    } else {
      linhas.push({
        path: `meses/${m}/clientes/${cid}`,
        parent: `meses/${m}/clientes`,
        id: cid,
        data: { ...padrao, status: "ativo", atualizadoEm: em, criadoPorContrato: true },
      });
    }
  }

  const mesInserido = c0.inserido?.mes || alvo[0];
  const patchOnb = {
    carteira: {
      mes: mesInserido,
      nome: padrao.nome,
      nivel: padrao.nivel,
      tipo: padrao.tipo,
      atendimento: padrao.atendimento,
      social: padrao.social,
      conteudos: padrao.conteudos,
      motions: padrao.motions,
      gravacao: padrao.gravacao,
      materialOff: padrao.materialOff ? "sim" : (o.materialOff || ""),
      obs: padrao.obs,
      inserido: {
        mes: mesInserido,
        id: cid,
        em: c0.inserido?.em || em,
        automatico: true,
      },
    },
    etapas: {
      contrato: { ok: true, em: o.etapas?.contrato?.em || em },
      carteira: { ok: true, em: o.etapas?.carteira?.em || em },
    },
    atualizadoEm: em,
  };

  linhas.push({ path: `onboarding/${o.id}`, parent: "onboarding", id: o.id, data: patchOnb });

  await db`
    INSERT INTO docs (path, parent, id, data)
    SELECT x.path, x.parent, x.id, x.data
    FROM jsonb_to_recordset(${JSON.stringify(linhas)}::jsonb) AS x(path text, parent text, id text, data jsonb)
    ON CONFLICT (path) DO UPDATE
      SET data = jsonb_deep_merge(CASE WHEN docs.deleted THEN '{}'::jsonb ELSE docs.data END, EXCLUDED.data),
          deleted = false,
          updated_at = now(),
          seq = nextval('docs_seq')
  `;

  if (o.propostaRegistroId) {
    try {
      await db`
        UPDATE propostas_registro
        SET cliente_id = ${cid}, atualizado_em = now()
        WHERE id = ${String(o.propostaRegistroId)} AND cliente_id = '' AND NOT excluido
      `;
    } catch {
      // Se a tabela não existir em ambiente legado/parcial, não interrompe o fluxo do contrato.
    }
  }

  await registrarAuditoria(u, "atendimento", "onboarding.contrato.carteira", o.id, {
    clienteId: cid,
    meses: alvo,
    criado: criar,
  });

  return {
    ok: true,
    clienteId: cid,
    nome: padrao.nome,
    meses: alvo,
    criado: criar,
    patchOnb,
  };
}

// Quando a IA lê o contrato e preenche a ficha, completa campos ainda vazios do cliente na Carteira.
export async function enriquecerCarteiraComFicha(
  o,
  { db = sql, agoraFn = agora } = {}
) {
  const ins = o?.carteira?.inserido;
  if (!ins?.id) return { atualizados: 0 };

  const cfgRows = await db`SELECT data FROM docs WHERE path = 'config/geral' LIMIT 1`;
  const cfg = cfgRows[0]?.data || {};
  const padrao = montarDadosClienteCarteira(o, cfg);
  const desde = `meses/${ins.mes || "0000-00"}/clientes`;

  const docsCli = await db`
    SELECT path, parent, id, data
    FROM docs
    WHERE parent LIKE 'meses/%/clientes' AND parent >= ${desde} AND id = ${ins.id} AND NOT deleted
  `;
  if (!docsCli || !docsCli.length) return { atualizados: 0 };

  const em = agoraFn();
  const linhas = [];
  const camposEnriquecer = ["conteudos", "gravacao", "cidade", "uf", "obs", "materialOff"];

  for (const d of docsCli) {
    const patch = {};
    for (const k of camposEnriquecer) {
      const atualV = d.data?.[k];
      const novoV = padrao[k];
      if ((vazio(atualV) || atualV === 0 || atualV === false) && !vazio(novoV) && novoV !== 0 && novoV !== false) {
        patch[k] = novoV;
      }
    }
    if (Object.keys(patch).length) {
      patch.atualizadoEm = em;
      linhas.push({ path: d.path, parent: d.parent, id: d.id, data: patch });
    }
  }

  if (!linhas.length) return { atualizados: 0 };

  await db`
    INSERT INTO docs (path, parent, id, data)
    SELECT x.path, x.parent, x.id, x.data
    FROM jsonb_to_recordset(${JSON.stringify(linhas)}::jsonb) AS x(path text, parent text, id text, data jsonb)
    ON CONFLICT (path) DO UPDATE
      SET data = jsonb_deep_merge(CASE WHEN docs.deleted THEN '{}'::jsonb ELSE docs.data END, EXCLUDED.data),
          deleted = false,
          updated_at = now(),
          seq = nextval('docs_seq')
  `;

  return { atualizados: linhas.length };
}
