// 01 Atendimento > Meu to-do e Relatório das 20h (instrução 07).
// Tudo pela rota /api/m?r=tar/... (o servidor confere de quem é cada tarefa e quem configura o relatório).
(function () {
  if (window.__qzTar) return; window.__qzTar = true;

  const { esc, brCurta: br, br: brAno, somarDias, copiar } = QZ.fmt;
  const dataHora = iso => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const proximoDiaUtil = iso => {
    let x = iso || new Date().toISOString().slice(0, 10);
    do { x = somarDias(x, 1); } while ([0, 6].includes(new Date(x + "T12:00:00Z").getUTCDay()));
    return x;
  };
  const proximaSegunda = iso => {
    let x = iso || new Date().toISOString().slice(0, 10);
    do { x = somarDias(x, 1); } while (new Date(x + "T12:00:00Z").getUTCDay() !== 1);
    return x;
  };
  const api = QZ.criarApi("tar");
  let base = null;
  const carregarBase = async (forcar = false) => {
    if (!base || forcar) base = await api("inicio");
    return base;
  };
  const REP = { "": "Não repete", diaria: "Diária (dias úteis)", semanal: "Semanal", mensal: "Mensal" };
  const PRI = { baixa: "Baixa", normal: "Normal", alta: "Alta", urgente: "Urgente" };
  const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  if (!document.getElementById("qzTarCss")) {
    const st = document.createElement("style"); st.id = "qzTarCss";
    st.textContent = `
      .tr-h{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px}.tr-h h2{margin:0}.tr-h .sp{flex:1}
      .tr-sub{font-size:12.5px;color:var(--ink2)}
      .tr-seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}
      .tr-seg button{border:0;background:var(--card);padding:7px 14px;font:inherit;font-size:13.5px;cursor:pointer;color:var(--ink2)}
      .tr-seg button[aria-pressed="true"]{background:var(--blue);color:#fff}
      .tr-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:12px}
      .tr-add{display:grid;grid-template-columns:minmax(180px,2.2fr) minmax(140px,1.2fr) 130px 110px 150px auto;gap:8px;align-items:center}
      .tr-add.gestao{grid-template-columns:minmax(180px,2fr) minmax(130px,1.1fr) minmax(130px,1.1fr) 130px 100px 140px auto}
      @media(max-width:1000px){.tr-add,.tr-add.gestao{grid-template-columns:1fr 1fr}}
      .tr-list{display:flex;flex-direction:column}
      .tr-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 4px;border-top:1px solid var(--line2)}
      .tr-row:first-child{border-top:0}
      .tr-row.feita .tt{text-decoration:line-through;color:var(--ink2)}
      .tr-row.atrasada{background:var(--danger-soft)}
      .tr-row.privada:not(.feita){border-left:3.5px dashed var(--ink2);padding-left:10px;background:rgba(100,116,139,.06)}
      .tr-row.urgente:not(.feita){border-left:3.5px solid var(--purple);padding-left:10px;background:rgba(139,92,246,.07)}
      .tr-chk{width:22px;height:22px;border-radius:50%;border:2px solid var(--line-strong);background:var(--input-bg);cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:13px;color:#fff;padding:0}
      .tr-row.feita .tr-chk{background:var(--ok);border-color:var(--ok)}
      .tr-chk:hover{border-color:var(--blue)}
      .tr-meta{font-size:12.5px;color:var(--ink2);display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:2px}
      .tr-prazo-btn{border:1px solid transparent;background:transparent;color:var(--ink2);font:inherit;font-size:12.5px;padding:1px 6px;margin:-1px -6px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
      .tr-prazo-btn:hover{background:var(--blue-soft);border-color:var(--blue-bd);color:var(--blue)}
      .tr-tag{font-size:11.5px;padding:1px 8px;border-radius:20px;font-weight:600;white-space:nowrap}
      .tr-tag.atr{background:var(--danger-soft);color:var(--danger)}.tr-tag.urgente{background:var(--purple-soft);color:var(--purple);border:1px solid rgba(139,92,246,.32)}.tr-tag.alta{background:var(--amber-soft);color:var(--amber)}.tr-tag.baixa{background:var(--muted-bg);color:var(--ink2)}
      .tr-tag.priv{background:var(--muted-bg);color:var(--ink2);border:1px solid var(--line)}
      .tr-add-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px}
      .tr-priv-toggle{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--ink2);font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;user-select:none;transition:all .14s}
      .tr-priv-toggle:has(input:checked){background:var(--purple-soft);border-color:rgba(139,92,246,.42);color:var(--purple)}
      .tr-priv-toggle input{margin:0;accent-color:var(--purple);cursor:pointer}
      .tr-tag.rep{background:var(--blue-soft);color:var(--blue-dk)}.tr-tag.dono{background:var(--purple-soft);color:var(--purple)}.tr-tag.auto{background:var(--green-soft);color:var(--green)}
      .tr-tag.rep-pend{background:var(--amber-soft);color:var(--amber);border:1px solid var(--amber-bd)}
      .tr-tag.rep-rec{background:var(--danger-soft);color:var(--danger);border:1px solid var(--danger-bd,rgba(239,68,68,.35))}
      .tr-tag.rep-ok{background:var(--green-soft);color:var(--green)}
      .tr-rep-box{background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:12px;padding:12px 14px;margin-bottom:12px;display:flex;flex-direction:column;gap:8px}
      .tr-rep-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:700;color:var(--amber)}
      .tr-rep-item{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
      .tr-rep-row{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .tr-rep-info{flex:1;min-width:220px}
      .tr-rep-acts{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
      .tr-rep-motivo-form{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-top:6px;border-top:1px dashed var(--line2)}
      .tr-rep-motivo-form input{flex:1;min-width:200px;min-height:34px;padding:5px 10px;font-size:13px}
      .tr-rep-note{margin-top:4px;font-size:12px;color:var(--danger);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .tr-rep-hint{font-size:12px;color:var(--amber);background:var(--amber-soft);border:1px solid var(--amber-bd);border-radius:8px;padding:7px 10px}
      .tr-link-btn{background:none;border:0;padding:0;color:var(--blue-dk);font:600 12px var(--body);cursor:pointer}
      .tr-link-btn:hover{text-decoration:underline}
      .tr-act{display:flex;gap:6px}.tr-act .btn{padding:3px 10px;min-height:0;font-size:13px}
      .tr-edit{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;padding:12px 12px 12px 38px;border-top:1px dashed var(--line2);background:var(--surface);border-radius:0 0 8px 8px}
      .tr-edit label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--ink2)}.tr-edit .full{grid-column:1/-1}
      .tr-atalhos-data{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:2px}
      .tr-atalho-btn{border:1px solid var(--line);background:var(--input-bg);color:var(--ink2);font:inherit;font-size:11.5px;padding:2px 8px;border-radius:14px;cursor:pointer}
      .tr-atalho-btn:hover{border-color:var(--blue);color:var(--blue);background:var(--blue-soft)}
      .tr-vazio{padding:22px;text-align:center;color:var(--ink2);font-size:14px}
      .tr-pre{white-space:pre-wrap;font:13.5px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--green-soft);border:1px solid var(--green-bd);border-radius:10px;padding:12px 14px;margin:0 0 10px}
      .tr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
      .tr-grid label{display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--ink2)}
      .tr-dias{display:flex;gap:6px;flex-wrap:wrap}.tr-dias label{flex-direction:row;align-items:center;gap:4px;font-size:13px;color:var(--ink)}
      .tr-tbl{width:100%;border-collapse:collapse;font-size:13.5px}
      .tr-tbl th{font-size:12px;color:var(--ink2);font-weight:600;text-align:left;padding:7px;border-bottom:1px solid var(--line)}
      .tr-tbl td{padding:7px;border-bottom:1px solid var(--line2);vertical-align:top}
      .tr-st{font-size:12px;padding:2px 8px;border-radius:20px;font-weight:600}.tr-st.enviado{background:var(--green-soft);color:var(--green)}.tr-st.falha{background:var(--danger-soft);color:var(--danger)}.tr-st.parcial,.tr-st.enviando{background:var(--amber-soft);color:var(--amber)}`;
    document.head.appendChild(st);
  }

  // ======================================================================
  // MEU TO-DO
  // ======================================================================
  function minhas(ctx) {
    const el = ctx.el;
    let visao = "hoje", tipoFiltro = "", lista = [], repassesRecebidos = [], aberta = null, focoCampo = "titulo", apagar = null, recusandoId = null;
    const opClientes = (sel, nomeAtual) => {
      const tem = !sel || base.clientes.some(c => c.id === sel);
      const extra = !tem ? `<option value="${esc(sel)}" selected>${esc(nomeAtual || sel)}</option>` : "";
      return `<option value="">Sem cliente</option>${extra}${base.clientes.map(c => `<option value="${esc(c.id)}"${c.id === sel ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}`;
    };
    const opPessoas = (sel, vazio, nomeAtual) => {
      const tem = !sel || base.pessoas.some(p => p.login === sel);
      const extra = !tem ? `<option value="${esc(sel)}" selected>${esc(nomeAtual || sel)}</option>` : "";
      return `${vazio ? `<option value="">${vazio}</option>` : ""}${extra}${base.pessoas.map(p => `<option value="${esc(p.login)}"${p.login === sel ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}`;
    };
    const opObj = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${v}</option>`).join("");

    async function montar() {
      try { await carregarBase(true); } catch (e) { el.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
      const g = base.veTodas;
      const soPriv = Boolean(base.somentePrivada);
      const temEquipe = !soPriv && Array.isArray(base.pessoas) && base.pessoas.length > 1;
      const subTxt = soPriv
        ? "🔒 Lista pessoal privada — somente você vê estas tarefas e elas não entram no Relatório das 20h."
        : (g
          ? "Atividades da equipe e lembretes pessoais. Tarefas marcadas como 🔒 Privada ficam visíveis só para você e fora do Relatório das 20h."
          : "Atividades do dia e lembretes pessoais. Tarefas marcadas como 🔒 Privada ficam visíveis só para você e não entram no Relatório das 20h.");
      el.innerHTML = `<div class="tr-h"><div><h2>Meu to-do</h2><div class="tr-sub">${subTxt}</div></div><span class="sp"></span>
        ${g ? `<label class="tr-sub">Pessoa <select data-x="pessoa">${opPessoas("", "Todas as pessoas")}</select></label>` : ""}
        ${!soPriv ? `<div class="tr-seg" role="group" aria-label="Filtrar por visibilidade"><button type="button" data-tipo="" aria-pressed="true">Todas</button><button type="button" data-tipo="equipe" aria-pressed="false">📋 Equipe</button><button type="button" data-tipo="privadas" aria-pressed="false">🔒 Privadas</button></div>` : ""}
        <div class="tr-seg" role="group"><button type="button" data-v="hoje" aria-pressed="true">Hoje</button><button type="button" data-v="todas" aria-pressed="false">Todas</button><button type="button" data-v="concluidas" aria-pressed="false">Concluídas</button></div></div>
        <div data-box="repasses"></div>
        <form class="tr-card" data-x="add"><div class="tr-add${temEquipe ? " gestao" : ""}">
          <input data-a="titulo" maxlength="200" placeholder="${soPriv ? "Novo lembrete privado… (Enter para adicionar)" : "Nova tarefa… (Enter para adicionar)"}" aria-label="Título da tarefa">
          ${temEquipe ? `<select data-a="dono" aria-label="Responsável">${opPessoas("", g ? "Para quem? (padrão: você)" : "Responsável (padrão: você)")}</select>` : ""}
          <select data-a="cliente" aria-label="Cliente">${opClientes("")}</select>
          <input type="date" data-a="prazo" value="${base.hoje}" aria-label="Prazo">
          <select data-a="prioridade" aria-label="Prioridade">${opObj(PRI, "normal")}</select>
          <select data-a="repetir" aria-label="Repetir">${opObj(REP, "")}</select>
          <button class="btn primary" type="submit">Adicionar</button></div>
          <div class="tr-add-foot">
            ${soPriv
              ? `<span class="tr-tag priv">🔒 Privado · só você vê (fora do relatório)</span>`
              : `<label class="tr-priv-toggle" title="Só você vê esta tarefa e ela não entra no Relatório das 20h"><input type="checkbox" data-a="privada"> 🔒 Tarefa privada (só você vê, fora do relatório)</label>`}
            <span class="tr-sub" data-a="msg"></span>
          </div></form>
        <div class="tr-card"><div class="tr-list" data-box="lista"><div class="tr-vazio">Carregando…</div></div></div>`;
      const chkPrivAdd = el.querySelector('[data-a="privada"]');
      const selDonoAdd = el.querySelector('[data-a="dono"]');
      if (chkPrivAdd && selDonoAdd) {
        chkPrivAdd.addEventListener("change", () => {
          selDonoAdd.disabled = chkPrivAdd.checked;
          if (chkPrivAdd.checked) selDonoAdd.value = "";
        });
      }
      el.querySelector('[data-x="add"]').addEventListener("submit", async ev => {
        ev.preventDefault();
        const f = n => el.querySelector(`[data-a="${n}"]`);
        if (!f("titulo").value.trim()) { f("titulo").focus(); return; }
        const ehPriv = soPriv || Boolean(f("privada")?.checked);
        const b = { titulo: f("titulo").value, clienteId: f("cliente").value, prazo: f("prazo").value, prioridade: f("prioridade").value, repetir: f("repetir").value, privada: ehPriv };
        if (temEquipe && !ehPriv) b.dono = f("dono")?.value || (g ? fv("pessoa") : "") || base.login;
        try {
          const r = await api("tarefa.salvar", b);
          f("titulo").value = ""; f("msg").textContent = "";
          if (f("dono") && !g) f("dono").value = "";
          f("titulo").focus();
          let msg = ehPriv ? "Tarefa privada adicionada" : "Tarefa adicionada";
          if (r.acaoRepasse === "solicitado") msg = `Tarefa criada e enviada para aceite de ${r.tarefa?.repasse?.para?.nome || "colega"}`;
          else if (visao === "hoje" && b.prazo && b.prazo > base.hoje) msg = `Tarefa agendada para ${br(b.prazo)} (visível na aba Todas)`;
          ctx.toast(msg);
          carregar();
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
        } catch (e) { f("msg").textContent = e.message; ctx.toast(e.message); }
      });
      carregar();
    }
    const fv = n => el.querySelector(`[data-x="${n}"]`)?.value || "";
    async function carregar() {
      if (!base) return montar();
      try {
        const qs = `tarefas&visao=${visao}${fv("pessoa") ? "&pessoa=" + encodeURIComponent(fv("pessoa")) : ""}${tipoFiltro ? "&tipo=" + encodeURIComponent(tipoFiltro) : ""}`;
        const r = await api(qs);
        if (r.hoje) base.hoje = r.hoje;
        lista = r.tarefas || [];
        repassesRecebidos = Array.isArray(r.repassesRecebidos) ? r.repassesRecebidos : [];
      } catch (e) { el.querySelector('[data-box="lista"]').innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
      render();
    }
    function renderRepassesRecebidos() {
      const box = el.querySelector('[data-box="repasses"]');
      if (!box) return;
      if (!repassesRecebidos.length) { box.innerHTML = ""; return; }
      box.innerHTML = `<div class="tr-rep-box">
        <div class="tr-rep-head">
          <span>🤝 ${repassesRecebidos.length} atividade${repassesRecebidos.length === 1 ? "" : "s"} repassada${repassesRecebidos.length === 1 ? "" : "s"} aguardando seu aceite</span>
        </div>
        ${repassesRecebidos.map(r => {
          const meta = [
            `Repassada por <b>${esc(r.de?.nome || "Alguém")}</b>`,
            r.clienteNome ? esc(r.clienteNome) : "",
            r.prazo ? `Prazo ${br(r.prazo)}` : "Sem prazo",
            r.solicitadoEm ? dataHora(r.solicitadoEm) : "",
          ].filter(Boolean).join(" · ");
          const recAberto = recusandoId === r.tarefaId;
          return `<div class="tr-rep-item" data-rep-card="${esc(r.tarefaId)}">
            <div class="tr-rep-row">
              <div class="tr-rep-info">
                <div style="font-weight:700;color:var(--ink)">${esc(r.titulo)} ${r.prioridade && r.prioridade !== "normal" ? `<span class="tr-tag ${esc(r.prioridade)}">${PRI[r.prioridade] || esc(r.prioridade)}</span>` : ""}</div>
                <div class="tr-sub" style="margin-top:2px">${meta}</div>
                ${r.descricao ? `<div class="tr-sub" style="margin-top:4px;white-space:pre-wrap;color:var(--ink)">${esc(r.descricao)}</div>` : ""}
              </div>
              <div class="tr-rep-acts">
                <button class="btn small primary" type="button" data-rep-aceitar="${esc(r.tarefaId)}">✓ Aceitar</button>
                <button class="btn small" type="button" data-rep-recusar-abrir="${esc(r.tarefaId)}" style="color:var(--danger);border-color:var(--danger-bd,var(--line))">✕ Recusar</button>
              </div>
            </div>
            ${recAberto ? `<form class="tr-rep-motivo-form" data-rep-recusar-form="${esc(r.tarefaId)}">
              <input type="text" data-rep-motivo maxlength="300" placeholder="Motivo da recusa (opcional)…">
              <button class="btn small" type="submit" style="background:var(--danger);border-color:var(--danger);color:#fff">Confirmar recusa</button>
              <button class="btn small" type="button" data-rep-recusar-fechar>Cancelar</button>
            </form>` : ""}
          </div>`;
        }).join("")}
      </div>`;
      const fRec = box.querySelector("[data-rep-recusar-form]");
      if (fRec) {
        const inp = fRec.querySelector("[data-rep-motivo]");
        if (inp) setTimeout(() => inp.focus(), 10);
        fRec.addEventListener("submit", async ev => {
          ev.preventDefault();
          const tid = fRec.dataset.repRecusarForm;
          const motivo = inp ? inp.value.trim() : "";
          const btnSub = fRec.querySelector('button[type="submit"]');
          if (btnSub) btnSub.disabled = true;
          try {
            await api("tarefa.repasse.responder", { id: tid, decisao: "recusar", motivo });
            recusandoId = null;
            ctx.toast("Repasse recusado. Quem enviou foi notificado.");
            carregar();
            if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
          } catch (e) { ctx.toast(e.message); if (btnSub) btnSub.disabled = false; }
        });
      }
    }
    function atalhosPrazoHtml() {
      const h = base.hoje;
      const amanha = somarDias(h, 1);
      const proxUtil = proximoDiaUtil(h);
      const proxSeg = proximaSegunda(h);
      const mais7 = somarDias(h, 7);
      const botoes = [
        ["Hoje", h],
        ["Amanhã", amanha],
        ...(proxUtil !== amanha ? [[`Próx. dia útil (${br(proxUtil)})`, proxUtil]] : []),
        ...(proxSeg !== amanha && proxSeg !== proxUtil ? [[`Próx. seg (${br(proxSeg)})`, proxSeg]] : []),
        [`+7 dias (${br(mais7)})`, mais7],
        ["Sem prazo", ""],
      ];
      return `<div class="tr-atalhos-data"><span class="tr-sub" style="font-size:11.5px">Reprogramar:</span>${botoes.map(([rotulo, val]) => `<button type="button" class="tr-atalho-btn" data-prazo-set="${val}">${rotulo}</button>`).join("")}</div>`;
    }
    function linha(t) {
      const feita = t.status === "concluida";
      const rep = t.repasse || null;
      const repPend = rep?.status === "pendente" && rep.para?.nome;
      const repRec = rep?.status === "recusado" && rep.para?.nome;
      const repAceito = rep?.status === "aceito" && rep.de?.nome;
      const tags = [
        t.privada ? `<span class="tr-tag priv" title="Visível somente para você · não entra no Relatório das 20h">🔒 Privada</span>` : "",
        t.atrasada ? `<span class="tr-tag atr">Atrasada há ${t.diasAtraso} dia${t.diasAtraso > 1 ? "s" : ""}</span>` : "",
        t.prioridade !== "normal" ? `<span class="tr-tag ${t.prioridade}">${PRI[t.prioridade]}</span>` : "",
        t.repetir ? `<span class="tr-tag rep">↻ ${REP[t.repetir]}</span>` : "",
        t.origem && t.origem !== "manual" ? `<span class="tr-tag auto">Automática</span>` : "",
        base.veTodas && !t.privada ? `<span class="tr-tag dono">${esc(t.dono?.nome || "")}</span>` : "",
        repPend ? `<span class="tr-tag rep-pend">⏳ Aguardando aceite de ${esc(rep.para.nome)}</span>` : "",
        repRec ? `<span class="tr-tag rep-rec">✕ Recusada por ${esc(rep.para.nome)}</span>` : "",
        repAceito ? `<span class="tr-tag rep-ok">🤝 Repassada por ${esc(rep.de.nome)}</span>` : "",
      ].join("");
      const prazoBtn = `<button type="button" class="tr-prazo-btn" data-t="reprogramar" title="Clique para reprogramar a data">${t.prazo ? `Prazo ${br(t.prazo)}` : "Sem prazo"} ✎</button>`;
      const meta = [t.clienteNome ? `<span>${esc(t.clienteNome)}</span>` : "", prazoBtn, feita ? `<span>Concluída em ${dataHora(t.concluidaEm)}</span>` : ""].filter(Boolean).join("<span>·</span>");
      const notaRecusa = repRec
        ? `<div class="tr-rep-note"><span><b>${esc(rep.para.nome)}</b> recusou o repasse${rep.motivoRecusa ? `: "${esc(rep.motivoRecusa)}"` : ""}.</span><button type="button" class="tr-link-btn" data-t="dispensar-repasse">Dispensar aviso</button></div>`
        : "";
      const donoSelect = repPend && rep.para?.login ? rep.para.login : t.dono?.login;
      const donoSelectNome = repPend && rep.para?.nome ? rep.para.nome : t.dono?.nome;
      const soPriv = Boolean(base.somentePrivada);
      const temEquipe = !soPriv && Array.isArray(base.pessoas) && base.pessoas.length > 1;
      const souDono = String(t.dono?.login || "").trim().toLowerCase() === String(base.login || "").trim().toLowerCase();
      const podeAlternarPriv = !soPriv && souDono && (!t.origem || t.origem === "manual");
      return `<div class="tr-row${feita ? " feita" : ""}${t.atrasada ? " atrasada" : ""}${t.privada ? " privada" : ""}${t.prioridade === "urgente" ? " urgente" : ""}" data-id="${esc(t.id)}">
        <button class="tr-chk" type="button" data-t="${feita ? "reabrir" : "concluir"}" title="${feita ? "Reabrir" : "Concluir"}" aria-label="${feita ? "Reabrir" : "Concluir"} ${esc(t.titulo)}">${feita ? "✓" : ""}</button>
        <div><div class="tt">${esc(t.titulo)}</div><div class="tr-meta">${meta}${tags}</div>${t.descricao ? `<div class="tr-sub" style="margin-top:3px;white-space:pre-wrap">${esc(t.descricao)}</div>` : ""}${notaRecusa}</div>
        <div class="tr-act">${apagar === t.id ? `<button class="btn" type="button" data-t="excluir-sim" style="color:var(--danger)">Excluir mesmo</button><button class="btn" type="button" data-t="excluir-nao">Não</button>`
          : `${repPend ? `<button class="btn" type="button" data-t="cancelar-repasse" title="Cancelar pedido de repasse">Cancelar repasse</button>` : ""}<button class="btn" type="button" data-t="editar">${aberta === t.id ? "Fechar" : "Editar"}</button><button class="btn" type="button" data-t="excluir" title="Excluir">✕</button>`}</div></div>
        ${aberta === t.id ? `<form class="tr-edit" data-edit-tar="${esc(t.id)}">
          <label class="full">Título<input data-e="titulo" maxlength="200" value="${esc(t.titulo)}"></label>
          <label class="full">Descrição (opcional)<textarea data-e="descricao" rows="2">${esc(t.descricao || "")}</textarea></label>
          ${!soPriv && (temEquipe || base.veTodas) ? `<label>Responsável (repassar)<select data-e="dono"${t.privada ? " disabled" : ""}>${opPessoas(donoSelect, "", donoSelectNome)}</select></label>` : ""}
          <label>Cliente<select data-e="cliente">${opClientes(t.clienteId, t.clienteNome)}</select></label>
          <label>Prazo (data)<input type="date" data-e="prazo" value="${esc(t.prazo || "")}"></label>
          <label>Prioridade<select data-e="prioridade">${opObj(PRI, t.prioridade)}</select></label>
          <label>Repetir<select data-e="repetir">${opObj(REP, t.repetir || "")}</select></label>
          ${podeAlternarPriv ? `<div class="full"><label class="tr-priv-toggle"><input type="checkbox" data-e="privada"${t.privada ? " checked" : ""}> 🔒 Tarefa privada (só você vê e não entra no Relatório das 20h)</label></div>` : ""}
          ${repPend ? `<div class="full tr-rep-hint">⏳ Aguardando aceite de <b>${esc(rep.para.nome)}</b>. Para cancelar o repasse, volte para <b>${esc(t.dono?.nome || "você")}</b> ou escolha outra pessoa para redirecionar.</div>`
            : (temEquipe && !feita && !t.privada ? `<div class="full tr-sub">Dica: ao trocar o responsável, a pessoa escolhida recebe uma notificação para aceitar ou recusar a atividade.</div>` : "")}
          <div class="full">${atalhosPrazoHtml()}</div>
          <div class="full" style="display:flex;gap:8px;align-items:center;margin-top:2px"><button class="btn primary" type="submit" data-e="salvar">Salvar alterações</button><button class="btn" type="button" data-t="cancelar">Cancelar</button><span class="tr-sub" data-e="msg" style="color:var(--danger)"></span></div></form>` : ""}`;
    }
    function render() {
      el.querySelectorAll("[data-v]").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === visao));
      el.querySelectorAll("[data-tipo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tipo === tipoFiltro));
      renderRepassesRecebidos();
      const box = el.querySelector('[data-box="lista"]');
      const vazio = tipoFiltro === "privadas"
        ? "Nenhuma tarefa privada neste filtro."
        : { hoje: "Nada para hoje. Tarefas com prazo hoje, atrasadas ou sem prazo aparecem aqui.", todas: "Nenhuma tarefa ainda.", concluidas: "Nenhuma tarefa concluída nos últimos 30 dias." }[visao];
      box.innerHTML = lista.length ? lista.map(linha).join("") : `<div class="tr-vazio">${vazio}</div>`;
      const f = box.querySelector("[data-edit-tar]");
      if (f) {
        const alvoFoco = f.querySelector(`[data-e="${focoCampo}"]`) || f.querySelector('[data-e="titulo"]');
        if (alvoFoco) setTimeout(() => alvoFoco.focus(), 10);
        const chkPrivEd = f.querySelector('[data-e="privada"]');
        const selDonoEd = f.querySelector('[data-e="dono"]');
        if (chkPrivEd && selDonoEd) {
          chkPrivEd.addEventListener("change", () => {
            selDonoEd.disabled = chkPrivEd.checked;
            if (chkPrivEd.checked) selDonoEd.value = base.login;
          });
        }
        f.addEventListener("submit", async ev => {
          ev.preventDefault();
          const e = n => f.querySelector(`[data-e="${n}"]`);
          const id = f.dataset.editTar;
          const tAntiga = lista.find(x => x.id === id);
          const b = { id, titulo: e("titulo").value, descricao: e("descricao").value, clienteId: e("cliente").value, prazo: e("prazo").value, prioridade: e("prioridade").value, repetir: e("repetir").value };
          if (e("privada")) b.privada = Boolean(e("privada").checked);
          if (e("dono") && !b.privada) b.dono = e("dono").value;
          const btnSalvar = e("salvar");
          if (btnSalvar) btnSalvar.disabled = true;
          try {
            const r = await api("tarefa.salvar", b);
            aberta = null;
            const mudouPrazo = b.prazo !== (tAntiga?.prazo || "");
            let msg = "Tarefa salva";
            if (r.acaoRepasse === "solicitado") msg = `Alterações salvas. Repasse enviado para aceite de ${r.tarefa?.repasse?.para?.nome || "colega"}!`;
            else if (r.acaoRepasse === "cancelado") msg = "Repasse cancelado e tarefa salva";
            else if (visao === "hoje" && b.prazo && b.prazo > base.hoje) msg = `Tarefa reprogramada para ${br(b.prazo)} (visível na aba Todas)`;
            else if (mudouPrazo && b.prazo) msg = `Tarefa reprogramada para ${br(b.prazo)}`;
            else if (mudouPrazo && !b.prazo) msg = "Tarefa salva sem prazo";
            ctx.toast(msg);
            carregar();
            if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
          } catch (er) {
            if (btnSalvar) btnSalvar.disabled = false;
            e("msg").textContent = er.message;
            ctx.toast(er.message);
          }
        });
      }
    }
    el.addEventListener("click", async ev => {
      const btnTipo = ev.target.closest("[data-tipo]");
      if (btnTipo) { tipoFiltro = btnTipo.dataset.tipo || ""; aberta = null; carregar(); return; }
      const v = ev.target.closest("[data-v]")?.dataset.v;
      if (v) { visao = v; aberta = null; carregar(); return; }
      const btnAcRep = ev.target.closest("[data-rep-aceitar]");
      if (btnAcRep) {
        const tid = btnAcRep.dataset.repAceitar;
        btnAcRep.disabled = true;
        try {
          await api("tarefa.repasse.responder", { id: tid, decisao: "aceitar" });
          recusandoId = null;
          ctx.toast("Atividade aceita e adicionada ao seu Meu to-do!");
          carregar();
          if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
        } catch (e) { ctx.toast(e.message); btnAcRep.disabled = false; }
        return;
      }
      const btnRecAbr = ev.target.closest("[data-rep-recusar-abrir]");
      if (btnRecAbr) {
        const tid = btnRecAbr.dataset.repRecusarAbrir;
        recusandoId = recusandoId === tid ? null : tid;
        renderRepassesRecebidos();
        return;
      }
      if (ev.target.closest("[data-rep-recusar-fechar]")) {
        recusandoId = null;
        renderRepassesRecebidos();
        return;
      }
      const atalho = ev.target.closest("[data-prazo-set]");
      if (atalho) {
        const form = atalho.closest("[data-edit-tar]");
        const inp = form?.querySelector('[data-e="prazo"]');
        if (inp) { inp.value = atalho.dataset.prazoSet; inp.focus(); }
        return;
      }
      const t = ev.target.closest("[data-t]")?.dataset.t; if (!t) return;
      const id = ev.target.closest("[data-id],[data-edit-tar]")?.dataset.id || ev.target.closest("[data-edit-tar]")?.dataset.editTar;
      if (t === "editar") { aberta = aberta === id ? null : id; focoCampo = "titulo"; apagar = null; render(); return; }
      if (t === "reprogramar") { aberta = id; focoCampo = "prazo"; apagar = null; render(); return; }
      if (t === "cancelar") { aberta = null; render(); return; }
      if (t === "excluir") { apagar = id; render(); return; }
      if (t === "excluir-nao") { apagar = null; render(); return; }
      ev.target.disabled = true;
      try {
        if (t === "concluir") { const r = await api("tarefa.concluir", { id }); ctx.toast(r.proxima ? `Concluída. Próxima em ${br(r.proxima.prazo)}` : "Tarefa concluída"); }
        if (t === "reabrir") { await api("tarefa.reabrir", { id }); ctx.toast("Tarefa reaberta"); }
        if (t === "excluir-sim") { await api("tarefa.excluir", { id }); apagar = null; ctx.toast("Tarefa excluída"); }
        if (t === "cancelar-repasse") { await api("tarefa.repasse.cancelar", { id }); ctx.toast("Repasse cancelado"); }
        if (t === "dispensar-repasse") { await api("tarefa.repasse.dispensar", { id }); }
        carregar();
        if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
      } catch (e) { ctx.toast(e.message); ev.target.disabled = false; }
    });
    el.addEventListener("change", ev => { if (ev.target.dataset.x === "pessoa") carregar(); });
    if (!window._qzTarAtualizadasBound) {
      window._qzTarAtualizadasBound = true;
      window.addEventListener("qz:tarefas-atualizadas", () => { if (base && !el.hidden) carregar(); });
    }
    return async () => {
      if (!base) return montar();
      try { await carregarBase(true); } catch {}
      return carregar();
    };
  }

  // ======================================================================
  // RELATÓRIO DAS 20H (configuração, prévia e histórico: Mestre e gestão)
  // ======================================================================
  function relatorio(ctx) {
    const el = ctx.el;
    let ultimaPrevia = null, ultimoHistorico = [], histAberto = null;
    function renderHistorico() {
      const box = el.querySelector('[data-box="hist"]'); if (!box) return;
      if (!ultimoHistorico.length) { box.innerHTML = `<div class="tr-vazio">Nenhum envio ainda.</div>`; return; }
      box.innerHTML = `<table class="tr-tbl"><thead><tr><th>Dia</th><th>Tipo</th><th>Status</th><th>Mensagens</th><th>Quando</th><th>Erro</th><th style="text-align:right">Relatório</th></tr></thead><tbody>
        ${ultimoHistorico.map((x, idx) => {
          const aberto = histAberto === idx;
          const msgs = Array.isArray(x.mensagens) ? x.mensagens : [];
          return `<tr>
            <td>${brAno(x.data)}</td>
            <td>${x.tipo === "teste" ? "Teste" + (x.por ? " (" + esc(x.por.nome) + ")" : "") : x.somenteTeste ? "Diário (só nº de teste)" : "Diário"}</td>
            <td><span class="tr-st ${esc(x.status)}">${esc(x.status)}</span></td>
            <td>${x.partes || msgs.length || ""}</td>
            <td>${dataHora(x.fim || x.em || x.inicio)}</td>
            <td class="tr-sub">${esc(x.erro || (x.resultados || []).find(r => !r.ok)?.erro || "")}</td>
            <td style="text-align:right;white-space:nowrap"><button class="btn small" type="button" data-x="ver-hist" data-hidx="${idx}">${aberto ? "Ocultar" : "Ver relatório"}</button></td>
          </tr>${aberto ? `<tr><td colspan="7" style="background:var(--surface);padding:12px 14px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap">
              <b style="font-size:13.5px">Relatório de ${brAno(x.data)} (${x.tipo === "teste" ? "Envio de teste" : "Envio diário"})</b>
              <div style="display:flex;gap:6px">
                <button class="btn small primary" type="button" data-x="copiar-hist" data-hidx="${idx}">Copiar este relatório</button>
                <button class="btn small" type="button" data-x="ver-hist" data-hidx="${idx}">Fechar</button>
              </div>
            </div>
            ${msgs.map(m => `<pre class="tr-pre" style="margin-bottom:8px">${esc(m)}</pre>`).join("")}
          </td></tr>` : ""}`;
        }).join("")}</tbody></table>`;
    }
    async function carregar() {
      let c, p, h;
      try { [c, p, h] = await Promise.all([api("relatorio.config"), api("relatorio.previa"), api("relatorio.historico")]); }
      catch (e) { el.innerHTML = `<div class="note warn">${esc(e.message)}</div>`; return; }
      ultimaPrevia = p; ultimoHistorico = h.historico || []; histAberto = null;
      const cfg = c.config;
      el.innerHTML = `<div class="tr-h"><div><h2>Relatório das 20h</h2><div class="tr-sub">Resumo diário no WhatsApp do Meu to-do (lista pessoal, não é tarefa de produção) e pendências.</div></div></div>
        ${c.whatsapp ? "" : `<div class="note warn" style="margin-bottom:12px"><b>Envio automático via API aguardando credenciais na Vercel</b> (faltam <code>WHATSAPP_API_URL</code> e <code>WHATSAPP_TOKEN</code>).<br>O envio manual está liberado: use o botão <b>Copiar relatório</b> abaixo para colar no WhatsApp a qualquer momento.</div>`}
        ${c.producao ? "" : `<div class="note" style="margin-bottom:12px">Este é um ambiente de teste: o envio automático vai só para o número de teste, nunca para o destino real.</div>`}
        <form class="tr-card" data-x="cfg"><h3 style="margin:0 0 10px;font-size:15px">Configuração</h3><div class="tr-grid">
          <label style="flex-direction:row;align-items:center;gap:8px;color:var(--ink)"><input type="checkbox" data-c="ativo"${cfg.ativo ? " checked" : ""}> Envio automático ligado</label>
          <label>Horário (Fortaleza)<select data-c="hora">${c.horas.map(x => `<option${x === cfg.hora ? " selected" : ""}>${x}</option>`).join("")}</select></label>
          <div><div class="tr-sub" style="margin-bottom:4px">Dias</div><div class="tr-dias">${DIAS.map((d, i) => `<label><input type="checkbox" data-dia="${i}"${cfg.dias.includes(i) ? " checked" : ""}> ${d}</label>`).join("")}</div></div>
          <label>Destino (números com DDI e DDD, separados por vírgula)<input data-c="destino" value="${esc(cfg.destino)}" placeholder="${c.destinoVercel.length ? "Vazio = o da Vercel (" + esc(c.destinoVercel.join(", ")) + ")" : "Ex.: 5585999999999 ou id-do-grupo@g.us"}"></label>
          <label>Número de teste (para onde vai o botão de teste)<input data-c="numeroTeste" value="${esc(cfg.numeroTeste)}" placeholder="${c.testeVercel.length ? "Vazio = o da Vercel (" + esc(c.testeVercel.join(", ")) + ")" : "Ex.: 5585999999999 ou id-do-grupo@g.us"}"></label></div>
          <p class="tr-sub" style="margin:10px 0 0">O envio sai na primeira passada da rotina depois do horário escolhido (a Vercel passa uma vez por hora; pode chegar até cerca de 1 hora depois). Nunca sai duas vezes no mesmo dia.</p>
          <div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button class="btn primary" type="submit">Salvar configuração</button><span class="tr-sub" data-c="msg" style="color:var(--danger)"></span></div></form>
        <div class="tr-card"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><h3 style="margin:0;font-size:15px">Prévia do relatório de hoje</h3><span class="tr-sub">${p.partes.length > 1 ? `${p.partes.length} mensagens (dividido para caber no WhatsApp)` : "1 mensagem"}</span><span style="flex:1"></span>
          <button class="btn primary" type="button" data-x="copiar-tudo">Copiar relatório</button>
          <button class="btn" type="button" data-x="teste"${c.whatsapp ? "" : " disabled"} title="${c.whatsapp ? "Enviar teste para o número de teste" : "Requer WHATSAPP_API_URL e WHATSAPP_TOKEN na Vercel"}">Enviar agora (teste)</button>
          <button class="btn" type="button" data-x="enviar-oficial"${c.whatsapp ? "" : " disabled"} title="${c.whatsapp ? "Enviar relatório oficial do dia para os números de Destino" : "Requer WHATSAPP_API_URL e WHATSAPP_TOKEN na Vercel"}">Enviar relatório oficial</button><span class="tr-sub" data-x="tmsg" style="color:var(--danger)"></span></div>
          ${p.partes.map((x, idx) => `<div style="margin-bottom:12px"><pre class="tr-pre">${esc(x)}</pre>${p.partes.length > 1 ? `<div style="margin-top:4px;display:flex;justify-content:flex-end"><button class="btn small" type="button" data-x="copiar-parte" data-idx="${idx}">Copiar parte ${idx + 1}</button></div>` : ""}</div>`).join("")}</div>
        <div class="tr-card"><h3 style="margin:0 0 10px;font-size:15px">Histórico de envios</h3><div data-box="hist"></div></div>`;
      renderHistorico();



      el.querySelector('[data-x="cfg"]').addEventListener("submit", async ev => {
        ev.preventDefault();
        const q = n => el.querySelector(`[data-c="${n}"]`);
        const ativo = q("ativo").checked;
        const destino = q("destino").value.trim();
        if (ativo && !destino && !c.destinoVercel.length) {
          q("msg").textContent = "Para ligar o envio automático, preencha os números de destino.";
          q("destino").focus();
          return;
        }
        q("msg").textContent = "";
        const b = { ativo, hora: q("hora").value, dias: [...el.querySelectorAll("[data-dia]")].filter(x => x.checked).map(x => +x.dataset.dia), destino, numeroTeste: q("numeroTeste").value };
        try { await api("relatorio.config.salvar", b); ctx.toast("Configuração salva"); carregar(); } catch (e) { q("msg").textContent = e.message; }
      });
    }
    el.addEventListener("click", async ev => {
      const btn = ev.target.closest("[data-x]");
      if (!btn || !ultimaPrevia) return;
      const x = btn.dataset.x;
      if (x === "copiar-tudo") {
        const texto = ultimaPrevia.partes.join("\n\n---\n\n");
        const ok = await copiar(texto);
        ctx.toast(ok ? "Relatório copiado! Cole no WhatsApp." : "Não foi possível copiar. Selecione o texto manualmente.");
        return;
      }
      if (x === "copiar-parte") {
        const idx = Number(btn.dataset.idx);
        const texto = ultimaPrevia.partes[idx] || "";
        const ok = await copiar(texto);
        ctx.toast(ok ? `Parte ${idx + 1} copiada!` : "Não foi possível copiar.");
        return;
      }
      if (x === "teste") {
        btn.disabled = true; el.querySelector('[data-x="tmsg"]').textContent = "Enviando…";
        try { const r = await api("relatorio.teste", {}); ctx.toast(`Teste enviado (${r.partes} mensagem${r.partes > 1 ? "s" : ""})`); carregar(); }
        catch (e) { el.querySelector('[data-x="tmsg"]').textContent = e.message; btn.disabled = false; }
        return;
      }
      if (x === "ver-hist") {
        const idx = Number(btn.dataset.hidx);
        if (histAberto === idx) { histAberto = null; renderHistorico(); return; }
        const item = ultimoHistorico[idx]; if (!item) return;
        if (!Array.isArray(item.mensagens) || !item.mensagens.length) {
          btn.disabled = true; btn.textContent = "Carregando…";
          try {
            const r = await api("relatorio.ver", { id: item.id, tipo: item.tipo, data: item.data });
            item.mensagens = r.mensagens || [];
          } catch (e) { ctx.toast(e.message); btn.disabled = false; btn.textContent = "Ver relatório"; return; }
        }
        histAberto = idx;
        renderHistorico();
        return;
      }
      if (x === "copiar-hist") {
        const idx = Number(btn.dataset.hidx);
        const item = ultimoHistorico[idx];
        const texto = (item?.mensagens || []).join("\n\n---\n\n");
        const ok = await copiar(texto);
        ctx.toast(ok ? "Relatório do histórico copiado!" : "Não foi possível copiar.");
        return;
      }
      if (x === "enviar-oficial") {
        if (!confirm("Enviar agora o relatório oficial de hoje para os números de Destino configurados?")) return;
        btn.disabled = true; el.querySelector('[data-x="tmsg"]').textContent = "Enviando relatório oficial…";
        try { const r = await api("relatorio.enviar", {}); ctx.toast(`Relatório oficial enviado (${r.partes} mensagem${r.partes > 1 ? "s" : ""})`); carregar(); }
        catch (e) { el.querySelector('[data-x="tmsg"]').textContent = e.message; btn.disabled = false; }
        return;
      }
    });
    return carregar;
  }

  const MONTAR = { tarefas: minhas, relatorio20h: relatorio };
  Object.entries(MONTAR).forEach(([id, montar]) => {
    let recarregar = null;
    QZ.modulo({ id, iniciar(ctx) { if (!ctx.el) return; recarregar = montar(ctx); if (!ctx.el.hidden) recarregar(); }, aoMostrar() { if (recarregar) recarregar(); } });
  });
})();
