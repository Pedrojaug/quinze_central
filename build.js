// Monta o site em public/: copia os arquivos estáticos, junta src/app.html + src/js/*.js (em ordem)
// e compila módulos em pasta (modulos/<nome>/*.js) para public/modulos/<nome>.js.
// Roda na Vercel a cada publicação (buildCommand) e localmente para testes: node build.js
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const OUT = "public";
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const copy = (src, dst = src) => {
  fs.mkdirSync(path.dirname(path.join(OUT, dst)), { recursive: true });
  fs.copyFileSync(src, path.join(OUT, dst));
};

["store.js", "logo.png"].forEach(f => copy(f));
copy("src/app.css", "app.css");

// Vendor self-hosted do seletor de emojis (emoji-picker-element + dicionário PT-BR)
const VENDOR_EMOJI = [
  ["node_modules/emoji-picker-element/index.js", "vendor/emoji/index.js"],
  ["node_modules/emoji-picker-element/picker.js", "vendor/emoji/picker.js"],
  ["node_modules/emoji-picker-element/database.js", "vendor/emoji/database.js"],
  ["node_modules/emoji-picker-element/i18n/pt_BR.js", "vendor/emoji/pt_BR.js"],
  ["node_modules/emoji-picker-element-data/pt/cldr/data.json", "vendor/emoji/data-pt.json"],
];
for (const [src, dst] of VENDOR_EMOJI) {
  if (fs.existsSync(src)) copy(src, dst);
}

const entriesModulos = fs.readdirSync("modulos", { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
const nomesModulos = new Set();
const modulosCompilados = [];
for (const entry of entriesModulos) {
  if (entry.isDirectory()) {
    const nome = entry.name;
    if (nomesModulos.has(nome)) throw new Error(`Conflito de módulo: existe arquivo e pasta para "${nome}".`);
    nomesModulos.add(nome);
    const dirMod = path.join("modulos", nome);
    const arqs = fs.readdirSync(dirMod).filter(f => f.endsWith(".js")).sort();
    if (!arqs.length) throw new Error(`Pasta de módulo vazia: ${dirMod}`);
    const body = arqs.map(f => `// ===== ${f} =====\n` + fs.readFileSync(path.join(dirMod, f), "utf8")).join("\n");
    const guarda = `__qzMod_${nome.replace(/[^A-Za-z0-9_]/g, "_")}`;
    const bundle = `(function () {\n  if (window.${guarda}) return; window.${guarda} = true;\n${body}\n})();\n`;
    const dst = path.join(OUT, "modulos", `${nome}.js`);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, bundle);
    modulosCompilados.push(`${nome}.js (${arqs.length} partes)`);
  } else if (entry.isFile()) {
    if (entry.name.endsWith(".js")) {
      const nome = entry.name.slice(0, -3);
      if (nomesModulos.has(nome)) throw new Error(`Conflito de módulo: existe arquivo e pasta para "${nome}".`);
      nomesModulos.add(nome);
    }
    copy(path.join("modulos", entry.name));
  }
}

const partes = fs.readdirSync("src/js").filter(f => f.endsWith(".js")).sort();
const js = partes.map(f => `// ===== ${f} =====\n` + fs.readFileSync(path.join("src/js", f), "utf8")).join("\n");
if (/<\/script/i.test(js)) throw new Error("O código não pode conter </script>");

const hasher = crypto.createHash("sha256");
hasher.update(fs.readFileSync(path.join(OUT, "app.css")));
hasher.update(fs.readFileSync(path.join(OUT, "store.js")));
const publicModDir = path.join(OUT, "modulos");
if (fs.existsSync(publicModDir)) {
  for (const f of fs.readdirSync(publicModDir).filter(x => x.endsWith(".js")).sort()) {
    hasher.update(f);
    hasher.update(fs.readFileSync(path.join(publicModDir, f)));
  }
}
hasher.update(js);
const buildHash = hasher.digest("hex").slice(0, 8);

const html = fs.readFileSync("src/app.html", "utf8")
  .replace('href="/app.css"', `href="/app.css?v=${buildHash}"`)
  .replace('src="/store.js"', `src="/store.js?v=${buildHash}"`)
  .replace('src="/modulos/som.js"', `src="/modulos/som.js?v=${buildHash}"`)
  .replace('src="/modulos/notificacoes.js"', `src="/modulos/notificacoes.js?v=${buildHash}"`)
  .replace('src="/modulos/emoji.js"', `src="/modulos/emoji.js?v=${buildHash}"`)
  .replace('src="/modulos/chat.js"', `src="/modulos/chat.js?v=${buildHash}"`)
  .replace('src="/modulos/natal.js"', `src="/modulos/natal.js?v=${buildHash}"`)
  .replace("<!--APP_JS-->", `<script>\n(function(){\nwindow.__QZ_BUILD = "${buildHash}";\n${js}\n})();\n</script>`);
fs.writeFileSync(path.join(OUT, "app.html"), html);

for (const page of ["index.html", "pop.html", "suporte.html", "dev.html"]) {
  if (!fs.existsSync(page)) continue;
  const pageHtml = fs.readFileSync(page, "utf8")
    .replace('href="/app.css"', `href="/app.css?v=${buildHash}"`)
    .replace('src="/modulos/som.js"', `src="/modulos/som.js?v=${buildHash}"`)
    .replace('src="/modulos/notificacoes.js"', `src="/modulos/notificacoes.js?v=${buildHash}"`)
    .replace('src="/modulos/emoji.js"', `src="/modulos/emoji.js?v=${buildHash}"`)
    .replace('src="/modulos/chat.js"', `src="/modulos/chat.js?v=${buildHash}"`)
    .replace('src="/modulos/natal.js"', `src="/modulos/natal.js?v=${buildHash}"`)
    .replace('src="/modulos/pop.js"', `src="/modulos/pop.js?v=${buildHash}"`)
    .replace('src="/modulos/suporte.js"', `src="/modulos/suporte.js?v=${buildHash}"`)
    .replace('src="/modulos/dev.js"', `src="/modulos/dev.js?v=${buildHash}"`);
  fs.writeFileSync(path.join(OUT, page), pageHtml);
}

console.log(`public/ pronto [${buildHash}]: app.html com ${partes.length} partes (${Math.round(html.length / 1024)} KB)${modulosCompilados.length ? ` | módulos: ${modulosCompilados.join(", ")}` : ""}`);
