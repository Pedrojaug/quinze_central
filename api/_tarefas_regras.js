// Regras puras do Meu to-do e do fluxo de repasse/troca de responsável (sem dependência de banco).
import { somarDias, br } from "./_datas.js";

export function ehContaTecnicaTarefa(login) {
  return String(login || "").trim().toLowerCase() === "equipe.inteligentte";
}

export function loginIgual(a, b) {
  const la = String(a || "").trim().toLowerCase();
  const lb = String(b || "").trim().toLowerCase();
  return Boolean(la && lb && la === lb);
}

export function filtrarPessoasRepasse(usuarios = [], usaTarefasFn = () => true) {
  const vistos = new Set();
  const out = [];
  for (const u of usuarios || []) {
    if (!u || !u.login) continue;
    if (ehContaTecnicaTarefa(u.login)) continue;
    if (!usaTarefasFn(u)) continue;
    const chave = String(u.login).trim().toLowerCase();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    out.push({
      login: String(u.login).trim(),
      nome: String(u.nome || u.login).trim(),
      funcao: u.funcao || "",
    });
  }
  return out.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export function criarRepassePendente({ id, de, para, em }) {
  return {
    id,
    status: "pendente",
    de: { login: de.login, nome: de.nome || de.login },
    para: { login: para.login, nome: para.nome || para.login },
    solicitadoEm: em,
    respondidoEm: null,
    respondidoPor: null,
    motivoRecusa: "",
  };
}

export function resolverRepasseAoSalvar({
  tarefaAtual = null,
  donoSolicitado = "",
  usuario,
  ehGestor = false,
  pessoas = [],
  novoIdFn = () => Date.now().toString(36),
  em = new Date().toISOString(),
}) {
  const eu = { login: usuario.login, nome: usuario.nome || usuario.login };
  const alvoLogin = String(donoSolicitado || "").trim();
  const acharPessoa = lg => (pessoas || []).find(p => loginIgual(p.login, lg)) || null;

  // Criação de nova tarefa
  if (!tarefaAtual) {
    if (!alvoLogin || loginIgual(alvoLogin, eu.login)) {
      return { ok: true, dono: eu, repasse: null, acaoRepasse: "nenhuma" };
    }
    const alvo = acharPessoa(alvoLogin);
    if (!alvo) {
      return { ok: false, statusHttp: 400, code: "dono", msg: "Pessoa responsável não encontrada." };
    }
    if (ehGestor) {
      return {
        ok: true,
        dono: { login: alvo.login, nome: alvo.nome },
        repasse: null,
        acaoRepasse: "atribuicao_direta",
      };
    }
    return {
      ok: true,
      dono: eu,
      repasse: criarRepassePendente({ id: `rep-${novoIdFn()}`, de: eu, para: alvo, em }),
      acaoRepasse: "solicitado",
    };
  }

  // Edição de tarefa existente
  const donoAtual = tarefaAtual.dono?.login ? tarefaAtual.dono : eu;
  const repasseAtual = tarefaAtual.repasse || null;

  if (!alvoLogin) {
    return { ok: true, dono: donoAtual, repasse: repasseAtual, acaoRepasse: "nenhuma" };
  }

  if (loginIgual(alvoLogin, donoAtual.login)) {
    if (repasseAtual?.status === "pendente") {
      return { ok: true, dono: donoAtual, repasse: null, acaoRepasse: "cancelado" };
    }
    return { ok: true, dono: donoAtual, repasse: repasseAtual, acaoRepasse: "nenhuma" };
  }

  if (tarefaAtual.status === "concluida") {
    return { ok: false, statusHttp: 409, code: "status", msg: "Reabra a tarefa antes de repassar para outra pessoa." };
  }

  if (repasseAtual?.status === "pendente" && loginIgual(repasseAtual.para?.login, alvoLogin)) {
    return { ok: true, dono: donoAtual, repasse: repasseAtual, acaoRepasse: "mantido" };
  }

  const alvo = acharPessoa(alvoLogin);
  if (!alvo) {
    return { ok: false, statusHttp: 400, code: "dono", msg: "Pessoa responsável não encontrada." };
  }

  return {
    ok: true,
    dono: donoAtual,
    repasse: criarRepassePendente({ id: `rep-${novoIdFn()}`, de: eu, para: alvo, em }),
    acaoRepasse: "solicitado",
  };
}

export function validarRespostaRepasse(tarefa, { decisao, motivo } = {}, usuario, em = new Date().toISOString()) {
  if (!tarefa) {
    return { ok: false, statusHttp: 404, code: "nao_encontrado", msg: "Tarefa não encontrada." };
  }
  if (tarefa.status !== "pendente") {
    return { ok: false, statusHttp: 409, code: "status", msg: "Esta tarefa já foi concluída." };
  }
  if (tarefa.repasse?.status !== "pendente") {
    return { ok: false, statusHttp: 409, code: "repasse_inexistente", msg: "Não há repasse pendente para esta tarefa." };
  }
  if (!loginIgual(tarefa.repasse.para?.login, usuario?.login)) {
    return { ok: false, statusHttp: 403, code: "sem_acesso", msg: "Apenas a pessoa convidada pode aceitar ou recusar este repasse." };
  }
  const dec = String(decisao || "").trim().toLowerCase();
  if (dec !== "aceitar" && dec !== "recusar") {
    return { ok: false, statusHttp: 400, code: "decisao_invalida", msg: "Escolha aceitar ou recusar o repasse." };
  }

  const resp = { login: usuario.login, nome: usuario.nome || usuario.login };
  const motivoLimpo = String(motivo || "").trim().slice(0, 300);

  if (dec === "aceitar") {
    const novoDono = {
      login: tarefa.repasse.para.login,
      nome: tarefa.repasse.para.nome || resp.nome,
    };
    const novoRepasse = {
      ...tarefa.repasse,
      status: "aceito",
      respondidoEm: em,
      respondidoPor: resp,
      motivoRecusa: "",
    };
    return {
      ok: true,
      decisao: "aceitar",
      motivo: "",
      tarefaAtualizada: {
        ...tarefa,
        dono: novoDono,
        repasse: novoRepasse,
        editadaManualmente: true,
        atualizadoEm: em,
      },
    };
  }

  const novoRepasse = {
    ...tarefa.repasse,
    status: "recusado",
    respondidoEm: em,
    respondidoPor: resp,
    motivoRecusa: motivoLimpo,
  };
  return {
    ok: true,
    decisao: "recusar",
    motivo: motivoLimpo,
    tarefaAtualizada: {
      ...tarefa,
      repasse: novoRepasse,
      atualizadoEm: em,
    },
  };
}

export function validarCancelamentoRepasse(tarefa, usuario, ehGestor = false, em = new Date().toISOString()) {
  if (!tarefa) {
    return { ok: false, statusHttp: 404, code: "nao_encontrado", msg: "Tarefa não encontrada." };
  }
  if (tarefa.repasse?.status !== "pendente") {
    return { ok: false, statusHttp: 409, code: "repasse_inexistente", msg: "Não há repasse pendente para cancelar." };
  }
  const autorizado =
    ehGestor ||
    loginIgual(tarefa.dono?.login, usuario?.login) ||
    loginIgual(tarefa.repasse.de?.login, usuario?.login);
  if (!autorizado) {
    return { ok: false, statusHttp: 403, code: "sem_acesso", msg: "Você não tem permissão para cancelar este repasse." };
  }
  return {
    ok: true,
    tarefaAtualizada: {
      ...tarefa,
      repasse: null,
      atualizadoEm: em,
    },
  };
}

export function serializarRepasseNotificacao(tarefa) {
  if (!tarefa || tarefa.status !== "pendente" || tarefa.repasse?.status !== "pendente") return null;
  return {
    tarefaId: tarefa.id,
    repasseId: tarefa.repasse.id || tarefa.id,
    titulo: tarefa.titulo || "",
    descricao: tarefa.descricao || "",
    clienteId: tarefa.clienteId || "",
    clienteNome: tarefa.clienteNome || "",
    prazo: tarefa.prazo || "",
    prioridade: tarefa.prioridade || "normal",
    de: tarefa.repasse.de || tarefa.dono || { login: "", nome: "" },
    para: tarefa.repasse.para || { login: "", nome: "" },
    solicitadoEm: tarefa.repasse.solicitadoEm || tarefa.atualizadoEm || "",
  };
}

export function montarAvisoRespostaRepasse({ tarefa, decisao, respondente, motivo = "", hoje }) {
  const rep = tarefa?.repasse;
  if (!rep) return null;
  const respLogin = String(respondente?.login || "").trim().toLowerCase();
  const respNome = String(respondente?.nome || respondente?.login || "Alguém").trim();

  const alvos = [];
  for (const cand of [rep.de?.login, tarefa?.dono?.login]) {
    const lg = String(cand || "").trim().toLowerCase();
    if (!lg || lg === respLogin || ehContaTecnicaTarefa(lg) || alvos.includes(lg)) continue;
    alvos.push(lg);
  }
  if (!alvos.length) return null;

  const detalhes = [
    tarefa.clienteNome ? tarefa.clienteNome : "",
    tarefa.prazo ? `Prazo ${br(tarefa.prazo)}` : "",
  ].filter(Boolean);
  const sufixo = detalhes.length ? ` (${detalhes.join(" · ")})` : "";
  const dataInicio = hoje;
  const dataFim = somarDias(hoje, 14);
  const chaveOrigem = `tarefa_repasse_resp:${rep.id || tarefa.id}`;

  if (decisao === "aceitar") {
    return {
      titulo: `Atividade aceita por ${respNome}`.slice(0, 140),
      texto: `${respNome} aceitou a atividade "${tarefa.titulo}"${sufixo}.\nEla já aparece no Meu to-do de ${respNome}.`,
      publicoTipo: "pessoa",
      publicoAlvo: alvos,
      dataInicio,
      dataFim,
      exigePopup: true,
      origem: "tarefas",
      chaveOrigem,
      acaoRotulo: "Abrir Meu to-do",
      acaoUrl: "/app?m=minhas_tarefas#tarefas",
    };
  }

  const linhaMotivo = motivo ? `\nMotivo informado: ${motivo}` : "";
  return {
    titulo: `Atividade recusada por ${respNome}`.slice(0, 140),
    texto: `${respNome} recusou a atividade "${tarefa.titulo}"${sufixo}.${linhaMotivo}\nA atividade continua no seu Meu to-do para você alinhar ou repassar para outra pessoa.`,
    publicoTipo: "pessoa",
    publicoAlvo: alvos,
    dataInicio,
    dataFim,
    exigePopup: true,
    origem: "tarefas",
    chaveOrigem,
    acaoRotulo: "Abrir Meu to-do",
    acaoUrl: "/app?m=minhas_tarefas#tarefas",
  };
}
