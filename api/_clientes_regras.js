// Regras puras e filtros de sigilo por perfil para o Cadastro único de clientes (Task #24).
import { perfilDe } from "./_modules.js";

export const STATUS_CLIENTE = [
  { id: "ativo", rotulo: "Ativo" },
  { id: "inativo", rotulo: "Inativo" },
];

export const UFS_BRASIL = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

const limpar = (v, max = 300) => String(v ?? "").trim().slice(0, max);
const dataIsoValida = d => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d || ""));

export const idClienteCadastroValido = id =>
  typeof id === "string" && /^[A-Za-z0-9_\-.]{1,120}$/.test(id) && id !== "." && id !== "..";

// Permissões de leitura/edição por perfil (aplicadas no servidor antes de enviar JSON ao cliente):
// - Bloco comercial e contratos: exclusivo para Gestão e Mestre.
// - Contato financeiro do cliente: Gestão, Mestre e Atendimento (oculto para Social Media, DA e Coordenação).
// - Edição operacional do cadastro: Mestre, Gestão, Coordenação, Atendimento e Social Media (DA somente leitura).
export const podeVerComercialCliente = u => ["mestre", "gestao"].includes(perfilDe(u));
export const podeVerContatoFinanceiro = u => ["mestre", "gestao", "atendimento"].includes(perfilDe(u));
export const podeEditarCadastroCliente = u => ["mestre", "gestao", "coordenador", "atendimento", "social"].includes(perfilDe(u));

export function formatarDocumentoCliente(bruto) {
  const txt = limpar(bruto, 40);
  if (!txt) return { ok: true, valor: "" };
  const dig = txt.replace(/\D/g, "");
  if (dig.length === 11) {
    return {
      ok: true,
      valor: dig.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4"),
    };
  }
  if (dig.length === 14) {
    return {
      ok: true,
      valor: dig.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5"),
    };
  }
  return {
    ok: false,
    code: "documento_invalido",
    campo: "documento",
    erro: "Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido.",
  };
}

// Regra crítica da Task #24: senhas nunca entram na Central — apenas o link https:// do documento de acessos.
export function validarLinkDocAcessos(bruto) {
  const txt = limpar(bruto, 600);
  if (!txt) return { ok: true, valor: "" };
  if (/\s/.test(txt) || !/^https:\/\//i.test(txt)) {
    return {
      ok: false,
      code: "doc_acessos_apenas_link",
      campo: "docAcessos",
      erro: "Senhas não são permitidas na Central. Cole apenas o link https:// do documento de acessos.",
    };
  }
  let url;
  try {
    url = new URL(txt);
  } catch {
    return {
      ok: false,
      code: "doc_acessos_invalido",
      campo: "docAcessos",
      erro: "Link do documento de acessos inválido. Use um endereço https:// válido.",
    };
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    return {
      ok: false,
      code: "doc_acessos_credenciais",
      campo: "docAcessos",
      erro: "O link de acessos não pode conter usuário ou senha embutidos.",
    };
  }
  if (/(?:^|[?&])(senha|password|pass|pwd)=/i.test(url.search)) {
    return {
      ok: false,
      code: "doc_acessos_senha_query",
      campo: "docAcessos",
      erro: "Senhas não são permitidas no link do documento de acessos.",
    };
  }
  return { ok: true, valor: url.toString() };
}

export function normalizarLinkSeguro(bruto, { permitirArroba = false } = {}) {
  const txt = limpar(bruto, 600);
  if (!txt) return "";
  if (/^(javascript|data|vbscript):/i.test(txt)) return "";
  if (permitirArroba && /^@[A-Za-z0-9._]{1,60}$/.test(txt)) return txt;
  return txt;
}

function normalizarBlocoContato(c, extras = []) {
  const obj = c && typeof c === "object" ? c : {};
  const base = {
    nome: limpar(obj.nome, 140),
    telefone: limpar(obj.telefone, 60),
    email: limpar(obj.email, 160).toLowerCase(),
  };
  for (const k of extras) {
    base[k] = limpar(obj[k], 100);
  }
  return base;
}

export function normalizarContatosCliente(bruto = {}) {
  const c = bruto && typeof bruto === "object" ? bruto : {};
  return {
    decisor: normalizarBlocoContato(c.decisor, ["cargo"]),
    aprovacaoPecas: normalizarBlocoContato(c.aprovacaoPecas, ["canalPreferido"]),
    financeiro: normalizarBlocoContato(c.financeiro),
  };
}

