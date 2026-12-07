// 03 Administrativo (só mestre e gestão): contratos, pessoal e férias (assinatura de documentos arquivada).
// Dados em m/administrativo/<colecao>/<id>, servidos só por aqui (nunca pela sincronização geral).
// Toda consulta ou alteração de Pessoal vai para a tabela auditoria.
import crypto from "node:crypto";
import { sql, ehGestao, forgetUser } from "./_lib.js";
import { corpo, exigirMetodo as so, quem } from "./_http.js";
import { hojeSP, somarMeses, somarDias, diasEntre } from "./_datas.js";
import { listar, ler, gravar, apagar, auditar, novoId, idValido, clientesCarteira, txt, dataIso, num } from "./_mdados.js";
import { decodificar, guardar, enviar, extensao, nomeSeguro, lerArquivo, linkTemporario } from "./_arquivos.js";
import { enviarArquivoDrive, googleConfigurado, emailContaServico } from "./_google.js";
import { perguntarJSON, iaDisponivel, ErroIA, MSG_IA } from "./_ia.js";
import { cruzarCarteiraComContratos, atualizarAvisoContratosFaltantes } from "./_adm_contratos.js";
import { MODELOS_CONTRATACAO, normalizarModeloContratacao, pessoaAtiva, decimoTerceiro, calcularProjecaoFeriasClt } from "./_adm_pessoal.js";

const M = "administrativo";
const TIPOS_CONTRATO = ["Fee mensal", "Job", "Prestação de serviço", "Fornecedor", "Locação", "Outro"];

// ---------- Datas ----------
export { hojeSP, somarMeses };
// Data final padrão: início + prazo em meses - 1 dia (ex.: 01/01/2026 + 12 meses -> 31/12/2026).
export const dataFinalPadrao = (inicio, prazo) => (inicio && prazo > 0 ? somarDias(somarMeses(inicio, prazo), -1) : "");

// ---------- Contratos: status ----------
// vigente: faltam mais de 60 dias
// vencendo: faltam 60 dias ou menos, e há renovação automática ou a gestão já decidiu não renovar
// pendente_renovacao: vencendo ou vencido, sem renovação automática e sem decisão/renovação registrada
// vencido: passou da data final e a gestão marcou "não renovar"
// renovado_automaticamente: passou da data final com renovação automática (o próximo vencimento é recalculado)
export function statusContrato(c, hoje = hojeSP()) {
  if (!c.dataFinal) return { status: "vigente", dias: null, proximoVencimento: "" };
  const dias = diasEntre(hoje, c.dataFinal);
  if (dias < 0) {
    if (c.renovacaoAutomatica && c.prazoMeses > 0) {
      let prox = c.dataFinal;
      for (let i = 0; i < 600 && prox < hoje; i++) prox = dataFinalPadrao(somarDias(prox, 1), c.prazoMeses);
      return { status: "renovado_automaticamente", dias, proximoVencimento: prox };
    }
    return { status: c.naoRenovar ? "vencido" : "pendente_renovacao", dias, proximoVencimento: "" };
  }
  if (dias <= 60) return { status: c.renovacaoAutomatica || c.naoRenovar ? "vencendo" : "pendente_renovacao", dias, proximoVencimento: c.dataFinal };
  return { status: "vigente", dias, proximoVencimento: c.dataFinal };
}
// Sem datas (ex.: veio do onboarding sem leitura completa): status "sem_datas" até a gestão completar.
const comStatus = c => ({ ...c, ...(c.dataFinal || c.inicio ? statusContrato(c) : { status: "sem_datas", dias: null, proximoVencimento: "" }),
  arquivo: c.arquivo ? { nome: c.arquivo.nome, tamanho: c.arquivo.tamanho } : null, arquivosAnteriores: (c.arquivosAnteriores || []).map(a => ({ nome: a.nome, em: a.em })) });

