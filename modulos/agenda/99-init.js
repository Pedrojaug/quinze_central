// Ponto de entrada do módulo Agenda sob demanda (QZ.modulo).
let agInitP = null;

function agGarantirBase(ctx) {
  agState.ctx = ctx;
  if (agState.base) return Promise.resolve(agState.base);
  if (!agInitP) {
    ctx.el.innerHTML = QZ.ui.carregando("Carregando a agenda…");
    agInitP = agApi("inicio")
      .then(base => {
        agState.base = base;
        agRenderEstrutura();
        return base;
      })
      .catch(err => {
        agInitP = null;
        ctx.el.innerHTML = QZ.ui.erroBox(err.message || "Não foi possível carregar a Agenda.");
        throw err;
      });
  }
  return agInitP;
}

QZ.modulo({
  id: "agenda",
  async iniciar(ctx) {
    try {
      await agGarantirBase(ctx);
      if (!ctx.el.hidden) await agGarantirCalendario();
    } catch {}
  },
  async aoMostrar(ctx) {
    try {
      await agGarantirBase(ctx);
      await agGarantirCalendario();
      if (agState.cal && agState.cal.view) {
        const de = agIsoLocal(agState.cal.view.activeStart);
        const ate = agIsoLocal(agState.cal.view.activeEnd);
        agCarregarEventos(de, ate, { forcar: true });
      }
    } catch {}
  },
});
