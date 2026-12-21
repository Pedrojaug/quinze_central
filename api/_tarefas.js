// 01 Atendimento > Meu to-do e relatório diário das 20h no WhatsApp (instrução 07).
// Dados em m/atendimento/<colecao>/<id>, servidos só por aqui (fora da sincronização geral: o módulo Atendimento
// também é aberto ao social media, que não deve ver tarefas). Permissões conferidas aqui:
//   atendimento: vê e edita só as suas tarefas
//   mestre e gestão: veem as de todos (filtro por pessoa), criam tarefa para um atendimento e configuram o relatório
// Coleções: tarefas, relatorio_config (geral), relatorio_envios (<AAAA-MM-DD>, um por dia), relatorio_testes.
//
// PONTO DE EXTENSÃO DO RELATÓRIO: outras funcionalidades acrescentam blocos por atendimento com
//   registrarBlocoRelatorio(id, async (pessoa, contexto) => texto | null)
// "pessoa" = { login, nome }; "contexto" = { hoje } e o que a função montadora ainda passar. O texto entra logo
// abaixo das tarefas daquela pessoa. Ex.: a instrução 08 registra "Pendências de clientes sem retorno".
// Ganchos para tarefas automáticas: garantirTarefaOrigem() e concluirTarefaOrigem() (campo "origem").
import crypto from "node:crypto";
import { sql, obterOverridesPerfis } from "./_lib.js";
import { perfilDe, abasDe, areasDe, temAba } from "./_modules.js";
import { listar, ler, gravar, apagar, novoId, idValido, criarSeNovo, clientesCarteira, txt, dataIso } from "./_mdados.js";
import { hojeLocal, horaLocal, dataLocal, diaSemana, diasEntre, proximoDiaUtil, somarDias, somarMeses, br, brCurta } from "./_datas.js";
import { enviarTexto, whatsappConfigurado, numeros, mascarar, dividir } from "./_whatsapp.js";
import { corpo, exigirMetodo as so, quem, negado } from "./_http.js";
import { guardar, enviar, tokenEnvioDireto, infoArquivo, apagarArquivos } from "./_arquivos.js";
import {
  MAX_ANEXOS_TAREFA,
  MAX_LINKS_TAREFA,
  MAX_OBSERVACOES_TAREFA,
  MAX_BYTES_ANEXO_DIRETO,
  MAX_BYTES_ANEXO_SERVIDOR,
  montarChaveAnexoTarefa,
  validarUploadBase64Tarefa,
  normalizarLinksTarefa,
  serializarAnexosPublicos,
  reconciliarAnexosTarefa,
} from "./_tarefas_anexos.js";
import {
  loginIgual,
  filtrarPessoasRepasse,
  resolverRepasseAoSalvar,
  validarRespostaRepasse,
  validarCancelamentoRepasse,
  serializarRepasseNotificacao,
  montarAvisoRespostaRepasse,
} from "./_tarefas_regras.js";

const M = "atendimento";
const PRIORIDADES = ["baixa", "normal", "alta", "urgente"];
const REPETICOES = ["", "diaria", "semanal", "mensal"];
const agora = () => new Date().toISOString();

export const veTodas = u => ["mestre", "gestao", "coordenador"].includes(perfilDe(u));
export const usaTarefas = u => temAba(u, "tarefas");
export const somentePrivadaPara = u => ["social", "diretor_arte"].includes(perfilDe(u));
export const podeRepasseTarefas = u => usaTarefas(u) && !somentePrivadaPara(u);
export const podeVerTarefa = (u, t) => {
  if (!u || !t) return false;
  if (t.privada) return loginIgual(t.dono?.login, u.login);
  return veTodas(u) || loginIgual(t.dono?.login, u.login);
};
export const podeRelatorio20h = u => veTodas(u) || temAba(u, "relatorio20h");

// Pessoas com lista de tarefas: todos os usuários ativos aptos a ter/receber tarefas
export async function pessoasTarefas() {
  const [r, overridesPerfis] = await Promise.all([
    sql`SELECT login, nome, funcao, abas,
               coalesce(abas_extras, '[]'::jsonb) AS abas_extras,
               coalesce(abas_bloqueadas, '[]'::jsonb) AS abas_bloqueadas
        FROM usuarios WHERE ativo ORDER BY nome`,
    obterOverridesPerfis(),
  ]);
  return r.map(x => ({
    login: x.login,
    nome: x.nome || x.login,
    funcao: perfilDe(x),
    abas: abasDe(x, overridesPerfis),
    areas: areasDe(x, overridesPerfis),
  }));
}
export const atendimentos = pessoasTarefas;

// ---------- Regras da tarefa ----------
export function situacao(t, hoje = hojeLocal()) {
  const atrasada = t.status === "pendente" && !!t.prazo && t.prazo < hoje;
  return { atrasada, diasAtraso: atrasada ? diasEntre(t.prazo, hoje) : 0 };
}
const naListaDeHoje = (t, hoje) => t.status === "pendente" && (!t.prazo || t.prazo <= hoje);
export function proximaData(t, hoje = hojeLocal()) {
  const base = t.prazo && t.prazo > hoje ? t.prazo : hoje;
  if (t.repetir === "diaria") return proximoDiaUtil(base);
  if (t.repetir === "semanal") return somarDias(base, 7);
  if (t.repetir === "mensal") return somarMeses(base, 1);
  return "";
}
const publica = (t, hoje) => ({
  ...t,
  privada: Boolean(t?.privada),
  observacoes: String(t?.observacoes || ""),
  links: Array.isArray(t?.links) ? t.links : [],
  anexos: serializarAnexosPublicos(t?.anexos),
  ...situacao(t, hoje),
});

