// Backfill idempotente e sincronização automática de clientes (Carteira + Onboarding + Contratos -> clientes_cadastro).
import { sql } from "./_lib.js";
import { clientesCarteira, listar, gravar } from "./_mdados.js";
import { normalizarNomeEmpresa } from "./_adm_contratos.js";
import {
  UFS_BRASIL,
  formatarDocumentoCliente,
  validarLinkDocAcessos,
  normalizarLinkSeguro,
  parseValorMonetarioOpcional,
} from "./_clientes_regras.js";

const limpar = (v, max = 300) => String(v ?? "").trim().slice(0, max);

// Constrói os dados iniciais de clientes_cadastro combinando Carteira, Onboarding e Contrato sem perder nada.
export function montarSementeCliente({ id, base = {}, onboarding = null, contrato = null } = {}) {
  const f = onboarding?.ficha || {};
  const L = onboarding?.links || {};
  const cob = onboarding?.cobranca || {};

  const docFmt = formatarDocumentoCliente(f.cnpj || base.documento || "");
  const documento = docFmt.ok ? docFmt.valor : "";

  const ufCandidata = limpar(base.uf || f.uf, 4).toUpperCase();
  const uf = UFS_BRASIL.includes(ufCandidata) ? ufCandidata : "";

  const docAcessosVal = validarLinkDocAcessos(L.docAcessos || "");
  const docAcessos = docAcessosVal.ok ? docAcessosVal.valor : "";

  const valorContrato = parseValorMonetarioOpcional(contrato?.valorMensal);
  const valorOnb = parseValorMonetarioOpcional(f.valorMensal);
  const valorFeeMensal =
    valorContrato !== null && !Number.isNaN(valorContrato)
      ? valorContrato
      : valorOnb !== null && !Number.isNaN(valorOnb)
        ? valorOnb
        : null;

  const diaPag = parseInt(String(f.diaPagamento || ""), 10);
  const diaPagamento = Number.isFinite(diaPag) && diaPag >= 1 && diaPag <= 31 ? diaPag : null;

  const stBase = String(base.status || "").trim().toLowerCase();
  const status = stBase === "inativo" || stBase === "retirado" ? "inativo" : "ativo";

  const inicioRel = [contrato?.inicio, f.inicio, f.assinatura].find(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""))) || "";

  return {
    id: String(id || base.id || "").trim(),
    nome: limpar(base.nome || onboarding?.nome || contrato?.contraparte || id, 140).toUpperCase(),
    nomeFantasia: limpar(f.nomeFantasia, 160),
    razaoSocial: limpar(f.razao || contrato?.contraparte, 200),
    documento,
    segmento: limpar(f.segmento, 140),
    endereco: limpar(f.endereco, 300),
    cidade: limpar(base.cidade || f.cidade, 100),
    uf,
    status,
    contatos: {
      decisor: {
        nome: limpar(f.responsavel || onboarding?.contato, 140),
        cargo: "",
        telefone: limpar(f.telefone, 60),
        email: limpar(f.email, 160).toLowerCase(),
      },
      aprovacaoPecas: {
        nome: "",
        telefone: "",
        email: "",
        canalPreferido: L.grupoCliente ? "Grupo WhatsApp" : "",
      },
      financeiro: {
        nome: limpar(cob.nome || f.responsavel, 140),
        telefone: limpar(cob.tel || f.telefone, 60),
        email: limpar(cob.email || f.email, 160).toLowerCase(),
      },
    },
    atendimentoNome: limpar(base.atendimento || onboarding?.atendimento, 120),
    socialNome: limpar(base.social || onboarding?.carteira?.social, 120),
    gestorTrafegoNome: limpar(onboarding?.notas?.gestor, 120),
    links: {
      instagram: normalizarLinkSeguro(f.instagram, { permitirArroba: true }),
      outrasRedes: limpar(f.outrasRedes, 400),
      site: "",
      googleMaps: normalizarLinkSeguro(f.maps),
      pastaDrive: normalizarLinkSeguro(L.pasta),
      grupoWhatsapp: normalizarLinkSeguro(L.grupoCliente),
      docAcessos,
    },
    comercial: {
      valorFeeMensal,
      tipoContrato: limpar(contrato?.tipo || base.tipo, 80),
      formaPagamento: limpar(f.formaPagamento, 100),
      diaPagamento,
      indiceReajuste: limpar(f.indiceReajuste, 60),
      inicioRelacionamento: inicioRel,
      observacoesComerciais: "",
    },
  };
}