// ---------- IGP-M (Banco Central, SGS série 189: IGP-M, variação % mensal, FGV) ----------
const SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.189/dados";
const br = isoData => isoData.split("-").reverse().join("/");
export async function buscarIgpm(desdeMes, hoje = hojeSP()) {
  const url = `${SGS}?formato=json&dataInicial=${br(desdeMes + "-01")}&dataFinal=${br(hoje)}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!r.ok) throw new Error("bcb " + r.status);
    const lista = await r.json();
    if (!Array.isArray(lista)) throw new Error("bcb formato");
    const meses = lista.map(x => ({ mes: String(x.data).split("/").reverse().slice(0, 2).join("-"), valor: Number(String(x.valor).replace(",", ".")) }))
      .filter(x => /^\d{4}-\d{2}$/.test(x.mes) && Number.isFinite(x.valor) && x.mes >= desdeMes);
    return { meses, ...acumular(meses) };
  } finally { clearTimeout(t); }
}
// Acumulado composto: (1 + v1/100) x (1 + v2/100) x ... - 1
export function acumular(meses) {
  const f = meses.reduce((a, x) => a * (1 + x.valor / 100), 1);
  return { acumulado: Math.round((f - 1) * 1e6) / 1e4, de: meses[0]?.mes || "", ate: meses[meses.length - 1]?.mes || "" };
}

// ---------- 13º salário (reexportado de _adm_pessoal.js) ----------
export { decimoTerceiro };

// ---------- Ajudas ----------
const agora = () => new Date().toISOString();
const semChave = a => (a ? { nome: a.nome, tamanho: a.tamanho, em: a.em || "", por: a.por || null } : null);

// ---------- Contratos ----------
async function contratos(u, req, res) {
  const hoje = hojeSP();
  const [listaBruta, clientesCart, cadRows] = await Promise.all([
    listar(M, "contratos"),
    clientesCarteira(),
    sql`SELECT id, nome, razao_social, status FROM clientes_cadastro WHERE NOT excluido ORDER BY nome`.catch(() => []),
  ]);
  const mapaCli = new Map((clientesCart || []).map(c => [c.id, { ...c }]));
  for (const r of cadRows || []) {
    const prev = mapaCli.get(r.id);
    if (prev) prev.razaoSocial = r.razao_social || "";
    else if (r.status !== "inativo") mapaCli.set(r.id, { id: r.id, nome: r.nome, razaoSocial: r.razao_social || "", atendimento: "" });
  }
  const clientesCadastro = [...mapaCli.values()].sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));
  const lista = listaBruta.map(comStatus).sort((a, b) => (a.dataFinal || "9").localeCompare(b.dataFinal || "9"));
  const conta = s => lista.filter(c => c.status === s).length;
  const { faltantes } = cruzarCarteiraComContratos(clientesCart, lista, hoje);
  return res.json({ contratos: lista, tipos: TIPOS_CONTRATO, clientes: clientesCadastro, hoje,
    ia: iaDisponivel(),
    faltantes: faltantes.length,
    clientesSemContrato: faltantes,
    alertas: { vencendo: conta("vencendo"), vencidos: conta("vencido"), pendentes: conta("pendente_renovacao"),
      proximos: lista.filter(c => c.proximoVencimento && c.proximoVencimento >= hoje).sort((a, b) => a.proximoVencimento.localeCompare(b.proximoVencimento)).slice(0, 5)
        .map(c => ({ id: c.id, contraparte: c.contraparte, proximoVencimento: c.proximoVencimento, status: c.status })) } });
}
async function contratoSalvar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const atual = b.id ? await ler(M, "contratos", b.id) : null;
  if (b.id && !atual) return res.status(404).json({ code: "nao_encontrado" });
  const c = {
    ...(atual || { criadoEm: agora(), criadoPor: quem(u), historico: [] }),
    contraparte: txt(b.contraparte, 200), clienteId: txt(b.clienteId, 120), tipo: txt(b.tipo, 60),
    valorMensal: num(b.valorMensal), inicio: dataIso(b.inicio), prazoMeses: Math.max(0, Math.min(600, parseInt(b.prazoMeses, 10) || 0)),
    renovacaoAutomatica: !!b.renovacaoAutomatica, ultimoReajuste: dataIso(b.ultimoReajuste), obs: txt(b.obs, 3000),
  };
  c.dataFinal = dataIso(b.dataFinal) || dataFinalPadrao(c.inicio, c.prazoMeses);
  if (!c.contraparte || !c.inicio || !c.prazoMeses || c.valorMensal == null || c.valorMensal < 0) return res.status(400).json({ code: "campos", msg: "Preencha contraparte, início, prazo e valor mensal." });
  if (!atual && !b.arquivo) return res.status(400).json({ code: "sem_arquivo", msg: "Anexe o arquivo do contrato." });
  if (b.arquivo) {
    const nome = txt(b.arquivo.nome, 150);
    const { buf, erro } = decodificar(b.arquivo.b64, nome);
    if (erro) return res.status(400).json({ code: erro });
    const g = await guardar(`administrativo/contratos/${novoId()}-${nomeSeguro(nome)}`, buf, nome);
    c.arquivo = { chave: g.chave, nome, tamanho: g.tamanho, em: agora(), por: quem(u) };
  }
  c.atualizadoEm = agora(); c.atualizadoPor = quem(u);
  const id = b.id || novoId();
  await gravar(M, "contratos", id, c);
  await auditar(u, M, atual ? "contrato.alterar" : "contrato.criar", id);
  await atualizarAvisoContratosFaltantes({ db: sql, listarClientes: clientesCarteira, listarContratos: () => listar(M, "contratos") }).catch(() => {});
  return res.json({ ok: true, contrato: comStatus({ ...c, id }) });
}
// ---------- Contrato vindo do onboarding (instrução 10) ----------
// Chamado pelo servidor a partir da rota do onboarding (o Atendimento continua sem acesso à coleção de contratos).
// Um contrato por onboarding (id estável "onb-<onboardingId>"): subir de novo atualiza o mesmo (nova versão do arquivo).
// Nunca sobrescreve o que a gestão já preencheu; nasce (ou volta) como "a conferir". Auditoria sem valores.
const idOnb = onbId => "onb-" + String(onbId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
export async function contratoDoOnboarding(o, u, { origem = "onboarding" } = {}) {
  const f = o.ficha || {};
  const id = idOnb(o.id), atual = await ler(M, "contratos", id), em = agora();
  const inicio = dataIso(f.inicio) || dataIso(f.assinatura);
  const prazo = Math.max(0, Math.min(600, parseInt(f.vigencia, 10) || 0));
  const lido = {
    contraparte: txt(f.razao || o.nome, 200), clienteId: txt(o.carteira?.inserido?.id, 120), tipo: "",
    valorMensal: f.valorMensal === undefined || f.valorMensal === null || f.valorMensal === "" ? null : num(f.valorMensal), inicio, prazoMeses: prazo, renovacaoAutomatica: f.renovacaoAutomatica === "sim",
    dataFinal: dataIso(f.dataFinal) || dataFinalPadrao(inicio, prazo), ultimoReajuste: dataIso(f.dataReajuste) || inicio,
    linkContrato: /^https?:\/\//.test(o.links?.contrato || "") ? txt(o.links.contrato, 600) : "",
  };
  const arquivo = o.contratoPdf?.chave ? { chave: o.contratoPdf.chave, nome: o.contratoPdf.nome, tamanho: o.contratoPdf.tamanho, em: o.contratoPdf.em, por: o.contratoPdf.por } : null;
  let c, acao;
  if (!atual) {
    c = { ...lido, obs: `Veio do onboarding de ${o.nome || o.id}. Conferir os dados.`, origem: "onboarding", onboardingId: o.id, conferido: false,
      arquivo, arquivosAnteriores: [], criadoEm: em, criadoPor: quem(u), historico: [{ tipo: "onboarding", acao: "criado", em, por: quem(u) }] };
    acao = "criado";
  } else {
    c = { ...atual };
    let mudou = false;
    for (const [k, v] of Object.entries(lido)) {
      const vazio = c[k] == null || c[k] === "" || (k === "prazoMeses" && !c[k]);
      if (vazio && v !== "" && v != null && !(k === "prazoMeses" && !v)) { c[k] = v; mudou = true; }
    }
    if (arquivo && arquivo.chave !== c.arquivo?.chave) {
      if (c.arquivo) c.arquivosAnteriores = [...(c.arquivosAnteriores || []), c.arquivo];
      c.arquivo = arquivo; mudou = true;
    }
    if (!mudou) return { id, acao: "sem_mudanca", em: atual.atualizadoEm || atual.criadoEm };
    c.conferido = false;
    c.historico = [...(c.historico || []), { tipo: "onboarding", acao: "atualizado", em, por: quem(u) }];
    acao = "atualizado";
  }
  c.atualizadoEm = em; c.atualizadoPor = quem(u);
  await gravar(M, "contratos", id, c);
  await auditar(u, M, "contrato.onboarding." + acao, id, { onboarding: o.id, origem });
  await atualizarAvisoContratosFaltantes({ db: sql, listarClientes: clientesCarteira, listarContratos: () => listar(M, "contratos") }).catch(() => {});
  return { id, acao, em };
}
// Gestão: importa os contratos dos onboardings que já têm contrato anexado (PDF guardado ou link), sem duplicar.
async function contratosImportar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const obs = await sql`SELECT id, data FROM docs WHERE parent = 'onboarding' AND NOT deleted`;
  let criados = 0, existentes = 0, semContrato = 0;
  for (const r of obs) {
    const o = { ...r.data, id: r.id };
    if (!o.contratoPdf?.chave && !/^https?:\/\//.test(o.links?.contrato || "")) { semContrato++; continue; }
    if (await ler(M, "contratos", idOnb(o.id))) { existentes++; continue; }
    await contratoDoOnboarding(o, u, { origem: "importacao" }); criados++;
  }
  return res.json({ ok: true, criados, existentes, semContrato });
}
async function contratoConferir(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  const c = await ler(M, "contratos", id);
  if (!c) return res.status(404).json({ code: "nao_encontrado" });
  if (!c.inicio || !c.prazoMeses || c.valorMensal == null || !c.tipo) return res.status(400).json({ code: "campos", msg: "Antes de confirmar, complete tipo, valor mensal, início e prazo (Editar)." });
  c.conferido = true; c.conferidoEm = agora(); c.conferidoPor = quem(u);
  c.historico = [...(c.historico || []), { tipo: "conferido", em: c.conferidoEm, por: quem(u) }];
  await gravar(M, "contratos", id, c);
  await auditar(u, M, "contrato.conferido", id);
  await atualizarAvisoContratosFaltantes({ db: sql, listarClientes: clientesCarteira, listarContratos: () => listar(M, "contratos") }).catch(() => {});
  return res.json({ ok: true, contrato: comStatus({ ...c, id }) });
}
async function contratoExcluir(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  if (!(await ler(M, "contratos", id))) return res.status(404).json({ code: "nao_encontrado" });
  await apagar(M, "contratos", id);
  await auditar(u, M, "contrato.excluir", id);
  return res.json({ ok: true });
}
async function contratoArquivo(u, req, res) {
  const c = await ler(M, "contratos", String(req.query.id || ""));
  if (!c || !c.arquivo) return res.status(404).json({ code: "sem_arquivo" });
  // Arquivos grandes (ex.: PDF do onboarding): link temporário direto do armazenamento, depois de conferir a permissão.
  let url = null; try { url = await linkTemporario(c.arquivo.chave); } catch { url = null; }
  if (url) { res.statusCode = 302; res.setHeader("location", url); res.setHeader("cache-control", "private, no-store"); return res.end(); }
  return enviar(res, c.arquivo.chave, c.arquivo.nome, req.query.ver === "1");
}
async function igpm(u, req, res) {
  const desde = String(req.query.desde || "");
  if (!/^\d{4}-\d{2}$/.test(desde) || desde > hojeSP().slice(0, 7)) return res.status(400).json({ code: "periodo" });
  try {
    const r = await buscarIgpm(desde);
    if (!r.meses.length) return res.status(502).json({ code: "igpm_sem_dados", manual: true });
    return res.json({ fonte: "Banco Central (SGS 189 - IGP-M)", ...r });
  } catch {
    return res.status(502).json({ code: "igpm_indisponivel", manual: true });
  }
}
async function contratoReajustar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const c = await ler(M, "contratos", b.id);
  if (!c) return res.status(404).json({ code: "nao_encontrado" });
  const pct = num(b.percentual);
  if (pct == null || pct < -50 || pct > 100) return res.status(400).json({ code: "percentual" });
  const anterior = Number(c.valorMensal) || 0;
  const novo = Math.round(anterior * (1 + pct / 100) * 100) / 100;
  const data = dataIso(b.data) || hojeSP();
  c.historico = [...(c.historico || []), { tipo: "reajuste", data, percentual: pct, valorAnterior: anterior, valorNovo: novo,
    fonte: b.fonte === "igpm" ? "igpm" : "manual", sugerido: num(b.sugerido), periodo: txt(b.periodo, 40), por: quem(u), em: agora() }];
  c.valorMensal = novo; c.ultimoReajuste = data; c.atualizadoEm = agora(); c.atualizadoPor = quem(u);
  await gravar(M, "contratos", b.id, c);
  await auditar(u, M, "contrato.reajuste", b.id, { percentual: pct });
  return res.json({ ok: true, contrato: comStatus({ ...c, id: b.id }) });
}
// Renovação: "renovar" estende a data final pelo prazo; "nao_renovar" registra a decisão; "desfazer" tira a decisão.
async function contratoRenovar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const c = await ler(M, "contratos", b.id);
  if (!c) return res.status(404).json({ code: "nao_encontrado" });
  if (b.acao === "renovar") {
    const de = c.dataFinal;
    c.dataFinal = dataIso(b.novaDataFinal) || dataFinalPadrao(somarDias(c.dataFinal, 1), c.prazoMeses);
    c.naoRenovar = false;
    c.historico = [...(c.historico || []), { tipo: "renovacao", de, ate: c.dataFinal, por: quem(u), em: agora() }];
  } else if (b.acao === "nao_renovar") {
    c.naoRenovar = true;
    c.historico = [...(c.historico || []), { tipo: "nao_renovar", por: quem(u), em: agora() }];
  } else if (b.acao === "desfazer") {
    c.naoRenovar = false;
    c.historico = [...(c.historico || []), { tipo: "decisao_desfeita", por: quem(u), em: agora() }];
  } else return res.status(400).json({ code: "acao" });
  c.atualizadoEm = agora(); c.atualizadoPor = quem(u);
  await gravar(M, "contratos", b.id, c);
  await auditar(u, M, "contrato." + b.acao, b.id);
  return res.json({ ok: true, contrato: comStatus({ ...c, id: b.id }) });
}

// ---------- Leitura de contrato com IA (mestre e gestão) ----------
const SISTEMA_CONTRATO_ADM = `Você lê contratos de prestação de serviços, fornecimento, locação ou parceria de uma agência de comunicação (Quinze) e extrai dados estruturados para o sistema de controle administrativo da agência.
Regras:
1. Extraia SOMENTE o que está explícito no contrato. Nunca invente valores ou datas.
2. Identifique a CONTRAPARTE (a outra parte contratante ou contratada com quem a Quinze negocia).
3. Determine o TIPO mais adequado dentre: "Fee mensal", "Job", "Prestação de serviço", "Fornecedor", "Locação", "Outro".
4. VALOR MENSAL: número decimal (ex.: 3500.00). Se o contrato for mensal/recorrente, extraia a parcela mensal. Se for valor global com parcelas, extraia o valor da parcela mensal.
5. DATA DE INÍCIO: formato AAAA-MM-DD da vigência ou assinatura.
6. PRAZO EM MESES: número inteiro de meses de vigência (ex.: 12).
7. DATA FINAL: formato AAAA-MM-DD do término da vigência inicial.
8. RENOVAÇÃO AUTOMÁTICA: boolean (true se houver previsão de renovação/prorrogação automática por igual período, false caso contrário).
9. ÚLTIMO REAJUSTE: data prevista para o primeiro reajuste (formato AAAA-MM-DD) ou a mesma data de início.
10. OBSERVAÇÕES: breve resumo do objeto do contrato e condições de rescisão/aviso prévio (ex.: "Gestão de mídias sociais e tráfego pago. Aviso prévio de 30 dias. Reajuste pelo IGP-M.").

Responda EXCLUSIVAMENTE em formato JSON com esta estrutura:
{
  "contraparte": "Nome da Contraparte" | null,
  "tipo": "Fee mensal" | "Job" | "Prestação de serviço" | "Fornecedor" | "Locação" | "Outro",
  "valorMensal": 0.00 | null,
  "inicio": "AAAA-MM-DD" | null,
  "prazoMeses": 12 | null,
  "dataFinal": "AAAA-MM-DD" | null,
  "renovacaoAutomatica": true | false,
  "ultimoReajuste": "AAAA-MM-DD" | null,
  "obs": "..." | null
}`;

async function contratoLerIA(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!iaDisponivel()) return res.status(503).json({ code: "ia_sem_chave", msg: "A IA ainda não está configurada (falta a chave OPENAI_API_KEY na Vercel)." });
  const b = corpo(req);
  if (!b.arquivo || !b.arquivo.b64) return res.status(400).json({ code: "sem_arquivo", msg: "Envie o arquivo do contrato para leitura." });

  const nome = txt(b.arquivo.nome, 150) || "contrato.pdf";
  const { buf, erro } = decodificar(b.arquivo.b64, nome);
  if (erro) return res.status(400).json({ code: erro, msg: "Arquivo inválido ou muito grande para leitura (limite de 3 MB)." });

  const ext = extensao(nome);
  let docContent = null;
  if (ext === "pdf") {
    docContent = { type: "document", source: { type: "base64", media_type: "application/pdf", data: buf.toString("base64") } };
  } else if (["png", "jpg", "jpeg"].includes(ext)) {
    const mime = ext === "png" ? "image/png" : "image/jpeg";
    docContent = { type: "image", source: { type: "base64", media_type: mime, data: buf.toString("base64") } };
  } else {
    return res.status(400).json({ code: "formato_invalido", msg: "Envie o contrato em formato PDF para leitura com IA." });
  }

  let respostaIA = null;
  try {
    respostaIA = await perguntarJSON(
      SISTEMA_CONTRATO_ADM,
      [docContent, { type: "text", text: "Leia este contrato e extraia os campos solicitados no formato JSON especificado." }],
      2500
    );
  } catch (e) {
    if (e instanceof ErroIA) {
      return res.status(502).json({ code: e.code, msg: MSG_IA[e.code] || "Não foi possível ler o contrato com IA no momento." });
    }
    console.error("[adm] contrato.lerIA erro:", e);
    return res.status(500).json({ code: "ia_erro", msg: "Erro ao processar contrato com a IA: " + (e.message || String(e)) });
  }

  const raw = respostaIA && typeof respostaIA === "object" ? respostaIA : {};

  // Normalização e validação dos dados
  const contraparte = txt(raw.contraparte, 200) || "";
  const tipo = TIPOS_CONTRATO.includes(raw.tipo) ? raw.tipo : "Prestação de serviço";
  const valorMensal = num(raw.valorMensal) ?? null;
  const inicio = dataIso(raw.inicio) || null;
  let prazoMeses = Number.isInteger(raw.prazoMeses) && raw.prazoMeses > 0 && raw.prazoMeses <= 600 ? raw.prazoMeses : null;
  let dataFinal = dataIso(raw.dataFinal) || null;
  if (inicio && prazoMeses && !dataFinal) {
    dataFinal = dataFinalPadrao(inicio, prazoMeses);
  } else if (inicio && dataFinal && !prazoMeses) {
    const [y1, m1] = inicio.split("-").map(Number), [y2, m2] = dataFinal.split("-").map(Number);
    const m = (y2 - y1) * 12 + (m2 - m1);
    if (m > 0 && m <= 600) prazoMeses = m;
  }
  const renovacaoAutomatica = !!raw.renovacaoAutomatica;
  const ultimoReajuste = dataIso(raw.ultimoReajuste) || inicio || null;
  const obs = txt(raw.obs, 3000) || "";

  // Tenta vincular automaticamente a um cliente da Carteira
  const clientes = await clientesCarteira();
  let clienteId = "", clienteNome = "";
  if (contraparte) {
    const cpNorm = contraparte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const match = clientes.find(c => {
      const cliNorm = (c.nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return cliNorm && (cpNorm.includes(cliNorm) || cliNorm.includes(cpNorm));
    });
    if (match) {
      clienteId = match.id;
      clienteNome = match.nome;
    }
  }

  return res.json({
    ok: true,
    arquivo: { nome, tamanho: buf.length },
    dados: {
      contraparte,
      clienteId,
      clienteNome,
      tipo,
      valorMensal,
      inicio,
      prazoMeses,
      dataFinal,
      renovacaoAutomatica,
      ultimoReajuste,
      obs
    }
  });
}

// ---------- Assinatura de documentos ----------
// Instrução 06: o assinado vai para a pasta de assinados do Google Drive (DRIVE_PASTA_ASSINADOS_ID).
// drive_status: pendente (sem integração ou ainda não enviado) -> enviado (com link) ou erro (com a causa curta).
export async function enviarParaDrive(a, buf) {
  if (!googleConfigurado()) return { drive_status: "pendente", drive_erro: "Integração com o Google ainda não configurada." };
  try {
    const arquivo = buf || (await lerArquivo(a.assinadoArquivo.chave));
    if (!arquivo) return { drive_status: "erro", drive_erro: "Arquivo assinado não encontrado no sistema.", drive_em: agora() };
    const f = await enviarArquivoDrive(a.assinadoArquivo.nome, arquivo, a.assinadoArquivo.tipo);
    return { drive_status: "enviado", drive_id: f.id, drive_nome: f.nome, drive_link: f.link, drive_erro: "", drive_em: agora() };
  } catch (e) {
    const causa = e.status === 404 ? "Pasta de assinados não encontrada ou sem acesso para a conta de serviço."
      : e.status === 403 && /quota/i.test(e.message) ? "A conta de serviço não tem espaço no Drive: use uma pasta num Drive compartilhado."
      : e.status === 403 ? "Sem permissão na pasta de assinados (compartilhe com a conta de serviço como Editor)." : e.message;
    return { drive_status: "erro", drive_erro: String(causa).slice(0, 200), drive_em: agora() };
  }
}
const statusAssinatura = (a, hoje = hojeSP()) => (a.assinado ? "assinado" : a.prazo && a.prazo < hoje ? "vencido" : "pendente");
const pubAssinatura = a => ({ ...a, status: statusAssinatura(a), original: semChave(a.original), assinadoArquivo: semChave(a.assinadoArquivo) });
async function assinaturas(u, req, res) {
  const lista = (await listar(M, "assinaturas")).map(pubAssinatura).sort((a, b) => (a.prazo || "9").localeCompare(b.prazo || "9"));
  return res.json({ assinaturas: lista, hoje: hojeSP(), alertas: { vencidos: lista.filter(a => a.status === "vencido").length, pendentes: lista.filter(a => a.status === "pendente").length },
    google: { configurado: googleConfigurado(), contaServico: emailContaServico(), driveParaEnviar: lista.filter(a => a.assinado && a.drive_status !== "enviado").length } });
}
// Reenvia ao Drive um assinado (botão "Tentar de novo") ou todos os que ainda não foram (envio em lote).
async function reenviarDrive(u, a, id) {
  Object.assign(a, await enviarParaDrive(a));
  await gravar(M, "assinaturas", id, a);
  await auditar(u, M, "assinatura.drive", id, { status: a.drive_status });
  return a;
}
async function assinaturaDrive(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  const a = await ler(M, "assinaturas", id);
  if (!a || !a.assinado) return res.status(404).json({ code: "nao_encontrado", msg: "Documento assinado não encontrado." });
  if (a.drive_status === "enviado") return res.json({ ok: true, assinatura: pubAssinatura({ ...a, id }) });
  await reenviarDrive(u, a, id);
  return res.status(a.drive_status === "erro" ? 502 : 200).json({ ok: a.drive_status === "enviado", assinatura: pubAssinatura({ ...a, id }), msg: a.drive_erro || "" });
}
async function assinaturaDriveLote(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!googleConfigurado()) return res.status(409).json({ code: "google", msg: "Integração com o Google ainda não configurada." });
  const lista = (await listar(M, "assinaturas")).filter(a => a.assinado && a.drive_status !== "enviado");
  let enviados = 0, erros = 0;
  for (const a of lista) { const r = await reenviarDrive(u, a, a.id); if (r.drive_status === "enviado") enviados++; else erros++; }
  return res.json({ ok: true, enviados, erros });
}
async function assinaturaSalvar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const titulo = txt(b.titulo, 150), prazo = dataIso(b.prazo);
  if (!titulo || !prazo) return res.status(400).json({ code: "campos", msg: "Preencha título e prazo." });
  const nome = txt(b.arquivo?.nome, 150);
  const { buf, erro } = decodificar(b.arquivo?.b64, nome);
  if (erro) return res.status(400).json({ code: erro });
  const g = await guardar(`administrativo/assinaturas/${novoId()}-${nomeSeguro(nome)}`, buf, nome);
  const id = novoId();
  const hashOrig = crypto.createHash("sha256").update(buf).digest("hex");
  const a = { titulo, prazo, obs: txt(b.obs, 2000), original: { chave: g.chave, nome, tamanho: g.tamanho, hashSha256: hashOrig, em: agora(), por: quem(u) },
    assinado: false, drive_status: null, criadoEm: agora(), criadoPor: quem(u) };
  await gravar(M, "assinaturas", id, a);
  await auditar(u, M, "assinatura.criar", id);
  return res.json({ ok: true, assinatura: pubAssinatura({ ...a, id }) });
}
function extrairCertificadosX509(rawPdf) {
  const certs = [], vistos = new Set();
  if (!crypto.X509Certificate) return certs;
  const rx = /\/Contents\s*<([0-9A-Fa-f\s]{128,262144})>/g;
  let m;
  while ((m = rx.exec(rawPdf)) && certs.length < 8) {
    const hex = m[1].replace(/\s+/g, "");
    if (hex.length < 128 || hex.length % 2 !== 0) continue;
    const der = Buffer.from(hex, "hex");
    for (let i = 0; i < der.length - 16; i++) {
      if (der[i] === 0x30 && der[i + 1] === 0x82) {
        const tam = (der[i + 2] << 8) | der[i + 3];
        if (tam > 128 && i + 4 + tam <= der.length) {
          try {
            const x = new crypto.X509Certificate(der.subarray(i, i + 4 + tam));
            if (x.serialNumber && !vistos.has(x.serialNumber)) {
              vistos.add(x.serialNumber);
              const cn = s => (/(?:^|\n)CN=([^\n]+)/.exec(String(s || ""))?.[1] || String(s || "").split("\n")[0] || "").trim();
              certs.push({
                titular: cn(x.subject),
                emissor: cn(x.issuer),
                serial: x.serialNumber,
                validoDe: x.validFrom || "",
                validoAte: x.validTo || "",
                icpBrasil: /ICP-Brasil|Gov\.br|ITI|Serpro|Certisign|Soluti|Valid|Serasa|Safeweb/i.test(`${x.subject} ${x.issuer}`),
                ca: !!x.ca,
              });
              i += 3 + tam;
            }
          } catch {}
        }
      }
    }
  }
  const signatarios = certs.filter(c => !c.ca);
  return signatarios.length ? signatarios : certs;
}

export function analisarAssinaturaDigital(buf, nome, hashOriginal, extra = {}) {
  const hashSha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const igualOriginal = !!(hashOriginal && hashSha256 === hashOriginal);
  const ext = extensao(nome);
  const raw = ext === "pdf" || buf.subarray(0, 5).toString("latin1") === "%PDF-" ? buf.toString("latin1") : "";
  const temByteRange = /\/ByteRange\s*\[/.test(raw) && /\/(Type\s*\/Sig|SubFilter\s*\/(adbe\.pkcs7|ETSI\.CAdES|ETSI\.RFC3161))/i.test(raw);
  const certificados = raw ? extrairCertificadosX509(raw) : [];
  const PLATAFORMAS = [
    ["Gov.br / ICP-Brasil", /gov\.br|ICP-Brasil|validar\.iti\.gov\.br/i],
    ["Clicksign", /clicksign/i],
    ["Autentique", /autentique\.com\.br/i],
    ["ZapSign", /zapsign/i],
    ["D4Sign", /d4sign/i],
    ["DocuSign", /docusign/i],
    ["Adobe Sign", /Adobe Sign|EchoSign/i],
    ["Contraktor", /contraktor/i],
    ["Assinafy", /assinafy/i],
  ];
  const plataformas = raw ? PLATAFORMAS.filter(([, r]) => r.test(raw)).map(([n]) => n) : [];
  const nivel = igualOriginal
    ? "alerta_igual_original"
    : (temByteRange || certificados.length)
      ? "criptografica"
      : plataformas.length
        ? "plataforma"
        : "registrado";
  const resumo = igualOriginal
    ? "Atenção: este arquivo possui o mesmo código SHA-256 do arquivo original sem assinatura."
    : nivel === "criptografica"
      ? `Assinatura digital criptográfica detectada no PDF${certificados.length ? ` (${certificados.map(c => c.titular).join(", ")})` : " (PAdES / PKCS#7)"}.`
      : nivel === "plataforma"
        ? `Assinatura eletrônica identificada (${plataformas.join(", ")}).`
        : "Arquivo assinado registrado com código de validação e hash de integridade SHA-256.";
  const hoje = hojeSP().replace(/-/g, "");
  return {
    codigo: extra.codigoExistente || `QZ-ASS-${hoje}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    protocoloExterno: txt(extra.protocoloExterno, 160),
    nivel,
    resumo,
    temAssinaturaCriptografica: !!(temByteRange || certificados.length),
    certificados,
    plataformas,
    hashSha256,
    hashOriginal: hashOriginal || "",
    igualOriginal,
    validadoEm: agora(),
    validadoPor: extra.por || null,
  };
}

