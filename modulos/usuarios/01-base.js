  // ======================================================================
  // MÓDULO USUÁRIOS E PERMISSÕES — BASE, ESTADO E HELPERS
  // ======================================================================
  const S = {
    ctx: null,
    el: null,
    carregado: false,
    carregando: false,
    erro: "",
    subAba: "lista", // "lista" | "perfis"
    busca: "",
    filtroPerfil: "",
    filtroStatus: "ativos", // "todos" | "ativos" | "bloqueados"
    users: [],
    pessoas: [],
    perfis: {},
    perfisEditaveis: ["coordenador", "atendimento", "social", "diretor_arte"],
    funcoes: {},
    funcoesPadrao: {},
    overridesPerfis: {},
    escolhas: [],
    modulos: [],
    areas: [],
    senhaMinima: 6,
    drawer: null, // null | { modo: "novo"|"editar", login, aba: "dados"|"permissoes", form, originalSig, senhaAberta, senhaNova, delArm, salvando, erro }
    matrizDraft: null, // { coordenador: [...], atendimento: [...], social: [...], diretor_arte: [...] }
    matrizSalvando: false,
  };

  const PERFIL_DESC = {
    mestre: "Acesso total à Central Quinze, incluindo Administrativo, Financeiro e configurações críticas.",
    gestao: "Acesso total a todos os módulos, incluindo Administrativo, Financeiro e gestão de usuários.",
    coordenador: "Coordenação operacional: produção, aprovação interna de peças, agenda, tarefas e acompanhamento.",
    atendimento: "Relacionamento e carteira de clientes: atendimento, onboarding, propostas, agenda, tarefas e peças.",
    social: "Social media: clientes, briefings, agenda, tarefas, Kanban, peças, NPS e reclamações.",
    diretor_arte: "Direção de arte e criação: Kanban, agenda, Meu to-do, peças e leitura de briefings.",
    personalizado: "Sem cargo fixo: você escolhe manualmente cada aba liberada (exceto Administrativo e Financeiro).",
  };

  function esc(v) {
    return window.QZ?.fmt?.esc
      ? window.QZ.fmt.esc(v)
      : String(v ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function normTexto(v) {
    return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function normLogin(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s || s.includes("@")) return s;
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".").replace(/[^a-z0-9._-]/g, "").replace(/^[^a-z0-9]+/, "").slice(0, 40);
  }

  function ehEmailQuinze(v) {
    return /@quinzecomunicacao\.com(\.br)?$/i.test(String(v || "").trim());
  }

  function fmtDataHora(t) {
    if (!t) return "Nunca entrou";
    try {
      return new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch {
      return "—";
    }
  }

  function avatarHtml(u, tam = "md") {
    const nome = u?.nome || u?.login || "?";
    const av = u?.avatar;
    if (av && /^data:image\//.test(av)) {
      return `<div class="usrm-av usrm-av-${tam}"><img src="${esc(av)}" alt="${esc(nome)}"></div>`;
    }
    const pair = window.QZ_userColorPair ? window.QZ_userColorPair(u?.login || nome) : ["#0660FF", "#0049CC"];
    const ini = window.QZ_userInitials ? window.QZ_userInitials(u?.nome, u?.login) : String(nome).slice(0, 2).toUpperCase();
    return `<div class="usrm-av usrm-av-${tam}" style="background:linear-gradient(135deg,${pair[0]} 0%,${pair[1]} 100%)">${esc(ini)}</div>`;
  }

  function perfilLabel(funcao) {
    return S.perfis[funcao] || funcao || "—";
  }

  function perfilTagClasse(funcao) {
    if (funcao === "mestre") return "mestre";
    if (funcao === "gestao") return "gestao";
    if (funcao === "coordenador") return "coord";
    if (funcao === "atendimento") return "atend";
    if (funcao === "social") return "social";
    if (funcao === "diretor_arte") return "da";
    return "custom";
  }

  function agruparEscolhas() {
    const modById = new Map((S.modulos || []).map(m => [m.id, m]));
    const areaById = new Map((S.areas || []).map(a => [a.id, a]));
    const grupos = new Map();
    for (const id of S.escolhas || []) {
      const m = modById.get(id);
      const aDireta = areaById.get(id);
      const areaId = aDireta ? aDireta.id : (m ? m.modulo : "outros");
      const areaObj = areaById.get(areaId);
      const areaNome = areaObj ? areaObj.nome.replace(/^\d+\s*/, "") : areaId;
      const areaOrdem = areaObj ? areaObj.ordem : 999;
      if (!grupos.has(areaId)) {
        grupos.set(areaId, { id: areaId, nome: areaNome, ordem: areaOrdem, itens: [] });
      }
      grupos.get(areaId).itens.push({
        id,
        nome: m ? m.nome : (aDireta ? aDireta.nome.replace(/^\d+\s*/, "") : id),
        ordem: m ? m.ordem : 0,
      });
    }
    const lista = [...grupos.values()].sort((a, b) => a.ordem - b.ordem);
    lista.forEach(g => g.itens.sort((a, b) => a.ordem - b.ordem));
    return lista;
  }

  function contarExcecoesUsuario(u) {
    if (!u || !S.perfisEditaveis.includes(u.funcao)) return { extras: 0, bloqueadas: 0, total: 0 };
    const extras = Array.isArray(u.abasExtras) ? u.abasExtras.length : 0;
    const bloqueadas = Array.isArray(u.abasBloqueadas) ? u.abasBloqueadas.length : 0;
    return { extras, bloqueadas, total: extras + bloqueadas };
  }

  function listasIguais(a, b) {
    const sa = [...new Set(a || [])].sort();
    const sb = [...new Set(b || [])].sort();
    if (sa.length !== sb.length) return false;
    return sa.every((v, i) => v === sb[i]);
  }

  function perfilFoiAlteradoDoPadrao(perfil, mapa = S.funcoes) {
    if (!S.perfisEditaveis.includes(perfil)) return false;
    return !listasIguais(mapa?.[perfil] || [], S.funcoesPadrao?.[perfil] || []);
  }

  function inicializarMatrizDraft() {
    const draft = {};
    for (const p of S.perfisEditaveis) {
      draft[p] = [...(S.funcoes[p] || [])];
    }
    S.matrizDraft = draft;
  }

  function matrizTemMudancas() {
    if (!S.matrizDraft) return false;
    return S.perfisEditaveis.some(p => !listasIguais(S.matrizDraft[p] || [], S.funcoes[p] || []));
  }

  async function usrApi(method, body, q) {
    const r = await fetch("/api/users" + (q || ""), {
      method,
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível salvar. Tente novamente.");
    return j;
  }

  async function carregarDadosUsuarios({ silencioso = false } = {}) {
    if (!silencioso) {
      S.carregando = true;
      S.erro = "";
      renderModuloUsuarios();
    }
    try {
      const j = await usrApi("GET");
      S.users = j.users || [];
      S.pessoas = j.pessoas || [];
      S.perfis = j.perfis || {};
      S.perfisEditaveis = Array.isArray(j.perfisEditaveis) && j.perfisEditaveis.length
        ? j.perfisEditaveis
        : ["coordenador", "atendimento", "social", "diretor_arte"];
      S.funcoes = j.funcoes || {};
      S.funcoesPadrao = j.funcoesPadrao || {};
      S.overridesPerfis = j.overridesPerfis || {};
      S.escolhas = j.escolhas || [];
      S.modulos = j.modulos || [];
      S.areas = j.areas || [];
      S.senhaMinima = j.senhaMinima || 6;
      S.carregado = true;
      S.erro = "";
      inicializarMatrizDraft();
      window.dispatchEvent(new CustomEvent("qz:usuarios-atualizados", {
        detail: { users: S.users, pessoas: S.pessoas, perfis: S.perfis },
      }));
    } catch (e) {
      S.erro = e.message || "Não foi possível carregar os usuários.";
    } finally {
      S.carregando = false;
      renderModuloUsuarios();
    }
  }
