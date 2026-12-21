process.env.DATABASE_URL ||= "postgresql://test:test@localhost/test";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { dividirComandosSql } from "../scripts/migrate.js";
import {
  GRUPOS_CARGO,
  ehSupervisaoChat,
  chaveDm,
  idCanalCliente,
  podeAcessarCanal,
  podeEnviarNoCanal,
  podeGerenciarGrupo,
  podeEditarMensagem,
  podeExcluirMensagem,
  validarGrupoInput,
  validarMensagemInput,
  validarUploadAnexoChat,
  resumirPreviewMensagem,
} from "../api/_chat_regras.js";
import { sincronizarCanaisBase, resetarCacheSyncChat } from "../api/_chat_sync.js";

test("migration 018_criar_chat.sql contém tabelas, índices FTS e bloco de GRANTs", () => {
  const sql = fs.readFileSync(path.join(process.cwd(), "migrations", "018_criar_chat.sql"), "utf8");
  const cmds = dividirComandosSql(sql);
  assert.ok(cmds.length >= 10, "migration 018 deve conter tabelas, índices e GRANTs");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS chat_canais\b/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS chat_membros\b/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS chat_mensagens\b/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS chat_leituras\b/i);
  assert.match(sql, /to_tsvector\('portuguese'/i);
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE chat_canais, chat_membros, chat_mensagens, chat_leituras/i);
});

test("regras de acesso do chat: Geral, Cargos (com supervisão em todos), Grupos personalizados, Clientes e DMs", () => {
  const mestre = { login: "edu", funcao: "mestre", papel: "master" };
  const coord = { login: "well", funcao: "coordenador" };
  const atend = { login: "lais", funcao: "atendimento" };
  const da = { login: "artur", funcao: "diretor_arte" };

  assert.equal(ehSupervisaoChat(mestre), true);
  assert.equal(ehSupervisaoChat(coord), true);
  assert.equal(ehSupervisaoChat(atend), false);

  const canalGeral = { id: "geral", tipo: "geral", arquivado: false };
  assert.equal(podeAcessarCanal(canalGeral, da), true);

  // Grupo de cargo Atendimento: Atendimento, Mestre e Coordenador entram; DA não entra
  const grupoAt = { id: "eq:atendimento", tipo: "equipe", equipe_slug: "atendimento" };
  assert.equal(podeAcessarCanal(grupoAt, atend), true);
  assert.equal(podeAcessarCanal(grupoAt, mestre), true);
  assert.equal(podeAcessarCanal(grupoAt, coord), true);
  assert.equal(podeAcessarCanal(grupoAt, da), false);

  // Grupo personalizado: apenas membros escolhidos (Mestre/Gestão/Coordenador NÃO entram automaticamente)
  const grupoCustom = { id: "grp-1", tipo: "grupo", criado_por_login: "lais" };
  const membros = new Set(["lais", "artur"]);
  assert.equal(podeAcessarCanal(grupoCustom, atend, membros), true);
  assert.equal(podeAcessarCanal(grupoCustom, da, membros), true);
  assert.equal(podeAcessarCanal(grupoCustom, mestre, membros), false);
  assert.equal(podeAcessarCanal(grupoCustom, coord, membros), false);
  assert.equal(podeAcessarCanal(grupoCustom, { login: "ana", funcao: "social" }, membros), false);
  assert.equal(podeAcessarCanal(grupoCustom, mestre, new Set(["lais", "artur", "edu"])), true);

  // Gerenciar grupo: apenas criador ou admin (não membro comum nem supervisão fora do papel)
  assert.equal(podeGerenciarGrupo(grupoCustom, atend, "membro"), true);
  assert.equal(podeGerenciarGrupo(grupoCustom, coord, ""), false);
  assert.equal(podeGerenciarGrupo(grupoCustom, mestre, "membro"), false);
  assert.equal(podeGerenciarGrupo(grupoCustom, da, "membro"), false);
  assert.equal(podeGerenciarGrupo(grupoCustom, da, "admin"), true);
  assert.equal(podeGerenciarGrupo(canalGeral, mestre, "admin"), false);

  // DM: apenas os 2 participantes (nem supervisão entra em DM de terceiros)
  const dm = { id: "dm-1", tipo: "dm", dm_chave: chaveDm("lais", "artur") };
  assert.equal(chaveDm("artur", "lais"), chaveDm("lais", "artur"));
  assert.equal(podeAcessarCanal(dm, atend), true);
  assert.equal(podeAcessarCanal(dm, da), true);
  assert.equal(podeAcessarCanal(dm, mestre), false);

  // Canal de cliente foi descontinuado: não é mais acessível nem enviável
  const cliArq = { id: idCanalCliente("cli_1"), tipo: "cliente", arquivado: false };
  assert.equal(podeAcessarCanal(cliArq, da), false);
  assert.equal(podeEnviarNoCanal(cliArq, da), false);
});