async function assinaturaAssinado(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const a = await ler(M, "assinaturas", b.id);
  if (!a) return res.status(404).json({ code: "nao_encontrado" });
  const ext = extensao(b.arquivo?.nome);
  const { buf, erro } = decodificar(b.arquivo?.b64, b.arquivo?.nome);
  if (erro) return res.status(400).json({ code: erro });
  const hoje = hojeSP();
  const usuario = nomeSeguro(u.login.split("@")[0]).toLowerCase();
  const nomePadrao = `${hoje}_${usuario}_${nomeSeguro(a.titulo)}.${ext}`;   // AAAA-MM-DD_usuario_documento.ext
  const g = await guardar(`administrativo/assinaturas/${novoId()}-${nomePadrao}`, buf, nomePadrao);
  let hashOrig = a.original?.hashSha256 || "";
  if (!hashOrig && a.original?.chave) {
    try { const bOrig = await lerArquivo(a.original.chave); if (bOrig) hashOrig = crypto.createHash("sha256").update(bOrig).digest("hex"); } catch {}
  }
  a.validacao = analisarAssinaturaDigital(buf, nomePadrao, hashOrig, {
    protocoloExterno: b.protocoloExterno || a.validacao?.protocoloExterno || "",
    por: quem(u),
  });
  a.assinadoArquivo = { chave: g.chave, nome: nomePadrao, nomeOriginal: txt(b.arquivo.nome, 150), tamanho: g.tamanho, tipo: g.tipo, hashSha256: a.validacao.hashSha256, em: agora(), por: quem(u) };
  a.assinado = true; a.assinadoEm = agora(); a.assinadoPor = quem(u);
  Object.assign(a, { drive_id: "", drive_link: "", drive_nome: "" }, await enviarParaDrive(a, buf));
  await gravar(M, "assinaturas", b.id, a);
  await auditar(u, M, "assinatura.assinado", b.id, { arquivo: nomePadrao });
  return res.json({ ok: true, assinatura: pubAssinatura({ ...a, id: b.id }) });
}
async function assinaturaArquivo(u, req, res) {
  const a = await ler(M, "assinaturas", String(req.query.id || ""));
  const f = a && (req.query.qual === "assinado" ? a.assinadoArquivo : a.original);
  if (!f) return res.status(404).json({ code: "sem_arquivo" });
  return enviar(res, f.chave, f.nome, false);
}
async function assinaturaValidar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const a = await ler(M, "assinaturas", b.id);
  if (!a || !a.assinado || !a.assinadoArquivo?.chave) return res.status(404).json({ code: "nao_encontrado", msg: "Documento assinado não encontrado." });
  const buf = await lerArquivo(a.assinadoArquivo.chave);
  if (!buf) return res.status(404).json({ code: "sem_arquivo", msg: "Arquivo assinado não encontrado no armazenamento." });
  let hashOrig = a.original?.hashSha256 || "";
  if (!hashOrig && a.original?.chave) {
    try { const bOrig = await lerArquivo(a.original.chave); if (bOrig) hashOrig = crypto.createHash("sha256").update(bOrig).digest("hex"); } catch {}
  }
  a.validacao = analisarAssinaturaDigital(buf, a.assinadoArquivo.nome || "documento.pdf", hashOrig, {
    codigoExistente: a.validacao?.codigo,
    protocoloExterno: b.protocoloExterno !== undefined ? b.protocoloExterno : (a.validacao?.protocoloExterno || ""),
    por: quem(u),
  });
  await gravar(M, "assinaturas", b.id, a);
  await auditar(u, M, "assinatura.validar", b.id, { codigo: a.validacao.codigo, nivel: a.validacao.nivel });
  return res.json({ ok: true, assinatura: pubAssinatura({ ...a, id: b.id }) });
}

