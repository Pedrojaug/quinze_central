import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  VERSAO_BASE_LEGADA,
  parsearNomeMigration,
  listarMigrations,
  calcularPendentes,
  dividirComandosSql,
  resolverDbUrlMigrate,
  aplicarMigrations,
} from "../scripts/migrate.js";

test("parsearNomeMigration reconhece formato válido e rejeita inválidos", () => {
  assert.deepEqual(parsearNomeMigration("008_criar_ocorrencias.sql"), {
    versao: 8,
    nome: "criar_ocorrencias",
    arquivo: "008_criar_ocorrencias.sql",
  });
  assert.equal(parsearNomeMigration("8_curto.sql"), null);
  assert.equal(parsearNomeMigration("008-com-hifen.sql"), null);
  assert.equal(parsearNomeMigration("README.md"), null);
});

test("listarMigrations ordena, rejeita versão <= baseline (7) e versões duplicadas", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "qz-mig-"));
  try {
    fs.writeFileSync(path.join(dir, "README.md"), "# docs");
    fs.writeFileSync(path.join(dir, "009_segunda.sql"), "SELECT 2;");
    fs.writeFileSync(path.join(dir, "008_primeira.sql"), "SELECT 1;");
    const lista = listarMigrations(dir);
    assert.deepEqual(lista.map(m => m.versao), [8, 9]);

    fs.writeFileSync(path.join(dir, "007_antiga.sql"), "SELECT 0;");
    assert.throws(() => listarMigrations(dir), new RegExp(String(VERSAO_BASE_LEGADA)));
    fs.rmSync(path.join(dir, "007_antiga.sql"));

    fs.writeFileSync(path.join(dir, "008_duplicada.sql"), "SELECT 1;");
    assert.throws(() => listarMigrations(dir), /duplicada/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("calcularPendentes filtra versões já aplicadas", () => {
  const migs = [{ versao: 8 }, { versao: 9 }, { versao: 10 }];
  const pendentes = calcularPendentes(migs, [{ versao: 1 }, { versao: 7 }, { versao: 8 }]);
  assert.deepEqual(pendentes.map(m => m.versao), [9, 10]);
});

test("dividirComandosSql preserva strings, comentários e blocos $$...$$", () => {
  const sql = `
    -- cria tabela com ponto e vírgula em string
    CREATE TABLE IF NOT EXISTS demo (
      id serial PRIMARY KEY,
      nota text DEFAULT 'a;b''c'
    );
    /* comentário com ; ignorado */
    DO $$
    BEGIN
      PERFORM 1;
      PERFORM 2;
    END $$;
    CREATE INDEX IF NOT EXISTS idx_demo ON demo (id);
  `;
  const cmds = dividirComandosSql(sql);
  assert.equal(cmds.length, 3);
  assert.match(cmds[0], /^CREATE TABLE IF NOT EXISTS demo/);
  assert.equal(cmds[0].includes("'a;b''c'"), true);
  assert.match(cmds[1], /^DO \$\$/);
  assert.match(cmds[2], /^CREATE INDEX IF NOT EXISTS idx_demo/);
});

test("resolverDbUrlMigrate protege previews e permite modo --deploy sem DATABASE_URL local", () => {
  const prodUrl = "postgresql://u:p@ep-prod-aaa-111-pooler.us-east-2.aws.neon.tech/neondb";

  // CLI normal sem DATABASE_URL -> falha (pular = false, url vazia)
  const semUrlCli = resolverDbUrlMigrate({}, { deploy: false });
  assert.equal(semUrlCli.url, "");
  assert.equal(semUrlCli.pular, false);

  // Modo --deploy sem DATABASE_URL -> pula silenciosamente
  const semUrlDeploy = resolverDbUrlMigrate({}, { deploy: true });
  assert.equal(semUrlDeploy.pular, true);

  // Produção -> usa DATABASE_URL
  const prod = resolverDbUrlMigrate({ DATABASE_URL: prodUrl, VERCEL_ENV: "production" }, { deploy: true });
  assert.equal(prod.pular, false);
  assert.equal(prod.url, prodUrl);

  // Preview sem DB_ENDPOINT_PREVIEW -> pula para não tocar no banco de produção
  const prevSemEp = resolverDbUrlMigrate({ DATABASE_URL: prodUrl, VERCEL_ENV: "preview" }, { deploy: true });
  assert.equal(prevSemEp.pular, true);

  // Preview com DB_ENDPOINT_PREVIEW -> substitui apenas o endpoint pelo branch de preview
  const prevComEp = resolverDbUrlMigrate(
    { DATABASE_URL: prodUrl, VERCEL_ENV: "preview", DB_ENDPOINT_PREVIEW: "ep-prev-bbb-222" },
    { deploy: true }
  );
  assert.equal(prevComEp.pular, false);
  assert.equal(prevComEp.url, "postgresql://u:p@ep-prev-bbb-222-pooler.us-east-2.aws.neon.tech/neondb");

  // VPS/Docker (ARQUIVOS_DIR definido, sem VERCEL=1) -> não pula mesmo se VERCEL_ENV=preview sobrar no .env
  const vpsComPreviewSobrado = resolverDbUrlMigrate(
    { DATABASE_URL: prodUrl, ARQUIVOS_DIR: "/data/arquivos", VERCEL_ENV: "preview" },
    { deploy: true }
  );
  assert.equal(vpsComPreviewSobrado.pular, false);
  assert.equal(vpsComPreviewSobrado.url, prodUrl);

  // DATABASE_URL_MIGRATE tem prioridade sobre DATABASE_URL (útil quando o usuário de runtime não tem DDL)
  const adminUrl = "postgresql://neondb_owner:p@ep-prod-aaa-111-pooler.us-east-2.aws.neon.tech/neondb";
  const comAdmin = resolverDbUrlMigrate(
    { DATABASE_URL: prodUrl, DATABASE_URL_MIGRATE: adminUrl, ARQUIVOS_DIR: "/data/arquivos" },
    { deploy: true }
  );
  assert.equal(comAdmin.pular, false);
  assert.equal(comAdmin.url, adminUrl);

  // Contrato de vercel.json: buildCommand executa migrate --deploy antes do build.js
  const vj = JSON.parse(fs.readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"));
  assert.equal(vj.buildCommand, "node scripts/migrate.js --deploy && node build.js");
});

test("aplicarMigrations executa pendentes em transação e registra versão em schema_migrations", async () => {
  const logs = [];
  const logger = { log: m => logs.push(m) };

  // Sem DATABASE_URL em modo deploy -> pula sem erro
  const rPulo = await aplicarMigrations({ deploy: true, env: {}, logger });
  assert.equal(rPulo.ok, true);
  assert.equal(rPulo.pulado, true);

  // Com DATABASE_URL e versões 7 a 21 já aplicadas -> aplica somente 022_kanban_comentarios.sql
  const executadas = [];
  const criarSqlMock = () => {
    const fn = async () => [
      { versao: 7 }, { versao: 8 }, { versao: 9 }, { versao: 10 }, { versao: 11 },
      { versao: 12 }, { versao: 13 }, { versao: 14 }, { versao: 15 }, { versao: 16 },
      { versao: 17 }, { versao: 18 }, { versao: 19 }, { versao: 20 }, { versao: 21 },
    ];
    fn.transaction = async cb => {
      const txn = { query: (sql, params) => ({ sql, params }) };
      const batch = cb(txn);
      executadas.push(batch);
      return batch;
    };
    return fn;
  };

  const rOk = await aplicarMigrations({
    raiz: process.cwd(),
    deploy: true,
    env: { DATABASE_URL: "postgresql://u:p@ep-prod-aaa-111.neon.tech/db" },
    criarSql: criarSqlMock,
    logger,
  });
  assert.equal(rOk.ok, true);
  assert.equal(rOk.pulado, false);
  assert.deepEqual(rOk.aplicadas, ["022_kanban_comentarios.sql"]);
  assert.equal(executadas.length, 1);
  assert.equal(executadas[0].length, 4); // 3 comandos da 022 + INSERT em schema_migrations
  const ultimoCmd = executadas[0].at(-1);
  assert.match(ultimoCmd.sql, /INSERT INTO schema_migrations/i);
  assert.match(ultimoCmd.sql, /\$1::int/);
  assert.match(ultimoCmd.sql, /\$2::text/);
  assert.deepEqual(ultimoCmd.params, [22, "kanban_comentarios"]);
});

test("migration 015 move meses/2027-11 para meses/2026-11 com tombstones e seq para /api/sync", () => {
  const arq = path.join(process.cwd(), "migrations", "015_corrigir_carteira_novembro_2027.sql");
  const sql = fs.readFileSync(arq, "utf8");
  const cmds = dividirComandosSql(sql);
  assert.equal(cmds.length, 5);
  assert.match(cmds[0], /meses\/2026-11/i);
  assert.match(cmds[0], /meses\/2027-11/i);
  assert.match(cmds[1], /regexp_replace\(path,\s*'\^meses\/2027-11\/',\s*'meses\/2026-11\/'\)/i);
  assert.match(cmds[2], /deleted\s*=\s*true/i);
  assert.match(cmds[2], /nextval\('docs_seq'\)/i);
  assert.match(cmds[3], /copiadoDe/i);
  assert.match(cmds[4], /inseridoEmCarteira/i);
});
