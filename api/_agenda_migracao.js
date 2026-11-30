// Backfill idempotente dos eventos legados da Agenda (docs -> SQL) e mesclagem de feeds iCal (.ics).
import {
  agParseHora,
  dataRealValida,
  ehContaTecnica,
  extrairUrlOnline,
  idEventoValido,
  normalizarParticipantesInput,
  normalizarTipoAgenda,
  podeGerenciarTodosAgenda,
  resolverParticipanteLegado,
  validarUrlIcal,
} from "./_agenda_regras.js";

export const MIGRACAO_AGENDA_PATH = "config/agenda_migrado_v1";
const pad2 = n => String(n).padStart(2, "0");

export function converterDocLegadoParaEvento(docId, data, usuariosAtivos = []) {
  if (!idEventoValido(docId) || !data || typeof data !== "object") return null;
  const titulo = String(data.titulo || "").trim().slice(0, 200);
  if (!titulo) return null;

  const iniStr = String(data.inicio || "").trim();
  const mIni = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iniStr);
  if (!mIni || !dataRealValida(mIni[1]) || !agParseHora(mIni[2])) return null;

  const dataDia = mIni[1];
  const horaInicio = mIni[2];
  const pIni = agParseHora(horaInicio);

  let horaFim = "";
  const fimStr = String(data.fim || "").trim();
  const mFim = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(fimStr);
  if (mFim) {
    if (mFim[1] > dataDia) horaFim = "23:59";
    else if (mFim[1] === dataDia && agParseHora(mFim[2])) horaFim = mFim[2];
  }

  const pFim = agParseHora(horaFim);
  if (!pFim || pFim.minutos <= pIni.minutos) {
    const mins = Math.min(23 * 60 + 59, pIni.minutos + 30);
    if (mins <= pIni.minutos) return null;
    horaFim = `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
  }

  const brutos = Array.isArray(data.atendentes) && data.atendentes.length
    ? data.atendentes
    : (data.atendente ? String(data.atendente).split(",") : []);
  const participantes = normalizarParticipantesInput(brutos, usuariosAtivos);

  const local = String(data.local || "").trim().slice(0, 500);
  const obs = String(data.obs || "").trim().slice(0, 3000);
  const clienteNome = String(data.cliente || "").trim().slice(0, 160);
  const criadoEm = typeof data.criadoEm === "string" && !Number.isNaN(Date.parse(data.criadoEm))
    ? data.criadoEm
    : new Date().toISOString();
  const atualizadoEm = typeof data.atualizadoEm === "string" && !Number.isNaN(Date.parse(data.atualizadoEm))
    ? data.atualizadoEm
    : criadoEm;

  return {
    evento: {
      id: docId,
      titulo,
      tipo: normalizarTipoAgenda(data.tipo),
      clienteId: "",
      clienteNome,
      dataDia,
      horaInicio,
      horaFim,
      local,
      urlOnline: extrairUrlOnline(local),
      obs,
      criadoPorLogin: "",
      criadoPorNome: "",
      atualizadoPorLogin: "",
      atualizadoPorNome: "",
      criadoEm,
      atualizadoEm,
    },
    participantes,
  };
}

export function mesclarFeedsParaResposta(feedsBrutos = {}, usuariosAtivos = [], usuarioAtual = null) {
  const podeTodos = podeGerenciarTodosAgenda(usuarioAtual);
  const meuLogin = String(usuarioAtual?.login || "").trim().toLowerCase();
  const elegiveis = (usuariosAtivos || []).filter(u => u && u.login && !ehContaTecnica(u.login));
  const rawEntries = Object.entries(feedsBrutos && typeof feedsBrutos === "object" ? feedsBrutos : {})
    .filter(([k, v]) => String(k || "").trim() && typeof v === "string" && v.trim());

  const urlPorLogin = new Map();
  const chaveOrigemPorLogin = new Map();
  const legadosExtras = [];

  for (const [chave, url] of rawEntries) {
    const res = resolverParticipanteLegado(chave, elegiveis);
    if (res && res.usuarioLogin) {
      const lg = res.usuarioLogin.toLowerCase();
      const ehChaveLogin = chave.trim().toLowerCase() === lg;
      if (!urlPorLogin.has(lg) || ehChaveLogin) {
        urlPorLogin.set(lg, url.trim());
        chaveOrigemPorLogin.set(lg, chave);
      }
    } else {
      legadosExtras.push({
        chave,
        usuarioLogin: null,
        nome: chave,
        url: url.trim(),
        legado: true,
        podeEditar: podeTodos,
      });
    }
  }

  const porUsuario = elegiveis.map(u => {
    const lg = u.login.toLowerCase();
    return {
      chave: chaveOrigemPorLogin.get(lg) || u.login,
      usuarioLogin: u.login,
      nome: u.nome || u.login,
      url: urlPorLogin.get(lg) || "",
      legado: false,
      podeEditar: podeTodos || lg === meuLogin,
    };
  });

  return [...porUsuario, ...legadosExtras];
}

export function aplicarAlteracaoFeeds(feedsAtuais = {}, body = {}, usuariosAtivos = [], usuarioAtual = null) {
  const usuarios = (usuariosAtivos || []).filter(x => x && x.login && !ehContaTecnica(x.login));
  const podeTodos = podeGerenciarTodosAgenda(usuarioAtual);
  const meuLogin = String(usuarioAtual?.login || "").trim().toLowerCase();
  const nextFeeds = { ...(feedsAtuais && typeof feedsAtuais === "object" ? feedsAtuais : {}) };

  if (!podeTodos) {
    let urlRaw = "";
    if (body.feeds && typeof body.feeds === "object" && !Array.isArray(body.feeds)) {
      let achouExato = false;
      for (const ch of Object.keys(body.feeds)) {
        const resCh = resolverParticipanteLegado(ch, usuarios);
        const chLogin = String(resCh?.usuarioLogin || ch).trim().toLowerCase();
        if (chLogin !== meuLogin) {
          return { ok: false, status: 403, code: "sem_acesso", erro: "Você só pode alterar o link da sua própria agenda externa." };
        }
        const ehExato = ch.trim().toLowerCase() === meuLogin;
        if (ehExato || !achouExato) {
          urlRaw = body.feeds[ch];
          if (ehExato) achouExato = true;
        }
      }
    } else {
      urlRaw = body.url ?? "";
    }

    const val = validarUrlIcal(urlRaw);
    if (!val.ok) return { ok: false, status: 400, code: "link_invalido", erro: val.erro, campo: "url" };

    for (const ch of Object.keys(nextFeeds)) {
      const resCh = resolverParticipanteLegado(ch, usuarios);
      if (resCh?.usuarioLogin && resCh.usuarioLogin.toLowerCase() === meuLogin) delete nextFeeds[ch];
    }
    if (val.url) nextFeeds[usuarioAtual.login] = val.url;
    else delete nextFeeds[usuarioAtual.login];
    return { ok: true, feeds: nextFeeds, usuarios };
  }

  if (!body.feeds || typeof body.feeds !== "object" || Array.isArray(body.feeds)) {
    return { ok: false, status: 400, code: "dados_invalidos", erro: "Informe o mapa de links das agendas externas." };
  }
  const limpo = {};
  for (const [chaveBruta, urlRaw] of Object.entries(body.feeds)) {
    const chave = String(chaveBruta || "").trim().slice(0, 120);
    if (!chave) continue;
    const val = validarUrlIcal(urlRaw);
    if (!val.ok) return { ok: false, status: 400, code: "link_invalido", erro: `${chave}: ${val.erro}`, campo: chave };
    if (val.url) limpo[chave] = val.url;
  }
  return { ok: true, feeds: limpo, usuarios };
}

export function criarMigradorAgendaLegada(db, listarUsuarios) {
  let migracaoP = null;

  return function garantirMigracaoAgendaLegada() {
    if (!migracaoP) {
      migracaoP = (async () => {
        const flag = await db`SELECT 1 FROM docs WHERE path = ${MIGRACAO_AGENDA_PATH} AND NOT deleted`;
        if (flag.length > 0) return { migrados: 0, jaMigrado: true };

        const [legados, usuarios] = await Promise.all([
          db`SELECT id, data FROM docs WHERE parent = 'agenda' AND NOT deleted ORDER BY seq`,
          listarUsuarios(),
        ]);

        let migrados = 0;
        for (const doc of legados) {
          const conv = converterDocLegadoParaEvento(doc.id, doc.data, usuarios);
          if (!conv) continue;
          const ev = conv.evento;
          const inserido = await db`
            INSERT INTO agenda_eventos (
              id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim,
              local, url_online, obs, criado_por_login, criado_por_nome,
              atualizado_por_login, atualizado_por_nome, criado_em, atualizado_em, excluido
            )
            VALUES (
              ${ev.id}, ${ev.titulo}, ${ev.tipo}, ${ev.clienteId}, ${ev.clienteNome},
              ${ev.dataDia}::date, ${ev.horaInicio}, ${ev.horaFim},
              ${ev.local}, ${ev.urlOnline}, ${ev.obs},
              ${ev.criadoPorLogin}, ${ev.criadoPorNome},
              ${ev.atualizadoPorLogin}, ${ev.atualizadoPorNome},
              ${ev.criadoEm}::timestamptz, ${ev.atualizadoEm}::timestamptz, false
            )
            ON CONFLICT (id) DO NOTHING
            RETURNING id
          `;
          if (inserido.length > 0) {
            migrados++;
            if (conv.participantes.length > 0) {
              const payloadParts = conv.participantes.map(p => ({
                usuario_login: p.usuarioLogin || "",
                nome_exibicao: p.nomeExibicao,
              }));
              await db`
                INSERT INTO agenda_participantes (evento_id, usuario_login, nome_exibicao)
                SELECT ${ev.id}, NULLIF(x.usuario_login, ''), x.nome_exibicao
                FROM jsonb_to_recordset(${JSON.stringify(payloadParts)}::jsonb)
                  AS x(usuario_login text, nome_exibicao text)
              `;
            }
          }
        }

        const marca = JSON.stringify({ ok: true, migrados, em: new Date().toISOString() });
        await db`
          INSERT INTO docs (path, parent, id, data)
          VALUES (${MIGRACAO_AGENDA_PATH}, 'config', 'agenda_migrado_v1', ${marca}::jsonb)
          ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data, deleted = false, updated_at = now()
        `;
        return { migrados, jaMigrado: false };
      })().catch(e => {
        migracaoP = null;
        throw e;
      });
    }
    return migracaoP;
  };
}
