// Estilos do módulo Meu to-do (tela limpa, captura rápida, gaveta lateral de criação/edição, anexos e lightbox).
if (!document.getElementById("qzTarCss")) {
  const st = document.createElement("style");
  st.id = "qzTarCss";
  st.textContent = `
    .tr-h{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:14px}
    .tr-h h2{margin:0;line-height:1.15}.tr-h .sp{flex:1}
    .tr-sub{font-size:12.5px;color:var(--ink2)}
    .tr-btn-nova{display:inline-flex;align-items:center;gap:7px;padding:10px 18px;font-weight:700;font-size:14px;border-radius:10px;box-shadow:0 4px 12px rgba(6,96,255,.22)}
    .tr-quick{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--card);border:1.5px solid var(--line);border-radius:12px;padding:6px 8px 6px 14px;margin-bottom:12px;transition:border-color .15s,box-shadow .15s}
    .tr-quick:focus-within{border-color:var(--blue);box-shadow:0 0 0 3px var(--blue-soft)}
    .tr-quick.is-priv{border-color:rgba(139,92,246,.45)}
    .tr-quick.is-priv:focus-within{border-color:var(--purple);box-shadow:0 0 0 3px var(--purple-soft)}
    .tr-quick-ico{color:var(--blue);font-weight:700;font-size:18px;line-height:1;user-select:none}
    .tr-quick.is-priv .tr-quick-ico{color:var(--purple)}
    .tr-quick input[data-q="titulo"]{flex:1;min-width:160px;border:0!important;background:transparent!important;box-shadow:none!important;padding:6px 4px!important;min-height:34px!important;font-size:14.5px}
    .tr-quick-acts{display:flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap}
    .tr-quick-priv{display:inline-flex;align-items:center;gap:7px;padding:5px 10px;border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:12.5px;font-weight:600;cursor:pointer;user-select:none;white-space:nowrap;transition:all .15s}
    .tr-quick-priv:hover{border-color:rgba(139,92,246,.45);color:var(--ink)}
    .tr-quick-priv input{position:absolute;opacity:0;width:1px;height:1px;pointer-events:none}
    .tr-sw{position:relative;width:30px;height:17px;border-radius:999px;background:var(--line-strong,var(--line));transition:background .16s;flex-shrink:0}
    .tr-sw::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.22);transition:transform .16s}
    .tr-quick-priv:has(input:checked){background:var(--purple-soft);border-color:rgba(139,92,246,.5);color:var(--purple)}
    .tr-quick-priv:has(input:checked) .tr-sw{background:var(--purple)}
    .tr-quick-priv:has(input:checked) .tr-sw::after{transform:translateX(13px)}
    .tr-quick-priv:has(input:focus-visible){outline:2px solid var(--purple);outline-offset:2px}
    .tr-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
    .tr-toolbar .sp{flex:1}
    .tr-search{min-width:180px;flex:1;max-width:290px;min-height:36px!important;padding:6px 11px!important;font-size:13.5px!important;border-radius:9px!important}
    .tr-filter-sel{min-height:36px!important;padding:5px 10px!important;font-size:13px!important;border-radius:9px!important;max-width:190px}
    .tr-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--card)}
    .tr-seg button{border:0;background:transparent;padding:7px 13px;font:inherit;font-size:13px;font-weight:500;cursor:pointer;color:var(--ink2);transition:background .12s,color .12s}
    .tr-seg button:hover{color:var(--ink)}
    .tr-seg button[aria-pressed="true"]{background:var(--blue);color:#fff;font-weight:600}
    .tr-card{background:var(--card);border:1px solid var(--line);border-radius:13px;padding:12px 14px;margin-bottom:12px}
    .tr-list{display:flex;flex-direction:column}
    .tr-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:12px;align-items:flex-start;padding:12px 6px;border-top:1px solid var(--line2);transition:background .12s}
    .tr-row:first-child{border-top:0}
    .tr-row:hover{background:rgba(148,163,184,.05)}
    .tr-row.feita .tt{text-decoration:line-through;color:var(--ink2)}
    .tr-row.atrasada{background:var(--danger-soft);border-radius:8px;padding-left:10px;padding-right:10px;margin:2px 0}
    .tr-row.privada:not(.feita){border-left:3.5px dashed var(--ink2);padding-left:10px;background:rgba(100,116,139,.05);border-radius:0 8px 8px 0}
    .tr-row.urgente:not(.feita){border-left:3.5px solid var(--purple);padding-left:10px;background:rgba(139,92,246,.07);border-radius:0 8px 8px 0}
    .tr-chk{width:22px;height:22px;margin-top:2px;border-radius:50%;border:2px solid var(--line-strong);background:var(--input-bg);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:13px;color:#fff;padding:0;transition:all .14s}
    .tr-row.feita .tr-chk{background:var(--ok);border-color:var(--ok)}
    .tr-chk:hover{border-color:var(--blue);transform:scale(1.06)}
    .tr-row .tt{font-weight:600;font-size:15px;color:var(--ink);line-height:1.35;word-break:break-word}
    .tr-meta{font-size:12.5px;color:var(--ink2);display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:4px}
    .tr-prazo-btn{border:1px solid transparent;background:transparent;color:var(--ink2);font:inherit;font-size:12.5px;padding:1px 6px;margin:-1px -6px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
    .tr-prazo-btn:hover{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue)}
    .tr-desc{margin-top:6px;font-size:13.5px;color:var(--ink);line-height:1.45;white-space:pre-wrap;word-break:break-word}
    .tr-obs-box{margin-top:6px;padding:7px 10px;border-radius:8px;background:var(--surface);border:1px solid var(--line2);border-left:3px solid var(--blue-bd,var(--blue));font-size:12.5px;color:var(--ink2);white-space:pre-wrap;word-break:break-word}
    .tr-obs-box b{color:var(--ink);font-weight:600;margin-right:4px}
    .tr-midia-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}
    .tr-thumb-btn{position:relative;width:74px;height:56px;padding:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--surface);cursor:pointer;flex-shrink:0;transition:transform .14s,border-color .14s,box-shadow .14s}
    .tr-thumb-btn:hover{transform:translateY(-1px);border-color:var(--blue);box-shadow:0 4px 10px rgba(15,23,42,.12)}
    .tr-thumb-btn img{width:100%;height:100%;object-fit:cover;display:block}
    .tr-chip-anx,.tr-chip-link{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:12px;font-weight:500;text-decoration:none;max-width:240px;transition:border-color .12s,background .12s}
    .tr-chip-anx:hover,.tr-chip-link:hover{border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk)}
    .tr-chip-anx span,.tr-chip-link span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tr-tag{font-size:11.5px;padding:1px 8px;border-radius:20px;font-weight:600;white-space:nowrap}
    .tr-tag.atr{background:var(--danger-soft);color:var(--danger)}
    .tr-tag.urgente{background:var(--purple-soft);color:var(--purple);border:1px solid rgba(139,92,246,.32)}
    .tr-tag.alta{background:var(--amber-soft);color:var(--amber)}
    .tr-tag.baixa{background:var(--muted-bg);color:var(--ink2)}
    .tr-tag.priv{background:var(--muted-bg);color:var(--ink2);border:1px solid var(--line)}
    .tr-tag.rep{background:var(--blue-soft);color:var(--blue-dk)}
    .tr-tag.dono{background:var(--purple-soft);color:var(--purple)}
    .tr-tag.auto{background:var(--green-soft);color:var(--green)}
    .tr-tag.rep-pend{background:var(--amber-soft);color:var(--amber);border:1px solid var(--amber-bd)}
    .tr-tag.rep-rec{background:var(--danger-soft);color:var(--danger);border:1px solid var(--danger-bd,rgba(239,68,68,.35))}
    .tr-tag.rep-ok{background:var(--green-soft);color:var(--green)}
    .tr-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
    .tr-act .btn{padding:4px 10px;min-height:0;font-size:12.5px}

    /* Gaveta lateral (Slide-over Drawer) */
    .tr-drawer-bg{position:fixed;inset:0;z-index:1200;background:rgba(15,23,42,.48);backdrop-filter:blur(2px);display:flex;justify-content:flex-end;opacity:0;transition:opacity .18s ease}
    .tr-drawer-bg.aberto{opacity:1}
    .tr-drawer{width:min(620px,100vw);height:100%;background:var(--card);color:var(--ink);border-left:1px solid var(--line);box-shadow:-12px 0 36px rgba(15,23,42,.22);display:flex;flex-direction:column;transform:translateX(28px);transition:transform .22s cubic-bezier(.22,1,.36,1)}
    .tr-drawer-bg.aberto .tr-drawer{transform:translateX(0)}
    .tr-drawer-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 20px;border-bottom:1px solid var(--line);background:var(--card);flex-shrink:0}
    .tr-drawer-head h3{margin:0;font-size:18px;font-weight:700;letter-spacing:-.01em}
    .tr-drawer-sub{font-size:12.5px;color:var(--ink2);margin-top:2px}
    .tr-drawer-close{width:34px;height:34px;border-radius:9px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:17px;cursor:pointer;display:grid;place-items:center}
    .tr-drawer-close:hover{border-color:var(--blue);color:var(--ink);background:var(--blue-soft)}
    .tr-drawer-body{flex:1;overflow-y:auto;padding:18px 20px 24px;display:flex;flex-direction:column;gap:18px}
    .tr-drawer-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 20px;border-top:1px solid var(--line);background:var(--surface);flex-shrink:0;flex-wrap:wrap}
    .tr-drawer-foot-acts{display:flex;gap:8px;align-items:center}
    .tr-sec{display:flex;flex-direction:column;gap:12px;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}
    .tr-sec-h{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:700;color:var(--ink);letter-spacing:.01em}
    .tr-sec-h span{font-size:11.5px;font-weight:500;color:var(--ink2)}
    .tr-fld{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:600;color:var(--ink)}
    .tr-fld-opt{font-weight:400;color:var(--ink2);font-size:12px}
    .tr-fld input,.tr-fld textarea,.tr-fld select{width:100%;font-weight:400}
    .tr-fld textarea{resize:vertical;line-height:1.45}
    .tr-fld-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    @media(max-width:560px){.tr-fld-grid{grid-template-columns:1fr}}
    .tr-pri-pills{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
    .tr-pri-pill{border:1px solid var(--line);background:var(--card);color:var(--ink2);border-radius:9px;padding:7px 6px;font:600 12.5px var(--body);cursor:pointer;text-align:center;transition:all .14s}
    .tr-pri-pill:hover{border-color:var(--blue);color:var(--ink)}
    .tr-pri-pill[aria-pressed="true"]{border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk)}
    .tr-pri-pill[data-pri="alta"][aria-pressed="true"]{border-color:var(--amber-bd);background:var(--amber-soft);color:var(--amber)}
    .tr-pri-pill[data-pri="urgente"][aria-pressed="true"]{border-color:rgba(139,92,246,.5);background:var(--purple-soft);color:var(--purple)}
    .tr-atalhos-data{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:4px}
    .tr-atalho-btn{border:1px solid var(--line);background:var(--card);color:var(--ink2);font:inherit;font-size:11.5px;padding:3px 9px;border-radius:14px;cursor:pointer;transition:all .12s}
    .tr-atalho-btn:hover{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}

    /* Dropzone e miniaturas de upload */
    .tr-drop{border:2px dashed var(--line-strong,var(--line));border-radius:12px;padding:18px 14px;text-align:center;background:var(--card);cursor:pointer;transition:border-color .15s,background .15s}
    .tr-drop:hover,.tr-drop.on{border-color:var(--blue);background:var(--blue-soft)}
    .tr-drop .ico{font-size:24px;line-height:1;margin-bottom:6px}
    .tr-drop .cta{font-size:13.5px;color:var(--ink);font-weight:500}
    .tr-drop .cta u{color:var(--blue);font-weight:600}
    .tr-drop .hint{font-size:11.5px;color:var(--ink2);margin-top:4px}
    .tr-up-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:10px}
    .tr-up-card{position:relative;border:1px solid var(--line);border-radius:10px;background:var(--card);overflow:hidden;display:flex;flex-direction:column}
    .tr-up-card.erro{border-color:var(--danger)}
    .tr-up-prev{height:82px;background:var(--muted-bg);display:grid;place-items:center;overflow:hidden;position:relative}
    .tr-up-prev img{width:100%;height:100%;object-fit:cover;display:block}
    .tr-up-prev .doc-ico{font-size:28px}
    .tr-up-info{padding:6px 8px;font-size:11.5px;line-height:1.25}
    .tr-up-nome{font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tr-up-st{color:var(--ink2);margin-top:2px;font-size:11px}
    .tr-up-card.erro .tr-up-st{color:var(--danger)}
    .tr-up-bar{height:3px;background:var(--line2);overflow:hidden}
    .tr-up-bar i{display:block;height:100%;background:var(--blue);transition:width .15s}
    .tr-up-rm{position:absolute;top:5px;right:5px;width:22px;height:22px;border-radius:50%;border:0;background:rgba(15,23,42,.72);color:#fff;font-size:12px;cursor:pointer;display:grid;place-items:center;line-height:1}
    .tr-up-rm:hover{background:var(--danger)}
    .tr-up-retry{margin-top:4px;border:0;background:var(--blue-soft);color:var(--blue-dk);border-radius:6px;padding:2px 7px;font-size:11px;font-weight:600;cursor:pointer}

    /* Links no painel */
    .tr-link-add{display:flex;gap:6px;flex-wrap:wrap}
    .tr-link-add input[data-lnk="url"]{flex:2;min-width:180px}
    .tr-link-add input[data-lnk="rotulo"]{flex:1;min-width:120px}
    .tr-links-list{display:flex;flex-direction:column;gap:6px}
    .tr-link-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--card);font-size:12.5px}
    .tr-link-item a{color:var(--blue-dk);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
    .tr-link-item a:hover{text-decoration:underline}

    /* Privacidade */
    .tr-priv-card{display:flex;align-items:flex-start;gap:10px;padding:11px 13px;border-radius:10px;border:1.5px solid var(--line);background:var(--card);cursor:pointer;user-select:none;transition:all .14s}
    .tr-priv-card:has(input:checked){background:var(--purple-soft);border-color:rgba(139,92,246,.48)}
    .tr-priv-card input{margin:3px 0 0;width:16px;height:16px;min-height:0;accent-color:var(--purple);cursor:pointer;flex-shrink:0}
    .tr-priv-card b{display:block;font-size:13.5px;color:var(--ink)}
    .tr-priv-card span{display:block;font-size:12px;color:var(--ink2);font-weight:400;margin-top:1px}

    /* Lightbox */
    .tr-lb{border:0;padding:0;background:transparent;max-width:94vw;max-height:92vh;overflow:visible}
    .tr-lb::backdrop{background:rgba(11,17,32,.78);backdrop-filter:blur(3px)}
    .tr-lb-box{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;max-width:92vw;max-height:90vh;box-shadow:0 24px 60px rgba(0,0,0,.45)}
    .tr-lb-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid var(--line);flex-wrap:wrap}
    .tr-lb-title{display:flex;align-items:center;gap:8px;font-size:14px;min-width:0}
    .tr-lb-title b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46vw}
    .tr-lb-title span{font-size:12px;color:var(--ink2)}
    .tr-lb-acts{display:flex;gap:6px;align-items:center}
    .tr-lb-body{padding:12px;background:var(--paper);display:grid;place-items:center;overflow:auto}
    .tr-lb-body img{max-width:86vw;max-height:76vh;border-radius:8px;object-fit:contain;display:block}

    /* Repasses e Relatório 20h */
    .tr-rep-box{background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:12px;padding:12px 14px;margin-bottom:12px;display:flex;flex-direction:column;gap:8px}
    .tr-rep-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:700;color:var(--amber)}
    .tr-rep-item{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
    .tr-rep-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .tr-rep-info{flex:1;min-width:220px}
    .tr-rep-acts{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    .tr-rep-motivo-form{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--line2)}
    .tr-rep-motivo-form input{flex:1;min-width:200px;min-height:34px;padding:5px 10px;font-size:13px}
    .tr-rep-note{margin-top:5px;font-size:12px;color:var(--danger);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .tr-rep-hint{font-size:12px;color:var(--amber);background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:8px;padding:8px 10px}
    .tr-link-btn{background:none;border:0;padding:0;color:var(--blue-dk);font:600 12px var(--body);cursor:pointer}
    .tr-link-btn:hover{text-decoration:underline}
    .tr-vazio{padding:28px 18px;text-align:center;color:var(--ink2);font-size:14px}
    .tr-pre{white-space:pre-wrap;font:13.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--green-soft);border:1px solid var(--green-bd);border-radius:10px;padding:12px 14px;margin:0 0 10px}
    .tr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
    .tr-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink2)}
    .tr-dias{display:flex;gap:6px;flex-wrap:wrap}.tr-dias label{flex-direction:row;align-items:center;gap:4px;font-size:13px;color:var(--ink)}
    .tr-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
    .tr-tbl th{font-size:12px;color:var(--ink2);font-weight:600;text-align:left;padding:7px;border-bottom:1px solid var(--line)}
    .tr-tbl td{padding:7px;border-bottom:1px solid var(--line2);vertical-align:top}
    .tr-st{font-size:12px;padding:2px 8px;border-radius:20px;font-weight:600}
    .tr-st.enviado{background:var(--green-soft);color:var(--green)}
    .tr-st.falha{background:var(--danger-soft);color:var(--danger)}
    .tr-st.parcial,.tr-st.enviando{background:var(--amber-soft);color:var(--amber)}
  `;
  document.head.appendChild(st);
}
