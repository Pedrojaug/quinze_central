// 01 Atendimento / Minhas Tarefas > Base compartilhada, helpers de data, upload e lightbox.
const { esc, brCurta: br, br: brAno, somarDias, copiar } = QZ.fmt;

const dataHora = iso => (iso ? new Date(iso).toLocaleString("pt-BR", {
  timeZone: "America/Fortaleza",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
}) : "");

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
const ACCEPT_ANEXOS = ".png,.jpg,.jpeg,.jfif,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.txt,image/png,image/jpeg,image/webp,image/gif,application/pdf";
const RE_EXT_ANEXO = /\.(png|jpe?g|jfif|webp|gif|pdf|docx?|xlsx?|txt)$/i;
const RE_EXT_IMG = /\.(png|jpe?g|jfif|webp|gif)$/i;

function formatarBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1048576).toFixed(1).replace(".", ",")} MB`;
}

function urlAnexo(tarefaId, anexoId, download = false) {
  return `/api/m?r=tar/anexo&id=${encodeURIComponent(tarefaId)}&aid=${encodeURIComponent(anexoId)}${download ? "&download=1" : ""}`;
}

function rotuloLink(item) {
  if (item?.rotulo) return item.rotulo;
  try {
    const u = new URL(item?.url || "");
    const host = u.hostname.replace(/^www\./i, "");
    const path = u.pathname && u.pathname !== "/" ? u.pathname.slice(0, 26) : "";
    return `${host}${path}${u.pathname.length > 26 ? "…" : ""}`;
  } catch {
    return String(item?.url || "").slice(0, 40);
  }
}

function iconeArquivo(nome, tipo) {
  const ext = (String(nome || "").toLowerCase().match(/\.([a-z0-9]{1,5})$/) || [])[1] || "";
  if (ext === "pdf" || tipo === "application/pdf") return "📕";
  if (["xls", "xlsx"].includes(ext)) return "📊";
  if (["doc", "docx"].includes(ext)) return "📘";
  if (ext === "txt") return "📄";
  return "📎";
}

function atalhosPrazoLista(hoje) {
  const h = hoje || new Date().toISOString().slice(0, 10);
  const amanha = somarDias(h, 1);
  const proxUtil = proximoDiaUtil(h);
  const proxSeg = proximaSegunda(h);
  const mais7 = somarDias(h, 7);
  return [
    ["Hoje", h],
    ["Amanhã", amanha],
    ...(proxUtil !== amanha ? [[`Próx. dia útil (${br(proxUtil)})`, proxUtil]] : []),
    ...(proxSeg !== amanha && proxSeg !== proxUtil ? [[`Próx. seg (${br(proxSeg)})`, proxSeg]] : []),
    [`+7 dias (${br(mais7)})`, mais7],
    ["Sem prazo", ""],
  ];
}

function extrairImagensDoPaste(ev) {
  const dt = ev.clipboardData;
  if (!dt) return [];
  const saida = [];
  const agoraStamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  let idx = 1;
  const itens = dt.items ? [...dt.items] : [];
  for (const it of itens) {
    if (it.kind !== "file") continue;
    const f = it.getAsFile();
    if (!f) continue;
    const ehImg = String(f.type || "").startsWith("image/") || RE_EXT_IMG.test(f.name || "");
    if (!ehImg) continue;
    if (f.name && RE_EXT_IMG.test(f.name)) {
      saida.push(f);
    } else {
      const ext = f.type === "image/jpeg" ? "jpg" : f.type === "image/webp" ? "webp" : f.type === "image/gif" ? "gif" : "png";
      saida.push(new File([f], `print-${agoraStamp}-${idx++}.${ext}`, { type: f.type || "image/png" }));
    }
  }
  return saida;
}

function lerComoBase64(blob) {
  return new Promise((ok, erro) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || "");
      const idx = s.indexOf(",");
      ok(idx >= 0 ? s.slice(idx + 1) : s);
    };
    fr.onerror = () => erro(new Error("Não deu para ler o arquivo selecionado."));
    fr.readAsDataURL(blob);
  });
}

async function otimizarImagemParaFallback(file, maxBytes) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, erro) => {
      const el = new Image();
      el.onload = () => ok(el);
      el.onerror = () => erro(new Error("Não foi possível processar a imagem."));
      el.src = url;
    });
    const wOrig = img.naturalWidth || img.width || 1;
    const hOrig = img.naturalHeight || img.height || 1;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Navegador não suporta otimização de imagem.");
    const stem = String(file.name || "imagem").replace(/\.[^.]+$/, "") || "imagem";
    for (const maxLado of [2200, 1600, 1200]) {
      const escala = Math.min(1, maxLado / Math.max(wOrig, hOrig));
      canvas.width = Math.max(1, Math.round(wOrig * escala));
      canvas.height = Math.max(1, Math.round(hOrig * escala));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.88, 0.78, 0.68]) {
        const blob = await new Promise(res => canvas.toBlob(res, "image/jpeg", q));
        if (blob && blob.size > 0 && blob.size <= maxBytes) return { blob, nome: `${stem}.jpg` };
      }
    }
    throw new Error("A imagem ainda excede o limite permitido.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function enviarDiretoXhr(url, headers, tipo, storeId, file, onProg) {
  return new Promise((ok, erro) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.setRequestHeader("x-content-type", tipo);
    xhr.setRequestHeader("x-content-length", String(file.size));
    xhr.setRequestHeader("x-api-blob-request-id", `${storeId || "qz"}:${Date.now()}:${Math.random().toString(16).slice(2)}`);
    xhr.upload.onprogress = e => { if (e.lengthComputable && onProg) onProg(e.loaded / e.total); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return ok();
      erro(new Error(`O armazenamento recusou o arquivo (${xhr.status}).`));
    };
    xhr.onerror = () => erro(new Error("Falha de conexão no envio do arquivo."));
    xhr.send(new Blob([file], { type: tipo }));
  });
}

async function enviarAnexoTarefa(file, cfg, onProg, onStatus) {
  const maxServ = Math.min((Number(cfg?.maxMBAnexoServidor) || 3) * 1048576, Math.floor(2.6 * 1048576));
  const ehImg = RE_EXT_IMG.test(file.name) || String(file.type || "").startsWith("image/");

  const enviarViaBase64 = async (blob, nomeEnvio) => {
    onStatus && onStatus("enviando…");
    onProg && onProg(0.55);
    const b64 = await lerComoBase64(blob);
    const r = await api("anexo.upload", { nome: nomeEnvio, b64 });
    onProg && onProg(1);
    return { chave: r.chave, nome: r.nome || nomeEnvio, tipo: r.tipo, categoria: r.categoria, tamanho: r.tamanho || blob.size };
  };

  // Arquivos pequenos (até 2,6 MB, ex.: prints Ctrl+V) vão direto em 1 requisição base64
  if (file.size <= maxServ) {
    try {
      return await enviarViaBase64(file, file.name);
    } catch (e) {
      if (e?.status === 400 || e?.status === 403) throw e;
    }
  }

  // Envio direto para arquivos maiores (até 10 MB)
  let erroDireto = null;
  try {
    onStatus && onStatus("preparando…");
    const t = await api("anexo.preparar", { nome: file.name, tamanho: file.size });
    onStatus && onStatus("enviando…");
    await enviarDiretoXhr(t.url, t.headers, t.tipo, t.storeId, file, onProg);
    onProg && onProg(1);
    return { chave: t.chave, nome: t.nome || file.name, tipo: t.tipo, categoria: t.categoria, tamanho: file.size };
  } catch (e) {
    if (e?.status === 400 || e?.status === 403) throw e;
    erroDireto = e;
  }

  if (ehImg) {
    onStatus && onStatus("otimizando imagem…");
    const ot = await otimizarImagemParaFallback(file, maxServ);
    return await enviarViaBase64(ot.blob, ot.nome);
  }
  throw erroDireto || new Error("Não foi possível enviar o arquivo.");
}

function abrirLightboxAnexo(tarefaId, anexo) {
  let dlg = document.getElementById("qzTarLightbox");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "qzTarLightbox";
    dlg.className = "tr-lb";
    dlg.addEventListener("click", ev => { if (ev.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
  }
  const src = urlAnexo(tarefaId, anexo.id, false);
  const dl = urlAnexo(tarefaId, anexo.id, true);
  dlg.innerHTML = `<div class="tr-lb-box">
    <div class="tr-lb-head">
      <div class="tr-lb-title"><b>${esc(anexo.nome || "Imagem")}</b>${anexo.tamanho ? `<span>${formatarBytes(anexo.tamanho)}</span>` : ""}</div>
      <div class="tr-lb-acts">
        <a class="btn small" href="${src}" target="_blank" rel="noopener">Abrir original ↗</a>
        <a class="btn small primary" href="${dl}" download="${esc(anexo.nome || "anexo")}">Baixar</a>
        <button class="btn small" type="button" data-lb-fechar aria-label="Fechar">✕</button>
      </div>
    </div>
    <div class="tr-lb-body"><img src="${src}" alt="${esc(anexo.nome || "Anexo")}"></div>
  </div>`;
  dlg.querySelector("[data-lb-fechar]").onclick = () => dlg.close();
  if (!dlg.open) dlg.showModal();
}
