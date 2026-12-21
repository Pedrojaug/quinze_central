// Central Unificada de Notificações e Pop-up de Avisos ("Li e entendi" / "Ler depois").
// Compartilhada por todos os módulos (/app), tela inicial (index.html) e páginas auxiliares (/pop, /suporte, /dev).
(function () {
  if (window.QZ_Notif) return;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brDataHora = iso => {
    if (!iso) return "";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  };
  const brData = iso => {
    const s = String(iso || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : "";
  };

  function injetarEstilos() {
    if (document.getElementById("qzNotifGlobalCss")) return;
    const st = document.createElement("style");
    st.id = "qzNotifGlobalCss";
    st.textContent = `
      .qz-notif-wrap{position:relative;display:inline-flex;align-items:center}
      .qz-notif-btn{position:relative;transition:all .15s ease}
      .qz-notif-btn.has-unread{background:var(--amber-soft);border-color:var(--amber-bd);color:var(--amber)}
      .qz-notif-badge{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:999px;background:#EF4444;color:#fff;font-size:12px;font-weight:800;line-height:1;letter-spacing:-0.02em;font-variant-numeric:tabular-nums;box-sizing:border-box;box-shadow:0 2px 6px rgba(239,68,68,.42);pointer-events:none}
      .qz-icon-btn .qz-notif-badge,.icon-btn .qz-notif-badge{position:absolute;top:-6px;right:-6px;min-width:22px;height:22px;padding:0 6px;border:2px solid var(--card);font-size:12px}
      .qz-notif-pop{position:absolute;top:calc(100% + 8px);right:0;width:380px;max-width:92vw;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 44px rgba(15,23,42,.22);z-index:120;overflow:hidden;text-align:left;font-family:var(--body)}
      .qz-notif-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:11px 14px;background:var(--surface);border-bottom:1px solid var(--line);font-size:13px}
      .qz-notif-pop-body{max-height:420px;overflow-y:auto}
      .qz-notif-sec-lbl{padding:7px 14px 5px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--ink2);background:var(--surface);border-bottom:1px solid var(--line2,var(--line))}
      .qz-notif-row{padding:11px 14px;border-bottom:1px solid var(--line2,var(--line));font-size:12.5px;display:flex;flex-direction:column;gap:4px;transition:background .15s}
      .qz-notif-row:hover{background:var(--surface-hover,var(--surface))}
      .qz-notif-row:last-child{border-bottom:0}
      .qz-notif-row.aviso-pend{border-left:3px solid var(--blue);background:var(--blue-soft)}
      .qz-notif-row.repasse-pend{border-left:3px solid var(--amber-bd);background:var(--amber-soft)}
      .qz-notif-row .meta{display:flex;justify-content:space-between;gap:6px;color:var(--ink2);font-size:11.5px}
      .qz-notif-row .txt{color:var(--ink);font-size:12.5px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line}
      .qz-notif-acts{display:flex;justify-content:flex-end;gap:6px;margin-top:4px;flex-wrap:wrap}
      .qz-notif-pill{font-size:11px;font-weight:700;padding:1px 7px;border-radius:6px;display:inline-flex;align-items:center;gap:4px}
      .qz-notif-pill.aviso{background:var(--blue);color:#fff}
      .qz-notif-pill.kanban{background:#7C3AED;color:#fff}
      .qz-notif-pill.suporte{background:#0E8A7B;color:#fff}
      .qz-notif-pill.chat{background:#2563EB;color:#fff}
      .qz-notif-pill.agenda{background:#2563EB;color:#fff}
      .qz-notif-pill.pendencias{background:#D97706;color:#fff}
      .qz-notif-pill.fila{background:var(--blue);color:#fff}
      .qz-notif-pill.repasse{background:var(--amber);color:#fff}
      .qz-notif-pill.alt{background:var(--blue-soft);color:var(--blue-dk)}
      .qz-notif-pill.rep{background:var(--danger-soft);color:var(--danger)}
      .qz-notif-pill.men{background:var(--amber-soft);color:var(--amber)}
      .qz-notif-empty{padding:22px 16px;text-align:center;color:var(--ink2);font-size:13px}
      .qz-notif-lidos{border-top:1px solid var(--line);background:var(--surface)}
      .qz-notif-lidos summary{padding:9px 14px;font-size:12px;font-weight:600;color:var(--ink2);cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between}
      .qz-notif-lidos summary::-webkit-details-marker{display:none}
      .qz-notif-lidos summary:hover{color:var(--blue-dk)}
      .qz-notif-lido-item{width:100%;text-align:left;border:0;border-top:1px solid var(--line2,var(--line));background:var(--card);color:var(--ink);padding:9px 14px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;font:inherit;font-size:12.5px}
      .qz-notif-lido-item:hover{background:var(--surface)}
      .qz-nbtn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:7px;padding:3px 9px;font:600 11.5px/1.3 var(--body);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:4px}
      .qz-nbtn:hover{border-color:var(--blue);color:var(--blue-dk)}
      .qz-nbtn.pri{background:var(--blue);border-color:var(--blue);color:#fff}
      .qz-nbtn.pri:hover{background:var(--blue-dk);border-color:var(--blue-dk);color:#fff}
      .qz-nbtn.ok{background:#16A34A;border-color:#15803D;color:#fff}
      .qz-nbtn.ok:hover{background:#15803D;border-color:#166534;color:#fff}
      .qz-nbtn.danger{border-color:var(--danger-bd,var(--danger));color:var(--danger)}
      .qz-nbtn.danger:hover{background:var(--danger-soft);border-color:var(--danger);color:var(--danger)}
      .qz-nlink{background:none;border:0;padding:0;color:var(--blue-dk);font:600 12px var(--body);cursor:pointer}
      .qz-nlink:hover{text-decoration:underline}
      .qz-notif-prefs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 12px;border-top:1px solid var(--line);background:var(--surface);font-size:11.5px}
      .qz-notif-prefs .qz-nbtn{font-size:11px;padding:3px 8px}
      .qz-notif-prefs .qz-nbtn.is-on{background:var(--blue-soft);border-color:var(--blue);color:var(--blue-dk,var(--blue))}

      dialog.qz-aviso-dlg{width:min(560px,calc(100vw - 28px));max-height:86vh;padding:0;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--ink);box-shadow:0 24px 64px rgba(15,23,42,.36);overflow:hidden;font-family:var(--body)}
      dialog.qz-aviso-dlg[open]{display:flex;flex-direction:column}
      dialog.qz-aviso-dlg::backdrop{background:rgba(11,17,32,.6);backdrop-filter:blur(3px)}
      .qz-aviso-head{padding:18px 22px 14px;background:linear-gradient(135deg,var(--blue-soft) 0%,var(--surface) 90%);border-bottom:1px solid var(--line)}
      .qz-aviso-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap}
      .qz-aviso-badge{font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:999px;background:var(--blue);color:#fff}
      .qz-aviso-count{font-size:12px;font-weight:600;color:var(--ink2)}
      .qz-aviso-head h3{margin:0;font:700 20px/1.25 var(--display);color:var(--ink)}
      .qz-aviso-meta{margin-top:6px;font-size:12.5px;color:var(--ink2)}
      .qz-aviso-body{padding:20px 22px;overflow-y:auto;font-size:15px;line-height:1.62;color:var(--ink);white-space:pre-wrap;word-break:break-word}
      .qz-aviso-foot{padding:14px 22px;border-top:1px solid var(--line);background:var(--surface);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .qz-aviso-foot-r{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}
      .qz-aviso-btn{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:9px 16px;font:600 14px/1.2 var(--body);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
      .qz-aviso-btn:hover{border-color:var(--blue);color:var(--blue-dk)}
      .qz-aviso-btn.pri{background:var(--blue);border-color:var(--blue);color:#fff}
      .qz-aviso-btn.pri:hover{background:var(--blue-dk);border-color:var(--blue-dk);color:#fff}
      .qz-aviso-btn.ok{background:#16A34A;border-color:#15803D;color:#fff}
      .qz-aviso-btn.ok:hover{background:#15803D;border-color:#166534;color:#fff}
      .qz-aviso-btn.danger{border-color:var(--danger-bd,var(--danger));color:var(--danger)}
      .qz-aviso-btn.danger:hover{background:var(--danger-soft);border-color:var(--danger);color:var(--danger)}
      .qz-rep-motivo-inp{width:100%;margin-top:14px;padding:9px 12px;border:1px solid var(--line);border-radius:9px;background:var(--input-bg,var(--card));color:var(--ink);font:inherit;font-size:13.5px}
      .qz-aviso-btn:disabled{opacity:.6;cursor:default}
    `;
    document.head.appendChild(st);
  }

  let cfg = null;
  let timer = null;
  let ultVersao = "";
  let estado = {
    avisosPendentes: [],
    avisosLidosVigentes: [],
    pecas: { acesso: false, mencoes: [], pendentes: 0 },
    tarefas: { acesso: false, repassesPendentes: [] },
  };
  let mencoesVistasToast = new Set();
  let repassesVistosToast = new Set();
  let avisosVistosToast = new Set();
  let primeiraCarga = false;
  let modalAvisoAtual = null;
  let modalRepasseAtual = null;
  let modalModoManual = false;
  let escutadoresGlobais = false;

  const chaveAdiados = () => `qz-avisos-adiados:${String(cfg?.usuario?.login || "anon").toLowerCase()}`;

  function lerAdiados() {
    try {
      const raw = sessionStorage.getItem(chaveAdiados());
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function salvarAdiado(id) {
    try {
      const set = lerAdiados();
      set.add(id);
      sessionStorage.setItem(chaveAdiados(), JSON.stringify([...set]));
    } catch {}
  }

  function elementos() {
    if (!cfg) return {};
    return {
      wrap: document.getElementById(cfg.wrapId),
      btn: document.getElementById(cfg.btnId),
      badge: document.getElementById(cfg.badgeId),
      pop: document.getElementById(cfg.popId),
    };
  }

  function garantirDialogo() {
    let dlg = document.getElementById("qzAvisoDlg");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "qzAvisoDlg";
      dlg.className = "qz-aviso-dlg";
      dlg.setAttribute("aria-labelledby", "qzAvisoDlgTit");
      document.body.appendChild(dlg);

      dlg.addEventListener("cancel", ev => {
        if ((modalAvisoAtual && !modalAvisoAtual.lido) || modalRepasseAtual) {
          ev.preventDefault();
          adiarAvisoAtual();
        }
      });

      dlg.addEventListener("click", ev => {
        const bOk = ev.target.closest("[data-av-confirmar]");
        if (bOk) { confirmarAviso(bOk.dataset.avConfirmar, bOk); return; }
        const bRep = ev.target.closest("[data-rep-responder]");
        if (bRep) {
          const tid = bRep.dataset.repTid;
          const dec = bRep.dataset.repResponder;
          const inpMot = dlg.querySelector ? dlg.querySelector("[data-rep-motivo]") : null;
          const mot = inpMot && typeof inpMot.value === "string" ? inpMot.value.trim() : "";
          responderRepasseTarefa(tid, dec, mot, bRep);
          return;
        }
        const bAdiar = ev.target.closest("[data-av-adiar]");
        if (bAdiar) { adiarAvisoAtual(); return; }
        const bFechar = ev.target.closest("[data-av-fechar]");
        if (bFechar) { fecharDialogo(); return; }
      });
    }
    return dlg;
  }

  function fecharDialogo() {
    const dlg = document.getElementById("qzAvisoDlg");
    modalAvisoAtual = null;
    modalRepasseAtual = null;
    modalModoManual = false;
    if (dlg && dlg.open) {
      if (typeof dlg.close === "function") dlg.close();
      else dlg.removeAttribute("open");
    }
  }

  function filaPopupAutomatico() {
    const adiados = lerAdiados();
    const reps = (estado.tarefas?.repassesPendentes || [])
      .filter(r => !adiados.has(`rep:${r.repasseId || r.tarefaId}`))
      .map(r => ({ tipo: "repasse", item: r }));
    const avs = (estado.avisosPendentes || [])
      .filter(a => a.exigePopup !== false && !adiados.has(a.id))
      .map(a => ({ tipo: "aviso", item: a }));
    return [...reps, ...avs];
  }

  function abrirItemFilaPopup(entrada, { indice = 0, total = 1 } = {}) {
    if (!entrada) return;
    if (entrada.tipo === "repasse") renderDialogoRepasse(entrada.item, { indice, total });
    else renderDialogo(entrada.item, { indice, total });
  }

  function renderDialogoRepasse(rep, { indice = 0, total = 1, focoRecusa = false } = {}) {
    const dlg = garantirDialogo();
    modalAvisoAtual = null;
    modalRepasseAtual = rep;
    const autor = rep.de?.nome || rep.de?.login || "Alguém";
    const meta = [
      `Repassada por <b>${esc(autor)}</b>`,
      rep.clienteNome ? esc(rep.clienteNome) : "",
      rep.prazo ? `Prazo ${brData(rep.prazo)}` : "Sem prazo",
    ].filter(Boolean).join(" · ");

    dlg.innerHTML = `
      <div class="qz-aviso-head" style="background:linear-gradient(135deg,var(--amber-soft) 0%,var(--surface) 90%)">
        <div class="qz-aviso-top">
          <span class="qz-aviso-badge" style="background:var(--amber)">🤝 Atividade repassada</span>
          ${total > 1 ? `<span class="qz-aviso-count">Item ${indice + 1} de ${total}</span>` : ""}
        </div>
        <h3 id="qzAvisoDlgTit">${esc(rep.titulo)}</h3>
        <div class="qz-aviso-meta">${meta}</div>
      </div>
      <div class="qz-aviso-body">
        <div>${rep.descricao ? esc(rep.descricao) : "Você recebeu um convite para assumir esta atividade no seu Meu to-do. Ao aceitar, ela entra na sua lista e quem enviou recebe a confirmação."}</div>
        <input type="text" class="qz-rep-motivo-inp" data-rep-motivo maxlength="300" placeholder="Motivo (opcional, caso recuse)…">
      </div>
      <div class="qz-aviso-foot">
        <button class="qz-aviso-btn" type="button" data-av-adiar>Decidir depois</button>
        <div class="qz-aviso-foot-r">
          <button class="qz-aviso-btn danger" type="button" data-rep-responder="recusar" data-rep-tid="${esc(rep.tarefaId)}">✕ Recusar</button>
          <button class="qz-aviso-btn ok" type="button" data-rep-responder="aceitar" data-rep-tid="${esc(rep.tarefaId)}">✓ Aceitar atividade</button>
        </div>
      </div>
    `;

    if (!dlg.open) {
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    }
    if (focoRecusa && dlg.querySelector) {
      const inp = dlg.querySelector("[data-rep-motivo]");
      if (inp && typeof inp.focus === "function") setTimeout(() => inp.focus(), 20);
    }
  }

  function renderDialogo(aviso, { indice = 0, total = 1 } = {}) {
    const dlg = garantirDialogo();
    modalRepasseAtual = null;
    modalAvisoAtual = aviso;
    const periodo = aviso.dataFim ? `${brData(aviso.dataInicio)} a ${brData(aviso.dataFim)}` : `A partir de ${brData(aviso.dataInicio)}`;
    const autor = aviso.criadoPor?.nome || aviso.criadoPor?.login || "Gestão";
    const acaoHtml = aviso.acaoUrl
      ? `<a class="qz-aviso-btn" href="${esc(aviso.acaoUrl)}">${esc(aviso.acaoRotulo || "Abrir")} →</a>`
      : "";

    dlg.innerHTML = `
      <div class="qz-aviso-head">
        <div class="qz-aviso-top">
          <span class="qz-aviso-badge">📢 Comunicado</span>
          ${total > 1 && !aviso.lido ? `<span class="qz-aviso-count">Aviso ${indice + 1} de ${total}</span>` : ""}
        </div>
        <h3 id="qzAvisoDlgTit">${esc(aviso.titulo)}</h3>
        <div class="qz-aviso-meta">Enviado por <b>${esc(autor)}</b> · ${brDataHora(aviso.criadoEm) || periodo}</div>
      </div>
      <div class="qz-aviso-body">${esc(aviso.texto)}</div>
      <div class="qz-aviso-foot">
        ${aviso.lido
          ? `<span class="qz-aviso-count">✓ Confirmado em ${brDataHora(aviso.lidoEm)}</span>
             <div class="qz-aviso-foot-r">${acaoHtml}<button class="qz-aviso-btn pri" type="button" data-av-fechar>Fechar</button></div>`
          : `<button class="qz-aviso-btn" type="button" data-av-adiar>Ler depois</button>
             <div class="qz-aviso-foot-r">${acaoHtml}<button class="qz-aviso-btn pri" type="button" data-av-confirmar="${esc(aviso.id)}">✓ Li e entendi</button></div>`}
      </div>
    `;

    if (!dlg.open) {
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    }
  }

  function tentarAbrirPopupAutomatico() {
    if (modalModoManual) return;
    const dlg = document.getElementById("qzAvisoDlg");
    if (dlg && dlg.open) return;
    // Evita sobrepor outro modal já aberto (ex.: Novidades ou Perfil)
    const outroModal = document.querySelector("dialog[open]:not(#qzAvisoDlg)");
    if (outroModal) return;

    const fila = filaPopupAutomatico();
    if (!fila.length) return;
    abrirItemFilaPopup(fila[0], { indice: 0, total: fila.length });
  }

  function adiarAvisoAtual() {
    if (modalRepasseAtual) {
      salvarAdiado(`rep:${modalRepasseAtual.repasseId || modalRepasseAtual.tarefaId}`);
    } else if (modalAvisoAtual && !modalAvisoAtual.lido) {
      salvarAdiado(modalAvisoAtual.id);
    }
    const eraManual = modalModoManual;
    fecharDialogo();
    if (!eraManual) {
      const fila = filaPopupAutomatico();
      if (fila.length) abrirItemFilaPopup(fila[0], { indice: 0, total: fila.length });
    }
  }

  async function responderRepasseTarefa(tarefaId, decisao, motivo, btnEl) {
    if (!tarefaId) return;
    if (btnEl) btnEl.disabled = true;
    try {
      const r = await fetch("/api/m?r=tar/tarefa.repasse.responder", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: tarefaId, decisao, motivo: motivo || "" }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (btnEl) btnEl.disabled = false;
        if (typeof cfg?.toast === "function") cfg.toast(j.msg || "Não foi possível responder ao repasse.");
        return;
      }
      estado.tarefas.repassesPendentes = (estado.tarefas?.repassesPendentes || []).filter(x => x.tarefaId !== tarefaId);
      ultVersao = "";
      pintarBadgeEPopover();

      if (typeof cfg?.toast === "function") {
        cfg.toast(decisao === "aceitar"
          ? "Atividade aceita e adicionada ao seu Meu to-do!"
          : "Repasse recusado. Quem enviou foi notificado.");
      }
      try {
        if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("qz:tarefas-atualizadas"));
        }
      } catch {}

      if (modalRepasseAtual && modalRepasseAtual.tarefaId === tarefaId) {
        const eraManual = modalModoManual;
        fecharDialogo();
        if (!eraManual) {
          const fila = filaPopupAutomatico();
          if (fila.length) abrirItemFilaPopup(fila[0], { indice: 0, total: fila.length });
        }
      }
      atualizar(true);
    } catch {
      if (btnEl) btnEl.disabled = false;
    }
  }

  async function confirmarAviso(id, btnEl) {
    if (!id) return;
    if (btnEl) btnEl.disabled = true;
    try {
      const r = await fetch("/api/m?r=avi/ler", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (btnEl) btnEl.disabled = false;
        if (typeof cfg?.toast === "function") cfg.toast(j.msg || "Não foi possível confirmar a leitura.");
        return;
      }
      const lidoEm = j.lidoEm || new Date().toISOString();
      const idx = estado.avisosPendentes.findIndex(a => a.id === id);
      if (idx >= 0) {
        const [item] = estado.avisosPendentes.splice(idx, 1);
        estado.avisosLidosVigentes.unshift({ ...item, lido: true, lidoEm });
      }
      ultVersao = "";
      pintarBadgeEPopover();

      if (modalAvisoAtual && modalAvisoAtual.id === id) {
        const eraManual = modalModoManual;
        fecharDialogo();
        if (!eraManual) {
          const fila = filaPopupAutomatico();
          if (fila.length) abrirItemFilaPopup(fila[0], { indice: 0, total: fila.length });
        }
      }
      atualizar(true);
    } catch {
      if (btnEl) btnEl.disabled = false;
    }
  }

  function badgeTipoPeca(m) {
    if (m.tipo === "envio") return `<span class="qz-notif-pill fila">📤 Nova peça na fila</span>`;
    if (m.tipo === "reenvio" || m.tipo === "edicao_aprovada") return `<span class="qz-notif-pill fila">🔄 Nova versão na fila</span>`;
    if (m.tipo === "recusada_cliente") return `<span class="qz-notif-pill alt">↩️ Ajuste do cliente</span>`;
    if (m.tipo === "alteracao_solicitada") return `<span class="qz-notif-pill alt">🛠️ Alteração solicitada</span>`;
    if (m.tipo === "reprovada") return `<span class="qz-notif-pill rep">❌ Reprovada</span>`;
    if (m.souRemetente) return `<span class="qz-notif-pill alt">💬 Comentário na sua peça</span>`;
    return `<span class="qz-notif-pill men">🔔 Menção (@)</span>`;
  }

  function badgeOrigemAviso(a) {
    const orig = String(a?.origem || "manual").toLowerCase();
    if (orig === "kanban") return `<span class="qz-notif-pill kanban">📋 Kanban</span>`;
    if (orig === "suporte") return `<span class="qz-notif-pill suporte">🛠️ Suporte</span>`;
    if (orig === "chat") return `<span class="qz-notif-pill chat">💬 Chat</span>`;
    if (orig === "agenda") return `<span class="qz-notif-pill agenda">📅 Agenda</span>`;
    if (orig === "pendencias") return `<span class="qz-notif-pill pendencias">⏳ Pendências</span>`;
    if (orig === "tarefas") return `<span class="qz-notif-pill repasse">🤝 To-do</span>`;
    if (orig === "carteira") return `<span class="qz-notif-pill aviso">📁 Carteira</span>`;
    if (orig === "contratos") return `<span class="qz-notif-pill aviso">📄 Contratos</span>`;
    if (orig === "reclamacoes") return `<span class="qz-notif-pill aviso">📣 Reclamações</span>`;
    return `<span class="qz-notif-pill aviso">📢 Aviso</span>`;
  }

  function pintarBadgeEPopover() {
    const { wrap, btn, badge, pop } = elementos();
    if (!wrap || !btn || !badge || !pop) return;

    const avPend = estado.avisosPendentes || [];
    const avObrigatorios = avPend.filter(a => a.exigePopup !== false);
    const avInformativos = avPend.filter(a => a.exigePopup === false);
    const avLidos = estado.avisosLidosVigentes || [];
    const mencoes = estado.pecas?.mencoes || [];
    const repasses = estado.tarefas?.repassesPendentes || [];
    const pecPendentes = Number(estado.pecas?.pendentes) || 0;
    const total = avPend.length + mencoes.length + repasses.length;
    const qtdLimpaveis = avInformativos.length + mencoes.length;

    if (total > 0) {
      badge.textContent = total > 99 ? "99+" : String(total);
      badge.hidden = false;
      btn.classList.add("has-unread");
      const rotulo = `Notificações (${total} não lida${total === 1 ? "" : "s"})`;
      btn.title = rotulo;
      btn.setAttribute("aria-label", rotulo);
    } else {
      badge.textContent = "0";
      badge.hidden = true;
      btn.classList.remove("has-unread");
      btn.title = "Notificações e avisos";
      btn.setAttribute("aria-label", "Notificações");
    }

    if (window.QZ_Som && typeof window.QZ_Som.atualizarContadorAba === "function") {
      const avSemChat = avPend.filter(a => String(a.origem || "").toLowerCase() !== "chat").length;
      window.QZ_Som.atualizarContadorAba("sino", avSemChat + mencoes.length + repasses.length);
    }

    const blocoRepasses = repasses.length ? `
      <div class="qz-notif-sec-lbl">Atividades repassadas (${repasses.length})</div>
      ${repasses.map(r => {
        const resumo = [r.clienteNome, r.prazo ? `Prazo ${brData(r.prazo)}` : "", r.descricao].filter(Boolean).join(" · ");
        return `
        <div class="qz-notif-row repasse-pend">
          <div class="meta">
            <span><span class="qz-notif-pill repasse">🤝 Repasse</span> <b>${esc(r.de?.nome || "Alguém")}</b></span>
            <span>${brDataHora(r.solicitadoEm)}</span>
          </div>
          <div style="font-weight:700;color:var(--ink)">${esc(r.titulo)}</div>
          ${resumo ? `<div class="txt">${esc(resumo)}</div>` : ""}
          <div class="qz-notif-acts">
            <button type="button" class="qz-nbtn danger" data-notif-recusar-rep="${esc(r.tarefaId)}">✕ Recusar</button>
            <button type="button" class="qz-nbtn ok" data-notif-aceitar-rep="${esc(r.tarefaId)}">✓ Aceitar</button>
            <a class="qz-nbtn" href="/app?m=minhas_tarefas#tarefas" data-notif-abrir-todo>To-do →</a>
          </div>
        </div>`;
      }).join("")}
    ` : "";

    const blocoAvisosObrigatorios = avObrigatorios.length ? `
      <div class="qz-notif-sec-lbl">Avisos pendentes (${avObrigatorios.length})</div>
      ${avObrigatorios.map(a => `
        <div class="qz-notif-row aviso-pend">
          <div class="meta">
            <span>${badgeOrigemAviso(a)}</span>
            <span>${brDataHora(a.criadoEm) || brData(a.dataInicio)}</span>
          </div>
          <div style="font-weight:700;color:var(--ink)">${esc(a.titulo)}</div>
          <div class="txt">${esc(a.texto)}</div>
          <div class="qz-notif-acts">
            <button type="button" class="qz-nbtn" data-notif-abrir-aviso="${esc(a.id)}">Ler aviso</button>
            <button type="button" class="qz-nbtn pri" data-notif-ler-aviso="${esc(a.id)}">✓ Li e entendi</button>
          </div>
        </div>`).join("")}
    ` : "";

    const blocoAvisosInformativos = avInformativos.length ? `
      <div class="qz-notif-sec-lbl">Atualizações (${avInformativos.length})</div>
      ${avInformativos.map(a => `
        <div class="qz-notif-row">
          <div class="meta">
            <span>${badgeOrigemAviso(a)}</span>
            <span>${brDataHora(a.criadoEm) || brData(a.dataInicio)}</span>
          </div>
          <div style="font-weight:700;color:var(--ink)">${esc(a.titulo)}</div>
          <div class="txt">${esc(a.texto)}</div>
          <div class="qz-notif-acts">
            <button type="button" class="qz-nbtn" data-notif-ler-aviso="${esc(a.id)}">✓ Visto</button>
            ${a.acaoUrl ? `<a class="qz-nbtn pri" href="${esc(a.acaoUrl)}" data-notif-ir-aviso="${esc(a.id)}">${esc(a.acaoRotulo || "Abrir")} →</a>` : ""}
          </div>
        </div>`).join("")}
    ` : "";

    const blocoPecas = mencoes.length ? `
      <div class="qz-notif-sec-lbl">Peças e menções (${mencoes.length})</div>
      ${mencoes.map(m => `
        <div class="qz-notif-row">
          <div class="meta">
            <span><b>${esc(m.por?.nome || "Alguém")}</b> · ${esc(m.clienteNome || "")}</span>
            <span>${brDataHora(m.em)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px">
            ${badgeTipoPeca(m)}
            <span style="font-weight:600;color:var(--blue-dk)">${esc(m.pecaTitulo)}</span>
          </div>
          <div class="txt">${esc(m.comentario || (m.ehFilaPendente ? "Peça aguardando aprovação na fila." : ""))}</div>
          <div class="qz-notif-acts">
            <button type="button" class="qz-nbtn" data-notif-visto="${esc(m.pecaId)}">✓ Visto</button>
            <a class="qz-nbtn pri" href="/app?m=pecas#${m.souRemetente ? "envio" : "fila"}" data-notif-abrir="${esc(m.pecaId)}" data-notif-aba="${m.souRemetente ? "envio" : "fila"}">Abrir peça →</a>
          </div>
        </div>`).join("")}
    ` : "";

    const blocoVazio = !total ? `
      <div class="qz-notif-empty">
        Tudo em dia! Você não tem avisos nem notificações pendentes.
        ${estado.pecas?.acesso && pecPendentes
          ? `<div style="margin-top:8px"><a href="/app?m=pecas#fila" style="color:var(--blue);font-weight:600;text-decoration:none">Ver ${pecPendentes} peça${pecPendentes === 1 ? "" : "s"} pendente${pecPendentes === 1 ? "" : "s"} na fila →</a></div>`
          : ""}
      </div>
    ` : "";

    const blocoLidos = avLidos.length ? `
      <details class="qz-notif-lidos">
        <summary><span>Avisos vigentes já lidos (${avLidos.length})</span><span>▾</span></summary>
        ${avLidos.map(a => `
          <button type="button" class="qz-notif-lido-item" data-notif-abrir-lido="${esc(a.id)}">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">✓ ${esc(a.titulo)}</span>
            <span style="font-size:11px;color:var(--ink2);flex-shrink:0">${brData(a.dataInicio)}</span>
          </button>`).join("")}
      </details>
    ` : "";

    const acaoTopo = qtdLimpaveis > 0
      ? `<button type="button" class="qz-nlink" data-notif-limpar-tudo title="${avObrigatorios.length || repasses.length ? "Limpa notificações e menções; avisos obrigatórios e repasses permanecem até você responder." : "Marca todas as notificações como lidas"}">✓ Marcar tudo como lido</button>`
      : (estado.pecas?.acesso && pecPendentes ? `<span style="font-size:11.5px;color:var(--ink2)">${pecPendentes} pendente${pecPendentes === 1 ? "" : "s"} na fila</span>` : "");

    const somPrefs = window.QZ_Som && typeof window.QZ_Som.obterPreferencias === "function"
      ? window.QZ_Som.obterPreferencias()
      : null;
    const volLabels = { baixo: "Baixo", medio: "Médio", alto: "Alto" };
    const blocoPrefs = somPrefs ? `
      <div class="qz-notif-prefs">
        <button type="button" class="qz-nbtn${somPrefs.ativo ? " is-on" : ""}" data-notif-som-toggle title="Ativar ou silenciar som das notificações e do chat">${somPrefs.ativo ? "🔊 Som ligado" : "🔇 Som mudo"}</button>
        ${somPrefs.ativo ? `<button type="button" class="qz-nbtn" data-notif-som-vol title="Ajustar volume e testar som">Vol: ${volLabels[somPrefs.volume] || "Médio"}</button>` : ""}
        ${somPrefs.desktopSuportado ? `<button type="button" class="qz-nbtn${somPrefs.desktopAtivo ? " is-on" : ""}" data-notif-desk-toggle title="${somPrefs.desktopPermissao === "denied" ? "Bloqueado nas configurações do navegador" : "Receber alertas do navegador mesmo em outro aplicativo"}">${somPrefs.desktopAtivo ? "🖥️ PC: Ativo" : "🖥️ Alertas no PC"}</button>` : ""}
      </div>
    ` : "";

    pop.innerHTML = `
      <div class="qz-notif-pop-head">
        <b>🔔 Notificações${total ? ` (${total})` : ""}</b>
        ${acaoTopo}
      </div>
      <div class="qz-notif-pop-body">
        ${blocoRepasses}${blocoAvisosObrigatorios}${blocoAvisosInformativos}${blocoPecas}${blocoVazio}
      </div>
      ${blocoLidos}
      ${blocoPrefs}
    `;
  }

  async function atualizar(forcar = false) {
    if (!cfg) return;
    if (document.hidden && !forcar) return;
    try {
      const qs = !forcar && ultVersao ? "&v=" + encodeURIComponent(ultVersao) : "";
      const r = await fetch("/api/m?r=avi/feed" + qs, { credentials: "same-origin" });
      if (!r.ok) return;
      const d = await r.json();
      if (d.versao) ultVersao = d.versao;
      if (d.semAlteracao) return;

      estado = {
        avisosPendentes: Array.isArray(d.avisosPendentes) ? d.avisosPendentes : [],
        avisosLidosVigentes: Array.isArray(d.avisosLidosVigentes) ? d.avisosLidosVigentes : [],
        pecas: d.pecas && typeof d.pecas === "object"
          ? { acesso: !!d.pecas.acesso, mencoes: Array.isArray(d.pecas.mencoes) ? d.pecas.mencoes : [], pendentes: Number(d.pecas.pendentes) || 0 }
          : { acesso: false, mencoes: [], pendentes: 0 },
        tarefas: d.tarefas && typeof d.tarefas === "object"
          ? { acesso: !!d.tarefas.acesso, repassesPendentes: Array.isArray(d.tarefas.repassesPendentes) ? d.tarefas.repassesPendentes : [] }
          : { acesso: false, repassesPendentes: [] },
      };

      const modAtual = typeof cfg.obterModAtual === "function" ? cfg.obterModAtual() : "";
      const novasMencoes = [];
      for (const m of estado.pecas.mencoes) {
        if (!mencoesVistasToast.has(m.hid)) {
          mencoesVistasToast.add(m.hid);
          if (primeiraCarga && modAtual !== "pecas") novasMencoes.push(m);
        }
      }
      const novosRepasses = [];
      for (const r of estado.tarefas.repassesPendentes) {
        const rk = r.repasseId || r.tarefaId;
        if (!repassesVistosToast.has(rk)) {
          repassesVistosToast.add(rk);
          if (primeiraCarga) novosRepasses.push(r);
        }
      }
      const novosAvisosInfo = [];
      const novosAvisosPopup = [];
      for (const a of estado.avisosPendentes) {
        if (!avisosVistosToast.has(a.id)) {
          avisosVistosToast.add(a.id);
          if (primeiraCarga) {
            if (a.exigePopup === false) novosAvisosInfo.push(a);
            else novosAvisosPopup.push(a);
          }
        }
      }
      primeiraCarga = true;

      const novosAvisosSemChat = novosAvisosInfo.filter(a => String(a.origem || "").toLowerCase() !== "chat");
      const deveTocarSomSino = Boolean(
        novosRepasses.length || novasMencoes.length || novosAvisosSemChat.length || novosAvisosPopup.length
      );
      let tituloDesk = "";
      let corpoDesk = "";

      if (novosRepasses.length) {
        const rep = novosRepasses[0];
        tituloDesk = `🤝 Repasse de ${rep.de?.nome || "Alguém"}`;
        corpoDesk = rep.titulo || "Nova atividade repassada no Meu to-do.";
        if (typeof cfg.toast === "function") {
          cfg.toast(`🤝 ${rep.de?.nome || "Alguém"} repassou a atividade "${rep.titulo}" para você`);
        }
      } else if (novasMencoes.length) {
        const u = novasMencoes[0];
        const acaoTxt = u.tipo === "envio"
          ? "enviou para aprovação"
          : (u.tipo === "reenvio" || u.tipo === "edicao_aprovada")
            ? "enviou nova versão de"
            : u.tipo === "recusada_cliente"
              ? "registrou ajuste do cliente em"
              : u.tipo === "alteracao_solicitada"
                ? "pediu alteração em"
                : u.tipo === "reprovada"
                  ? "reprovou"
                  : u.souRemetente
                    ? "comentou na sua peça"
                    : "marcou você em";
        tituloDesk = `🔔 ${u.por?.nome || "Alguém"} ${acaoTxt}`;
        corpoDesk = `"${u.pecaTitulo}" (${u.clienteNome})`;
        if (typeof cfg.toast === "function") {
          cfg.toast(`🔔 ${u.por?.nome || "Alguém"} ${acaoTxt} "${u.pecaTitulo}" (${u.clienteNome})`);
        }
      } else if (novosAvisosInfo.length) {
        tituloDesk = `🔔 ${novosAvisosInfo[0].titulo}`;
        corpoDesk = novosAvisosInfo[0].texto || "";
        if (typeof cfg.toast === "function") {
          cfg.toast(`🔔 ${novosAvisosInfo[0].titulo}`);
        }
      } else if (novosAvisosPopup.length) {
        tituloDesk = `📢 ${novosAvisosPopup[0].titulo}`;
        corpoDesk = novosAvisosPopup[0].texto || "";
      }

      if (deveTocarSomSino && window.QZ_Som) {
        if (typeof window.QZ_Som.tocar === "function") window.QZ_Som.tocar("notificacao");
        if (tituloDesk && typeof window.QZ_Som.notificarDesktop === "function") {
          window.QZ_Som.notificarDesktop({ titulo: tituloDesk, corpo: corpoDesk, tag: "qz-sino" });
        }
      }

      pintarBadgeEPopover();
      tentarAbrirPopupAutomatico();
    } catch {}
  }

  function vincularEventos() {
    const { wrap, btn, pop } = elementos();
    if (!wrap || !btn || !pop) return;

    if (!btn._qzNotifBound) {
      btn._qzNotifBound = true;
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        if (typeof cfg?.fecharOutrosMenus === "function") cfg.fecharOutrosMenus();
        pop.hidden = !pop.hidden;
        if (!pop.hidden) atualizar(true);
      });
    }

    if (!pop._qzNotifBound) {
      pop._qzNotifBound = true;
      pop.addEventListener("click", async ev => {
        const bSomToggle = ev.target.closest("[data-notif-som-toggle]");
        if (bSomToggle) {
          ev.preventDefault();
          if (window.QZ_Som && typeof window.QZ_Som.alternarAtivo === "function") {
            const on = window.QZ_Som.alternarAtivo();
            pintarBadgeEPopover();
            if (typeof cfg?.toast === "function") cfg.toast(on ? "🔊 Som de notificações ativado" : "🔇 Som de notificações silenciado");
          }
          return;
        }
        const bSomVol = ev.target.closest("[data-notif-som-vol]");
        if (bSomVol) {
          ev.preventDefault();
          if (window.QZ_Som && typeof window.QZ_Som.ciclarVolume === "function") {
            window.QZ_Som.ciclarVolume();
            pintarBadgeEPopover();
          }
          return;
        }
        const bDeskToggle = ev.target.closest("[data-notif-desk-toggle]");
        if (bDeskToggle) {
          ev.preventDefault();
          if (window.QZ_Som && typeof window.QZ_Som.alternarDesktop === "function") {
            const r = await window.QZ_Som.alternarDesktop();
            pintarBadgeEPopover();
            if (typeof cfg?.toast === "function") {
              if (r.permissao === "denied") cfg.toast("Notificações bloqueadas nas configurações do navegador.");
              else cfg.toast(r.ativo ? "🖥️ Alertas na área de trabalho ativados" : "Alertas na área de trabalho desativados");
            }
          }
          return;
        }
        const bAcRep = ev.target.closest("[data-notif-aceitar-rep]");
        if (bAcRep) {
          ev.preventDefault();
          await responderRepasseTarefa(bAcRep.dataset.notifAceitarRep, "aceitar", "", bAcRep);
          return;
        }
        const bRecRep = ev.target.closest("[data-notif-recusar-rep]");
        if (bRecRep) {
          ev.preventDefault();
          const rep = (estado.tarefas?.repassesPendentes || []).find(x => x.tarefaId === bRecRep.dataset.notifRecusarRep);
          if (rep) {
            pop.hidden = true;
            modalModoManual = true;
            renderDialogoRepasse(rep, { indice: 0, total: 1, focoRecusa: true });
          }
          return;
        }
        const bAbrirTodo = ev.target.closest("[data-notif-abrir-todo]");
        if (bAbrirTodo) {
          pop.hidden = true;
          const modAtual = typeof cfg?.obterModAtual === "function" ? cfg.obterModAtual() : "";
          if (modAtual === "operacao") {
            ev.preventDefault();
            const tabBtn = document.querySelector('nav.tabs button[data-tab="tarefas"]');
            if (tabBtn && !tabBtn.hidden) tabBtn.click();
          }
          return;
        }
        const bAbrAv = ev.target.closest("[data-notif-abrir-aviso]");
        if (bAbrAv) {
          ev.preventDefault();
          const av = estado.avisosPendentes.find(a => a.id === bAbrAv.dataset.notifAbrirAviso);
          if (av) {
            pop.hidden = true;
            modalModoManual = true;
            renderDialogo(av, { indice: 0, total: 1 });
          }
          return;
        }
        const bAbrLido = ev.target.closest("[data-notif-abrir-lido]");
        if (bAbrLido) {
          ev.preventDefault();
          const av = estado.avisosLidosVigentes.find(a => a.id === bAbrLido.dataset.notifAbrirLido);
          if (av) {
            pop.hidden = true;
            modalModoManual = true;
            renderDialogo(av, { indice: 0, total: 1 });
          }
          return;
        }
        const bLerAv = ev.target.closest("[data-notif-ler-aviso]");
        if (bLerAv) {
          ev.preventDefault();
          await confirmarAviso(bLerAv.dataset.notifLerAviso, bLerAv);
          return;
        }
        const bIrAv = ev.target.closest("[data-notif-ir-aviso]");
        if (bIrAv) {
          const aid = bIrAv.dataset.notifIrAviso;
          const href = bIrAv.getAttribute("href") || "";
          pop.hidden = true;
          if (aid) {
            fetch("/api/m?r=avi/ler", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ id: aid }),
              keepalive: true,
            }).catch(() => {});
            estado.avisosPendentes = estado.avisosPendentes.filter(a => a.id !== aid);
            ultVersao = "";
            pintarBadgeEPopover();
          }
          const mChat = /#chat:(.+)$/.exec(href);
          if (mChat && window.QZ_Chat && typeof window.QZ_Chat.abrir === "function") {
            ev.preventDefault();
            window.QZ_Chat.abrir({ canalId: decodeURIComponent(mChat[1]) });
          }
          return;
        }
        const bLimparTudo = ev.target.closest("[data-notif-limpar-tudo]");
        if (bLimparTudo) {
          ev.preventDefault();
          bLimparTudo.disabled = true;
          const temInfo = (estado.avisosPendentes || []).some(a => a.exigePopup === false);
          const temPecas = (estado.pecas?.mencoes || []).length > 0;
          const reqs = [];
          if (temInfo) {
            reqs.push(fetch("/api/m?r=avi/ler-todos", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({}),
            }).catch(() => {}));
          }
          if (temPecas) {
            reqs.push(fetch("/api/m?r=pec/mencao.ler", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ todas: true }),
            }).catch(() => {}));
          }
          await Promise.all(reqs);
          ultVersao = "";
          await atualizar(true);
          if (typeof cfg?.toast === "function") cfg.toast("Notificações marcadas como lidas");
          return;
        }
        const bTodas = ev.target.closest("[data-notif-ler-todas-pecas]");
        if (bTodas) {
          ev.preventDefault();
          await fetch("/api/m?r=pec/mencao.ler", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ todas: true }),
          }).catch(() => {});
          ultVersao = "";
          await atualizar(true);
          return;
        }
        const bVisto = ev.target.closest("[data-notif-visto]");
        if (bVisto) {
          ev.preventDefault();
          await fetch("/api/m?r=pec/mencao.ler", {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ pecaId: bVisto.dataset.notifVisto }),
          }).catch(() => {});
          ultVersao = "";
          await atualizar(true);
          return;
        }
        const bAbrir = ev.target.closest("[data-notif-abrir]");
        if (bAbrir) {
          const pid = bAbrir.dataset.notifAbrir;
          const abaAlvo = bAbrir.dataset.notifAba || "fila";
          pop.hidden = true;
          const modAtual = typeof cfg?.obterModAtual === "function" ? cfg.obterModAtual() : "";
          if (modAtual === "pecas") {
            ev.preventDefault();
            let tabBtn = document.querySelector(`nav.tabs button[data-tab="${abaAlvo}"]`);
            if (!tabBtn || tabBtn.hidden) tabBtn = document.querySelector('nav.tabs button[data-tab="fila"]');
            if (tabBtn && !tabBtn.hidden) tabBtn.click();
            setTimeout(() => {
              const card = document.querySelector(`#tab-${tabBtn?.dataset.tab || "fila"} #peca-card-${CSS.escape(pid)}`) || document.getElementById(`peca-card-${pid}`);
              if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 150);
          }
        }
      });
    }

    if (!escutadoresGlobais) {
      escutadoresGlobais = true;
      document.addEventListener("click", ev => {
        const els = elementos();
        if (els.pop && !els.pop.hidden && els.wrap && !els.wrap.contains(ev.target)) {
          els.pop.hidden = true;
        }
      });
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && cfg) atualizar(false);
      });
      if (window.QZ_Som && typeof window.QZ_Som.onChange === "function") {
        window.QZ_Som.onChange(() => { if (cfg) pintarBadgeEPopover(); });
      }
    }
  }

  function iniciar(opts = {}) {
    injetarEstilos();
    cfg = {
      wrapId: opts.wrapId || "qzNotifWrap",
      btnId: opts.btnId || "qzNotifBtn",
      badgeId: opts.badgeId || "qzNotifBadge",
      popId: opts.popId || "qzNotifPop",
      contexto: opts.contexto || "app",
      usuario: opts.usuario || null,
      obterModAtual: opts.obterModAtual || null,
      toast: opts.toast || null,
      fecharOutrosMenus: opts.fecharOutrosMenus || null,
    };

    const { wrap } = elementos();
    if (!wrap) return;
    wrap.hidden = false;
    vincularEventos();
    pintarBadgeEPopover();

    ultVersao = "";
    atualizar(true);
    clearInterval(timer);
    timer = setInterval(() => atualizar(false), 30000);
    if (window.QZ_Chat && typeof window.QZ_Chat.iniciar === "function") {
      window.QZ_Chat.iniciar();
    }
  }

  function parar() {
    clearInterval(timer);
    timer = null;
    const { wrap, pop } = elementos();
    if (pop) pop.hidden = true;
    if (wrap) wrap.hidden = true;
    fecharDialogo();
    cfg = null;
    ultVersao = "";
    primeiraCarga = false;
    mencoesVistasToast = new Set();
    repassesVistosToast = new Set();
    avisosVistosToast = new Set();
  }

  window.QZ_Notif = { iniciar, parar, atualizar: () => atualizar(true) };
  window.QZ_atualizarNotificacoesGlobais = () => atualizar(true);
})();