async function lerTarefaPermitida(u, id, res, lerFn = ler) {
  const t = await lerFn(M, "tarefas", String(id || ""));
  if (!t) { res.status(404).json({ code: "nao_encontrado", msg: "Tarefa não encontrada." }); return null; }
  if (!podeVerTarefa(u, t)) {
    negado(res, t.privada ? "Esta tarefa é privada e pertence a outra pessoa." : "Esta tarefa é de outra pessoa.");
    return null;
  }
  return t;
}

// Helpers reutilizados pelo feed unificado de notificações (api/_avisos.js)
export async function obterVersaoNotificacoesTarefas(u, db = sql) {
  if (!usaTarefas(u)) return "";
  const login = String(u?.login || "").trim().toLowerCase();
  if (!login) return "";
  const r = await db`
    SELECT coalesce(max(seq), 0)::text AS max_seq,
           count(*) FILTER (
             WHERE NOT deleted
               AND coalesce(data->>'status', 'pendente') = 'pendente'
               AND data->'repasse'->>'status' = 'pendente'
               AND lower(coalesce(data->'repasse'->'para'->>'login', '')) = ${login}
           )::text AS pend_cnt
    FROM docs
    WHERE parent = 'm/atendimento/tarefas'
  `;
  const row = r[0] || {};
  return `${row.max_seq || "0"}:${row.pend_cnt || "0"}`;
}

export async function obterNotificacoesTarefas(u, db = sql) {
  if (!usaTarefas(u)) return { acesso: false, repassesPendentes: [] };
  const login = String(u?.login || "").trim().toLowerCase();
  if (!login) return { acesso: false, repassesPendentes: [] };
  const rows = await db`
    SELECT id, data
    FROM docs
    WHERE parent = 'm/atendimento/tarefas'
      AND NOT deleted
      AND coalesce(data->>'status', 'pendente') = 'pendente'
      AND data->'repasse'->>'status' = 'pendente'
      AND lower(coalesce(data->'repasse'->'para'->>'login', '')) = ${login}
    ORDER BY updated_at DESC
  `;
  const repassesPendentes = (rows || [])
    .map(r => serializarRepasseNotificacao({ ...r.data, id: r.id }))
    .filter(Boolean)
    .sort((a, b) => String(b.solicitadoEm || "").localeCompare(String(a.solicitadoEm || "")));
  return { acesso: true, repassesPendentes };
}

async function notificarRespostaPadrao(payload, { usuarios, hoje, autor }) {
  const { publicarAvisoSistema } = await import("./_avisos.js");
  return publicarAvisoSistema(payload, {
    db: sql,
    listarUsuarios: async () => usuarios,
    hojeFn: () => hoje,
    autor,
  });
}

// ---------- Ganchos para outras funcionalidades (ex.: pendências de clientes) ----------
const idDeOrigem = origem => "o-" + crypto.createHash("sha1").update(String(origem)).digest("hex").slice(0, 20);
// Cria (ou atualiza o título/prazo de) uma tarefa pendente ligada a uma origem. Não reabre tarefa já concluída.
export async function garantirTarefaOrigem({ origem, dono, titulo, descricao, clienteId, clienteNome, prazo }) {
  const id = idDeOrigem(origem);
  const t = await ler(M, "tarefas", id);
  if (t && (t.status === "concluida" || t.editadaManualmente)) return t;
  const em = agora();
  const nova = { titulo: txt(titulo, 200), descricao: txt(descricao, 2000), clienteId: clienteId || "", clienteNome: clienteNome || "",
    prazo: prazo || "", prioridade: "alta", repetir: "", status: "pendente", dono, origem,
    criadoPor: t?.criadoPor || { login: "sistema", nome: "Central Quinze" }, criadoEm: t?.criadoEm || em, atualizadoEm: em };
  if (t && t.titulo === nova.titulo && t.prazo === nova.prazo && t.dono?.login === dono.login && t.descricao === nova.descricao) return t;
  return gravar(M, "tarefas", id, nova);
}
// Conclui automaticamente a tarefa ligada à origem (se existir e estiver pendente).
export async function atualizarPrazoOrigem(origem, prazo) {
  const id = idDeOrigem(origem);
  const t = await ler(M, "tarefas", id);
  if (!t || t.status !== "pendente") return false;
  await gravar(M, "tarefas", id, { ...t, prazo: prazo || "", atualizadoEm: agora() });
  return true;
}
export async function concluirTarefaOrigem(origem, motivo) {
  const id = idDeOrigem(origem);
  const t = await ler(M, "tarefas", id);
  if (!t || t.status !== "pendente") return false;
  await gravar(M, "tarefas", id, { ...t, status: "concluida", concluidaEm: agora(), concluidaPor: { login: "sistema", nome: "Central Quinze" },
    conclusaoAutomatica: motivo || "origem resolvida", atualizadoEm: agora() });
  return true;
}
// Funções que outras funcionalidades registram para manter as tarefas automáticas em dia antes de listar ou relatar.
const SINCRONIZADORES = [];
export const registrarSincronizador = fn => { if (!SINCRONIZADORES.includes(fn)) SINCRONIZADORES.push(fn); };
async function sincronizar() { for (const fn of SINCRONIZADORES) { try { await fn(); } catch (e) { console.error("[tarefas] sincronizador:", String(e?.message || e).slice(0, 120)); } } }

