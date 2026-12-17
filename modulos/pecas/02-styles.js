  if (!document.getElementById("qzPecCss")) {
    const st = document.createElement("style"); st.id = "qzPecCss";
    st.textContent = `
      .pc-h{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:14px}.pc-h h2{margin:0}.pc-h .sp{flex:1}
      .pc-sub{font-size:12.5px;color:var(--ink2)}
      /* Barra superior unificada (Segmented Status + Busca + Filtros + Visão) */
      .pc-toolbar{display:flex;flex-direction:column;gap:10px;margin-bottom:16px}
      .pc-tb-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .pc-seg{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:var(--muted-bg);border:1px solid var(--line);max-width:100%;overflow-x:auto;scrollbar-width:none}
      .pc-seg::-webkit-scrollbar{display:none}
      .pc-seg-btn{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border:0;border-radius:7px;background:transparent;color:var(--ink2);font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s,box-shadow .15s}
      .pc-seg-btn:hover{color:var(--ink)}
      .pc-seg-btn.on{background:var(--card);color:var(--ink);box-shadow:0 1px 3px rgba(15,23,42,.1)}
      .pc-seg-cnt{font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;padding:1px 6px;border-radius:999px;background:var(--line2);color:var(--ink2)}
      .pc-seg-btn.on .pc-seg-cnt{background:var(--blue-soft);color:var(--blue-dk)}
      .pc-seg-btn[data-seg-st="pendente"].on .pc-seg-cnt{background:var(--amber-soft);color:var(--amber)}
      .pc-seg-btn[data-seg-st="aprovada"].on .pc-seg-cnt{background:var(--green-soft);color:var(--green)}
      .pc-seg-btn[data-seg-st="reprovada"].on .pc-seg-cnt{background:var(--danger-soft);color:var(--danger)}
      .pc-tb-controls{display:flex;align-items:center;gap:8px;flex:1;min-width:240px;justify-content:flex-end;flex-wrap:wrap}
      .pc-search-wrap{position:relative;flex:1 1 220px;max-width:340px;min-width:170px}
      .pc-search-wrap input{width:100%;min-height:36px;padding:6px 12px 6px 32px;font-size:13.5px;border-radius:9px;background:var(--card)}
      .pc-search-ico{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:15px;height:15px;color:var(--ink2);pointer-events:none}
      .pc-flt-btn{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:6px 12px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-weight:600;cursor:pointer;transition:border-color .15s,background .15s}
      .pc-flt-btn:hover,.pc-flt-btn.on{border-color:var(--blue);color:var(--blue-dk);background:var(--blue-soft)}
      .pc-flt-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--blue);color:#fff;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
      .pc-view-seg{display:inline-flex;padding:3px;border-radius:9px;background:var(--muted-bg);border:1px solid var(--line);gap:2px}
      .pc-view-btn{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border:0;border-radius:6px;background:transparent;color:var(--ink2);font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap}
      .pc-view-btn:hover{color:var(--ink)}
      .pc-view-btn.on{background:var(--card);color:var(--ink);box-shadow:0 1px 2px rgba(15,23,42,.1)}
      .pc-flt-drawer{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;padding:12px 14px;border-radius:11px;background:var(--card);border:1px solid var(--line);box-shadow:0 4px 14px rgba(15,23,42,.05)}
      .pc-flt-drawer label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:var(--ink2)}
      .pc-flt-drawer select,.pc-flt-drawer input{min-height:34px;padding:5px 9px;font-size:13px;border-radius:8px}
      /* Cartão Studio */
      .pc-card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px;transition:border-color .15s,box-shadow .15s}
      .pc-card.st-pendente,.pc-card.st-alteracao{border-left:3px solid var(--amber-bd)}
      .pc-card.decidida{padding:14px 18px}
      .pc-card.form{border-color:var(--blue);padding:18px 20px}
      .pc-top{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--line2)}
      .pc-top .t{flex:1;min-width:220px}
      .pc-top-title{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .pc-top-title b{font:700 16px/1.25 var(--display);color:var(--ink);letter-spacing:-.01em}
      .pc-top-meta{margin-top:5px;display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12.5px;color:var(--ink2)}
      .pc-top-acts{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
      .pc-icon-act{display:inline-flex;align-items:center;gap:4px;padding:5px 9px;min-height:0;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:12px;font-weight:600;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
      .pc-icon-act:hover{border-color:var(--blue-bd);color:var(--blue-dk);background:var(--blue-soft)}
      .pc-icon-act.del:hover{border-color:var(--danger-bd);color:var(--danger);background:var(--danger-soft)}
      .pc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
      .pc-grid label{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--ink2)}.pc-grid .full{grid-column:1/-1}
      .pc-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
      .pc-cli{display:inline-block;background:var(--blue-soft);color:var(--blue-dk);font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px}
      .pc-req{color:var(--danger);font-weight:700;margin-left:2px}
      .st{font-size:12px;padding:3px 10px;border-radius:999px;white-space:nowrap;font-weight:700}
      .st.pendente{background:var(--amber-soft);color:var(--amber)}.st.aprovada{background:var(--green-soft);color:var(--green)}
      .st.reprovada{background:var(--danger-soft);color:var(--danger)}.st.alteracao_solicitada{background:var(--blue-soft);color:var(--blue-dk)}
      /* Split Studio: Arte Protagonista + Coluna Editorial */
      .pc-split{display:grid;grid-template-columns:minmax(380px,490px) minmax(0,1fr);gap:22px;align-items:start;margin-top:14px}
      @media(max-width:920px){.pc-split{grid-template-columns:1fr;gap:16px}}
      .pc-media-pane{display:flex;flex-direction:column;gap:10px;min-width:0}
      .pc-info-pane{min-width:0;display:flex;flex-direction:column;gap:12px}
      /* Palco Limpo de Mídia e Carrossel */
      .pc-stage{display:flex;flex-direction:column;gap:8px}
      .pc-stage-canvas{position:relative;border-radius:12px;overflow:hidden;background:var(--surface-2);display:flex;align-items:center;justify-content:center;min-height:240px;max-height:460px}
      .pc-stage-canvas img{width:100%;max-height:460px;object-fit:contain;display:block;cursor:zoom-in;user-select:none}
      .pc-stage-nav{position:absolute;top:50%;transform:translateY(-50%);width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(15,23,42,.72);color:#fff;font-size:18px;line-height:1;display:flex;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(4px);transition:background .15s,transform .15s}
      .pc-stage-nav:hover{background:rgba(6,96,255,.92);transform:translateY(-50%) scale(1.06)}
      .pc-stage-nav.prev{left:10px}.pc-stage-nav.next{right:10px}
      .pc-stage-count{position:absolute;top:10px;right:10px;padding:3px 9px;border-radius:999px;background:rgba(15,23,42,.76);color:#fff;font-size:11.5px;font-weight:700;font-variant-numeric:tabular-nums;backdrop-filter:blur(4px);pointer-events:none}
      .pc-stage-pdf{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:36px 20px;width:100%;text-decoration:none;color:var(--ink);font-weight:600}
      .pc-stage-pdf small{color:var(--ink2);font-weight:500;max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pc-filmstrip{display:flex;gap:6px;overflow-x:auto;padding:2px 0;scrollbar-width:thin}
      .pc-film-btn{position:relative;flex:0 0 48px;width:48px;height:48px;padding:0;border:2px solid transparent;border-radius:8px;overflow:hidden;background:var(--surface-2);cursor:pointer;opacity:.68;transition:opacity .15s,border-color .15s,transform .12s;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:var(--ink2)}
      .pc-film-btn:hover{opacity:1}
      .pc-film-btn.on{opacity:1;border-color:var(--blue)}
      .pc-film-btn img{width:100%;height:100%;object-fit:cover;display:block}
      .pc-stage-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:2px 2px 0}
      .pc-stage-bar-l,.pc-stage-bar-r{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .pc-stage-act{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:7px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:12px;font-weight:600;cursor:pointer;text-decoration:none;transition:border-color .15s,color .15s,background .15s}
      .pc-stage-act:hover{border-color:var(--blue-bd);color:var(--blue-dk);background:var(--blue-soft)}
      .pc-stage-act.cmp{border-color:var(--blue-bd);color:var(--blue-dk);background:var(--blue-soft)}
      /* Briefing Editorial Limpo */
      .pc-brief{display:flex;flex-direction:column;gap:10px}
      .pc-brief-sec{display:flex;flex-direction:column;gap:3px}
      .pc-brief-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pc-brief-lbl{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}
      .pc-brief-txt{font-size:13.5px;line-height:1.5;color:var(--ink);white-space:pre-wrap;word-break:break-word}
      .pc-brief-txt.clamped{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
      .pc-brief-pags{display:flex;flex-direction:column;gap:4px}
      .pc-brief-pag{font-size:13px;line-height:1.45;color:var(--ink2);padding:4px 8px;border-radius:7px;border-left:2px solid transparent;transition:background .15s,color .15s,border-color .15s}
      .pc-brief-pag b{color:var(--ink);font-size:12px;margin-right:4px}
      .pc-brief-pag.ativa{background:var(--blue-soft);color:var(--ink);border-left-color:var(--blue)}
      .pc-copy-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);border-radius:6px;padding:2px 8px;font-size:11.5px;font-weight:600;cursor:pointer;transition:border-color .15s,color .15s}
      .pc-copy-btn:hover{border-color:var(--blue-bd);color:var(--blue-dk);background:var(--blue-soft)}
      .pc-obs-box{font-size:13.5px;line-height:1.5;white-space:pre-wrap;color:var(--ink);word-break:break-word}
      /* Histórico & Chat Inline */
      .pc-ver{border-top:1px solid var(--line2);padding-top:10px}
      .pc-ver summary{cursor:pointer;font-size:12.5px;font-weight:600;color:var(--ink2)}
      .pc-hist{margin:6px 0 0;padding:0;list-style:none;font-size:13px;display:flex;flex-direction:column;gap:8px}
      .pc-hist li{padding:2px 0}
      .pc-hist-item{display:flex;align-items:flex-start;gap:9px}
      .pc-hist-body{flex:1;min-width:0;line-height:1.45}
      .pc-hist .c{display:block;margin-top:2px;white-space:pre-wrap;color:var(--ink)}
      .pc-chat-row{display:flex;gap:7px;align-items:flex-end}
      .pc-chat-row textarea{flex:1;min-height:38px;max-height:120px;padding:7px 10px;border:1px solid var(--line);border-radius:9px;font-size:13px;resize:vertical;background:var(--input-bg)}
      .pc-chat-row button:not(.qz-emoji-btn){min-height:38px;padding:0 13px;border-radius:9px;font-size:12.5px;flex-shrink:0}
      /* Action Dock de Decisão (42px horizontal elegante, preservando .pc-stamps e .pc-stamp.*) */
      .pc-dec{border-top:1px solid var(--line2);padding-top:12px;margin-top:2px;display:flex;flex-direction:column;gap:9px}
      .pc-dec-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}
      .pc-dec-head b{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ink2)}
      .pc-dec textarea{width:100%;min-height:54px;border-radius:9px;font-size:13.5px;padding:8px 11px;resize:vertical}
      .pc-stamps{display:flex;gap:8px;flex-wrap:wrap}
      .pc-stamp{position:relative;flex:1 1 120px;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;padding:8px 14px;border-radius:9px;border:1.5px solid var(--line);cursor:pointer;font-family:var(--body);transition:background-color .15s,color .15s,border-color .15s,transform .1s;user-select:none}
      .pc-stamp>*{pointer-events:none}
      .pc-stamp-ico{width:17px;height:17px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .pc-stamp-ico svg{width:17px;height:17px;display:block}
      .pc-stamp-lbl{font-size:13.5px;font-weight:700;line-height:1.1}
      .pc-stamp:active:not(:disabled){transform:scale(.98)}
      .pc-stamp:disabled{opacity:.55;cursor:wait}
      .pc-stamp.aprovar{background:#16A34A;color:#FFFFFF;border-color:#15803D}
      .pc-stamp.aprovar:hover:not(:disabled){background:#15803D;border-color:#166534}
      .pc-stamp.alterar{background:var(--card);color:var(--amber);border-color:var(--amber-bd)}
      .pc-stamp.alterar:hover:not(:disabled){background:var(--amber-soft);border-color:var(--amber)}
      .pc-stamp.reprovar{background:var(--card);color:var(--danger);border-color:var(--danger-bd)}
      .pc-stamp.reprovar:hover:not(:disabled){background:var(--danger-soft);border-color:var(--danger)}
      .pc-dec-msg{font-size:12.5px;font-weight:600;color:var(--danger);min-height:0}
      .pc-dec-msg:empty{display:none}
      /* Visão Grade Compacta (3 colunas) */
      .pc-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(285px,1fr));gap:14px}
      .pc-gallery > .pc-paginacao-rodape,.pc-gallery > .pc-vazio{grid-column:1/-1}
      .pc-gal-card{padding:0;margin-bottom:0;overflow:hidden;display:flex;flex-direction:column;cursor:pointer}
      .pc-gal-card:hover{border-color:var(--blue-bd);box-shadow:0 6px 18px rgba(15,23,42,.08)}
      .pc-gal-card.st-pendente:hover,.pc-gal-card.st-alteracao:hover{border-left-color:var(--amber-bd)}
      .pc-gal-thumb{position:relative;aspect-ratio:4/3;background:var(--surface-2);overflow:hidden;display:flex;align-items:center;justify-content:center;color:var(--ink2);font-size:13px}
      .pc-gal-thumb img{width:100%;height:100%;object-fit:cover;display:block}
      .pc-gal-slides{position:absolute;top:8px;right:8px;padding:2px 8px;border-radius:999px;background:rgba(15,23,42,.76);color:#fff;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
      .pc-gal-st{position:absolute;top:8px;left:8px}
      .pc-gal-body{padding:11px 13px;display:flex;flex-direction:column;gap:5px;flex:1}
      .pc-gal-title{font:700 14.5px/1.25 var(--display);color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pc-gal-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:6px;border-top:1px solid var(--line2);font-size:12px;color:var(--ink2)}
      /* Comparador Lado a Lado (v1 vs v2) */
      dialog.pc-cmp-dlg{border:1px solid var(--line);border-radius:16px;padding:0;max-width:min(1320px,96vw);width:96vw;max-height:94vh;background:var(--card);color:var(--ink);box-shadow:0 24px 64px rgba(0,0,0,.35);overflow:hidden}
      dialog.pc-cmp-dlg[open]{display:flex;flex-direction:column}
      dialog.pc-cmp-dlg::backdrop{background:rgba(11,17,32,.68);backdrop-filter:blur(3px)}
      .pc-cmp-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--surface);flex-wrap:wrap}
      .pc-cmp-note{padding:9px 16px;background:var(--amber-soft);border-bottom:1px solid var(--amber-bd);color:var(--amber);font-size:13px;line-height:1.4}
      .pc-cmp-grid{display:grid;grid-template-columns:1fr 1fr;gap:2px;background:var(--line);flex:1;min-height:0;overflow:auto}
      @media(max-width:860px){.pc-cmp-grid{grid-template-columns:1fr}}
      .pc-cmp-col{background:var(--surface-2);display:flex;flex-direction:column;min-width:0}
      .pc-cmp-col-h{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;background:var(--card);border-bottom:1px solid var(--line2);font-size:12.5px}
      .pc-cmp-canvas{flex:1;display:flex;align-items:center;justify-content:center;padding:14px;min-height:360px;background:#0F172A}
      .pc-cmp-canvas img{max-width:100%;max-height:66vh;object-fit:contain;border-radius:6px;display:block}
      .pc-cmp-canvas video,.pc-cmp-canvas iframe{width:100%;height:60vh;border:0;border-radius:6px;background:#000}
      /* Upload & Dropzone + Preview Ordenável */
      .pc-drop{border:2px dashed var(--blue-bd);border-radius:14px;padding:28px 20px;min-height:126px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;text-align:center;color:var(--ink2);font-size:14px;cursor:pointer;background:var(--blue-soft);transition:all .15s ease}
      .pc-drop:hover,.pc-drop.on{border-color:var(--blue);box-shadow:0 6px 18px rgba(6,96,255,.12)}
      .pc-drop .ico{font-size:28px;line-height:1}
      .pc-drop .cta{font-size:15px;font-weight:600;color:var(--ink)}.pc-drop .cta u{color:var(--blue)}
      .pc-drop .hint{font-size:12.5px;color:var(--ink2)}
      .pc-up-grid{margin-top:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:10px}
      .pc-up-item{position:relative;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--card);display:flex;flex-direction:column}
      .pc-up-item.erro{border-color:var(--danger-bd);background:var(--danger-soft)}
      .pc-up-thumb{position:relative;aspect-ratio:1/1;background:var(--surface-2);display:flex;align-items:center;justify-content:center;overflow:hidden;color:var(--ink2);font-size:12px;font-weight:600}
      .pc-up-thumb img,.pc-up-thumb video{width:100%;height:100%;object-fit:cover;display:block}
      .pc-up-num{position:absolute;top:6px;left:6px;padding:2px 7px;border-radius:999px;background:rgba(15,23,42,.78);color:#fff;font-size:11px;font-weight:700;font-variant-numeric:tabular-nums}
      .pc-up-rm{position:absolute;top:6px;right:6px;width:24px;height:24px;border-radius:50%;border:0;background:rgba(15,23,42,.74);color:#fff;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .pc-up-rm:hover{background:var(--danger)}
      .pc-up-prog{height:4px;background:var(--line2);overflow:hidden}.pc-up-prog i{display:block;height:100%;background:var(--blue);transition:width .15s}
      .pc-up-item.ok .pc-up-prog i{background:var(--ok)}
      .pc-up-foot{padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:11.5px;color:var(--ink2)}
      .pc-up-ord{display:flex;gap:3px}
      .pc-up-ord button{width:24px;height:22px;padding:0;border:1px solid var(--line);border-radius:5px;background:var(--surface);color:var(--ink);font-size:11px;cursor:pointer}
      .pc-up-ord button:disabled{opacity:.35;cursor:default}
      .pc-up-err{padding:4px 8px 7px;font-size:11.5px;color:var(--danger);line-height:1.3}
      /* Faixa de ajustes pendentes no Envio */
      .pc-aj-strip{background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:12px;padding:11px 14px;margin-bottom:14px;display:flex;flex-direction:column;gap:8px}
      .pc-aj-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;font-weight:700;color:var(--amber)}
      .pc-aj-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:9px;padding:8px 12px;font-size:13px}
      .pc-aj-info{min-width:0;flex:1}.pc-aj-mot{font-size:12px;color:var(--ink2);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pc-reels-box{margin-top:10px;padding:12px 14px;border:1px solid var(--blue-bd);border-radius:10px;background:var(--surface)}
      .pc-reels-box b{display:flex;align-items:center;gap:6px;font-size:13.5px;color:var(--ink);margin-bottom:4px}
      .pc-step{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:6px}
      .pc-step b{font-size:14px;font-weight:600;color:var(--ink)}
      .pc-opc{border:1px solid var(--line);border-radius:10px;background:var(--surface);padding:14px 16px;margin-top:4px}
      .pc-opc-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid var(--line2)}
      .pc-opc-h b{font-size:13.5px;color:var(--ink)}
      .pc-badge-opc{font-size:11.5px;font-weight:600;color:var(--ink2);background:var(--muted-bg);padding:2px 9px;border-radius:99px}
      /* Versões anteriores / Players Drive & Vídeo / Lightbox */
      .pc-thumbs{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:flex-start}
      .pc-th{width:96px;height:78px;border:1px solid var(--line);border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;background:var(--surface-2);font-size:11.5px;color:var(--ink2);text-align:center;text-decoration:none}
      .pc-th img{width:100%;height:100%;object-fit:contain}
      .pc-th.exp{border-style:dashed;padding:6px;width:auto;min-width:110px;height:auto;min-height:42px}
      .pc-reel-wrap{display:flex;flex-direction:column;gap:10px}
      .pc-reel-card{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:#0F172A;width:100%;min-width:0}
      .pc-reel-frame{position:relative;width:100%;background:#000}
      .pc-reel-card iframe,.pc-reel-card video{width:100%;height:420px;border:0;display:block;background:#000}
      .pc-ver .pc-reel-card{max-width:440px}.pc-ver .pc-reel-card iframe,.pc-ver .pc-reel-card video{height:320px}
      .pc-reel-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 10px;background:var(--surface);border-top:1px solid var(--line);font-size:12px;flex-wrap:wrap}
      .pc-reel-actions{display:flex;align-items:center;gap:10px;flex-shrink:0}
      .pc-btn-link{background:none;border:0;padding:0;color:var(--blue);font-weight:600;font-size:12px;cursor:pointer;text-decoration:none}
      .pc-btn-link:hover{text-decoration:underline}
      .pc-btn-expand{display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:6px;border:1px solid var(--blue-bd);background:var(--blue-soft);color:var(--blue-dk);font-size:12px;font-weight:600;cursor:pointer;text-decoration:none}
      .pc-expand-fab{position:absolute;top:10px;left:10px;z-index:2;display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.28);background:rgba(15,23,42,.82);color:#fff;font-size:12px;font-weight:600;cursor:pointer;backdrop-filter:blur(4px)}
      .pc-expand-fab:hover{background:rgba(6,96,255,.92)}
      .pc-lightbox-stage{background:#0F172A;display:flex;align-items:center;justify-content:center;padding:12px;max-height:83vh;min-height:240px;overflow:auto;position:relative}
      .pc-lightbox-stage img{max-width:100%;max-height:80vh;object-fit:contain;border-radius:6px;display:block;cursor:zoom-in;user-select:none}
      .pc-lightbox-stage.zoomed{display:block;text-align:center}.pc-lightbox-stage.zoomed img{max-width:none;max-height:none;margin:0 auto;cursor:zoom-out}
      .pc-links{margin:6px 0 0;padding-left:18px;font-size:13px}
      /* Avatares proporcionais */
      .pc-av{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-family:var(--display);font-weight:700;color:#fff;overflow:hidden;flex-shrink:0;user-select:none;vertical-align:middle;border:1.5px solid var(--card)}
      .pc-av img{width:100%;height:100%;object-fit:cover;display:block}
      .pc-av.xs{width:24px;height:24px;font-size:10.5px}
      .pc-av.sm{width:26px;height:26px;font-size:11px}
      .pc-av.md{width:30px;height:30px;font-size:12px}
      /* Tags de tipo, badges de aba e menções */
      .pc-tag-online{display:inline-flex;align-items:center;gap:4px;background:var(--surface-2);color:var(--ink2);font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:6px;border:1px solid var(--line)}
      .pc-tag-offline{display:inline-flex;align-items:center;gap:4px;background:var(--purple-soft);color:var(--purple);font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:6px;border:1px solid var(--purple-bd)}
      .pc-tipo-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
      .pc-tipo-card{display:flex;align-items:flex-start;gap:10px;padding:10px 14px;border:2px solid var(--line);border-radius:10px;background:var(--input-bg);cursor:pointer;transition:all .15s ease}
      .pc-tipo-card input{accent-color:var(--blue);margin-top:3px;cursor:pointer}
      .pc-tipo-card b{display:block;font-size:13.5px;color:var(--ink)}.pc-tipo-card .pc-sub{font-size:11.5px;margin-top:2px}
      .pc-tipo-card.ativo.online{border-color:var(--blue);background:var(--blue-soft);box-shadow:0 0 0 1px var(--blue)}
      .pc-tipo-card.ativo.offline{border-color:var(--purple);background:var(--purple-soft);box-shadow:0 0 0 1px var(--purple)}
      .pc-tipo-card.ativo.offline input{accent-color:var(--purple)}
      .pc-tab-badge{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;margin-left:7px;border-radius:999px;background:#EF4444;color:#FFFFFF;font-size:11.5px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;box-shadow:0 2px 5px rgba(239,68,68,.35);vertical-align:middle}
      .pc-tab-badge[hidden]{display:none !important}
      .pc-tag-mencao{display:inline-flex;align-items:center;gap:2px;padding:1px 7px;border-radius:6px;background:var(--blue-soft);color:var(--blue-dk);font-weight:700;font-size:12px}
      .pc-tag-mencao.eu{background:var(--amber-soft);color:var(--amber);border:1px solid var(--amber-bd)}
      .pc-card.mencionado-nao-lido{border-left:4px solid #F59E0B}
      .pc-card-mencao-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line);border-left:3px solid #F59E0B;color:var(--ink);padding:7px 12px;border-radius:9px;margin-bottom:10px;font-size:12.5px}
      .pc-notif-panel{background:var(--card);border:1px solid var(--line);border-left:3px solid #F59E0B;border-radius:12px;padding:11px 14px;margin-bottom:14px}
      .pc-notif-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px}
      .pc-notif-head b{font-size:13.5px;color:var(--ink);display:flex;align-items:center;gap:6px}
      .pc-notif-list{display:flex;flex-direction:column;gap:7px}
      .pc-notif-item{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--surface);border:1px solid var(--line2);border-radius:9px;padding:9px 12px;font-size:13px}
      .pc-ac-pop{position:fixed;z-index:999;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px rgba(15,23,42,.18);max-height:310px;overflow-y:auto;min-width:270px;padding:6px}
      .pc-ac-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;border:0;background:none;padding:7px 10px;border-radius:8px;font-size:13px;cursor:pointer;color:var(--ink)}
      .pc-ac-item:hover,.pc-ac-item.on{background:var(--blue-soft);color:var(--blue-dk)}
      .pc-ac-item small{font-size:11.5px;color:var(--ink2);font-weight:600}
      /* Dashboard mensal (mantido intacto) */
      .pc-filtros{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px}
      .pc-filtros label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--ink2)}
      .pc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
      .pc-kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}
      .pc-kpi b{display:block;font:700 26px/1 var(--display);font-variant-numeric:tabular-nums}.pc-kpi span{font-size:13px;color:var(--ink2)}
      .pc-kpi em{display:block;font-style:normal;font-size:12px;color:var(--ink2);margin-top:3px}
      .pc-tbl{width:100%;border-collapse:collapse;font-size:14px}
      .pc-tbl th{font-size:12.5px;color:var(--ink2);font-weight:600;text-align:left;padding:8px;border-bottom:1px solid var(--line)}
      .pc-tbl td{padding:8px;border-bottom:1px solid var(--line2)}.pc-tbl .num{text-align:right;font-variant-numeric:tabular-nums}
      .pc-tbl tfoot td{font-weight:700;border-top:2px solid var(--line);border-bottom:0;background:var(--surface)}
      .pc-barras{display:grid;gap:8px}.pc-barras .l{display:grid;grid-template-columns:160px minmax(0,1fr) 40px;gap:10px;align-items:center;font-size:13px}
      .pc-barras .b{height:14px;background:var(--line2);border-radius:4px;overflow:hidden}.pc-barras .b i{display:block;height:100%;background:var(--blue)}
      .pc-barras .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pc-2{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:900px){.pc-2{grid-template-columns:1fr}}
      .pc-vazio{padding:24px;text-align:center;color:var(--ink2);font-size:14px}
      .pc-pico-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 12px;border-radius:20px;background:var(--blue-soft);color:var(--blue);font-size:13px;font-weight:600}
      .pc-pico-badge.destaque{background:var(--warn-soft);color:var(--warn);border:1px solid var(--warn-bd)}
      .pc-histog-wrap{overflow-x:auto;padding:6px 0 4px}
      .pc-histog{display:flex;align-items:flex-end;gap:5px;height:150px;min-width:620px;padding:16px 4px 0;border-bottom:2px solid var(--line)}
      .pc-col-h{flex:1;display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;position:relative;cursor:pointer}
      .pc-col-h:hover .pc-col-bar{filter:brightness(1.15)}
      .pc-col-num{font-size:11px;font-weight:700;color:var(--ink2);margin-bottom:3px;line-height:1}.pc-col-h.pico .pc-col-num{color:var(--warn);font-size:12px}
      .pc-col-bar{width:100%;max-width:26px;min-width:8px;background:var(--blue);border-radius:4px 4px 0 0;transition:height .25s ease,background-color .2s ease}
      .pc-col-bar.zerada{background:var(--line2);height:3px !important;opacity:.45}
      .pc-col-h.pico .pc-col-bar{background:linear-gradient(180deg,#f97316 0%,#ea580c 100%);box-shadow:0 2px 6px rgba(234,88,12,.28)}
      .pc-col-rotulo{margin-top:6px;font-size:10.5px;color:var(--ink2);font-variant-numeric:tabular-nums;text-align:center}.pc-col-h.pico .pc-col-rotulo{color:var(--warn);font-weight:700}
      .pc-turnos-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:10px}
      .pc-turno-card{background:var(--card);border:1px solid var(--line2);border-radius:8px;padding:7px 10px;font-size:12px}
      .pc-turno-card b{display:block;font-size:15px;color:var(--ink);margin-top:2px}.pc-turno-card span{color:var(--ink2)}
      .modo-offline .pc-barras .b i{background:var(--purple) !important}
      .modo-offline .pc-col-bar:not(.zerada):not(.pico){background:var(--purple) !important}
      .modo-offline .pc-pico-badge:not(.destaque){background:var(--purple-soft) !important;color:var(--purple) !important;border-color:var(--purple-bd) !important}
      .pc-meta-card{background:var(--card);border:1px solid var(--blue-bd);border-radius:12px;padding:14px 16px;margin-bottom:14px}
      .modo-offline .pc-meta-card{background:var(--card);border-color:var(--purple-bd)}
      .pc-meta-head{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:12px}
      .pc-meta-hero{text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:3px}
      .pc-meta-hero-row{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;justify-content:flex-end}
      .pc-meta-hero b{font:700 28px/1 var(--display);font-variant-numeric:tabular-nums;color:var(--blue)}
      .modo-offline .pc-meta-hero b{color:var(--purple)}.pc-meta-hero.ok b{color:var(--green)}
      .pc-meta-hero-frac{font-size:13px;font-weight:600;color:var(--ink2);font-variant-numeric:tabular-nums}
      .pc-meta-status{font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:999px}
      .pc-meta-status.ok{background:var(--green-soft);color:var(--green)}.pc-meta-status.pend{background:var(--amber-soft);color:var(--amber)}
      .pc-meta-track{display:flex;height:14px;background:var(--line2);border-radius:999px;overflow:hidden;margin-bottom:12px}
      .pc-meta-seg{height:100%;transition:width .25s ease;min-width:0}
      .pc-meta-seg.online{background:linear-gradient(90deg,#0660FF 0%,#3B82F6 100%)}.pc-meta-seg.offline{background:linear-gradient(90deg,#7E22CE 0%,#A855F7 100%)}
      .pc-meta-seg.online+.pc-meta-seg.offline{box-shadow:inset 2px 0 0 rgba(255,255,255,.7)}
      .pc-meta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px}
      .pc-meta-item{background:var(--surface);border:1px solid var(--line2);border-left:3px solid var(--line);border-radius:8px;padding:8px 11px}
      .pc-meta-item.online{border-left-color:var(--blue)}.pc-meta-item.offline{border-left-color:var(--purple)}.pc-meta-item.aprov{border-left-color:var(--green)}
      .pc-meta-item.rest{border-left-color:var(--line-strong)}.pc-meta-item.rest.ok{border-left-color:var(--green);background:var(--green-soft)}
      .pc-meta-item-lbl{font-size:11.5px;font-weight:600;color:var(--ink2);display:flex;align-items:center;gap:5px}
      .pc-meta-item-val{display:flex;align-items:baseline;gap:6px;margin-top:3px;flex-wrap:wrap}
      .pc-meta-item-val strong{font:700 17px/1.1 var(--display);color:var(--ink);font-variant-numeric:tabular-nums}
      .pc-meta-item-val small,.pc-meta-item-sub{font-size:11.5px;color:var(--ink2);font-weight:500}.pc-meta-item-sub{margin-top:2px;line-height:1.35}
      .pc-pct-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
      .pc-pct-pill.ok{background:var(--green-soft);color:var(--green)}.pc-pct-pill.mid{background:var(--blue-soft);color:var(--blue-dk)}
      .pc-pct-pill.low{background:var(--amber-soft);color:var(--amber)}.pc-pct-pill.zero{background:var(--muted-bg);color:var(--ink2)}
      /* Reações com emojis (peças e comentários) */
      .pc-reac-bar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:10px}
      .pc-reac-bar.pc-reac-sm{gap:5px;margin-top:6px}
      .pc-reac-pill{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:999px;border:1px solid var(--line-strong,var(--line));background:var(--surface);color:var(--ink);font:700 13.5px/1 var(--body);cursor:pointer;transition:transform .12s ease,border-color .15s,background .15s,color .15s}
      .pc-reac-pill:hover{border-color:var(--blue);background:var(--blue-soft);transform:translateY(-1px)}
      .pc-reac-pill.eu{background:var(--blue-soft);border-color:var(--blue);color:var(--blue-dk)}
      .pc-reac-pill .pc-reac-em{font-size:17px;line-height:1}
      .pc-reac-pill .pc-reac-cnt{font-variant-numeric:tabular-nums;font-size:13px}
      .pc-reac-sm .pc-reac-pill{height:28px;padding:0 9px;font-size:12.5px;gap:5px}
      .pc-reac-sm .pc-reac-pill .pc-reac-em{font-size:15px}
      .pc-reac-sm .pc-reac-pill .pc-reac-cnt{font-size:12px}
      .pc-reac-add{display:inline-flex;align-items:center;justify-content:center;width:40px;height:34px;padding:0;border-radius:999px;border:1px solid var(--line-strong,var(--line));background:var(--surface);color:var(--ink);cursor:pointer;transition:all .15s ease}
      .pc-reac-add:hover,.pc-reac-add:focus-visible{border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk);transform:translateY(-1px)}
      .pc-reac-add .pc-reac-ico{width:20px;height:20px;display:block}
      .pc-reac-sm .pc-reac-add{width:34px;height:28px}
      .pc-reac-sm .pc-reac-add .pc-reac-ico{width:17px;height:17px}
      @keyframes pcReacPop{0%{transform:scale(.88)}55%{transform:scale(1.12)}100%{transform:scale(1)}}
      .pc-reac-pop-anim{animation:pcReacPop .24s ease}
      .pc-reac-pop{position:fixed;z-index:1005;background:var(--card);border:1px solid var(--line-strong,var(--line));border-radius:14px;box-shadow:0 18px 42px rgba(15,23,42,.28);padding:10px;width:296px}
      .pc-reac-pop-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:3px}
      .pc-reac-pick{width:32px;height:32px;border:1px solid transparent;border-radius:8px;background:transparent;font-size:20px;line-height:1;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .1s ease,background .12s,border-color .12s}
      .pc-reac-pick:hover{background:var(--blue-soft);transform:scale(1.18)}
      .pc-reac-pick.eu{background:var(--blue-soft);border-color:var(--blue)}
      .pc-reac-more-btn{margin-top:8px;width:100%;border:1px solid var(--line);background:var(--surface);color:var(--ink2);border-radius:8px;padding:6px 10px;font:600 12.5px/1.2 var(--body);cursor:pointer;transition:border-color .15s,background .15s,color .15s}
      .pc-reac-more-btn:hover{border-color:var(--blue);background:var(--blue-soft);color:var(--blue-dk)}
      .pc-gal-reac{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px}
      .pc-gal-reac-pill{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:999px;background:var(--surface);border:1px solid var(--line);font-size:12px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}
      .pc-gal-reac-pill.eu{background:var(--blue-soft);border-color:var(--blue);color:var(--blue-dk)}
      .pc-gal-reac-more{font-size:11.5px;font-weight:600;color:var(--ink2)}`;
    document.head.appendChild(st);
  }
