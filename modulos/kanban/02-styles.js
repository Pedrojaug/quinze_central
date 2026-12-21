// Tarefas > Kanban (Tasks #9 e #10) — 02-styles.js: estilos das visões Planejamentos, Kanban (Etapas) e Pauta Designers.
function kbInjetarEstilos() {
  if (document.getElementById("kb-styles")) return;
  const st = document.createElement("style");
  st.id = "kb-styles";
  st.textContent = `
    main.wrap:has(#tab-kanban:not([hidden])){max-width:min(1680px,100%);padding-inline:clamp(14px,2vw,28px)}
    .kb-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px}
    .kb-head h2{margin:0;font:700 20px/1.2 var(--display)}
    .kb-sub{font-size:12.5px;color:var(--ink2)}
    .kb-meta-pill{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:12.5px;color:var(--ink)}
    .kb-meta-pill b{color:var(--blue);font-variant-numeric:tabular-nums}
    .kb-views{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:12px;border-bottom:1px solid var(--line);padding-bottom:8px}
    .kb-view-btn{display:inline-flex;align-items:center;gap:7px;padding:7px 13px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--ink2);font:600 13px/1.2 var(--font,inherit);cursor:pointer;transition:background .15s,color .15s,border-color .15s}
    .kb-view-btn:hover{background:var(--surface);color:var(--ink)}
    .kb-view-btn.ativo{background:var(--card);color:var(--blue);border-color:var(--line);box-shadow:0 1px 3px rgba(15,23,42,.06)}
    .kb-view-cnt{font-size:11px;font-weight:700;padding:1px 6px;border-radius:999px;background:var(--surface);color:var(--ink2);font-variant-numeric:tabular-nums}
    .kb-view-btn.ativo .kb-view-cnt{background:var(--blue-soft);color:var(--blue)}
    .kb-fbar{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:14px}
    .kb-board{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;align-items:start;overflow-x:visible;padding-bottom:8px}
    @media (max-width:1079px){
      .kb-board{grid-template-columns:repeat(6,minmax(235px,1fr));overflow-x:auto;scrollbar-width:thin}
    }
    .kb-col{background:var(--surface);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;min-width:0;min-height:420px;transition:border-color .15s,background .15s}
    .kb-col.drag-over{border-color:var(--blue);background:var(--blue-soft)}
    .kb-col-h{display:flex;align-items:flex-start;justify-content:space-between;gap:6px;padding:9px 10px;border-bottom:1px solid var(--line);border-top:3px solid var(--line);border-radius:11px 11px 0 0;background:var(--card)}
    .kb-col[data-col="a_fazer"] .kb-col-h{border-top-color:#64748b}
    .kb-col[data-col="elaborando"] .kb-col-h{border-top-color:#f59e0b}
    .kb-col[data-col="direcao_arte"] .kb-col-h{border-top-color:#8b5cf6}
    .kb-col[data-col="aprovacao_interna"] .kb-col-h{border-top-color:#0ea5e9}
    .kb-col[data-col="aprovacao_cliente"] .kb-col-h{border-top-color:#2563eb}
    .kb-col[data-col="aprovado_cliente"] .kb-col-h{border-top-color:#16a34a}
    .kb-col-h b{font-size:12.5px;font-weight:700;line-height:1.25;display:block}
    .kb-col-cnt{font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:var(--surface);border:1px solid var(--line);color:var(--ink2);font-variant-numeric:tabular-nums;flex-shrink:0}
    .kb-col-auto{font-size:10.5px;color:var(--ink2);font-weight:500;line-height:1.2;margin-top:2px}
    .kb-col-body{padding:7px;display:flex;flex-direction:column;gap:7px;flex:1;max-height:calc(100vh - 260px);overflow-y:auto;scrollbar-width:thin}
    .kb-card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 10px;cursor:pointer;display:flex;flex-direction:column;gap:6px;min-width:0;transition:transform .12s,box-shadow .12s,border-color .12s}
    .kb-card:hover{border-color:var(--blue);box-shadow:0 4px 12px rgba(15,23,42,.08);transform:translateY(-1px)}
    .kb-card.dragging{opacity:.45}
    .kb-card.com-recusa{border-left:3px solid var(--danger)}
    .kb-card-top{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
    .kb-cli-pill{display:inline-flex;align-items:center;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;padding:2px 8px;border-radius:6px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.4}
    .kb-midia{font-size:10.5px;font-weight:600;padding:2px 6px;border-radius:999px;white-space:nowrap}
    .kb-midia.online{background:rgba(6,96,255,.1);color:var(--blue)}
    .kb-midia.offline{background:rgba(139,92,246,.14);color:#7c3aed}
    .kb-card-tit{font-size:12.5px;font-weight:700;line-height:1.3;color:var(--ink);word-break:break-word}
    .kb-card-badges{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
    .kb-prio-pill{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:6px;white-space:nowrap}
    .kb-alt-chip{display:inline-flex;align-items:center;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(139,92,246,.14);color:#7c3aed;white-space:nowrap}
    .kb-alt-chip.ativa{background:rgba(220,38,38,.12);color:var(--danger)}
    .kb-tag-chip{display:inline-flex;align-items:center;font-size:10.5px;font-weight:700;padding:2px 6px;border-radius:999px;white-space:nowrap}
    .kb-tag-chip.da{background:rgba(219,39,119,.13);color:#be185d}
    .kb-tag-chip.da-ok{background:rgba(124,58,237,.15);color:#7c3aed;border:1px solid rgba(124,58,237,.28)}
    .kb-tag-chip.sm{background:rgba(239,68,68,.11);color:#dc2626}
    .kb-prazo-pill{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;padding:2px 7px;border-radius:6px;background:var(--surface);border:1px solid var(--line);color:var(--ink2);white-space:nowrap}
    .kb-prazo-pill.atrasado{background:rgba(220,38,38,.09);border-color:rgba(220,38,38,.28);color:var(--danger)}
    .kb-prazo-pill.hoje{background:rgba(245,158,11,.13);border-color:rgba(245,158,11,.35);color:#b45309}
    .kb-status-pill{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.02em;padding:3px 8px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);width:fit-content}
    .kb-status-pill.alteracao{background:rgba(220,38,38,.12);border-color:rgba(220,38,38,.35);color:var(--danger)}
    .kb-status-pill.andamento{background:rgba(37,99,235,.14);border-color:rgba(37,99,235,.35);color:#2563eb}
    .kb-status-pill.revisao{background:rgba(124,58,237,.14);border-color:rgba(124,58,237,.35);color:#7c3aed}
    .kb-status-pill.da{background:rgba(139,92,246,.12);border-color:rgba(139,92,246,.3);color:#7c3aed}
    .kb-status-pill.aprov{background:rgba(14,165,233,.12);border-color:rgba(14,165,233,.3);color:#0369a1}
    .kb-status-pill.ok{background:rgba(22,163,74,.12);border-color:rgba(22,163,74,.3);color:#15803d}
    .kb-card-meta{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11px;color:var(--ink2);flex-wrap:wrap}
    .kb-avs{display:flex;align-items:center;gap:4px}
    .kb-av{width:22px;height:22px;border-radius:50%;background:var(--blue);color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}
    .kb-av img{width:100%;height:100%;object-fit:cover;display:block}
    .kb-recusa-box{font-size:11.5px;line-height:1.35;padding:6px 8px;border-radius:7px;background:rgba(220,38,38,.09);color:var(--danger);border:1px solid rgba(220,38,38,.25)}
    .kb-falta{font-size:11px;color:#b45309;background:var(--amber-soft);padding:4px 7px;border-radius:6px}
    .kb-card-acts{display:flex;gap:5px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--line2)}
    .kb-card-acts .btn{font-size:11.5px;padding:3px 8px;min-height:0}
    .kb-vazio-col{font-size:12px;color:var(--ink2);text-align:center;padding:18px 8px;opacity:.75}

    /* Visão Planejamentos (Lista hierárquica) */
    .kb-plan-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px}
    .kb-plan-wrap{display:flex;flex-direction:column;gap:14px}
    .kb-plan-group{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
    .kb-plan-group-h{display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--surface);border-bottom:1px solid var(--line);font-weight:700;font-size:13.5px}
    .kb-plan-cols-h{display:grid;grid-template-columns:minmax(300px,1fr) 195px 145px 135px;gap:10px;padding:7px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink2);border-bottom:1px solid var(--line2);background:var(--card)}
    .kb-plan-row{display:grid;grid-template-columns:minmax(300px,1fr) 195px 145px 135px;gap:10px;align-items:center;padding:12px 14px;border-bottom:1px solid var(--line2);background:var(--card);transition:background .12s}
    .kb-plan-row:hover{background:var(--surface)}
    .kb-plan-row .kb-cli-pill{font-size:12px;padding:4px 10px;border-radius:7px}
    .kb-plan-main{display:flex;align-items:center;gap:9px;min-width:0;cursor:pointer;flex-wrap:wrap}
    .kb-plan-toggle{width:26px;height:26px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);display:inline-flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;cursor:pointer}
    .kb-plan-tit{font-weight:700;font-size:13.5px;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kb-plan-custom{font-size:12px;color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:220px}
    .kb-mes-badge{display:inline-flex;align-items:center;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;padding:3px 9px;border-radius:999px;background:var(--surface);border:1px solid var(--line);color:var(--ink2);flex-shrink:0}
    .kb-plan-subcnt{font-size:12.5px;font-weight:600;color:var(--ink2);display:inline-flex;align-items:center;gap:3px;flex-shrink:0;font-variant-numeric:tabular-nums}
    .kb-plan-quick{display:inline-flex;align-items:center;gap:5px;margin-left:3px;flex-shrink:0}
    .kb-plan-ico-btn{width:28px;height:28px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:15px;font-weight:700;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0;transition:border-color .12s,background .12s,color .12s}
    .kb-plan-ico-btn:hover{border-color:var(--blue);background:var(--blue-soft);color:var(--blue)}
    .kb-plan-acts{display:flex;align-items:center;justify-content:flex-end;gap:5px}
    .kb-plan-acts .btn{font-size:11.5px;padding:4px 8px;min-height:0}
    .kb-plan-subrow{display:grid;grid-template-columns:minmax(300px,1fr) 195px 145px 135px;gap:10px;align-items:center;padding:8px 14px 8px 42px;border-bottom:1px solid var(--line2);background:var(--card);cursor:pointer;transition:background .12s}
    .kb-plan-subrow:hover{background:var(--blue-soft)}
    .kb-sub-main{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}
    .kb-sub-dot{width:9px;height:9px;border-radius:50%;flex-shrink:0;background:#94a3b8}
    .kb-sub-dot.ok{background:#16a34a}
    .kb-sub-dot.revisao{background:#7c3aed}
    .kb-sub-dot.alteracao{background:var(--danger)}
    .kb-sub-dot.andamento{background:#2563eb}
    .kb-sub-tit{font-size:13px;font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:440px}
    .kb-prog-col{display:flex;flex-direction:column;gap:2px;min-width:0}
    .kb-prog-meta{font-size:11px;color:var(--ink2);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .kb-prog-wrap{display:flex;align-items:center;gap:8px;min-width:0}
    .kb-prog-bar{flex:1;height:7px;border-radius:999px;background:var(--line);overflow:hidden;min-width:64px}
    .kb-prog-fill{height:100%;border-radius:999px;background:var(--blue);transition:width .2s}
    .kb-prog-fill.ok{background:#16a34a}
    .kb-prog-pct{font-size:12px;font-weight:700;color:var(--ink2);width:36px;text-align:right;font-variant-numeric:tabular-nums}
    .kb-plan-add-row{padding:7px 14px 8px 42px;border-bottom:1px solid var(--line2);background:var(--surface)}
    .kb-plan-add-btn{background:transparent;border:1px dashed var(--line);color:var(--ink2);font-size:12px;font-weight:600;padding:5px 10px;border-radius:7px;cursor:pointer}
    .kb-plan-add-btn:hover{border-color:var(--blue);color:var(--blue);background:var(--card)}
    @media (max-width:960px){
      .kb-plan-cols-h{display:none}
      .kb-plan-row,.kb-plan-subrow{grid-template-columns:1fr;gap:6px;padding-left:14px}
      .kb-plan-subrow{padding-left:24px}
      .kb-plan-acts{justify-content:flex-start}
    }

    /* Visão Pauta Designers */
    .kb-da-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .kb-da-pill{padding:5px 11px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink2);font-size:12px;font-weight:600;cursor:pointer}
    .kb-da-pill.ativo{background:var(--blue-soft);border-color:var(--blue);color:var(--blue)}
    .kb-da-board{display:flex;gap:12px;align-items:flex-start;overflow-x:auto;padding-bottom:10px;scrollbar-width:thin}
    .kb-da-col{flex:0 0 286px;background:var(--surface);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;min-height:420px;transition:border-color .15s,background .15s}
    .kb-da-col.drag-over{border-color:var(--blue);background:var(--blue-soft)}
    .kb-da-col-h{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--card);border-radius:11px 11px 0 0}
    .kb-da-name-pill{font-size:12px;font-weight:700;padding:3px 9px;border-radius:7px;background:var(--surface);border:1px solid var(--line);color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kb-da-sub-icon{color:var(--ink2);font-size:12px;margin-right:3px}

    /* Visão Design (Por Status) */
    .kb-des-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .kb-des-wrap{display:flex;flex-direction:column;gap:14px}
    .kb-des-grp{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
    .kb-des-grp-h{display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--surface);border-bottom:1px solid var(--line);cursor:pointer;user-select:none}
    .kb-des-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:7px;font-size:11px;font-weight:800;letter-spacing:.03em;color:#fff;white-space:nowrap}
    .kb-des-pill.para_fazer{background:#64748b}
    .kb-des-pill.em_andamento{background:#2563eb}
    .kb-des-pill.para_alteracao{background:#dc2626}
    .kb-des-pill.em_revisao{background:#7c3aed}
    .kb-des-cols-h{display:grid;grid-template-columns:minmax(260px,1fr) 150px 140px 125px 220px;gap:10px;padding:7px 14px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--ink2);border-bottom:1px solid var(--line2);background:var(--card)}
    .kb-des-row{display:grid;grid-template-columns:minmax(260px,1fr) 150px 140px 125px 220px;gap:10px;align-items:center;padding:9px 14px;border-bottom:1px solid var(--line2);background:var(--card);cursor:pointer;transition:background .12s}
    .kb-des-row:last-child{border-bottom:none}
    .kb-des-row:hover{background:var(--blue-soft)}
    .kb-des-main{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}
    .kb-des-ico{font-size:13px;font-weight:800;flex-shrink:0}
    .kb-des-acts{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}
    .kb-des-acts .btn{font-size:11.5px;padding:4px 8px;min-height:0}
    .kb-des-sel{font-size:11.5px;font-weight:700;padding:4px 7px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink);cursor:pointer;max-width:136px}
    .kb-modal-sd-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .kb-sd-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink2);font-size:12px;font-weight:700;cursor:pointer;transition:all .14s}
    .kb-sd-btn:hover{border-color:var(--blue);color:var(--ink)}
    .kb-sd-btn.ativo.para_fazer{background:#64748b;border-color:#64748b;color:#fff}
    .kb-sd-btn.ativo.em_andamento{background:#2563eb;border-color:#2563eb;color:#fff}
    .kb-sd-btn.ativo.para_alteracao{background:#dc2626;border-color:#dc2626;color:#fff}
    .kb-sd-btn.ativo.em_revisao{background:#7c3aed;border-color:#7c3aed;color:#fff}
    @media (max-width:1040px){
      .kb-des-cols-h{display:none}
      .kb-des-row{grid-template-columns:1fr;gap:6px}
      .kb-des-acts{justify-content:flex-start}
    }

    /* Modais */
    .kb-dlg{width:min(880px,96vw);max-height:92vh;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--ink);padding:0;overflow:hidden}
    .kb-dlg::backdrop{background:rgba(15,23,42,.55)}
    .kb-dlg-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 18px;border-bottom:1px solid var(--line);background:var(--surface)}
    .kb-dlg-h h3{margin:0;font:700 17px/1.2 var(--display)}
    .kb-dlg-b{padding:16px 18px;overflow-y:auto;max-height:calc(92vh - 122px);display:flex;flex-direction:column;gap:14px}
    .kb-dlg-f{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid var(--line);background:var(--surface)}
    .kb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px}
    .kb-fld{display:flex;flex-direction:column;gap:4px}
    .kb-fld label{font-size:12px;font-weight:700;color:var(--ink2)}
    .kb-fld .kb-hint{font-size:11.5px;color:var(--ink2);line-height:1.35}
    .kb-fld textarea{min-height:74px;resize:vertical}
    .kb-preview-nome{padding:9px 12px;border-radius:8px;background:var(--surface);border:1px dashed var(--blue);font:700 13.5px/1.3 var(--display);color:var(--ink)}
    .kb-sec{border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--surface);display:flex;flex-direction:column;gap:10px}
    .kb-sec-h{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .kb-sec-h b{font-size:13.5px}
    .kb-pag-row{display:flex;gap:8px;align-items:flex-start}
    .kb-pag-row textarea{flex:1;min-height:58px}
    .kb-hist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;font-size:12px}
    .kb-hist li{padding:6px 9px;border-radius:7px;background:var(--card);border:1px solid var(--line2)}
    .kb-brief-sec{padding:10px 12px;border:1px solid var(--line);border-radius:9px;background:var(--surface)}
    .kb-brief-sec b{display:block;font-size:13px;margin-bottom:4px;color:var(--blue)}
    .kb-brief-sec p{margin:0;font-size:13px;white-space:pre-wrap;line-height:1.45}

    /* Visão Aprovação de Peças (integrada ao Kanban) */
    .kb-aprov-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
    .kb-aprov-tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .kb-aprov-list{display:flex;flex-direction:column;gap:14px}
    .kb-aprov-card{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
    .kb-aprov-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:12px 14px;background:var(--surface);border-bottom:1px solid var(--line)}
    .kb-aprov-head-l{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1}
    .kb-aprov-tit-row{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
    .kb-aprov-tit{font-size:14.5px;color:var(--ink)}
    .kb-aprov-meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink2);flex-wrap:wrap}
    .kb-aprov-head-r{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex-shrink:0}
    .kb-aprov-body{display:grid;grid-template-columns:minmax(260px,1.05fr) minmax(260px,1fr);gap:14px;padding:14px}
    .kb-aprov-media{display:flex;flex-direction:column;gap:8px;min-width:0}
    .kb-aprov-stage{background:var(--surface);border:1px solid var(--line);border-radius:10px;min-height:220px;max-height:420px;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:6px}
    .kb-aprov-img{max-width:100%;max-height:400px;object-fit:contain;border-radius:6px;cursor:zoom-in;display:block}
    .kb-aprov-file-box{display:flex;flex-direction:column;align-items:center;gap:4px;padding:24px;color:var(--ink);text-decoration:none;text-align:center}
    .kb-aprov-stage-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .kb-aprov-nav{display:inline-flex;align-items:center;gap:6px}
    .kb-aprov-vid video{width:100%;max-height:360px;border-radius:8px;background:#000}
    .kb-aprov-drive iframe{width:100%;height:340px;border:1px solid var(--line);border-radius:8px;background:var(--surface)}
    .kb-aprov-info{display:flex;flex-direction:column;gap:10px;min-width:0}
    .kb-aprov-dec{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--surface);display:flex;flex-direction:column;gap:8px}
    .kb-aprov-ta{width:100%;min-height:62px;resize:vertical}
    .kb-aprov-stamps{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .kb-aprov-com-row{display:flex;gap:6px;align-items:center}
    .kb-aprov-com-inp{flex:1;min-width:0}
    .kb-aprov-lb{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.82);display:flex;align-items:center;justify-content:center;padding:20px}
    .kb-aprov-lb-box{background:var(--card);border:1px solid var(--line);border-radius:12px;max-width:94vw;max-height:92vh;display:flex;flex-direction:column;overflow:hidden}
    .kb-aprov-lb-h{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--surface)}
    .kb-aprov-lb-box img{max-width:90vw;max-height:80vh;object-fit:contain;display:block;background:#0b1120}
    .kb-com-lista{display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto}
    .kb-com{border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:var(--card);display:flex;flex-direction:column;gap:6px}
    .kb-com-h{display:flex;align-items:center;gap:8px}
    .kb-com-h .btn{margin-left:auto}
    .kb-com-tx{font-size:13px;color:var(--ink);overflow-wrap:anywhere}
    .kb-com-tx a{color:var(--blue)}
    .kb-com-drive{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--blue);border-radius:8px;text-decoration:none;color:var(--ink);background:var(--surface)}
    .kb-com-drive-ic{font-size:20px}
    .kb-com-drive-tx{display:flex;flex-direction:column;min-width:0}
    .kb-com-drive-tx small{color:var(--ink2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kb-com-sug{position:absolute;left:0;right:0;bottom:100%;z-index:5;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden}
    .kb-com-sug[hidden]{display:none}
    .kb-com-sug-it{text-align:left;background:none;border:0;color:var(--ink);padding:8px 12px;cursor:pointer;font:inherit}
    .kb-com-sug-it:hover{background:var(--surface)}
    #kbComTexto{width:100%;min-height:62px;resize:vertical}
    @media (max-width:900px){
      .kb-aprov-body{grid-template-columns:1fr}
    }
  `;
  document.head.appendChild(st);
}
