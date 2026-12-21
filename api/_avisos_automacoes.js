// Automações diárias e semanais do módulo de Avisos (Task #7, #8, #21, #22).
import { sql } from "./_lib.js";
import {
  ler,
  listar,
  criarSeNovo,
  clientesCarteira,
  clientesCarteiraComMes,
  usuariosAtivos,
} from "./_mdados.js";
import {
  hojeSP,
  diaSemana,
  ehDiaUtil,
  somarDias,
  penultimoDiaDoMes,
  proximoMesYm,
} from "./_datas.js";
import { enviarTexto, numeros, whatsappConfigurado } from "./_whatsapp.js";
import { publicarAvisoSistema, desativarAvisoPorChave } from "./_avisos.js";
import { cruzarCarteiraComContratos } from "./_adm_contratos.js";

function formatarMesAno(ym) {
  const [ano, mes] = String(ym || "").split("-");
  return mes && ano ? `${mes}/${ano}` : String(ym || "");
}

async function resolverDestinosWhatsApp({ lerDoc = ler, env = process.env } = {}) {
  const cfg = (await lerDoc("atendimento", "relatorio_config", "geral")) || {};
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") {
    return { lista: numeros(cfg.numeroTeste || env.WHATSAPP_TESTE), teste: true };
  }
  return { lista: numeros(cfg.destino || env.WHATSAPP_DESTINO), teste: false };
}

export async function processarAvisoNovaCarteira({
  hoje = hojeSP(),
  db = sql,
  publicarAviso = publicarAvisoSistema,
  listarClientesCarteira = clientesCarteiraComMes,
  listarUsuarios = usuariosAtivos,
  enviarWhatsApp = enviarTexto,
  whatsappAtivo = whatsappConfigurado,
  lerDoc = ler,
  criarTrava = criarSeNovo,
  env = process.env,
} = {}) {
  if (hoje !== penultimoDiaDoMes(hoje)) {
    return { executado: false, motivo: "nao_e_penultimo_dia", hoje };
  }

  const mesAlvo = proximoMesYm(hoje);
  const mesLabel = formatarMesAno(mesAlvo);
  const clientes = await listarClientesCarteira(mesAlvo, db);
  const qtd = Array.isArray(clientes) ? clientes.length : 0;

  const resAviso = await publicarAviso(
    {
      titulo: `Nova carteira de ${mesLabel}`,
      texto: `A carteira do mês ${mesLabel} entra em vigor no próximo dia 1º. Confira os clientes previstos${qtd ? ` (${qtd} ativo(s) na base)` : ""} e valide possíveis ajustes com o time.`,
      publicoTipo: "perfil",
      publicoAlvo: ["coordenador"],
      dataInicio: hoje,
      dataFim: somarDias(hoje, 7),
      exigePopup: true,
      origem: "carteira",
      chaveOrigem: `nova_carteira:${mesAlvo}`,
      acaoRotulo: "Abrir Clientes",
      acaoUrl: "/app?m=atendimento#cli",
    },
    { db, listarUsuarios, hojeFn: () => hoje }
  );

  let whatsapp = { enviado: false, motivo: "nao_configurado" };
  if (whatsappAtivo()) {
    const dest = await resolverDestinosWhatsApp({ lerDoc, env });
    if (!dest.lista.length) {
      whatsapp = { enviado: false, motivo: dest.teste ? "sem_numero_teste" : "sem_destino" };
    } else {
      const chaveWa = `nova_carteira_${mesAlvo}`;
      const travou = await criarTrava("atendimento", "avisos_whatsapp", chaveWa, {
        mesAlvo,
        hoje,
        teste: dest.teste,
        destinos: dest.lista.length,
      });
      if (!travou) {
        whatsapp = { enviado: false, motivo: "ja_enviado" };
      } else {
        const mensagem = `📢 *Central Quinze — Nova carteira (${mesLabel})*\n\nA carteira do mês ${mesLabel} entra em vigor em breve${qtd ? ` (${qtd} cliente(s) previsto(s))` : ""}. Acesse Atendimento > Clientes na Central para conferir e validar.`;
        let sucessos = 0;
        const falhas = [];
        for (const numero of dest.lista) {
          const r = await enviarWhatsApp(numero, mensagem);
          if (r?.ok) sucessos += 1;
          else falhas.push(r?.erro || "falha");
        }
        whatsapp = {
          enviado: sucessos > 0,
          sucessos,
          falhas: falhas.length,
          teste: dest.teste,
        };
      }
    }
  }

  return {
    executado: true,
    mesAlvo,
    avisoId: resAviso?.aviso?.id || null,
    whatsapp,
  };
}

export async function processarAvisoContratosFaltantes({
  hoje = hojeSP(),
  db = sql,
  publicarAviso = publicarAvisoSistema,
  desativarAviso = desativarAvisoPorChave,
  listarClientes = clientesCarteira,
  listarContratos = () => listar("administrativo", "contratos"),
  listarUsuarios = usuariosAtivos,
} = {}) {
  if (diaSemana(hoje) !== 1) {
    return { executado: false, motivo: "nao_e_segunda", hoje };
  }

  const [clientes, contratos] = await Promise.all([listarClientes(), listarContratos()]);
  const { totalFaltantes, faltantes } = cruzarCarteiraComContratos(clientes, contratos, hoje);

  if (totalFaltantes === 0) {
    await desativarAviso("contratos_faltantes:", { db, prefixo: true });
    return { executado: true, totalFaltantes: 0, avisoId: null };
  }

  const primeiros = faltantes.slice(0, 5).map(f => f.nome);
  const extras = totalFaltantes > 5 ? ` e mais ${totalFaltantes - 5}` : "";
  const resumo = `${primeiros.join(", ")}${extras}`;

  const resAviso = await publicarAviso(
    {
      titulo: `${totalFaltantes} cliente(s) da carteira sem contrato`,
      texto: `Há ${totalFaltantes} cliente(s) ativo(s) na carteira sem contrato vinculado no Administrativo: ${resumo}.`,
      publicoTipo: "perfil",
      publicoAlvo: ["gestao", "mestre"],
      dataInicio: hoje,
      dataFim: somarDias(hoje, 6),
      exigePopup: true,
      origem: "contratos",
      chaveOrigem: `contratos_faltantes:${hoje}`,
      acaoRotulo: "Abrir Contratos",
      acaoUrl: "/app?m=administrativo#contratos",
    },
    { db, listarUsuarios, hojeFn: () => hoje }
  );

  return {
    executado: true,
    totalFaltantes,
    avisoId: resAviso?.aviso?.id || null,
  };
}