// ---------- Rotas: tarefas ----------
export function criarRotasTarefas({
  listarFn = listar,
  lerFn = ler,
  gravarFn = gravar,
  apagarFn = apagar,
  listarPessoasFn = pessoasTarefas,
  listarClientesFn = clientesCarteira,
  sincronizarFn = sincronizar,
  hojeFn = hojeLocal,
  agoraFn = agora,
  novoIdFn = novoId,
  notificarRespostaFn = notificarRespostaPadrao,
  guardarFn = guardar,
  enviarFn = enviar,
  tokenEnvioDiretoFn = tokenEnvioDireto,
  infoArquivoFn = infoArquivo,
  apagarArquivosFn = apagarArquivos,
} = {}) {
  async function inicio(u, req, res) {
    if (!usaTarefas(u)) return negado(res, "Sem acesso ao Meu to-do.");
    const soPriv = somentePrivadaPara(u);
    const pessoas = soPriv ? [] : filtrarPessoasRepasse(await listarPessoasFn(), podeRepasseTarefas);
    return res.json({
      login: u.login,
      nome: u.nome || u.login,
      veTodas: veTodas(u),
      somentePrivada: soPriv,
      pessoas,
      clientes: await listarClientesFn(),
      hoje: hojeFn(),
      prioridades: PRIORIDADES,
      maxAnexos: MAX_ANEXOS_TAREFA,
      maxMBAnexo: Math.round(MAX_BYTES_ANEXO_DIRETO / 1048576),
      maxMBAnexoServidor: Math.round(MAX_BYTES_ANEXO_SERVIDOR / 1048576),
      maxLinks: MAX_LINKS_TAREFA,
    });
  }

  async function tarefas(u, req, res) {
    if (!usaTarefas(u)) return negado(res);
    await sincronizarFn();
    const hoje = hojeFn(), visao = String(req.query.visao || "hoje"), pessoa = String(req.query.pessoa || "");
    const tipo = String(req.query.tipo || "").trim().toLowerCase(); // "" | "equipe" | "privadas"
    const todas = await listarFn(M, "tarefas");
    const repassesRecebidos = somentePrivadaPara(u)
      ? []
      : todas
        .filter(t => !t.privada && t.status === "pendente" && t.repasse?.status === "pendente" && loginIgual(t.repasse.para?.login, u.login))
        .map(t => serializarRepasseNotificacao(t))
        .filter(Boolean)
        .sort((a, b) => String(b.solicitadoEm || "").localeCompare(String(a.solicitadoEm || "")));

    let lista = todas.filter(t => podeVerTarefa(u, t));
    if (veTodas(u) && pessoa) lista = lista.filter(t => loginIgual(t.dono?.login, pessoa));
    if (tipo === "privadas") lista = lista.filter(t => Boolean(t.privada));
    else if (tipo === "equipe") lista = lista.filter(t => !t.privada);
    const limite30 = somarDias(hoje, -30);
    if (visao === "hoje") lista = lista.filter(t => naListaDeHoje(t, hoje));
    else if (visao === "concluidas") lista = lista.filter(t => t.status === "concluida" && dataLocal(t.concluidaEm) >= limite30);
    const peso = { urgente: 0, alta: 1, normal: 2, baixa: 3 };
    lista.sort((a, b) => {
      if (visao === "concluidas") return (b.concluidaEm || "").localeCompare(a.concluidaEm || "");
      if (a.status !== b.status) return a.status === "pendente" ? -1 : 1;
      // Tarefas sem data são consideradas para o dia de hoje, não sendo jogadas para o final da fila
      const dataA = a.prazo || hoje;
      const dataB = b.prazo || hoje;
      if (dataA !== dataB) return dataA.localeCompare(dataB);
      const diffPeso = (peso[a.prioridade] ?? 2) - (peso[b.prioridade] ?? 2);
      if (diffPeso !== 0) return diffPeso;
      return (b.criadoEm || "").localeCompare(a.criadoEm || "");
    });
    return res.json({ hoje, tarefas: lista.map(t => publica(t, hoje)), repassesRecebidos });
  }

  async function salvar(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const b = corpo(req);

    const t = b.id ? await lerTarefaPermitida(u, b.id, res, lerFn) : null;
    if (b.id && !t) return;
    const titulo = txt(b.titulo, 200);
    if (!titulo) return res.status(400).json({ code: "titulo", msg: "Escreva o título da tarefa." });
    const prioridade = PRIORIDADES.includes(b.prioridade) ? b.prioridade : "normal";
    const repetir = REPETICOES.includes(b.repetir || "") ? b.repetir || "" : "";
    const prazo = b.prazo === "" || b.prazo === null ? "" : dataIso(b.prazo) || hojeFn();
    let cliente = { id: "", nome: "" };
    if (b.clienteId) {
      const c = (await listarClientesFn()).find(x => x.id === b.clienteId);
      if (c) cliente = c;
      else if (t && t.clienteId === b.clienteId) cliente = { id: t.clienteId, nome: t.clienteNome || "" };
      else return res.status(400).json({ code: "cliente", msg: "Cliente não está na Carteira." });
    }

    const em = agoraFn();
    const soPriv = somentePrivadaPara(u);
    const privada = soPriv
      ? true
      : (b.id
        ? (Object.prototype.hasOwnProperty.call(b, "privada") ? Boolean(b.privada) : Boolean(t.privada))
        : Boolean(b.privada));

    if (privada) {
      if (t && t.origem && t.origem !== "manual") {
        return res.status(400).json({ code: "privada_origem", msg: "Tarefas automáticas não podem ser marcadas como privadas." });
      }
      if (t && !loginIgual(t.dono?.login, u.login)) {
        return res.status(403).json({ code: "privada_dono", msg: "Apenas o próprio responsável pode marcar a tarefa como privada." });
      }
    }

    let rep;
    if (privada) {
      rep = { ok: true, dono: quem(u), repasse: null, acaoRepasse: t?.repasse?.status === "pendente" ? "cancelado" : "nenhuma" };
    } else {
      const pessoas = b.dono ? filtrarPessoasRepasse(await listarPessoasFn(), podeRepasseTarefas) : [];
      rep = resolverRepasseAoSalvar({
        tarefaAtual: t,
        donoSolicitado: b.dono || "",
        usuario: quem(u),
        ehGestor: veTodas(u),
        pessoas,
        novoIdFn,
        em,
      });
      if (!rep.ok) return res.status(rep.statusHttp || 400).json({ code: rep.code, msg: rep.msg });
    }

    const temObs = Object.prototype.hasOwnProperty.call(b, "observacoes");
    const temLinks = Object.prototype.hasOwnProperty.call(b, "links");
    const temAnexos = Object.prototype.hasOwnProperty.call(b, "anexos");
    const observacoes = temObs ? txt(b.observacoes, MAX_OBSERVACOES_TAREFA) : (t ? String(t.observacoes || "") : "");
    const links = temLinks ? normalizarLinksTarefa(b.links) : (t && Array.isArray(t.links) ? t.links : []);
    let anexosFinais = t && Array.isArray(t.anexos) ? t.anexos : [];
    let chavesRemovidas = [];
    if (temAnexos) {
      const rec = await reconciliarAnexosTarefa({
        anexosEntrada: b.anexos,
        anexosAtuais: t?.anexos || [],
        loginUsuario: u.login,
        infoArquivoFn,
        novoIdFn,
        agoraIso: em,
      });
      if (!rec.ok) return res.status(rec.statusHttp || 400).json({ code: rec.code, msg: rec.msg });
      anexosFinais = rec.anexos;
      chavesRemovidas = rec.chavesRemovidas;
    }

    if (b.id) {
      if (t.origem?.startsWith("pendencia:") && prazo && prazo !== t.prazo) {
        const penId = t.origem.slice("pendencia:".length);
        const pen = await lerFn(M, "pendencias", penId);
        if (pen && pen.status === "aguardando_retorno") await gravarFn(M, "pendencias", penId, { ...pen, prazo, atualizadoEm: em });
      }
      const novo = {
        ...t,
        titulo,
        descricao: Object.prototype.hasOwnProperty.call(b, "descricao") ? txt(b.descricao, 2000) : String(t.descricao || ""),
        observacoes,
        links,
        anexos: anexosFinais,
        clienteId: cliente.id,
        clienteNome: cliente.nome,
        prazo,
        prioridade,
        repetir,
        privada,
        dono: rep.dono,
        repasse: rep.repasse,
        editadaManualmente: true,
        atualizadoEm: em,
      };
      const salva = await gravarFn(M, "tarefas", t.id, novo);
      if (chavesRemovidas.length) {
        try { await apagarArquivosFn(chavesRemovidas); } catch {}
      }
      return res.json({ ok: true, acaoRepasse: rep.acaoRepasse, tarefa: publica(salva, hojeFn()) });
    }
    const nova = {
      titulo,
      descricao: txt(b.descricao, 2000),
      observacoes,
      links,
      anexos: anexosFinais,
      clienteId: cliente.id,
      clienteNome: cliente.nome,
      prazo,
      prioridade,
      repetir,
      privada,
      status: "pendente",
      dono: rep.dono,
      repasse: rep.repasse,
      origem: "manual",
      criadoPor: quem(u),
      criadoEm: em,
      atualizadoEm: em,
    };
    return res.json({ ok: true, acaoRepasse: rep.acaoRepasse, tarefa: publica(await gravarFn(M, "tarefas", novoIdFn(), nova), hojeFn()) });
  }

  async function concluir(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const t = await lerTarefaPermitida(u, corpo(req).id, res, lerFn); if (!t) return;
    if (t.status === "concluida") return res.status(409).json({ code: "status", msg: "A tarefa já está concluída." });
    const em = agoraFn(), hoje = hojeFn();
    const repasseFinal = t.repasse?.status === "pendente" ? null : (t.repasse || null);
    const feita = { ...t, status: "concluida", repasse: repasseFinal, concluidaEm: em, concluidaPor: quem(u), atualizadoEm: em };
    let proxima = null;
    // Recorrente: cria a próxima ocorrência uma única vez (mesmo que a tarefa seja reaberta e concluída de novo).
    if (t.repetir && !t.proximaId) {
      const id = novoIdFn();
      proxima = {
        titulo: t.titulo,
        descricao: t.descricao || "",
        observacoes: t.observacoes || "",
        links: Array.isArray(t.links) ? t.links : [],
        anexos: [],
        clienteId: t.clienteId,
        clienteNome: t.clienteNome,
        prazo: proximaData(t, hoje),
        prioridade: t.prioridade,
        repetir: t.repetir,
        privada: Boolean(t.privada),
        status: "pendente",
        dono: t.dono,
        origem: t.origem || "manual",
        anteriorId: t.id,
        criadoPor: quem(u),
        criadoEm: em,
        atualizadoEm: em,
      };
      await gravarFn(M, "tarefas", id, proxima);
      proxima.id = id; feita.proximaId = id;
    }
    await gravarFn(M, "tarefas", t.id, feita);
    return res.json({ ok: true, tarefa: publica(feita, hoje), proxima: proxima && publica(proxima, hoje) });
  }

  async function reabrir(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const t = await lerTarefaPermitida(u, corpo(req).id, res, lerFn); if (!t) return;
    if (t.status !== "concluida") return res.status(409).json({ code: "status", msg: "A tarefa já está pendente." });
    const { concluidaEm, concluidaPor, conclusaoAutomatica, ...resto } = t;
    const novo = { ...resto, status: "pendente", atualizadoEm: agoraFn() };
    await gravarFn(M, "tarefas", t.id, novo);
    return res.json({ ok: true, tarefa: publica(novo, hojeFn()) });
  }

  async function excluir(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const t = await lerTarefaPermitida(u, corpo(req).id, res, lerFn); if (!t) return;
    await apagarFn(M, "tarefas", t.id);
    const chaves = (Array.isArray(t.anexos) ? t.anexos : []).map(a => a?.chave).filter(Boolean);
    if (chaves.length) {
      try { await apagarArquivosFn(chaves); } catch {}
    }
    return res.json({ ok: true });
  }

  async function anexoPreparar(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const b = corpo(req);
    const montado = montarChaveAnexoTarefa({ login: u.login, nome: b.nome, dia: hojeFn() });
    if (montado.erro) return res.status(400).json({ code: montado.erro, msg: montado.msg });
    const tam = Number(b.tamanho) || 0;
    if (tam <= 0 || tam > montado.maxBytes) {
      return res.status(400).json({ code: "arquivo_grande", msg: `O arquivo deve ter até ${Math.round(montado.maxBytes / 1048576)} MB.` });
    }
    const tok = await tokenEnvioDiretoFn(montado.chave, { tipos: [montado.tipo], maxBytes: montado.maxBytes, minutos: 30 });
    return res.json({
      ok: true,
      chave: montado.chave,
      nome: montado.nomeLimpo,
      tipo: montado.tipo,
      categoria: montado.categoria,
      url: tok.url,
      headers: tok.headers,
      storeId: tok.storeId,
    });
  }

  async function anexoUpload(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const b = corpo(req);
    const val = validarUploadBase64Tarefa({ nome: b.nome, b64: b.b64 });
    if (val.erro) return res.status(400).json({ code: val.erro, msg: val.msg });
    const montado = montarChaveAnexoTarefa({ login: u.login, nome: val.nomeLimpo, dia: hojeFn() });
    if (montado.erro) return res.status(400).json({ code: montado.erro, msg: montado.msg });
    const salvo = await guardarFn(montado.chave, val.buf, montado.nomeLimpo, val.tipo);
    return res.json({
      ok: true,
      chave: salvo.chave,
      nome: montado.nomeLimpo,
      tipo: salvo.tipo || val.tipo,
      categoria: val.categoria,
      tamanho: salvo.tamanho || val.buf.length,
    });
  }

  async function anexoVer(u, req, res) {
    if (!usaTarefas(u)) return negado(res);
    const id = String(req.query?.id || "").trim();
    const aid = String(req.query?.aid || "").trim();
    if (!id || !aid) return res.status(400).json({ code: "parametros", msg: "Anexo inválido." });
    const t = await lerFn(M, "tarefas", id);
    if (!t) return res.status(404).json({ code: "nao_encontrado", msg: "Tarefa não encontrada." });
    const podeRepassePend = !t.privada && t.repasse?.status === "pendente" && loginIgual(t.repasse.para?.login, u.login);
    if (!podeVerTarefa(u, t) && !podeRepassePend) {
      return negado(res, t.privada ? "Esta tarefa é privada e pertence a outra pessoa." : "Esta tarefa é de outra pessoa.");
    }
    const anexo = (Array.isArray(t.anexos) ? t.anexos : []).find(a => a && a.id === aid);
    if (!anexo || !anexo.chave) return res.status(404).json({ code: "nao_encontrado", msg: "Anexo não encontrado." });
    const inline = req.query?.download !== "1" && (anexo.categoria === "imagem" || anexo.tipo === "application/pdf");
    return enviarFn(res, anexo.chave, anexo.nome || "anexo", inline, { req, cacheavel: false });
  }

  async function repasseResponder(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!id) return res.status(400).json({ code: "id", msg: "Tarefa inválida." });
    const t = await lerFn(M, "tarefas", id);
    const em = agoraFn();
    const v = validarRespostaRepasse(t, { decisao: b.decisao, motivo: b.motivo }, quem(u), em);
    if (!v.ok) return res.status(v.statusHttp || 400).json({ code: v.code, msg: v.msg });

    const salva = await gravarFn(M, "tarefas", t.id, v.tarefaAtualizada);
    const hoje = hojeFn();
    const avisoPayload = montarAvisoRespostaRepasse({
      tarefa: t,
      decisao: v.decisao,
      respondente: quem(u),
      motivo: v.motivo,
      hoje,
    });
    if (avisoPayload && typeof notificarRespostaFn === "function") {
      try {
        const usuarios = await listarPessoasFn();
        await notificarRespostaFn(avisoPayload, { usuarios, hoje, autor: quem(u) });
      } catch {
        // Falha ao publicar notificação de retorno não impede a resposta do repasse.
      }
    }
    return res.json({ ok: true, decisao: v.decisao, tarefa: publica(salva, hoje) });
  }

  async function repasseCancelar(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!id) return res.status(400).json({ code: "id", msg: "Tarefa inválida." });
    const t = await lerFn(M, "tarefas", id);
    const v = validarCancelamentoRepasse(t, quem(u), veTodas(u), agoraFn());
    if (!v.ok) return res.status(v.statusHttp || 400).json({ code: v.code, msg: v.msg });
    const salva = await gravarFn(M, "tarefas", t.id, v.tarefaAtualizada);
    return res.json({ ok: true, tarefa: publica(salva, hojeFn()) });
  }

  async function repasseDispensar(u, req, res) {
    if (!so(req, res, "POST")) return;
    if (!usaTarefas(u)) return negado(res);
    const t = await lerTarefaPermitida(u, corpo(req).id, res, lerFn); if (!t) return;
    if (!t.repasse || t.repasse.status === "pendente") return res.json({ ok: true, tarefa: publica(t, hojeFn()) });
    const salva = await gravarFn(M, "tarefas", t.id, { ...t, repasse: null, atualizadoEm: agoraFn() });
    return res.json({ ok: true, tarefa: publica(salva, hojeFn()) });
  }

  return {
    inicio,
    tarefas,
    "tarefa.salvar": salvar,
    "tarefa.concluir": concluir,
    "tarefa.reabrir": reabrir,
    "tarefa.excluir": excluir,
    "anexo.preparar": anexoPreparar,
    "anexo.upload": anexoUpload,
    anexo: anexoVer,
    "tarefa.repasse.responder": repasseResponder,
    "tarefa.repasse.cancelar": repasseCancelar,
    "tarefa.repasse.dispensar": repasseDispensar,
  };
}

