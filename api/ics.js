import { sql, requireSession } from "./_lib.js";
import { podeVerAgenda, validarUrlIcal } from "./_agenda_regras.js";

// Lê a agenda externa (link iCal) de um membro da equipe e devolve o .ics para o calendário da página.
export default async function handler(req, res) {
  const me = await requireSession(req, res);
  if (!me) return;
  if (!podeVerAgenda(me)) return res.status(403).json({ error: "sem_acesso" });
  const nome = String(req.query.nome || "").trim();
  if (!nome) return res.status(404).json({ error: "sem_agenda" });

  const r = await sql`SELECT data FROM docs WHERE path = 'config/agenda' AND NOT deleted`;
  const feeds = r[0]?.data?.feeds;
  let url = feeds && typeof feeds === "object" ? feeds[nome] : "";
  if (!url && feeds && typeof feeds === "object") {
    const alvo = nome.toLowerCase();
    const match = Object.entries(feeds).find(([k]) => String(k || "").trim().toLowerCase() === alvo);
    if (match) url = match[1];
  }
  if (!url) return res.status(404).json({ error: "sem_agenda" });

  const valid = validarUrlIcal(url);
  if (!valid.ok || !valid.url) return res.status(400).json({ error: "link_invalido" });

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const up = await fetch(valid.url, { signal: ctrl.signal, redirect: "follow", headers: { "user-agent": "QuinzeCentral/1.0" } });
    clearTimeout(t);
    if (!up.ok) return res.status(502).json({ error: "agenda_indisponivel", status: up.status });
    const text = await up.text();
    if (text.length > 5_000_000 || !/BEGIN:VCALENDAR/.test(text)) return res.status(502).json({ error: "nao_e_ical" });
    res.setHeader("content-type", "text/calendar; charset=utf-8");
    res.setHeader("cache-control", "private, max-age=120");
    res.statusCode = 200;
    return res.end(text);
  } catch {
    return res.status(502).json({ error: "agenda_indisponivel" });
  }
}
