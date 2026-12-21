// 01 Atendimento > Agenda de reuniões: /api/m?r=age/<acao>
// Tabelas SQL próprias (migrations/009_criar_agenda.sql): agenda_eventos e agenda_participantes.
// Agendas externas (.ics) continuam em docs (path = 'config/agenda') por serem lista pequena de configuração.
import { sql } from "./_lib.js";
import { novoId, clientesCarteira, usuariosAtivos, auditar } from "./_mdados.js";
import { hojeLocal, hojeSP, somarDias, diasEntre, br } from "./_datas.js";
import { corpo, exigirMetodo, erro, negado, ok, quem } from "./_http.js";
import { publicarAvisoSistema } from "./_avisos.js";
import {
  TIPOS_AGENDA,
  agParseHora,
  dataRealValida,
  detectarConflitos,
  ehContaTecnica,
  idEventoValido,
  normalizarChaveTexto,
  normalizarParticipantesInput,
  podeGerenciarEvento,
  podeGerenciarTodosAgenda,
  podeVerAgenda,
  serializarEventoAgenda,
  validarEventoAgenda,
  validarMovimentacaoAgenda,
} from "./_agenda_regras.js";
import {
  MIGRACAO_AGENDA_PATH,
  aplicarAlteracaoFeeds,
  criarMigradorAgendaLegada,
  mesclarFeedsParaResposta,
} from "./_agenda_migracao.js";

export { MIGRACAO_AGENDA_PATH };
const MAX_DIAS_CONSULTA = 400;

