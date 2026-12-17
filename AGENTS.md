# Guia Técnico e Regras de Manutenção — Central Quinze

Este arquivo orienta desenvolvedores e agentes de IA que atuam em tickets e melhorias na **Central Quinze** (Node.js 22 ESM, Vanilla JS/CSS, **Hostinger VPS + Docker + Traefik** rodando servidor persistente `server.js` + Neon Postgres + armazenamento local persistente em `/data/arquivos`).

> **Nota de infraestrutura:** a hospedagem oficial está na **Hostinger VPS via Docker** (`Dockerfile` + `docker-compose.yml` + `server.js`, domínio `quinze-central.inteligentte.com.br`). A operação na Vercel foi pausada e desativada; `vercel.json` e o guardrail de endpoints em `scripts/check.js` permanecem apenas por compatibilidade histórica e organização do roteador `/api/m`.

---

## 1. Mapa Rápido da Arquitetura

* **Servidor de produção (`server.js` + Docker):** processo Node.js 22 persistente em container único na Hostinger VPS (`PORT=3000`, proxy HTTPS via Traefik). Serve os estáticos de `public/` com `cleanUrls`, aplica migrations SQL pendentes automaticamente no boot, executa as rotas de `api/`, recebe uploads locais em `/__blob/` gravando no volume persistente `/data/arquivos` (`ARQUIVOS_DIR`), agenda os crons internos em UTC e permite recursos persistentes em memória (como **SSE / Server-Sent Events** para tempo real).
* **Frontend principal (legado congelado):** `src/app.html`, `src/app.css` e `src/js/01-base.js` … `99-inicio.js` (concatenados em ordem alfabética por `build.js` dentro de uma IIFE em `public/app.html`, com hash determinístico `window.__QZ_BUILD` para cache busting).
* **Kit compartilhado Vanilla (`src/js/08b-shared.js` + utilitários globais):** expõe `QZ.fmt` (`esc`, `br`, `brCurta`, `brHora`, `mesBr`, `brl`, `hojeSP`, `somarDias`, `copiar`), `QZ.api` / `QZ.criarApi`, `QZ.ui` (`carregando`, `vazio`, `erroBox`, `badge`, `armarConfirmacao`, `renderPaginacao`), `QZ.tema`, além das classes `.qz-*` em `src/app.css` e dos globais `modulos/notificacoes.js` (`QZ_Notif`) e `modulos/emoji.js` (`QZ_Emoji`, self-hosted em `/vendor/emoji/`).
* **Módulos sob demanda:** ficam em `modulos/`. Podem ser arquivo único (`modulos/<nome>.js`) ou pasta (`modulos/<nome>/01-*.js` … `99-*.js`), compilados por `build.js` para `public/modulos/<nome>.js` e carregados por `src/js/08-modulos.js` via `QZ.modulo(...)`.
* **Camada reativa (`store.js`):** cache em memória + *optimistic updates* via `/api/doc` e polling incremental via `/api/sync` (apenas para legado não-`SO_API`).
* **Backend (`api/`):** roteador único `api/m.js` (`/api/m?r=<modulo>/<acao>`) com lazy-loading por módulo, helpers padrão em `api/_http.js`, regras de acesso/perfis em `api/_modules.js`, sessão/auth em `api/_lib.js`, helpers de docs em `api/_mdados.js` (incluindo `listarPaginado`), armazenamento em `api/_arquivos.js` (`/data/arquivos` no Docker) e banco Neon Postgres (`docs` em JSONB + tabelas SQL versionadas em `migrations/`).

---

## 2. Padrão Obrigatório para Novas Expansões & Anti-Espaguete

* **Congelar o legado:** não adicionar novas features em `src/js/` nem gravar via `store.js` / `ctx.dados()` / `/api/doc` — manter apenas manutenção pontual.
* **Novos módulos e expansões:**
  * **Frontend:** seguir [`modulos/_modelo.js`](modulos/_modelo.js) usando `QZ.criarApi(...)`, `QZ.fmt`, `QZ.ui`, `QZ_Emoji` e classes `.qz-*`.
  * **Backend:** criar `api/_<modulo>.js` usando `api/_http.js` (`exigirMetodo`, `validarCampos`, `paginacaoQuery`, `ok`, `erro`), registrar área/aba em `api/_modules.js` (quando aplicável) e adicionar `import("./_<modulo>.js")` com **literal estático** em `api/m.js`. Recursos de streaming em tempo real (SSE) podem ser expostos diretamente em `server.js` autenticando com `requireSession`.
  * **Banco:** expansões com volume crescente, histórico, relatórios ou filtros cruzados devem criar tabelas SQL próprias via `migrations/NNN_descricao.sql` (a partir da `008`, rodadas com `npm run migrate:status`, `npm run migrate` e automaticamente no boot do `server.js`); configurações simples e listas pequenas (< ~200 itens) podem usar `docs` com `listarPaginado`.
