// Regras puras do Kanban de Tarefas (Task #9):
// 6 colunas, montagem padronizada do nome, validação Online/Offline, travas de transição e entrega mensal.

export const COLUNAS_KANBAN = [
  { id: "a_fazer", nome: "A fazer", ordem: 1, automatica: false },
  { id: "elaborando", nome: "Elaborando", ordem: 2, automatica: false },
  { id: "direcao_arte", nome: "Direção de arte", ordem: 3, automatica: false },
  { id: "aprovacao_interna", nome: "Aprovação interna", ordem: 4, automatica: false },
  { id: "aprovacao_cliente", nome: "Aprovação do cliente", ordem: 5, automatica: true },
  { id: "aprovado_cliente", nome: "Aprovado pelo cliente", ordem: 6, automatica: true },
];

export const IDS_COLUNAS = COLUNAS_KANBAN.map(c => c.id);

export const STATUS_DESIGN_KANBAN = [
  { id: "para_fazer", nome: "Para fazer", ordem: 1 },
  { id: "em_andamento", nome: "Em andamento", ordem: 2 },
  { id: "em_revisao", nome: "Em revisão", ordem: 3 },
  { id: "para_alteracao", nome: "Para alteração", ordem: 4 },
];
export const IDS_STATUS_DESIGN = STATUS_DESIGN_KANBAN.map(s => s.id);

export const PRIORIDADES_KANBAN = [
  { id: "urgente", nome: "Urgente", ordem: 1 },
  { id: "alta", nome: "Alta", ordem: 2 },
  { id: "normal", nome: "Normal", ordem: 3 },
  { id: "baixa", nome: "Baixa", ordem: 4 },
];
export const IDS_PRIORIDADES = PRIORIDADES_KANBAN.map(p => p.id);

export const FORMATOS_PADRAO = ["Post", "Carrossel", "Reels", "Story", "TAG"];

export const INSTRUCOES_CAMPOS = {
  online: {
    ideia: "Explique a ideia geral e o objetivo do criativo para o designer entender, com detalhes e referências.",
    paginas: "Conteúdo textual do criativo. Em carrossel ou peça com várias telas, use um campo por página para o diretor de arte não se confundir.",
    fotoSugestao: "Links de fotos, vídeos e logos a usar, com o modo de uso. Use apenas bancos de imagem livres ou material autorizado pelo cliente (direitos autorais).",
    legenda: "Clara, real e sem prolixidade, na linguagem do cliente. Inclua o CTA (chamada para ação) aqui dentro da legenda.",
  },
  offline: {
    ideia: "Descreva a ideia central da peça offline e referências visuais.",
    objetivo: "Qual é o objetivo desta peça (ex.: divulgação de campanha, sinalização, brinde, evento)?",
    localAplicacao: "Onde o material será aplicado ou distribuído (ex.: fachada, outdoor, recepção, evento)?",
    publicoAlvo: "Quem vai ver ou receber esta peça?",
    formatosMedidas: "Informe os formatos, dimensões, sangria ou especificações de impressão.",
  },
};

const limparTexto = (v, max = 4000) => String(v ?? "").trim().slice(0, max);

export const idKanbanValido = id => /^kb-[A-Za-z0-9_-]{4,40}$/.test(String(id || ""));
export const mesIsoValido = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ""));
export function proximoMesIso(ym) {
  if (!mesIsoValido(ym)) return "";
  const [ano, mes] = String(ym).split("-").map(Number);
  const proxMes = mes === 12 ? 1 : mes + 1;
  const proxAno = mes === 12 ? ano + 1 : ano;
  return `${proxAno}-${String(proxMes).padStart(2, "0")}`;
}
export const dataIsoValida = d => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(d || ""));
export const horaValida = h => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(h || ""));

// Converte DATE retornado pelo driver Postgres (objeto Date) ou string ISO para "AAAA-MM-DD".
export function extrairDataIso(v) {
  if (!v) return "";
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return "";
}

export function normalizarPrioridade(v) {
  const s = String(v || "").trim().toLowerCase();
  return IDS_PRIORIDADES.includes(s) ? s : "normal";
}

export function normalizarStatusDesign(v) {
  const s = String(v || "").trim().toLowerCase();
  return IDS_STATUS_DESIGN.includes(s) ? s : "para_fazer";
}