// ---------- Relatório das 20h ----------
const BLOCOS = [];
export function registrarBlocoRelatorio(id, fn) { if (!BLOCOS.some(b => b.id === id)) BLOCOS.push({ id, fn }); }
const CONFIG_PADRAO = { ativo: true, hora: "20:00", dias: [1, 2, 3, 4, 5], destino: "", numeroTeste: "" };
const HORAS = ["17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00"];   // as rotinas da Vercel passam de hora em hora nesse intervalo
export async function configRelatorio() { return { ...CONFIG_PADRAO, ...((await ler(M, "relatorio_config", "geral")) || {}) }; }
const MAX_ITENS = 15;
const linhaTarefa = t => `• ${t.titulo}${t.clienteNome ? " — " + t.clienteNome : ""}`;

// Monta o relatório do dia: devolve { texto, partes, totais }. "hoje" pode ser simulado nos testes.
export async function montarRelatorio(hoje = hojeLocal(), { listarPessoasFn = pessoasTarefas, listarFn = listar, sincronizarFn = sincronizar } = {}) {
  await sincronizarFn();
  const pessoas = await listarPessoasFn();
  const todas = await listarFn(M, "tarefas");
  const blocos = [];
  let feitasEquipe = 0, pendEquipe = 0, atrasEquipe = 0;
  for (const p of pessoas) {
    const minhas = todas.filter(t => t.dono?.login === p.login && !t.privada);
    const feitas = minhas.filter(t => t.status === "concluida" && dataLocal(t.concluidaEm) === hoje);
    const pend = minhas.filter(t => t.status === "pendente").map(t => ({ ...t, ...situacao(t, hoje) }))
      .sort((a, b) => b.diasAtraso - a.diasAtraso || (a.prazo || "9999").localeCompare(b.prazo || "9999"));
    // Se não for do perfil 'atendimento' e não tiver nenhuma tarefa (feita ou pendente), não polui o relatório
    if (p.funcao !== "atendimento" && !feitas.length && !pend.length) continue;
    feitasEquipe += feitas.length; pendEquipe += pend.length; atrasEquipe += pend.filter(t => t.atrasada).length;
    const linhas = [`*${p.nome}*`];
    if (!feitas.length && !pend.length) linhas.push("Sem tarefas registradas hoje");
    else {
      linhas.push(`✅ Feito hoje: ${feitas.length}`);
      feitas.slice(0, MAX_ITENS).forEach(t => linhas.push(linhaTarefa(t)));
      if (feitas.length > MAX_ITENS) linhas.push(`• … e mais ${feitas.length - MAX_ITENS}`);
      linhas.push(`⏳ Pendente: ${pend.length}`);
      pend.slice(0, MAX_ITENS).forEach(t => {
        const repTxt = t.repasse?.status === "pendente" && t.repasse.para?.nome ? ` _(aguardando aceite de ${t.repasse.para.nome})_` : "";
        linhas.push(linhaTarefa(t) + (t.atrasada ? ` _(atrasada há ${t.diasAtraso} dia${t.diasAtraso > 1 ? "s" : ""})_` : "") + repTxt);
      });
      if (pend.length > MAX_ITENS) linhas.push(`• … e mais ${pend.length - MAX_ITENS}`);
    }
    for (const b of BLOCOS) {
      try { const extra = await b.fn(p, { hoje }); if (extra) linhas.push(extra); }
      catch (e) { console.error("[relatorio] bloco", b.id, String(e?.message || e).slice(0, 120)); }
    }
    blocos.push(linhas.join("\n"));
  }
  if (!pessoas.length) blocos.push("Nenhum atendimento cadastrado.");
  const cabecalho = `*Meu to-do — Resumo do dia (${br(hoje)})*\n_Lista pessoal, não é tarefa de produção_`;
  const rodape = `*Total da equipe:* ✅ ${feitasEquipe} feita${feitasEquipe === 1 ? "" : "s"} · ⏳ ${pendEquipe} pendente${pendEquipe === 1 ? "" : "s"}${atrasEquipe ? ` (${atrasEquipe} atrasada${atrasEquipe === 1 ? "" : "s"})` : ""}`;
  const partes = dividir(cabecalho, blocos, rodape);
  return { hoje, partes, totais: { feitas: feitasEquipe, pendentes: pendEquipe, atrasadas: atrasEquipe, pessoas: pessoas.length } };
}

