process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  EMOJIS_REACAO,
  MAX_REACOES_POR_USUARIO,
  emojiReacaoValido,
  normalizarReacoes,
  alternarReacao,
  aplicarReacaoNaPeca,
  resumirReacoes,
  assinaturaReacoes,
} from "../api/_pecas_reacoes.js";

test("EMOJIS_REACAO e emojiReacaoValido aceitam emojis Unicode válidos e rejeitam texto/HTML/múltiplos", () => {
  assert.ok(EMOJIS_REACAO.length >= 12);
  assert.equal(emojiReacaoValido("🔥"), true);
  assert.equal(emojiReacaoValido("👏"), true);
  assert.equal(emojiReacaoValido("💯"), true);
  // Emojis fora dos 16 rápidos (picker completo, tons de pele, bandeiras, ZWJ)
  assert.equal(emojiReacaoValido("🦄"), true);
  assert.equal(emojiReacaoValido("👏🏽"), true);
  assert.equal(emojiReacaoValido("🇧🇷"), true);
  assert.equal(emojiReacaoValido("👩‍🎨"), true);
  // Entradas inválidas bloqueadas
  assert.equal(emojiReacaoValido("<script>"), false);
  assert.equal(emojiReacaoValido("texto livre"), false);
  assert.equal(emojiReacaoValido("🔥🔥"), false);
  assert.equal(emojiReacaoValido("123"), false);
  assert.equal(emojiReacaoValido(""), false);
});

test("alternarReacao faz toggle, suporta múltiplos usuários, limpa chave vazia e aplica limite por pessoa", () => {
  const lais = { login: "lais", nome: "Laís" };
  const edu = { login: "eduardo", nome: "Eduardo" };

  // Adiciona reação
  const r1 = alternarReacao({}, "🔥", lais, { agoraIso: "2026-12-17T15:00:00Z" });
  assert.equal(r1.ok, true);
  assert.equal(r1.acao, "adicionada");
  assert.equal(r1.reacoes["🔥"].length, 1);

  // Segundo usuário reage com o mesmo emoji
  const r2 = alternarReacao(r1.reacoes, "🔥", edu, { agoraIso: "2026-12-17T15:01:00Z" });
  assert.equal(r2.ok, true);
  assert.equal(r2.reacoes["🔥"].length, 2);

  // Primeiro usuário clica novamente -> remove apenas a própria reação
  const r3 = alternarReacao(r2.reacoes, "🔥", lais);
  assert.equal(r3.ok, true);
  assert.equal(r3.acao, "removida");
  assert.deepEqual(r3.reacoes["🔥"].map(x => x.login), ["eduardo"]);

  // Último usuário remove -> chave do emoji é apagada
  const r4 = alternarReacao(r3.reacoes, "🔥", edu);
  assert.equal(r4.ok, true);
  assert.equal("🔥" in r4.reacoes, false);

  // Limite de emojis distintos por pessoa
  let mapa = {};
  for (let i = 0; i < MAX_REACOES_POR_USUARIO; i++) {
    const r = alternarReacao(mapa, EMOJIS_REACAO[i], lais);
    assert.equal(r.ok, true);
    mapa = r.reacoes;
  }
  const excedeu = alternarReacao(mapa, EMOJIS_REACAO[MAX_REACOES_POR_USUARIO], lais);
  assert.equal(excedeu.ok, false);
  assert.equal(excedeu.code, "limite_reacoes");

  // Mesmo no limite, remover uma reação existente continua permitido
  const rem = alternarReacao(mapa, EMOJIS_REACAO[0], lais);
  assert.equal(rem.ok, true);
  assert.equal(rem.acao, "removida");
});

test("aplicarReacaoNaPeca suporta reação na peça e em comentários individuais (por id ou índice legado)", () => {
  const peca = {
    id: "p-soc-1",
    status: "aprovada",
    historico: [
      { id: "h-1", tipo: "comentario", comentario: "Ficou incrível!", por: { login: "lais", nome: "Laís" } },
      { tipo: "aprovada", comentario: "Aprovado!", por: { login: "eduardo", nome: "Eduardo" } },
    ],
  };

  // Reação na peça
  const rp = aplicarReacaoNaPeca(peca, { emoji: "💯", usuario: { login: "lais", nome: "Laís" } });
  assert.equal(rp.ok, true);
  assert.equal(rp.hid, "");
  assert.equal(peca.reacoes["💯"].length, 1);

  // Reação no comentário com id explícito
  const rc1 = aplicarReacaoNaPeca(peca, { emoji: "❤️", hid: "h-1", usuario: { login: "artur", nome: "Artur" } });
  assert.equal(rc1.ok, true);
  assert.equal(rc1.hid, "h-1");
  assert.equal(peca.historico[0].reacoes["❤️"].length, 1);

  // Reação em item legado sem h.id usando fallback `${peca.id}_${idx}`
  const rc2 = aplicarReacaoNaPeca(peca, { emoji: "👏", hid: "p-soc-1_1", usuario: { login: "lais", nome: "Laís" } });
  assert.equal(rc2.ok, true);
  assert.equal(peca.historico[1].reacoes["👏"].length, 1);

  // Comentário inexistente retorna erro claro
  const rcInvalido = aplicarReacaoNaPeca(peca, { emoji: "🔥", hid: "nao-existe", usuario: { login: "lais", nome: "Laís" } });
  assert.equal(rcInvalido.ok, false);
  assert.equal(rcInvalido.code, "comentario_nao_encontrado");
});

test("resumirReacoes ordena por quantidade, identifica euReagi e assinaturaReacoes muda ao alterar", () => {
  const bruto = normalizarReacoes({
    "👏": [{ login: "lais", nome: "Laís" }],
    "🔥": [{ login: "eduardo", nome: "Eduardo" }, { login: "lais", nome: "Laís" }],
    "invalido": [{ login: "x", nome: "X" }],
  });
  assert.equal("invalido" in bruto, false);

  const resumo = resumirReacoes(bruto, "eduardo");
  assert.equal(resumo.length, 2);
  assert.equal(resumo[0].emoji, "🔥");
  assert.equal(resumo[0].total, 2);
  assert.equal(resumo[0].euReagi, true);
  assert.equal(resumo[1].emoji, "👏");
  assert.equal(resumo[1].euReagi, false);

  const sigAntes = assinaturaReacoes(bruto);
  const depois = alternarReacao(bruto, "👏", { login: "eduardo", nome: "Eduardo" }).reacoes;
  assert.notEqual(sigAntes, assinaturaReacoes(depois));
});

test("contrato: api/_pecas.js libera comentários em peças aprovadas e registra rota peca.reagir", () => {
  const srcApi = fs.readFileSync(path.join(process.cwd(), "api", "_pecas.js"), "utf8");
  assert.match(srcApi, /"peca\.reagir"\s*:\s*pecaReagir/);
  assert.doesNotMatch(srcApi, /Comentários só são permitidos em materiais não aprovados/);

  const srcCard = fs.readFileSync(path.join(process.cwd(), "modulos", "pecas", "05-card-notif.js"), "utf8");
  assert.match(srcCard, /const podeComentar = true;/);
  assert.match(srcCard, /renderBarraReacoes/);
  assert.match(srcCard, /renderResumoReacoesGrade/);
});
