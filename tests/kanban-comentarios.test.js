import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const { criarRotasKanban } = await import("../api/_kanban.js");
const {
  validarComentario,
  extrairLinks,
  ehLinkDrive,
  idComentarioValido,
  serializarComentarioKanban,
  podeExcluirComentario,
  MAX_TEXTO_COMENTARIO,
} = await import("../api/_kanban_comentarios.js");
const { montarNotificacoesKanbanComentario } = await import("../api/_notificacoes_eventos.js");

function criarResMock() {
  return {
    statusCode: 200,
    body: null,
    setHeader() {},
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test("validarComentario: exige texto, apara espaços e limita tamanho", () => {
  assert.equal(validarComentario("   ").erro, "vazio");
  assert.equal(validarComentario(null).erro, "vazio");
  assert.equal(validarComentario("x".repeat(MAX_TEXTO_COMENTARIO + 1)).erro, "muito_longo");
  assert.equal(validarComentario("  oi  ").texto, "oi");
});

test("extrairLinks: detecta Drive, remove pontuação final e repetições", () => {
  const txt = "Arte pronta: https://drive.google.com/file/d/abc123/view?usp=sharing. Ref https://exemplo.com/x, e de novo https://drive.google.com/file/d/abc123/view?usp=sharing";
  const links = extrairLinks(txt);
  assert.equal(links.length, 2);
  assert.deepEqual(links[0], { url: "https://drive.google.com/file/d/abc123/view?usp=sharing", drive: true });
  assert.deepEqual(links[1], { url: "https://exemplo.com/x", drive: false });
  assert.equal(ehLinkDrive("http://drive.google.com/x"), false);
  assert.equal(ehLinkDrive("https://drive.google.com.falso.com/x"), false);
});

test("idComentarioValido e permissão de exclusão", () => {
  assert.equal(idComentarioValido("kc-abc123"), true);
  assert.equal(idComentarioValido("kb-abc123"), false);
  const c = { autor_login: "social1" };
  assert.equal(podeExcluirComentario({ login: "social1" }, c, "social"), true);
  assert.equal(podeExcluirComentario({ login: "outro" }, c, "social"), false);
  assert.equal(podeExcluirComentario({ login: "outro" }, c, "coordenador"), true);
});

test("serializarComentarioKanban inclui links", () => {
  const s = serializarComentarioKanban({ id: "kc-1abcd", tarefa_id: "kb-1abcd", texto: "https://drive.google.com/x", autor_login: "a", autor_nome: "", criado_em: "2026-12-21T10:00:00.000Z" });
  assert.equal(s.autorNome, "a");
  assert.equal(s.links[0].drive, true);
});

test("notificação de comentário: avisa responsável, DA e criador, menos o autor", () => {
  const tarefa = { id: "kb-1abcd", cliente_nome: "ALFA", titulo_card: "25/12 - POST", mes_producao: "2026-12", responsavel_login: "social1", diretor_arte_login: "artur.da", criado_por_login: "social1" };
  const [aviso] = montarNotificacoesKanbanComentario({ tarefa, texto: "ajustar logo", autorLogin: "artur.da", autorNome: "Artur", hoje: "2026-12-21" });
  assert.deepEqual(aviso.publicoAlvo, ["social1"]);
  assert.match(aviso.acaoUrl, /tarefa=kb-1abcd&mes=2026-12/);
  assert.deepEqual(montarNotificacoesKanbanComentario({ tarefa: { ...tarefa, responsavel_login: "artur.da", criado_por_login: "artur.da" }, autorLogin: "artur.da" }), []);
});

test("notificação de comentário: quem foi mencionado recebe aviso próprio e não duplica", () => {
  const tarefa = { id: "kb-1abcd", cliente_nome: "ALFA", titulo_card: "POST", mes_producao: "2026-12", responsavel_login: "social1", diretor_arte_login: "artur.da", criado_por_login: "social1" };
  const avisos = montarNotificacoesKanbanComentario({ tarefa, texto: "@Carla veja", autorLogin: "artur.da", autorNome: "Artur", hoje: "2026-12-21", mencionados: ["carla", "social1", "artur.da"] });
  assert.equal(avisos.length, 1);
  assert.deepEqual(avisos[0].publicoAlvo.sort(), ["carla", "social1"]);
  assert.match(avisos[0].titulo, /mencionou você/);
  const dois = montarNotificacoesKanbanComentario({ tarefa, texto: "oi", autorLogin: "artur.da", autorNome: "Artur", mencionados: ["carla"] });
  assert.equal(dois.length, 2);
  assert.deepEqual(dois[1].publicoAlvo, ["social1"]);
});

test("rotas: comentar, listar e excluir comentário", async () => {
  const tarefa = { id: "kb-tarefa1", cliente_nome: "ALFA", titulo_card: "POST", mes_producao: "2026-12", responsavel_login: "social1", diretor_arte_login: "artur.da", criado_por_login: "social1", excluido: false };
  const comentarios = [];
  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();
    if (/SELECT \* FROM kanban_tarefas WHERE id = \?/i.test(q) || /SELECT id FROM kanban_tarefas WHERE id = \?/i.test(q)) {
      return values[0] === tarefa.id ? [tarefa] : [];
    }
    if (/INSERT INTO kanban_comentarios/i.test(q)) {
      const [id, tarefa_id, texto, autor_login, autor_nome] = values;
      const row = { id, tarefa_id, texto, autor_login, autor_nome, criado_em: "2026-12-21T10:00:00.000Z", excluido: false };
      comentarios.push(row);
      return [row];
    }
    if (/SELECT \* FROM kanban_comentarios WHERE tarefa_id = \?/i.test(q)) {
      return comentarios.filter(c => c.tarefa_id === values[0] && !c.excluido);
    }
    if (/SELECT \* FROM kanban_comentarios WHERE id = \?/i.test(q)) {
      return comentarios.filter(c => c.id === values[0] && !c.excluido);
    }
    if (/UPDATE kanban_comentarios SET excluido = true/i.test(q)) {
      const c = comentarios.find(x => x.id === values[0]);
      if (c) c.excluido = true;
      return [];
    }
    throw new Error(`Query inesperada no mock: ${q}`);
  };
  const avisos = [];
  const usuarios = [
    { login: "social1", nome: "Maria Social", funcao: "social" },
    { login: "artur.da", nome: "Artur DA", funcao: "diretor_arte" },
    { login: "carla", nome: "Carla Coord", funcao: "coordenador" },
  ];
  const rotas = criarRotasKanban({
    db,
    listarUsuarios: async () => usuarios,
    notificar: async p => { avisos.push(p); },
    registrarAuditoria: async () => {},
    hojeFn: () => "2026-12-21",
  });
  const [uSocial, uDa] = usuarios;
  const link = "https://drive.google.com/file/d/abc/view";

  let res = criarResMock();
  await rotas.comentar(uDa, { method: "POST", body: { id: tarefa.id, texto: `Arte final: ${link}` }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.comentario.links[0].drive, true);
  assert.equal(avisos.length, 1);
  assert.deepEqual(avisos[0].publicoAlvo, ["social1"]);

  res = criarResMock();
  await rotas.comentar(uDa, { method: "POST", body: { id: tarefa.id, texto: "Ajustar com @Carla" }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  const menc = avisos.find(a => /mencionou você/.test(a.titulo));
  assert.deepEqual(menc.publicoAlvo, ["carla"]);
  comentarios.pop();

  res = criarResMock();
  await rotas.comentar(uDa, { method: "POST", body: { id: tarefa.id, texto: "  " }, query: {} }, res);
  assert.equal(res.statusCode, 400);

  res = criarResMock();
  await rotas.comentar(uDa, { method: "POST", body: { id: "kb-naoexiste", texto: "oi" }, query: {} }, res);
  assert.equal(res.statusCode, 404);

  res = criarResMock();
  await rotas.comentarios(uSocial, { method: "GET", query: { id: tarefa.id } }, res);
  assert.equal(res.body.comentarios.length, 1);
  assert.equal(res.body.comentarios[0].podeExcluir, false);

  const cid = comentarios[0].id;
  res = criarResMock();
  await rotas["comentario.excluir"](uSocial, { method: "POST", body: { id: cid }, query: {} }, res);
  assert.equal(res.statusCode, 403);

  res = criarResMock();
  await rotas["comentario.excluir"](uDa, { method: "POST", body: { id: cid }, query: {} }, res);
  assert.equal(res.statusCode, 200);

  res = criarResMock();
  await rotas.comentarios(uSocial, { method: "GET", query: { id: tarefa.id } }, res);
  assert.equal(res.body.comentarios.length, 0);
});
