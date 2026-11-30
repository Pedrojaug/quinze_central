import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

function carregarBaseAgendaModular() {
  const codigo = fs.readFileSync(path.join(process.cwd(), "modulos", "agenda", "02-base.js"), "utf8");
  const noop = () => {};
  const ctx = vm.createContext({
    window: { QZ_SITE: true },
    document: { createElement: () => ({}), head: { appendChild: noop } },
    localStorage: { getItem: () => null, setItem: noop },
    QZ: {
      fmt: {
        esc: s => String(s ?? ""),
        br: iso => String(iso || "").split("-").reverse().join("/"),
        brHora: iso => String(iso || ""),
        somarDias: (iso) => iso,
        copiar: async () => true,
      },
      criarApi: () => async () => ({}),
    },
  });
  const wrapper = `(function(){\n${codigo}\nreturn { agState, AG_SLOT_MIN_PADRAO, AG_SLOT_MAX_PADRAO, agParseHora, agSlotBounds, agNormalizarFim, agUrlDe, agDetectarConflitosLocais, Date };\n})()`;
  const mod = vm.runInContext(wrapper, ctx, { filename: "modulos/agenda/02-base.js" });
  return {
    ...mod,
    agSlotBounds: (...args) => ({ ...mod.agSlotBounds(...args) }),
    agNormalizarFim: (...args) => ({ ...mod.agNormalizarFim(...args) }),
    dt: (...args) => new mod.Date(...args),
  };
}

const ag = carregarBaseAgendaModular();

test("modulos/agenda/02-base.js mantém janela 04h-23h e expande automaticamente para horários fora da janela", () => {
  assert.deepEqual(ag.agSlotBounds([]), {
    slotMinTime: "04:00:00",
    slotMaxTime: "23:00:00",
  });

  assert.deepEqual(
    ag.agSlotBounds([
      { inicio: "2026-11-25T04:45", fim: "2026-11-25T07:20" },
      { inicio: "2026-11-25T19:30", fim: "2026-11-25T22:45" },
    ]),
    { slotMinTime: "04:00:00", slotMaxTime: "23:00:00" }
  );

  assert.deepEqual(
    ag.agSlotBounds([
      { start: ag.dt(2026, 10, 25, 2, 30), end: ag.dt(2026, 10, 25, 5, 0) },
      { start: ag.dt(2026, 10, 25, 21, 0), end: ag.dt(2026, 10, 25, 23, 30) },
    ]),
    { slotMinTime: "02:00:00", slotMaxTime: "24:00:00" }
  );

  assert.deepEqual(
    ag.agSlotBounds([
      { allDay: true, start: ag.dt(2026, 10, 25, 0, 0), end: ag.dt(2026, 10, 26, 0, 0) },
    ]),
    { slotMinTime: "04:00:00", slotMaxTime: "23:00:00" }
  );

  assert.deepEqual(
    ag.agSlotBounds([
      { start: ag.dt(2026, 10, 25, 22, 0), end: ag.dt(2026, 10, 26, 0, 0) },
    ]),
    { slotMinTime: "04:00:00", slotMaxTime: "24:00:00" }
  );

  assert.deepEqual(
    ag.agSlotBounds([
      { start: ag.dt(2026, 10, 25, 22, 0), end: ag.dt(2026, 10, 26, 1, 30) },
    ]),
    { slotMinTime: "00:00:00", slotMaxTime: "24:00:00" }
  );
});

test("modulos/agenda/02-base.js normaliza fim no mesmo dia, faz clamp em 23:59 e detecta conflitos locais", () => {
  assert.deepEqual(
    ag.agNormalizarFim(ag.dt(2026, 10, 25, 4, 45), ag.dt(2026, 10, 25, 7, 20)),
    { fimHora: "07:20", fimIso: "2026-11-25T07:20" }
  );
  assert.deepEqual(
    ag.agNormalizarFim(ag.dt(2026, 10, 25, 23, 0), ag.dt(2026, 10, 26, 0, 0)),
    { fimHora: "23:59", fimIso: "2026-11-25T23:59" }
  );

  assert.equal(ag.agUrlDe("Sala: meet.google.com/abc-defg-hij."), "https://meet.google.com/abc-defg-hij");

  ag.agState.eventos = [
    {
      id: "ev-1",
      titulo: "Alinhamento",
      dataDia: "2026-12-06", // domingo
      horaInicio: "10:00",
      horaFim: "11:00",
      clienteNome: "Consult",
      participantes: [{ usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís" }],
    },
  ];
  const conf = ag.agDetectarConflitosLocais({
    dataDia: "2026-12-06",
    horaInicio: "10:30",
    horaFim: "11:30",
    participantes: [{ usuarioLogin: "lais@quinze.com", nomeExibicao: "Laís" }],
  });
  assert.equal(conf.length, 1);
  assert.equal(conf[0].evento.id, "ev-1");
});

test("modulos/agenda usa grade de 7 dias, visão Mês, scrollTime 08h, inputs livres e sem legado em src/", () => {
  assert.equal(fs.existsSync(path.join(process.cwd(), "src", "js", "06-agenda.js")), false, "legado src/js/06-agenda.js deve ser removido");

  const calSrc = fs.readFileSync(path.join(process.cwd(), "modulos", "agenda", "03-calendario.js"), "utf8");
  assert.doesNotMatch(calSrc, /hiddenDays/, "sábado e domingo devem aparecer na agenda");
  assert.doesNotMatch(calSrc, /\bbusinessHours\b/, "não deve renderizar blocos cinzas de businessHours");
  assert.match(calSrc, /firstDay:\s*0/, "semana deve começar no domingo e terminar no sábado");
  assert.match(calSrc, /dayGridMonth,timeGridWeek,timeGridDay,listWeek/);
  assert.match(calSrc, /scrollTime:\s*"08:00:00"/);

  const modalSrc = fs.readFileSync(path.join(process.cwd(), "modulos", "agenda", "05-modal.js"), "utf8");
  const ini = modalSrc.match(/<input\b[^>]*id="ag_ini"[^>]*>/i)?.[0] || "";
  const fim = modalSrc.match(/<input\b[^>]*id="ag_fim"[^>]*>/i)?.[0] || "";
  assert.ok(ini.includes('type="time"'));
  assert.ok(fim.includes('type="time"'));
  for (const attr of ['min="07:00"', 'max="21:00"', 'step="900"']) {
    assert.equal(ini.includes(attr), false, `ag_ini não deve conter ${attr}`);
    assert.equal(fim.includes(attr), false, `ag_fim não deve conter ${attr}`);
  }

  const appHtml = fs.readFileSync(path.join(process.cwd(), "src", "app.html"), "utf8");
  assert.doesNotMatch(appHtml, /id="tab-agenda"/);
  assert.doesNotMatch(appHtml, /id="dlgAg"/);
  assert.doesNotMatch(appHtml, /id="dlgFeeds"/);
});
