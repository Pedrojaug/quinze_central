// Tarefas > Kanban (Task #9) — 02-styles.js: estilos do quadro 6 colunas, cards e modais.
function kbInjetarEstilos() {
  if (document.getElementById("kb-styles")) return;
  const st = document.createElement("style");
  st.id = "kb-styles";
  st.textContent = `
    main.wrap:has(#tab-kanban:not([hidden])){max-width:min(1680px,100%);padding-inline:clamp(14px,2vw,28px)}
    .kb-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
    .kb-head h2{margin:0;font:700 20px/1.2 var(--display)}
    .kb-sub{font-size:12.5px;color:var(--ink2)}
    .kb-meta-pill{display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);font-size:12.5px;color:var(--ink)}
    .kb-meta-pill b{color:var(--blue);font-variant-numeric:tabular-nums}
    .kb-fbar{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:14px}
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
    .kb-col-body{padding:7px;display:flex;flex-direction:column;gap:7px;flex:1;max-height:calc(100vh - 250px);overflow-y:auto;scrollbar-width:thin}
    .kb-card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:9px 10px;cursor:pointer;display:flex;flex-direction:column;gap:6px;min-width:0;transition:transform .12s,box-shadow .12s,border-color .12s}
    .kb-card:hover{border-color:var(--blue);box-shadow:0 4px 12px rgba(15,23,42,.08);transform:translateY(-1px)}
    .kb-card.dragging{opacity:.45}
    .kb-card.com-recusa{border-left:3px solid var(--danger)}
    .kb-card-top{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
    .kb-cli{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.02em;color:var(--blue);background:var(--blue-soft);padding:2px 6px;border-radius:999px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .kb-midia{font-size:10.5px;font-weight:600;padding:2px 6px;border-radius:999px;white-space:nowrap}
    .kb-midia.online{background:rgba(6,96,255,.1);color:var(--blue)}
    .kb-midia.offline{background:rgba(139,92,246,.14);color:#7c3aed}
    .kb-card-tit{font-size:12.5px;font-weight:700;line-height:1.3;color:var(--ink);word-break:break-word}
    .kb-card-meta{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11px;color:var(--ink2);flex-wrap:wrap}
    .kb-avs{display:flex;align-items:center;gap:4px}
    .kb-av{width:22px;height:22px;border-radius:50%;background:var(--blue);color:#fff;font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}
    .kb-av img{width:100%;height:100%;object-fit:cover;display:block}
    .kb-recusa-box{font-size:11.5px;line-height:1.35;padding:6px 8px;border-radius:7px;background:rgba(220,38,38,.09);color:var(--danger);border:1px solid rgba(220,38,38,.25)}
    .kb-falta{font-size:11px;color:#b45309;background:var(--amber-soft);padding:4px 7px;border-radius:6px}
    .kb-card-acts{display:flex;gap:5px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--line2)}
    .kb-card-acts .btn{font-size:11.5px;padding:3px 8px;min-height:0}
    .kb-vazio-col{font-size:12px;color:var(--ink2);text-align:center;padding:18px 8px;opacity:.75}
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
  `;
  document.head.appendChild(st);
}
