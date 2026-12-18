// Estilos globais do botão de acesso rápido e da gaveta do Chat Interno (claro e escuro).
function chatInjetarEstilos() {
  if (document.getElementById("qzChatGlobalCss")) return;
  const st = document.createElement("style");
  st.id = "qzChatGlobalCss";
  st.textContent = `
    .qz-chat-wrap{position:relative;display:inline-flex;align-items:center}
    .qz-chat-btn{position:relative;transition:all .15s ease}
    .qz-chat-btn.has-unread{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}
    .qz-chat-btn.has-direct{border-color:#EF4444;color:#EF4444;background:rgba(239,68,68,.12);animation:qzcBtnPulse 2.4s ease-in-out infinite}
    @keyframes qzcBtnPulse{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.38)}50%{box-shadow:0 0 0 6px rgba(239,68,68,0)}}
    .qz-chat-badge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#2563EB;color:#fff;font-size:12px;font-weight:800;line-height:1;letter-spacing:-0.02em;font-variant-numeric:tabular-nums;box-sizing:border-box;box-shadow:0 2px 6px rgba(37,99,235,.4);pointer-events:none}
    .qz-chat-badge.is-direct{background:#EF4444;box-shadow:0 2px 6px rgba(239,68,68,.42)}
    .qz-icon-btn .qz-chat-badge,.icon-btn .qz-chat-badge{position:absolute;top:-6px;right:-6px;border:2px solid var(--card)}

    .qzc-backdrop{position:fixed;inset:0;background:rgba(11,17,32,.46);backdrop-filter:blur(2px);z-index:210;opacity:0;pointer-events:none;transition:opacity .18s ease}
    .qzc-backdrop.open{opacity:1;pointer-events:auto}
    .qzc-drawer{position:fixed;top:0;right:0;bottom:0;width:min(1180px,95vw);min-width:640px;max-width:98vw;background:var(--card);color:var(--ink);border-left:1px solid var(--line);box-shadow:-18px 0 54px rgba(15,23,42,.28);z-index:215;display:grid;grid-template-columns:256px minmax(0,1fr);transform:translateX(102%);transition:transform .22s cubic-bezier(.22,1,.36,1);font-family:var(--body,var(--font,sans-serif));overflow:hidden}
    .qzc-drawer.open{transform:translateX(0)}
    .qzc-drawer.is-resizing{transition:none;user-select:none}
    .qzc-drawer *{box-sizing:border-box}

    .qzc-resizer{position:absolute;top:0;left:0;bottom:0;width:9px;cursor:ew-resize;z-index:25;display:flex;align-items:center;justify-content:center;touch-action:none}
    .qzc-resizer::before{content:"";width:3px;height:48px;border-radius:999px;background:transparent;transition:background .15s,height .15s}
    .qzc-resizer:hover::before,.qzc-drawer.is-resizing .qzc-resizer::before{background:var(--blue);height:72px}
    .qzc-resizer:hover,.qzc-drawer.is-resizing .qzc-resizer{background:linear-gradient(90deg,rgba(59,130,246,.16),transparent)}

    .qzc-side{display:flex;flex-direction:column;min-height:0;background:var(--surface);border-right:1px solid var(--line)}
    .qzc-side-top{padding:12px 12px 10px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:8px}
    .qzc-side-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .qzc-side-title h2{margin:0;font:700 16px/1.2 var(--display,inherit);display:flex;align-items:center;gap:7px}
    .qzc-status-dot{width:8px;height:8px;border-radius:50%;background:#22C55E;display:inline-block;flex-shrink:0}
    .qzc-status-dot.off{background:#94A3B8}
    .qzc-side-tools{display:flex;align-items:center;gap:4px}
    .qzc-icbtn{border:1px solid var(--line);background:var(--card);color:var(--ink2);border-radius:8px;width:30px;height:30px;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:14px;transition:all .14s;flex-shrink:0}
    .qzc-icbtn:hover{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}
    .qzc-icbtn.active{background:var(--blue);border-color:var(--blue);color:#fff}
    .qzc-filter{width:100%;height:34px;border:1px solid var(--line);border-radius:9px;background:var(--input-bg,var(--card));color:var(--ink);padding:0 10px;font:inherit;font-size:13px}
    .qzc-filter:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px var(--blue-soft)}

    .qzc-nav{flex:1;overflow-y:auto;padding:8px 8px 18px;display:flex;flex-direction:column;gap:8px}
    .qzc-sec-head{display:flex;align-items:center;justify-content:space-between;padding:4px 6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink2);user-select:none}
    .qzc-sec-toggle{background:none;border:0;padding:0;color:inherit;font:inherit;letter-spacing:inherit;text-transform:inherit;display:inline-flex;align-items:center;gap:4px;cursor:pointer}
    .qzc-sec-add{border:0;background:none;color:var(--blue);font:700 15px/1 sans-serif;width:22px;height:22px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
    .qzc-sec-add:hover{background:var(--blue-soft)}
    .qzc-sec-list{display:flex;flex-direction:column;gap:2px}
    .qzc-ch{width:100%;border:0;border-left:3px solid transparent;background:transparent;color:var(--ink);border-radius:9px;padding:7px 9px;display:flex;align-items:center;gap:8px;cursor:pointer;text-align:left;font:inherit;font-size:13.5px;transition:background .12s,border-color .12s,box-shadow .12s;position:relative}
    .qzc-ch:hover{background:var(--muted-bg,rgba(148,163,184,.14))}
    .qzc-ch.active{background:var(--blue-soft);color:var(--blue-dk,var(--blue));font-weight:600;border-left-color:var(--blue)}
    .qzc-ch.has-unread{font-weight:700;background:rgba(37,99,235,.09);border-left-color:#2563EB;box-shadow:inset 0 0 0 1px rgba(37,99,235,.18)}
    .qzc-ch.has-unread:hover{background:rgba(37,99,235,.15)}
    .qzc-ch.has-unread.is-direct{background:rgba(239,68,68,.10);border-left-color:#EF4444;box-shadow:inset 0 0 0 1px rgba(239,68,68,.24)}
    .qzc-ch.has-unread.is-direct:hover{background:rgba(239,68,68,.16)}
    .qzc-ch.has-unread .qzc-ch-prev{color:var(--ink);font-weight:600}
    .qzc-ch-unread-dot{width:7px;height:7px;border-radius:50%;background:#2563EB;flex-shrink:0;box-shadow:0 0 0 2px rgba(37,99,235,.22)}
    .qzc-ch.is-direct .qzc-ch-unread-dot{background:#EF4444;box-shadow:0 0 0 2px rgba(239,68,68,.25)}
    .qzc-ch-top{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
    .qzc-ch-time{font-size:10.5px;font-weight:600;color:var(--ink2);flex-shrink:0;font-variant-numeric:tabular-nums}
    .qzc-ch.has-unread .qzc-ch-time{color:#2563EB}
    .qzc-ch.has-unread.is-direct .qzc-ch-time{color:#EF4444}
    .qzc-sec-unread{min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#2563EB;color:#fff;font-size:10.5px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;margin-left:4px}
    .qzc-sec-unread.direct{background:#EF4444}
    .qzc-ch.is-muted{opacity:.68}
    .qzc-ch-ico{width:22px;height:22px;border-radius:7px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;position:relative;color:var(--ink2)}
    .qzc-ch-av{width:24px;height:24px;border-radius:50%;background:var(--blue);color:#fff;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;position:relative}
    .qzc-ch-av img{width:100%;height:100%;object-fit:cover;display:block}
    .qzc-av-dot{position:absolute;right:-2px;bottom:-2px;width:9px;height:9px;border-radius:50%;background:#22C55E;border:2px solid var(--surface)}
    .qzc-av-dot.off{background:#64748B}
    .qzc-ch-txt{flex:1;min-width:0;display:flex;flex-direction:column}
    .qzc-ch-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25}
    .qzc-ch-prev{font-size:11.5px;font-weight:400;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
    .qzc-ch-pill{min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#2563EB;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
    .qzc-ch-pill.direct{background:#EF4444}

    .qzc-main{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--card);position:relative}
    .qzc-head{padding:11px 14px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--card);min-height:58px}
    .qzc-head-l{display:flex;align-items:center;gap:9px;min-width:0}
    .qzc-back{display:none}
    .qzc-head-info{min-width:0}
    .qzc-head-title{font:700 15.5px/1.2 var(--display,inherit);display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qzc-head-sub{font-size:12px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
    .qzc-head-r{display:flex;align-items:center;gap:6px;flex-shrink:0}
    .qzc-tag-arch{font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;background:var(--amber-soft);color:var(--amber)}

    .qzc-body-wrap{flex:1;min-height:0;display:flex;position:relative;overflow:hidden}
    .qzc-msgs{flex:1;min-width:0;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
    .qzc-load-more{align-self:center;margin-bottom:10px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);border-radius:999px;padding:5px 14px;font:600 12px var(--body,inherit);cursor:pointer}
    .qzc-load-more:hover{border-color:var(--blue);color:var(--blue)}
    .qzc-day{display:flex;align-items:center;gap:10px;margin:12px 0 8px;font-size:11.5px;font-weight:700;color:var(--ink2)}
    .qzc-day::before,.qzc-day::after{content:"";flex:1;height:1px;background:var(--line)}
    .qzc-unread-div{display:flex;align-items:center;gap:10px;margin:10px 0;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#EF4444}
    .qzc-unread-div::before,.qzc-unread-div::after{content:"";flex:1;height:1.5px;background:rgba(239,68,68,.45)}
    .qzc-msg-chamar{display:inline-flex;align-items:center;gap:7px;padding:7px 12px;border-radius:10px;background:linear-gradient(135deg,rgba(245,158,11,.16),rgba(239,68,68,.12));border:1px solid rgba(245,158,11,.42);font-weight:700;color:var(--ink);font-size:13.5px}
    .qzc-chamar-btn{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;border-radius:8px;border:1px solid rgba(245,158,11,.45);background:rgba(245,158,11,.13);color:#b45309;font:700 12px/1 var(--body,inherit);cursor:pointer;transition:all .14s;white-space:nowrap}
    .qzc-chamar-btn:hover{background:#f59e0b;border-color:#f59e0b;color:#fff}
    .qzc-chamar-btn:disabled{opacity:.55;cursor:default}
    .qzc-u-item{display:flex;align-items:center;gap:4px}
    .qzc-u-item .qzc-u-row{flex:1;min-width:0}
    .qzc-u-nudge{width:28px;height:28px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--ink2);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:14px;flex-shrink:0;opacity:.65;transition:all .12s}
    .qzc-u-item:hover .qzc-u-nudge,.qzc-u-nudge:focus{opacity:1;border-color:rgba(245,158,11,.45);background:rgba(245,158,11,.14)}
    .qzc-u-nudge:hover{background:#f59e0b;color:#fff;border-color:#f59e0b}

    /* Alerta flutuante de "Chamar atenção" */
    .qzc-chamar-wrap{position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:320;display:flex;flex-direction:column;gap:10px;width:min(440px,calc(100vw - 24px));pointer-events:none;font-family:var(--body,var(--font,sans-serif))}
    .qzc-chamar-card{pointer-events:auto;background:var(--card);color:var(--ink);border:2px solid #F59E0B;border-radius:16px;padding:15px 16px;box-shadow:0 20px 54px rgba(15,23,42,.34),0 0 0 4px rgba(245,158,11,.22);display:flex;flex-direction:column;gap:11px;animation:qzcShake .55s cubic-bezier(.36,.07,.19,.97) both,qzcGlow 1.8s ease-in-out infinite}
    @keyframes qzcShake{10%,90%{transform:translate3d(-2px,0,0)}20%,80%{transform:translate3d(4px,0,0)}30%,50%,70%{transform:translate3d(-6px,0,0)}40%,60%{transform:translate3d(6px,0,0)}}
    @keyframes qzcGlow{0%,100%{box-shadow:0 20px 54px rgba(15,23,42,.34),0 0 0 3px rgba(245,158,11,.24)}50%{box-shadow:0 22px 58px rgba(245,158,11,.35),0 0 0 8px rgba(245,158,11,.08)}}
    .qzc-chamar-top{display:flex;align-items:center;gap:11px}
    .qzc-chamar-av{width:44px;height:44px;border-radius:50%;background:linear-gradient(135deg,#f59e0b,#ef4444);color:#fff;font-size:15px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}
    .qzc-chamar-av img{width:100%;height:100%;object-fit:cover;display:block}
    .qzc-chamar-pill{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#b45309;background:rgba(245,158,11,.16);padding:2px 8px;border-radius:999px}
    .qzc-chamar-tit{font:700 15.5px/1.25 var(--display,inherit);margin-top:3px}
    .qzc-chamar-motivo{font-size:13.5px;line-height:1.45;padding:9px 11px;border-radius:10px;background:var(--surface);border:1px solid var(--line);word-break:break-word}
    .qzc-chamar-acts{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
    .qzc-chamar-acts button{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:9px;padding:7px 12px;font:700 12.5px/1.2 var(--body,inherit);cursor:pointer;display:inline-flex;align-items:center;gap:5px}
    .qzc-chamar-acts button:hover{border-color:var(--blue);color:var(--blue)}
    .qzc-chamar-acts button.pri{background:var(--blue);border-color:var(--blue);color:#fff}
    .qzc-chamar-acts button.pri:hover{background:var(--blue-dk,var(--blue));color:#fff}
    .qzc-chamar-acts button.ok{background:#16A34A;border-color:#15803D;color:#fff}
    .qzc-chamar-acts button.ok:hover{background:#15803D;color:#fff}
    .qzc-chamar-chips{display:flex;flex-wrap:wrap;gap:6px}
    .qzc-chamar-chip{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:5px 10px;font:600 12px/1.2 var(--body,inherit);cursor:pointer}
    .qzc-chamar-chip:hover{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}
    .qzc-toast.is-ok{border-color:#16A34A;box-shadow:0 14px 36px rgba(22,163,74,.22)}
    @media (prefers-reduced-motion:reduce){
      .qz-chat-btn.has-direct,.qzc-chamar-card{animation:none}
    }

    .qzc-msg{position:relative;display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;padding:6px 8px;border-radius:10px;transition:background .12s}
    .qzc-msg:hover{background:var(--surface)}
    .qzc-msg.is-grouped{padding-top:2px;padding-bottom:2px}
    .qzc-msg.is-mention{background:var(--blue-soft);border-left:3px solid var(--blue);padding-left:6px}
    .qzc-msg.is-flash{outline:2px solid var(--blue);background:var(--blue-soft)}
    .qzc-msg-av{width:36px;height:36px;border-radius:50%;background:var(--blue);color:#fff;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;margin-top:2px}
    .qzc-msg-av img{width:100%;height:100%;object-fit:cover;display:block}
    .qzc-msg-time-mini{font-size:10.5px;color:var(--ink2);opacity:0;text-align:right;padding-top:3px;user-select:none}
    .qzc-msg:hover .qzc-msg-time-mini{opacity:1}
    .qzc-msg-meta{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;margin-bottom:2px}
    .qzc-msg-author{font-weight:700;font-size:13.5px;color:var(--ink)}
    .qzc-msg-time{font-size:11.5px;color:var(--ink2)}
    .qzc-msg-edited{font-size:11px;color:var(--ink2);font-style:italic}
    .qzc-msg-txt{font-size:14px;line-height:1.48;color:var(--ink);white-space:pre-wrap;word-break:break-word}
    .qzc-msg-txt a{color:var(--blue);text-decoration:underline}
    .qzc-msg-del{font-size:13px;color:var(--ink2);font-style:italic}
    .qzc-mention-chip{background:var(--blue-soft);color:var(--blue-dk,var(--blue));font-weight:700;padding:0 4px;border-radius:5px}

    .qzc-reply-ref{display:flex;align-items:center;gap:6px;padding:4px 9px;margin-bottom:4px;border-left:3px solid var(--blue);background:var(--surface);border-radius:6px;font-size:12px;color:var(--ink2);cursor:pointer;max-width:100%}
    .qzc-reply-ref b{color:var(--ink);flex-shrink:0}
    .qzc-reply-ref span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

    .qzc-atts{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
    .qzc-att-img{max-width:280px;max-height:220px;border-radius:10px;border:1px solid var(--line);cursor:zoom-in;display:block;object-fit:cover}
    .qzc-att-vid{max-width:320px;max-height:220px;border-radius:10px;border:1px solid var(--line);background:#000}
    .qzc-att-audio{display:inline-flex;align-items:center;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:12px;background:var(--surface);max-width:100%}
    .qzc-att-audio audio{height:32px;max-width:230px}
    .qzc-speed-btn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:7px;padding:3px 7px;font:700 11.5px var(--body,inherit);cursor:pointer;min-width:38px}
    .qzc-speed-btn:hover{border-color:var(--blue);color:var(--blue)}
    .qzc-att-file{display:inline-flex;align-items:center;gap:8px;padding:7px 11px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);text-decoration:none;font-size:13px;font-weight:600;max-width:290px}
    .qzc-att-file:hover{border-color:var(--blue);color:var(--blue)}
    .qzc-att-file span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

    .qzc-reacs{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:5px}
    .qzc-reac-pill{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:999px;padding:2px 8px;font:600 12.5px/1.3 var(--body,inherit);cursor:pointer;transition:all .12s}
    .qzc-reac-pill:hover{border-color:var(--blue)}
    .qzc-reac-pill.mine{background:var(--blue-soft);border-color:var(--blue);color:var(--blue-dk,var(--blue))}

    .qzc-acts{position:absolute;top:-12px;right:8px;display:none;align-items:center;gap:2px;padding:3px;border:1px solid var(--line);border-radius:9px;background:var(--card);box-shadow:0 6px 18px rgba(15,23,42,.16);z-index:5}
    .qzc-msg:hover .qzc-acts,.qzc-msg:focus-within .qzc-acts{display:inline-flex}
    .qzc-act-btn{border:0;background:transparent;color:var(--ink2);width:30px;height:28px;border-radius:7px;padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:14px}
    .qzc-act-btn:hover{background:var(--surface);color:var(--ink)}
    .qzc-act-btn.danger:hover{background:var(--danger-soft);color:var(--danger)}

    .qzc-reac-pop{position:fixed;z-index:260;background:var(--card);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 36px rgba(15,23,42,.24);padding:8px;width:272px;display:flex;flex-wrap:wrap;gap:4px}
    .qzc-reac-opt{width:34px;height:34px;border:0;background:transparent;border-radius:8px;font-size:19px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
    .qzc-reac-opt:hover{background:var(--blue-soft);transform:scale(1.12)}
    .qzc-reac-more{width:100%;margin-top:4px;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:5px 8px;font:600 12px var(--body,inherit);cursor:pointer}
    .qzc-reac-more:hover{border-color:var(--blue);color:var(--blue)}

    .qzc-typing{min-height:20px;padding:2px 16px 4px;font-size:12px;color:var(--ink2);font-style:italic}

    .qzc-comp{border-top:1px solid var(--line);padding:10px 14px 12px;background:var(--card);position:relative}
    .qzc-reply-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;margin-bottom:8px;border-radius:8px;background:var(--surface);border-left:3px solid var(--blue);font-size:12.5px}
    .qzc-pending-atts{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
    .qzc-pend-chip{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:8px;border:1px solid var(--line);background:var(--surface);font-size:12px;font-weight:600}
    .qzc-pend-chip button{border:0;background:none;color:var(--danger);cursor:pointer;font-weight:700;padding:0 2px}
    .qzc-comp-row{display:flex;align-items:flex-end;gap:7px}
    .qzc-input{flex:1;min-height:40px;max-height:130px;resize:none;border:1px solid var(--line);border-radius:11px;background:var(--input-bg,var(--surface));color:var(--ink);padding:9px 12px;font:inherit;font-size:14px;line-height:1.4}
    .qzc-input:focus{outline:none;border-color:var(--blue);box-shadow:0 0 0 3px var(--blue-soft)}
    .qzc-tool-btn{width:38px;height:38px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink2);padding:0;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:17px;flex-shrink:0}
    .qzc-tool-btn:hover{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}
    .qzc-send-btn{height:38px;padding:0 15px;border:0;border-radius:10px;background:var(--blue);color:#fff;font:600 13.5px var(--body,inherit);cursor:pointer;flex-shrink:0}
    .qzc-send-btn:hover{background:var(--blue-dk,var(--blue))}
    .qzc-send-btn:disabled{opacity:.55;cursor:default}

    .qzc-rec-bar{display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:11px;border:1px solid #EF4444;background:var(--danger-soft,rgba(239,68,68,.1))}
    .qzc-rec-dot{width:10px;height:10px;border-radius:50%;background:#EF4444;animation:qzcPulse 1s infinite}
    @keyframes qzcPulse{0%,100%{opacity:1}50%{opacity:.3}}
    .qzc-rec-time{font-weight:700;font-variant-numeric:tabular-nums;color:var(--danger,#EF4444);flex:1}

    .qzc-mention-pop{position:absolute;left:14px;right:14px;bottom:calc(100% + 4px);background:var(--card);border:1px solid var(--line);border-radius:11px;box-shadow:0 12px 30px rgba(15,23,42,.22);max-height:210px;overflow-y:auto;z-index:20;padding:4px}
    .qzc-mention-opt{width:100%;border:0;background:transparent;color:var(--ink);padding:7px 9px;border-radius:8px;display:flex;align-items:center;gap:8px;cursor:pointer;text-align:left;font:inherit;font-size:13px}
    .qzc-mention-opt:hover,.qzc-mention-opt.sel{background:var(--blue-soft);color:var(--blue-dk,var(--blue))}

    .qzc-panel{width:244px;border-left:1px solid var(--line);background:var(--surface);display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:12px 10px;gap:10px;flex-shrink:0}
    .qzc-panel.is-wide-panel{width:280px;padding:12px}
    .qzc-panel h3{margin:0;padding:0 2px;font:700 13.5px var(--display,inherit);display:flex;align-items:center;justify-content:space-between;gap:6px}
    .qzc-u-sec{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink2);padding:4px 6px 2px;display:flex;align-items:center;gap:6px;user-select:none}
    .qzc-u-sec .qzc-u-dot{width:7px;height:7px;border-radius:50%;background:#22C55E;display:inline-block}
    .qzc-u-sec .qzc-u-dot.off{background:#64748B}
    .qzc-u-list{display:flex;flex-direction:column;gap:2px}
    .qzc-u-row{width:100%;border:0;background:transparent;color:var(--ink);border-radius:8px;padding:6px 7px;display:flex;align-items:center;gap:9px;text-align:left;font:inherit;cursor:pointer;transition:background .12s}
    .qzc-u-row:hover{background:var(--muted-bg,rgba(148,163,184,.14))}
    .qzc-u-row.is-me{cursor:default}
    .qzc-u-row.is-me:hover{background:transparent}
    .qzc-u-row.is-offline{opacity:.62}
    .qzc-u-row.is-offline:hover{opacity:.9}
    .qzc-mem-row{display:flex;align-items:center;gap:8px;padding:5px 4px;font-size:13px}
    .qzc-mem-info{flex:1;min-width:0}
    .qzc-mem-name{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:5px}
    .qzc-mem-role{font-size:11px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qzc-you-tag{font-size:10px;font-weight:700;padding:0 5px;border-radius:999px;background:var(--blue-soft);color:var(--blue-dk,var(--blue))}
    .qzc-btn-sm{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:8px;padding:5px 10px;font:600 12px var(--body,inherit);cursor:pointer}
    .qzc-btn-sm:hover{border-color:var(--blue);color:var(--blue)}
    .qzc-btn-sm.pri{background:var(--blue);border-color:var(--blue);color:#fff}
    .qzc-btn-sm.danger{border-color:var(--danger);color:var(--danger)}
    .qzc-btn-sm.danger:hover{background:var(--danger-soft)}

    .qzc-modal-ov{position:absolute;inset:0;background:rgba(11,17,32,.48);z-index:30;display:flex;align-items:center;justify-content:center;padding:16px}
    .qzc-modal{width:min(440px,100%);max-height:85vh;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 20px 50px rgba(15,23,42,.32);display:flex;flex-direction:column;overflow:hidden}
    .qzc-modal-h{padding:14px 16px;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;font:700 15px var(--display,inherit)}
    .qzc-modal-b{padding:14px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}
    .qzc-modal-f{padding:11px 16px;border-top:1px solid var(--line);background:var(--surface);display:flex;justify-content:flex-end;gap:8px}
    .qzc-chk-list{max-height:220px;overflow-y:auto;border:1px solid var(--line);border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:3px}
    .qzc-chk-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:7px;cursor:pointer;font-size:13px}
    .qzc-chk-row:hover{background:var(--surface)}

    .qzc-toast{position:fixed;right:20px;bottom:20px;width:min(340px,calc(100vw - 32px));background:var(--card);color:var(--ink);border:1px solid var(--line);border-left:4px solid var(--blue);border-radius:12px;box-shadow:0 14px 36px rgba(15,23,42,.26);padding:11px 14px;z-index:250;cursor:pointer;display:flex;flex-direction:column;gap:3px;font-family:var(--body,var(--font,sans-serif))}
    .qzc-toast-h{display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:var(--blue)}
    .qzc-toast-b{font-size:13px;line-height:1.35;color:var(--ink);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}

    .qzc-lightbox{position:fixed;inset:0;background:rgba(11,17,32,.84);z-index:280;display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out}
    .qzc-lightbox img{max-width:94vw;max-height:90vh;border-radius:10px;box-shadow:0 20px 60px rgba(0,0,0,.5)}

    .qzc-empty{margin:auto;text-align:center;color:var(--ink2);padding:28px 18px;font-size:13.5px;max-width:320px}
    .qzc-busca-item{padding:9px 10px;border:1px solid var(--line);border-radius:9px;background:var(--card);cursor:pointer;display:flex;flex-direction:column;gap:3px;text-align:left;width:100%;font:inherit;color:var(--ink)}
    .qzc-busca-item:hover{border-color:var(--blue);background:var(--blue-soft)}

    @media (max-width:760px){
      .qzc-drawer{width:100vw!important;min-width:0;max-width:100vw;grid-template-columns:1fr}
      .qzc-resizer{display:none}
      .qzc-drawer:not(.is-mobile-chat) .qzc-main{display:none}
      .qzc-drawer.is-mobile-chat .qzc-side{display:none}
      .qzc-back{display:inline-flex}
      .qzc-panel,.qzc-panel.is-wide-panel{position:absolute;inset:0;width:100%;z-index:15}
    }
  `;
  document.head.appendChild(st);
}
chatInjetarEstilos();
