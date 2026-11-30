// Toolbar de filtros, legenda de categorias e integração FullCalendar (Dom-Sáb, Mês/Semana/Dia/Lista).
function agRenderEstrutura() {
  const el = agState.ctx.el;
  const usuarios = agState.base?.usuarios || [];
  const clientes = agState.base?.clientes || [];
  const feedsAtivos = (agState.base?.feeds || []).filter(x => x.url).length;
  const f = agState.filtro;

  el.innerHTML = `
    <div class="ag-head">
      <div class="ag-head-left">
        <div class="ag-head-title-row">
          <h2>Agenda de reuniões</h2>
          <span class="ag-summary" id="agSummary" hidden>
            <span class="ag-summary-dot" aria-hidden="true"></span>
            <span id="agSummaryTxt"></span>
          </span>
        </div>
        <div class="ag-sub">Domingo a sábado, das 4h às 23h · Clique ou arraste num horário livre para agendar.</div>
      </div>
      <div class="ag-head-acts">
        <button class="ag-btn-ico" id="agBtnFeeds" type="button">
          ${AG_ICONS.sync}
          <span>Agendas externas</span>
          ${feedsAtivos ? `<span class="ag-feed-count" id="agFeedCount">${feedsAtivos}</span>` : `<span class="ag-feed-count" id="agFeedCount" hidden>0</span>`}
        </button>
        <button class="ag-btn-ico primary" id="agBtnNovo" type="button">
          ${AG_ICONS.plus}
          <span>Nova reunião</span>
        </button>
      </div>
    </div>

    <div class="ag-dock">
      <div class="ag-filters">
        <div class="ag-search-wrap">
          ${AG_ICONS.search}
          <input type="search" id="agBusca" value="${agEsc(f.busca)}" placeholder="Buscar assunto, cliente, local ou participante…" aria-label="Buscar compromisso">
        </div>
        <button type="button" class="ag-meus-btn" id="agBtnMeus" aria-pressed="${f.somenteMeus ? "true" : "false"}">
          ${AG_ICONS.user}
          <span>Minhas reuniões</span>
        </button>
        <select id="agFiltPart" aria-label="Filtrar por pessoa">
          <option value="">Toda a equipe</option>
          ${usuarios.map(u => `<option value="${agEsc(u.login)}"${f.participante === u.login ? " selected" : ""}>${agEsc(u.nome)}</option>`).join("")}
        </select>
        <select id="agFiltCli" aria-label="Filtrar por cliente">
          <option value="">Todos os clientes</option>
          ${clientes.map(c => `<option value="${agEsc(c.id)}"${f.cliente === c.id ? " selected" : ""}>${agEsc(c.nome)}</option>`).join("")}
        </select>
        <button type="button" class="btn small" id="agBtnLimpar" hidden>Limpar</button>
      </div>
      <div class="ag-cats-bar" id="agCats" role="group" aria-label="Filtrar por categoria"></div>
    </div>

    <div class="ag-cal-wrap">
      <div id="agCal"><p class="muted" style="margin:8px">Carregando a agenda…</p></div>
    </div>
    <p class="ag-note" id="agNote"></p>
  `;

  agBindControles();
  agRenderLegendaCategorias();
  agAtualizarBotaoLimpar();
}

function agTemFiltroAtivo() {
  const f = agState.filtro;
  return Boolean(f.somenteMeus || f.participante || f.cliente || f.tipo || f.busca.trim());
}

function agAtualizarBotaoLimpar() {
  const btn = agState.ctx?.el?.querySelector("#agBtnLimpar");
  if (btn) btn.hidden = !agTemFiltroAtivo();
}

