// Ponte bidirecional entre Kanban de Tarefas (#9) e 02 Aprovação de Peças.
import { sql } from "./_lib.js";
import { ler, gravar, novoId, txt, listar } from "./_mdados.js";
import { infoArquivo, nomeSeguro } from "./_arquivos.js";
import { TIPOS_PECAS, extensaoPeca } from "./_pecas_upload.js";
import { ehChaveBanco, infoBlobNoBanco } from "./_pecas_blobs_db.js";
import { inspecionarLinksDrive } from "./_pecas_drive.js";
import { quem } from "./_http.js";
import { hojeSP } from "./_datas.js";
import { montarObsParaPeca, calcularEntregaKanbanMes, serializarTarefaKanban } from "./_kanban_regras.js";
import { normalizarReacoes } from "./_pecas_reacoes.js";
import { publicarAvisoSistema } from "./_avisos.js";
import { montarNotificacoesKanbanDecisaoCliente } from "./_notificacoes_eventos.js";

const M_PECAS = "pecas";
const MAX_ARQUIVOS = 10;
const MAX_LINKS = 10;
const EXT_THUMB_VALIDA = new Set(["jpg", "jpeg", "jfif", "png", "webp"]);
const agora = () => new Date().toISOString();

function ehErroTabelaKanbanAusente(e) {
  return e?.code === "42P01" || /relation ["']?kanban_(tarefas|eventos)["']? does not exist/i.test(String(e?.message || ""));
}

export async function conferirArquivosKanban(u, lista) {
  const arr = Array.isArray(lista) ? lista : [];
  if (arr.length > MAX_ARQUIVOS) return { erro: `No máximo ${MAX_ARQUIVOS} arquivos por peça.` };
  const out = [];
  const pre = `pecas/${nomeSeguro(u.login).toLowerCase()}/`;
  for (const a of arr) {
    const chave = String(a?.chave || "");
    const ext = extensaoPeca(chave);
    if (!chave.startsWith(pre) || chave.includes("..") || !/^[A-Za-z0-9._\/-]{1,300}$/.test(chave) || !TIPOS_PECAS[ext]) {
      return { erro: "Arquivo inválido. Envie de novo." };
    }
    const info = ehChaveBanco(chave) ? await infoBlobNoBanco(chave) : await infoArquivo(chave);
    if (!info) return { erro: `O arquivo "${txt(a?.nome, 80)}" não chegou ao armazenamento. Envie de novo.` };
    const item = { chave, nome: txt(a?.nome, 160) || chave.split("/").pop(), tipo: TIPOS_PECAS[ext], tamanho: info.tamanho };
    const thumbBruta = String(a?.thumbChave || "");
    if (thumbBruta) {
      const extThumb = extensaoPeca(thumbBruta);
      if (thumbBruta.startsWith(pre) && !thumbBruta.includes("..") && /^[A-Za-z0-9._\/-]{1,300}$/.test(thumbBruta) && EXT_THUMB_VALIDA.has(extThumb)) {
        try {
          const infoThumb = ehChaveBanco(thumbBruta) ? await infoBlobNoBanco(thumbBruta) : await infoArquivo(thumbBruta);
          if (infoThumb) item.thumbChave = thumbBruta;
        } catch {}
      }
    }
    out.push(item);
  }
  return { arquivos: out };
}

export function conferirLinksKanban(lista) {
  const arr = (Array.isArray(lista) ? lista : []).map(l => txt(l, 600)).filter(Boolean);
  if (arr.length > MAX_LINKS) return { erro: `No máximo ${MAX_LINKS} links.` };
  for (const l of arr) {
    let url;
    try { url = new URL(l); } catch { return { erro: `Link inválido: ${l.slice(0, 80)}` }; }
    if (url.protocol !== "https:" || !/(^|\.)(drive|docs)\.google\.com$/.test(url.hostname)) {
      return { erro: "Use links do Google Drive (https://drive.google.com/...)." };
    }
  }
  return { links: arr };
}

// Cria (v1) ou reenvia (v2+) uma peça em m/pecas/pecas a partir de um card do Kanban.
export async function enviarTarefaParaAprovacaoPecas({
  tarefa,
  u,
  arquivos = [],
  links = [],
  obsExtra = "",
  aprovadores = [],
  lerPeca = id => ler(M_PECAS, "pecas", id),
  gravarPeca = (id, doc) => gravar(M_PECAS, "pecas", id, doc),
  inspecionarDrive = inspecionarLinksDrive,
} = {}) {
  const em = agora();
  const obs = montarObsParaPeca(tarefa, obsExtra);
  let linksMeta = {};
  if (links.length) {
    try { linksMeta = await inspecionarDrive(links); } catch {}
  }

  const pecaIdExistente = String(tarefa.peca_id || tarefa.pecaId || "").trim();
  const existente = pecaIdExistente ? await lerPeca(pecaIdExistente) : null;

  if (existente) {
    const n = (Number(existente.versao) || 1) + 1;
    existente.titulo = txt(tarefa.titulo_card || tarefa.tituloCard || existente.titulo, 160);
    existente.tipoMidia = String(tarefa.tipo_midia || tarefa.tipoMidia || existente.tipoMidia || "online").toLowerCase();
    existente.mesProducao = String(tarefa.mes_producao || tarefa.mesProducao || existente.mesProducao || "");
    existente.kanbanTarefaId = tarefa.id;
    existente.versoes = Array.isArray(existente.versoes) ? existente.versoes : [];
    existente.versoes.push({ n, enviadaEm: em, obs, arquivos, links, linksMeta });
    existente.historico = Array.isArray(existente.historico) ? existente.historico : [];
    existente.historico.push({
      id: novoId(),
      tipo: "reenvio",
      versao: n,
      em,
      por: quem(u),
      comentario: obs || "Nova versão enviada pelo Kanban",
      mencoes: [],
      vistoPor: [u.login],
    });
    Object.assign(existente, {
      versao: n,
      status: "pendente",
      statusCliente: "",
      motivoRecusaCliente: "",
      atualizadoEm: em,
      arquivada: false,
    });
    delete existente.arquivadaEm;
    await gravarPeca(existente.id || pecaIdExistente, existente);
    return { pecaId: existente.id || pecaIdExistente, versao: n, reenvio: true };
  }

  const pecaId = novoId();
  const nova = {
    titulo: txt(tarefa.titulo_card || tarefa.tituloCard || tarefa.cliente_nome, 160),
    clienteId: tarefa.cliente_id || tarefa.clienteId,
    clienteNome: tarefa.cliente_nome || tarefa.clienteNome,
    tipoMidia: String(tarefa.tipo_midia || tarefa.tipoMidia || "online").toLowerCase(),
    mesProducao: String(tarefa.mes_producao || tarefa.mesProducao || ""),
    kanbanTarefaId: tarefa.id,
    remetente: quem(u),
    aprovadores: Array.isArray(aprovadores) ? aprovadores : [],
    status: "pendente",
    statusCliente: "",
    versao: 1,
    versoes: [{ n: 1, enviadaEm: em, obs, arquivos, links, linksMeta }],
    historico: [{
      id: novoId(),
      tipo: "envio",
      versao: 1,
      em,
      por: quem(u),
      comentario: obs,
      mencoes: [],
      vistoPor: [u.login],
    }],
    criadoEm: em,
    atualizadoEm: em,
  };
  await gravarPeca(pecaId, nova);
  return { pecaId, versao: 1, reenvio: false };
}

// Chamado por api/_pecas.js quando um coordenador aprova, pede alteração ou reprova uma peça.
export async function sincronizarKanbanAposDecisaoInterna({
  peca,
  decisao,
  comentario = "",
  autor,
  db = sql,
} = {}) {
  if (!peca || !peca.id) return { sincronizado: false };
  const autorObj = autor || { login: "sistema", nome: "Central Quinze" };
  try {
    const tarefaId = String(peca.kanbanTarefaId || "").trim();
    const rows = tarefaId
      ? await db`SELECT id, coluna FROM kanban_tarefas WHERE id = ${tarefaId} AND NOT excluido LIMIT 1`
      : await db`SELECT id, coluna FROM kanban_tarefas WHERE peca_id = ${peca.id} AND NOT excluido LIMIT 1`;
    if (!rows.length) return { sincronizado: false };

    const t = rows[0];
    const evId = `kev-${novoId()}`;

    if (decisao === "aprovada") {
      await db`
        UPDATE kanban_tarefas
        SET coluna = 'aprovacao_cliente',
            status_design = 'em_revisao',
            aprovado_interno_em = now(),
            ultimo_motivo_recusa = '',
            ultima_origem_recusa = '',
            atualizado_por_login = ${autorObj.login},
            atualizado_por_nome = ${autorObj.nome},
            atualizado_em = now()
        WHERE id = ${t.id} AND NOT excluido
      `;
      await db`
        INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, peca_id, versao_peca, autor_login, autor_nome)
        VALUES (${evId}, ${t.id}, 'aprovacao_interna', ${t.coluna}, 'aprovacao_cliente', ${txt(comentario, 1000)}, ${peca.id}, ${Number(peca.versao) || 1}, ${autorObj.login}, ${autorObj.nome})
      `;
      return { sincronizado: true, tarefaId: t.id, paraColuna: "aprovacao_cliente" };
    }

    if (decisao === "reprovada" || decisao === "alteracao_solicitada") {
      const mot = txt(comentario, 1000) || (decisao === "reprovada" ? "Peça reprovada na aprovação interna." : "Alteração solicitada na aprovação interna.");
      await db`
        UPDATE kanban_tarefas
        SET coluna = 'direcao_arte',
            status_design = 'para_alteracao',
            ultimo_motivo_recusa = ${mot},
            ultima_origem_recusa = 'interna',
            total_recusas_internas = total_recusas_internas + 1,
            atualizado_por_login = ${autorObj.login},
            atualizado_por_nome = ${autorObj.nome},
            atualizado_em = now()
        WHERE id = ${t.id} AND NOT excluido
      `;
      await db`
        INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, peca_id, versao_peca, autor_login, autor_nome)
        VALUES (${evId}, ${t.id}, 'recusa_interna', ${t.coluna}, 'direcao_arte', ${mot}, ${peca.id}, ${Number(peca.versao) || 1}, ${autorObj.login}, ${autorObj.nome})
      `;
      return { sincronizado: true, tarefaId: t.id, paraColuna: "direcao_arte" };
    }
    return { sincronizado: false };
  } catch (e) {
    if (ehErroTabelaKanbanAusente(e)) return { sincronizado: false, tabelaAusente: true };
    console.error("[kanban] sincronizar decisao interna:", String(e?.message || e).slice(0, 140));
    return { sincronizado: false, erro: true };
  }
}

// Atualiza o status do cliente na peça vinculada em 02 Aprovação de Peças (mantendo histórico e menção ao DA em recusa).
export async function registrarDecisaoClienteNaPeca({
  pecaId,
  aprovado,
  motivo = "",
  autor,
  lerPeca = id => ler(M_PECAS, "pecas", id),
  gravarPeca = (id, doc) => gravar(M_PECAS, "pecas", id, doc),
} = {}) {
  const pid = String(pecaId || "").trim();
  if (!pid) return { ok: false };
  const p = await lerPeca(pid);
  if (!p) return { ok: false };
  const em = agora();
  const autorObj = autor || { login: "sistema", nome: "Central Quinze" };
  p.historico = Array.isArray(p.historico) ? p.historico : [];
  const mencoes = [];
  if (!aprovado && p.remetente?.login && p.remetente.login !== autorObj.login) {
    mencoes.push({ login: p.remetente.login, nome: p.remetente.nome || p.remetente.login });
  }
  p.historico.push({
    id: novoId(),
    tipo: aprovado ? "aprovada_cliente" : "recusada_cliente",
    versao: Number(p.versao) || 1,
    em,
    por: autorObj,
    comentario: aprovado ? (txt(motivo, 1000) || "Peça aprovada pelo cliente.") : txt(motivo, 2000),
    mencoes,
    vistoPor: [autorObj.login],
  });
  p.statusCliente = aprovado ? "aprovada_cliente" : "recusada_cliente";
  if (aprovado) {
    p.aprovadoClienteEm = em;
    p.motivoRecusaCliente = "";
  } else {
    p.motivoRecusaCliente = txt(motivo, 1000);
  }
  p.atualizadoEm = em;
  await gravarPeca(p.id || pid, p);
  return { ok: true, peca: p };
}

// Aplica decisão do cliente tanto pelo Kanban quanto pela Fila de Aprovação de Peças (mantendo ambos sincronizados).
export async function aplicarDecisaoCliente({
  tarefaId = "",
  pecaId = "",
  aprovado,
  motivo = "",
  autor,
  db = sql,
  lerPeca = id => ler(M_PECAS, "pecas", id),
  gravarPeca = (id, doc) => gravar(M_PECAS, "pecas", id, doc),
  notificar = publicarAvisoSistema,
  hojeFn = hojeSP,
} = {}) {
  const autorObj = autor || { login: "sistema", nome: "Central Quinze" };
  const mot = txt(motivo, 1000);
  if (!aprovado && !mot) {
    return { ok: false, status: 400, code: "motivo_obrigatorio", erro: "Informe o motivo da recusa/ajuste do cliente." };
  }

  let tarefa = null;
  try {
    const rows = tarefaId
      ? await db`SELECT * FROM kanban_tarefas WHERE id = ${tarefaId} AND NOT excluido LIMIT 1`
      : pecaId
        ? await db`SELECT * FROM kanban_tarefas WHERE peca_id = ${pecaId} AND NOT excluido LIMIT 1`
        : [];
    if (rows.length) tarefa = rows[0];
  } catch (e) {
    if (!ehErroTabelaKanbanAusente(e)) throw e;
  }

  if (tarefaId && !tarefa) {
    return { ok: false, status: 404, code: "nao_encontrado", erro: "Tarefa não encontrada no Kanban." };
  }
  if (tarefa && tarefa.coluna !== "aprovacao_cliente") {
    return {
      ok: false,
      status: 409,
      code: "coluna_invalida",
      erro: "A decisão do cliente só pode ser registrada quando a tarefa estiver em Aprovação do cliente.",
    };
  }

  const pid = String(pecaId || tarefa?.peca_id || "").trim();
  let tarefaAtualizada = tarefa;

  if (tarefa) {
    const evId = `kev-${novoId()}`;
    if (aprovado) {
      const [row] = await db`
        UPDATE kanban_tarefas
        SET coluna = 'aprovado_cliente',
            status_design = 'em_revisao',
            aprovado_cliente_em = now(),
            ultimo_motivo_recusa = '',
            ultima_origem_recusa = '',
            atualizado_por_login = ${autorObj.login},
            atualizado_por_nome = ${autorObj.nome},
            atualizado_em = now()
        WHERE id = ${tarefa.id} AND NOT excluido
        RETURNING *
      `;
      tarefaAtualizada = row;
      await db`
        INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, peca_id, autor_login, autor_nome)
        VALUES (${evId}, ${tarefa.id}, 'aprovacao_cliente', 'aprovacao_cliente', 'aprovado_cliente', ${mot}, ${pid}, ${autorObj.login}, ${autorObj.nome})
      `;
    } else {
      const [row] = await db`
        UPDATE kanban_tarefas
        SET coluna = 'direcao_arte',
            status_design = 'para_alteracao',
            ultimo_motivo_recusa = ${mot},
            ultima_origem_recusa = 'cliente',
            total_recusas_cliente = total_recusas_cliente + 1,
            atualizado_por_login = ${autorObj.login},
            atualizado_por_nome = ${autorObj.nome},
            atualizado_em = now()
        WHERE id = ${tarefa.id} AND NOT excluido
        RETURNING *
      `;
      tarefaAtualizada = row;
      await db`
        INSERT INTO kanban_eventos (id, tarefa_id, tipo, de_coluna, para_coluna, motivo, peca_id, autor_login, autor_nome)
        VALUES (${evId}, ${tarefa.id}, 'recusa_cliente', 'aprovacao_cliente', 'direcao_arte', ${mot}, ${pid}, ${autorObj.login}, ${autorObj.nome})
      `;
    }
  }

  let pecaAtualizada = null;
  if (pid) {
    const rPeca = await registrarDecisaoClienteNaPeca({ pecaId: pid, aprovado, motivo: mot, autor: autorObj, lerPeca, gravarPeca });
    if (rPeca.ok) pecaAtualizada = rPeca.peca;
  }

  if (tarefaAtualizada && typeof notificar === "function") {
    const payloads = montarNotificacoesKanbanDecisaoCliente({
      tarefa: tarefaAtualizada,
      aprovado,
      motivo: mot,
      autorLogin: autorObj.login,
      autorNome: autorObj.nome,
      hoje: hojeFn(),
    });
    const remetentePeca = !aprovado && pecaAtualizada?.remetente?.login
      ? String(pecaAtualizada.remetente.login).trim().toLowerCase()
      : "";
    for (const pAviso of payloads) {
      const alvos = remetentePeca
        ? (pAviso.publicoAlvo || []).filter(lg => lg !== remetentePeca)
        : pAviso.publicoAlvo;
      if (!alvos || !alvos.length) continue;
      try {
        await notificar({ ...pAviso, publicoAlvo: alvos }, { db, hojeFn, autor: autorObj });
      } catch {}
    }
  }

  return { ok: true, tarefa: tarefaAtualizada, peca: pecaAtualizada };
}

// Consolida entregas oficiais do Kanban para o Dashboard mensal de Aprovação de Peças.
export async function buscarEntregaKanbanMes(mes, carteira = [], { db = sql } = {}) {
  try {
    const rows = await db`
      SELECT id, cliente_id, tipo_midia, coluna, excluido
      FROM kanban_tarefas
      WHERE mes_producao = ${String(mes || "")} AND NOT excluido
    `;
    const resumo = calcularEntregaKanbanMes(rows || [], carteira);
    return { disponivel: true, temCardsNoMes: (rows || []).length > 0, ...resumo };
  } catch (e) {
    if (ehErroTabelaKanbanAusente(e)) {
      return { disponivel: false, temCardsNoMes: false, totalCards: 0, onlineEntregues: 0, offlineEntregues: 0, metaConteudos: 0, pctEntrega: null, porCliente: {}, clientes: [] };
    }
    throw e;
  }
}

export async function listarPecasParaSincronizar() {
  return listar(M_PECAS, "pecas");
}

export function pecaTemArteEnviada(peca) {
  if (!peca || !Array.isArray(peca.versoes) || !peca.versoes.length) return false;
  const atual = peca.versoes[peca.versoes.length - 1];
  if (!atual) return false;
  const temArq = Array.isArray(atual.arquivos) && atual.arquivos.length > 0;
  const temLink = Array.isArray(atual.links) && atual.links.length > 0;
  return temArq || temLink;
}

export function serializarPecaPublicaKanban(p, loginAtual = "") {
  if (!p) return null;
  const versoes = (Array.isArray(p.versoes) ? p.versoes : []).map(v => ({
    n: Number(v.n) || 1,
    enviadaEm: v.enviadaEm || null,
    obs: v.obs || "",
    links: Array.isArray(v.links) ? v.links : [],
    linksMeta: v.linksMeta || {},
    arquivos: (Array.isArray(v.arquivos) ? v.arquivos : []).map((a, i) => ({
      i,
      nome: a.nome || "arquivo",
      tipo: a.tipo || "application/octet-stream",
      tamanho: Number(a.tamanho) || 0,
      expirado: Boolean(a.expirado),
      temThumb: Boolean(a.thumbChave),
    })),
  }));
  return {
    id: p.id,
    titulo: p.titulo || "",
    clienteId: p.clienteId || "",
    clienteNome: p.clienteNome || "",
    tipoMidia: p.tipoMidia || "online",
    mesProducao: p.mesProducao || "",
    kanbanTarefaId: p.kanbanTarefaId || "",
    remetente: p.remetente || null,
    enviadoPor: p.enviadoPor || null,
    aprovadores: Array.isArray(p.aprovadores) ? p.aprovadores : [],
    status: p.status || "pendente",
    statusCliente: p.statusCliente || "",
    aprovadoClienteEm: p.aprovadoClienteEm || null,
    motivoRecusaCliente: p.motivoRecusaCliente || "",
    versao: Number(p.versao) || versoes.length || 1,
    criadoEm: p.criadoEm || null,
    atualizadoEm: p.atualizadoEm || null,
    minha: Boolean(loginAtual && (p.remetente?.login === loginAtual || p.enviadoPor?.login === loginAtual)),
    reacoes: normalizarReacoes(p.reacoes),
    versoes,
    historico: (Array.isArray(p.historico) ? p.historico : []).map(h =>
      h && h.reacoes ? { ...h, reacoes: normalizarReacoes(h.reacoes) } : h
    ),
  };
}

export function montarFilaAprovacaoKanban({
  tarefas = [],
  pecas = [],
  planejamentos = [],
  loginAtual = "",
} = {}) {
  const pecaPorId = new Map();
  const pecaPorTarefa = new Map();
  for (const p of Array.isArray(pecas) ? pecas : []) {
    if (!p || !p.id || p.arquivada) continue;
    pecaPorId.set(p.id, p);
    if (p.kanbanTarefaId) pecaPorTarefa.set(p.kanbanTarefaId, p);
  }

  const planPorId = new Map();
  for (const pl of Array.isArray(planejamentos) ? planejamentos : []) {
    if (pl?.id) planPorId.set(pl.id, pl);
  }

  const contadores = {
    em_revisao: 0,
    aguardando_cliente: 0,
    aprovada_cliente: 0,
    para_alteracao: 0,
    todas: 0,
  };
  const itens = [];

  for (const raw of Array.isArray(tarefas) ? tarefas : []) {
    if (!raw || raw.excluido) continue;
    const t = raw.tituloCard !== undefined ? raw : serializarTarefaKanban(raw);
    const peca = (t.pecaId && pecaPorId.get(t.pecaId)) || pecaPorTarefa.get(t.id) || null;
    if (!peca || !pecaTemArteEnviada(peca)) continue;

    let categoriaFila = "em_revisao";
    if (t.coluna === "aprovacao_interna" || peca.status === "pendente") {
      categoriaFila = "em_revisao";
    } else if (t.coluna === "aprovacao_cliente") {
      categoriaFila = "aguardando_cliente";
    } else if (t.coluna === "aprovado_cliente") {
      categoriaFila = "aprovada_cliente";
    } else {
      categoriaFila = "para_alteracao";
    }

    contadores[categoriaFila]++;
    contadores.todas++;

    const pl = t.planejamentoId ? planPorId.get(t.planejamentoId) : null;
    itens.push({
      categoriaFila,
      planejamentoTitulo: pl?.titulo || "",
      tarefa: t,
      peca: serializarPecaPublicaKanban(peca, loginAtual),
    });
  }

  const ordCat = { em_revisao: 1, para_alteracao: 2, aguardando_cliente: 3, aprovada_cliente: 4 };
  itens.sort((a, b) => {
    const oa = ordCat[a.categoriaFila] || 9;
    const ob = ordCat[b.categoriaFila] || 9;
    if (oa !== ob) return oa - ob;
    const ta = String(a.peca?.atualizadoEm || a.tarefa?.enviadoAprovacaoEm || a.tarefa?.atualizadoEm || "");
    const tb = String(b.peca?.atualizadoEm || b.tarefa?.enviadoAprovacaoEm || b.tarefa?.atualizadoEm || "");
    return tb.localeCompare(ta);
  });

  return { itens, contadores };
}
