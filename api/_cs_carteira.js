// Cruzamento puro entre Carteira do mês e respostas de NPS (Task #5).
import { somarMeses } from "./_datas.js";

export function normalizarNomeClienteNps(nome) {
  return String(nome || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mesAnteriorYm(ym) {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ""))) return "";
  return somarMeses(`${ym}-01`, -1).slice(0, 7);
}

export function resolverMesReferenciaNps(filtro = {}, pesquisas = [], hojeMes = "") {
  const ymOk = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ""));
  if (filtro.pesquisa && Array.isArray(pesquisas)) {
    const p = pesquisas.find(x => x && x.id === filtro.pesquisa);
    if (p && ymOk(p.mes)) return p.mes;
  }
  if (ymOk(filtro.ate)) return filtro.ate;
  if (ymOk(hojeMes)) return hojeMes;
  return "";
}

function respostaPertenceAoCliente(r, cliId, cliNomeNorm) {
  if (cliId && r.clienteId && String(r.clienteId).trim() === cliId) return true;
  if (cliNomeNorm && normalizarNomeClienteNps(r.clienteNome) === cliNomeNorm) return true;
  return false;
}

function mediaNotas(lista) {
  const nums = lista.map(r => r.nota).filter(n => typeof n === "number" && Number.isFinite(n));
  if (!nums.length) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

function ordenarPorRecente(lista) {
  return lista.slice().sort((a, b) => String(b.recebidaEm || "").localeCompare(String(a.recebidaEm || "")));
}

export function analisarCarteiraNps({
  carteiraMes = [],
  respostas = [],
  mesReferencia = "",
  pesquisaId = "",
  atendimento = "",
} = {}) {
  const mesRef = /^\d{4}-\d{2}$/.test(String(mesReferencia || "")) ? mesReferencia : "";
  const mesAnt = mesAnteriorYm(mesRef);
  const atendFiltro = String(atendimento || "").trim().toUpperCase();

  const clientesAtivos = (Array.isArray(carteiraMes) ? carteiraMes : [])
    .filter(c => c && !c.inativo && !c.retirado && String(c.nome || "").trim())
    .filter(c => !atendFiltro || String(c.atendimento || "").trim().toUpperCase() === atendFiltro)
    .slice()
    .sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));

  const validas = (Array.isArray(respostas) ? respostas : []).filter(r => r && !r.teste);

  const responderam = [];
  const naoResponderam = [];
  const mereceAtencao = [];

  for (const cli of clientesAtivos) {
    const cliId = String(cli.id || "").trim();
    const cliNome = String(cli.nome || "").trim();
    const cliNomeNorm = normalizarNomeClienteNps(cliNome);
    const cliAtend = String(cli.atendimento || "").trim();

    const doCliente = validas.filter(r => respostaPertenceAoCliente(r, cliId, cliNomeNorm));
    const respsRef = ordenarPorRecente(
      doCliente.filter(r => (pesquisaId ? r.pesquisaId === pesquisaId : !mesRef || r.mes === mesRef))
    );
    const respsAnt = mesAnt ? ordenarPorRecente(doCliente.filter(r => r.mes === mesAnt)) : [];

    const notaAtual = mediaNotas(respsRef);
    const notaAnterior = mediaNotas(respsAnt);
    const ultimaGeral = doCliente
      .map(r => String(r.mes || ""))
      .filter(m => /^\d{4}-\d{2}$/.test(m))
      .sort()
      .pop() || "";

    if (respsRef.length > 0) {
      const ult = respsRef[0];
      const notasServ = respsRef.map(r => r.notaServicos).filter(n => typeof n === "number" && Number.isFinite(n));
      responderam.push({
        id: cliId,
        nome: cliNome,
        atendimento: cliAtend,
        qtdRespostas: respsRef.length,
        nota: notaAtual,
        ultimaNota: typeof ult?.nota === "number" ? ult.nota : null,
        notaServicos: notasServ.length ? Math.round((notasServ.reduce((a, b) => a + b, 0) / notasServ.length) * 10) / 10 : null,
        recebidaEm: ult?.recebidaEm || "",
      });
    } else {
      naoResponderam.push({
        id: cliId,
        nome: cliNome,
        atendimento: cliAtend,
        ultimaRespostaMes: ultimaGeral,
      });
    }

    const motivos = [];
    let severidade = 0;
    const notaCheck = typeof respsRef[0]?.nota === "number" ? respsRef[0].nota : notaAtual;

    if (notaCheck != null && notaCheck <= 6) {
      motivos.push({ tipo: "detrator", rotulo: `Nota baixa (${notaCheck})` });
      severidade += 4;
    }
    if (notaAtual != null && notaAnterior != null && notaAtual < notaAnterior) {
      motivos.push({ tipo: "queda", rotulo: `Caiu de ${notaAnterior} para ${notaAtual}` });
      severidade += 2;
    }
    if (mesRef && mesAnt && respsRef.length === 0 && respsAnt.length === 0) {
      motivos.push({ tipo: "sem_resposta_2m", rotulo: "2 meses sem responder" });
      severidade += 1;
    }

    if (motivos.length > 0) {
      mereceAtencao.push({
        id: cliId,
        nome: cliNome,
        atendimento: cliAtend,
        notaAtual,
        notaAnterior,
        ultimaRespostaMes: ultimaGeral,
        motivos,
        severidade,
      });
    }
  }

  mereceAtencao.sort((a, b) => b.severidade - a.severidade || a.nome.localeCompare(b.nome, "pt-BR"));

  const totalCarteira = clientesAtivos.length;
  const totalResponderam = responderam.length;
  const totalNaoResponderam = naoResponderam.length;
  const taxaAdesao = totalCarteira ? Math.round((totalResponderam / totalCarteira) * 100) : 0;

  return {
    mesReferencia: mesRef,
    mesAnterior: mesAnt,
    totalCarteira,
    totalResponderam,
    totalNaoResponderam,
    taxaAdesao,
    responderam,
    naoResponderam,
    mereceAtencao,
  };
}