// Para onde vai o relatório. Fora da produção (previews), SEMPRE vai só para o número de teste.
async function destinos(cfg) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return { lista: numeros(cfg.numeroTeste || process.env.WHATSAPP_TESTE), teste: true };
  return { lista: numeros(cfg.destino || process.env.WHATSAPP_DESTINO), teste: false };
}
async function enviarPartes(lista, partes) {
  const resultados = [];
  for (const n of lista) for (let i = 0; i < partes.length; i++) {
    const r = await enviarTexto(n, partes[i]);
    resultados.push({ destino: mascarar(n), parte: i + 1, ok: r.ok, tentativas: r.tentativas, erro: r.erro });
  }
  return resultados;
}

// Envio do dia (rotina): uma vez por dia, no horário e nos dias configurados. "forcar" ignora horário e dia (não a duplicidade).
export async function executarRelatorio({ agoraData = new Date(), forcar = false, origem = "rotina" } = {}) {
  const cfg = await configRelatorio();
  const hoje = hojeLocal(agoraData), hora = horaLocal(agoraData);
  if (!forcar) {
    if (!cfg.ativo) return { enviado: false, motivo: "desativado" };
    if (!cfg.dias.includes(diaSemana(hoje))) return { enviado: false, motivo: "dia_sem_envio" };
    if (hora < cfg.hora) return { enviado: false, motivo: "antes_do_horario" };
  }
  // Trava do dia: o registro do envio é criado antes de enviar (duas chamadas ao mesmo tempo não duplicam).
  const reg = { data: hoje, status: "enviando", origem, inicio: new Date().toISOString() };
  let pego = await criarSeNovo(M, "relatorio_envios", hoje, reg);
  if (!pego) {
    // Permite nova tentativa se o envio anterior falhou, ficou parcial ou travou em "enviando" (ou quando forçado manualmente).
    const r = await sql`UPDATE docs SET data = ${JSON.stringify({ ...reg, tentativaNova: true })}::jsonb, updated_at = now(), seq = nextval('docs_seq')
                        WHERE path = ${`m/${M}/relatorio_envios/${hoje}`}
                          AND (${forcar} OR COALESCE(data->>'status', '') IN ('falha', 'parcial', 'enviando')) RETURNING id`;
    pego = r.length > 0;
  }
  if (!pego) return { enviado: false, motivo: "ja_enviado_hoje" };
  const rel = await montarRelatorio(hoje);
  const dest = await destinos(cfg);
  let resultados = [], status, erro = "";
  if (!whatsappConfigurado()) { status = "falha"; erro = "WhatsApp não configurado na Vercel."; }
  else if (!dest.lista.length) { status = "falha"; erro = dest.teste ? "Sem número de teste (preview)." : "Sem destino configurado."; }
  else {
    resultados = await enviarPartes(dest.lista, dest.teste ? rel.partes.map(p => "[TESTE DO PREVIEW]\n" + p) : rel.partes);
    const ok = resultados.filter(x => x.ok).length;
    status = ok === resultados.length ? "enviado" : ok ? "parcial" : "falha";
    erro = resultados.find(x => !x.ok)?.erro || "";
  }
  const fim = { ...reg, status, erro, fim: new Date().toISOString(), partes: rel.partes.length, mensagens: rel.partes, totais: rel.totais, resultados, somenteTeste: dest.teste };
  await gravar(M, "relatorio_envios", hoje, fim);
  return { enviado: status !== "falha", status, erro, partes: rel.partes.length };
}