test("validações de grupo, mensagem, anexos, áudios e permissões de edição/exclusão", () => {
  assert.equal(GRUPOS_CARGO.length, 4);
  assert.equal(validarGrupoInput({ nome: "A" }).ok, false);
  const gOk = validarGrupoInput({ nome: " Campanha Natal ", membros: ["Lais", "equipe.inteligentte", "lais"] });
  assert.equal(gOk.ok, true);
  assert.equal(gOk.dados.nome, "Campanha Natal");
  assert.deepEqual(gOk.dados.membros, ["lais"]);

  const equipe = [
    { login: "lais", nome: "Laís" },
    { login: "artur", nome: "Artur" },
  ];
  assert.equal(validarMensagemInput({ texto: "   " }).ok, false);
  const mOk = validarMensagemInput({ texto: "Olha @Artur!", respostaAId: "cm-abc123" }, { usuarios: equipe, autorLogin: "lais" });
  assert.equal(mOk.ok, true);
  assert.equal(mOk.dados.mencoes.length, 1);
  assert.equal(mOk.dados.mencoes[0], "artur");
  assert.equal(mOk.dados.respostaAId, "cm-abc123");

  // Áudio e imagem aceitos; .exe rejeitado
  assert.equal(validarUploadAnexoChat({ nome: "voz.webm", mime: "audio/webm;codecs=opus", tamanho: 120_000, categoriaHint: "audio" }).ok, true);
  assert.equal(validarUploadAnexoChat({ nome: "voz.m4a", mime: "audio/mp4", tamanho: 120_000, categoriaHint: "audio" }).ok, true);
  assert.equal(validarUploadAnexoChat({ nome: "foto.png", tamanho: 500_000 }).categoria, "imagem");
  assert.equal(validarUploadAnexoChat({ nome: "virus.exe", tamanho: 1000 }).ok, false);

  assert.equal(resumirPreviewMensagem("", [{ categoria: "audio" }]), "🎙️ Mensagem de áudio");
  assert.equal(resumirPreviewMensagem("", [{ categoria: "imagem" }, { categoria: "imagem" }]), "📷 2 imagens");

  const msg = { autor_login: "lais", excluida: false };
  assert.equal(podeEditarMensagem(msg, { login: "lais", funcao: "atendimento" }), true);
  assert.equal(podeEditarMensagem(msg, { login: "edu", funcao: "mestre" }), false);
  assert.equal(podeExcluirMensagem(msg, { login: "edu", funcao: "mestre" }), true);
  assert.equal(podeExcluirMensagem(msg, { login: "artur", funcao: "diretor_arte" }), false);
});

test("sincronizarCanaisBase cria geral e cargos e desativa canais legados de clientes", async () => {
  resetarCacheSyncChat();
  const inseridos = [];
  let desativouClientes = false;
  const fakeDb = async (strings, ...values) => {
    const q = strings.join(" ");
    if (/INSERT INTO chat_canais/i.test(q)) {
      inseridos.push({ q, values });
      return [];
    }
    if (/UPDATE chat_canais\s+SET excluido = true/i.test(q) && /tipo = 'cliente'/i.test(q)) {
      desativouClientes = true;
      return [];
    }
    return [];
  };

  const res = await sincronizarCanaisBase({
    db: fakeDb,
    forcar: true,
  });

  assert.equal(res.sincronizado, true);
  // 1 geral + 4 cargos = 5 inserts (sem canais de clientes)
  assert.equal(inseridos.length, 5);
  assert.equal(desativouClientes, true);
});
