import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  idClienteCadastroValido,
  podeVerComercialCliente,
  podeVerContatoFinanceiro,
  podeEditarCadastroCliente,
  formatarDocumentoCliente,
  validarLinkDocAcessos,
  validarCadastroClienteInput,
  calcularCompletudeCadastro,
  serializarClienteParaPerfil,
} from "../api/_clientes_regras.js";

test("migration 017_criar_cadastro_clientes.sql cria tabela clientes_cadastro, índices e GRANTs", () => {
  const sqlText = fs.readFileSync(path.join(process.cwd(), "migrations/017_criar_cadastro_clientes.sql"), "utf8");
  assert.match(sqlText, /CREATE TABLE IF NOT EXISTS clientes_cadastro/i);
  assert.match(sqlText, /GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE clientes_cadastro/i);
});

test("formatarDocumentoCliente valida e formata CPF e CNPJ e rejeita dígitos inválidos", () => {
  assert.deepEqual(formatarDocumentoCliente(""), { ok: true, valor: "" });
  assert.deepEqual(formatarDocumentoCliente("12345678901"), { ok: true, valor: "123.456.789-01" });
  assert.deepEqual(formatarDocumentoCliente("12.345.678/0001-90"), { ok: true, valor: "12.345.678/0001-90" });
  assert.equal(formatarDocumentoCliente("12345").ok, false);
  assert.equal(idClienteCadastroValido("clinica-sol-99aa"), true);
  assert.equal(idClienteCadastroValido("../hack"), false);
});

test("validarLinkDocAcessos aceita apenas links https:// limpos e bloqueia senhas/texto livre", () => {
  assert.deepEqual(validarLinkDocAcessos(""), { ok: true, valor: "" });
  const ok = validarLinkDocAcessos("https://docs.google.com/document/d/1AbCdEfGhIjKlMnOp/edit");
  assert.equal(ok.ok, true);

  // Bloqueia texto solto de login/senha
  assert.equal(validarLinkDocAcessos("insta: @loja / senha123").ok, false);
  // Bloqueia http sem TLS
  assert.equal(validarLinkDocAcessos("http://docs.google.com/doc").ok, false);
  // Bloqueia credenciais na URL
  assert.equal(validarLinkDocAcessos("https://admin:1234@site.com/doc").ok, false);
  // Bloqueia query param de senha
  assert.equal(validarLinkDocAcessos("https://site.com/doc?senha=123").ok, false);
});

