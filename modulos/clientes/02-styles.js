// Cadastro único de clientes (Task #24) — 02-styles.js: estilos Master-Detail e sub-abas.
function ccInjetarEstilos() {
  if (document.getElementById("cc-styles")) return;
  const st = document.createElement("style");
  st.id = "cc-styles";
  st.textContent = `
    .cc-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
    .cc-head h2{margin:0;font:700 20px/1.2 var(--display)}
    .cc-sub{font-size:12.5px;color:var(--ink2)}
    .cc-layout{display:grid;grid-template-columns:305px minmax(0,1fr);gap:14px;align-items:start}
    @media(max-width:900px){.cc-layout{grid-template-columns:1fr}}
    .cc-side{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px;position:sticky;top:14px}
    .cc-side-f{display:flex;flex-direction:column;gap:7px}
    .cc-clist{display:flex;flex-direction:column;gap:6px;max-height:64vh;overflow:auto;margin-top:10px;scrollbar-width:thin}
    .cc-cbtn{display:flex;flex-direction:column;gap:4px;text-align:left;width:100%;padding:9px 10px;border:1px solid var(--line2);border-radius:9px;background:var(--surface);cursor:pointer;color:var(--ink);font:inherit;transition:border-color .15s,background .15s}
    .cc-cbtn:hover{border-color:var(--blue)}
    .cc-cbtn.sel{border-color:var(--blue);background:var(--blue-soft)}
    .cc-cbtn.inativo{opacity:.72}
    .cc-cmeta{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;color:var(--ink2)}
    .cc-bars{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:2px}
    .cc-bar-wrap{display:flex;flex-direction:column;gap:2px;font-size:10.5px;color:var(--ink2)}
    .cc-bar{height:4px;background:var(--line2);border-radius:99px;overflow:hidden}
    .cc-bar i{display:block;height:100%;border-radius:99px}
    .cc-main{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;min-width:0}
    .cc-cli-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--line2);margin-bottom:14px}
    .cc-cli-top h3{margin:0;font:700 19px/1.2 var(--display)}
    .cc-subtabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);margin-bottom:16px;padding-bottom:8px}
    .cc-subtabs button{border:1px solid var(--line);background:var(--surface);color:var(--ink2);font:600 13px var(--body);padding:7px 12px;border-radius:9px;cursor:pointer;transition:all .15s}
    .cc-subtabs button:hover{border-color:var(--blue);color:var(--ink)}
    .cc-subtabs button[aria-selected="true"]{background:var(--blue);border-color:var(--blue);color:#fff}
    .cc-sec{border:1px solid var(--line);border-radius:10px;padding:13px 14px;background:var(--surface);margin-bottom:14px}
    .cc-sec h4{margin:0 0 10px;font:700 14px/1.2 var(--display);display:flex;align-items:center;gap:6px}
    .cc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
    .cc-fld{display:flex;flex-direction:column;gap:4px}
    .cc-fld.full{grid-column:1/-1}
    .cc-fld label{font-size:12px;font-weight:700;color:var(--ink2)}
    .cc-fld input,.cc-fld select,.cc-fld textarea{width:100%;box-sizing:border-box}
    .cc-link-row{display:flex;gap:6px;align-items:center}
    .cc-link-row input{flex:1;min-width:0}
    .cc-contatos-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
    .cc-contato-card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
    .cc-contato-card b{font-size:13.5px;display:flex;align-items:center;gap:6px}
    .cc-acessos-box{background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:10px;padding:12px 14px;margin-top:10px}
    .cc-acessos-box b{color:var(--amber);font-size:13px}
    .cc-ia{background:var(--blue-soft);border:1.5px dashed var(--blue);border-radius:10px;padding:12px 14px;margin-bottom:14px}
    .cc-bri-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}
    .cc-bri-sec{display:flex;flex-direction:column;gap:4px;background:var(--surface);border:1px solid var(--line2);border-radius:8px;padding:10px 12px}
    .cc-bri-sec label{font-weight:700;font-size:13px;color:var(--ink)}
    .cc-bri-sec small{font-size:11.5px;color:var(--ink2);line-height:1.35}
    .cc-bri-sec textarea{min-height:84px;resize:vertical;font-size:13px;line-height:1.45}
    .cc-ver{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 11px;border:1px solid var(--line2);border-radius:8px;background:var(--surface)}
    .cc-tbl{width:100%;border-collapse:collapse;font-size:13px}
    .cc-tbl th{font-size:12px;color:var(--ink2);text-align:left;padding:7px 8px;border-bottom:1px solid var(--line)}
    .cc-tbl td{padding:7px 8px;border-bottom:1px solid var(--line2)}
    .cc-bar-acts{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}
  `;
  document.head.appendChild(st);
}