function agAtualizarResumo() {
  const wrap = agState.ctx?.el?.querySelector("#agSummary");
  const txt = agState.ctx?.el?.querySelector("#agSummaryTxt");
  if (!wrap || !txt) return;
  const filtrados = agAplicarFiltrosLocais(agState.eventos);
  const hoje = agIsoLocal(new Date());
  const qtdHoje = filtrados.filter(e => e.dataDia === hoje).length;

  let qtdVisivel = filtrados.length;
  const view = agState.cal?.view;
  if (view?.activeStart && view?.activeEnd) {
    const ini = agIsoLocal(view.activeStart);
    const fim = agIsoLocal(view.activeEnd);
    qtdVisivel = filtrados.filter(e => e.dataDia >= ini && e.dataDia < fim).length;
  }

  const labelHoje = qtdHoje === 0 ? "Livre hoje" : (qtdHoje === 1 ? "1 hoje" : `${qtdHoje} hoje`);
  const labelPer = qtdVisivel === 1 ? "1 no período" : `${qtdVisivel} no período`;
  txt.textContent = `${labelHoje} · ${labelPer}`;
  wrap.hidden = false;
}

function agRenderLegendaCategorias() {
  const el = agState.ctx?.el?.querySelector("#agCats");
  if (!el) return;
  const tipos = agState.base?.tipos || [];
  const fTipo = agState.filtro.tipo;
  const feedsAtivos = (agState.base?.feeds || []).filter(x => x.url);

  const badgeCount = agState.ctx?.el?.querySelector("#agFeedCount");
  if (badgeCount) {
    badgeCount.textContent = String(feedsAtivos.length);
    badgeCount.hidden = !feedsAtivos.length;
  }

  el.innerHTML =
    `<button type="button" class="ag-cat-pill" data-ag-cat="" aria-pressed="${!fTipo}">Todas</button>` +
    tipos.map(t => {
      const pal = agPaletaCor(t.cor);
      return `<button type="button" class="ag-cat-pill" data-ag-cat="${agEsc(t.id)}" aria-pressed="${fTipo === t.id}" style="--cat-cor:${pal.cor};--cat-bg:${pal.bg}">
        <span class="ag-cat-dot" style="background:${pal.cor}"></span>${agEsc(t.nome)}
      </button>`;
    }).join("") +
    (feedsAtivos.length
      ? `<span class="ag-feed-pill">${AG_ICONS.sync}<span>${feedsAtivos.length} agenda${feedsAtivos.length > 1 ? "s" : ""} externa${feedsAtivos.length > 1 ? "s" : ""}</span></span>`
      : "");

  const note = agState.ctx?.el?.querySelector("#agNote");
  if (note) {
    note.textContent = feedsAtivos.length
      ? `${feedsAtivos.length} agenda${feedsAtivos.length > 1 ? "s" : ""} externa${feedsAtivos.length > 1 ? "s" : ""} conectada${feedsAtivos.length > 1 ? "s" : ""}. Compromissos externos aparecem como somente leitura.`
      : "Dica: conecte Google, Outlook, Zoho ou Apple em “Agendas externas” para centralizar tudo no mesmo calendário.";
  }
}

function agAplicarFiltrosLocais(lista) {
  const f = agState.filtro;
  const meuLogin = String(agState.base?.usuario?.login || "").toLowerCase();
  const busca = agNorm(f.busca);
  const partFiltro = f.participante.toLowerCase();

  return (lista || []).filter(ev => {
    if (f.tipo && ev.tipo !== f.tipo) return false;
    if (f.cliente && ev.clienteId !== f.cliente) return false;
    if (f.somenteMeus) {
      const participa = (ev.participantes || []).some(p => String(p.usuarioLogin || "").toLowerCase() === meuLogin);
      const criou = String(ev.criadoPor?.login || "").toLowerCase() === meuLogin;
      if (!participa && !criou) return false;
    }
    if (partFiltro) {
      const bate = (ev.participantes || []).some(p => String(p.usuarioLogin || "").toLowerCase() === partFiltro);
      if (!bate) return false;
    }
    if (busca) {
      const blob = agNorm([
        ev.titulo,
        ev.clienteNome,
        ev.local,
        ev.obs,
        ...(ev.participantes || []).map(p => p.nomeExibicao),
      ].join(" "));
      if (!blob.includes(busca)) return false;
    }
    return true;
  });
}