export function normalizarLinksCliente(bruto = {}) {
  const l = bruto && typeof bruto === "object" ? bruto : {};
  const vDoc = validarLinkDocAcessos(l.docAcessos);
  if (!vDoc.ok) return vDoc;
  return {
    ok: true,
    valor: {
      instagram: normalizarLinkSeguro(l.instagram, { permitirArroba: true }),
      outrasRedes: limpar(l.outrasRedes, 400),
      site: normalizarLinkSeguro(l.site),
      googleMaps: normalizarLinkSeguro(l.googleMaps),
      pastaDrive: normalizarLinkSeguro(l.pastaDrive),
      grupoWhatsapp: normalizarLinkSeguro(l.grupoWhatsapp),
      docAcessos: vDoc.valor,
    },
  };
}

export function parseValorMonetarioOpcional(v) {
  if (v === undefined || v === null || String(v).trim() === "") return null;
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : NaN;
  let s = String(v).trim().replace(/^R\$\s*/i, "").replace(/\s+/g, "");
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
}

export function normalizarComercialCliente(bruto = {}) {
  const c = bruto && typeof bruto === "object" ? bruto : {};
  const valor = parseValorMonetarioOpcional(c.valorFeeMensal);
  if (Number.isNaN(valor)) {
    return {
      ok: false,
      code: "valor_invalido",
      campo: "valorFeeMensal",
      erro: "Valor de fee mensal inválido.",
    };
  }
  let diaPagamento = null;
  if (c.diaPagamento !== undefined && c.diaPagamento !== null && String(c.diaPagamento).trim() !== "") {
    const d = parseInt(String(c.diaPagamento), 10);
    if (!Number.isFinite(d) || d < 1 || d > 31) {
      return {
        ok: false,
        code: "dia_pagamento_invalido",
        campo: "diaPagamento",
        erro: "O dia de pagamento deve estar entre 1 e 31.",
      };
    }
    diaPagamento = d;
  }
  const iniBruto = limpar(c.inicioRelacionamento, 10);
  if (iniBruto && !dataIsoValida(iniBruto)) {
    return {
      ok: false,
      code: "inicio_invalido",
      campo: "inicioRelacionamento",
      erro: "Data de início do relacionamento inválida.",
    };
  }
  return {
    ok: true,
    valor: {
      valorFeeMensal: valor,
      tipoContrato: limpar(c.tipoContrato, 80),
      formaPagamento: limpar(c.formaPagamento, 100),
      diaPagamento,
      indiceReajuste: limpar(c.indiceReajuste, 60),
      inicioRelacionamento: iniBruto,
      observacoesComerciais: limpar(c.observacoesComerciais, 2000),
    },
  };
}

export function validarCadastroClienteInput(input = {}, { permitirComercial = false } = {}) {
  const b = input && typeof input === "object" ? input : {};
  const nome = limpar(b.nome, 140);
  if (!nome) {
    return { ok: false, code: "nome_obrigatorio", campo: "nome", erro: "Informe o nome do cliente." };
  }

  const docRes = formatarDocumentoCliente(b.documento);
  if (!docRes.ok) return docRes;

  const ufBruta = limpar(b.uf, 4).toUpperCase();
  if (ufBruta && !UFS_BRASIL.includes(ufBruta)) {
    return { ok: false, code: "uf_invalida", campo: "uf", erro: "UF inválida." };
  }

  const statusBruto = limpar(b.status || "ativo", 20).toLowerCase();
  const status = STATUS_CLIENTE.some(s => s.id === statusBruto) ? statusBruto : null;
  if (!status) {
    return { ok: false, code: "status_invalido", campo: "status", erro: "Status do cliente inválido." };
  }

  const linksRes = normalizarLinksCliente(b.links);
  if (!linksRes.ok) return linksRes;

  let comercial = null;
  if (permitirComercial && b.comercial !== undefined) {
    const comRes = normalizarComercialCliente(b.comercial);
    if (!comRes.ok) return comRes;
    comercial = comRes.valor;
  }

  return {
    ok: true,
    dados: {
      nome: nome.toUpperCase(),
      nomeFantasia: limpar(b.nomeFantasia, 160),
      razaoSocial: limpar(b.razaoSocial, 200),
      documento: docRes.valor,
      segmento: limpar(b.segmento, 140),
      endereco: limpar(b.endereco, 300),
      cidade: limpar(b.cidade, 100),
      uf: ufBruta,
      status,
      contatos: normalizarContatosCliente(b.contatos),
      atendimentoLogin: limpar(b.atendimentoLogin, 80),
      atendimentoNome: limpar(b.atendimentoNome, 120),
      socialLogin: limpar(b.socialLogin, 80),
      socialNome: limpar(b.socialNome, 120),
      diretorArteLogin: limpar(b.diretorArteLogin, 80),
      diretorArteNome: limpar(b.diretorArteNome, 120),
      gestorTrafegoNome: limpar(b.gestorTrafegoNome, 120),
      links: linksRes.valor,
      comercial,
    },
  };
}

