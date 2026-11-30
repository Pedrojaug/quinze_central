// Toolbar de filtros, legenda de categorias e integração FullCalendar (7 dias, Mês/Semana/Dia/Lista).
function agRenderEstrutura() {
  const el = agState.ctx.el;
  const tipos = agState.base?.tipos || [];
  const usuarios = agState.base?.usuarios || [];
  const clientes = agState.base?.clientes || [];
  const f = agState.filtro;

  el.innerHTML = `
    <div class="ag-head">
      <div style="flex:1;min-width:220px">
        <h2>Agenda de reuniões</h2>
        <div class="ag-sub">Segunda a domingo, das 4h às 23h (outros horários disponíveis em “Nova reunião”). Clique num horário livre para marcar.</div>
      </div>
      <div class="ag-head-acts">
        <button class="btn" id="agBtnFeeds" type="button">Agendas externas</button>
        <button class="btn primary" id="agBtnNovo" type="button">+ Nova reunião</button>
      </div>
    </div>

    <div class="ag-filters">
      <input type="search" id="agBusca" value="${agEsc(f.busca)}" placeholder="Buscar assunto, cliente, local ou participante…" aria-label="Buscar compromisso">
      <button type="button" class="ag-meus-btn" id="agBtnMeus" aria-pressed="${f.somenteMeus ? "true" : "false"}">👤 Minhas reuniões</button>
      <select id="agFiltPart" aria-label="Filtrar por pessoa">
        <option value="">Toda a equipe</option>
        ${usuarios.map(u => `<option value="${agEsc(u.login)}"${f.participante === u.login ? " selected" : ""}>${agEsc(u.nome)}</option>`).join("")}
      </select>
      <select id="agFiltCli" aria-label="Filtrar por cliente">
        <option value="">Todos os clientes</option>
        ${clientes.map(c => `<option value="${agEsc(c.id)}"${f.cliente === c.id ? " selected" : ""}>${agEsc(c.nome)}</option>`).join("")}
      </select>
      <select id="agFiltTipo" aria-label="Filtrar por categoria">
        <option value="">Todas as categorias</option>
        ${tipos.map(t => `<option value="${agEsc(t.id)}"${f.tipo === t.id ? " selected" : ""}>${agEsc(t.nome)}</option>`).join("")}
      </select>
      <button type="button" class="btn small" id="agBtnLimpar" hidden>Limpar</button>
    </div>

    <div class="ag-cats" id="agCats" role="group" aria-label="Filtrar por categoria"></div>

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

function agRenderLegendaCategorias() {
  const el = agState.ctx?.el?.querySelector("#agCats");
  if (!el) return;
  const tipos = agState.base?.tipos || [];
  const fTipo = agState.filtro.tipo;
  const feedsAtivos = (agState.base?.feeds || []).filter(x => x.url);

  el.innerHTML =
    `<button type="button" class="ag-cat-pill" data-ag-cat="" aria-pressed="${!fTipo}">Todas</button>` +
    tipos.map(t => `<button type="button" class="ag-cat-pill" data-ag-cat="${agEsc(t.id)}" aria-pressed="${fTipo === t.id}"><span class="ag-cat-dot" style="background:${agEsc(t.cor)}"></span>${agEsc(t.nome)}</button>`).join("") +
    (feedsAtivos.length ? `<span class="ag-cat-sep" aria-hidden="true"></span><span class="ag-feed-pill">⟳ ${feedsAtivos.length} agenda${feedsAtivos.length > 1 ? "s" : ""} externa${feedsAtivos.length > 1 ? "s" : ""}</span>` : "");

  const note = agState.ctx?.el?.querySelector("#agNote");
  if (note) {
    note.textContent = feedsAtivos.length
      ? `${feedsAtivos.length} agenda${feedsAtivos.length > 1 ? "s" : ""} externa${feedsAtivos.length > 1 ? "s" : ""} conectada${feedsAtivos.length > 1 ? "s" : ""} (⟳). Compromissos externos são somente leitura aqui.`
      : "Conecte sua agenda em “Agendas externas” (Google, Outlook, Zoho ou Apple) para visualizar tudo no mesmo lugar.";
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
    const nomes = (ev.participantes || []).map(p => p.nomeExibicao.split(" ")[0]);
    const prefixo = nomes.length ? `${nomes.slice(0, 3).join(", ")}${nomes.length > 3 ? ` +${nomes.length - 3}` : ""} · ` : "";
    const icone = ev.urlOnline ? "🎥 " : "";
    const cliSuf = ev.clienteNome ? ` (${ev.clienteNome})` : "";
    return {
      id: ev.id,
      title: `${icone}${prefixo}${ev.titulo}${cliSuf}`,
      start: ev.inicio,
      end: ev.fim,
      backgroundColor: ev.cor || agTipoInfo(ev.tipo).cor,
      borderColor: ev.cor || agTipoInfo(ev.tipo).cor,
      textColor: "#FFFFFF",
      editable: Boolean(ev.podeEditar),
      startEditable: Boolean(ev.podeEditar),
      durationEditable: Boolean(ev.podeEditar),
      extendedProps: { qid: ev.id, interno: true },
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
      color: "#475569",
      textColor: "#FFFFFF",
      editable: false,
      eventDataTransform: ev => ({
        ...ev,
        title: `⟳ ${feed.nome.split(" ")[0]} · ${ev.title || "Ocupado"}`,
        extendedProps: { ...(ev.extendedProps || {}), externo: true, dono: feed.nome },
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
      firstDay: 1,
      slotMinTime: agState.slotMin,
      slotMaxTime: agState.slotMax,
      scrollTime: "08:00:00",
      slotDuration: "00:30:00",
      allDaySlot: true,
      allDayText: "Dia todo",
      height: "auto",
      nowIndicator: true,
      expandRows: true,
      dayMaxEvents: true,
      headerToolbar: {
        left: "prev,next today",
        center: "title",
        right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
      },
      buttonText: { today: "Hoje", month: "Mês", week: "Semana", day: "Dia", list: "Lista" },
      businessHours: { daysOfWeek: [1, 2, 3, 4, 5], startTime: "07:00", endTime: "21:00" },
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

  el.querySelector("#agFiltTipo")?.addEventListener("change", ev => {
    agState.filtro.tipo = ev.target.value;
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
    el.querySelector("#agFiltTipo").value = "";
    el.querySelector("#agBtnMeus")?.setAttribute("aria-pressed", "false");
    aplicar(true);
  });

  el.querySelector("#agCats")?.addEventListener("click", ev => {
    const b = ev.target.closest("[data-ag-cat]");
    if (!b) return;
    const val = b.dataset.agCat || "";
    agState.filtro.tipo = agState.filtro.tipo === val ? "" : val;
    const sel = el.querySelector("#agFiltTipo");
    if (sel) sel.value = agState.filtro.tipo;
    aplicar(true);
  });
}