function agEventosParaFullCalendar() {
  return agAplicarFiltrosLocais(agState.eventos).map(ev => {
    const cor = ev.cor || agTipoInfo(ev.tipo).cor;
    return {
      id: ev.id,
      title: ev.titulo,
      start: ev.inicio,
      end: ev.fim,
      backgroundColor: cor,
      borderColor: cor,
      editable: Boolean(ev.podeEditar),
      startEditable: Boolean(ev.podeEditar),
      durationEditable: Boolean(ev.podeEditar),
      extendedProps: {
        qid: ev.id,
        interno: true,
        cor,
        tipoNome: ev.tipoNome || agTipoInfo(ev.tipo).nome,
        clienteNome: ev.clienteNome || "",
        urlOnline: ev.urlOnline || "",
        horaInicio: ev.horaInicio || "",
        horaFim: ev.horaFim || "",
        participantes: ev.participantes || [],
      },
    };
  });
}

function agSyncSlotBounds(events) {
  const cal = agState.cal;
  if (!cal) return;
  const aStart = cal.view?.activeStart;
  const aEnd = cal.view?.activeEnd;
  const visiveis = (events || cal.getEvents()).filter(ev => {
    if (!ev || ev.allDay || !ev.start) return false;
    if (aStart && aEnd) return ev.start < aEnd && (ev.end || ev.start) > aStart;
    return true;
  });
  const { slotMinTime, slotMaxTime } = agSlotBounds(visiveis);
  if (slotMinTime === agState.slotMin && slotMaxTime === agState.slotMax) return;
  agState.slotMin = slotMinTime;
  agState.slotMax = slotMaxTime;
  setTimeout(() => {
    if (!agState.cal) return;
    agState.cal.batchRendering(() => {
      agState.cal.setOption("slotMinTime", agState.slotMin);
      agState.cal.setOption("slotMaxTime", agState.slotMax);
    });
  }, 0);
}

function agRecarregarFontesCalendario() {
  const cal = agState.cal;
  if (!cal) return;
  cal.getEventSources().forEach(s => s.remove());
  cal.addEventSource({
    id: "manual",
    events: (_info, ok) => ok(agEventosParaFullCalendar()),
  });

  if (!window.QZ_SITE) return;
  const meuLogin = String(agState.base?.usuario?.login || "").toLowerCase();
  const f = agState.filtro;

  for (const feed of agState.base?.feeds || []) {
    if (!feed.url) continue;
    const feedLogin = String(feed.usuarioLogin || "").toLowerCase();
    if (f.somenteMeus && feedLogin !== meuLogin) continue;
    if (f.participante && feedLogin !== f.participante.toLowerCase()) continue;
    if (f.tipo || f.cliente) continue;

    cal.addEventSource({
      id: `ics:${feed.chave}`,
      url: "/api/ics?nome=" + encodeURIComponent(feed.chave),
      format: "ics",
      color: "#64748B",
      editable: false,
      eventDataTransform: ev => ({
        ...ev,
        title: ev.title || "Ocupado",
        extendedProps: { ...(ev.extendedProps || {}), externo: true, dono: feed.nome, cor: "#64748B" },
      }),
      success: () => { agState.feedsStatus[feed.chave] = "ok"; },
      failure: () => {
        agState.feedsStatus[feed.chave] = "erro";
        agState.ctx.toast(`Não consegui ler a agenda externa de ${feed.nome}. Confira o link em “Agendas externas”.`);
      },
    });
  }
}

