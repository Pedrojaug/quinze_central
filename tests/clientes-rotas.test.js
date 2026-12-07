import test from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgres://test:test@localhost:5432/test";

const { montarSementeCliente, sincronizarCadastroClientesExistentes, sincronizarClienteDoOnboarding } = await import("../api/_clientes_sync.js");
const { criarRotasClientes } = await import("../api/_clientes.js");

function criarResMock() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

function criarDbClientesMock({ onboardings = [] } = {}) {
  const clientes = new Map();
  const briefings = new Map();
  const versoes = [];
  const propostas = [];

  const db = async (strings, ...values) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim();

    if (/SELECT id, nome, razao_social FROM clientes_cadastro/i.test(q)) {
      return [...clientes.values()].filter(r => !r.excluido);
    }
    if (/SELECT \* FROM clientes_cadastro WHERE NOT excluido/i.test(q)) {
      return [...clientes.values()].filter(r => !r.excluido).sort((a, b) => a.nome.localeCompare(b.nome));
    }
    if (/SELECT \* FROM clientes_cadastro WHERE id = \?/i.test(q)) {
      const r = clientes.get(values[0]);
      return r && !r.excluido ? [r] : [];
    }
    if (/SELECT cliente_id, cliente_nome FROM briefings_clientes/i.test(q) || /SELECT cliente_id, secoes, versao_atual FROM briefings_clientes$/i.test(q)) {
      return [...briefings.values()];
    }
    if (/SELECT .* FROM briefings_clientes WHERE cliente_id = \?/i.test(q)) {
      const b = briefings.get(values[0]);
      return b ? [b] : [];
    }
    if (/SELECT .* FROM briefings_versoes WHERE cliente_id = \?/i.test(q)) {
      return versoes.filter(v => v.cliente_id === values[0]);
    }
    if (/SELECT id, data FROM docs WHERE parent = 'onboarding'/i.test(q)) {
      return onboardings;
    }
    if (/FROM propostas_registro WHERE cliente_id = \?/i.test(q)) {
      return propostas.filter(p => p.cliente_id === values[0]);
    }
    if (/INSERT INTO clientes_cadastro[\s\S]*ON CONFLICT \(id\) DO NOTHING/i.test(q)) {
      const [
        id, nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status, contatosJson,
        atendimento_nome, social_nome, gestor_trafego_nome,
        linksJson, comercialJson,
      ] = values;
      if (!clientes.has(id)) {
        clientes.set(id, {
          id, nome, nome_fantasia, razao_social, documento, segmento,
          endereco, cidade, uf, status,
          contatos: JSON.parse(contatosJson),
          atendimento_login: "", atendimento_nome,
          social_login: "", social_nome,
          diretor_arte_login: "", diretor_arte_nome: "",
          gestor_trafego_nome,
          links: JSON.parse(linksJson),
          comercial: JSON.parse(comercialJson),
          excluido: false,
          criado_em: "2026-12-07T12:00:00Z",
          atualizado_em: "2026-12-07T12:00:00Z",
        });
      }
      return [];
    }
    if (/INSERT INTO clientes_cadastro/i.test(q)) {
      const [
        id, nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status, contatosJson,
        atendimento_login, atendimento_nome, social_login, social_nome,
        diretor_arte_login, diretor_arte_nome, gestor_trafego_nome,
        linksJson, comercialJson, criado_por_login, criado_por_nome,
      ] = values;
      const row = {
        id, nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status,
        contatos: JSON.parse(contatosJson),
        atendimento_login, atendimento_nome, social_login, social_nome,
        diretor_arte_login, diretor_arte_nome, gestor_trafego_nome,
        links: JSON.parse(linksJson),
        comercial: JSON.parse(comercialJson),
        criado_por_login, criado_por_nome,
        atualizado_por_nome: criado_por_nome,
        excluido: false,
        criado_em: "2026-12-07T12:00:00Z",
        atualizado_em: "2026-12-07T12:00:00Z",
      };
      clientes.set(id, row);
      return [row];
    }
    if (/UPDATE clientes_cadastro SET nome =/i.test(q)) {
      const [
        nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status, contatosJson,
        atendimento_login, atendimento_nome, social_login, social_nome,
        diretor_arte_login, diretor_arte_nome, gestor_trafego_nome,
        linksJson, comercialJson, atualizado_por_login, atualizado_por_nome, id,
      ] = values;
      const r = clientes.get(id);
      if (!r || r.excluido) return [];
      Object.assign(r, {
        nome, nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, status,
        contatos: JSON.parse(contatosJson),
        atendimento_login, atendimento_nome, social_login, social_nome,
        diretor_arte_login, diretor_arte_nome, gestor_trafego_nome,
        links: JSON.parse(linksJson),
        comercial: JSON.parse(comercialJson),
        atualizado_por_login, atualizado_por_nome,
      });
      return [r];
    }
    if (/UPDATE clientes_cadastro SET nome_fantasia =/i.test(q)) {
      const [
        nome_fantasia, razao_social, documento, segmento,
        endereco, cidade, uf, atendimento_nome, social_nome, gestor_trafego_nome,
        contatosJson, linksJson, comercialJson, id,
      ] = values;
      const r = clientes.get(id);
      if (r) {
        Object.assign(r, {
          nome_fantasia, razao_social, documento, segmento,
          endereco, cidade, uf, atendimento_nome, social_nome, gestor_trafego_nome,
          contatos: JSON.parse(contatosJson),
          links: JSON.parse(linksJson),
          comercial: JSON.parse(comercialJson),
        });
      }
      return [];
    }
    if (/INSERT INTO briefings_clientes/i.test(q)) {
      const [cliente_id, cliente_nome, secoesJson, versao_atual, , atualizado_por_nome] = values;
      briefings.set(cliente_id, {
        cliente_id, cliente_nome, secoes: JSON.parse(secoesJson), versao_atual, atualizado_por_nome, atualizado_em: "2026-12-07T12:10:00Z",
      });
      return [];
    }
    if (/INSERT INTO briefings_versoes/i.test(q)) {
      const [cliente_id, versao, secoesJson, resumo_alteracao, , criado_por_nome] = values;
      versoes.push({ id: `v-${versoes.length + 1}`, cliente_id, versao, secoes: JSON.parse(secoesJson), resumo_alteracao, criado_por_nome, criado_em: "2026-12-07T12:10:00Z" });
      return [];
    }
    return [];
  };

  return { db, clientes, briefings, versoes, propostas };
}

