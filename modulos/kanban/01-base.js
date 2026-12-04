// Tarefas > Kanban (Task #9) — 01-base.js: estado compartilhado, API e helpers.
const { esc, br, brHora, mesBr } = window.QZ.fmt;
const kbUi = window.QZ.ui;
const kbApi = window.QZ.criarApi("kan");

const kbState = {
  ctx: null,
  el: null,
  dados: null,
  mes: "",
  filtros: {
    clienteId: "",
    responsavel: "",
    da: "",
    tipoMidia: "",
    busca: "",
  },
  dragId: null,
  carregando: false,
};

function kbMontarTituloPreview(dataPeca, formato, tituloResumo) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(dataPeca || ""))
    ? `${dataPeca.slice(8, 10)}/${dataPeca.slice(5, 7)}`
    : "";
  const f = String(formato || "").trim().toUpperCase();
  const t = String(tituloResumo || "").trim().toUpperCase();
  return [d, f, t].filter(Boolean).join(" - ");
}

function kbIniciais(nome) {
  const p = String(nome || "?").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function kbPessoaInfo(login, nomeFallback) {
  const eq = kbState.dados?.equipe || [];
  const u = eq.find(x => x.login === login);
  return {
    login: login || "",
    nome: u?.nome || nomeFallback || login || "",
    avatar: u?.avatar || null,
  };
}

function kbAvatarMini(login, nomeFallback, titlePrefix) {
  if (!login && !nomeFallback) return "";
  const info = kbPessoaInfo(login, nomeFallback);
  const ttl = `${titlePrefix ? titlePrefix + ": " : ""}${info.nome}`;
  if (info.avatar && /^data:image\//.test(info.avatar)) {
    return `<span class="kb-av" title="${esc(ttl)}"><img src="${esc(info.avatar)}" alt="${esc(info.nome)}"></span>`;
  }
  return `<span class="kb-av" title="${esc(ttl)}">${esc(kbIniciais(info.nome))}</span>`;
}

function kbRotuloColuna(colId) {
  return (kbState.dados?.colunas || []).find(c => c.id === colId)?.nome || colId;
}

function kbFormatarMes(ym) {
  if (!ym) return "";
  if (typeof mesBr === "function") return mesBr(ym);
  const [a, m] = String(ym).split("-");
  return `${m}/${a}`;
}

function kbLerArquivoBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ""));
    fr.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    fr.readAsDataURL(file);
  });
}

async function kbSubirArquivoPeca(file, onProgresso) {
  try {
    const t = await kbApi.post("upload.token", { nome: file.name, tamanho: file.size });
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", t.url, true);
      Object.entries(t.headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
      if (t.tipo) xhr.setRequestHeader("x-content-type", t.tipo);
      xhr.setRequestHeader("x-content-length", String(file.size));
      xhr.setRequestHeader("x-api-blob-request-id", Math.random().toString(16).slice(2) + Date.now());
      xhr.setRequestHeader("x-api-blob-request-attempt", "0");
      xhr.upload.onprogress = ev => {
        if (ev.lengthComputable && onProgresso) onProgresso(ev.loaded / ev.total);
      };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("blob_" + xhr.status)));
      xhr.onerror = () => reject(new Error("rede"));
      xhr.send(file);
    });
    return { chave: t.chave, nome: file.name };
  } catch {
    if (file.size > 3.2 * 1024 * 1024) {
      throw new Error(`Não foi possível enviar "${file.name}" diretamente. Para arquivos grandes, use um link do Google Drive.`);
    }
    const b64 = await kbLerArquivoBase64(file);
    const up = await kbApi.post("upload.arquivo", { nome: file.name, b64 });
    return { chave: up.chave, nome: up.nome || file.name };
  }
}
