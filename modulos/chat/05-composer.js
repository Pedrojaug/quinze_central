// Composer do Chat: envio de texto, @menções, QZ_Emoji, upload de arquivos/prints (Ctrl+V) e gravação de áudio.
let chatGravador = null;
let chatGravChunks = [];
let chatGravStream = null;
let chatGravInicio = 0;
let chatGravTimer = null;
let chatUltimoPingTyping = 0;
const chatFilaEnvio = [];
let chatProcessandoFila = false;

function chatFocarInput({ forcar = false } = {}) {
  if (!CHAT_ST.aberto || CHAT_ST.modal || chatGravador) return false;
  if (document.getElementById("qzChamarModalOv")) return false;
  if ((Number(window.innerWidth) || 1440) <= 760) return false;
  const inp = document.getElementById("qzcInput");
  if (!inp || typeof inp.focus !== "function") return false;
  if (!forcar) {
    const ativoId = document.activeElement?.id || "";
    if (["qzcSideFiltro", "qzcUsuariosFiltro", "qzcBuscaInp", "qzcEditInp"].includes(ativoId)) return false;
  }
  try {
    inp.focus({ preventScroll: true });
  } catch {
    try { inp.focus(); } catch {}
  }
  if (typeof inp.setSelectionRange === "function") {
    const fim = String(inp.value || "").length;
    try { inp.setSelectionRange(fim, fim); } catch {}
  }
  return true;
}

function chatRenderizarComposer() {
  const wrap = document.getElementById("qzcComp");
  if (!wrap) return;
  const c = chatObterCanal(CHAT_ST.canalAtualId);
  if (!c) { wrap.innerHTML = ""; return; }
  if (c.arquivado) {
    wrap.innerHTML = `<div style="text-align:center;font-size:13px;color:var(--ink2);padding:6px">🔒 Canal arquivado (somente leitura) — histórico preservado.</div>`;
    return;
  }

  if (chatGravador) {
    const seg = Math.floor((Date.now() - chatGravInicio) / 1000);
    wrap.innerHTML = `
      <div class="qzc-rec-bar">
        <span class="qzc-rec-dot"></span>
        <span class="qzc-rec-time" id="qzcRecTime">Gravando áudio… ${chatFmtDuracao(seg)}</span>
        <button type="button" class="qzc-btn-sm" data-qzc-rec-cancel>Cancelar</button>
        <button type="button" class="qzc-btn-sm pri" data-qzc-rec-send>Enviar áudio</button>
      </div>`;
    return;
  }

  const replyHtml = CHAT_ST.replyTo ? `
    <div class="qzc-reply-bar">
      <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <b>Respondendo a ${chatEsc(CHAT_ST.replyTo.autorNome)}:</b> ${chatEsc(CHAT_ST.replyTo.preview)}
      </div>
      <button type="button" class="qzc-icbtn" data-qzc-cancel-reply title="Cancelar resposta" style="width:24px;height:24px">✕</button>
    </div>` : "";

  const attsHtml = CHAT_ST.anexosPendentes.length ? `
    <div class="qzc-pending-atts">
      ${CHAT_ST.anexosPendentes.map((a, idx) => `
        <span class="qzc-pend-chip">
          <span>${a.categoria === "imagem" ? "🖼️" : a.categoria === "audio" ? "🎙️" : a.categoria === "video" ? "🎬" : "📎"} ${chatEsc(a.nome)}</span>
          <button type="button" data-qzc-rem-att="${idx}" title="Remover">✕</button>
        </span>`).join("")}
    </div>` : "";

  const prevVal = document.getElementById("qzcInput")?.value || "";
  wrap.innerHTML = `
    <div id="qzcMentionPop" class="qzc-mention-pop" hidden></div>
    ${replyHtml}
    ${attsHtml}
    <div class="qzc-comp-row">
      <input type="file" id="qzcFileIn" multiple hidden>
      <button type="button" class="qzc-tool-btn" data-qzc-anexar title="Anexar imagem, vídeo ou arquivo">📎</button>
      <button type="button" class="qzc-tool-btn" data-qzc-gravar title="Gravar mensagem de áudio">🎙️</button>
      <button type="button" class="qzc-tool-btn" data-qzc-emoji title="Inserir emoji">😊</button>
      <textarea class="qzc-input" id="qzcInput" rows="1" placeholder="Mensagem em ${chatEsc(c.nome)}… (Enter envia, Shift+Enter quebra linha, Ctrl+V cola print)">${chatEsc(prevVal)}</textarea>
      <button type="button" class="qzc-send-btn" id="qzcSendBtn" ${CHAT_ST.enviando ? "disabled" : ""}>Enviar</button>
    </div>
  `;

  const inp = document.getElementById("qzcInput");
  if (inp) {
    inp.addEventListener("input", () => {
      inp.style.height = "auto";
      inp.style.height = Math.min(130, inp.scrollHeight) + "px";
      chatAtualizarAutocompleteMencao(inp);
      const agora = Date.now();
      if (agora - chatUltimoPingTyping > 2500 && CHAT_ST.canalAtualId) {
        chatUltimoPingTyping = agora;
        chatApiPost("digitando", { canalId: CHAT_ST.canalAtualId }).catch(() => {});
      }
    });
    inp.addEventListener("keydown", ev => {
      const pop = document.getElementById("qzcMentionPop");
      if (pop && !pop.hidden && (ev.key === "Enter" || ev.key === "Tab")) {
        const prim = pop.querySelector(".qzc-mention-opt");
        if (prim) {
          ev.preventDefault();
          chatAplicarMencao(inp, prim.dataset.nome);
          return;
        }
      }
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        chatEnviarMensagemAtual();
      }
    });
    inp.addEventListener("paste", ev => {
      const itens = ev.clipboardData?.items || [];
      const arquivos = [];
      for (const it of itens) {
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f) arquivos.push(f);
        }
      }
      if (arquivos.length) {
        ev.preventDefault();
        chatProcessarUploads(arquivos);
      }
    });
  }

  document.getElementById("qzcFileIn")?.addEventListener("change", ev => {
    const files = [...(ev.target.files || [])];
    ev.target.value = "";
    if (files.length) chatProcessarUploads(files);
  });
  document.getElementById("qzcSendBtn")?.addEventListener("click", () => chatEnviarMensagemAtual());
}