async function agCarregarEventos(de, ate, { forcar = false } = {}) {
  if (!forcar && agState.periodo.de && agState.periodo.ate && de >= agState.periodo.de && ate <= agState.periodo.ate) {
    agState.cal?.getEventSourceById("manual")?.refetch();
    agAtualizarResumo();
    return;
  }
  const margemDe = agSomarDias(de, -14);
  const margemAte = agSomarDias(ate, 14);
  try {
    const res = await agApi("eventos", undefined, { query: { de: margemDe, ate: margemAte } });
    agState.eventos = Array.isArray(res.eventos) ? res.eventos : [];
    agState.periodo = { de: margemDe, ate: margemAte };
    agState.cal?.getEventSourceById("manual")?.refetch();
    agSyncSlotBounds();
    agAtualizarResumo();
  } catch (e) {
    agState.ctx.toast(e.message || "Não foi possível carregar os compromissos.");
  }
}

async function agMoverEvento(info) {
  const id = info.event.extendedProps?.qid;
  if (!id) { info.revert(); return; }
  const s = info.event.start;
  const { fimHora } = agNormalizarFim(s, info.event.end);
  try {
    const res = await agApi("evento.mover", {
      id,
      dataDia: agIsoLocal(s),
      horaInicio: agHoraDe(s),
      horaFim: fimHora,
    });
    const idx = agState.eventos.findIndex(x => x.id === id);
    if (idx >= 0 && res.evento) agState.eventos[idx] = res.evento;
    agState.cal?.getEventSourceById("manual")?.refetch();
    agAtualizarResumo();
    const nConf = (res.conflitos || []).length;
    agState.ctx.toast(nConf ? `Compromisso remarcado (${nConf} conflito${nConf > 1 ? "s" : ""} de horário)` : "Compromisso remarcado");
  } catch (err) {
    info.revert();
    agState.ctx.toast(err.message || "Não foi possível remarcar este compromisso.");
  }
}

async function agGarantirCalendario() {
  if (agState.cal) {
    agState.cal.updateSize();
    return;
  }
  if (agState.loadingFC) return agState.loadingFC;

  const calEl = agState.ctx.el.querySelector("#agCal");
  agState.loadingFC = (async () => {
    try {
      await agLoadFC();
    } catch {
      if (calEl) calEl.innerHTML = QZ.ui.erroBox("Não consegui carregar o calendário. Verifique a internet e recarregue a página.");
      agState.loadingFC = null;
      return;
    }
    if (!calEl) return;
    calEl.innerHTML = "";
    agState.slotMin = `${agPad2(AG_SLOT_MIN_PADRAO)}:00:00`;
    agState.slotMax = `${agPad2(AG_SLOT_MAX_PADRAO)}:00:00`;

    agState.cal = new FullCalendar.Calendar(calEl, {
      locale: "pt-br",
      initialView: window.innerWidth < 720 ? "timeGridDay" : "timeGridWeek",
      firstDay: 0, // Domingo -> Sábado (esquerda para direita)
      slotMinTime: agState.slotMin,
      slotMaxTime: agState.slotMax,
      scrollTime: "08:00:00",
      slotDuration: "00:30:00",
      slotLabelFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
      eventTimeFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
      allDaySlot: true,
      allDayText: "Dia todo",
      noEventsContent: "Nenhum compromisso neste período.",
      height: "auto",
      nowIndicator: true,
      expandRows: true,
      dayMaxEvents: 3,
      eventDisplay: "block",
      headerToolbar: {
        left: "prev,next today",
        center: "title",
        right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
      },
      buttonText: { today: "Hoje", month: "Mês", week: "Semana", day: "Dia", list: "Lista" },
      dayHeaderContent: arg => {
        const dow = AG_DIAS_SIGLA[arg.date.getDay()];
        if (arg.view.type === "dayGridMonth") {
          return { html: `<span class="ag-dh-dow">${dow}</span>` };
        }
        return {
          html: `<span class="ag-dh-dow">${dow}</span><span class="ag-dh-num">${agPad2(arg.date.getDate())}</span>`,
        };
      },
      eventContent: agRenderConteudoEvento,
      eventDidMount: agAplicarEstiloEvento,
      selectable: true,
      selectMirror: true,
      editable: true,
      select: info => {
        agState.cal.unselect();
        if (info.allDay) {
          const s = new Date(info.start);
          s.setHours(9, 0, 0, 0);
          const en = new Date(info.start);
          en.setHours(10, 0, 0, 0);
          agAbrirModalEvento(null, s, en);
        } else {
          agAbrirModalEvento(null, info.start, info.end);
        }
      },
      eventClick: info => {
        info.jsEvent.preventDefault();
        const id = info.event.extendedProps?.qid;
        if (id) {
          const ev = agState.eventos.find(x => x.id === id);
          if (ev) agAbrirDetalhe(ev);
        } else {
          agState.ctx.toast(`Agenda externa de ${info.event.extendedProps?.dono || "equipe"}. Edite na agenda de origem.`);
        }
      },
      eventDrop: agMoverEvento,
      eventResize: agMoverEvento,
      eventsSet: events => agSyncSlotBounds(events),
      datesSet: info => {
        const de = agIsoLocal(info.start);
        const ate = agIsoLocal(info.end);
        agCarregarEventos(de, ate);
        agSyncSlotBounds();
        agAtualizarResumo();
      },
    });
    agState.cal.render();
    agRecarregarFontesCalendario();
  })();
  return agState.loadingFC;
}

