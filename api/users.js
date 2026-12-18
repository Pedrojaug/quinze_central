import { sql, requireSession, forgetUser, forgetAllUsers, ehGestao, gravarSenha, senhaValida, SENHA_MIN, carregarMapaAvatares, AVATARES_LEGADO_PATH, AVATARES_PARENT } from "./_lib.js";
import { MODULOS, AREAS, FUNCOES, PERFIS, PERFIS_EDITAVEIS, ESCOLHAS, abasDe, areasDe, perfilDe, publico, ALL_TABS, resolverFuncoes, sanitizarAbasConfiguraveis } from "./_modules.js";
import { carregarOverridesPerfis, salvarOverridesPerfis, restaurarPerfilPadrao, calcularExcecoesUsuario } from "./_permissoes.js";
import { listar } from "./_mdados.js";
import { hojeSP } from "./_datas.js";
import { pessoaAtiva, validarVinculoPessoaUsuario } from "./_adm_pessoal.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USUARIO = /^[a-z0-9][a-z0-9._-]{2,39}$/;
const LEGADO = "atendimentoquinze"; // login compartilhado antigo

// Coloca o primeiro nome da pessoa na lista da equipe da Carteira (Atendimento ou Social media).
async function addToTeam(nome, funcao) {
  const key = funcao === "atendimento" ? "atendimentos" : funcao === "social" ? "socials" : null;
  const first = String(nome || "").trim().split(/\s+/)[0].toUpperCase();
  if (!key || !first || first.includes("@")) return;
  try {
    await sql`UPDATE docs SET data = jsonb_set(data, ${"{" + key + "}"}::text[],
                (CASE WHEN jsonb_typeof(data->${key}) = 'array' THEN data->${key} ELSE '[]'::jsonb END) || to_jsonb(${first}::text), true),
              updated_at = now(), seq = nextval('docs_seq')
              WHERE path = 'config/geral' AND NOT deleted
                AND NOT ((CASE WHEN jsonb_typeof(data->${key}) = 'array' THEN data->${key} ELSE '[]'::jsonb END) ? ${first})`;
  } catch (e) { console.error("[users] addToTeam:", e?.message || e); }
}