export function calcularCompletudeCadastro(c = {}) {
  const contatos = c.contatos || {};
  const links = c.links || {};
  const checks = [
    Boolean(limpar(c.razaoSocial ?? c.razao_social)),
    Boolean(limpar(c.documento)),
    Boolean(limpar(c.cidade) && limpar(c.uf)),
    Boolean(limpar(c.segmento)),
    Boolean(limpar(contatos.decisor?.nome) || limpar(contatos.decisor?.telefone) || limpar(contatos.decisor?.email)),
    Boolean(limpar(contatos.aprovacaoPecas?.nome) || limpar(contatos.aprovacaoPecas?.telefone)),
    Boolean(limpar(c.atendimentoNome ?? c.atendimento_nome)),
    Boolean(limpar(links.instagram) || limpar(links.site)),
    Boolean(limpar(links.pastaDrive)),
    Boolean(limpar(links.docAcessos)),
  ];
  const preenchidos = checks.filter(Boolean).length;
  const total = checks.length;
  const percentual = Math.round((preenchidos / total) * 100);
  const status = preenchidos === 0 ? "vazio" : preenchidos === total ? "completo" : "parcial";
  return { preenchidos, total, percentual, status };
}

// Serializa uma linha de clientes_cadastro aplicando o filtro de sigilo por perfil do usuário logado.
export function serializarClienteParaPerfil(row, usuario) {
  if (!row) return null;
  const verComercial = podeVerComercialCliente(usuario);
  const verFin = podeVerContatoFinanceiro(usuario);
  const contatosNorm = normalizarContatosCliente(row.contatos);
  const linksRes = normalizarLinksCliente(row.links);
  const linksNorm = linksRes.ok
    ? linksRes.valor
    : {
        instagram: normalizarLinkSeguro(row.links?.instagram, { permitirArroba: true }),
        outrasRedes: limpar(row.links?.outrasRedes, 400),
        site: normalizarLinkSeguro(row.links?.site),
        googleMaps: normalizarLinkSeguro(row.links?.googleMaps),
        pastaDrive: normalizarLinkSeguro(row.links?.pastaDrive),
        grupoWhatsapp: normalizarLinkSeguro(row.links?.grupoWhatsapp),
        docAcessos: "",
      };

  const contatosFiltrados = {
    decisor: contatosNorm.decisor,
    aprovacaoPecas: contatosNorm.aprovacaoPecas,
    ...(verFin ? { financeiro: contatosNorm.financeiro } : {}),
  };

  let comercialFiltrado = undefined;
  if (verComercial) {
    const comRes = normalizarComercialCliente(row.comercial);
    comercialFiltrado = comRes.ok
      ? comRes.valor
      : { valorFeeMensal: null, tipoContrato: "", formaPagamento: "", diaPagamento: null, indiceReajuste: "", inicioRelacionamento: "", observacoesComerciais: "" };
  }

  const base = {
    id: row.id,
    nome: row.nome || row.id,
    nomeFantasia: row.nome_fantasia || "",
    razaoSocial: row.razao_social || "",
    documento: row.documento || "",
    segmento: row.segmento || "",
    endereco: row.endereco || "",
    cidade: row.cidade || "",
    uf: row.uf || "",
    status: row.status || "ativo",
    contatos: contatosFiltrados,
    atendimentoLogin: row.atendimento_login || "",
    atendimentoNome: row.atendimento_nome || "",
    socialLogin: row.social_login || "",
    socialNome: row.social_nome || "",
    diretorArteLogin: row.diretor_arte_login || "",
    diretorArteNome: row.diretor_arte_nome || "",
    gestorTrafegoNome: row.gestor_trafego_nome || "",
    links: linksNorm,
    ...(verComercial ? { comercial: comercialFiltrado } : {}),
    completudeCadastro: calcularCompletudeCadastro({
      razao_social: row.razao_social,
      documento: row.documento,
      cidade: row.cidade,
      uf: row.uf,
      segmento: row.segmento,
      contatos: contatosNorm,
      atendimento_nome: row.atendimento_nome,
      links: linksNorm,
    }),
    atualizadoPorNome: row.atualizado_por_nome || "",
    criadoEm: row.criado_em ? new Date(row.criado_em).toISOString() : null,
    atualizadoEm: row.atualizado_em ? new Date(row.atualizado_em).toISOString() : null,
  };

  return base;
}
