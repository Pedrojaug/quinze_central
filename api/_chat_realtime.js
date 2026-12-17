// Hub SSE (Server-Sent Events) em memória para tempo real do Chat Interno (Hostinger VPS / Node.js 22 persistente).
// Suporta múltiplas abas por usuário, presença online, indicador "digitando" e heartbeat periódico para o proxy Traefik.
import { normLoginChat } from "./_chat_regras.js";

const conexoes = new Map(); // Map<login, Set<{ res, timer }>>

export function listarOnline() {
  return [...conexoes.keys()].sort();
}

export function contarConexoesChat() {
  let total = 0;
  for (const set of conexoes.values()) total += set.size;
  return total;
}

function escreverSse(res, evento, dados) {
  try {
    if (res.writableEnded || res.destroyed) return false;
    const payload = `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`;
    res.write(payload);
    return true;
  } catch {
    return false;
  }
}

export function publicarEventoChat(destinatarios, evento) {
  if (!evento || !evento.tipo) return 0;
  const alvos = destinatarios === null
    ? [...conexoes.keys()]
    : [...new Set((Array.isArray(destinatarios) ? destinatarios : [...(destinatarios || [])]).map(normLoginChat).filter(Boolean))];

  let entregues = 0;
  for (const lg of alvos) {
    const set = conexoes.get(lg);
    if (!set || !set.size) continue;
    for (const item of [...set]) {
      const ok = escreverSse(item.res, evento.tipo, evento);
      if (ok) {
        entregues++;
      } else {
        if (item.timer) clearInterval(item.timer);
        set.delete(item);
      }
    }
    if (!set.size) conexoes.delete(lg);
  }
  return entregues;
}

export function registrarConexaoSse(login, res, { intervaloPingMs = 25000 } = {}) {
  const lg = normLoginChat(login);
  if (!lg || !res) return () => {};

  if (typeof res.setHeader === "function" && !res.headersSent) {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
  }
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  let set = conexoes.get(lg);
  const eraOffline = !set || set.size === 0;
  if (!set) {
    set = new Set();
    conexoes.set(lg, set);
  }

  let encerrado = false;
  const item = { res, timer: null };
  set.add(item);

  escreverSse(res, "hello", {
    tipo: "hello",
    login: lg,
    online: listarOnline(),
    agora: new Date().toISOString(),
  });

  if (eraOffline) {
    const outros = [...conexoes.keys()].filter(k => k !== lg);
    if (outros.length) {
      publicarEventoChat(outros, {
        tipo: "presenca",
        login: lg,
        online: true,
        onlineLista: listarOnline(),
      });
    }
  }

  if (intervaloPingMs > 0) {
    item.timer = setInterval(() => {
      try {
        if (res.writableEnded || res.destroyed) {
          desconectar();
          return;
        }
        res.write(": ping\n\n");
      } catch {
        desconectar();
      }
    }, intervaloPingMs);
    if (typeof item.timer.unref === "function") item.timer.unref();
  }

  function desconectar() {
    if (encerrado) return;
    encerrado = true;
    if (item.timer) clearInterval(item.timer);
    const atual = conexoes.get(lg);
    if (atual) {
      atual.delete(item);
      if (!atual.size) {
        conexoes.delete(lg);
        const restantes = [...conexoes.keys()];
        if (restantes.length) {
          publicarEventoChat(restantes, {
            tipo: "presenca",
            login: lg,
            online: false,
            onlineLista: listarOnline(),
          });
        }
      }
    }
  }

  if (typeof res.on === "function") {
    res.on("close", desconectar);
    res.on("error", desconectar);
  }
  return desconectar;
}

export function resetarHubChat() {
  for (const set of conexoes.values()) {
    for (const item of set) {
      if (item.timer) clearInterval(item.timer);
    }
  }
  conexoes.clear();
}