// Cadastro de usuários: só Mestre e Gestão (conferido aqui no servidor).
// Ninguém cria outro Mestre; a Gestão não altera o Mestre.
export default async function handler(req, res) {
  const me = await requireSession(req, res);
  if (!me) return;
  if (!ehGestao(me)) return res.status(403).json({ error: "so_gestao" });
  const souMestre = me.funcao === "mestre";

  if (req.method === "GET") {
    const hoje = hojeSP();
    const [rows, mapaAv, pessoasRaw, overridesPerfis] = await Promise.all([
      sql`SELECT u.login, u.nome, u.papel, u.funcao, u.abas,
                 coalesce(u.abas_extras, '[]'::jsonb) AS abas_extras,
                 coalesce(u.abas_bloqueadas, '[]'::jsonb) AS abas_bloqueadas,
                 u.ativo, u.auth, u.pode_enviar_pecas, u.pessoa_id, u.criado_em, u.ultimo_acesso,
                 coalesce(a.trocar, false) AS trocar
          FROM usuarios u LEFT JOIN app_users a ON u.auth = 'senha' AND lower(a.username) = u.login
          ORDER BY u.papel = 'master' DESC, u.nome`,
      carregarMapaAvatares(),
      listar("administrativo", "pessoal"),
      carregarOverridesPerfis(sql, { semCache: true }),
    ]);
    const funcoesEfetivas = resolverFuncoes(overridesPerfis);
    const pessoasMap = new Map(pessoasRaw.map(p => [p.id, p]));
    const users = rows.map(r => {
      const pVinc = r.pessoa_id ? pessoasMap.get(r.pessoa_id) : null;
      const abasCalc = abasDe(r, overridesPerfis);
      const areasCalc = areasDe(r, overridesPerfis);
      const abasExtras = sanitizarAbasConfiguraveis(r.abas_extras);
      const abasBloqueadas = sanitizarAbasConfiguraveis(r.abas_bloqueadas);
      return {
        login: r.login, nome: r.nome, avatar: mapaAv[r.login] || null, papel: r.papel, funcao: perfilDe(r), abas: r.abas,
        abasExtras, abasBloqueadas, ativo: r.ativo, auth: r.auth,
        podeEnviarPecas: abasCalc.includes("envio"), senhaTemporaria: r.auth === "senha" && !!r.trocar,
        pessoaId: r.pessoa_id || "", pessoaNome: pVinc?.nome || "", pessoaTipo: pVinc?.tipo || "", pessoaAtiva: pVinc ? pessoaAtiva(pVinc, hoje) : null,
        criado_em: r.criado_em, ultimo_acesso: r.ultimo_acesso, abasEfetivas: [...abasCalc, ...areasCalc.filter(a => !ALL_TABS.includes(a))],
      };
    });
    const pessoas = pessoasRaw
      .map(p => ({ id: p.id, nome: p.nome, tipo: p.tipo || "", cargo: p.cargo || "", saida: p.saida || "", ativo: pessoaAtiva(p, hoje) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    return res.status(200).json({
      users, pessoas, perfis: PERFIS, perfisEditaveis: PERFIS_EDITAVEIS,
      funcoes: funcoesEfetivas, funcoesPadrao: FUNCOES, overridesPerfis,
      escolhas: ESCOLHAS, senhaMinima: SENHA_MIN,
      modulos: publico(ALL_TABS),
      areas: AREAS.map(({ id, nome, ordem, restrito, emBreve }) => ({ id, nome, ordem, restrito: !!restrito, emBreve: !!emBreve })),
    });
  }

  if (req.method === "POST") {
    const b = req.body || {};

    // Salvar matriz de permissões por perfil (Mestre e Gestão)
    if (b.acao === "salvar_perfis") {
      if (!b.perfis || typeof b.perfis !== "object") {
        return res.status(400).json({ error: "Envie o mapa de permissões por perfil." });
      }
      for (const p of PERFIS_EDITAVEIS) {
        if (Object.prototype.hasOwnProperty.call(b.perfis, p)) {
          const limpas = sanitizarAbasConfiguraveis(b.perfis[p]);
          if (!limpas.length) {
            return res.status(400).json({ error: `O perfil ${PERFIS[p] || p} precisa ter pelo menos uma aba liberada.` });
          }
        }
      }
      const r = await salvarOverridesPerfis(sql, b.perfis, { por: { login: me.login, nome: me.nome || me.login } });
      forgetAllUsers();
      return res.status(200).json({ ok: true, overridesPerfis: r.overrides, funcoes: r.funcoes });
    }

    // Restaurar perfil (ou todos) para as permissões padrão do sistema
    if (b.acao === "restaurar_perfil") {
      const perfil = String(b.perfil || "").trim();
      if (perfil !== "todos" && !PERFIS_EDITAVEIS.includes(perfil)) {
        return res.status(400).json({ error: "Perfil inválido para restauração." });
      }
      const r = await restaurarPerfilPadrao(sql, perfil, { por: { login: me.login, nome: me.nome || me.login } });
      forgetAllUsers();
      return res.status(200).json({ ok: true, overridesPerfis: r.overrides, funcoes: r.funcoes });
    }

    const login = String(b.login || "").trim().toLowerCase();
    const cur = (await sql`SELECT login, papel, funcao, auth FROM usuarios WHERE login = ${login}`)[0];
    const alvoMestre = cur && (cur.papel === "master" || cur.funcao === "mestre");
    if (alvoMestre && !souMestre) return res.status(403).json({ error: "Só o Mestre altera o próprio cadastro." });

    // Redefinir/definir senha (qualquer usuário). A nova senha é temporária: a pessoa troca no próximo acesso.
    if (b.acao === "senha") {
      if (!cur) return res.status(404).json({ error: "Usuário não encontrado." });
      if (!senhaValida(b.senha)) return res.status(400).json({ error: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` });
      if (cur.auth !== "senha") await sql`UPDATE usuarios SET auth = 'senha', atualizado_em = now() WHERE login = ${login}`;
      await gravarSenha(login, b.senha, !alvoMestre);
      return res.status(200).json({ ok: true });
    }

    const nome = String(b.nome || "").trim().slice(0, 120);
    const ativo = b.ativo !== false;
    const pessoaIdRaw = String(b.pessoaId || "").trim();
    let pessoaId = null;
    if (pessoaIdRaw && !alvoMestre) {
      const pessoasMap = new Map((await listar("administrativo", "pessoal")).map(p => [p.id, p]));
      const vinculo = validarVinculoPessoaUsuario(pessoaIdRaw, pessoasMap, ativo, hojeSP());
      if (!vinculo.ok) return res.status(400).json({ error: vinculo.error });
      pessoaId = vinculo.pessoaId;
    }
    const overridesPerfis = await carregarOverridesPerfis(sql);
    let funcao = Object.keys(PERFIS).includes(b.funcao) ? b.funcao : "personalizado";
    if (funcao === "mestre" && !alvoMestre && !souMestre) return res.status(400).json({ error: "Só o Mestre pode definir outro Mestre." });

    let abas = [];
    let abasExtras = [];
    let abasBloqueadas = [];
    if (funcao === "personalizado") {
      abas = sanitizarAbasConfiguraveis(b.abasEfetivas || b.abas);
      if (!abas.length) return res.status(400).json({ error: "Marque pelo menos um módulo ou aba." });
    } else if (PERFIS_EDITAVEIS.includes(funcao)) {
      if (Array.isArray(b.abasEfetivas)) {
        const desejadas = sanitizarAbasConfiguraveis(b.abasEfetivas);
        if (!desejadas.length) return res.status(400).json({ error: "Marque pelo menos uma aba para este usuário." });
        const diff = calcularExcecoesUsuario(funcao, desejadas, overridesPerfis);
        abasExtras = diff.abasExtras;
        abasBloqueadas = diff.abasBloqueadas;
      } else {
        abasExtras = sanitizarAbasConfiguraveis(b.abasExtras);
        abasBloqueadas = sanitizarAbasConfiguraveis(b.abasBloqueadas).filter(id => !abasExtras.includes(id));
      }
    }

    const abasResultantes = abasDe({ funcao: alvoMestre ? "mestre" : funcao, abas, abas_extras: abasExtras, abas_bloqueadas: abasBloqueadas }, overridesPerfis);
    const pecas = abasResultantes.includes("envio");
    const temSenha = typeof b.senha === "string" && b.senha.trim().length > 0;
    const senhaLimpa = temSenha ? b.senha.trim() : "";

    if (cur) {
      if (temSenha && !senhaValida(senhaLimpa)) return res.status(400).json({ error: `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.` });
      if (alvoMestre) {
        await sql`UPDATE usuarios SET nome = ${nome || login}, pode_enviar_pecas = true, auth = ${temSenha ? "senha" : cur.auth}, atualizado_em = now() WHERE login = ${login}`;
      } else {
        await sql`UPDATE usuarios SET nome = ${nome || login}, funcao = ${funcao}, abas = ${JSON.stringify(abas)}::jsonb,
                  abas_extras = ${JSON.stringify(abasExtras)}::jsonb, abas_bloqueadas = ${JSON.stringify(abasBloqueadas)}::jsonb,
                  ativo = ${ativo}, pessoa_id = ${pessoaId}, auth = ${temSenha ? "senha" : cur.auth}, pode_enviar_pecas = ${pecas}, atualizado_em = now()
                  WHERE login = ${login}`;
        if (funcao !== cur.funcao) await addToTeam(nome, funcao);
      }
      if (temSenha) await gravarSenha(login, senhaLimpa, !alvoMestre);
      forgetUser(login);
      return res.status(200).json({ ok: true, criado: false });
    }

    // Novo usuário: com e-mail da Quinze (Locaweb ou senha própria) ou com usuário/outro e-mail e senha temporária.
    const comEmail = login.includes("@");
    const qzEmail = /@quinzecomunicacao\.com(\.br)?$/i.test(login);
    const usaSenha = !qzEmail || temSenha;
    if (comEmail && !EMAIL.test(login)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (!comEmail && !USUARIO.test(login)) return res.status(400).json({ error: "O usuário deve ter de 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado." });
    if (usaSenha && !senhaValida(senhaLimpa)) return res.status(400).json({ error: `Defina uma senha temporária com pelo menos ${SENHA_MIN} caracteres.` });
    await sql`INSERT INTO usuarios (login, nome, papel, funcao, abas, abas_extras, abas_bloqueadas, ativo, pessoa_id, auth, pode_enviar_pecas, criado_por)
              VALUES (${login}, ${nome || login}, 'usuario', ${funcao}, ${JSON.stringify(abas)}::jsonb, ${JSON.stringify(abasExtras)}::jsonb, ${JSON.stringify(abasBloqueadas)}::jsonb, ${ativo}, ${pessoaId}, ${usaSenha ? "senha" : "locaweb"}, ${pecas}, ${me.login})`;
    if (usaSenha) await gravarSenha(login, senhaLimpa, true);
    await addToTeam(nome, funcao);
    // Primeiro usuário individual criado: o login compartilhado antigo deixa de funcionar.
    const off = await sql`UPDATE usuarios SET ativo = false, atualizado_em = now() WHERE login = ${LEGADO} AND ativo RETURNING login`;
    off.forEach(r => forgetUser(r.login));
    return res.status(200).json({ ok: true, criado: true, compartilhadoDesativado: off.length > 0 });
  }

  if (req.method === "DELETE") {
    const login = String(req.query.login || "").trim().toLowerCase();
    const cur = (await sql`SELECT papel, funcao, ativo FROM usuarios WHERE login = ${login}`)[0];
    if (!cur) return res.status(404).json({ error: "Usuário não encontrado." });
    const ehMestreAlvo = cur.papel === "master" || cur.funcao === "mestre";
    if (ehMestreAlvo && (cur.ativo || !souMestre || login === me.login)) {
      return res.status(400).json({ error: "O usuário mestre ativo não pode ser removido." });
    }
    await sql`DELETE FROM usuarios WHERE login = ${login}`;
    await sql`DELETE FROM app_users WHERE lower(username) = ${login}`;
    await sql`UPDATE docs SET deleted = true, data = '{}'::jsonb, updated_at = now() WHERE path = ${`${AVATARES_PARENT}/${login}`} AND NOT deleted`;
    await sql`UPDATE docs SET data = data - ${login}, updated_at = now() WHERE path = ${AVATARES_LEGADO_PATH} AND NOT deleted AND data ? ${login}`;
    forgetUser(login);
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: "method" });
}