// Importa clientes atuais da Carteira/Briefings para clientes_cadastro (idempotente) e vincula clienteId em Contratos.
export async function sincronizarCadastroClientesExistentes({
  db = sql,
  listarCarteira = clientesCarteira,
  listarContratos = () => listar("administrativo", "contratos"),
  gravarContrato = (id, doc) => gravar("administrativo", "contratos", id, doc),
} = {}) {
  const [existentesRows, carteira, briefingsRows, onbRows, contratos] = await Promise.all([
    db`SELECT id, nome, razao_social FROM clientes_cadastro WHERE NOT excluido`,
    listarCarteira(),
    db`SELECT cliente_id, cliente_nome FROM briefings_clientes`.catch(() => []),
    db`SELECT id, data FROM docs WHERE parent = 'onboarding' AND NOT deleted`.catch(() => []),
    listarContratos().catch(() => []),
  ]);

  const idsExistentes = new Set((existentesRows || []).map(r => r.id));
  const mapaCandidatos = new Map();

  for (const c of carteira || []) {
    if (c?.id) mapaCandidatos.set(c.id, { ...c });
  }
  for (const b of briefingsRows || []) {
    if (b?.cliente_id && !mapaCandidatos.has(b.cliente_id)) {
      mapaCandidatos.set(b.cliente_id, { id: b.cliente_id, nome: b.cliente_nome || b.cliente_id, status: "ativo" });
    }
  }

  // Indexa onboardings por clienteId inserido na carteira e por nome normalizado
  const onbPorCliId = new Map();
  const onbPorNome = new Map();
  for (const r of onbRows || []) {
    const o = { ...(r.data || {}), id: r.id };
    const cidIns = String(o.carteira?.inserido?.id || o.clienteId || "").trim();
    if (cidIns && !onbPorCliId.has(cidIns)) onbPorCliId.set(cidIns, o);
    const n1 = normalizarNomeEmpresa(o.nome);
    const n2 = normalizarNomeEmpresa(o.ficha?.razao);
    if (n1 && !onbPorNome.has(n1)) onbPorNome.set(n1, o);
    if (n2 && !onbPorNome.has(n2)) onbPorNome.set(n2, o);
  }

  // Indexa contratos por clienteId e por contraparte normalizada
  const contPorCliId = new Map();
  const contPorNome = new Map();
  for (const c of contratos || []) {
    if (!c) continue;
    const cid = String(c.clienteId || "").trim();
    if (cid && !contPorCliId.has(cid)) contPorCliId.set(cid, c);
    const nm = normalizarNomeEmpresa(c.contraparte);
    if (nm && !contPorNome.has(nm)) contPorNome.set(nm, c);
  }

  let importados = 0;
  const todosClientesParaMatch = [...(existentesRows || []).map(r => ({ id: r.id, nome: r.nome, razaoSocial: r.razao_social }))];

  for (const [cid, base] of mapaCandidatos.entries()) {
    if (idsExistentes.has(cid)) continue;
    const nmNorm = normalizarNomeEmpresa(base.nome);
    const onb = onbPorCliId.get(cid) || (nmNorm ? onbPorNome.get(nmNorm) : null) || null;
    const rzNorm = normalizarNomeEmpresa(onb?.ficha?.razao);
    const cont =
      contPorCliId.get(cid) ||
      (nmNorm ? contPorNome.get(nmNorm) : null) ||
      (rzNorm ? contPorNome.get(rzNorm) : null) ||
      null;
    const sem = montarSementeCliente({ id: cid, base, onboarding: onb, contrato: cont });
    if (!sem.id || !sem.nome) continue;

    await db`
      INSERT INTO clientes_cadastro (
        id, nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status, contatos,
        atendimento_nome, social_nome, gestor_trafego_nome,
        links, comercial, backfill_em
      )
      VALUES (
        ${sem.id}, ${sem.nome}, ${sem.nomeFantasia}, ${sem.razaoSocial}, ${sem.documento}, ${sem.segmento},
        ${sem.endereco}, ${sem.cidade}, ${sem.uf}, ${sem.status}, ${JSON.stringify(sem.contatos)}::jsonb,
        ${sem.atendimentoNome}, ${sem.socialNome}, ${sem.gestorTrafegoNome},
        ${JSON.stringify(sem.links)}::jsonb, ${JSON.stringify(sem.comercial)}::jsonb, now()
      )
      ON CONFLICT (id) DO NOTHING
    `;
    importados++;
    todosClientesParaMatch.push({ id: sem.id, nome: sem.nome, razaoSocial: sem.razaoSocial });
  }

  // Vincula automaticamente clienteId em contratos antigos cujo nome normalizado case de forma única com o cadastro único
  const porNomeUnico = new Map();
  for (const cli of todosClientesParaMatch) {
    for (const raw of [cli.nome, cli.razaoSocial]) {
      const k = normalizarNomeEmpresa(raw);
      if (!k) continue;
      if (!porNomeUnico.has(k)) porNomeUnico.set(k, cli.id);
      else if (porNomeUnico.get(k) !== cli.id) porNomeUnico.set(k, "__ambiguo__");
    }
  }

  let contratosVinculados = 0;
  for (const c of contratos || []) {
    if (!c?.id || String(c.clienteId || "").trim()) continue;
    const k = normalizarNomeEmpresa(c.contraparte);
    const matchId = k ? porNomeUnico.get(k) : null;
    if (matchId && matchId !== "__ambiguo__") {
      await gravarContrato(c.id, { ...c, clienteId: matchId });
      contratosVinculados++;
    }
  }

  return { importados, contratosVinculados };
}