export function criarRotasAgenda({
  db = sql,
  listarUsuarios = usuariosAtivos,
  listarClientes = clientesCarteira,
  registrarAuditoria = auditar,
  hojeFn = hojeLocal,
  notificarParticipantes = publicarAvisoSistema,
} = {}) {
  const garantirMigracaoAgendaLegada = criarMigradorAgendaLegada(db, listarUsuarios);

  async function lerFeedsBrutos() {
    const r = await db`SELECT data FROM docs WHERE path = 'config/agenda' AND NOT deleted`;
    const feeds = r[0]?.data?.feeds;
    return feeds && typeof feeds === "object" && !Array.isArray(feeds) ? { ...feeds } : {};
  }

  async function carregarParticipantesPorEventos(ids) {
    const mapa = new Map();
    if (!ids.length) return mapa;
    const rows = await db`
      SELECT evento_id, usuario_login, nome_exibicao
      FROM agenda_participantes
      WHERE evento_id = ANY(${ids}::text[])
      ORDER BY id ASC
    `;
    for (const r of rows) {
      let arr = mapa.get(r.evento_id);
      if (!arr) {
        arr = [];
        mapa.set(r.evento_id, arr);
      }
      arr.push(r);
    }
    return mapa;
  }

  async function carregarEventosNoIntervalo(de, ate) {
    const rows = await db`
      SELECT id, titulo, tipo, cliente_id, cliente_nome,
             to_char(data_dia, 'YYYY-MM-DD') AS data_dia,
             hora_inicio, hora_fim, local, url_online, obs,
             criado_por_login, criado_por_nome,
             atualizado_por_login, atualizado_por_nome,
             criado_em, atualizado_em, excluido
      FROM agenda_eventos
      WHERE NOT excluido
        AND data_dia >= ${de}::date
        AND data_dia <= ${ate}::date
      ORDER BY data_dia ASC, hora_inicio ASC, id ASC
    `;
    const partsMap = await carregarParticipantesPorEventos(rows.map(r => r.id));
    return rows.map(row => ({ row, participantes: partsMap.get(row.id) || [] }));
  }

  async function carregarEventoPorId(id) {
    const rows = await db`
      SELECT id, titulo, tipo, cliente_id, cliente_nome,
             to_char(data_dia, 'YYYY-MM-DD') AS data_dia,
             hora_inicio, hora_fim, local, url_online, obs,
             criado_por_login, criado_por_nome,
             atualizado_por_login, atualizado_por_nome,
             criado_em, atualizado_em, excluido
      FROM agenda_eventos
      WHERE id = ${id} AND NOT excluido
      LIMIT 1
    `;
    if (!rows.length) return null;
    const partsMap = await carregarParticipantesPorEventos([rows[0].id]);
    return { row: rows[0], participantes: partsMap.get(rows[0].id) || [] };
  }

  async function buscarConflitosNoDia(candidato) {
    const doDia = await carregarEventosNoIntervalo(candidato.dataDia, candidato.dataDia);
    const formatados = doDia.map(({ row, participantes }) => ({
      id: row.id,
      titulo: row.titulo,
      dataDia: row.data_dia,
      horaInicio: row.hora_inicio,
      horaFim: row.hora_fim,
      clienteNome: row.cliente_nome,
      excluido: row.excluido,
      participantes,
    }));
    return detectarConflitos(candidato, formatados);
  }

  async function salvarParticipantesEvento(eventoId, participantes) {
    await db`DELETE FROM agenda_participantes WHERE evento_id = ${eventoId}`;
    if (!participantes.length) return;
    const payload = participantes.map(p => ({
      usuario_login: p.usuarioLogin || "",
      nome_exibicao: p.nomeExibicao,
    }));
    await db`
      INSERT INTO agenda_participantes (evento_id, usuario_login, nome_exibicao)
      SELECT ${eventoId}, NULLIF(x.usuario_login, ''), x.nome_exibicao
      FROM jsonb_to_recordset(${JSON.stringify(payload)}::jsonb)
        AS x(usuario_login text, nome_exibicao text)
    `;
  }

  const comAcesso = (metodo, fn, { migrar = true } = {}) => async (u, req, res) => {
    if (!exigirMetodo(req, res, metodo)) return;
    if (!podeVerAgenda(u)) return negado(res, "Sem acesso à Agenda.");
    try {
      if (migrar) await garantirMigracaoAgendaLegada();
      return await fn(u, req, res);
    } catch (e) {
      if (e?.code === "42P01" || /relation ["']?agenda_(eventos|participantes)["']? does not exist/i.test(String(e?.message || ""))) {
        return erro(res, 503, "migration_pendente", "A nova Agenda aguarda a aplicação da migration 009 no banco de dados.");
      }
      throw e;
    }
  };

  // ---------- Rotas ----------
  async function inicio(u, req, res) {
    const [usuariosBrutos, clientesBrutos, feedsBrutos] = await Promise.all([
      listarUsuarios(),
      listarClientes(),
      lerFeedsBrutos(),
    ]);
    const usuarios = (usuariosBrutos || [])
      .filter(x => x && x.login && !ehContaTecnica(x.login))
      .map(x => ({
        login: x.login,
        nome: x.nome || x.login,
        funcao: x.funcao || "",
        avatar: x.avatar || null,
      }));
    const clientes = (clientesBrutos || []).map(c => ({ id: c.id, nome: c.nome }));

    return ok(res, {
      usuario: {
        login: u.login,
        nome: u.nome || u.login,
        podeGerenciarTodos: podeGerenciarTodosAgenda(u),
      },
      hoje: hojeFn(),
      tipos: TIPOS_AGENDA,
      usuarios,
      clientes,
      feeds: mesclarFeedsParaResposta(feedsBrutos, usuarios, u),
    });
  }

  async function eventos(u, req, res) {
    const hoje = hojeFn();
    const q = req.query || {};
    const de = q.de ? String(q.de).trim() : somarDias(hoje, -31);
    const ate = q.ate ? String(q.ate).trim() : somarDias(hoje, 62);
    if (!dataRealValida(de) || !dataRealValida(ate) || ate < de) {
      return erro(res, 400, "periodo_invalido", "Informe um período válido (de/ate no formato AAAA-MM-DD).");
    }
    if (diasEntre(de, ate) > MAX_DIAS_CONSULTA) {
      return erro(res, 400, "periodo_muito_longo", `O intervalo máximo de consulta é de ${MAX_DIAS_CONSULTA} dias.`);
    }

    const tipoFiltro = String(q.tipo || "").trim();
    const clienteFiltro = String(q.clienteId || q.cliente || "").trim();
    const partFiltro = normalizarChaveTexto(q.participante || "");
    const buscaFiltro = normalizarChaveTexto(q.busca || "");
    const somenteMeus = q.somenteMeus === "1" || q.somenteMeus === "true";
    const meuLogin = String(u.login || "").trim().toLowerCase();

    const carregados = await carregarEventosNoIntervalo(de, ate);
    const filtrados = carregados
      .map(({ row, participantes }) => serializarEventoAgenda(row, participantes, u))
      .filter(ev => {
        if (tipoFiltro && ev.tipo !== tipoFiltro) return false;
        if (clienteFiltro && ev.clienteId !== clienteFiltro && normalizarChaveTexto(ev.clienteNome) !== normalizarChaveTexto(clienteFiltro)) {
          return false;
        }
        if (somenteMeus) {
          const participa = ev.participantes.some(p => String(p.usuarioLogin || "").toLowerCase() === meuLogin);
          const criou = String(ev.criadoPor?.login || "").toLowerCase() === meuLogin;
          if (!participa && !criou) return false;
        }
        if (partFiltro) {
          const bate = ev.participantes.some(p =>
            String(p.usuarioLogin || "").toLowerCase() === partFiltro ||
            normalizarChaveTexto(p.nomeExibicao) === partFiltro
          );
          if (!bate) return false;
        }
        if (buscaFiltro) {
          const texto = normalizarChaveTexto([
            ev.titulo,
            ev.clienteNome,
            ev.local,
            ev.obs,
            ...ev.participantes.map(p => p.nomeExibicao),
          ].join(" "));
          if (!texto.includes(buscaFiltro)) return false;
        }
        return true;
      });

    return ok(res, { de, ate, eventos: filtrados });
  }

  async function eventoSalvar(u, req, res) {
    const b = corpo(req);
    const idInformado = b.id ? String(b.id).trim() : "";
    if (idInformado && !idEventoValido(idInformado)) {
      return erro(res, 400, "dados_invalidos", "Identificador de compromisso inválido.", { campo: "id" });
    }

    const [usuarios, clientes, atual] = await Promise.all([
      listarUsuarios(),
      listarClientes(),
      idInformado ? carregarEventoPorId(idInformado) : Promise.resolve(null),
    ]);

    if (idInformado && !atual) {
      return erro(res, 404, "nao_encontrado", "Compromisso não encontrado.");
    }
    if (atual && !podeGerenciarEvento(u, atual.row)) {
      return negado(res, "Apenas quem criou o compromisso, a gestão ou a coordenação podem editá-lo.");
    }

    const v = validarEventoAgenda(b, usuarios);
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;

    let clienteId = d.clienteId;
    let clienteNome = d.clienteNome;
    if (clienteId) {
      const cli = (clientes || []).find(c => c.id === clienteId);
      if (cli) {
        clienteId = cli.id;
        clienteNome = cli.nome;
      } else if (atual && atual.row.cliente_id === clienteId) {
        clienteNome = clienteNome || atual.row.cliente_nome || "";
      } else {
        clienteId = "";
      }
    } else if (clienteNome) {
      const cli = (clientes || []).find(c => normalizarChaveTexto(c.nome) === normalizarChaveTexto(clienteNome));
      if (cli) {
        clienteId = cli.id;
        clienteNome = cli.nome;
      }
    }

    const autor = quem(u);
    const id = idInformado || `r-${novoId()}`;

    let rowSalva;
    if (atual) {
      const [row] = await db`
        UPDATE agenda_eventos
        SET titulo = ${d.titulo},
            tipo = ${d.tipo},
            cliente_id = ${clienteId},
            cliente_nome = ${clienteNome},
            data_dia = ${d.dataDia}::date,
            hora_inicio = ${d.horaInicio},
            hora_fim = ${d.horaFim},
            local = ${d.local},
            url_online = ${d.urlOnline},
            obs = ${d.obs},
            atualizado_por_login = ${autor.login},
            atualizado_por_nome = ${autor.nome},
            atualizado_em = now()
        WHERE id = ${id} AND NOT excluido
        RETURNING id, titulo, tipo, cliente_id, cliente_nome,
                  to_char(data_dia, 'YYYY-MM-DD') AS data_dia,
                  hora_inicio, hora_fim, local, url_online, obs,
                  criado_por_login, criado_por_nome,
                  atualizado_por_login, atualizado_por_nome,
                  criado_em, atualizado_em, excluido
      `;
      rowSalva = row;
    } else {
      const [row] = await db`
        INSERT INTO agenda_eventos (
          id, titulo, tipo, cliente_id, cliente_nome, data_dia, hora_inicio, hora_fim,
          local, url_online, obs, criado_por_login, criado_por_nome,
          atualizado_por_login, atualizado_por_nome
        )
        VALUES (
          ${id}, ${d.titulo}, ${d.tipo}, ${clienteId}, ${clienteNome},
          ${d.dataDia}::date, ${d.horaInicio}, ${d.horaFim},
          ${d.local}, ${d.urlOnline}, ${d.obs},
          ${autor.login}, ${autor.nome},
          ${autor.login}, ${autor.nome}
        )
        RETURNING id, titulo, tipo, cliente_id, cliente_nome,
                  to_char(data_dia, 'YYYY-MM-DD') AS data_dia,
                  hora_inicio, hora_fim, local, url_online, obs,
                  criado_por_login, criado_por_nome,
                  atualizado_por_login, atualizado_por_nome,
                  criado_em, atualizado_em, excluido
      `;
      rowSalva = row;
    }

    await salvarParticipantesEvento(id, d.participantes);
    const antesSet = new Set(
      (atual?.participantes || [])
        .map(p => String(p.usuario_login || p.usuarioLogin || "").trim().toLowerCase())
        .filter(Boolean)
    );
    const autorLogin = String(autor.login || "").trim().toLowerCase();
    const adicionados = [...new Set(
      (d.participantes || [])
        .map(p => String(p.usuarioLogin || "").trim().toLowerCase())
        .filter(login => login && login !== autorLogin && !antesSet.has(login))
    )];
    if (adicionados.length && typeof notificarParticipantes === "function") {
      const hoje = hojeSP();
      const dataInicio = hoje <= d.dataDia ? hoje : d.dataDia;
      const dataFim = d.dataDia >= dataInicio ? d.dataDia : dataInicio;
      try {
        await notificarParticipantes(
          {
            titulo: `Convite de agenda: ${d.titulo}`.slice(0, 140),
            texto: `${autor.nome || autor.login} adicionou você ao compromisso "${d.titulo}" em ${br(d.dataDia)} das ${d.horaInicio} às ${d.horaFim}${clienteNome ? ` (${clienteNome})` : ""}.`,
            publicoTipo: "pessoa",
            publicoAlvo: adicionados,
            dataInicio,
            dataFim,
            exigePopup: true,
            origem: "agenda",
            acaoRotulo: "Abrir Agenda",
            acaoUrl: "/app?m=minhas_tarefas#agenda",
          },
          { db, listarUsuarios: async () => usuarios, hojeFn: () => dataInicio, autor }
        );
      } catch {
        // Falha na notificação não impede o salvamento do compromisso na Agenda.
      }
    }
    const conflitos = await buscarConflitosNoDia({
      id,
      dataDia: d.dataDia,
      horaInicio: d.horaInicio,
      horaFim: d.horaFim,
      participantes: d.participantes,
    });

    return ok(res, {
      evento: serializarEventoAgenda(rowSalva, d.participantes, u),
      conflitos,
    });
  }

  async function eventoMover(u, req, res) {
    const v = validarMovimentacaoAgenda(corpo(req));
    if (!v.ok) return erro(res, 400, v.code, v.erro, { campo: v.campo });
    const d = v.dados;

    const atual = await carregarEventoPorId(d.id);
    if (!atual) return erro(res, 404, "nao_encontrado", "Compromisso não encontrado.");
    if (!podeGerenciarEvento(u, atual.row)) {
      return negado(res, "Apenas quem criou o compromisso, a gestão ou a coordenação podem remarcá-lo.");
    }

    const autor = quem(u);
    const [row] = await db`
      UPDATE agenda_eventos
      SET data_dia = ${d.dataDia}::date,
          hora_inicio = ${d.horaInicio},
          hora_fim = ${d.horaFim},
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${d.id} AND NOT excluido
      RETURNING id, titulo, tipo, cliente_id, cliente_nome,
                to_char(data_dia, 'YYYY-MM-DD') AS data_dia,
                hora_inicio, hora_fim, local, url_online, obs,
                criado_por_login, criado_por_nome,
                atualizado_por_login, atualizado_por_nome,
                criado_em, atualizado_em, excluido
    `;
    const conflitos = await buscarConflitosNoDia({
      id: d.id,
      dataDia: d.dataDia,
      horaInicio: d.horaInicio,
      horaFim: d.horaFim,
      participantes: atual.participantes,
    });

    return ok(res, {
      evento: serializarEventoAgenda(row, atual.participantes, u),
      conflitos,
    });
  }

  async function eventoExcluir(u, req, res) {
    const b = corpo(req);
    const id = String(b.id || "").trim();
    if (!idEventoValido(id)) {
      return erro(res, 400, "dados_invalidos", "Compromisso inválido.", { campo: "id" });
    }

    const atual = await carregarEventoPorId(id);
    if (!atual) return erro(res, 404, "nao_encontrado", "Compromisso não encontrado.");
    if (!podeGerenciarEvento(u, atual.row)) {
      return negado(res, "Apenas quem criou o compromisso, a gestão ou a coordenação podem excluí-lo.");
    }

    const autor = quem(u);
    await db`
      UPDATE agenda_eventos
      SET excluido = true,
          atualizado_por_login = ${autor.login},
          atualizado_por_nome = ${autor.nome},
          atualizado_em = now()
      WHERE id = ${id} AND NOT excluido
    `;
    await registrarAuditoria(u, "atendimento", "agenda.excluir", id, {
      titulo: atual.row.titulo,
      dataDia: atual.row.data_dia,
    });
    return ok(res, { id });
  }

  async function conflitos(u, req, res) {
    const b = corpo(req);
    const dataDia = String(b.dataDia ?? b.data ?? "").trim();
    const horaInicio = String(b.horaInicio ?? b.hora_inicio ?? "").trim();
    const horaFim = String(b.horaFim ?? b.hora_fim ?? "").trim();
    const pIni = agParseHora(horaInicio);
    const pFim = agParseHora(horaFim);
    if (!dataRealValida(dataDia) || !pIni || !pFim || pFim.minutos <= pIni.minutos) {
      return ok(res, { conflitos: [] });
    }

    const usuarios = await listarUsuarios();
    const participantes = normalizarParticipantesInput(b.participantes, usuarios);
    if (!participantes.length) return ok(res, { conflitos: [] });

    const lista = await buscarConflitosNoDia({
      id: b.id ? String(b.id).trim() : "",
      dataDia,
      horaInicio,
      horaFim,
      participantes,
    });
    return ok(res, { conflitos: lista });
  }

  async function feedsSalvar(u, req, res) {
    const [feedsAtuais, usuariosBrutos] = await Promise.all([lerFeedsBrutos(), listarUsuarios()]);
    const r = aplicarAlteracaoFeeds(feedsAtuais, corpo(req), usuariosBrutos, u);
    if (!r.ok) return erro(res, r.status, r.code, r.erro, r.campo ? { campo: r.campo } : undefined);

    const payload = JSON.stringify({
      feeds: r.feeds,
      atualizadoEm: new Date().toISOString(),
      atualizadoPor: quem(u),
    });
    await db`
      INSERT INTO docs (path, parent, id, data)
      VALUES ('config/agenda', 'config', 'agenda', ${payload}::jsonb)
      ON CONFLICT (path) DO UPDATE
        SET data = EXCLUDED.data, deleted = false, updated_at = now(), seq = nextval('docs_seq')
    `;

    return ok(res, { feeds: mesclarFeedsParaResposta(r.feeds, r.usuarios, u) });
  }

  return {
    inicio: comAcesso("GET", inicio),
    eventos: comAcesso("GET", eventos),
    "evento.salvar": comAcesso("POST", eventoSalvar),
    "evento.mover": comAcesso("POST", eventoMover),
    "evento.excluir": comAcesso("POST", eventoExcluir),
    conflitos: comAcesso("POST", conflitos),
    "feeds.salvar": comAcesso("POST", feedsSalvar, { migrar: false }),
  };
}

export const rotas = criarRotasAgenda();