test("sincronizarCadastroClientesExistentes importa Carteira + Onboarding + Contratos sem duplicar e vincula clienteId", async () => {
  const mock = criarDbClientesMock({
    onboardings: [
      {
        id: "onb-alfa",
        data: {
          nome: "Clínica Alfa",
          atendimento: "ANA",
          carteira: { inserido: { id: "cli-alfa" }, social: "MARIA" },
          ficha: {
            razao: "Clinica Medica Alfa Ltda",
            nomeFantasia: "Clínica Alfa",
            cnpj: "12345678000190",
            segmento: "Saúde",
            endereco: "Av. Brasil, 200",
            cidade: "Mossoró",
            uf: "RN",
            responsavel: "Dr. João",
            email: "joao@alfa.com",
            telefone: "84999991111",
            instagram: "@clinicaalfa",
            valorMensal: 4500,
          },
          cobranca: { nome: "Setor Fin Alfa", email: "fin@alfa.com", tel: "84988882222" },
          links: {
            pasta: "https://drive.google.com/drive/folders/123",
            docAcessos: "senha_texto_invalido_ignorado",
          },
        },
      },
    ],
  });

  const contratosMem = [
    { id: "ct-1", contraparte: "Clinica Medica Alfa Ltda", clienteId: "", tipo: "Fee mensal", valorMensal: 4800, inicio: "2026-01-01", dataFinal: "2026-12-31" },
  ];

  const r1 = await sincronizarCadastroClientesExistentes({
    db: mock.db,
    listarCarteira: async () => [{ id: "cli-alfa", nome: "CLÍNICA ALFA", atendimento: "ANA", social: "MARIA", tipo: "FEE MENSAL" }],
    listarContratos: async () => contratosMem,
    gravarContrato: async (_id, doc) => { contratosMem[0] = doc; },
  });

  assert.equal(r1.importados, 1);
  assert.equal(r1.contratosVinculados, 1);
  assert.equal(contratosMem[0].clienteId, "cli-alfa");

  const salvo = mock.clientes.get("cli-alfa");
  assert.equal(salvo.razao_social, "Clinica Medica Alfa Ltda");
  assert.equal(salvo.documento, "12.345.678/0001-90");
  assert.equal(salvo.links.docAcessos, ""); // texto não-https descartado com segurança
  assert.equal(salvo.comercial.valorFeeMensal, 4800);
  assert.equal(salvo.contatos.financeiro.email, "fin@alfa.com");

  // 2ª execução é idempotente
  const r2 = await sincronizarCadastroClientesExistentes({
    db: mock.db,
    listarCarteira: async () => [{ id: "cli-alfa", nome: "CLÍNICA ALFA" }],
    listarContratos: async () => contratosMem,
    gravarContrato: async () => {},
  });
  assert.equal(r2.importados, 0);
  assert.equal(r2.contratosVinculados, 0);
});