// Cria ou enriquece campos vazios em clientes_cadastro a partir de um Onboarding (usado ao anexar/ler contrato).
export async function sincronizarClienteDoOnboarding(onboarding, { db = sql } = {}) {
  const cid = String(onboarding?.carteira?.inserido?.id || onboarding?.clienteId || "").trim();
  if (!cid) return { sincronizado: false };

  const sem = montarSementeCliente({ id: cid, base: { id: cid, nome: onboarding?.nome }, onboarding });
  const atuais = await db`SELECT * FROM clientes_cadastro WHERE id = ${cid} LIMIT 1`;

  if (!atuais.length) {
    await db`
      INSERT INTO clientes_cadastro (
        id, nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status, contatos,
        atendimento_nome, social_nome, gestor_trafego_nome,
        links, comercial, backfill_em
      )
      VALUES (
        ${sem.id}, ${sem.nome}, ${sem.nomeFantasia}, ${sem.razaoSocial}, ${sem.documento}, ${sem.segmento},
        ${sem.endereco}, ${sem.cidade}, ${sem.uf}, 'ativo', ${JSON.stringify(sem.contatos)}::jsonb,
        ${sem.atendimentoNome}, ${sem.socialNome}, ${sem.gestorTrafegoNome},
        ${JSON.stringify(sem.links)}::jsonb, ${JSON.stringify(sem.comercial)}::jsonb, now()
      )
      ON CONFLICT (id) DO NOTHING
    `;
    return { sincronizado: true, criado: true, clienteId: cid };
  }

  const at = atuais[0];
  const pick = (atualV, novoV) => (String(atualV || "").trim() ? atualV : novoV);
  const linksAt = at.links || {};
  const linksNovos = {
    instagram: pick(linksAt.instagram, sem.links.instagram),
    outrasRedes: pick(linksAt.outrasRedes, sem.links.outrasRedes),
    site: pick(linksAt.site, sem.links.site),
    googleMaps: pick(linksAt.googleMaps, sem.links.googleMaps),
    pastaDrive: pick(linksAt.pastaDrive, sem.links.pastaDrive),
    grupoWhatsapp: pick(linksAt.grupoWhatsapp, sem.links.grupoWhatsapp),
    docAcessos: pick(linksAt.docAcessos, sem.links.docAcessos),
  };
  const contAt = at.contatos || {};
  const mergeBloco = (a = {}, b = {}) => {
    const out = { ...b, ...a };
    for (const k of Object.keys(b)) out[k] = pick(a[k], b[k]);
    return out;
  };
  const contatosNovos = {
    decisor: mergeBloco(contAt.decisor, sem.contatos.decisor),
    aprovacaoPecas: mergeBloco(contAt.aprovacaoPecas, sem.contatos.aprovacaoPecas),
    financeiro: mergeBloco(contAt.financeiro, sem.contatos.financeiro),
  };
  const comAt = at.comercial || {};
  const comercialNovo = {
    valorFeeMensal: comAt.valorFeeMensal != null ? comAt.valorFeeMensal : sem.comercial.valorFeeMensal,
    tipoContrato: pick(comAt.tipoContrato, sem.comercial.tipoContrato),
    formaPagamento: pick(comAt.formaPagamento, sem.comercial.formaPagamento),
    diaPagamento: comAt.diaPagamento != null ? comAt.diaPagamento : sem.comercial.diaPagamento,
    indiceReajuste: pick(comAt.indiceReajuste, sem.comercial.indiceReajuste),
    inicioRelacionamento: pick(comAt.inicioRelacionamento, sem.comercial.inicioRelacionamento),
    observacoesComerciais: pick(comAt.observacoesComerciais, sem.comercial.observacoesComerciais),
  };

  await db`
    UPDATE clientes_cadastro
    SET nome_fantasia = ${pick(at.nome_fantasia, sem.nomeFantasia)},
        razao_social = ${pick(at.razao_social, sem.razaoSocial)},
        documento = ${pick(at.documento, sem.documento)},
        segmento = ${pick(at.segmento, sem.segmento)},
        endereco = ${pick(at.endereco, sem.endereco)},
        cidade = ${pick(at.cidade, sem.cidade)},
        uf = ${pick(at.uf, sem.uf)},
        atendimento_nome = ${pick(at.atendimento_nome, sem.atendimentoNome)},
        social_nome = ${pick(at.social_nome, sem.socialNome)},
        gestor_trafego_nome = ${pick(at.gestor_trafego_nome, sem.gestorTrafegoNome)},
        contatos = ${JSON.stringify(contatosNovos)}::jsonb,
        links = ${JSON.stringify(linksNovos)}::jsonb,
        comercial = ${JSON.stringify(comercialNovo)}::jsonb,
        excluido = false,
        atualizado_em = now()
    WHERE id = ${cid}
  `;
  return { sincronizado: true, criado: false, clienteId: cid };
}