async function assinaturaExcluir(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  if (!(await ler(M, "assinaturas", id))) return res.status(404).json({ code: "nao_encontrado" });
  await apagar(M, "assinaturas", id);
  await auditar(u, M, "assinatura.excluir", id);
  return res.json({ ok: true });
}

// ---------- Pessoal (com auditoria de consulta e alteração) ----------
async function pessoal(u, req, res) {
  const ano = parseInt(req.query.ano, 10) || Number(hojeSP().slice(0, 4));
  const hoje = hojeSP();
  const lista = (await listar(M, "pessoal"))
    .map(p => ({ ...p, ativo: pessoaAtiva(p, hoje), decimo: decimoTerceiro(p, ano) }))
    .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
  const clt = lista.filter(p => p.decimo.aplica);
  const soma = k => Math.round(clt.reduce((s, p) => s + p.decimo[k], 0) * 100) / 100;
  const porModelo = Object.fromEntries(MODELOS_CONTRATACAO.map(m => [m, lista.filter(p => p.ativo && p.tipo === m).length]));
  await auditar(u, M, "pessoal.consultar", null, { ano, registros: lista.length });
  return res.json({ pessoas: lista, ano, modelos: MODELOS_CONTRATACAO, totais: { pessoasClt: clt.length, decimo: soma("valor"), parcela1: soma("parcela1"), parcela2: soma("parcela2"), porModelo } });
}
async function pessoaSalvar(u, req, res) {
  if (!so(req, res, "POST")) return;
  const b = corpo(req);
  const atual = b.id ? await ler(M, "pessoal", b.id) : null;
  if (b.id && !atual) return res.status(404).json({ code: "nao_encontrado" });
  const tipo = normalizarModeloContratacao(b.tipo);
  const p = { ...(atual || { criadoEm: agora(), criadoPor: quem(u) }),
    nome: txt(b.nome, 150), entrada: dataIso(b.entrada), tipo, cargo: txt(b.cargo, 100),
    salario: tipo === "CLT" ? num(b.salario) : null, saida: dataIso(b.saida), atualizadoEm: agora(), atualizadoPor: quem(u) };
  if (!p.nome || !p.entrada || !tipo) return res.status(400).json({ code: "campos", msg: "Preencha nome, entrada e modelo de contratação." });
  if (tipo === "CLT" && (p.salario == null || p.salario < 0)) return res.status(400).json({ code: "campos", msg: "Informe o salário (CLT)." });
  if (p.saida && p.saida < p.entrada) return res.status(400).json({ code: "campos", msg: "A saída não pode ser antes da entrada." });
  const id = b.id || novoId();
  await gravar(M, "pessoal", id, p);
  let usuariosBloqueados = 0;
  if (!pessoaAtiva(p, hojeSP())) {
    const desat = await sql`
      UPDATE usuarios
      SET ativo = false, atualizado_em = now()
      WHERE pessoa_id = ${id} AND ativo = true
      RETURNING login
    `;
    usuariosBloqueados = desat.length;
    for (const row of desat) forgetUser(row.login);
  }
  const mudou = atual ? Object.keys(p).filter(k => !/^(atualizado|criado)/.test(k) && JSON.stringify(p[k]) !== JSON.stringify(atual[k])) : ["novo"];
  await auditar(u, M, atual ? "pessoal.alterar" : "pessoal.criar", id, { nome: p.nome, campos: mudou, usuariosBloqueados });
  return res.json({ ok: true, usuariosBloqueados, pessoa: { ...p, id, ativo: pessoaAtiva(p, hojeSP()), decimo: decimoTerceiro(p, Number(hojeSP().slice(0, 4))) } });
}
async function pessoaExcluir(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  const p = await ler(M, "pessoal", id);
  if (!p) return res.status(404).json({ code: "nao_encontrado" });
  await apagar(M, "pessoal", id);
  const afetados = await sql`
    UPDATE usuarios
    SET ativo = false, pessoa_id = NULL, atualizado_em = now()
    WHERE pessoa_id = ${id}
    RETURNING login
  `;
  for (const row of afetados) forgetUser(row.login);
  await auditar(u, M, "pessoal.excluir", id, { nome: p.nome, usuariosBloqueados: afetados.length });
  return res.json({ ok: true });
}
async function auditoria(u, req, res) {
  const r = await sql`SELECT at, login, acao, alvo, detalhe FROM auditoria WHERE modulo = ${M} AND acao LIKE 'pessoal.%' ORDER BY at DESC LIMIT 200`;
  return res.json({ registros: r });
}

