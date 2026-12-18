  // ======================================================================
  // ESTILOS DO MÓDULO USUÁRIOS E PERMISSÕES (.usrm-*)
  // ======================================================================
  function garantirEstilosUsuarios() {
    if (document.getElementById("qz-usuarios-styles")) return;
    const css = `
      .usrm-wrap{display:flex;flex-direction:column;gap:16px}
      .usrm-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap}
      .usrm-head h2{margin:0;font:700 20px/1.2 var(--display)}
      .usrm-sub{font-size:13px;color:var(--ink2);margin-top:3px;max-width:680px}
      .usrm-head-acts{display:flex;align-items:center;gap:10px;flex-wrap:wrap}

      .usrm-subtabs{display:inline-flex;gap:4px;padding:4px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line)}
      .usrm-subtab{border:0;background:transparent;color:var(--ink2);padding:7px 14px;border-radius:7px;font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:7px;transition:all .15s}
      .usrm-subtab:hover{color:var(--ink)}
      .usrm-subtab.on{background:var(--card);color:var(--blue-dk);box-shadow:0 1px 4px rgba(15,23,42,.12)}
      .usrm-cnt{font-size:11px;font-weight:700;padding:1px 7px;border-radius:999px;background:var(--muted-bg);color:var(--ink2)}
      .usrm-subtab.on .usrm-cnt{background:var(--blue-soft);color:var(--blue-dk)}
      .usrm-dot-warn{width:7px;height:7px;border-radius:50%;background:var(--amber);display:inline-block}

      .usrm-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
      .usrm-kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
      .usrm-kpi b{font:700 24px/1 var(--display);color:var(--ink);font-variant-numeric:tabular-nums}
      .usrm-kpi span{font-size:12.5px;color:var(--ink2)}
      .usrm-kpi.ok b{color:var(--ok)}
      .usrm-kpi.amber b{color:var(--amber)}
      .usrm-kpi.blue b{color:var(--blue-dk)}

      .usrm-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
      .usrm-search{position:relative;flex:1 1 240px;min-width:200px}
      .usrm-search input{width:100%;min-height:36px;padding:6px 12px 6px 34px;border:1px solid var(--line);border-radius:8px;background:var(--input-bg);font-size:13.5px}
      .usrm-search input:focus{border-color:var(--blue);outline:none;box-shadow:0 0 0 3px var(--blue-soft)}
      .usrm-search svg{position:absolute;left:10px;top:50%;transform:translateY(-50%);width:15px;height:15px;color:var(--ink2);pointer-events:none}
      .usrm-toolbar select{min-height:36px;padding:5px 10px;border:1px solid var(--line);border-radius:8px;background:var(--input-bg);font-size:13px;cursor:pointer}
      .usrm-toolbar-meta{font-size:12.5px;color:var(--ink2);margin-left:auto}

      .usrm-card-list{background:var(--card);border:1px solid var(--line);border-radius:12px;overflow:hidden}
      .usrm-tbl{width:100%;border-collapse:collapse}
      .usrm-tbl thead th{text-align:left;padding:11px 14px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink2);background:var(--surface-2);border-bottom:1px solid var(--line)}
      .usrm-tbl tbody tr{border-bottom:1px solid var(--line2);transition:background .12s}
      .usrm-tbl tbody tr:last-child{border-bottom:0}
      .usrm-tbl tbody tr:hover{background:var(--surface-hover)}
      .usrm-tbl tbody tr.inativo{opacity:.66}
      .usrm-tbl td{padding:12px 14px;vertical-align:middle}

      .usrm-person{display:flex;align-items:center;gap:12px;min-width:0}
      .usrm-person-txt{min-width:0;display:flex;flex-direction:column;gap:2px}
      .usrm-person-name{font-weight:700;font-size:14px;color:var(--ink);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .usrm-person-sub{font-size:12.5px;color:var(--ink2);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .usrm-chip-vinc{font-size:11px;font-weight:600;padding:1px 7px;border-radius:999px;background:var(--surface-2);border:1px solid var(--line);color:var(--ink2)}
      .usrm-chip-auth{font-size:11px;color:var(--ink2);opacity:.85}

      .usrm-av{border-radius:50%;color:#fff;font-family:var(--display);font-weight:700;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;border:2px solid var(--card);box-shadow:0 2px 6px rgba(15,23,42,.16)}
      .usrm-av img{width:100%;height:100%;object-fit:cover;display:block}
      .usrm-av-sm{width:34px;height:34px;font-size:12px}
      .usrm-av-md{width:40px;height:40px;font-size:14px}
      .usrm-av-lg{width:48px;height:48px;font-size:16px}

      .usrm-role{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;border:1px solid transparent;white-space:nowrap}
      .usrm-role.mestre{background:var(--purple-soft);color:var(--purple);border-color:var(--purple-bd)}
      .usrm-role.gestao{background:var(--blue-soft);color:var(--blue-dk);border-color:var(--blue-bd)}
      .usrm-role.coord{background:var(--ok-soft);color:var(--ok);border-color:var(--ok-bd)}
      .usrm-role.atend{background:var(--green-soft);color:var(--green);border-color:var(--green-bd)}
      .usrm-role.social{background:var(--amber-soft);color:var(--amber);border-color:var(--amber-bd)}
      .usrm-role.da{background:var(--warn-soft);color:var(--warn);border-color:var(--warn-bd)}
      .usrm-role.custom{background:var(--muted-bg);color:var(--ink);border-color:var(--line-strong)}

      .usrm-acesso-resumo{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .usrm-aba-cnt{font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--surface-2);border:1px solid var(--line);color:var(--ink)}
      .usrm-exc-tag{font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px}
      .usrm-exc-tag.plus{background:var(--green-soft);color:var(--green);border:1px solid var(--green-bd)}
      .usrm-exc-tag.minus{background:var(--danger-soft);color:var(--danger);border:1px solid var(--danger-bd)}

      .usrm-st{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px}
      .usrm-st.on{background:var(--green-soft);color:var(--green)}
      .usrm-st.off{background:var(--danger-soft);color:var(--danger)}
      .usrm-st::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}

      /* Drawer lateral */
      .usrm-backdrop{position:fixed;inset:0;background:rgba(8,14,28,.55);backdrop-filter:blur(2px);z-index:70;display:flex;justify-content:flex-end}
      .usrm-drawer{width:min(600px,100vw);height:100%;background:var(--card);border-left:1px solid var(--line);display:flex;flex-direction:column;box-shadow:-12px 0 36px rgba(8,14,28,.28)}
      .usrm-drw-head{padding:18px 22px 14px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:14px}
      .usrm-drw-top{display:flex;align-items:center;gap:12px}
      .usrm-drw-title{flex:1;min-width:0}
      .usrm-drw-title h3{margin:0;font:700 18px/1.2 var(--display);color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .usrm-drw-title .usrm-drw-sub{font-size:12.5px;color:var(--ink2);margin-top:2px}
      .usrm-drw-close{border:1px solid var(--line);background:var(--surface);color:var(--ink2);width:34px;height:34px;border-radius:8px;cursor:pointer;font-size:18px;display:inline-flex;align-items:center;justify-content:center}
      .usrm-drw-close:hover{background:var(--surface-hover);color:var(--ink)}

      .usrm-drw-tabs{display:flex;gap:6px}
      .usrm-drw-tab{flex:1;padding:8px 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:13px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;transition:all .12s}
      .usrm-drw-tab.on{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue-dk)}

      .usrm-drw-body{flex:1;overflow-y:auto;padding:20px 22px;display:flex;flex-direction:column;gap:16px}
      .usrm-fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
      .usrm-field{display:flex;flex-direction:column;gap:5px}
      .usrm-field.full{grid-column:1 / -1}
      .usrm-field label{font-size:12.5px;font-weight:600;color:var(--ink2)}
      .usrm-field input,.usrm-field select{width:100%;min-height:38px;padding:7px 11px;border:1px solid var(--line);border-radius:8px;background:var(--input-bg);color:var(--ink);font-size:14px}
      .usrm-field input:focus,.usrm-field select:focus{border-color:var(--blue);outline:none;box-shadow:0 0 0 3px var(--blue-soft)}
      .usrm-field input:disabled,.usrm-field select:disabled{opacity:.65;cursor:not-allowed}
      .usrm-hint{font-size:12px;color:var(--ink2);line-height:1.4}

      .usrm-info-box{padding:11px 13px;border-radius:9px;background:var(--surface-2);border:1px solid var(--line);font-size:12.5px;color:var(--ink2);line-height:1.45}
      .usrm-info-box.blue{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--ink)}
      .usrm-info-box.amber{background:var(--amber-soft);border-color:var(--amber-bd);color:var(--ink)}
      .usrm-err-box{padding:10px 12px;border-radius:8px;background:var(--danger-soft);border:1px solid var(--danger-bd);color:var(--danger);font-size:13px;font-weight:600}

      .usrm-sec-box{padding:14px;border:1px solid var(--line);border-radius:10px;background:var(--surface);display:flex;flex-direction:column;gap:10px}
      .usrm-sec-box.danger{border-color:var(--danger-bd);background:var(--danger-soft)}
      .usrm-sec-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .usrm-sec-head b{font-size:13.5px}

      .usrm-drw-foot{padding:14px 22px;border-top:1px solid var(--line);background:var(--surface);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .usrm-dirty{font-size:12.5px;color:var(--amber);font-weight:600;display:inline-flex;align-items:center;gap:6px}

      /* Permissões em cards por módulo */
      .usrm-perm-legenda{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--ink2)}
      .usrm-leg-item{display:inline-flex;align-items:center;gap:5px}
      .usrm-leg-dot{width:10px;height:10px;border-radius:3px;display:inline-block}
      .usrm-leg-dot.base{background:var(--blue-soft);border:1px solid var(--blue-bd)}
      .usrm-leg-dot.extra{background:var(--green-soft);border:1px solid var(--green-bd)}
      .usrm-leg-dot.bloq{background:var(--danger-soft);border:1px dashed var(--danger-bd)}

      .usrm-perm-grid{display:flex;flex-direction:column;gap:12px}
      .usrm-mod-card{border:1px solid var(--line);border-radius:10px;padding:12px 14px;background:var(--surface)}
      .usrm-mod-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--line2)}
      .usrm-mod-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--ink);display:inline-flex;align-items:center;gap:8px}
      .usrm-mod-acts{display:inline-flex;align-items:center;gap:6px}
      .usrm-link-btn{background:none;border:0;color:var(--blue-dk);font-size:12px;font-weight:600;cursor:pointer;padding:2px 6px;border-radius:5px}
      .usrm-link-btn:hover{background:var(--blue-soft)}

      .usrm-pills{display:flex;flex-wrap:wrap;gap:7px}
      .usrm-pill{display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border-radius:8px;border:1px solid var(--line);background:var(--input-bg);color:var(--ink2);font-size:13px;font-weight:500;cursor:pointer;user-select:none;transition:all .12s}
      .usrm-pill:hover:not(.locked){border-color:var(--blue)}
      .usrm-pill input{margin:0;width:14px;height:14px;min-height:0;cursor:inherit;accent-color:var(--blue)}
      .usrm-pill.on{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue-dk);font-weight:600}
      .usrm-pill.extra{background:var(--green-soft);border-color:var(--green-bd);color:var(--green);font-weight:600}
      .usrm-pill.extra input{accent-color:var(--green)}
      .usrm-pill.bloq{background:var(--danger-soft);border:1px dashed var(--danger-bd);color:var(--danger);text-decoration:line-through}
      .usrm-pill.locked{opacity:.78;cursor:default}
      .usrm-pill-tag{font-size:10px;font-weight:800;padding:1px 5px;border-radius:4px;text-decoration:none;display:inline-block}
      .usrm-pill.extra .usrm-pill-tag{background:var(--card);color:var(--green)}
      .usrm-pill.bloq .usrm-pill-tag{background:var(--card);color:var(--danger);text-decoration:none}

      /* Matriz de perfis */
      .usrm-mat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
      .usrm-mat-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px}
      .usrm-mat-card.changed{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue-soft)}
      .usrm-mat-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
      .usrm-mat-head h3{margin:0;font:700 16px/1.2 var(--display);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .usrm-mat-meta{font-size:12.5px;color:var(--ink2);margin-top:4px}
      .usrm-mat-fixed{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
      .usrm-mat-bar{position:sticky;bottom:14px;z-index:20;background:var(--card);border:1px solid var(--blue-bd);border-radius:12px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;box-shadow:0 8px 28px rgba(8,14,28,.22)}

      @media (max-width:960px){
        .usrm-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
        .usrm-mat-grid{grid-template-columns:1fr}
      }
      @media (max-width:760px){
        .usrm-fgrid{grid-template-columns:1fr}
        .usrm-tbl thead{display:none}
        .usrm-tbl tbody tr{display:grid;grid-template-columns:1fr;gap:8px;padding:12px 14px}
        .usrm-tbl td{padding:0;border:0}
      }
    `;
    const st = document.createElement("style");
    st.id = "qz-usuarios-styles";
    st.textContent = css;
    document.head.appendChild(st);
  }
