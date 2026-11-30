// Estilos do módulo Agenda (suporte completo a tema claro e escuro)
(function injectAgendaStyles() {
  if (document.getElementById("qzAgCss")) return;
  const st = document.createElement("style");
  st.id = "qzAgCss";
  st.textContent = `
    .ag-head{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px}
    .ag-head h2{margin:0;font-family:var(--display)}
    .ag-head .ag-sub{font-size:13px;color:var(--ink2);margin-top:2px}
    .ag-head-acts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-left:auto}

    .ag-filters{display:grid;grid-template-columns:minmax(180px,1.5fr) auto repeat(3,minmax(145px,1fr)) auto;gap:8px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:10px}
    .ag-filters input,.ag-filters select{min-height:38px;font-size:13.5px}
    .ag-meus-btn{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 13px;border-radius:9px;border:1px solid var(--line);background:var(--input-bg);color:var(--ink);font:600 13.5px var(--body);cursor:pointer;white-space:nowrap;transition:all .15s}
    .ag-meus-btn:hover{border-color:var(--blue);color:var(--blue-dk)}
    .ag-meus-btn[aria-pressed="true"]{background:var(--blue);border-color:var(--blue);color:#fff}

    .ag-cats{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px}
    .ag-cat-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:4px 11px 4px 8px;font:500 12.5px var(--body);cursor:pointer;transition:all .14s}
    .ag-cat-pill:hover{border-color:var(--blue);background:var(--surface-hover)}
    .ag-cat-pill[aria-pressed="true"]{border-color:var(--ink);background:var(--surface-2);font-weight:700}
    .ag-cat-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
    .ag-cat-sep{width:1px;height:18px;background:var(--line);margin:0 4px}
    .ag-feed-pill{font-size:12px;color:var(--ink2);display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px dashed var(--line)}

    .ag-cal-wrap{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px;min-height:460px}
    .ag-cal-wrap .fc{font-family:var(--body);font-size:13px}
    .ag-cal-wrap .fc .fc-toolbar-title{font:700 18px var(--display);text-transform:capitalize}
    .ag-cal-wrap .fc .fc-button-primary{background:var(--input-bg);border-color:var(--line);color:var(--ink);font-weight:600;text-transform:none}
    .ag-cal-wrap .fc .fc-button-primary:hover{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue-dk)}
    .ag-cal-wrap .fc .fc-button-primary:not(:disabled).fc-button-active,
    .ag-cal-wrap .fc .fc-button-primary:not(:disabled):active{background:var(--blue);border-color:var(--blue);color:#fff}
    .ag-cal-wrap .fc .fc-timegrid-slot{height:2em}
    .ag-cal-wrap .fc-day-sat,.ag-cal-wrap .fc-day-sun{background:rgba(148,163,184,.06)}
    .ag-cal-wrap .fc-event{cursor:pointer;border-radius:6px;padding:1px 3px;font-weight:500;box-shadow:0 1px 2px rgba(15,23,42,.12)}
    .ag-cal-wrap .fc-daygrid-event{white-space:normal}
    .ag-cal-wrap .fc-list-event{cursor:pointer}
    .ag-note{margin:10px 2px 0;font-size:12.5px;color:var(--ink2)}

    dialog.ag-dlg{max-width:600px;width:min(600px,95vw);padding:0;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);box-shadow:0 24px 60px rgba(15,23,42,.24)}
    dialog.ag-dlg::backdrop{background:rgba(15,23,42,.48);backdrop-filter:blur(2px)}
    dialog.ag-dlg-detalhe{max-width:540px}

    .ag-det-bar{height:6px;width:100%;border-radius:16px 16px 0 0}
    .ag-det-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 12px;border-bottom:1px solid var(--line2)}
    .ag-det-head h3{margin:6px 0 0;font:700 20px/1.25 var(--display);color:var(--ink)}
    .ag-det-close{border:1px solid var(--line);background:var(--surface);color:var(--ink2);width:34px;height:34px;border-radius:9px;cursor:pointer;font-size:18px;display:grid;place-items:center;flex-shrink:0}
    .ag-det-close:hover{background:var(--surface-hover);color:var(--ink)}
    .ag-det-badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;color:#fff}
    .ag-det-body{padding:16px 20px;display:flex;flex-direction:column;gap:14px}
    .ag-det-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
    .ag-det-item{background:var(--surface);border:1px solid var(--line2);border-radius:10px;padding:10px 12px}
    .ag-det-item small{display:block;font-size:11.5px;color:var(--ink2);font-weight:600;margin-bottom:3px;text-transform:uppercase;letter-spacing:.03em}
    .ag-det-item b{font-size:14px;color:var(--ink);word-break:break-word}
    .ag-det-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:var(--blue-soft);border:1px solid var(--blue-bd)}
    .ag-det-cta-url{font-size:12.5px;color:var(--blue-dk);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:260px}
    .ag-det-parts{display:flex;flex-wrap:wrap;gap:7px}
    .ag-part-chip{display:inline-flex;align-items:center;gap:7px;padding:4px 10px 4px 5px;border-radius:999px;background:var(--surface);border:1px solid var(--line);font-size:13px;font-weight:500}
    .ag-part-chip small{font-size:11px;color:var(--ink2);font-weight:400}
    .ag-av{width:24px;height:24px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font:700 10.5px var(--display);color:#fff;overflow:hidden;flex-shrink:0}
    .ag-av img{width:100%;height:100%;object-fit:cover;display:block}
    .ag-det-obs{background:var(--surface);border:1px solid var(--line2);border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
    .ag-det-auth{font-size:12px;color:var(--ink2);padding-top:4px;border-top:1px dashed var(--line2)}
    .ag-det-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 20px;background:var(--surface);border-top:1px solid var(--line2);border-radius:0 0 16px 16px}

    .ag-form-parts-search{margin-bottom:8px;min-height:34px;font-size:13px}
    .ag-form-parts-grid{display:flex;flex-wrap:wrap;gap:6px;max-height:165px;overflow-y:auto;padding:8px;background:var(--surface);border:1px solid var(--line);border-radius:10px}
    .ag-pick-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 6px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px;cursor:pointer;user-select:none;transition:all .12s}
    .ag-pick-chip:hover{border-color:var(--blue)}
    .ag-pick-chip input{margin:0;width:14px;height:14px;min-height:0;accent-color:var(--blue)}
    .ag-pick-chip.is-on{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue-dk);font-weight:600}
    .ag-conflict-box{background:var(--amber-soft);border:1px solid var(--amber-bd);color:var(--amber);border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.45}
    .ag-conflict-box b{display:block;margin-bottom:4px}
    .ag-conflict-box ul{margin:0;padding-left:18px}
    .ag-conflict-box li{margin:2px 0}
    .ag-link-acts{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}

    .ag-feeds-list{display:flex;flex-direction:column;gap:10px;max-height:360px;overflow-y:auto;padding-right:2px}
    .ag-feed-row{display:flex;flex-direction:column;gap:5px;padding:10px 12px;border:1px solid var(--line2);border-radius:10px;background:var(--surface)}
    .ag-feed-row-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .ag-feed-who{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px}
    .ag-feed-st{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px}
    .ag-feed-st.ok{background:var(--green-soft);color:var(--green)}
    .ag-feed-st.erro{background:var(--danger-soft);color:var(--danger)}
    .ag-feed-st.vazio{background:var(--muted-bg);color:var(--ink2)}
    .ag-feeds-ro{margin-top:10px;font-size:12.5px;color:var(--ink2)}

    :root[data-theme="dark"] .ag-cal-wrap{
      --fc-page-bg-color:var(--card);
      --fc-neutral-bg-color:var(--surface);
      --fc-neutral-text-color:var(--ink2);
      --fc-border-color:var(--line);
      --fc-today-bg-color:rgba(59,130,246,.14);
      --fc-list-event-hover-bg-color:var(--surface-hover);
      --fc-more-link-bg-color:var(--surface-2);
      --fc-more-link-text-color:var(--ink);
    }
    :root[data-theme="dark"] .ag-cal-wrap .fc-day-sat,
    :root[data-theme="dark"] .ag-cal-wrap .fc-day-sun{background:rgba(148,163,184,.05)}
    :root[data-theme="dark"] .ag-cal-wrap .fc .fc-button-primary:not(:disabled).fc-button-active,
    :root[data-theme="dark"] .ag-cal-wrap .fc .fc-button-primary:not(:disabled):active{background:#2563EB;border-color:#2563EB;color:#fff}
    :root[data-theme="dark"] .ag-cal-wrap .fc-theme-standard .fc-popover{background:var(--card);border-color:var(--line)}
    :root[data-theme="dark"] .ag-cal-wrap .fc-theme-standard .fc-popover-header{background:var(--surface);color:var(--ink)}
    :root[data-theme="dark"] .ag-det-cta-url{color:#93C5FD}
    :root[data-theme="dark"] .ag-pick-chip.is-on{color:#93C5FD}

    @media (max-width:980px){
      .ag-filters{grid-template-columns:1fr 1fr}
      .ag-filters input[type="search"]{grid-column:1/-1}
    }
    @media (max-width:600px){
      .ag-filters{grid-template-columns:1fr}
      .ag-cal-wrap{padding:8px}
      .ag-cal-wrap .fc .fc-toolbar{flex-direction:column;gap:8px}
    }
  `;
  document.head.appendChild(st);
})();
