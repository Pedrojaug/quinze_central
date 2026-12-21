// Registro das abas do módulo tarefas (Meu to-do e Relatório das 20h).
const MONTAR = { tarefas: minhas, relatorio20h: relatorio };
Object.entries(MONTAR).forEach(([id, montar]) => {
  let recarregar = null;
  QZ.modulo({
    id,
    iniciar(ctx) {
      if (!ctx.el) return;
      recarregar = montar(ctx);
      if (!ctx.el.hidden) recarregar();
    },
    aoMostrar() {
      if (recarregar) recarregar();
    },
  });
});