test("permissões por perfil e serializarClienteParaPerfil ocultam dados comerciais e financeiro no servidor", () => {
  const uMestre = { papel: "master" };
  const uGestao = { funcao: "gestao" };
  const uAtend = { funcao: "atendimento" };
  const uCoord = { funcao: "coordenador" };
  const uSocial = { funcao: "social" };
  const uDa = { funcao: "diretor_arte" };

  assert.equal(podeVerComercialCliente(uMestre), true);
  assert.equal(podeVerComercialCliente(uGestao), true);
  assert.equal(podeVerComercialCliente(uAtend), false);
  assert.equal(podeVerComercialCliente(uCoord), false);
  assert.equal(podeVerComercialCliente(uSocial), false);
  assert.equal(podeVerComercialCliente(uDa), false);

  assert.equal(podeVerContatoFinanceiro(uGestao), true);
  assert.equal(podeVerContatoFinanceiro(uAtend), true);
  assert.equal(podeVerContatoFinanceiro(uSocial), false);
  assert.equal(podeVerContatoFinanceiro(uDa), false);

  assert.equal(podeEditarCadastroCliente(uSocial), true);
  assert.equal(podeEditarCadastroCliente(uDa), false);

  const row = {
    id: "clinica-sol",
    nome: "CLÍNICA SOL",
    nome_fantasia: "Clínica Sol",
    razao_social: "Clinica Sol Ltda",
    documento: "12.345.678/0001-90",
    segmento: "Saúde",
    endereco: "Rua Central, 100",
    cidade: "Mossoró",
    uf: "RN",
    status: "ativo",
    contatos: {
      decisor: { nome: "Dra. Paula", cargo: "Sócia", telefone: "84999990000", email: "paula@sol.com" },
      aprovacaoPecas: { nome: "Marina", telefone: "84988880000", email: "", canalPreferido: "WhatsApp" },
      financeiro: { nome: "Carlos Fin", telefone: "84977770000", email: "fin@sol.com" },
    },
    atendimento_nome: "ANA",
    links: {
      instagram: "@clinicasol",
      pastaDrive: "https://drive.google.com/drive/folders/abc",
      docAcessos: "https://docs.google.com/document/d/xyz/edit",
      senhaSecreta: "nao-deve-vazar",
    },
    comercial: {
      valorFeeMensal: 4800,
      tipoContrato: "Fee mensal",
      formaPagamento: "PIX",
      diaPagamento: 10,
      indiceReajuste: "IGP-M",
      inicioRelacionamento: "2026-01-10",
      observacoesComerciais: "Desconto nos 2 primeiros meses",
    },
  };

  // Gestão vê tudo (incluindo comercial e financeiro), mas nunca chaves intrusas de senha em links
  const visGestao = serializarClienteParaPerfil(row, uGestao);
  assert.equal(visGestao.comercial.valorFeeMensal, 4800);
  assert.equal(visGestao.contatos.financeiro.nome, "Carlos Fin");
  assert.equal("senhaSecreta" in visGestao.links, false);
  assert.equal(visGestao.completudeCadastro.status, "completo");

  // Atendimento vê contato financeiro, mas NÃO recebe o bloco comercial
  const visAtend = serializarClienteParaPerfil(row, uAtend);
  assert.equal("comercial" in visAtend, false);
  assert.equal(visAtend.contatos.financeiro.nome, "Carlos Fin");
  assert.equal(visAtend.contatos.decisor.nome, "Dra. Paula");

  // Social Media e Diretor de Arte NÃO recebem nem comercial nem contato financeiro
  const visSocial = serializarClienteParaPerfil(row, uSocial);
  assert.equal("comercial" in visSocial, false);
  assert.equal("financeiro" in visSocial.contatos, false);
  assert.equal(visSocial.contatos.aprovacaoPecas.nome, "Marina");
});

test("validarCadastroClienteInput valida campos, UF, valores comerciais e ignora comercial quando não permitido", () => {
  assert.equal(validarCadastroClienteInput({}).ok, false);
  assert.equal(validarCadastroClienteInput({ nome: "Alfa", uf: "XX" }).ok, false);
  assert.equal(
    validarCadastroClienteInput({
      nome: "Alfa",
      links: { docAcessos: "minha_senha_123" },
    }).ok,
    false
  );

  // Quando permitirComercial = false, mesmo que enviem comercial no body, ele é descartado (null)
  const vAtend = validarCadastroClienteInput(
    {
      nome: "Padaria Central",
      documento: "12345678000190",
      uf: "rn",
      comercial: { valorFeeMensal: 9999 },
    },
    { permitirComercial: false }
  );
  assert.equal(vAtend.ok, true);
  assert.equal(vAtend.dados.nome, "PADARIA CENTRAL");
  assert.equal(vAtend.dados.uf, "RN");
  assert.equal(vAtend.dados.comercial, null);

  // Quando permitirComercial = true (Gestão), valida e normaliza comercial
  const vGestao = validarCadastroClienteInput(
    {
      nome: "Padaria Central",
      comercial: { valorFeeMensal: "R$ 3.500,50", diaPagamento: "15", inicioRelacionamento: "2026-03-01" },
    },
    { permitirComercial: true }
  );
  assert.equal(vGestao.ok, true);
  assert.equal(vGestao.dados.comercial.valorFeeMensal, 3500.5);
  assert.equal(vGestao.dados.comercial.diaPagamento, 15);

  const compParcial = calcularCompletudeCadastro({ razaoSocial: "Alfa Ltda" });
  assert.equal(compParcial.status, "parcial");
});
