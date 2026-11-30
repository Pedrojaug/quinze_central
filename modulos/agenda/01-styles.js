// Estilos do módulo Agenda — design editorial Central Quinze (claro e escuro, 4 visões)
(function injectAgendaStyles() {
  if (document.getElementById("qzAgCss")) return;
  const st = document.createElement("style");
  st.id = "qzAgCss";
  st.textContent = `
    /* ---------- Cabeçalho e resumo ---------- */
    .ag-head{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:16px}
    .ag-head-left{display:flex;flex-direction:column;gap:4px;min-width:240px;flex:1}
    .ag-head-title-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
    .ag-head h2{margin:0;font:700 22px/1.15 var(--display);letter-spacing:-.02em;color:var(--ink)}
    .ag-sub{font-size:13px;color:var(--ink2);line-height:1.4}
    .ag-summary{display:inline-flex;align-items:center;gap:7px;padding:4px 11px;border-radius:999px;background:var(--blue-soft);border:1px solid var(--blue-bd);color:var(--blue-dk);font:600 12px/1 var(--body);white-space:nowrap}
    .ag-summary-dot{width:7px;height:7px;border-radius:50%;background:var(--blue);box-shadow:0 0 0 3px rgba(6,96,255,.18)}
    .ag-head-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .ag-btn-ico{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 13.5px var(--body);cursor:pointer;transition:border-color .16s,background .16s,transform .14s,box-shadow .16s}
    .ag-btn-ico:hover{border-color:var(--line-strong);background:var(--surface-hover)}
    .ag-btn-ico svg{width:15px;height:15px;flex-shrink:0}
    .ag-btn-ico.primary{background:var(--blue);border-color:var(--blue);color:#fff;box-shadow:0 6px 18px rgba(6,96,255,.22)}
    .ag-btn-ico.primary:hover{background:var(--blue-hover);border-color:var(--blue-hover);transform:translateY(-1px);box-shadow:0 8px 22px rgba(6,96,255,.30)}
    .ag-feed-count{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--blue-soft);color:var(--blue-dk);font:700 11px var(--display)}

    /* ---------- Dock unificado de filtros e categorias ---------- */
    .ag-dock{background:var(--card);border:1px solid var(--line);border-radius:16px;margin-bottom:16px;box-shadow:0 4px 20px rgba(15,23,42,.04);overflow:hidden}
    .ag-filters{display:grid;grid-template-columns:minmax(220px,1.7fr) auto repeat(2,minmax(160px,1fr)) auto;gap:10px;align-items:center;padding:12px 14px}
    .ag-search-wrap{position:relative;display:flex;align-items:center}
    .ag-search-wrap svg{position:absolute;left:12px;width:15px;height:15px;color:var(--ink2);pointer-events:none}
    .ag-search-wrap input{width:100%;min-height:38px;padding:7px 12px 7px 36px;border-radius:10px;font-size:13.5px;background:var(--surface);border:1px solid var(--line)}
    .ag-search-wrap input:focus{background:var(--input-bg)}
    .ag-filters select{min-height:38px;font-size:13.5px;border-radius:10px;background-color:var(--surface);padding:6px 30px 6px 12px;cursor:pointer;appearance:none;
      background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1.5l5 5 5-5' stroke='%2364748B' stroke-width='1.6' stroke-linecap='round' fill='none'/%3E%3C/svg%3E");
      background-repeat:no-repeat;background-position:right 11px center}
    .ag-meus-btn{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:600 13.5px var(--body);cursor:pointer;white-space:nowrap;transition:all .16s}
    .ag-meus-btn svg{width:15px;height:15px;flex-shrink:0}
    .ag-meus-btn:hover{border-color:var(--blue-bd);color:var(--blue-dk);background:var(--blue-soft)}
    .ag-meus-btn[aria-pressed="true"]{background:var(--blue);border-color:var(--blue);color:#fff;box-shadow:0 4px 12px rgba(6,96,255,.22)}

    .ag-cats-bar{display:flex;gap:7px;flex-wrap:wrap;align-items:center;padding:9px 14px;background:var(--surface);border-top:1px solid var(--line2)}
    .ag-cat-pill{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--line);background:var(--card);color:var(--ink2);border-radius:999px;padding:5px 12px 5px 9px;font:600 12.5px var(--body);cursor:pointer;transition:all .15s}
    .ag-cat-pill:hover{border-color:var(--line-strong);color:var(--ink);transform:translateY(-1px)}
    .ag-cat-pill[aria-pressed="true"]{color:var(--ink);border-color:var(--cat-cor,var(--blue));background:var(--cat-bg,var(--blue-soft));box-shadow:0 1px 4px rgba(15,23,42,.08)}
    .ag-cat-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    .ag-cat-sep{width:1px;height:16px;background:var(--line);margin:0 4px}
    .ag-feed-pill{margin-left:auto;font-size:12px;font-weight:600;color:var(--ink2);display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:var(--card);border:1px dashed var(--line)}
    .ag-feed-pill svg{width:13px;height:13px;color:var(--blue)}

    /* ---------- Cartão do Calendário (FullCalendar customizado) ---------- */
    .ag-cal-wrap{
      background:var(--card);
      border:1px solid var(--line);
      border-radius:18px;
      padding:18px 20px 20px;
      min-height:520px;
      box-shadow:0 10px 30px rgba(15,23,42,.05);
      --fc-page-bg-color:var(--card);
      --fc-neutral-bg-color:var(--surface);
      --fc-neutral-text-color:var(--ink2);
      --fc-border-color:var(--line2);
      --fc-today-bg-color:rgba(6,96,255,.035);
      --fc-now-indicator-color:#EF4444;
      --fc-list-event-hover-bg-color:var(--surface-hover);
      --fc-more-link-bg-color:var(--blue-soft);
      --fc-more-link-text-color:var(--blue-dk);
      --fc-highlight-color:rgba(6,96,255,.10);
    }
    .ag-cal-wrap .fc{font-family:var(--body);font-size:13px}

    /* Toolbar refinada */
    .ag-cal-wrap .fc .fc-header-toolbar{margin-bottom:16px;gap:12px;flex-wrap:wrap}
    .ag-cal-wrap .fc .fc-toolbar-chunk{display:flex;align-items:center;gap:8px}
    .ag-cal-wrap .fc .fc-toolbar-title{font:700 20px/1.2 var(--display);letter-spacing:-.02em;color:var(--ink);text-transform:none}
    .ag-cal-wrap .fc .fc-toolbar-title::first-letter{text-transform:uppercase}

    /* Botões de navegação (prev / next / Hoje) */
    .ag-cal-wrap .fc .fc-button-primary{
      background:var(--surface);
      border:1px solid var(--line);
      color:var(--ink);
      font:600 13px/1 var(--body);
      padding:8px 13px;
      border-radius:10px;
      box-shadow:none!important;
      transition:all .15s;
      text-transform:none;
    }
    .ag-cal-wrap .fc .fc-button-primary:hover:not(:disabled){
      background:var(--surface-hover);
      border-color:var(--line-strong);
      color:var(--ink);
    }
    .ag-cal-wrap .fc .fc-button-primary:disabled{opacity:.42}
    .ag-cal-wrap .fc .fc-prev-button,
    .ag-cal-wrap .fc .fc-next-button{padding:8px 10px}
    .ag-cal-wrap .fc .fc-button-group > .fc-prev-button{border-radius:10px 0 0 10px;border-right-width:0}
    .ag-cal-wrap .fc .fc-button-group > .fc-next-button{border-radius:0 10px 10px 0}
    .ag-cal-wrap .fc .fc-today-button{margin-left:2px;font-weight:600}

    /* Controle segmentado das 4 abas (Mês | Semana | Dia | Lista) */
    .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-group{
      background:var(--surface);
      border:1px solid var(--line);
      border-radius:12px;
      padding:3px;
      gap:2px;
    }
    .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary{
      border:0;
      background:transparent;
      color:var(--ink2);
      border-radius:9px;
      padding:7px 14px;
      font-weight:600;
    }
    .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary:hover{
      color:var(--ink);
      background:var(--surface-hover);
    }
    .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary.fc-button-active,
    .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary:not(:disabled):active{
      background:var(--blue);
      color:#fff;
      box-shadow:0 3px 10px rgba(6,96,255,.26)!important;
    }

    /* Grade limpa — ZERO blocos cinzas */
    .ag-cal-wrap .fc-non-business{background:transparent!important}
    .ag-cal-wrap .fc-theme-standard .fc-scrollgrid{border:1px solid var(--line);border-radius:14px;overflow:hidden}
    .ag-cal-wrap .fc-theme-standard th{border-color:var(--line2);background:var(--surface)}
    .ag-cal-wrap .fc-theme-standard td{border-color:var(--line2)}
    .ag-cal-wrap .fc-scrollgrid-section-header > td{border-bottom:1px solid var(--line)}

    /* Cabeçalhos dos dias (Domingo -> Sábado) */
    .ag-cal-wrap .fc-col-header-cell-cushion{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:10px 4px;text-decoration:none;width:100%}
    .ag-dh-dow{font:700 11px/1 var(--body);text-transform:uppercase;letter-spacing:.07em;color:var(--ink2)}
    .ag-dh-num{font:700 17px/1 var(--display);color:var(--ink);width:30px;height:30px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;transition:background .15s}
    .ag-cal-wrap .fc-day-today .ag-dh-dow{color:var(--blue)}
    .ag-cal-wrap .fc-day-today .ag-dh-num{background:var(--blue);color:#fff;box-shadow:0 4px 12px rgba(6,96,255,.32)}
    .ag-cal-wrap .fc-dayGridMonth-view .fc-col-header-cell-cushion{padding:9px 4px}

    /* Eixo de horários e slots */
    .ag-cal-wrap .fc .fc-timegrid-slot{height:2.25em}
    .ag-cal-wrap .fc .fc-timegrid-slot-minor{border-top-style:dashed;border-top-color:var(--line2)}
    .ag-cal-wrap .fc .fc-timegrid-axis-cushion,
    .ag-cal-wrap .fc .fc-timegrid-slot-label-cushion{font:600 11.5px/1 var(--body);color:var(--ink2);font-variant-numeric:tabular-nums;padding:0 10px 0 6px}
    .ag-cal-wrap .fc .fc-timegrid-axis-cushion{font-size:11px;text-transform:uppercase;letter-spacing:.04em}
    .ag-cal-wrap .fc .fc-timegrid-divider{padding:0;border-color:var(--line)}

    /* Indicador de hora atual */
    .ag-cal-wrap .fc .fc-timegrid-now-indicator-line{border-top-width:2px;border-color:#EF4444}
    .ag-cal-wrap .fc .fc-timegrid-now-indicator-arrow{border-color:#EF4444;border-top-color:transparent;border-bottom-color:transparent;border-left-width:6px}

    /* Seleção ao arrastar */
    .ag-cal-wrap .fc-highlight{background:rgba(6,96,255,.10);border:1.5px dashed var(--blue);border-radius:8px}

    /* Cartões de eventos — Semana e Dia (TimeGrid) */
    .ag-cal-wrap .fc-timegrid-event-harness-inset .fc-timegrid-event,
    .ag-cal-wrap .fc-timegrid-event{
      border-radius:9px!important;
      border:1px solid var(--ev-bd,rgba(6,96,255,.28))!important;
      border-left:3.5px solid var(--ev-cor,#0660FF)!important;
      background:var(--ev-bg,rgba(6,96,255,.12))!important;
      color:var(--ink)!important;
      box-shadow:0 2px 8px rgba(15,23,42,.06);
      padding:3px 7px!important;
      cursor:pointer;
      transition:transform .14s,box-shadow .16s,filter .14s;
      overflow:hidden;
    }
    .ag-cal-wrap .fc-timegrid-event:hover{transform:translateY(-1px);box-shadow:0 6px 16px rgba(15,23,42,.12);z-index:8!important}
    .ag-cal-wrap .fc-timegrid-event .fc-event-main{padding:0;color:inherit}
    .ag-ev-tg{display:flex;flex-direction:column;gap:2px;min-width:0;line-height:1.25}
    .ag-ev-tg-top{display:flex;align-items:center;gap:4px;min-width:0}
    .ag-ev-tg-time{font:700 10.5px/1 var(--body);color:var(--ev-cor,#0660FF);font-variant-numeric:tabular-nums;white-space:nowrap}
    .ag-ev-tg-vid{display:inline-flex;color:var(--ev-cor,#0660FF);flex-shrink:0}
    .ag-ev-tg-vid svg{width:11px;height:11px}
    .ag-ev-tg-title{font:700 12.5px/1.22 var(--body);color:var(--ink);overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    .ag-ev-tg-meta{font:500 11px/1.2 var(--body);color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

    /* Visão Mês (DayGrid) */
    .ag-cal-wrap .fc-daygrid-day-frame{min-height:108px;padding:4px 5px}
    .ag-cal-wrap .fc-daygrid-day-top{justify-content:flex-end;margin-bottom:3px}
    .ag-cal-wrap .fc-daygrid-day-number{font:600 12.5px/1 var(--display);color:var(--ink2);width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;padding:0;font-variant-numeric:tabular-nums}
    .ag-cal-wrap .fc-day-today .fc-daygrid-day-number{background:var(--blue);color:#fff;font-weight:700;box-shadow:0 3px 10px rgba(6,96,255,.30)}
    .ag-cal-wrap .fc-day-other .fc-daygrid-day-number{opacity:.38}
    .ag-cal-wrap .fc-daygrid-event{
      border-radius:7px!important;
      border:1px solid var(--ev-bd,rgba(6,96,255,.25))!important;
      border-left:3px solid var(--ev-cor,#0660FF)!important;
      background:var(--ev-bg,rgba(6,96,255,.11))!important;
      color:var(--ink)!important;
      padding:2px 6px!important;
      margin:2px 0!important;
      cursor:pointer;
      white-space:normal;
      transition:transform .12s,box-shadow .14s;
    }
    .ag-cal-wrap .fc-daygrid-event:hover{transform:translateY(-1px);box-shadow:0 3px 10px rgba(15,23,42,.10)}
    .ag-ev-mo{display:flex;align-items:center;gap:5px;min-width:0;line-height:1.25}
    .ag-ev-mo-time{font:700 11px/1 var(--body);color:var(--ev-cor,#0660FF);font-variant-numeric:tabular-nums;flex-shrink:0}
    .ag-ev-mo-title{font:600 12px/1.2 var(--body);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .ag-cal-wrap .fc-daygrid-more-link{font:700 11.5px var(--body);border-radius:6px;padding:2px 7px;margin-top:2px}

    /* Visão Lista (ListWeek) */
    .ag-cal-wrap .fc-list{border:1px solid var(--line)!important;border-radius:14px;overflow:hidden}
    .ag-cal-wrap .fc-list-day-cushion{background:var(--surface)!important;padding:10px 16px!important;border-bottom:1px solid var(--line2)}
    .ag-cal-wrap .fc-list-day-text{font:700 13.5px var(--display);color:var(--ink);text-transform:capitalize}
    .ag-cal-wrap .fc-list-day-side-text{font:600 12px var(--body);color:var(--ink2)}
    .ag-cal-wrap .fc-list-event td{padding:11px 14px!important;border-color:var(--line2)!important;vertical-align:middle}
    .ag-cal-wrap .fc-list-event{cursor:pointer;transition:background .12s}
    .ag-cal-wrap .fc-list-event-time{font:700 12.5px var(--display);color:var(--ink2);font-variant-numeric:tabular-nums;white-space:nowrap;width:130px}
    .ag-cal-wrap .fc-list-event-graphic{width:18px;padding-inline:4px!important}
    .ag-cal-wrap .fc-list-event-dot{border-width:5px!important;border-radius:50%}
    .ag-ev-li{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .ag-ev-li-main{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
    .ag-ev-li-title{font:700 14px var(--body);color:var(--ink)}
    .ag-ev-li-tag{font:600 11.5px var(--body);padding:2px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--line);color:var(--ink2)}
    .ag-ev-li-online{display:inline-flex;align-items:center;gap:4px;font:600 11.5px var(--body);padding:2px 8px;border-radius:999px;background:var(--blue-soft);color:var(--blue-dk)}
    .ag-ev-li-online svg{width:12px;height:12px}
    .ag-ev-li-parts{display:flex;align-items:center;gap:4px}
    .ag-ev-li-parts .ag-av{width:22px;height:22px;font-size:9.5px;border:2px solid var(--card);margin-left:-6px}
    .ag-ev-li-parts .ag-av:first-child{margin-left:0}
    .ag-cal-wrap .fc-list-empty{background:transparent!important;padding:48px 16px!important;color:var(--ink2);font-size:14px}

    .ag-note{margin:10px 4px 0;font-size:12.5px;color:var(--ink2);display:flex;align-items:center;gap:6px}

    /* ---------- Modais (Detalhe, Formulário e Feeds) ---------- */
    dialog.ag-dlg{max-width:600px;width:min(600px,95vw);padding:0;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink);box-shadow:0 24px 64px rgba(15,23,42,.28)}
    dialog.ag-dlg::backdrop{background:rgba(11,17,32,.56);backdrop-filter:blur(4px)}
    dialog.ag-dlg-detalhe{max-width:540px}

    .ag-det-bar{height:5px;width:100%;border-radius:18px 18px 0 0}
    .ag-det-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 22px 14px;border-bottom:1px solid var(--line2)}
    .ag-det-head h3{margin:8px 0 0;font:700 20px/1.25 var(--display);letter-spacing:-.015em;color:var(--ink)}
    .ag-det-close{border:1px solid var(--line);background:var(--surface);color:var(--ink2);width:34px;height:34px;border-radius:10px;cursor:pointer;font-size:18px;display:grid;place-items:center;flex-shrink:0;transition:all .14s}
    .ag-det-close:hover{background:var(--surface-hover);color:var(--ink);border-color:var(--line-strong)}
    .ag-det-badge{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:999px;color:#fff}
    .ag-det-body{padding:18px 22px;display:flex;flex-direction:column;gap:14px}
    .ag-det-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
    .ag-det-item{background:var(--surface);border:1px solid var(--line2);border-radius:12px;padding:11px 13px}
    .ag-det-item small{display:block;font-size:11px;color:var(--ink2);font-weight:700;margin-bottom:4px;text-transform:uppercase;letter-spacing:.05em}
    .ag-det-item b{font-size:14px;color:var(--ink);word-break:break-word}
    .ag-det-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:var(--blue-soft);border:1px solid var(--blue-bd)}
    .ag-det-cta-url{font-size:12.5px;color:var(--blue-dk);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
    .ag-det-parts{display:flex;flex-wrap:wrap;gap:7px}
    .ag-part-chip{display:inline-flex;align-items:center;gap:7px;padding:4px 11px 4px 5px;border-radius:999px;background:var(--surface);border:1px solid var(--line);font-size:13px;font-weight:500}
    .ag-part-chip small{font-size:11px;color:var(--ink2);font-weight:400}
    .ag-av{width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:700 10.5px var(--display);color:#fff;overflow:hidden;flex-shrink:0}
    .ag-av img{width:100%;height:100%;object-fit:cover;display:block}
    .ag-det-obs{background:var(--surface);border:1px solid var(--line2);border-radius:12px;padding:11px 13px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
    .ag-det-auth{font-size:12px;color:var(--ink2);padding-top:6px;border-top:1px dashed var(--line2)}
    .ag-det-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:14px 22px;background:var(--surface);border-top:1px solid var(--line2);border-radius:0 0 18px 18px}

    .ag-form-parts-search{margin-bottom:8px;min-height:36px;font-size:13px;border-radius:10px}
    .ag-form-parts-grid{display:flex;flex-wrap:wrap;gap:6px;max-height:165px;overflow-y:auto;padding:9px;background:var(--surface);border:1px solid var(--line);border-radius:12px}
    .ag-pick-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 6px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px;cursor:pointer;user-select:none;transition:all .12s}
    .ag-pick-chip:hover{border-color:var(--blue)}
    .ag-pick-chip input{margin:0;width:14px;height:14px;min-height:0;accent-color:var(--blue)}
    .ag-pick-chip.is-on{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue-dk);font-weight:600}
    .ag-conflict-box{background:var(--amber-soft);border:1px solid var(--amber-bd);color:var(--amber);border-radius:12px;padding:11px 13px;font-size:13px;line-height:1.45}
    .ag-conflict-box b{display:block;margin-bottom:4px}
    .ag-conflict-box ul{margin:0;padding-left:18px}
    .ag-conflict-box li{margin:2px 0}
    .ag-link-acts{display:flex;gap:6px;margin-top:7px;flex-wrap:wrap}

    .ag-feeds-list{display:flex;flex-direction:column;gap:10px;max-height:360px;overflow-y:auto;padding-right:2px}
    .ag-feed-row{display:flex;flex-direction:column;gap:5px;padding:11px 13px;border:1px solid var(--line2);border-radius:12px;background:var(--surface)}
    .ag-feed-row-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .ag-feed-who{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px}
    .ag-feed-st{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px}
    .ag-feed-st.ok{background:var(--green-soft);color:var(--green)}
    .ag-feed-st.erro{background:var(--danger-soft);color:var(--danger)}
    .ag-feed-st.vazio{background:var(--muted-bg);color:var(--ink2)}
    .ag-feeds-ro{margin-top:10px;font-size:12.5px;color:var(--ink2)}

    /* ---------- Tema escuro (paleta azul-ardósia Central Quinze) ---------- */
    :root[data-theme="dark"] .ag-dock{box-shadow:0 8px 28px rgba(0,0,0,.28)}
    :root[data-theme="dark"] .ag-cal-wrap{
      box-shadow:0 14px 38px rgba(0,0,0,.34);
      --fc-page-bg-color:var(--card);
      --fc-neutral-bg-color:var(--surface);
      --fc-neutral-text-color:var(--ink2);
      --fc-border-color:rgba(148,163,184,.14);
      --fc-today-bg-color:rgba(59,130,246,.07);
      --fc-list-event-hover-bg-color:var(--surface-hover);
      --fc-more-link-bg-color:rgba(59,130,246,.18);
      --fc-more-link-text-color:#93C5FD;
      --fc-highlight-color:rgba(59,130,246,.16);
    }
    :root[data-theme="dark"] .ag-cal-wrap .fc-theme-standard th{background:var(--surface)}
    :root[data-theme="dark"] .ag-cal-wrap .fc .fc-timegrid-slot-minor{border-top-color:rgba(148,163,184,.08)}
    :root[data-theme="dark"] .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary.fc-button-active,
    :root[data-theme="dark"] .ag-cal-wrap .fc .fc-toolbar-chunk:last-child .fc-button-primary:not(:disabled):active{
      background:#2563EB;color:#fff;box-shadow:0 3px 12px rgba(37,99,235,.40)!important
    }
    :root[data-theme="dark"] .ag-cal-wrap .fc-timegrid-event,
    :root[data-theme="dark"] .ag-cal-wrap .fc-daygrid-event{
      background:var(--ev-bg-dk,rgba(59,130,246,.20))!important;
      border-color:var(--ev-bd-dk,rgba(96,165,250,.36))!important;
    }
    :root[data-theme="dark"] .ag-ev-tg-time,
    :root[data-theme="dark"] .ag-ev-tg-vid,
    :root[data-theme="dark"] .ag-ev-mo-time{color:var(--ev-txt-dk,#93C5FD)}
    :root[data-theme="dark"] .ag-cal-wrap .fc-theme-standard .fc-popover{background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,.45)}
    :root[data-theme="dark"] .ag-cal-wrap .fc-theme-standard .fc-popover-header{background:var(--surface);color:var(--ink);border-radius:12px 12px 0 0}
    :root[data-theme="dark"] .ag-det-cta-url,
    :root[data-theme="dark"] .ag-pick-chip.is-on,
    :root[data-theme="dark"] .ag-ev-li-online{color:#93C5FD}

    /* ---------- Responsividade ---------- */
    @media (max-width:980px){
      .ag-filters{grid-template-columns:1fr 1fr}
      .ag-search-wrap{grid-column:1/-1}
    }
    @media (max-width:640px){
      .ag-filters{grid-template-columns:1fr}
      .ag-cal-wrap{padding:12px;border-radius:14px}
      .ag-cal-wrap .fc .fc-header-toolbar{flex-direction:column;align-items:stretch}
      .ag-cal-wrap .fc .fc-toolbar-chunk{justify-content:center}
      .ag-feed-pill{margin-left:0}
    }
  `;
  document.head.appendChild(st);
})();