test("sincronizarClienteDoOnboarding preenche apenas campos vazios sem sobrescrever edições manuais", async () => {
  const mock = criarDbClientesMock();
  mock.clientes.set("cli-beta", {
    id: "cli-beta",
    nome: "BETA",
    nome_fantasia: "Beta Editado Manualmente",
    razao_social: "",
    documento: "",
    segmento: "",
    endereco: "",
    cidade: "",
    uf: "",
    status: "ativo",
    contatos: { decisor: { nome: "Decisor Manual", telefone: "", email: "" }, aprovacaoPecas: {}, financeiro: {} },
    atendimento_nome: "PEDRO",
    social_nome: "",
    gestor_trafego_nome: "",
    links: { instagram: "@beta_manual", docAcessos: "" },
    comercial: { valorFeeMensal: 5000 },
    excluido: false,
  });

  await sincronizarClienteDoOnboarding(
    {
      nome: "Beta",
      carteira: { inserido: { id: "cli-beta" } },
      ficha: { nomeFantasia: "Outro Nome", razao: "Beta Comercio Ltda", cnpj: "98765432000100", valorMensal: 3000 },
      links: { instagram: "@outro", docAcessos: "https://docs.google.com/document/d/abc/edit" },
    },
    { db: mock.db }
  );

  const pos = mock.clientes.get("cli-beta");
  assert.equal(pos.nome_fantasia, "Beta Editado Manualmente"); // preservado!
  assert.equal(pos.razao_social, "Beta Comercio Ltda"); // preenchido!
  assert.equal(pos.documento, "98.765.432/0001-00"); // preenchido!
  assert.equal(pos.links.instagram, "@beta_manual"); // preservado!
  assert.equal(pos.links.docAcessos, "https://docs.google.com/document/d/abc/edit"); // preenchido!
  assert.equal(pos.comercial.valorFeeMensal, 5000); // preservado!

  const semente = montarSementeCliente({ id: "x", base: { nome: "Teste" } });
  assert.equal(semente.nome, "TESTE");
});