export async function processarAvisosPendenciasVencidas({
  hoje = hojeSP(),
  db = sql,
  publicarAviso = publicarAvisoSistema,
  listarPendencias = () => listar("atendimento", "pendencias"),
  listarUsuarios = usuariosAtivos,
} = {}) {
  if (!ehDiaUtil(hoje)) {
    return { executado: false, motivo: "nao_e_dia_util", hoje };
  }

  const [pendencias, usuarios] = await Promise.all([listarPendencias(), listarUsuarios()]);
  const loginsValidos = new Set(
    (Array.isArray(usuarios) ? usuarios : [])
      .map(u => String(u.login || "").trim().toLowerCase())
      .filter(Boolean)
  );

  const porResponsavel = new Map();
  for (const p of Array.isArray(pendencias) ? pendencias : []) {
    if (!p || p.status !== "aguardando_retorno" || !p.prazo || p.prazo >= hoje) continue;
    const login = String(p.responsavel?.login || "").trim().toLowerCase();
    if (!login || !loginsValidos.has(login)) continue;
    let arr = porResponsavel.get(login);
    if (!arr) {
      arr = [];
      porResponsavel.set(login, arr);
    }
    arr.push(p);
  }

  const avisosGerados = [];
  for (const [login, lista] of porResponsavel.entries()) {
    lista.sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)));
    const primeiras = lista.slice(0, 3).map(p => `${p.clienteNome || "Cliente"}: ${p.titulo || "Pendência"}`);
    const extras = lista.length > 3 ? ` e mais ${lista.length - 3}` : "";
    const resumo = `${primeiras.join("; ")}${extras}`;
    const titulo = lista.length === 1
      ? "1 pendência de cliente vencida"
      : `${lista.length} pendências de clientes vencidas`;

    const r = await publicarAviso(
      {
        titulo,
        texto: `Você tem ${lista.length} pendência(s) aguardando retorno com prazo vencido: ${resumo}.`,
        publicoTipo: "pessoa",
        publicoAlvo: [login],
        dataInicio: hoje,
        dataFim: hoje,
        exigePopup: false,
        origem: "pendencias",
        chaveOrigem: `pendencias_vencidas:${login}:${hoje}`,
        acaoRotulo: "Abrir Pendências",
        acaoUrl: "/app?m=minhas_tarefas#pendencias",
      },
      { db, listarUsuarios: async () => usuarios, hojeFn: () => hoje }
    );
    if (r?.ok && r.aviso?.id) {
      avisosGerados.push({ login, avisoId: r.aviso.id, quantidade: lista.length });
    }
  }

  return {
    executado: true,
    totalResponsaveis: avisosGerados.length,
    avisosGerados,
  };
}

export async function processarAvisoReclamacoesSemanal({
  hoje = hojeSP(),
  db = sql,
  publicarAviso = publicarAvisoSistema,
  listarUsuarios = usuariosAtivos,
} = {}) {
  if (diaSemana(hoje) !== 5) {
    return { executado: false, motivo: "nao_e_sexta", hoje };
  }

  const resAviso = await publicarAviso(
    {
      titulo: "Lembrete semanal: registro de reclamações",
      texto: "Houve alguma reclamação de cliente nesta semana? Se sim, registre em Reclamações. Se não houve nenhuma, clique em “Li e entendi” para confirmar.",
      publicoTipo: "perfil",
      publicoAlvo: ["atendimento"],
      dataInicio: hoje,
      dataFim: somarDias(hoje, 3),
      exigePopup: true,
      origem: "reclamacoes",
      chaveOrigem: `reclamacoes_semana:${hoje}`,
      acaoRotulo: "Abrir Reclamações",
      acaoUrl: "/app?m=atendimento#reclamacoes",
    },
    { db, listarUsuarios, hojeFn: () => hoje }
  );

  return {
    executado: true,
    avisoId: resAviso?.aviso?.id || null,
  };
}

export async function executarAutomacoesAvisos(deps = {}) {
  const hoje = deps.hoje || (deps.hojeFn ? deps.hojeFn() : hojeSP());
  const ctx = { ...deps, hoje };
  const [novaCarteira, contratosFaltantes, pendenciasVencidas, reclamacoesSemanal] = await Promise.all([
    processarAvisoNovaCarteira(ctx),
    processarAvisoContratosFaltantes(ctx),
    processarAvisosPendenciasVencidas(ctx),
    processarAvisoReclamacoesSemanal(ctx),
  ]);
  return {
    ok: true,
    hoje,
    resultados: {
      novaCarteira,
      contratosFaltantes,
      pendenciasVencidas,
      reclamacoesSemanal,
    },
  };
}