function agBindControles() {
  const el = agState.ctx.el;
  const aplicar = (recarregarFeeds = false) => {
    agSalvarFiltroLocal();
    agRenderLegendaCategorias();
    agAtualizarBotaoLimpar();
    agAtualizarResumo();
    if (recarregarFeeds) agRecarregarFontesCalendario();
    else agState.cal?.getEventSourceById("manual")?.refetch();
  };

  el.querySelector("#agBtnNovo")?.addEventListener("click", () => agAbrirModalEvento(null));
  el.querySelector("#agBtnFeeds")?.addEventListener("click", () => agAbrirModalFeeds());

  el.querySelector("#agBtnMeus")?.addEventListener("click", ev => {
    agState.filtro.somenteMeus = !agState.filtro.somenteMeus;
    ev.currentTarget.setAttribute("aria-pressed", String(agState.filtro.somenteMeus));
    if (agState.filtro.somenteMeus) {
      agState.filtro.participante = "";
      const sel = el.querySelector("#agFiltPart");
      if (sel) sel.value = "";
    }
    aplicar(true);
  });

  el.querySelector("#agFiltPart")?.addEventListener("change", ev => {
    agState.filtro.participante = ev.target.value;
    if (ev.target.value && agState.filtro.somenteMeus) {
      agState.filtro.somenteMeus = false;
      el.querySelector("#agBtnMeus")?.setAttribute("aria-pressed", "false");
    }
    aplicar(true);
  });

  el.querySelector("#agFiltCli")?.addEventListener("change", ev => {
    agState.filtro.cliente = ev.target.value;
    aplicar(true);
  });

  el.querySelector("#agBusca")?.addEventListener("input", ev => {
    agState.filtro.busca = ev.target.value;
    aplicar(false);
  });

  el.querySelector("#agBtnLimpar")?.addEventListener("click", () => {
    agState.filtro = { somenteMeus: false, participante: "", cliente: "", tipo: "", busca: "" };
    el.querySelector("#agBusca").value = "";
    el.querySelector("#agFiltPart").value = "";
    el.querySelector("#agFiltCli").value = "";
    el.querySelector("#agBtnMeus")?.setAttribute("aria-pressed", "false");
    aplicar(true);
  });

  el.querySelector("#agCats")?.addEventListener("click", ev => {
    const b = ev.target.closest("[data-ag-cat]");
    if (!b) return;
    const val = b.dataset.agCat || "";
    agState.filtro.tipo = agState.filtro.tipo === val ? "" : val;
    aplicar(true);
  });
}