// ---------- Férias (só CLT; só a gestão lança) ----------
async function feriasProximas() {
  const hoje = hojeSP();
  const pessoas = Object.fromEntries((await listar(M, "pessoal")).map(p => [p.id, p]));
  return (await listar(M, "ferias")).filter(f => f.fim >= hoje)
    .map(f => ({ ...f, nome: pessoas[f.pessoaId]?.nome || f.nome || "?" }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}
async function ferias(u, req, res) {
  const hoje = hojeSP();
  const [pessoasAll, feriasAll] = await Promise.all([listar(M, "pessoal"), listar(M, "ferias")]);
  const pessoasMap = Object.fromEntries(pessoasAll.map(p => [p.id, p]));
  const proximas = feriasAll
    .filter(f => f.fim >= hoje)
    .map(f => ({ ...f, nome: pessoasMap[f.pessoaId]?.nome || f.nome || "?" }))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const pessoas = pessoasAll
    .filter(p => p.tipo === "CLT" && pessoaAtiva(p, hoje))
    .map(p => ({ id: p.id, nome: p.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const projecoes = calcularProjecaoFeriasClt(pessoasAll, feriasAll, hoje);
  return res.json({ ferias: proximas, pessoas, projecoes, hoje });
}
async function feriasSalvar(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!ehGestao(u)) return res.status(403).json({ code: "sem_acesso" });
  const b = corpo(req);
  const p = await ler(M, "pessoal", b.pessoaId);
  if (!p) return res.status(400).json({ code: "pessoa", msg: "Escolha a pessoa." });
  if (p.tipo !== "CLT") return res.status(400).json({ code: "so_clt", msg: "Férias só para contratos CLT." });
  const inicio = dataIso(b.inicio), fim = dataIso(b.fim);
  if (!inicio || !fim || fim < inicio) return res.status(400).json({ code: "datas", msg: "Confira as datas de início e fim." });
  if (fim < hojeSP()) return res.status(400).json({ code: "datas", msg: "Lance só férias de hoje em diante." });
  const id = b.id && (await ler(M, "ferias", b.id)) ? b.id : novoId();
  const f = { pessoaId: b.pessoaId, nome: p.nome, inicio, fim, obs: txt(b.obs, 1000), criadoEm: agora(), criadoPor: quem(u) };
  await gravar(M, "ferias", id, f);
  await auditar(u, M, "ferias.lancar", id, { pessoa: p.nome });
  return res.json({ ok: true, ferias: { ...f, id } });
}
async function feriasExcluir(u, req, res) {
  if (!so(req, res, "POST")) return;
  const { id } = corpo(req);
  if (!(await ler(M, "ferias", id))) return res.status(404).json({ code: "nao_encontrado" });
  await apagar(M, "ferias", id);
  await auditar(u, M, "ferias.excluir", id);
  return res.json({ ok: true });
}
// Link secreto do calendário .ics (para assinar no Google Agenda). Só a gestão vê e pode trocar o link.
async function tokenIcs(novo) {
  const atual = await ler(M, "config", "ics");
  if (atual && atual.token && !novo) return atual.token;
  const token = crypto.randomBytes(24).toString("base64url");
  await gravar(M, "config", "ics", { token, criadoEm: agora() });
  return token;
}
async function icsLink(u, req, res) {
  const token = await tokenIcs(req.method === "POST" && corpo(req).novo === true);
  if (req.method === "POST") await auditar(u, M, "ferias.ics_novo_link", null);
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
  return res.json({ base: `https://${host}/api/m?r=adm/ferias.ics&t=${token}` });
}
const icsTexto = s => String(s || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\r?\n/g, "\\n");
async function feriasIcs(req, res) {
  const t = String(req.query.t || "");
  const cfg = await ler(M, "config", "ics");
  const ok = cfg && cfg.token && t.length === cfg.token.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(cfg.token));
  if (!ok) return res.status(403).json({ code: "sem_acesso" });
  const pessoa = String(req.query.p || "");
  const lista = (await feriasProximas()).filter(f => !pessoa || f.pessoaId === pessoa);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Quinze//Central Quinze//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Férias - Quinze", "X-WR-TIMEZONE:America/Sao_Paulo"];
  for (const f of lista) {
    linhas.push("BEGIN:VEVENT", `UID:ferias-${f.id}@quinze-central`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${f.inicio.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${somarDias(f.fim, 1).replace(/-/g, "")}`,
      `SUMMARY:${icsTexto("Férias - " + f.nome)}`, ...(f.obs ? [`DESCRIPTION:${icsTexto(f.obs)}`] : []), "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  linhas.push("END:VCALENDAR");
  res.setHeader("content-type", "text/calendar; charset=utf-8");
  res.setHeader("content-disposition", `inline; filename="ferias-quinze.ics"`);
  res.setHeader("cache-control", "private, max-age=300");
  res.statusCode = 200;
  return res.end(linhas.join("\r\n") + "\r\n");
}

// Toda rota daqui exige gestão (o módulo já é só mestre/gestão; conferido de novo por segurança).
// As rotas de assinatura de documentos foram arquivadas (dados preservados sem exposição HTTP).
const gestao = fn => (u, req, res) => (ehGestao(u) ? fn(u, req, res) : res.status(403).json({ code: "sem_acesso" }));
export const rotas = Object.fromEntries(Object.entries({
  contratos, "contrato.salvar": contratoSalvar, "contrato.excluir": contratoExcluir, "contrato.arquivo": contratoArquivo,
  "contrato.reajustar": contratoReajustar, "contrato.renovar": contratoRenovar, igpm,
  "contratos.importar": contratosImportar, "contrato.conferir": contratoConferir, "contrato.lerIA": contratoLerIA,
  pessoal, "pessoa.salvar": pessoaSalvar, "pessoa.excluir": pessoaExcluir, auditoria,
  ferias, "ferias.salvar": feriasSalvar, "ferias.excluir": feriasExcluir, "ics.link": icsLink,
}).map(([k, f]) => [k, gestao(f)]));
export const publicas = { "ferias.ics": feriasIcs };
