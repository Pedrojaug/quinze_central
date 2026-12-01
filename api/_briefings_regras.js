// Regras puras da Ficha de Briefing por cliente (Task #23).

export const SECOES_BRIEFING = [
  { id: "negocio", titulo: "Negócio", dica: "O que a empresa faz, principais produtos/serviços, diferenciais e posicionamento." },
  { id: "publico", titulo: "Público", dica: "Quem compra ou consome a marca, dores, desejos, faixa etária e região." },
  { id: "tom_voz", titulo: "Tom de voz", dica: "Como a marca se comunica (formal, próximo, bem-humorado, técnico, etc.)." },
  { id: "objetivos", titulo: "Objetivos", dica: "Metas de comunicação e marketing (autoridade, vendas, engajamento, captação)." },
  { id: "identidade_visual", titulo: "Identidade visual", dica: "Paleta de cores, tipografia, estilo fotográfico, elementos gráficos e manual." },
  { id: "referencias", titulo: "Referências", dica: "Perfis, marcas, campanhas e links que inspiram o direcionamento criativo." },
  { id: "o_que_evitar", titulo: "O que evitar", dica: "Palavras, temas, abordagens, cores ou concorrentes que não devem aparecer." },
  { id: "datas", titulo: "Datas importantes", dica: "Sazonalidades do negócio, aniversário da empresa, feiras e campanhas recorrentes." },
  { id: "aprendizados", titulo: "Aprendizados", dica: "O que já foi testado e funcionou bem ou não funcionou com o público." },
];

export const IDS_SECOES_BRIEFING = SECOES_BRIEFING.map(s => s.id);
const MAPA_TITULOS = Object.fromEntries(SECOES_BRIEFING.map(s => [s.id, s.titulo]));

export function normalizarSecoes(entrada = {}) {
  const src = entrada && typeof entrada === "object" && !Array.isArray(entrada) ? entrada : {};
  const out = {};
  for (const id of IDS_SECOES_BRIEFING) {
    out[id] = String(src[id] ?? "").trim().slice(0, 6000);
  }
  return out;
}

export function calcularCompletudeBriefing(secoes = {}) {
  const norm = normalizarSecoes(secoes);
  const total = IDS_SECOES_BRIEFING.length;
  const preenchidas = IDS_SECOES_BRIEFING.filter(id => norm[id].length > 0).length;
  const percentual = Math.round((preenchidas / total) * 100);
  const status = preenchidas === 0 ? "vazia" : preenchidas === total ? "completa" : "parcial";
  return { preenchidas, total, percentual, status };
}

export function validarBriefingInput(body = {}) {
  const b = body && typeof body === "object" ? body : {};
  const clienteId = String(b.clienteId || "").trim().slice(0, 120);
  const clienteNome = String(b.clienteNome || "").trim().slice(0, 200);
  if (!clienteId) {
    return { ok: false, code: "dados_invalidos", campo: "clienteId", erro: "Selecione um cliente da carteira." };
  }
  const secoes = normalizarSecoes(b.secoes);
  const comp = calcularCompletudeBriefing(secoes);
  if (comp.preenchidas === 0) {
    return { ok: false, code: "dados_invalidos", campo: "secoes", erro: "Preencha pelo menos uma seção do briefing antes de salvar." };
  }
  const resumoAlteracao = String(b.resumoAlteracao || "").trim().slice(0, 300);
  return {
    ok: true,
    dados: {
      clienteId,
      clienteNome: clienteNome || clienteId,
      secoes,
      resumoAlteracao,
      completude: comp,
    },
  };
}

export function resumirAlteracoesSecoes(antes = {}, depois = {}) {
  const a = normalizarSecoes(antes);
  const d = normalizarSecoes(depois);
  const alteradas = IDS_SECOES_BRIEFING.filter(id => a[id] !== d[id]);
  if (!alteradas.length) return "Sem alterações de conteúdo";
  if (IDS_SECOES_BRIEFING.every(id => !a[id])) {
    return "Criação inicial da ficha";
  }
  return `Atualizou: ${alteradas.map(id => MAPA_TITULOS[id]).join(", ")}`.slice(0, 300);
}

export function normalizarSecoesIA(raw = {}) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  // Aceita eventuais variações de chave que a IA possa retornar
  const aliases = {
    tom_voz: ["tom_voz", "tomDeVoz", "tom_de_voz", "tom"],
    identidade_visual: ["identidade_visual", "identidadeVisual", "identidade"],
    o_que_evitar: ["o_que_evitar", "oQueEvitar", "evitar"],
    datas: ["datas", "datas_importantes", "datasImportantes"],
  };
  const base = {};
  for (const id of IDS_SECOES_BRIEFING) {
    let val = src[id];
    if (val == null && aliases[id]) {
      for (const k of aliases[id]) {
        if (src[k] != null) { val = src[k]; break; }
      }
    }
    base[id] = Array.isArray(val) ? val.filter(Boolean).join("\n") : String(val ?? "");
  }
  return normalizarSecoes(base);
}
