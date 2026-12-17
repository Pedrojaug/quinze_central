# Central Quinze 🚀

> **Ecossistema Integrado de Gestão de Carteira, Operação, Produção, Aprovação de Peças e Backoffice da Quinze Comunicação.**

![Hostinger VPS](https://img.shields.io/badge/Deploy-Hostinger%20VPS%20%2B%20Docker-673DE6?logo=docker&style=flat-square)
![Node](https://img.shields.io/badge/Node.js-22.x-339933?logo=node.js&style=flat-square)
![PostgreSQL](https://img.shields.io/badge/Database-Neon%20Postgres-00E599?logo=postgresql&style=flat-square)
![Architecture](https://img.shields.io/badge/Frontend-Vanilla%20JS%20%2F%20CSS-F7DF1E?style=flat-square)

---

## 📌 1. Visão Geral

A **Central Quinze** é a plataforma interna que centraliza as operações da agência **Quinze Comunicação**. Ela unifica o fluxo comercial, distribuição de carteiras, cadastro único de clientes e briefings, implantação (onboarding), Kanban de produção, esteira de aprovação de peças, agenda, notificações, suporte interno, backoffice administrativo e financeiro.

A aplicação roda em **servidor Node.js 22 persistente via Docker na Hostinger VPS** (`server.js` + Traefik HTTPS + volume persistente `/data/arquivos`), com foco em **velocidade, simplicidade operacional e zero dependência de frameworks pesados no frontend**.

---

## 🧩 2. Módulos do Sistema

### `01` Atendimento
* **Dashboard & Carteira:** Visão consolidada da carteira do mês, metas de conteúdos/motions, níveis de clientes e carga por atendimento e social media.
* **Cadastro de Clientes & Briefings:** Ficha única do cliente (dados cadastrais, contatos, links, dados comerciais restritos à gestão) integrada à Ficha de Briefing em 9 seções com histórico de versões e estruturação via IA.
* **Onboarding:** Fluxo automatizado da proposta aceita até a entrada na carteira, com leitura de contratos via IA e envio automático para Contratos.
* **Propostas:** Registro comercial de propostas (contrato, job extra, Sebraetec), status e conversão.
* **NPS Média & Reclamações:** Adesão da carteira no mês, lista *merece atenção*, automação via Google Forms e lembrete semanal de reclamações.

### `02` Agenda e Tarefas
* **Kanban de Produção:** 6 colunas com padrão online/offline obrigatório, travas de transição e integração bidirecional com Aprovação de Peças e entrega mensal.
* **Meu to-do & Relatório das 20h:** Lista pessoal com repasse de atividades entre colegas (aceite/recusa) e fechamento diário via WhatsApp.
* **Pendências de Clientes:** Registro de envios aguardando retorno com contagem de dias e lembrete automático de vencidas.
* **Agenda:** Calendário completo de 7 dias com notificações imediatas para participantes e feed `.ics`.

### `03` Aprovação de Peças
* **Envio & Fila de Aprovação:** Upload, carrossel, comparador de versões, `@menções`, reações com qualquer emoji (em peças e comentários), seletor de emojis PT-BR (`QZ_Emoji`) e comentários liberados inclusive em peças aprovadas.
* **Dashboard Mensal:** Métricas em tempo real com filtro por período, canal (Online/Offline), cliente, atendimento e **Social media**, além da entrega oficial da carteira pelo Kanban.
* **Dados Consolidados:** Visão histórica unificada da produção.

### `04` Administrativo (Gestão)
* **Clientes & Contratos:** Cruzamento automático com a carteira e alerta semanal de clientes sem contrato vigente.
* **Pessoal, Férias, Equipe e Usuários:** Cadastro único por modelo de contratação (`CLT`, `PJ`, `Estágio`, `Freelancer`), projeção de férias CLT e bloqueio automático de usuário no desligamento.
* **POP Operacional (`/pop`):** Guia de procedimentos por função com versionamento e apoio de IA.
* **Avisos:** Cadastro de comunicados pop-up (*"Li e entendi"*) e motor da Central Unificada de Notificações (`🔔`).

### `05` Financeiro (Gestão)
* **Contas a Receber, Contas a Pagar, Fluxo de Caixa & Dashboard:** Controle financeiro completo com exportação em PDF.
* **Relatórios:** Consolidação financeira por período + desempenho de pessoal no Kanban, com exportação em PDF executivo e CSV.

### 🛠️ Suporte (`/suporte`) & Painel Dev (`/dev`)
* Abertura e acompanhamento de chamados pela equipe com prints e contexto técnico automático, esteira dev e notificações no sininho.

---

## 🏗️ 3. Arquitetura Técnica

```
quinze-central/
├── server.js          # Servidor HTTP standalone Node.js 22 (produção na Hostinger VPS/Docker)
├── Dockerfile         # Imagem Node.js 22 Alpine (build + /data/arquivos)
├── docker-compose.yml # Orquestração Docker + Traefik HTTPS + volume persistente
├── api/               # Rotas de API e lógica de domínio (Node.js 22 ESM)
│   ├── m.js           # Roteador central multi-módulo (/api/m?r=<modulo>/<acao>)
│   ├── sync.js        # Sincronização incremental do legado (store.js)
│   ├── doc.js         # CRUD genérico do legado
│   ├── login.js       # Autenticação híbrida (IMAP Locaweb + Bcrypt)
│   └── _*.js          # Módulos internos, regras puras, integrações e segurança
├── migrations/        # Migrations SQL versionadas (aplicadas automaticamente no boot)
├── modulos/           # Módulos frontend sob demanda (arquivo único ou pasta numerada)
├── src/               # Esqueleto do painel (app.html, app.css e src/js/ legado congelado)
├── public/            # Saída de build gerada por build.js (incluindo /vendor/emoji/)
├── build.js           # Pipeline de compilação de assets, módulos e cache busting
├── scripts/           # check.js (guardrails/build) e migrate.js (runner de migrations)
└── tests/             # Suíte unitária nativa (node --test)
```

---

## 🔐 4. Autenticação e Perfis de Acesso

* **E-mail Corporativo (`@quinzecomunicacao.com.br`):** validado via **IMAP (Locaweb)**.
* **Usuário Interno:** senha protegida por hash **Bcrypt** na tabela `app_users`.
* **Sessão Segura:** cookie `qz_sess` assinado com **HMAC-SHA256** e proteção anti-força-bruta em `login_attempts`.
* **Perfis:** `Mestre`, `Gestão`, `Atendimento`, `Coordenador`, `Social media`, `Diretor de arte` e `Personalizado`.

---

## ⚙️ 5. Variáveis de Ambiente

Configure no `.env` da VPS (Docker) ou `.env.local` em desenvolvimento:

| Variável | Obrigatória | Finalidade |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Sim** | URL de conexão PostgreSQL (**Neon**) com SSL. |
| `DATABASE_URL_MIGRATE` | Opcional | URL administrativa para aplicar migrations SQL quando o usuário padrão não possui DDL. |
| `ARQUIVOS_DIR` | Docker | Pasta persistente de arquivos binários na VPS (padrão no container: `/data/arquivos`). |
| `PORT` | Opcional | Porta HTTP do `server.js` (padrão: `3000`). |
| `CRON_SECRET` | Recomendada | Segredo de autenticação das rotas `/api/cron/...`. |
| `MASTER_PASS_HASH` | Opcional | Hash SHA-256 hex da senha mestra compartilhada. |
| `OPENAI_API_KEY` | Opcional | Chave da OpenAI para contratos, briefings, POPs e NPS. |
| `ANTHROPIC_API_KEY` | Opcional | Chave alternativa da Anthropic (fallback). |
| `WHATSAPP_API_URL` / `WHATSAPP_TOKEN` / `WHATSAPP_DESTINO` | Opcional | Integração WhatsApp para relatórios e avisos. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` / `GOOGLE_FORMS_DONO_EMAIL` | Opcional | Integração Google Drive / Forms (NPS). |
| `IMAP_HOST` / `IMAP_PORT` | Opcional | Servidor IMAP Locaweb (padrão: `email-ssl.com.br:993`). |

---

## 🚀 6. Como Rodar Localmente e em Produção

### Desenvolvimento local
```bash
npm install
npm run check   # valida sintaxe, guardrails e gera public/
npm test        # roda a suíte unitária nativa
npm start       # inicia server.js em http://localhost:3000
```

### Produção (Hostinger VPS + Docker)
```bash
docker compose up -d --build
```
* O container executa `npm run build` no build da imagem e roda `node server.js` no boot (que aplica automaticamente migrations SQL pendentes, serve `public/`, grava uploads em `/data/arquivos` e agenda os crons internos).
* O Traefik publica a aplicação em HTTPS (`quinze-central.inteligentte.com.br`).

---

## 👥 7. Equipe & Manutenção

* **Repositório:** [https://github.com/Pedrojaug/quinze_central](https://github.com/Pedrojaug/quinze_central)
* **Desenvolvido para:** Quinze Comunicação
* **Manutenção:** Equipe Inteligentte

---
*Documentação atualizada em Dezembro de 2026.*