// Considera produzida pelo designer a tarefa que já foi enviada para revisão (Aprovação interna) em diante.
export function tarefaProduzidaPorDesign(tarefa) {
  const col = String(tarefa?.coluna || "");
  return ["aprovacao_interna", "aprovacao_cliente", "aprovado_cliente"].includes(col);
}

export function resolverStatusDesignEfetivo(tarefa) {
  const col = String(tarefa?.coluna || "");
  if (tarefaProduzidaPorDesign(tarefa)) return "em_revisao";
  const raw = String(tarefa?.statusDesign ?? tarefa?.status_design ?? "").trim().toLowerCase();
  if (col === "direcao_arte") {
    if (raw === "em_andamento") return "em_andamento";
    if (raw === "para_alteracao" || emAlteracaoAtiva(tarefa)) return "para_alteracao";
    return "para_fazer";
  }
  return normalizarStatusDesign(raw);
}

export function progressoSubtarefa(tarefa) {
  return tarefaProduzidaPorDesign(tarefa) ? 100 : 0;
}

export function totalAlteracoesTarefa(tarefa) {
  const i = Number(tarefa?.totalRecusasInternas ?? tarefa?.total_recusas_internas) || 0;
  const c = Number(tarefa?.totalRecusasCliente ?? tarefa?.total_recusas_cliente) || 0;
  return i + c;
}

export function emAlteracaoAtiva(tarefa) {
  return String(tarefa?.coluna || "") === "direcao_arte"
    && Boolean(String(tarefa?.ultimoMotivoRecusa ?? tarefa?.ultimo_motivo_recusa ?? "").trim());
}

export function normalizarFormatos(extras = []) {
  const mapa = new Map();
  for (const f of [...FORMATOS_PADRAO, ...(Array.isArray(extras) ? extras : [])]) {
    const limpo = limparTexto(f, 40).replace(/\s+/g, " ");
    if (!limpo) continue;
    const chave = limpo.toLowerCase();
    if (!mapa.has(chave)) mapa.set(chave, limpo);
  }
  return [...mapa.values()];
}

// Monta "DD/MM - FORMATO - TÍTULO RESUMO" (mesmo formato para peças online e offline).
export function montarTituloCard({ dataPeca = "", formato = "", tituloResumo = "" } = {}) {
  const dIso = extrairDataIso(dataPeca);
  const data = dataIsoValida(dIso) ? `${dIso.slice(8, 10)}/${dIso.slice(5, 7)}` : "";
  const fmt = limparTexto(formato, 40).toUpperCase();
  const tit = limparTexto(tituloResumo, 140).toUpperCase();
  return [data, fmt, tit].filter(Boolean).join(" - ");
}

export function normalizarPaginas(bruto) {
  let lista = [];
  if (Array.isArray(bruto)) {
    lista = bruto.map(item => (typeof item === "string" ? item : item?.texto ?? ""));
  } else if (typeof bruto === "string" && bruto.trim()) {
    lista = [bruto];
  }
  const limpas = lista.slice(0, 20).map((texto, idx) => ({
    pagina: idx + 1,
    texto: limparTexto(texto, 3000),
  }));
  return limpas.length ? limpas : [{ pagina: 1, texto: "" }];
}

export function normalizarConteudo(tipoMidia, bruto = {}) {
  const c = bruto && typeof bruto === "object" ? bruto : {};
  const tipo = String(tipoMidia || "online").toLowerCase() === "offline" ? "offline" : "online";
  if (tipo === "offline") {
    return {
      ideia: limparTexto(c.ideia, 4000),
      objetivo: limparTexto(c.objetivo, 2000),
      localAplicacao: limparTexto(c.localAplicacao, 2000),
      publicoAlvo: limparTexto(c.publicoAlvo, 2000),
      formatosMedidas: limparTexto(c.formatosMedidas, 2000),
    };
  }
  return {
    ideia: limparTexto(c.ideia, 4000),
    paginas: normalizarPaginas(c.paginas),
    fotoSugestao: limparTexto(c.fotoSugestao, 3000),
    legenda: limparTexto(c.legenda, 5000),
  };
}