test("rotas de api/_clientes.js aplicam sigilo comercial/financeiro, preservam campos ocultos ao salvar e integram Briefing", async () => {
  const mock = criarDbClientesMock();
  const contratosMem = [
    { id: "ct-9", clienteId: "cli-sol", contraparte: "Clinica Sol Ltda", tipo: "Fee mensal", valorMensal: 6200, inicio: "2026-01-01", dataFinal: "2027-01-01" },
  ];

  const rotas = criarRotasClientes({
    db: mock.db,
    executarBackfill: async () => ({ importados: 0, contratosVinculados: 0 }),
    listarUsuarios: async () => [{ login: "ana", nome: "Ana", funcao: "atendimento" }],
    listarContratos: async () => contratosMem,
    registrarAuditoria: async () => {},
    iaAtiva: () => false,
    slugFn: () => "cli-sol",
  });

  const uGestao = { login: "edu", nome: "Eduardo", funcao: "gestao", areas: ["administrativo", "atendimento"] };
  const uAtend = { login: "ana", nome: "Ana", funcao: "atendimento", areas: ["atendimento"] };
  const uSocial = { login: "maria", nome: "Maria", funcao: "social", areas: ["atendimento"] };
  const uDa = { login: "artur", nome: "Artur", funcao: "diretor_arte", areas: ["atendimento"] };

  // 1) Gestão cria cliente completo com dados comerciais e contato financeiro
  const rCriar = criarResMock();
  await rotas.salvar(uGestao, {
    method: "POST",
    body: {
      nome: "Clínica Sol",
      razaoSocial: "Clinica Sol Ltda",
      documento: "12345678000190",
      uf: "RN",
      contatos: {
        decisor: { nome: "Dra. Paula", telefone: "84999990000" },
        financeiro: { nome: "Sr. Financeiro", email: "fin@sol.com" },
      },
      links: { docAcessos: "https://docs.google.com/document/d/acessos-sol/edit" },
      comercial: { valorFeeMensal: 6200, diaPagamento: 10 },
    },
  }, rCriar);
  assert.equal(rCriar.statusCode, 200);
  assert.equal(rCriar.body.cliente.id, "cli-sol");
  assert.equal(rCriar.body.cliente.comercial.valorFeeMensal, 6200);

  // 2) Social Media lê o cliente -> NÃO recebe comercial, contratos nem contato financeiro
  const rLerSocial = criarResMock();
  await rotas.ler(uSocial, { method: "GET", query: { id: "cli-sol" } }, rLerSocial);
  assert.equal(rLerSocial.statusCode, 200);
  assert.equal("comercial" in rLerSocial.body.cliente, false);
  assert.equal("contratos" in rLerSocial.body, false);
  assert.equal("financeiro" in rLerSocial.body.cliente.contatos, false);

  // 3) Social Media edita link do Instagram -> NÃO apaga comercial nem contato financeiro no banco!
  const rEditSocial = criarResMock();
  await rotas.salvar(uSocial, {
    method: "POST",
    body: {
      id: "cli-sol",
      nome: "Clínica Sol",
      razaoSocial: "Clinica Sol Ltda",
      documento: "12345678000190",
      uf: "RN",
      contatos: { decisor: { nome: "Dra. Paula", telefone: "84999990000" } },
      links: { instagram: "@clinicasol", docAcessos: "https://docs.google.com/document/d/acessos-sol/edit" },
      comercial: { valorFeeMensal: 1 }, // tentativa ignorada para não-gestão
    },
  }, rEditSocial);
  assert.equal(rEditSocial.statusCode, 200);

  // Confirma com Gestão que comercial (6200) e contato financeiro (Sr. Financeiro) seguem intactos + contrato vinculado listado
  const rLerGestao = criarResMock();
  await rotas.ler(uGestao, { method: "GET", query: { id: "cli-sol" } }, rLerGestao);
  assert.equal(rLerGestao.body.cliente.comercial.valorFeeMensal, 6200);
  assert.equal(rLerGestao.body.cliente.contatos.financeiro.nome, "Sr. Financeiro");
  assert.equal(rLerGestao.body.cliente.links.instagram, "@clinicasol");
  assert.equal(rLerGestao.body.contratos.length, 1);

  // 4) Atendimento vê contato financeiro, mas não comercial
  const rLerAtend = criarResMock();
  await rotas.ler(uAtend, { method: "GET", query: { id: "cli-sol" } }, rLerAtend);
  assert.equal(rLerAtend.body.cliente.contatos.financeiro.nome, "Sr. Financeiro");
  assert.equal("comercial" in rLerAtend.body.cliente, false);

  // 5) Diretor de Arte é bloqueado ao tentar editar cadastro ou briefing
  const rBloqDa = criarResMock();
  await rotas.salvar(uDa, { method: "POST", body: { id: "cli-sol", nome: "Clínica Sol" } }, rBloqDa);
  assert.equal(rBloqDa.statusCode, 403);

  // 6) Salvar Ficha de Briefing integrada via cli/briefing.salvar
  const rBri = criarResMock();
  await rotas["briefing.salvar"](uSocial, {
    method: "POST",
    body: { clienteId: "cli-sol", clienteNome: "CLÍNICA SOL", secoes: { negocio: "Clínica médica multidisciplinar" } },
  }, rBri);
  assert.equal(rBri.statusCode, 200);
  assert.equal(rBri.body.versaoAtual, 1);
});