function cronAutorizado(req) {
  const segredo = process.env.CRON_SECRET || "";
  const veio = String(req.headers.authorization || "");
  if (segredo) {
    return veio.length === `Bearer ${segredo}`.length && crypto.timingSafeEqual(Buffer.from(veio), Buffer.from(`Bearer ${segredo}`));
  }
  const ua = String(req.headers["user-agent"] || "");
  return ua.startsWith("vercel-cron/") || req.headers["x-vercel-cron"] === "1";
}

async function relatorioCron(req, res) {
  if (!cronAutorizado(req)) return res.status(401).json({ code: "unauthorized" });
  // Fora da produção (preview e teste local), dá para simular o horário com ?agora=<ISO> para testar o disparo das 20h.
  const simulado = process.env.VERCEL_ENV !== "production" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(req.query.agora || "")) ? new Date(req.query.agora) : null;
  return res.json({ ok: true, ...(await executarRelatorio(simulado && !isNaN(simulado) ? { agoraData: simulado } : {})) });
}

async function relConfig(u, req, res) {
  if (!podeRelatorio20h(u)) return negado(res, "Sem acesso à configuração do relatório das 20h.");
  const cfg = await configRelatorio();
  return res.json({ config: cfg, horas: HORAS, whatsapp: whatsappConfigurado(), producao: process.env.VERCEL_ENV === "production" || !process.env.VERCEL_ENV,
    destinoVercel: numeros(process.env.WHATSAPP_DESTINO).map(mascarar), testeVercel: numeros(process.env.WHATSAPP_TESTE).map(mascarar) });
}
async function relConfigSalvar(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!podeRelatorio20h(u)) return negado(res);
  const b = corpo(req);

  const dias = [...new Set((Array.isArray(b.dias) ? b.dias : []).map(Number).filter(n => n >= 0 && n <= 6))].sort();
  if (!dias.length) return res.status(400).json({ code: "dias", msg: "Escolha pelo menos um dia." });
  if (!HORAS.includes(b.hora)) return res.status(400).json({ code: "hora", msg: "Horário inválido." });
  const destino = numeros(b.destino).join(", "), numeroTeste = numeros(b.numeroTeste).slice(0, 1).join("");
  if (txt(b.destino) && !destino) return res.status(400).json({ code: "destino", msg: "Destino inválido: use números com DDI e DDD, separados por vírgula." });
  if (b.ativo && !destino && !numeros(process.env.WHATSAPP_DESTINO).length) {
    return res.status(400).json({ code: "destino", msg: "Para ligar o envio automático, informe os números de destino." });
  }
  const cfg = { ativo: !!b.ativo, hora: b.hora, dias, destino, numeroTeste, atualizadoPor: quem(u), atualizadoEm: agora() };
  await gravar(M, "relatorio_config", "geral", cfg);
  return res.json({ ok: true, config: cfg });
}
async function relPrevia(u, req, res) {
  if (!podeRelatorio20h(u)) return negado(res);
  const r = await montarRelatorio();
  return res.json(r);
}
// "Enviar agora (teste)": só para o número de teste (da tela ou da Vercel). Não conta como o envio do dia.
async function relTeste(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!podeRelatorio20h(u)) return negado(res);
  const cfg = await configRelatorio();
  const n = numeros(cfg.numeroTeste || process.env.WHATSAPP_TESTE)[0];
  if (!n) return res.status(400).json({ code: "sem_teste", msg: "Informe o número de teste na configuração (ou WHATSAPP_TESTE na Vercel)." });
  if (!whatsappConfigurado()) return res.status(503).json({ code: "whatsapp", msg: "WhatsApp não configurado: faltam WHATSAPP_API_URL e WHATSAPP_TOKEN na Vercel." });
  const rel = await montarRelatorio();
  const resultados = await enviarPartes([n], rel.partes.map(p => "[TESTE]\n" + p));
  const ok = resultados.every(x => x.ok);
  await gravar(M, "relatorio_testes", novoId(), { data: rel.hoje, em: agora(), por: quem(u), status: ok ? "enviado" : "falha", partes: rel.partes.length, mensagens: rel.partes, resultados });
  return res.status(ok ? 200 : 502).json({ ok, partes: rel.partes.length, resultados, msg: ok ? "" : "O envio falhou: " + (resultados.find(x => !x.ok)?.erro || "") });
}
// "Enviar relatório oficial": dispara o relatório oficial do dia para os números de Destino e grava no histórico diário.
async function relEnviar(u, req, res) {
  if (!so(req, res, "POST")) return;
  if (!podeRelatorio20h(u)) return negado(res);
  if (!whatsappConfigurado()) return res.status(503).json({ code: "whatsapp", msg: "WhatsApp não configurado: faltam WHATSAPP_API_URL e WHATSAPP_TOKEN na Vercel." });
  const cfg = await configRelatorio();
  const dest = await destinos(cfg);
  if (!dest.lista.length) return res.status(400).json({ code: "sem_destino", msg: dest.teste ? "Informe o número de teste na configuração (ambiente de preview)." : "Informe os números de destino na configuração (ou WHATSAPP_DESTINO na Vercel)." });
  const r = await executarRelatorio({ forcar: true, origem: "manual (" + (quem(u).nome || u.login) + ")" });
  if (!r.enviado) return res.status(502).json({ ok: false, ...r, msg: "O envio falhou: " + (r.erro || r.motivo || "erro desconhecido") });
  return res.json({ ok: true, ...r });
}
async function relHistorico(u, req, res) {
  if (!podeRelatorio20h(u)) return negado(res);
  const envios = (await listar(M, "relatorio_envios")).map(e => ({ ...e, tipo: "diario" }));
  const testes = (await listar(M, "relatorio_testes")).map(e => ({ ...e, tipo: "teste" }));
  const lista = [...envios, ...testes].sort((a, b) => (b.fim || b.em || b.inicio || "").localeCompare(a.fim || a.em || a.inicio || "")).slice(0, 60);
  return res.json({ historico: lista });
}
async function relVer(u, req, res) {
  if (!podeRelatorio20h(u)) return negado(res);
  const b = req.method === "POST" ? corpo(req) : req.query;
  const col = b.tipo === "teste" ? "relatorio_testes" : "relatorio_envios";
  const docId = String(b.id || b.data || "");
  const doc = docId ? await ler(M, col, docId) : null;
  if (doc && Array.isArray(doc.mensagens) && doc.mensagens.length) {
    return res.json({ ok: true, mensagens: doc.mensagens, reconstruido: false });
  }
  const dia = dataIso(doc?.data || b.data) || hojeLocal();
  const rel = await montarRelatorio(dia);
  if (doc && docId) await gravar(M, col, docId, { ...doc, mensagens: rel.partes });
  return res.json({ ok: true, mensagens: rel.partes, reconstruido: true });
}

export const rotas = {
  ...criarRotasTarefas(),
  "relatorio.config": relConfig, "relatorio.config.salvar": relConfigSalvar, "relatorio.previa": relPrevia,
  "relatorio.teste": relTeste, "relatorio.enviar": relEnviar, "relatorio.historico": relHistorico, "relatorio.ver": relVer,
};
export const publicas = { "relatorio.cron": relatorioCron };