function chatAtualizarAutocompleteMencao(inp) {
  const pop = document.getElementById("qzcMentionPop");
  if (!pop) return;
  const pos = inp.selectionStart || 0;
  const antes = inp.value.slice(0, pos);
  const m = /(?:^|[\s([{"'])@([A-Za-zÀ-ÿ0-9._-]{0,30})$/.exec(antes);
  if (!m) { pop.hidden = true; return; }
  const termo = m[1].toLowerCase();
  const candidatos = CHAT_ST.equipe
    .filter(p => p.login !== CHAT_ST.eu?.login && (!termo || p.nome.toLowerCase().includes(termo) || p.login.includes(termo)))
    .slice(0, 6);
  if (!candidatos.length) { pop.hidden = true; return; }
  pop.innerHTML = candidatos.map((p, i) => `
    <button type="button" class="qzc-mention-opt${i === 0 ? " sel" : ""}" data-nome="${chatEsc(p.nome)}">
      ${chatAvatarHtml(p.avatar, p.nome, "qzc-ch-av")}
      <b>${chatEsc(p.nome)}</b>
      <span style="font-size:11.5px;color:var(--ink2)">@${chatEsc(p.login)}</span>
    </button>
  `).join("");
  pop.hidden = false;
  pop.querySelectorAll(".qzc-mention-opt").forEach(btn => {
    btn.addEventListener("click", () => chatAplicarMencao(inp, btn.dataset.nome));
  });
}

function chatAplicarMencao(inp, nome) {
  const pos = inp.selectionStart || 0;
  const antes = inp.value.slice(0, pos);
  const depois = inp.value.slice(pos);
  const novoAntes = antes.replace(/@[A-Za-zÀ-ÿ0-9._-]*$/, `@${nome} `);
  inp.value = novoAntes + depois;
  inp.focus();
  inp.setSelectionRange(novoAntes.length, novoAntes.length);
  const pop = document.getElementById("qzcMentionPop");
  if (pop) pop.hidden = true;
}

function chatArquivoParaBase64(blob) {
  return new Promise((resolve, reject) => {
    const rd = new FileReader();
    rd.onload = () => resolve(String(rd.result || ""));
    rd.onerror = () => reject(new Error("Falha ao ler arquivo."));
    rd.readAsDataURL(blob);
  });
}

async function chatUploadUnico(file, { categoria = "", duracaoSeg = null } = {}) {
  const canalId = CHAT_ST.canalAtualId;
  if (!canalId) return null;
  // Arquivos maiores (> 3 MB) vão direto via PUT /__blob/; menores e áudios via POST base64
  if (file.size > 3 * 1024 * 1024) {
    const prep = await chatApiPost("anexo.preparar", {
      canalId, nome: file.name || "arquivo", tipo: file.type, tamanho: file.size, categoria, duracaoSeg,
    });
    const rPut = await fetch(prep.upload.url, {
      method: "PUT",
      credentials: "same-origin",
      headers: prep.upload.headers || {},
      body: file,
    });
    if (!rPut.ok) throw new Error("Falha ao enviar arquivo.");
    return prep.anexo;
  }
  const dados = await chatArquivoParaBase64(file);
  const r = await chatApiPost("anexo", {
    canalId,
    nome: file.name || (categoria === "audio" ? "audio.webm" : "print.png"),
    tipo: file.type,
    categoria,
    duracaoSeg,
    dados,
  });
  return r.anexo;
}

async function chatProcessarUploads(files) {
  const lista = [...files].slice(0, Math.max(0, 5 - CHAT_ST.anexosPendentes.length));
  if (!lista.length) return;
  CHAT_ST.enviando = true;
  chatRenderizarComposer();
  try {
    for (const f of lista) {
      const an = await chatUploadUnico(f);
      if (an) CHAT_ST.anexosPendentes.push(an);
    }
  } catch (e) {
    alert(e.message || "Não foi possível anexar o arquivo.");
  } finally {
    CHAT_ST.enviando = false;
    chatRenderizarComposer();
  }
}

async function chatProcessarFilaEnvio() {
  if (chatProcessandoFila) return;
  chatProcessandoFila = true;
  try {
    while (chatFilaEnvio.length) {
      const item = chatFilaEnvio.shift();
      try {
        const r = await chatApiPost("enviar", {
          canalId: item.canalId,
          texto: item.texto,
          anexos: item.anexos,
          respostaAId: item.respostaAId,
        });
        if (r?.mensagem) {
          if (!Array.isArray(CHAT_ST.mensagens[item.canalId])) CHAT_ST.mensagens[item.canalId] = [];
          if (!CHAT_ST.mensagens[item.canalId].some(m => m.id === r.mensagem.id)) {
            CHAT_ST.mensagens[item.canalId].push(r.mensagem);
          }
          if (CHAT_ST.canalAtualId === item.canalId) {
            chatRenderizarMensagens({ rolarFim: true });
          }
        }
      } catch (e) {
        const inpAtual = document.getElementById("qzcInput");
        if (inpAtual && !inpAtual.value.trim() && item.texto && CHAT_ST.canalAtualId === item.canalId) {
          inpAtual.value = item.texto;
        }
        if (typeof window.toast === "function") {
          window.toast(e.message || "Falha ao enviar mensagem.");
        } else {
          alert(e.message || "Falha ao enviar mensagem.");
        }
      }
    }
  } finally {
    chatProcessandoFila = false;
  }
}

function chatEnviarMensagemAtual() {
  if (CHAT_ST.enviando || !CHAT_ST.canalAtualId) return;
  const inp = document.getElementById("qzcInput");
  const texto = String(inp?.value || "").trim();
  const anexos = [...CHAT_ST.anexosPendentes];
  if (!texto && !anexos.length) return;

  const canalId = CHAT_ST.canalAtualId;
  const replyAId = CHAT_ST.replyTo?.id || null;
  const precisavaLimparBarra = Boolean(CHAT_ST.replyTo || CHAT_ST.anexosPendentes.length);

  if (inp) {
    inp.value = "";
    inp.style.height = "auto";
  }
  const pop = document.getElementById("qzcMentionPop");
  if (pop) pop.hidden = true;
  window.QZ_Emoji?.fechar();

  CHAT_ST.replyTo = null;
  CHAT_ST.anexosPendentes = [];
  if (precisavaLimparBarra) {
    chatRenderizarComposer();
    document.getElementById("qzcInput")?.focus();
  }

  chatFilaEnvio.push({ canalId, texto, anexos, respostaAId: replyAId });
  chatProcessarFilaEnvio();
}

async function chatIniciarGravacaoAudio() {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    alert("Seu navegador não suporta gravação de áudio direta.");
    return;
  }
  try {
    chatGravStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const tipos = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
    const mime = tipos.find(t => MediaRecorder.isTypeSupported(t)) || "";
    chatGravChunks = [];
    chatGravador = mime ? new MediaRecorder(chatGravStream, { mimeType: mime, audioBitsPerSecond: 32000 }) : new MediaRecorder(chatGravStream);
    chatGravador.ondataavailable = ev => { if (ev.data?.size) chatGravChunks.push(ev.data); };
    chatGravInicio = Date.now();
    chatGravador.start(250);
    chatRenderizarComposer();
    chatGravTimer = setInterval(() => {
      const seg = Math.floor((Date.now() - chatGravInicio) / 1000);
      const el = document.getElementById("qzcRecTime");
      if (el) el.textContent = `Gravando áudio… ${chatFmtDuracao(seg)}`;
      if (seg >= 180) chatFinalizarGravacaoAudio(true);
    }, 500);
  } catch {
    alert("Permita o uso do microfone no navegador para gravar áudio.");
  }
}

function chatFinalizarGravacaoAudio(enviarAgora) {
  if (!chatGravador) return;
  const rec = chatGravador;
  const duracaoSeg = Math.max(1, Math.round((Date.now() - chatGravInicio) / 1000));
  const mime = rec.mimeType || "audio/webm";
  clearInterval(chatGravTimer);
  chatGravTimer = null;
  chatGravador = null;

  rec.onstop = async () => {
    try { chatGravStream?.getTracks().forEach(t => t.stop()); } catch {}
    chatGravStream = null;
    if (!enviarAgora || !chatGravChunks.length) {
      chatGravChunks = [];
      chatRenderizarComposer();
      return;
    }
    const ext = mime.includes("mp4") ? "m4a" : "webm";
    const blob = new Blob(chatGravChunks, { type: mime });
    chatGravChunks = [];
    blob.name = `audio-${Date.now()}.${ext}`;
    CHAT_ST.enviando = true;
    chatRenderizarComposer();
    try {
      const anexo = await chatUploadUnico(blob, { categoria: "audio", duracaoSeg });
      if (anexo) {
        const r = await chatApiPost("enviar", {
          canalId: CHAT_ST.canalAtualId,
          texto: "",
          anexos: [anexo],
          respostaAId: CHAT_ST.replyTo?.id || null,
        });
        CHAT_ST.replyTo = null;
        if (r.mensagem) {
          CHAT_ST.mensagens[CHAT_ST.canalAtualId] ||= [];
          if (!CHAT_ST.mensagens[CHAT_ST.canalAtualId].some(m => m.id === r.mensagem.id)) {
            CHAT_ST.mensagens[CHAT_ST.canalAtualId].push(r.mensagem);
          }
          chatRenderizarMensagens({ rolarFim: true });
        }
      }
    } catch (e) {
      alert(e.message || "Falha ao enviar áudio.");
    } finally {
      CHAT_ST.enviando = false;
      chatRenderizarComposer();
    }
  };
  try { rec.stop(); } catch { chatRenderizarComposer(); }
}