export function validarPadraoCompleto(tarefa) {
  const faltantes = [];
  const tipo = String(tarefa?.tipoMidia || tarefa?.tipo_midia || "").toLowerCase();
  if (!["online", "offline"].includes(tipo)) faltantes.push("Tipo da peça (Online ou Offline)");

  const dataPeca = extrairDataIso(tarefa?.dataPeca ?? tarefa?.data_peca);
  const formato = limparTexto(tarefa?.formato, 40);
  const tituloResumo = limparTexto(tarefa?.tituloResumo ?? tarefa?.titulo_resumo, 140);
  if (!dataIsoValida(dataPeca)) faltantes.push("Data da peça (para o nome do card)");
  if (!formato) faltantes.push("Formato da peça");
  if (!tituloResumo) faltantes.push("Título resumo");

  const c = normalizarConteudo(tipo, tarefa?.conteudo);
  if (tipo === "offline") {
    if (!c.ideia) faltantes.push("Ideia");
    if (!c.objetivo) faltantes.push("Objetivo");
    if (!c.localAplicacao) faltantes.push("Local de aplicação");
    if (!c.publicoAlvo) faltantes.push("Público-alvo");
    if (!c.formatosMedidas) faltantes.push("Formatos / medidas");
  } else {
    if (!c.ideia) faltantes.push("Ideia");
    const pags = Array.isArray(c.paginas) ? c.paginas : [];
    const temPaginaVazia = !pags.length || pags.some(p => !limparTexto(p.texto, 3000));
    if (temPaginaVazia) {
      faltantes.push(pags.length > 1 ? "Texto/redação de todas as páginas" : "Texto/redação");
    }
    if (!c.fotoSugestao) faltantes.push("Foto sugestão");
    if (!c.legenda) faltantes.push("Legenda (com CTA)");
  }

  return { ok: faltantes.length === 0, faltantes };
}

export function validarEntradaTarefa(input, { mesPadrao = "", formatosPermitidos = FORMATOS_PADRAO } = {}) {
  const b = input && typeof input === "object" ? input : {};
  const tipoMidia = String(b.tipoMidia || "").trim().toLowerCase();
  if (!["online", "offline"].includes(tipoMidia)) {
    return { ok: false, code: "tipo_midia", campo: "tipoMidia", erro: "Escolha se a peça é Online ou Offline." };
  }
  const clienteId = limparTexto(b.clienteId, 120);
  if (!clienteId) {
    return { ok: false, code: "cliente", campo: "clienteId", erro: "Escolha um cliente ativo da Carteira." };
  }
  const mesProducao = mesIsoValido(b.mesProducao) ? String(b.mesProducao) : mesPadrao;
  if (!mesIsoValido(mesProducao)) {
    return { ok: false, code: "mes_producao", campo: "mesProducao", erro: "Informe um mês de produção válido (AAAA-MM)." };
  }
  const dataPecaBruta = String(b.dataPeca || "").trim();
  const dataPeca = dataPecaBruta ? (dataIsoValida(dataPecaBruta) ? dataPecaBruta : null) : "";
  if (dataPeca === null) {
    return { ok: false, code: "data_peca", campo: "dataPeca", erro: "Data da peça inválida." };
  }
  const prazoBruto = String(b.prazo || "").trim();
  const prazo = prazoBruto ? (dataIsoValida(prazoBruto) ? prazoBruto : null) : "";
  if (prazo === null) {
    return { ok: false, code: "prazo", campo: "prazo", erro: "Prazo inválido." };
  }
  const prazoHoraBruta = String(b.prazoHora || "").trim();
  const prazoHora = prazoHoraBruta ? (horaValida(prazoHoraBruta) ? prazoHoraBruta : null) : "";
  if (prazoHora === null) {
    return { ok: false, code: "prazo_hora", campo: "prazoHora", erro: "Horário do prazo inválido (use HH:MM)." };
  }
  const prioridadeBruta = String(b.prioridade || "").trim().toLowerCase();
  if (prioridadeBruta && !IDS_PRIORIDADES.includes(prioridadeBruta)) {
    return { ok: false, code: "prioridade", campo: "prioridade", erro: "Prioridade inválida." };
  }
  const prioridade = normalizarPrioridade(prioridadeBruta);

  const formatoInformado = limparTexto(b.formato, 40);
  let formato = "";
  if (formatoInformado) {
    const listaFmt = normalizarFormatos(formatosPermitidos);
    const achado = listaFmt.find(f => f.toLowerCase() === formatoInformado.toLowerCase());
    if (!achado) {
      return { ok: false, code: "formato", campo: "formato", erro: "Formato não reconhecido na lista da agência." };
    }
    formato = achado;
  }

  const tituloResumo = limparTexto(b.tituloResumo, 140);
  const tituloCard = montarTituloCard({ dataPeca, formato, tituloResumo }) || tituloResumo || "Rascunho sem título";
  const conteudo = normalizarConteudo(tipoMidia, b.conteudo);

  return {
    ok: true,
    dados: {
      mesProducao,
      clienteId,
      tipoMidia,
      dataPeca,
      formato,
      tituloResumo,
      tituloCard,
      responsavelLogin: limparTexto(b.responsavelLogin, 80),
      diretorArteLogin: limparTexto(b.diretorArteLogin, 80),
      prazo,
      prazoHora,
      prioridade,
      conteudo,
      planejamentoId: limparTexto(b.planejamentoId, 80),
    },
  };
}

