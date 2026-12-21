// Gaveta lateral (Slide-over Drawer) de criação e edição de tarefas do Meu to-do.
// Suporta título, descrição com emoji, observações, anexos/prints (drag & drop + Ctrl+V), links, prazo, prioridade, repetição e privacidade.

function abrirPainelTarefa({ ctx, cfg, tarefa = null, tituloInicial = "", privadaInicial = false, pessoaPadrao = "", focoCampo = "titulo", visao = "hoje", onSalvo }) {
  document.getElementById("qzTarDrawerBg")?.remove();

  const editando = Boolean(tarefa && tarefa.id);
  const soPriv = Boolean(cfg.somentePrivada);
  const ehGestor = Boolean(cfg.veTodas);
  const temEquipe = !soPriv && Array.isArray(cfg.pessoas) && cfg.pessoas.length > 1;
  const maxAnexos = Number(cfg.maxAnexos) || 5;
  const maxMB = Number(cfg.maxMBAnexo) || 10;
  const maxLinks = Number(cfg.maxLinks) || 5;

  const souDono = !editando || String(tarefa.dono?.login || "").trim().toLowerCase() === String(cfg.login || "").trim().toLowerCase();
  const podeAlternarPriv = !soPriv && souDono && (!editando || !tarefa.origem || tarefa.origem === "manual");
  const privInicial = soPriv ? true : (editando ? Boolean(tarefa?.privada) : Boolean(privadaInicial));

  const rep = tarefa?.repasse || null;
  const repPend = rep?.status === "pendente" && rep.para?.nome;
  const donoInicial = editando
    ? (repPend && rep.para?.login ? rep.para.login : (tarefa.dono?.login || cfg.login))
    : (privInicial ? cfg.login : (pessoaPadrao || cfg.login));
  const donoNomeAtual = editando ? (repPend ? rep.para?.nome : tarefa.dono?.nome) : "";

  const opClientes = (sel, nomeAtual) => {
    const tem = !sel || (cfg.clientes || []).some(c => c.id === sel);
    const extra = !tem ? `<option value="${esc(sel)}" selected>${esc(nomeAtual || sel)}</option>` : "";
    return `<option value="">Sem cliente</option>${extra}${(cfg.clientes || []).map(c => `<option value="${esc(c.id)}"${c.id === sel ? " selected" : ""}>${esc(c.nome)}</option>`).join("")}`;
  };
  const opPessoas = (sel, nomeAtual) => {
    const tem = !sel || (cfg.pessoas || []).some(p => p.login === sel);
    const extra = !tem && sel ? `<option value="${esc(sel)}" selected>${esc(nomeAtual || sel)}</option>` : "";
    return `${extra}${(cfg.pessoas || []).map(p => `<option value="${esc(p.login)}"${p.login === sel ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}`;
  };

  let prioridadeSel = tarefa?.prioridade || "normal";
  const itensAnexos = (Array.isArray(tarefa?.anexos) ? tarefa.anexos : []).map(a => ({
    existente: true,
    id: a.id,
    nome: a.nome,
    tipo: a.tipo,
    categoria: a.categoria,
    tamanho: a.tamanho,
    previewUrl: a.categoria === "imagem" ? urlAnexo(tarefa.id, a.id, false) : "",
    prog: 1,
    erro: null,
    statusTxt: "",
  }));
  const itensLinks = (Array.isArray(tarefa?.links) ? tarefa.links : []).map(l => ({ url: l.url, rotulo: l.rotulo || "" }));

  const bg = document.createElement("div");
  bg.id = "qzTarDrawerBg";
  bg.className = "tr-drawer-bg";
  bg.innerHTML = `<form class="tr-drawer" role="dialog" aria-modal="true" aria-label="${editando ? "Editar tarefa" : "Nova tarefa"}" data-drw="form">
    <div class="tr-drawer-head">
      <div>
        <h3>${editando ? "Editar tarefa" : "Nova tarefa"}</h3>
        <div class="tr-drawer-sub">${soPriv ? "🔒 Lembrete privado — só você vê" : "Preencha os detalhes, cole prints com Ctrl+V ou anexe arquivos"}</div>
      </div>
      <button type="button" class="tr-drawer-close" data-drw="fechar" aria-label="Fechar painel">✕</button>
    </div>

    <div class="tr-drawer-body">
      <section class="tr-sec">
        <div class="tr-sec-h">1. Detalhes da tarefa <span>O que precisa ser feito</span></div>
        <label class="tr-fld">Título *
          <input data-d="titulo" maxlength="200" required placeholder="Ex.: Enviar proposta atualizada para cliente…" value="${esc(editando ? tarefa.titulo : tituloInicial)}">
        </label>
        <label class="tr-fld">
          <span class="qz-emoji-lbl-row"><span>Descrição <span class="tr-fld-opt">(opcional)</span></span>${window.QZ_Emoji ? window.QZ_Emoji.botaoHtml({ alvo: '#qzTarDrawerBg [data-d="descricao"]', classe: "sm", titulo: "Inserir emoji na descrição" }) : ""}</span>
          <textarea data-d="descricao" rows="3" maxlength="2000" placeholder="Detalhe o contexto, passos ou informações importantes da tarefa…">${esc(tarefa?.descricao || "")}</textarea>
        </label>
        <label class="tr-fld">
          <span>Observações / Notas <span class="tr-fld-opt">(opcional)</span></span>
          <textarea data-d="observacoes" rows="2" maxlength="3000" placeholder="Anotações extras, combinados de reunião, telefones ou lembretes internos…">${esc(tarefa?.observacoes || "")}</textarea>
        </label>
      </section>

      <section class="tr-sec">
        <div class="tr-sec-h">2. Imagens, Arquivos e Links <span data-d="cnt-anx">0 / ${maxAnexos} anexos · até ${maxMB} MB</span></div>
        <div class="tr-drop" data-d="drop" tabindex="0" role="button" aria-label="Adicionar imagens ou arquivos">
          <div class="ico">📎</div>
          <div class="cta">Arraste arquivos aqui, <u>clique para escolher</u> ou cole prints com <b>Ctrl+V</b></div>
          <div class="hint">PNG, JPG, WEBP, GIF, PDF, Word, Excel ou TXT · até ${maxAnexos} arquivos (${maxMB} MB cada)</div>
        </div>
        <input type="file" data-d="file" multiple accept="${ACCEPT_ANEXOS}" hidden>
        <div class="tr-up-grid" data-d="up-grid" hidden></div>

        <div style="margin-top:4px">
          <div class="tr-fld" style="margin-bottom:6px"><span>Links de referência <span class="tr-fld-opt">(opcional · até ${maxLinks})</span></span></div>
          <div class="tr-link-add">
            <input type="url" data-lnk="url" placeholder="https://drive.google.com/… ou site" maxlength="500">
            <input type="text" data-lnk="rotulo" placeholder="Nome (opcional)" maxlength="80">
            <button class="btn small" type="button" data-d="add-link">+ Link</button>
          </div>
          <div class="tr-links-list" data-d="links-list" style="margin-top:8px"></div>
        </div>
      </section>

      <section class="tr-sec">
        <div class="tr-sec-h">3. Organização, Prazo e Visibilidade</div>
        <div class="tr-fld-grid">
          <label class="tr-fld">Cliente <span class="tr-fld-opt">(opcional)</span>
            <select data-d="cliente">${opClientes(tarefa?.clienteId || "", tarefa?.clienteNome || "")}</select>
          </label>
          ${!soPriv && (temEquipe || ehGestor) ? `<label class="tr-fld">${editando ? "Responsável (repassar)" : "Responsável"}
            <select data-d="dono"${privInicial ? " disabled" : ""}>${opPessoas(donoInicial, donoNomeAtual)}</select>
          </label>` : ""}
          <div class="tr-fld" style="grid-column:1/-1">
            <span>Prazo</span>
            <input type="date" data-d="prazo" value="${esc(editando ? (tarefa.prazo || "") : cfg.hoje)}">
            <div class="tr-atalhos-data">
              ${atalhosPrazoLista(cfg.hoje).map(([rot, val]) => `<button type="button" class="tr-atalho-btn" data-prazo-set="${val}">${rot}</button>`).join("")}
            </div>
          </div>
          <div class="tr-fld" style="grid-column:1/-1">
            <span>Prioridade</span>
            <div class="tr-pri-pills" role="group" aria-label="Prioridade da tarefa">
              ${Object.entries(PRI).map(([k, v]) => `<button type="button" class="tr-pri-pill" data-pri="${k}" aria-pressed="${k === prioridadeSel}">${k === "urgente" ? "⚡ " : ""}${v}</button>`).join("")}
            </div>
          </div>
          <label class="tr-fld" style="grid-column:1/-1">Repetição
            <select data-d="repetir">${Object.entries(REP).map(([k, v]) => `<option value="${k}"${k === (tarefa?.repetir || "") ? " selected" : ""}>${v}</option>`).join("")}</select>
          </label>
        </div>

        ${soPriv
          ? `<div class="tr-sub" style="padding:8px 10px;border-radius:8px;background:var(--card);border:1px solid var(--line)">🔒 <b>Tarefa privada fixa:</b> visível somente para você e nunca entra no Relatório das 20h.</div>`
          : (podeAlternarPriv
            ? `<label class="tr-priv-card">
                <input type="checkbox" data-d="privada"${privInicial ? " checked" : ""}>
                <div><b>🔒 Tarefa privada</b><span>Somente você consegue ver esta tarefa e os anexos dela. Ela também não entra no Relatório das 20h.</span></div>
              </label>`
            : "")}
        ${repPend ? `<div class="tr-rep-hint">⏳ Aguardando aceite de <b>${esc(rep.para.nome)}</b>. Volte para <b>${esc(tarefa.dono?.nome || "você")}</b> para cancelar o repasse ou escolha outro colega.</div>`
          : (temEquipe && !privInicial && (!editando || tarefa.status !== "concluida") ? `<div class="tr-sub">Dica: ao escolher outro colega como responsável, ele recebe uma notificação para aceitar ou recusar.</div>` : "")}
      </section>
    </div>

    <div class="tr-drawer-foot">
      <span class="tr-sub" data-d="msg" style="color:var(--danger);flex:1"></span>
      <div class="tr-drawer-foot-acts">
        <button class="btn" type="button" data-drw="fechar">Cancelar</button>
        <button class="btn primary" type="submit" data-d="salvar">${editando ? "Salvar alterações" : "Criar tarefa"}</button>
      </div>
    </div>
  </form>`;

  document.body.appendChild(bg);
  requestAnimationFrame(() => bg.classList.add("aberto"));

  const q = s => bg.querySelector(`[data-d="${s}"]`);
  const setMsg = (txt, ok = false) => {
    const elMsg = q("msg");
    if (!elMsg) return;
    elMsg.style.color = ok ? "var(--ok)" : "var(--danger)";
    elMsg.textContent = txt || "";
  };

  function renderAnexos() {
    const cnt = q("cnt-anx");
    if (cnt) cnt.textContent = `${itensAnexos.length} / ${maxAnexos} anexos · até ${maxMB} MB`;
    const grid = q("up-grid");
    if (!grid) return;
    grid.hidden = !itensAnexos.length;
    grid.innerHTML = itensAnexos.map((a, idx) => {
      const pct = Math.max(0, Math.min(100, Math.round((a.prog || 0) * 100)));
      const st = a.erro
        ? esc(a.erro)
        : (a.prog < 1 ? esc(a.statusTxt || `${pct}%`) : formatarBytes(a.tamanho || a.file?.size || 0));
      return `<div class="tr-up-card${a.erro ? " erro" : ""}" data-anx-idx="${idx}">
        <button type="button" class="tr-up-rm" data-anx-rm="${idx}" title="Remover anexo" aria-label="Remover ${esc(a.nome)}">✕</button>
        <div class="tr-up-prev">
          ${a.previewUrl ? `<img src="${a.previewUrl}" alt="${esc(a.nome)}">` : `<span class="doc-ico">${iconeArquivo(a.nome, a.tipo)}</span>`}
        </div>
        ${a.prog < 1 && !a.erro ? `<div class="tr-up-bar"><i style="width:${pct}%"></i></div>` : ""}
        <div class="tr-up-info">
          <div class="tr-up-nome" title="${esc(a.nome)}">${esc(a.nome)}</div>
          <div class="tr-up-st">${st}</div>
          ${a.erro ? `<button type="button" class="tr-up-retry" data-anx-retry="${idx}">Tentar de novo</button>` : ""}
        </div>
      </div>`;
    }).join("");
  }

  function renderLinks() {
    const box = q("links-list");
    if (!box) return;
    if (!itensLinks.length) { box.innerHTML = ""; return; }
    box.innerHTML = itensLinks.map((l, idx) => `<div class="tr-link-item">
      <a href="${esc(l.url)}" target="_blank" rel="noopener">🔗 ${esc(rotuloLink(l))}</a>
      <button type="button" class="tr-link-btn" data-lnk-rm="${idx}" style="color:var(--danger)">Remover</button>
    </div>`).join("");
  }

  function iniciarUploadItem(item) {
    item.erro = null;
    item.prog = 0.1;
    item.statusTxt = "enviando…";
    renderAnexos();
    item.promessa = enviarAnexoTarefa(
      item.file,
      cfg,
      p => { item.prog = p; renderAnexos(); },
      s => { item.statusTxt = s; renderAnexos(); }
    ).then(
      r => {
        item.chave = r.chave;
        item.nome = r.nome || item.file.name;
        item.tipo = r.tipo || item.file.type;
        item.categoria = r.categoria || (RE_EXT_IMG.test(item.nome) ? "imagem" : "arquivo");
        item.tamanho = r.tamanho || item.file.size;
        item.prog = 1;
        item.statusTxt = "";
        renderAnexos();
      },
      err => {
        item.erro = err?.message || "Falha no envio";
        item.statusTxt = "";
        renderAnexos();
      }
    );
  }

  function adicionarArquivos(files) {
    setMsg("");
    for (const file of files) {
      if (itensAnexos.length >= maxAnexos) {
        setMsg(`Limite de ${maxAnexos} anexos por tarefa.`);
        break;
      }
      if (!RE_EXT_ANEXO.test(file.name)) {
        setMsg(`"${file.name}": formato não permitido. Envie imagem, PDF, Word, Excel ou TXT.`);
        continue;
      }
      if (file.size > maxMB * 1048576) {
        setMsg(`"${file.name}" passa de ${maxMB} MB.`);
        continue;
      }
      const ehImg = RE_EXT_IMG.test(file.name) || String(file.type || "").startsWith("image/");
      const item = {
        existente: false,
        file,
        chave: "",
        nome: file.name,
        tipo: file.type || "",
        categoria: ehImg ? "imagem" : "arquivo",
        tamanho: file.size,
        previewUrl: ehImg ? URL.createObjectURL(file) : "",
        localUrl: ehImg,
        prog: 0,
        erro: null,
        statusTxt: "",
      };
      itensAnexos.push(item);
      iniciarUploadItem(item);
    }
    renderAnexos();
  }

  function adicionarLinkAtual() {
    const inpUrl = bg.querySelector('[data-lnk="url"]');
    const inpRot = bg.querySelector('[data-lnk="rotulo"]');
    let url = (inpUrl?.value || "").trim();
    if (!url) return false;
    if (itensLinks.length >= maxLinks) { setMsg(`No máximo ${maxLinks} links por tarefa.`); return false; }
    if (/^www\./i.test(url)) url = `https://${url}`;
    if (!/^https?:\/\/\S+/i.test(url)) { setMsg("Informe um link válido começando com https://"); inpUrl.focus(); return false; }
    itensLinks.push({ url, rotulo: (inpRot?.value || "").trim().slice(0, 80) });
    inpUrl.value = "";
    if (inpRot) inpRot.value = "";
    setMsg("");
    renderLinks();
    return true;
  }

  const onPaste = ev => {
    if (!bg.isConnected) { document.removeEventListener("paste", onPaste); return; }
    const imgs = extrairImagensDoPaste(ev);
    if (!imgs.length) return;
    ev.preventDefault();
    adicionarArquivos(imgs);
    setMsg(`${imgs.length} imagem(ns) colada(s) da área de transferência!`, true);
  };

  const onKeydown = ev => {
    if (ev.key === "Escape") { ev.preventDefault(); fechar(); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
      ev.preventDefault();
      bg.querySelector('[data-drw="form"]')?.requestSubmit();
    }
  };

  function fechar() {
    document.removeEventListener("paste", onPaste);
    document.removeEventListener("keydown", onKeydown);
    itensAnexos.forEach(a => { if (a.localUrl && a.previewUrl) try { URL.revokeObjectURL(a.previewUrl); } catch {} });
    bg.classList.remove("aberto");
    setTimeout(() => bg.remove(), 180);
  }

  document.addEventListener("paste", onPaste);
  document.addEventListener("keydown", onKeydown);

  bg.addEventListener("click", ev => {
    if (ev.target === bg || ev.target.closest('[data-drw="fechar"]')) { fechar(); return; }
    const btnPri = ev.target.closest("[data-pri]");
    if (btnPri) {
      prioridadeSel = btnPri.dataset.pri;
      bg.querySelectorAll("[data-pri]").forEach(b => b.setAttribute("aria-pressed", b.dataset.pri === prioridadeSel));
      return;
    }
    const atalho = ev.target.closest("[data-prazo-set]");
    if (atalho) {
      const inp = q("prazo");
      if (inp) inp.value = atalho.dataset.prazoSet;
      return;
    }
    const rmAnx = ev.target.closest("[data-anx-rm]");
    if (rmAnx) {
      const idx = Number(rmAnx.dataset.anxRm);
      const [rem] = itensAnexos.splice(idx, 1);
      if (rem?.localUrl && rem.previewUrl) try { URL.revokeObjectURL(rem.previewUrl); } catch {}
      renderAnexos();
      return;
    }
    const retryAnx = ev.target.closest("[data-anx-retry]");
    if (retryAnx) {
      const item = itensAnexos[Number(retryAnx.dataset.anxRetry)];
      if (item?.file) iniciarUploadItem(item);
      return;
    }
    const rmLnk = ev.target.closest("[data-lnk-rm]");
    if (rmLnk) {
      itensLinks.splice(Number(rmLnk.dataset.lnkRm), 1);
      renderLinks();
      return;
    }
    if (ev.target.closest('[data-d="add-link"]')) { adicionarLinkAtual(); return; }
  });

  const drop = q("drop");
  const fileInp = q("file");
  drop.onclick = () => fileInp.click();
  drop.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInp.click(); } };
  fileInp.onchange = () => { adicionarArquivos([...fileInp.files]); fileInp.value = ""; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("on"); };
  drop.ondragleave = () => drop.classList.remove("on");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("on"); adicionarArquivos([...e.dataTransfer.files]); };

  bg.querySelector('[data-lnk="url"]')?.addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); adicionarLinkAtual(); }
  });

  const chkPriv = q("privada");
  const selDono = q("dono");
  if (chkPriv && selDono) {
    chkPriv.addEventListener("change", () => {
      selDono.disabled = chkPriv.checked;
      if (chkPriv.checked) selDono.value = cfg.login;
    });
  }

  bg.querySelector('[data-drw="form"]').addEventListener("submit", async ev => {
    ev.preventDefault();
    const titulo = q("titulo").value.trim();
    if (!titulo) { setMsg("Informe o título da tarefa."); q("titulo").focus(); return; }
    // Se o usuário digitou um link no campo e esqueceu de clicar "+ Link", inclui automaticamente
    if ((bg.querySelector('[data-lnk="url"]')?.value || "").trim()) {
      if (!adicionarLinkAtual()) return;
    }

    const btnSalvar = q("salvar");
    btnSalvar.disabled = true;
    const textoOrig = btnSalvar.textContent;
    btnSalvar.textContent = "Salvando…";
    setMsg("");

    try {
      const pendentes = itensAnexos.filter(a => !a.existente && a.promessa && !a.chave && !a.erro);
      if (pendentes.length) {
        btnSalvar.textContent = "Finalizando anexos…";
        await Promise.allSettled(pendentes.map(a => a.promessa));
      }
      if (itensAnexos.some(a => a.erro)) {
        setMsg("Resolva ou remova o anexo com erro antes de salvar.");
        btnSalvar.disabled = false;
        btnSalvar.textContent = textoOrig;
        return;
      }

      const ehPriv = soPriv || (chkPriv ? Boolean(chkPriv.checked) : privInicial);
      const payload = {
        titulo,
        descricao: q("descricao").value,
        observacoes: q("observacoes").value,
        clienteId: q("cliente").value,
        prazo: q("prazo").value,
        prioridade: prioridadeSel,
        repetir: q("repetir").value,
        privada: ehPriv,
        links: itensLinks,
        anexos: itensAnexos.map(a => (a.existente ? { id: a.id } : { chave: a.chave, nome: a.nome })),
      };
      if (editando) payload.id = tarefa.id;
      if (selDono && !ehPriv) payload.dono = selDono.value || cfg.login;

      const r = await api("tarefa.salvar", payload);
      let msg = editando ? "Tarefa atualizada" : (ehPriv ? "Tarefa privada criada" : "Tarefa criada");
      if (r.acaoRepasse === "solicitado") msg = `Salvo! Repasse enviado para aceite de ${r.tarefa?.repasse?.para?.nome || "colega"}.`;
      else if (r.acaoRepasse === "cancelado") msg = "Repasse cancelado e tarefa salva";
      else if (visao === "hoje" && payload.prazo && payload.prazo > cfg.hoje) msg = `Agendada para ${br(payload.prazo)} (visível na aba Todas)`;
      ctx.toast(msg);
      fechar();
      if (onSalvo) onSalvo(r);
      if (window.QZ_atualizarNotificacoesGlobais) window.QZ_atualizarNotificacoesGlobais();
    } catch (er) {
      setMsg(er.message || "Não foi possível salvar a tarefa.");
      btnSalvar.disabled = false;
      btnSalvar.textContent = textoOrig;
    }
  });

  renderAnexos();
  renderLinks();
  setTimeout(() => {
    const alvo = q(focoCampo) || q("titulo");
    if (alvo) alvo.focus();
  }, 40);
}
