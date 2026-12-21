// Helpers puros para montar payloads de notificações do Kanban e do Suporte (tabela avisos, exigePopup: false).
import { somarDias } from "./_datas.js";
import { ehContaTecnicaAviso } from "./_avisos_regras.js";
import { AREAS_SUPORTE, STATUS_SUPORTE, TIPOS_SUPORTE } from "./_suporte_regras.js";

const normLogin = lg => String(lg || "").trim().toLowerCase();
const rotuloDe = (lista, id) => lista.find(item => item.id === id)?.rotulo || String(id || "");

function limparAlvos(logins = [], autorLogin = "") {
  const autor = normLogin(autorLogin);
  const out = [];
  for (const raw of Array.isArray(logins) ? logins : [logins]) {
    const lg = normLogin(raw);
    if (!lg || lg === autor || ehContaTecnicaAviso(lg) || out.includes(lg)) continue;
    out.push(lg);
  }
  return out;
}

function cortar(txt, max = 220) {
  const s = String(txt || "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  return s.slice(0, max - 1).trimEnd() + "…";
}

// ---------- Kanban ----------
export function montarNotificacoesKanbanComentario({
  tarefa,
  texto = "",
  autorLogin = "",
  autorNome = "Alguém",
  hoje = "",
  mencionados = [],
} = {}) {
  if (!tarefa || !tarefa.id) return [];
  const alvosMenc = limparAlvos(mencionados, autorLogin);
  const alvos = limparAlvos([
    tarefa.responsavel_login ?? tarefa.responsavelLogin,
    tarefa.diretor_arte_login ?? tarefa.diretorArteLogin,
    tarefa.criado_por_login ?? tarefa.criadoPorLogin,
  ], autorLogin).filter(lg => !alvosMenc.includes(lg));
  const cliente = String(tarefa.cliente_nome || tarefa.clienteNome || "Cliente").trim();
  const tituloCard = String(tarefa.titulo_card || tarefa.tituloCard || "Tarefa").trim();
  const mes = String(tarefa.mes_producao || tarefa.mesProducao || "");
  const url = `/app?m=operacao#kanban?tarefa=${encodeURIComponent(tarefa.id)}${mes ? `&mes=${encodeURIComponent(mes)}` : ""}`;
  const base = {
    publicoTipo: "pessoa",
    dataInicio: hoje,
    dataFim: hoje ? somarDias(hoje, 7) : null,
    exigePopup: false,
    origem: "kanban",
    acaoRotulo: "Abrir tarefa",
    acaoUrl: url,
  };
  const sufixo = Date.now().toString(36);
  const avisos = [];
  if (alvosMenc.length) {
    avisos.push({
      ...base,
      titulo: `Kanban · ${autorNome} mencionou você (${cliente})`,
      texto: `${autorNome} mencionou você em "${tituloCard}": ${cortar(texto, 160)}`,
      publicoAlvo: alvosMenc,
      chaveOrigem: `kanban:comentario-mencao:${tarefa.id}:${sufixo}`,
    });
  }
  if (alvos.length) {
    avisos.push({
      ...base,
      titulo: `Kanban · Novo comentário (${cliente})`,
      texto: `${autorNome} comentou em "${tituloCard}": ${cortar(texto, 160)}`,
      publicoAlvo: alvos,
      chaveOrigem: `kanban:comentario:${tarefa.id}:${sufixo}`,
    });
  }
  return avisos;
}

export function montarNotificacoesKanbanSalvar({
  antes = null,
  depois,
  autorLogin = "",
  autorNome = "Alguém",
  hoje = "",
} = {}) {
  if (!depois || !depois.id) return [];
  const avisos = [];
  const cliente = String(depois.cliente_nome || depois.clienteNome || "Cliente").trim();
  const tituloCard = String(depois.titulo_card || depois.tituloCard || "Tarefa").trim();
  const dataFim = hoje ? somarDias(hoje, 14) : null;

  const respAntes = normLogin(antes?.responsavel_login ?? antes?.responsavelLogin);
  const respDepois = normLogin(depois.responsavel_login ?? depois.responsavelLogin);
  const alvosResp = respDepois && respDepois !== respAntes ? limparAlvos([respDepois], autorLogin) : [];
  if (alvosResp.length) {
    avisos.push({
      titulo: `Kanban · Nova tarefa para você (${cliente})`,
      texto: `${autorNome} atribuiu "${tituloCard}" para você no Kanban.`,
      publicoTipo: "pessoa",
      publicoAlvo: alvosResp,
      dataInicio: hoje,
      dataFim,
      exigePopup: false,
      origem: "kanban",
      chaveOrigem: `kanban:resp:${depois.id}:${respDepois}`,
      acaoRotulo: "Abrir Kanban",
      acaoUrl: "/app?m=operacao#kanban",
    });
  }

  const daAntes = normLogin(antes?.diretor_arte_login ?? antes?.diretorArteLogin);
  const daDepois = normLogin(depois.diretor_arte_login ?? depois.diretorArteLogin);
  const colAntes = String(antes?.coluna || "");
  const colDepois = String(depois.coluna || "");
  const entrouDa = colDepois === "direcao_arte" && colAntes !== "direcao_arte";
  const mudouDa = Boolean(daDepois && daDepois !== daAntes);

  if (daDepois && (mudouDa || entrouDa)) {
    const alvosDa = limparAlvos([daDepois], autorLogin);
    if (alvosDa.length) {
      avisos.push({
        titulo: `Kanban · Direção de arte (${cliente})`,
        texto: entrouDa
          ? `${autorNome} enviou "${tituloCard}" para a sua coluna de Direção de arte.`
          : `${autorNome} definiu você como Diretor de arte em "${tituloCard}".`,
        publicoTipo: "pessoa",
        publicoAlvo: alvosDa,
        dataInicio: hoje,
        dataFim,
        exigePopup: false,
        origem: "kanban",
        chaveOrigem: `kanban:da:${depois.id}:${daDepois}:${colDepois}`,
        acaoRotulo: "Abrir Kanban",
        acaoUrl: "/app?m=operacao#kanban",
      });
    }
  }

  return avisos;
}

export function montarNotificacoesKanbanMover({
  antes,
  depois,
  motivo = "",
  autorLogin = "",
  autorNome = "Alguém",
  hoje = "",
} = {}) {
  if (!antes || !depois || !depois.id || antes.coluna === depois.coluna) return [];
  const avisos = [];
  const cliente = String(depois.cliente_nome || depois.clienteNome || "Cliente").trim();
  const tituloCard = String(depois.titulo_card || depois.tituloCard || "Tarefa").trim();
  const dataFim = hoje ? somarDias(hoje, 14) : null;

  if (depois.coluna === "direcao_arte") {
    const alvosDa = limparAlvos([depois.diretor_arte_login ?? depois.diretorArteLogin], autorLogin);
    if (alvosDa.length) {
      const veioDeAprov = ["aprovacao_interna", "aprovacao_cliente"].includes(antes.coluna);
      const motLimpo = cortar(motivo, 260);
      avisos.push({
        titulo: veioDeAprov
          ? `Kanban · Ajuste solicitado (${cliente})`
          : `Kanban · Direção de arte (${cliente})`,
        texto: veioDeAprov
          ? `${autorNome} devolveu "${tituloCard}" para Direção de arte${motLimpo ? `: ${motLimpo}` : "."}`
          : `${autorNome} moveu "${tituloCard}" para a coluna Direção de arte.`,
        publicoTipo: "pessoa",
        publicoAlvo: alvosDa,
        dataInicio: hoje,
        dataFim,
        exigePopup: false,
        origem: "kanban",
        chaveOrigem: veioDeAprov
          ? `kanban:ajuste:${depois.id}:${Date.now()}`
          : `kanban:da:${depois.id}:${alvosDa[0]}:direcao_arte`,
        acaoRotulo: "Abrir Kanban",
        acaoUrl: "/app?m=operacao#kanban",
      });
    }
  }

  return avisos;
}

export function montarNotificacoesKanbanDecisaoCliente({
  tarefa,
  aprovado,
  motivo = "",
  autorLogin = "",
  autorNome = "Alguém",
  hoje = "",
} = {}) {
  if (!tarefa || !tarefa.id) return [];
  const cliente = String(tarefa.cliente_nome || tarefa.clienteNome || "Cliente").trim();
  const tituloCard = String(tarefa.titulo_card || tarefa.tituloCard || "Tarefa").trim();
  const dataFim = hoje ? somarDias(hoje, 14) : null;

  if (aprovado) {
    const alvos = limparAlvos(
      [tarefa.responsavel_login ?? tarefa.responsavelLogin, tarefa.diretor_arte_login ?? tarefa.diretorArteLogin],
      autorLogin
    );
    if (!alvos.length) return [];
    return [{
      titulo: `Kanban · Aprovado pelo cliente (${cliente})`,
      texto: `${autorNome} registrou a aprovação do cliente em "${tituloCard}". Peça concluída no Kanban!`,
      publicoTipo: "pessoa",
      publicoAlvo: alvos,
      dataInicio: hoje,
      dataFim,
      exigePopup: false,
      origem: "kanban",
      chaveOrigem: `kanban:aprov_cli:${tarefa.id}`,
      acaoRotulo: "Abrir Kanban",
      acaoUrl: "/app?m=operacao#kanban",
    }];
  }

  // Recusa do cliente: notifica DA (e responsável se diferente) caso o card não tenha peça vinculada ou para reforçar o retorno ao Kanban.
  const alvosRecusa = limparAlvos(
    [tarefa.diretor_arte_login ?? tarefa.diretorArteLogin, tarefa.responsavel_login ?? tarefa.responsavelLogin],
    autorLogin
  );
  if (!alvosRecusa.length) return [];
  const motLimpo = cortar(motivo, 260);
  return [{
    titulo: `Kanban · Ajuste do cliente (${cliente})`,
    texto: `${autorNome} registrou pedido de ajuste do cliente em "${tituloCard}"${motLimpo ? `: ${motLimpo}` : "."}`,
    publicoTipo: "pessoa",
    publicoAlvo: alvosRecusa,
    dataInicio: hoje,
    dataFim,
    exigePopup: false,
    origem: "kanban",
    chaveOrigem: `kanban:recusa_cli:${tarefa.id}:${Date.now()}`,
    acaoRotulo: "Abrir Kanban",
    acaoUrl: "/app?m=operacao#kanban",
  }];
}

// ---------- Suporte (/suporte e /dev) ----------
export function montarNotificacaoSuporteNovo({
  chamado,
  devLogins = [],
  autorLogin = "",
  autorNome = "Usuário",
  hoje = "",
} = {}) {
  if (!chamado || !chamado.id) return null;
  const alvos = limparAlvos(devLogins, autorLogin);
  if (!alvos.length) return null;

  const tipoRot = rotuloDe(TIPOS_SUPORTE, chamado.tipo);
  const areaRot = rotuloDe(AREAS_SUPORTE, chamado.area);
  const urg = chamado.urgente ? "🚨 URGENTE · " : "";

  return {
    titulo: `${urg}Suporte #${chamado.id} · ${tipoRot} (${areaRot})`,
    texto: `${autorNome} abriu um chamado: "${cortar(chamado.descricao, 240)}"`,
    publicoTipo: "pessoa",
    publicoAlvo: alvos,
    dataInicio: hoje,
    dataFim: hoje ? somarDias(hoje, 30) : null,
    exigePopup: false,
    origem: "suporte",
    chaveOrigem: `suporte:novo:${chamado.id}`,
    acaoRotulo: "Abrir Painel Dev",
    acaoUrl: "/dev",
  };
}

export function montarNotificacaoSuporteReaberto({
  chamado,
  motivo = "",
  devLogins = [],
  autorLogin = "",
  autorNome = "Usuário",
  hoje = "",
} = {}) {
  if (!chamado || !chamado.id) return null;
  const alvos = limparAlvos(devLogins, autorLogin);
  if (!alvos.length) return null;

  return {
    titulo: `Suporte #${chamado.id} reaberto`,
    texto: `${autorNome} reabriu o chamado #${chamado.id}${motivo ? `: "${cortar(motivo, 220)}"` : "."}`,
    publicoTipo: "pessoa",
    publicoAlvo: alvos,
    dataInicio: hoje,
    dataFim: hoje ? somarDias(hoje, 30) : null,
    exigePopup: false,
    origem: "suporte",
    chaveOrigem: `suporte:reaberto:${chamado.id}:${Number(chamado.reaberturas_count || chamado.reaberturasCount || 1)}`,
    acaoRotulo: "Abrir Painel Dev",
    acaoUrl: "/dev",
  };
}

export function montarNotificacaoSuporteAtualizado({
  antes,
  depois,
  autorLogin = "",
  autorNome = "Suporte Dev",
  hoje = "",
} = {}) {
  if (!antes || !depois || !depois.id) return null;
  const mudouStatus = String(antes.status || "") !== String(depois.status || "");
  const respAntes = String(antes.resposta_usuario || "").trim();
  const respDepois = String(depois.resposta_usuario || "").trim();
  const mudouResp = Boolean(respDepois && respDepois !== respAntes);
  if (!mudouStatus && !mudouResp) return null;

  const alvos = limparAlvos([depois.usuario_login], autorLogin);
  if (!alvos.length) return null;

  const statusRot = rotuloDe(STATUS_SUPORTE, depois.status);
  let titulo = `Suporte #${depois.id} · Nova resposta`;
  if (depois.status === "finalizado" && mudouStatus) {
    titulo = `Suporte #${depois.id} · Finalizado`;
  } else if (depois.status === "em_desenvolvimento" && mudouStatus) {
    titulo = `Suporte #${depois.id} · Em desenvolvimento`;
  } else if (mudouStatus) {
    titulo = `Suporte #${depois.id} · ${statusRot}`;
  }

  const partes = [];
  if (mudouStatus) partes.push(`${autorNome} atualizou o status para "${statusRot}".`);
  else partes.push(`${autorNome} respondeu seu chamado.`);
  if (respDepois) partes.push(`Resposta: "${cortar(respDepois, 260)}"`);

  return {
    titulo,
    texto: partes.join(" "),
    publicoTipo: "pessoa",
    publicoAlvo: alvos,
    dataInicio: hoje,
    dataFim: hoje ? somarDias(hoje, 30) : null,
    exigePopup: false,
    origem: "suporte",
    chaveOrigem: `suporte:resp:${depois.id}:${depois.status}:${respDepois.length}`,
    acaoRotulo: "Ver chamado",
    acaoUrl: "/suporte",
  };
}