// Valida regras e travas ao mudar um card de coluna.
export function validarTransicaoColuna(
  tarefa,
  destino,
  { temAnexo = false, motivo = "", origemSistema = "" } = {}
) {
  if (!IDS_COLUNAS.includes(destino)) {
    return { ok: false, code: "coluna_invalida", erro: "Coluna de destino inválida." };
  }
  const atual = String(tarefa?.coluna || "a_fazer");
  if (atual === destino) return { ok: true };

  // Coluna 5 (Aprovação do cliente) só entra automaticamente via aprovação interna em Aprovação de Peças.
  if (destino === "aprovacao_cliente") {
    if (origemSistema !== "aprovacao_interna") {
      return {
        ok: false,
        code: "coluna_automatica",
        erro: "A coluna Aprovação do cliente avança sozinha quando a peça é aprovada internamente em Aprovação de Peças.",
      };
    }
    return { ok: true };
  }

  // Coluna 6 (Aprovado pelo cliente) só entra via registro de decisão do cliente a partir da coluna 5.
  if (destino === "aprovado_cliente") {
    if (origemSistema !== "aprovacao_cliente" || atual !== "aprovacao_cliente") {
      return {
        ok: false,
        code: "coluna_automatica",
        erro: "Use o botão “Cliente aprovou” em uma tarefa que esteja em Aprovação do cliente.",
      };
    }
    return { ok: true };
  }

  // Não permite arrastar manualmente para fora de Aprovado pelo cliente sem recusa/reabertura específica.
  if (atual === "aprovado_cliente") {
    return {
      ok: false,
      code: "ja_aprovado_cliente",
      erro: "Esta tarefa já foi aprovada pelo cliente e contabilizada como entregue.",
    };
  }

  // Voltar de aprovação (interna ou cliente) para Direção de arte exige motivo da recusa.
  if (["aprovacao_interna", "aprovacao_cliente"].includes(atual) && destino === "direcao_arte") {
    if (!limparTexto(motivo, 1000)) {
      return {
        ok: false,
        code: "motivo_obrigatorio",
        erro: "Informe o motivo da recusa/ajuste para devolver a peça à Direção de arte.",
      };
    }
    return { ok: true };
  }

  // Para ir a Direção de arte: padrão completo (sair de Elaborando) + Diretor de Arte obrigatório.
  if (destino === "direcao_arte") {
    const padrao = validarPadraoCompleto(tarefa);
    if (!padrao.ok) {
      return {
        ok: false,
        code: "padrao_incompleto",
        faltantes: padrao.faltantes,
        erro: `Complete o padrão antes de enviar para Direção de arte. Falta: ${padrao.faltantes.join(", ")}.`,
      };
    }
    const da = limparTexto(tarefa?.diretorArteLogin ?? tarefa?.diretor_arte_login, 80);
    if (!da) {
      return {
        ok: false,
        code: "sem_diretor_arte",
        erro: "Escolha o Diretor de arte responsável antes de mover para Direção de arte.",
      };
    }
    return { ok: true };
  }

  // Para ir a Aprovação interna: padrão completo + DA + arquivo/link anexado.
  if (destino === "aprovacao_interna") {
    const padrao = validarPadraoCompleto(tarefa);
    if (!padrao.ok) {
      return {
        ok: false,
        code: "padrao_incompleto",
        faltantes: padrao.faltantes,
        erro: `Complete o padrão antes de enviar para Aprovação interna. Falta: ${padrao.faltantes.join(", ")}.`,
      };
    }
    const da = limparTexto(tarefa?.diretorArteLogin ?? tarefa?.diretor_arte_login, 80);
    if (!da) {
      return {
        ok: false,
        code: "sem_diretor_arte",
        erro: "Escolha o Diretor de arte responsável antes de enviar para Aprovação interna.",
      };
    }
    if (!temAnexo) {
      return {
        ok: false,
        code: "sem_anexo",
        erro: "Anexe pelo menos um arquivo ou link do Google Drive para enviar à Aprovação interna.",
      };
    }
    return { ok: true };
  }

  // Voltar/mover entre A fazer e Elaborando é livre (exceto quando já está em aprovação esperando decisão).
  if (["a_fazer", "elaborando"].includes(destino)) {
    if (["aprovacao_interna", "aprovacao_cliente"].includes(atual) && !origemSistema) {
      return {
        ok: false,
        code: "em_aprovacao",
        erro: "Peças em aprovação retornam primeiro para Direção de arte mediante recusa/ajuste.",
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

// Monta a observação que acompanha a peça na Fila de Aprovação de Peças.
export function montarObsParaPeca(tarefa, obsExtra = "") {
  const c = normalizarConteudo(tarefa?.tipoMidia || tarefa?.tipo_midia, tarefa?.conteudo);
  const linhas = [];
  if (limparTexto(obsExtra, 600)) linhas.push(limparTexto(obsExtra, 600));
  if (String(tarefa?.tipoMidia || tarefa?.tipo_midia) === "offline") {
    if (c.ideia) linhas.push(`Ideia: ${c.ideia}`);
    if (c.objetivo) linhas.push(`Objetivo: ${c.objetivo}`);
    if (c.localAplicacao) linhas.push(`Aplicação: ${c.localAplicacao}`);
    if (c.formatosMedidas) linhas.push(`Formatos: ${c.formatosMedidas}`);
  } else {
    if (c.ideia) linhas.push(`Ideia: ${c.ideia}`);
    if (Array.isArray(c.paginas) && c.paginas.some(p => p.texto)) {
      const txtPags = c.paginas.length > 1
        ? c.paginas.map(p => `[Pág ${p.pagina}] ${p.texto}`).join(" | ")
        : c.paginas[0].texto;
      linhas.push(`Redação: ${txtPags}`);
    }
    if (c.legenda) linhas.push(`Legenda: ${c.legenda}`);
  }
  return linhas.join("\n").slice(0, 1950);
}

// Percentual do mês: peças ONLINE do Kanban aprovadas pelo cliente / conteúdos contratados na carteira.
// Peças offline aparecem no Kanban e no contador offline, mas NÃO entram no percentual da meta.
export function calcularEntregaKanbanMes(tarefas = [], carteira = []) {
  const porCliente = {};
  let totalOnlineEntregues = 0;
  let totalOfflineEntregues = 0;
  let totalCards = 0;

  for (const t of Array.isArray(tarefas) ? tarefas : []) {
    if (!t || t.excluido) continue;
    const cid = String(t.clienteId ?? t.cliente_id ?? "");
    if (!cid) continue;
    const st = (porCliente[cid] ||= {
      totalCards: 0,
      onlineEntregues: 0,
      offlineEntregues: 0,
      aguardandoCliente: 0,
      emProducao: 0,
    });
    st.totalCards++;
    totalCards++;
    const col = String(t.coluna || "");
    const ehOff = String(t.tipoMidia ?? t.tipo_midia ?? "online").toLowerCase() === "offline";
    if (col === "aprovado_cliente") {
      if (ehOff) { st.offlineEntregues++; totalOfflineEntregues++; }
      else { st.onlineEntregues++; totalOnlineEntregues++; }
    } else if (col === "aprovacao_cliente") {
      st.aguardandoCliente++;
    } else {
      st.emProducao++;
    }
  }

  const calcPct = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
  let metaTotal = 0;
  const clientes = (Array.isArray(carteira) ? carteira : []).map(cl => {
    const meta = (Number(cl.conteudos) || 0) + (Number(cl.motions) || 0);
    metaTotal += meta;
    const st = porCliente[cl.id] || { totalCards: 0, onlineEntregues: 0, offlineEntregues: 0, aguardandoCliente: 0, emProducao: 0 };
    return {
      clienteId: cl.id,
      clienteNome: cl.nome,
      metaConteudos: meta,
      ...st,
      pctEntrega: calcPct(st.onlineEntregues, meta),
    };
  });

  return {
    totalCards,
    onlineEntregues: totalOnlineEntregues,
    offlineEntregues: totalOfflineEntregues,
    metaConteudos: metaTotal,
    pctEntrega: calcPct(totalOnlineEntregues, metaTotal),
    porCliente,
    clientes,
  };
}

export function serializarTarefaKanban(r) {
  if (!r) return null;
  const tipoMidia = String(r.tipo_midia || "online").toLowerCase() === "offline" ? "offline" : "online";
  const dataPeca = extrairDataIso(r.data_peca);
  const prazo = extrairDataIso(r.prazo);
  const conteudo = normalizarConteudo(tipoMidia, r.conteudo);
  const obj = {
    id: r.id,
    mesProducao: r.mes_producao || "",
    clienteId: r.cliente_id || "",
    clienteNome: r.cliente_nome || "",
    planejamentoId: r.planejamento_id || "",
    pecaId: r.peca_id || "",
    coluna: r.coluna || "a_fazer",
    ordem: Number(r.ordem) || 0,
    tipoMidia,
    dataPeca,
    formato: r.formato || "",
    tituloResumo: r.titulo_resumo || "",
    tituloCard: r.titulo_card || montarTituloCard({ dataPeca, formato: r.formato, tituloResumo: r.titulo_resumo }),
    responsavelLogin: r.responsavel_login || "",
    responsavelNome: r.responsavel_nome || "",
    diretorArteLogin: r.diretor_arte_login || "",
    diretorArteNome: r.diretor_arte_nome || "",
    prazo,
    prazoHora: r.prazo_hora || "",
    prioridade: normalizarPrioridade(r.prioridade),
    statusDesign: resolverStatusDesignEfetivo(r),
    iniciadoDesignEm: r.iniciado_design_em ? new Date(r.iniciado_design_em).toISOString() : null,
    produzidoPorLogin: r.produzido_por_login || "",
    produzidoPorNome: r.produzido_por_nome || "",
    produzidoEm: r.produzido_em ? new Date(r.produzido_em).toISOString() : null,
    foiProduzida: Boolean(r.produzido_por_login || tarefaProduzidaPorDesign(r)),
    progresso: progressoSubtarefa(r),
    totalAlteracoes: totalAlteracoesTarefa(r),
    emAlteracao: emAlteracaoAtiva(r),
    conteudo,
    ultimoMotivoRecusa: r.ultimo_motivo_recusa || "",
    ultimaOrigemRecusa: r.ultima_origem_recusa || "",
    totalRecusasInternas: Number(r.total_recusas_internas) || 0,
    totalRecusasCliente: Number(r.total_recusas_cliente) || 0,
    enviadoAprovacaoEm: r.enviado_aprovacao_em ? new Date(r.enviado_aprovacao_em).toISOString() : null,
    aprovadoInternoEm: r.aprovado_interno_em ? new Date(r.aprovado_interno_em).toISOString() : null,
    aprovadoClienteEm: r.aprovado_cliente_em ? new Date(r.aprovado_cliente_em).toISOString() : null,
    criadoPorLogin: r.criado_por_login || "",
    criadoPorNome: r.criado_por_nome || "",
    criadoEm: r.criado_em ? new Date(r.criado_em).toISOString() : null,
    atualizadoEm: r.atualizado_em ? new Date(r.atualizado_em).toISOString() : null,
  };
  obj.padrao = validarPadraoCompleto(obj);
  return obj;
}

export function serializarEventoKanban(r) {
  if (!r) return null;
  return {
    id: r.id,
    tarefaId: r.tarefa_id,
    tipo: r.tipo,
    deColuna: r.de_coluna || "",
    paraColuna: r.para_coluna || "",
    motivo: r.motivo || "",
    pecaId: r.peca_id || "",
    versaoPeca: r.versao_peca == null ? null : Number(r.versao_peca),
    autorLogin: r.autor_login || "",
    autorNome: r.autor_nome || "",
    criadoEm: r.criado_em ? new Date(r.criado_em).toISOString() : null,
  };
}
