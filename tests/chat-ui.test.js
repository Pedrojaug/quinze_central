import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

test("Chat Interno compila em public/modulos/chat.js e está integrado às 5 páginas HTML e ao sininho", () => {
  const bundlePath = path.join(process.cwd(), "public", "modulos", "chat.js");
  if (!fs.existsSync(bundlePath)) {
    execFileSync(process.execPath, ["build.js"], { cwd: process.cwd(), stdio: "pipe" });
  }
  assert.equal(fs.existsSync(bundlePath), true, "public/modulos/chat.js deve ser compilado pelo build.js");
  const bundle = fs.readFileSync(bundlePath, "utf8");
  assert.match(bundle, /window\.__qzMod_chat/);
  assert.match(bundle, /window\.QZ_Chat\s*=/);
  assert.match(bundle, /EventSource\("\/api\/chat\/stream"\)/);
  assert.match(bundle, /MediaRecorder/);
  assert.match(bundle, /data-qzc-audio-speed/);
  assert.match(bundle, /window\.QZ_Emoji/);

  // Todas as páginas autenticadas carregam chat.js e emoji.js com cache busting ?v=
  for (const pag of ["app.html", "index.html", "pop.html", "suporte.html", "dev.html"]) {
    const html = fs.readFileSync(path.join(process.cwd(), "public", pag), "utf8");
    assert.match(html, /src="\/modulos\/chat\.js\?v=[a-f0-9]{8}"/, `${pag} deve carregar /modulos/chat.js com hash`);
    assert.match(html, /src="\/modulos\/emoji\.js\?v=[a-f0-9]{8}"/, `${pag} deve carregar /modulos/emoji.js com hash`);
  }

  // Sininho integra origem "chat" e abertura direta da gaveta sem recarregar a página
  const notif = fs.readFileSync(path.join(process.cwd(), "modulos", "notificacoes.js"), "utf8");
  assert.match(notif, /orig === "chat"/);
  assert.match(notif, /window\.QZ_Chat\.abrir/);
  assert.match(notif, /window\.QZ_Chat\.iniciar/);
});
