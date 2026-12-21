// Regras puras de validação, sanitização e reconciliação de anexos e links do Meu to-do.
// Não importa _lib.js para permitir testes unitários sem DATABASE_URL.
import crypto from "node:crypto";
import { nomeSeguro } from "./_arquivos.js";

export const MAX_ANEXOS_TAREFA = 5;
export const MAX_LINKS_TAREFA = 5;
export const MAX_OBSERVACOES_TAREFA = 3000;
export const MAX_BYTES_ANEXO_DIRETO = 10 * 1024 * 1024;   // 10 MB por arquivo
export const MAX_BYTES_ANEXO_SERVIDOR = 3 * 1024 * 1024;  // 3 MB via base64

export const ANEXOS_TAREFA_MIME = {
  png: { mime: "image/png", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  jpg: { mime: "image/jpeg", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  jpeg: { mime: "image/jpeg", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  jfif: { mime: "image/jpeg", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  webp: { mime: "image/webp", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  gif: { mime: "image/gif", categoria: "imagem", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  pdf: { mime: "application/pdf", categoria: "arquivo", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  doc: { mime: "application/msword", categoria: "arquivo", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", categoria: "arquivo", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  xls: { mime: "application/vnd.ms-excel", categoria: "arquivo", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", categoria: "arquivo", maxBytes: MAX_BYTES_ANEXO_DIRETO },
  txt: { mime: "text/plain", categoria: "arquivo", maxBytes: 5 * 1024 * 1024 },
};

export const MSG_TIPOS_TAREFA = "Envie imagem (PNG, JPG, WEBP, GIF), PDF, Word, Excel ou TXT.";

export function extensaoAnexoTarefa(nomeBruto) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(nomeBruto || "").trim());
  return m ? m[1].toLowerCase() : "";
}

export function prefixoUsuarioTarefa(login) {
  return `tarefas/${nomeSeguro(login || "usuario").toLowerCase()}/`;
}

export function chavePertenceAoUsuario(chave, login) {
  const s = String(chave || "").trim();
  if (!s || s.startsWith("/") || s.includes("..") || !/^[A-Za-z0-9._\/-]{1,300}$/.test(s)) return false;
  if (!s.startsWith(prefixoUsuarioTarefa(login))) return false;
  return Boolean(ANEXOS_TAREFA_MIME[extensaoAnexoTarefa(s)]);
}

function normalizarNomeExibicao(nomeBruto, ext) {
  const limpo = String(nomeBruto || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim();
  const semExt = limpo.replace(/\.[^.]+$/, "").trim() || "anexo";
  const maxStem = Math.max(1, 140 - ext.length - 1);
  return `${semExt.slice(0, maxStem)}.${ext}`;
}

export function montarChaveAnexoTarefa({ login, nome, dia, randHex }) {
  const ext = extensaoAnexoTarefa(nome);
  const spec = ANEXOS_TAREFA_MIME[ext];
  if (!spec) return { erro: "tipo_invalido", msg: MSG_TIPOS_TAREFA };
  const nomeLimpo = normalizarNomeExibicao(nome, ext);
  const semExt = String(nome || "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().replace(/\.[^.]+$/, "");
  const stem = nomeSeguro(semExt || "anexo");
  const diaSeg = String(dia || new Date().toISOString().slice(0, 10)).replace(/[^0-9]/g, "") || "00000000";
  const randSeg = String(randHex || crypto.randomBytes(6).toString("hex")).replace(/[^a-f0-9]/gi, "") || "000000";
  const chave = `${prefixoUsuarioTarefa(login)}${diaSeg}/${randSeg}-${stem}.${ext}`;
  return { chave, ext, tipo: spec.mime, categoria: spec.categoria, maxBytes: spec.maxBytes, nomeLimpo };
}

export function validarUploadBase64Tarefa({ nome, b64, maxBytes = MAX_BYTES_ANEXO_SERVIDOR }) {
  const ext = extensaoAnexoTarefa(nome);
  const spec = ANEXOS_TAREFA_MIME[ext];
  if (!spec) return { erro: "tipo_invalido", msg: MSG_TIPOS_TAREFA };
  if (typeof b64 !== "string") return { erro: "arquivo_vazio", msg: "O arquivo enviado está vazio." };
  const b64Limpo = b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!b64Limpo) return { erro: "arquivo_vazio", msg: "O arquivo enviado está vazio." };
  const limite = Math.min(maxBytes, spec.maxBytes);
  if (b64Limpo.length > Math.ceil(limite * 1.45)) {
    return { erro: "arquivo_grande", msg: `O arquivo passa de ${Math.round(limite / 1048576)} MB.` };
  }
  const buf = Buffer.from(b64Limpo, "base64");
  if (!buf.length) return { erro: "arquivo_vazio", msg: "O arquivo enviado está vazio." };
  if (buf.length > limite) {
    return { erro: "arquivo_grande", msg: `O arquivo passa de ${Math.round(limite / 1048576)} MB.` };
  }
  if (ext === "pdf" && buf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { erro: "pdf_invalido", msg: "O arquivo PDF parece corrompido ou inválido." };
  }
  return { buf, ext, tipo: spec.mime, categoria: spec.categoria, nomeLimpo: normalizarNomeExibicao(nome, ext) };
}

export function normalizarLinksTarefa(entrada) {
  let itens = [];
  if (Array.isArray(entrada)) {
    itens = entrada;
  } else if (typeof entrada === "string") {
    itens = entrada.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  } else {
    return [];
  }
  const vistos = new Set();
  const saida = [];
  for (const item of itens) {
    if (saida.length >= MAX_LINKS_TAREFA) break;
    const rawUrl = typeof item === "string" ? item : (item?.url || "");
    const rawRotulo = typeof item === "object" && item ? String(item.rotulo || "") : "";
    let url = String(rawUrl || "").trim();
    if (!url) continue;
    if (/^www\./i.test(url)) url = `https://${url}`;
    if (!/^https?:\/\/\S+/i.test(url)) continue;
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(parsed.protocol)) continue;
    const finalUrl = parsed.toString().slice(0, 500);
    if (vistos.has(finalUrl)) continue;
    vistos.add(finalUrl);
    const rotulo = rawRotulo.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 80);
    saida.push({ url: finalUrl, rotulo });
  }
  return saida;
}

export function serializarAnexosPublicos(anexos) {
  if (!Array.isArray(anexos) || !anexos.length) return [];
  return anexos
    .filter(a => a && a.id && a.chave)
    .map(a => ({
      id: String(a.id),
      nome: String(a.nome || "anexo"),
      tipo: String(a.tipo || "application/octet-stream"),
      categoria: String(a.categoria || "arquivo"),
      tamanho: Number(a.tamanho) || 0,
    }));
}

export async function reconciliarAnexosTarefa({
  anexosEntrada,
  anexosAtuais = [],
  loginUsuario,
  infoArquivoFn,
  novoIdFn,
  agoraIso,
}) {
  if (!Array.isArray(anexosEntrada)) {
    return { ok: false, statusHttp: 400, code: "anexos_invalido", msg: "Lista de anexos inválida." };
  }
  if (anexosEntrada.length > MAX_ANEXOS_TAREFA) {
    return { ok: false, statusHttp: 400, code: "limite_anexos", msg: `No máximo ${MAX_ANEXOS_TAREFA} anexos por tarefa.` };
  }

  const atuaisPorId = new Map((Array.isArray(anexosAtuais) ? anexosAtuais : []).filter(a => a?.id).map(a => [String(a.id), a]));
  const finais = [];
  const chavesMantidas = new Set();
  const chavesNovasVistas = new Set();

  for (const item of anexosEntrada) {
    if (!item || typeof item !== "object") continue;

    // 1. Anexo já existente na tarefa (mantido pelo id)
    if (item.id && atuaisPorId.has(String(item.id)) && !item.chave) {
      const ex = atuaisPorId.get(String(item.id));
      if (!chavesMantidas.has(ex.chave)) {
        chavesMantidas.add(ex.chave);
        finais.push(ex);
      }
      continue;
    }

    // 2. Novo anexo recém-enviado pelo usuário atual
    const chave = String(item.chave || "").trim();
    if (!chave) {
      return { ok: false, statusHttp: 400, code: "anexo_invalido", msg: "Anexo inválido." };
    }
    if (!chavePertenceAoUsuario(chave, loginUsuario)) {
      return { ok: false, statusHttp: 403, code: "anexo_nao_permitido", msg: "Anexo não autorizado para este usuário." };
    }
    if (chavesNovasVistas.has(chave) || chavesMantidas.has(chave)) continue;

    const ext = extensaoAnexoTarefa(chave);
    const spec = ANEXOS_TAREFA_MIME[ext];
    const info = await infoArquivoFn(chave);
    if (!info || !info.tamanho) {
      return { ok: false, statusHttp: 400, code: "anexo_ausente", msg: "Um dos arquivos não terminou de enviar. Tente novamente." };
    }
    if (info.tamanho > spec.maxBytes) {
      return { ok: false, statusHttp: 400, code: "arquivo_grande", msg: `O arquivo passa de ${Math.round(spec.maxBytes / 1048576)} MB.` };
    }

    chavesNovasVistas.add(chave);
    const id = `anx-${novoIdFn()}`;
    finais.push({
      id,
      chave,
      nome: normalizarNomeExibicao(item.nome || chave.split("/").pop(), ext),
      tipo: spec.mime,
      categoria: spec.categoria,
      tamanho: Number(info.tamanho) || 0,
      enviadoEm: agoraIso || new Date().toISOString(),
    });
  }

  const chavesFinais = new Set(finais.map(a => a.chave));
  const chavesRemovidas = (Array.isArray(anexosAtuais) ? anexosAtuais : [])
    .map(a => a?.chave)
    .filter(c => c && !chavesFinais.has(c));

  return { ok: true, anexos: finais, chavesRemovidas };
}