* **Tamanho-alvo por arquivo:** manter arquivos abaixo de **~400–500 linhas**.
* **Quando um módulo legado crescer:**
  * **Frontend (`modulos/`):** converter `modulos/<nome>.js` em pasta `modulos/<nome>/` com arquivos numerados (`01-base.js`, `02-styles.js`, ..., `99-init.js`), usando `modulos/pecas/` e `modulos/kanban/` como referência.
  * **Backend (`api/`):** extrair lógica pura ou subdomínios para `api/_<modulo>_<assunto>.js` (ex.: `api/_pecas_resumo.js`, `api/_pecas_mencoes.js`, `api/_pecas_reacoes.js`), mantendo apenas rotas HTTP e validações de acesso no arquivo principal.
* **Não refatorar preventivamente:** módulos estáveis que não estão recebendo tickets (ex.: `financeiro.js`) não precisam ser fatiados sem demanda.

---

## 3. Restrições Críticas (Hostinger/Docker + Neon + Build)

1. **Prefixo `_` obrigatório para auxiliares em `api/`:** qualquer arquivo em `api/` que **não** seja um endpoint raiz da allowlist de `scripts/check.js` **deve** começar com `_` (ex.: `_pecas_resumo.js`). Novas rotas entram via `api/m.js` (`/api/m?r=<modulo>/<acao>`) — ou diretamente em `server.js` para streams/SSE.
2. **Proibido DDL em runtime nas rotas:** **nunca** execute `ALTER TABLE`, `CREATE TABLE` ou migrações de schema dentro de rotas HTTP, `loadUser()` ou autenticação. Alterações de schema ficam exclusivamente em `migrations/NNN_descricao.sql` (aplicadas automaticamente no boot do `server.js` e via `npm run migrate`).
3. **Sem segredos ou hashes hardcoded:** **nunca** coloque senhas ou hashes (`PASS_HASH`, `MASTER_PASS_HASH`, tokens) no código-fonte — especialmente no frontend. Validações de privilégio devem acontecer sempre no servidor usando variáveis de ambiente (`.env` na VPS) e/ou usuários `mestre` no banco.
4. **Cuidados de sintaxe do pipeline (`build.js`):**
   * **Nunca** escreva a tag literal `</script` dentro de `src/js/*.js`.
   * **Nunca** use `return` no *top-level* de arquivos dentro de `modulos/<nome>/*.js` (o `build.js` envolve a pasta numa IIFE e adiciona a guarda de carga única automaticamente; `node --check` valida cada arquivo individualmente como script).
5. **Retenção sem perda de histórico:** rotinas de limpeza (como a de 7 dias em `api/_pecas_retencao.js`) devem apagar apenas os arquivos binários no armazenamento (`/data/arquivos` ou fallback) e arquivar os metadados (`arquivada: true`), preservando os registros para dashboards e relatórios históricos.

---

## 4. Qualidade, Testes e Fluxo Git

* **Comandos obrigatórios antes de commitar ou abrir PR:**
  ```bash
  npm run check   # sintaxe JS, guardrails (endpoints api/, DDL, imports em m.js, migrations/), build.js e validação de public/
  npm test        # suíte unitária nativa (node --test "tests/*.test.js")
  ```
* **Migrations SQL (`migrations/`):** crie `migrations/NNN_descricao.sql` (incluindo o bloco `DO $$ ... GRANT ... $$` no final) e teste com `npm run migrate:status` / `npm run migrate` quando tiver `DATABASE_URL` local. Em produção na Hostinger, o `server.js` aplica migrations pendentes automaticamente no boot.
* **Testes unitários (`tests/*.test.js`):** novas regras de negócio puras (cálculos, permissões, parsers, retenção) devem ser extraídas para módulos/funções puras e cobertas em `tests/` sem depender de conexão real ao Neon (`DATABASE_URL` de teste quando o módulo importar `_lib.js`).
* **Fluxo Git:** **nunca** commitar direto na `main` (branch de produção publicada na Hostinger VPS). Sempre trabalhar em branch (`feat/...`, `fix/...`, `refactor/...`, `style/...`, `docs/...`, `chore/...`), abrir PR e aguardar o check `check-and-test` do GitHub Actions (`.github/workflows/ci.yml`) passar verde antes do merge.
