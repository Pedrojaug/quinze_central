import { sql } from "./_lib.js";

// Verificação rápida de que o site e o banco estão no ar (não mostra dados).
export default async function handler(req, res) {
  try {
    const [{ v }] = await sql`SELECT coalesce(max(versao), 0)::int AS v FROM schema_migrations`;
    const body = { ok: true, banco: "ok", versaoBanco: v };
    if (globalThis.__qzMigrateBoot) body.migrateBoot = globalThis.__qzMigrateBoot;
    return res.status(200).json(body);
  } catch {
    return res.status(503).json({ ok: false, banco: "indisponivel" });
  }
}
