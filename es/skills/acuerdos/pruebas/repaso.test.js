// Qué detiene un acuerdo, el repaso de la junta, el cambio de responsable y las respuestas al recordatorio.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../motor/acuerdos.js';

const HOY = '2026-12-22';      // martes
const d = (n) => L.sumaDias(HOY, n);
const personas = [{ id: 'ana', nombre: 'Ana Ruiz Lara', area: 'Ventas' }, { id: 'beto', nombre: 'Beto Sosa Díaz', area: 'Compras' }, { id: 'caro', nombre: 'Carolina Paz Gil', area: 'Dirección' }];
const juntas = [-14, -7, 0].map((n) => ({ id: `j${n}`, serie: 'Comité', fecha: d(n), asistentes: ['ana', 'beto'], faltaron: [], cerrada: n < 0 }));
let serial = 0;
const ac = (x) => ({ id: `a${(serial += 1)}`, texto: 'Algo.', responsable: 'ana', fecha: d(10), junta: 'j-14', creado: d(-60), cambios: [], cumplido: null, cancelado: null, ...x });
const con = (...acuerdos) => ({ juntas, personas, acuerdos });
const uno = (x, hoy = HOY) => L.acuerdosAl(con(ac(x)), hoy)[0];
const id = (v) => v.map((a) => a.id);
const equipo = (...x) => L.porPersona(con(...x), HOY).equipo;

// ───────────── A tiempo ─────────────

test('a tiempo es cumplirlo a más tardar en la fecha que se acordó primero, se haya movido o no', () => {
  assert.equal(uno({ fecha: d(-10), cambios: [{ dia: d(-20), fecha: d(-3) }], cumplido: { dia: d(-12) } }).a_tiempo, true);      // se movió, pero se hizo antes de la original
  assert.equal(uno({ fecha: d(-10), cambios: [{ dia: d(-20), fecha: d(-3) }], cumplido: { dia: d(-9) } }).a_tiempo, false);
  assert.equal(uno({ fecha: d(5), cambios: [{ dia: d(-20), fecha: d(-3) }], cumplido: { dia: d(-2) } }).a_tiempo, true);         // se adelantó y se hizo antes de la original
  assert.equal(uno({ fecha: d(-10), cumplido: { dia: d(-10) } }).a_tiempo, true);
});

test('lo cancelado no cuenta, y lo que se canceló ya vencido se dice aparte', () => {
  const tarde = ac({ id: 'tarde', fecha: d(-12), cancelado: { dia: d(-3), motivo: 'Ya no hace falta' } }), antes = ac({ fecha: d(-12), cancelado: { dia: d(-12), motivo: 'Ya no hace falta' } });
  const e = equipo(tarde, antes, ac({ fecha: d(-9), cumplido: { dia: d(-9) } }));
  assert.deepEqual([e.a_tiempo, e.vencieron, e.cancelados_vencidos.valor, e.cancelados_vencidos.acuerdos], [1, 1, 1, ['tarde']]);
});

test('el atraso se queda con quien lo tenía en la fecha original, aunque hoy lo lleve otra persona', () => {
  const datos = con(ac({ id: 'x', fecha: d(-10), traspasos: [{ dia: d(-5), responsable: 'beto' }], cumplido: { dia: d(-1) } }), ac({ id: 'y', fecha: d(-10), traspasos: [{ dia: d(-15), responsable: 'beto' }], cumplido: { dia: d(-11) } }));
  const p = Object.fromEntries(L.porPersona(datos, HOY).personas.map((r) => [r.persona.id, [r.cumplimiento.a_tiempo, r.cumplimiento.vencieron]]));
  assert.deepEqual(p, { ana: [0, 1], beto: [1, 1] });
});

test('la serie por semana suma lo mismo que el cumplimiento', () => {
  const e = equipo(ac({ fecha: d(-1), cumplido: { dia: d(-1) } }), ac({ fecha: d(-7) }), ac({ fecha: d(-8), cumplido: { dia: d(-2) } }), ac({ fecha: d(-56), cumplido: { dia: d(-60) } }), ac({ fecha: d(-57) }));
  assert.equal(e.por_semana.length, 8);
  assert.deepEqual([e.por_semana[7], e.por_semana[6], e.por_semana[0]].map((s) => [s.desde, s.hasta, s.vencieron, s.a_tiempo]), [[d(-7), d(-1), 2, 1], [d(-14), d(-8), 1, 0], [d(-56), d(-50), 1, 1]]);
  assert.deepEqual([e.por_semana.reduce((s, x) => s + x.vencieron, 0), e.por_semana.reduce((s, x) => s + x.a_tiempo, 0)], [e.vencieron, e.a_tiempo]);
});

test('los que vencieron y no se cumplen se separan en atrasados y con otra fecha, y dice los atrasados que quedan fuera de las ocho semanas', () => {
  const otra = [{ dia: d(-6), fecha: d(5) }], s = L.siguenSinCumplirse(L.porPersona(con(ac({ id: 'tarde', fecha: d(-7) }), ac({ id: 'movido', fecha: d(-7), cambios: otra }), ac({ id: 'viejo', fecha: d(-57) }), ac({ id: 'viejo_movido', fecha: d(-57), cambios: otra }), ac({ id: 'luego', fecha: d(3) }), ac({ id: 'hecho', fecha: d(-7), cumplido: { dia: d(-2) } })), HOY));
  assert.deepEqual([s.valor, ...s.de.map((x) => x.acuerdos), s.fuera.acuerdos], [2, ['tarde'], ['movido'], ['viejo']]);
});

// ───────────── Qué lo detiene ─────────────

test('lo último que se dijo manda: qué lo detiene, desde cuándo y quién lo destraba', () => {
  const a = ac({ id: 'x', fecha: d(-5), avances: [{ dia: d(-14), que: 'informacion', texto: 'Falta la cotización.' }, { dia: d(-7), que: 'decision', de: 'caro', texto: 'Falta que Carolina autorice.' }] });
  const v = L.acuerdosAl(con(a), HOY)[0];
  assert.deepEqual([v.detiene.que, v.detiene.de.id, v.detiene.dia, v.detiene.desde, v.detiene.frase], ['decision', 'caro', d(-7), d(-7), 'Espera una decisión de Carolina']);
  assert.equal(v.ultimo_avance.texto, 'Falta que Carolina autorice.');
  assert.equal(L.acuerdosAl(con(a), d(-8))[0].detiene.que, 'informacion');
  const libre = L.avanza(a, HOY, { que: null, texto: 'Ya autorizó.' }).acuerdo, w = L.acuerdosAl(con(libre), HOY)[0];
  assert.deepEqual([w.detiene, w.ultimo_avance.texto], [null, 'Ya autorizó.']);
});

test('un acuerdo cumplido o cancelado ya no está detenido', () => {
  const avances = [{ dia: d(-7), que: 'tiempo', texto: 'No dio tiempo.' }];
  assert.equal(uno({ avances, cumplido: { dia: d(-1) } }).detiene, null);
  assert.equal(uno({ avances, cancelado: { dia: d(-1), motivo: 'x' } }).detiene, null);
});

test('sigue pendiente: guarda lo que se dijo y no mueve la fecha', () => {
  const a = ac({ fecha: d(-3) }), b = L.avanza(a, HOY, { que: 'persona', de: 'beto', texto: 'Falta el flete.' }).acuerdo, v = L.acuerdosAl(con(b), HOY)[0];
  assert.deepEqual([v.fecha, v.movido, v.atrasado, v.detiene.frase], [d(-3), 0, true, 'Depende de Beto']);
  assert.equal(L.avanza(a, HOY, { texto: 'Va bien.' }).acuerdo.avances[0].que, null);
  assert.equal(a.avances, undefined);
});

test('lo que espera una decisión sale por persona que decide, del que lleva más tiempo esperando al más reciente', () => {
  const pide = (x, de, dia) => ac({ id: x, avances: [{ dia: d(dia), que: 'decision', de, texto: `Pide ${x}.` }] });
  const j = L.juntaDeHoy(con(pide('a', 'caro', -7), pide('b', 'caro', -14), pide('c', 'beto', -7), pide('d', null, -7), ac({})), HOY);
  assert.deepEqual(j.esperan_decision.por_persona.map((g) => [g.de?.id ?? null, id(g.acuerdos)]), [['caro', ['b', 'a']], ['beto', ['c']], [null, ['d']]]);
  assert.equal(j.esperan_decision.total, 4);
});

// ───────────── Mover y pasar a otra persona ─────────────

test('a la tercera fecha nueva hay que decir qué lo detiene', () => {
  const una = ac({ fecha: d(-20), cambios: [{ dia: d(-20), fecha: d(-10) }] }), dos = ac({ fecha: d(-20), cambios: [{ dia: d(-20), fecha: d(-10) }, { dia: d(-10), fecha: d(5) }] });
  assert.equal(L.mueve(una, HOY, d(5)).error, null);                    // la segunda se mueve sin preguntar
  const r = L.mueve(dos, HOY, d(12));
  assert.equal(r.pide, 'motivo');
  assert.match(r.error, /Con esta fecha van tres cambios\. Escoge qué lo ha detenido/);
  const v = L.acuerdosAl(con(L.mueve(dos, HOY, d(12), { que: 'decision', de: 'caro', texto: 'Falta autorizar el precio.' }).acuerdo), HOY)[0];
  assert.deepEqual([v.movido, v.fecha, v.detiene.frase], [3, d(12), 'Espera una decisión de Carolina']);
  assert.equal(L.mueve(dos, HOY, d(2)).error, null);                    // adelantarla no pide motivo
  // si desde el último cambio alguien ya dijo qué pasa, no se vuelve a preguntar
  const dicho = L.avanza(dos, d(-7), { que: null, texto: 'Ya autorizó. Falta la cuenta.' }).acuerdo;
  assert.deepEqual([L.fechasNuevas(dicho, HOY), L.mueve(dicho, HOY, d(12)).error], [{ van: 2, con_esta: 3, decide: true, pide: false }, null]);
});

test('recortarlo al primer paso guarda cómo decía antes, y la minuta que ya pasó no cambia', () => {
  const a = ac({ id: 'x', texto: 'Subir el precio.', creado: d(-14), fecha: d(-3) }), b = L.reescribe(a, HOY, 'Traer la lista nueva.').acuerdo, datos = con(b);
  assert.deepEqual([L.acuerdosAl(datos, HOY)[0].texto, L.acuerdosAl(datos, d(-1))[0].texto], ['Traer la lista nueva.', 'Subir el precio.']);
  assert.match(L.minuta(datos, HOY, { junta: 'j-7' }).texto, /Subir el precio\./);
  assert.match(L.fichaDeAcuerdo(datos, 'x', HOY).historia.map((h) => h.texto).join(' '), /Se cambió la redacción\. Antes decía: «Subir el precio\.»/);
  assert.match(L.reescribe(a, HOY, ' ').error, /Escribe qué se va a hacer/);
});

test('dos cambios de fecha el mismo día cuentan como uno', () => {
  const a = L.mueve(ac({ fecha: d(-1) }), HOY, d(5)).acuerdo, b = L.mueve(a, HOY, d(8)).acuerdo, v = L.acuerdosAl(con(b), HOY)[0];
  assert.deepEqual([v.movido, v.movimientos.map((m) => [m.de, m.a])], [1, [[d(-1), d(8)]]]);
  assert.equal(L.acuerdosAl(con(L.mueve(b, HOY, d(-1 + 1)).acuerdo), HOY)[0].movido, 1);
});

test('pasarlo a otra persona deja rastro, no cambia la fecha y lo ve quien lo trae hoy', () => {
  const a = ac({ id: 'x', fecha: d(-2) }), b = L.traspasa(a, HOY, 'beto', { texto: 'Ana sale de vacaciones.' }).acuerdo, datos = con(b), v = L.acuerdosAl(datos, HOY)[0];
  assert.deepEqual([v.responsable.id, v.fecha, v.traspasos.map((t) => [t.dia, t.de.id, t.a.id])], ['beto', d(-2), [[HOY, 'ana', 'beto']]]);
  assert.equal(L.acuerdosAl(datos, d(-1))[0].responsable.id, 'ana');
  assert.match(L.recordatorio(datos, 'beto', HOY).texto, /Algo\./);
  assert.equal(L.recordatorio(datos, 'ana', HOY).texto, null);
  assert.match(L.fichaDeAcuerdo(datos, 'x', HOY).historia.map((h) => h.texto).join(' '), /Pasó de Ana Ruiz Lara a Beto Sosa Díaz\. Ana sale de vacaciones\./);
  assert.match(L.traspasa(a, HOY, 'ana').error, /ya lo trae/i);
  assert.match(L.traspasa(a, HOY, null).error, /Escoge a la persona/);
});

// ───────────── El repaso ─────────────

test('el repaso trae lo atrasado, lo que vence antes de la próxima junta y lo que espera una decisión, persona por persona', () => {
  const datos = con(
    ac({ id: 'beto1', responsable: 'beto', fecha: d(-3) }), ac({ id: 'ana_vence', fecha: d(6) }), ac({ id: 'ana_viejo', fecha: d(-20) }), ac({ id: 'ana_atrasado', fecha: d(-1) }),
    ac({ id: 'ana_lejos', fecha: d(7) }), ac({ id: 'caro_decide', responsable: 'caro', fecha: d(30), avances: [{ dia: d(-7), que: 'decision', de: 'ana', texto: 'x' }] }),
    ac({ id: 'incompleto', responsable: null, fecha: null }), ac({ id: 'listo', cumplido: { dia: d(-2) } }));
  const r = L.repaso(datos, HOY);
  assert.deepEqual(r.por_persona.map((g) => [g.responsable?.id ?? null, id(g.acuerdos)]), [['ana', ['ana_viejo', 'ana_atrasado', 'ana_vence']], ['beto', ['beto1']], ['caro', ['caro_decide']], [null, ['incompleto']]]);
  assert.deepEqual([r.total, r.vistos, r.faltan], [6, 0, 6]);
  assert.equal(r.despues, 1);
});

test('lo que se contesta hoy no se sale del repaso: queda como visto con su respuesta', () => {
  const base = ['a', 'b', 'c', 'd', 'e', 'f'].map((x, i) => ac({ id: x, fecha: d(-9 + i) }));
  const hechos = [L.cumple(base[0], HOY), L.avanza(base[1], HOY, { que: 'tiempo', texto: '' }), L.mueve(base[2], HOY, d(4)), L.cancela(base[3], HOY, 'Ya no'), L.traspasa(base[4], HOY, 'beto')].map((x) => x.acuerdo);
  const r = L.repaso(con(...hechos, base[5]), HOY);
  assert.deepEqual(r.lista.map((x) => [x.acuerdo.id, x.respuesta]), [['a', 'cumplido'], ['b', 'sigue'], ['c', 'fecha'], ['d', 'cancelado'], ['e', 'traspaso'], ['f', null]]);
  assert.deepEqual([r.vistos, r.faltan, r.siguiente], [5, 1, 'f']);
  assert.equal(r.frase, 'Van 5 de 6. 1 se cumplió, 1 cambió de fecha, 1 sigue pendiente, 1 ya no va y 1 pasó a otra persona.');
  assert.deepEqual(r.resumen.map((x) => [x.clave, x.valor]), [['cumplido', 1], ['fecha', 1], ['sigue', 1], ['cancelado', 1], ['traspaso', 1]]);
});

test('sin nada que repasar lo dice', () => assert.equal(L.repaso(con(ac({ fecha: d(20) })), HOY).frase, 'No hay nada que repasar hoy.'));

// ───────────── Por semana de vencimiento ─────────────

test('los abiertos por semana de vencimiento: lo viejo junto, y la suma da todos', () => {
  const datos = con(ac({ fecha: d(-90) }), ac({ fecha: d(-22) }), ac({ fecha: d(-21) }), ac({ fecha: d(-1) }), ac({ fecha: d(0) }), ac({ fecha: d(6) }), ac({ fecha: d(7) }), ac({ fecha: d(60) }), ac({ cumplido: { dia: d(-1) } }));
  const c = L.porSemana(datos, HOY, { atras: 3, adelante: 3 });
  assert.deepEqual(c.map((x) => [x.clave, x.acuerdos.length]), [['antes', 2], ['s-3', 1], ['s-2', 0], ['s-1', 1], ['s0', 2], ['s1', 1], ['s2', 0], ['despues', 1]]);
  assert.equal(c.reduce((s, x) => s + x.acuerdos.length, 0), L.juntaDeHoy(datos, HOY).cifras.sin_cumplir.valor);
  assert.deepEqual([c[4].desde, c[4].hasta], [d(0), d(6)]);
});

// ───────────── Fechas dichas con palabras ─────────────

test('lee la fecha como la dice la gente y, si no la hay, no inventa', () => {
  const f = (t) => L.fechaDicha(t, HOY, { proxima: d(7) })?.fecha ?? null;      // hoy es martes 22 de diciembre
  const casos = [['Ana llama al banco el viernes', d(3)], ['para el próximo lunes', d(6)], ['el martes', d(7)], ['mañana', d(1)], ['pasado mañana', d(2)], ['hoy mismo', d(0)], ['en dos semanas', d(14)], ['en 10 días', d(10)], ['en quince días', d(14)], ['para la próxima junta', d(7)],
    ['esta semana', d(3)], ['a más tardar el 8 de enero', '2027-01-08'], ['para el 30/12', d(8)], ['a fin de mes', d(9)], ['la próxima semana', d(10)], ['el viernes 1 de enero', '2027-01-01'], ['antes del 5 de enero', '2027-01-05']];
  for (const [t, bien] of casos) assert.equal(f(t), bien, t);
  for (const t of ['revisar la bodega', 'debe 655 mil', 'como dijo ayer Ana', 'la junta del 3 de diciembre', 'todos los viernes', 'dos camiones por semana', 'subió 5 de 8']) assert.equal(f(t), null, t);
  assert.equal(L.fechaDicha('Va el viernes, dice', HOY).dice, 'el viernes');
});

test('un acuerdo a mano en un renglón: reconoce a la persona y la fecha, y deja vacío lo que no está', () => {
  const p = L.renglonesDeNotas('- Ana llama al banco el viernes\n- Revisar la bodega', personas, HOY, { proxima: d(7) });
  assert.deepEqual(p.map((x) => [x.responsable, x.fecha, x.fecha_dice]), [['ana', d(3), 'el viernes'], [null, null, null]]);
  assert.ok(p.every((x) => x.estado === 'por_revisar'));
});

// ───────────── La respuesta al recordatorio ─────────────

test('el recordatorio va numerado y la respuesta se lee por número', () => {
  const datos = con(ac({ id: 'x', texto: 'Uno', fecha: d(-9) }), ac({ id: 'y', texto: 'Dos', fecha: d(-5) }), ac({ id: 'z', texto: 'Tres', fecha: d(2) }), ac({ id: 'w', texto: 'Cuatro', fecha: d(20) }));
  const r = L.recordatorio(datos, 'ana', HOY);
  assert.deepEqual(id(r.numerados), ['x', 'y', 'z', 'w']);
  assert.match(r.texto, /1\. Uno\.[\s\S]*2\. Dos\.[\s\S]*3\. Tres\.[\s\S]*4\. Cuatro\./);
  const lee = (t) => L.leeRespuesta(t, r.numerados, HOY, { proxima: d(7) }).respuestas.map((x) => [x.acuerdo.id, x.que, x.fecha]);
  assert.deepEqual(lee('1 listo, 2 para el viernes, 3 necesito que Beto me autorice'), [['x', 'cumplido', null], ['y', 'fecha', d(3)], ['z', 'sigue', null]]);
  assert.deepEqual(lee('1. Ya quedó\n2) no me ha dado tiempo\n4: sigue igual'), [['x', 'cumplido', null], ['y', 'sigue', null], ['w', 'sigue', null]]);
  assert.deepEqual(lee('el 1 ya está, el 3 lo dejo para el 30 de diciembre'), [['x', 'cumplido', null], ['z', 'fecha', d(8)]]);
  assert.deepEqual(lee('1 todavía no está listo'), [['x', 'sigue', null]]);      // «no está listo» no es «listo»
  const s = L.leeRespuesta('1 listo, 9 listo', r.numerados, HOY);
  assert.deepEqual([s.respuestas.length, s.sin_leer], [1, ['9 listo']]);
  assert.deepEqual(L.leeRespuesta('Va, gracias', r.numerados, HOY), { respuestas: [], sin_leer: ['Va, gracias'], sin_respuesta: [1, 2, 3, 4] });
});

test('la respuesta se entiende como la gente la escribe, y se dice qué número faltó', () => {
  const datos = con(...['x', 'y', 'z', 'w'].map((x, i) => ac({ id: x, texto: `Pendiente ${x}`, fecha: d(-9 + i) }))), n = L.recordatorio(datos, 'ana', HOY).numerados;
  const lee = (t) => { const s = L.leeRespuesta(t, n, HOY, { proxima: d(7) }); return [s.respuestas.map((x) => [x.numero, x.que, x.fecha]), s.sin_respuesta]; };
  assert.deepEqual(lee('1 y 2 listos, 3 el 30 de diciembre'), [[[1, 'cumplido', null], [2, 'cumplido', null], [3, 'fecha', d(8)]], [4]]);
  assert.deepEqual(lee('1, 2 y 3 listos'), [[[1, 'cumplido', null], [2, 'cumplido', null], [3, 'cumplido', null]], [4]]);
  assert.deepEqual(lee('3 cancelado, 4 lo entrego el 28'), [[[3, 'cancelado', null], [4, 'fecha', d(6)]], [1, 2]]);
  const uno = L.recordatorio(con(ac({ id: 'x', fecha: d(-3) })), 'ana', HOY); assert.equal(uno.ejemplo, 'listo');
  assert.deepEqual(L.leeRespuesta('listo', uno.numerados, HOY).respuestas.map((x) => x.que), ['cumplido']);      // con uno solo no hace falta el número
});

test('si pide una decisión o depende de alguien, la respuesta lo trae puesto', () => {
  const datos = con(ac({ id: 'x', texto: 'Uno', fecha: d(-9) }), ac({ id: 'y', texto: 'Dos', fecha: d(-5) })), r = L.recordatorio(datos, 'ana', HOY);
  const [a, b] = L.leeRespuesta('1 falta que Carolina autorice, 2 estoy esperando a Beto', r.numerados, HOY, { personas }).respuestas;
  assert.deepEqual([a.detiene.que, a.detiene.de, a.detiene.texto], ['decision', 'caro', 'Falta que Carolina autorice.']);
  assert.deepEqual([b.detiene.que, b.detiene.de], ['persona', 'beto']);
});

// ───────────── Junta nueva: lo que ya existe ─────────────

test('de las notas también sale que algo ya se hizo o se cancela', () => {
  const datos = con(ac({ id: 'v', texto: 'Cotizar tarimas.' }), ac({ id: 'w', texto: 'Abrir los domingos.' }));
  const p = [{ id: '1', tipo: 'cumplido', acuerdo: 'v', estado: 'confirmada' }, { id: '2', tipo: 'cancelacion', acuerdo: 'w', motivo: 'No llegó nadie.', estado: 'confirmada' }, { id: '3', tipo: 'cancelacion', acuerdo: 'v', estado: 'confirmada' }, { id: '4', tipo: 'cumplido', acuerdo: 'zzz' }];
  const r = L.revisaPropuestas(datos, p, HOY);
  assert.deepEqual(r.propuestas.map((x) => [x.texto, x.se_puede_confirmar, x.falta.map((f) => f.dato), x.avisos.map((a) => a.clase)]),
    [['Cotizar tarimas.', true, [], []], ['Abrir los domingos.', true, [], []], ['Cotizar tarimas.', false, ['motivo'], []], ['', false, [], ['cambio_perdido']]]);
  assert.equal(r.frase, '2 cumplidos y 2 cancelaciones. A 1 le falta el motivo.');
  const g = L.guardaPropuestas(datos, p, 'j0', HOY), v = Object.fromEntries(L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY).map((a) => [a.id, a]));
  assert.deepEqual([v.v.estado, v.w.estado, v.w.cancelado.motivo, g.sin_guardar], ['cumplido', 'cancelado', 'No llegó nadie.', ['3', '4']]);
});

// ───────────── La minuta ─────────────

test('la minuta que ya se mandó se queda como salió, y avisa si algo se corrigió después', () => {
  const datos = con(ac({ id: 'x', texto: 'Cotizar tarimas.', junta: 'j-7', creado: d(-7) })), antes = L.minuta(datos, HOY);
  assert.deepEqual([antes.mandada, antes.corregida], [null, false]);
  const j2 = juntas.map((j) => (j.id === 'j-7' ? { ...j, mandada: { dia: d(-7), texto: antes.texto } } : j));
  assert.equal(L.minuta({ ...datos, juntas: j2 }, HOY).corregida, false);
  const m = L.minuta({ ...datos, juntas: j2, acuerdos: [{ ...datos.acuerdos[0], texto: 'Cotizar cajas.' }] }, HOY);
  assert.deepEqual([m.corregida, m.mandada.texto === antes.texto], [true, true]);
});

test('en la minuta, lo pendiente dice qué lo detiene', () => {
  const m = L.minuta(con(ac({ id: 'x', texto: 'Cotizar tarimas.', fecha: d(-9), avances: [{ dia: d(-7), que: 'decision', de: 'caro', texto: 'Falta que Carolina autorice.' }] })), HOY);
  assert.match(m.texto, /Atrasados \(1\)\n- Cotizar tarimas\. Ana Ruiz Lara\. Era para el dom 13 dic\. Espera una decisión de Carolina\. Falta que Carolina autorice\./);
});

test('la ficha cuenta lo que se dijo en cada junta', () => {
  const datos = con(ac({ id: 'x', creado: d(-14), avances: [{ dia: d(-7), que: 'decision', de: 'caro', texto: 'Falta que Carolina autorice.' }] }));
  assert.deepEqual(L.fichaDeAcuerdo(datos, 'x', HOY).historia.map((h) => [h.dia, h.clave, h.texto]), [[d(-14), 'nace', 'Se acordó en la junta, para el vie 1 ene.'], [d(-7), 'avance', 'Falta que Carolina autorice.']]);
});

test('lo que se decide sin dejar tarea va en la minuta y en ninguna cuenta', () => {
  const p = [{ id: 'q', tipo: 'decision', texto: 'Este año hay $10 millones para proyectos.', estado: 'confirmada' }], r = L.revisaPropuestas(con(), p, HOY);
  assert.deepEqual([r.frase, r.propuestas[0].falta, r.lista_para_cerrar], ['1 decisión.', [], true]);
  const g = L.guardaPropuestas(con(), p, 'j0', HOY), datos = { ...con(), juntas: juntas.map((j) => (j.id === 'j0' ? { ...j, decisiones: g.decisiones } : j)) };
  assert.equal(g.acuerdos.length, 0);
  const m = L.minuta(datos, HOY, { junta: 'j0' });
  assert.match(m.texto, /Se decidió \(1\)\n- Este año hay \$10 millones para proyectos\./);
  assert.match(m.texto_grupo, /Se decidió:\n- Este año/);
  assert.equal(L.juntaDeHoy(datos, HOY).cifras.registrados.valor, 0);
});

test('lo reservado no sale en la minuta, en el repaso, en los recordatorios ni en las cuentas', () => {
  const datos = con(L.reserva(ac({ id: 'x', texto: 'Hablar con el contador.', fecha: d(-3) }), d(-10)).acuerdo, ac({ id: 'y', texto: 'Cotizar tarimas.', fecha: d(-3) }));
  const m = L.minuta(datos, HOY), r = L.repaso(datos, HOY);
  assert.doesNotMatch(m.texto + m.texto_grupo + L.recordatorio(datos, 'ana', HOY).texto, /contador/);
  assert.deepEqual([m.reservados, r.total, r.reservados, L.juntaDeHoy(datos, HOY).cifras.atrasados.valor], [1, 1, 1, 1]);
});

test('la minuta separa lo que cambió de fecha, lo atrasado y lo que va en tiempo, y la corta cabe en un mensaje', () => {
  const datos = con(ac({ id: 'n', texto: 'Llamar al banco.', junta: 'j-7', creado: d(-7), fecha: d(3) }), ac({ id: 'm', texto: 'Cotizar cajas.', fecha: d(-9), cambios: [{ dia: d(-7), fecha: d(4) }] }), ac({ id: 'a', texto: 'Contar tarimas.', fecha: d(-9), responsable: 'beto' }), ac({ id: 't', texto: 'Revisar rutas.', fecha: d(20) }));
  const m = L.minuta(datos, d(-7));
  assert.deepEqual(m.partes.map((p) => [p.clave, p.acuerdos.length]), [['nuevos', 1], ['movidos', 1], ['cumplidos', 0], ['atrasados', 1], ['pendientes', 1]]);
  assert.match(m.texto, /Cotizar cajas\. Ana Ruiz Lara\. Era para el dom 13 dic y ahora es para el sáb 26 dic\./);
  assert.match(m.texto, /La próxima junta es el mar 22 dic\. Si algo no quedó como lo entendiste, contesta a más tardar el jue 17 dic\./);
  assert.equal(m.texto_grupo, 'Comité, mar 15 dic: 1 acuerdo nuevo\n\n- Ana, vie 25 dic: Llamar al banco.\n\nCambiaron de fecha:\n- Ana, ahora el sáb 26 dic: Cotizar cajas.\n\nHay un acuerdo atrasado. Viene en la minuta completa.\n\nLa próxima junta es el mar 22 dic. Si algo no quedó como lo entendiste, contesta a más tardar el jue 17 dic.');
});

test('si nadie registró la última junta, la app lo dice', () => {
  const datos = { ...con(ac({})), juntas: juntas.filter((j) => j.id !== 'j0') };
  assert.equal(L.juntaDeHoy(datos, HOY).sin_registro, null);                         // hoy toca y todavía puede ser
  assert.equal(L.juntaDeHoy(datos, d(1)).sin_registro, HOY);
  assert.equal(L.juntaDeHoy(datos, d(16)).sin_registro, d(14));
});

test('una cita que no está en las notas no se enseña', () => {
  const r = L.revisaPropuestas(con(), [{ id: '1', texto: 'Uno.', cita: 'comprar  40 tarimas' }, { id: '2', texto: 'Dos.', cita: 'esto nadie lo dijo' }], HOY, { notas: 'Junta\ncomprar 40 tarimas' });
  assert.deepEqual([r.propuestas.map((p) => p.id), r.sin_cita], [['1'], 1]);
});

test('avisa si un acuerdo nuevo no dice qué se entrega o queda muy lejos', () => {
  const clases = (texto, fecha) => L.revisaPropuestas(con(), [{ id: '1', texto, responsable: 'ana', fecha }], HOY).propuestas[0].avisos.map((a) => a.clase);
  assert.deepEqual([clases('Ver lo del flete.', d(3)), clases('Traer dos cotizaciones de flete.', d(3)), clases('Traer dos cotizaciones de flete.', d(50))], [['vago'], [], ['lejana']]);
});

test('lo que detiene a varios acuerdos se dice por partes: la razón de uno no se le carga a todos', () => {
  const con = (frase, que) => ({ detiene: { frase, que } }), a = con('Espera una decisión de Arturo', 'decision'), d = con('Falta un dato', 'informacion'), p = con('Depende de Lucía', 'persona');
  assert.equal(L.loQueLosDetiene([a]), 'Espera una decisión de Arturo.'); assert.equal(L.loQueLosDetiene([{}]), null); assert.equal(L.loQueLosDetiene([{}, {}]), null);
  assert.equal(L.loQueLosDetiene([a, a]), 'Los 2 esperan una decisión de Arturo.'); assert.equal(L.loQueLosDetiene([d, d, d]), 'A los 3 les falta un dato.');
  assert.equal(L.loQueLosDetiene([d, d, p]), 'A 2 les falta un dato y otro depende de Lucía.'); assert.equal(L.loQueLosDetiene([p, a, {}]), 'Uno depende de Lucía, otro espera una decisión de Arturo y falta saber qué detiene al otro.');
});

// ───────────── Los casos raros ─────────────

test('lo que se decide sobre un acuerdo sale en la minuta, en la corta y en el repaso', () => {
  const x = ac({ id: 'x', texto: 'Cambiar el precio de la película.', fecha: d(-7), avances: [{ dia: d(-7), que: 'decision', de: 'caro', texto: 'Falta que Carolina autorice.' }] });
  const y = L.decide(x, HOY, { texto: 'Sí, sube 6% desde enero', de: 'caro', trato: 'Carolina' }).acuerdo, datos = con(y), m = L.minuta(datos, HOY, { junta: 'j0' }), v = L.acuerdosAl(datos, HOY)[0];
  assert.deepEqual(m.decisiones.map((z) => [z.texto, z.de.trato, z.acuerdo]), [['Sí, sube 6% desde enero', 'Carolina', 'x']]);
  for (const t of [m.texto, m.texto_grupo]) assert.match(t, /Sí, sube 6% desde enero\./);
  assert.equal(v.detiene, null); assert.equal(L.repaso(datos, HOY).lista[0].respuesta, 'decidido');
  assert.equal(L.minuta(datos, d(7), { junta: 'j-7' }).decisiones.length, 0);      // la anterior no cambia
});

test('la minuta dice de quién a quién pasó un acuerdo, y nadie depende de sí mismo', () => {
  const x = ac({ id: 'x', texto: 'Contar tarimas.', fecha: d(-7), avances: [{ dia: d(-7), que: 'persona', de: 'beto', texto: 'Depende de Beto.' }] }), datos = con(L.traspasa(x, HOY, 'beto').acuerdo), m = L.minuta(datos, HOY, { junta: 'j0' });
  assert.deepEqual([id(m.traspasos), m.atrasados.length, m.traspasos[0].detiene], [['x'], 0, null]);
  assert.match(m.texto, /Ana Ruiz Lara/); assert.match(m.texto, /Beto Sosa Díaz/); assert.match(m.texto_grupo, /Ana/); assert.match(m.texto_grupo, /Beto/);
});

test('ponerle una nota a lo cumplido no cambia el día en que se cumplió', () => {
  const x = ac({ id: 'x', fecha: d(-3), cumplido: { dia: d(-4), nota: null } }), y = L.anotaCierre(x, HOY, 'Quedaron tres al corriente'), v = L.acuerdosAl(con(y.acuerdo), HOY)[0];
  assert.deepEqual([v.cumplido, v.a_tiempo], [{ dia: d(-4), nota: 'Quedaron tres al corriente' }, true]);
  assert.equal(L.acuerdosAl(con(y.acuerdo), d(-1))[0].cumplido.nota, null);        // la minuta que ya salió no trae la nota
  assert.ok(L.anotaCierre(ac({ id: 'z' }), HOY, 'x').error);
});

test('volver a abrir un acuerdo no reescribe las minutas que ya salieron', () => {
  const x = ac({ id: 'x', fecha: d(-9), cumplido: { dia: d(-8), nota: 'Listo' } }), datos = con(L.reabre(x, HOY).acuerdo);
  assert.deepEqual([id(L.minuta(datos, HOY, { junta: 'j-7' }).cumplidos), L.acuerdosAl(datos, HOY)[0].estado], [['x'], 'abierto']);
  assert.deepEqual(L.repaso(datos, HOY).lista.map((y) => [y.acuerdo.id, y.respuesta]), [['x', null]]);      // y entra al repaso de hoy
  assert.match(L.fichaDeAcuerdo(datos, 'x', HOY).historia.map((h) => h.texto).join(' '), /Se cumplió\. Listo\. Se volvió a abrir\./);
});

test('reservar un acuerdo lo quita de las minutas que no se han mandado, y las que ya salieron se quedan como salieron', () => {
  const x = ac({ id: 'x', texto: 'Hablar con el contador.', fecha: d(-3) }), datos = con(L.reserva(x, HOY, true).acuerdo), mandada = { ...datos, juntas: juntas.map((j) => (j.id === 'j-7' ? { ...j, mandada: { dia: d(-7), texto: 'La que salió.' } } : j)) };
  const sin = L.minuta(datos, HOY, { junta: 'j-7' }), con7 = L.minuta(mandada, HOY, { junta: 'j-7' });
  assert.doesNotMatch(sin.texto, /contador/); assert.deepEqual([sin.reservados, sin.reservados_hoy], [1, 0]); assert.match(con7.texto, /contador/); assert.equal(con7.reservados_hoy, 1); assert.doesNotMatch(L.minuta(datos, HOY, { junta: 'j0' }).texto, /contador/);
  assert.equal(L.repaso(datos, HOY).total, 0);
  assert.match(L.minuta(con(L.reserva(L.reserva(x, HOY, true).acuerdo, HOY, false).acuerdo), HOY, { junta: 'j0' }).texto, /contador/);
});

test('las fechas se entienden como se escriben en unas notas', () => {
  const f = (t) => L.fechaDicha(t, HOY, { proxima: d(7) })?.fecha ?? null;      // hoy es martes 22 de diciembre
  assert.deepEqual(['Pagar el 25 dic', 'el vie 25 dic', 'pal viernes', 'antes del 27', 'queda el 29', 'lo ve el lunes'].map(f), [d(3), d(3), d(3), d(5), d(7), d(6)]);
  assert.equal(f('Mandar 1/2 pallet a Celaya'), null); assert.equal(f('Se revisa cada lunes'), null);
  const mal = L.fechaDicha('para el lunes 30', HOY, {}); assert.deepEqual([mal.fecha, mal.choca], [null, true]);      // el 30 es miércoles: se pregunta
});

test('un dictado de corrido se parte por persona, y el motivo dice la verdad', () => {
  const gente = [{ id: 1, nombre: 'Gerardo Luna Paz' }, { id: 2, nombre: 'Martín Soto Gil' }, { id: 3, nombre: 'Lucía Ramos Díaz' }], lee = (t) => L.renglonesDeNotas(t, gente, HOY, { proxima: d(7) });
  const l = lee('Gerardo trae la lista de precios el viernes, Martín revisa la ruta a Colima y Lucía le habla a Peña Larga mañana');
  assert.deepEqual(l.map((x) => [x.responsable, x.fecha, x.parece]), [[1, d(3), true], [2, null, true], [3, d(1), true]]);
  assert.deepEqual(lee('El almacén se ve mejor').map((x) => [x.parece, x.por_que]), [[false, 'No nombra a nadie ni trae fecha']]);
  const hecho = lee('ya quedó el inventario, martin')[0]; assert.deepEqual([hecho.suena_hecho, hecho.responsable, hecho.parece], [true, 2, true]);
  // el id sale del texto: lo que se contestó de un renglón nunca se le pega a otro
  assert.notEqual(lee('Gerardo trae la lista')[0].id, lee('Lucía habla con el banco')[0].id); assert.equal(lee('Gerardo trae la lista')[0].id, lee('Gerardo trae la lista')[0].id);
});

test('lo que ya se contestó en el repaso no se vuelve a pedir al leer las notas', () => {
  const datos = con(L.mueve(ac({ id: 'x', fecha: d(-3) }), HOY, d(3)).acuerdo, L.cumple(ac({ id: 'y', fecha: d(-3) }), HOY).acuerdo);
  const p = L.revisaPropuestas(datos, [{ id: 'a', tipo: 'cambio_de_fecha', acuerdo: 'x', fecha: d(3) }, { id: 'b', tipo: 'cumplido', acuerdo: 'y' }, { id: 'c', tipo: 'cambio_de_fecha', acuerdo: 'x', fecha: d(9) }], HOY).propuestas;
  assert.deepEqual(p.map((x) => [x.ya_quedo, x.se_puede_confirmar]), [[true, false], [true, false], [false, true]]);
});

test('una cifra que escribió la persona al corregir no se marca como ajena', () => {
  const una = { id: 'a', tipo: 'nuevo', texto: 'Comprar 40 tarimas.', responsable: 'ana', fecha: d(3) }, clases = (p) => L.revisaPropuestas(con(), [p], HOY, { notas: 'Comprar tarimas' }).propuestas[0].avisos.map((x) => x.clase);
  assert.deepEqual([clases(una), clases({ ...una, corregida: true })], [['cifra_ajena'], []]);
});

test('la minuta corta nunca pasa de lo que cabe, y dice cuántos dejó fuera', () => {
  const muchos = Array.from({ length: 40 }, (_, i) => ac({ id: `n${i}`, texto: `Revisar con el proveedor el pedido número ${i} de cajas y tarimas.`, junta: 'j0', creado: HOY, fecha: d(9) })), m = L.minuta(con(...muchos), HOY, { junta: 'j0' });
  assert.ok(m.texto_grupo.length <= 1500, m.texto_grupo.length); assert.match(m.texto_grupo, /Y otros \d+, que vienen en la minuta completa\./);
});

// ───────────── Otros casos raros ─────────────

test('«sigue pendiente» en blanco cuenta como contestado y conserva lo que ya se sabía', () => {
  const a = ac({ fecha: d(-3), avances: [{ dia: d(-7), que: 'persona', de: 'beto', texto: 'Falta la losa.' }] }), blanco = L.avanza(a, HOY, {}).acuerdo, misma = L.avanza(a, HOY, { que: 'persona', de: 'beto' }).acuerdo, otra = L.avanza(a, HOY, { que: 'tiempo' }).acuerdo;
  for (const b of [blanco, misma]) { const v = L.acuerdosAl(con(b), HOY)[0]; assert.deepEqual([v.detiene.frase, v.detiene.texto, v.detiene.desde], ['Depende de Beto', 'Falta la losa.', d(-7)]); assert.equal(L.repaso(con(b), HOY).lista[0].respuesta, 'sigue'); }
  assert.deepEqual([L.acuerdosAl(con(otra), HOY)[0].detiene.frase, L.acuerdosAl(con(otra), HOY)[0].detiene.texto], ['No dio tiempo', '']);      // lo que se dijo de otra razón no se le pega a esta
  assert.match(L.minuta(con(otra), HOY, { junta: 'j0' }).texto, /Era para el sáb 19 dic\. No dio tiempo\./);      // sin texto, la minuta dice la razón
  assert.equal(L.fichaDeAcuerdo(con(blanco), a.id, HOY).historia.at(-1).texto, 'Sigue pendiente.'); assert.equal(L.fichaDeAcuerdo(con(otra), a.id, HOY).historia.at(-1).texto, 'Sigue pendiente. No dio tiempo.');
});

test('corregir la fecha el mismo día en que se acordó no cuenta como cambio', () => {
  const a = ac({ junta: 'j0', creado: HOY, fecha: d(7) }), b = L.mueve(a, HOY, d(10)).acuerdo; assert.deepEqual([b.fecha, b.cambios], [d(10), []]); assert.equal(L.acuerdosAl(con(b), HOY)[0].movido, 0);
  assert.equal(L.acuerdosAl(con(L.mueve(ac({ fecha: d(7) }), HOY, d(10)).acuerdo), HOY)[0].movido, 1);      // el de otra junta sí
});

test('la próxima junta sale de cada cuándo se juntan, aunque una se salte o se recorra', () => {
  const j = (...f) => ({ personas, acuerdos: [], ritmo: { semanas: 1, dia: 4 }, juntas: f.map((fecha) => ({ id: fecha, serie: 'S', fecha, asistentes: [], faltaron: [] })) }), proxima = (hoy, ...f) => L.calendario(j(...f), hoy).proxima;
  assert.equal(proxima('2026-05-28', '2026-05-14', '2026-05-28'), '2026-06-04');                  // se saltaron el 21
  assert.equal(proxima('2026-05-22', '2026-05-14', '2026-05-22'), '2026-05-28');                  // el jueves se pasó al viernes
  assert.equal(proxima('2026-05-20', '2026-05-06', '2026-05-13'), '2026-05-21');                  // se adelantó al miércoles
  assert.equal(L.calendario({ ...j('2026-05-14'), ritmo: { semanas: 2, dia: 4 } }, '2026-05-14').proxima, '2026-05-28');
  assert.deepEqual([L.calendario(j('2026-05-07'), '2026-05-14').toca_hoy, L.calendario(j('2026-05-07', '2026-05-14'), '2026-05-14').toca_hoy, L.calendario(j('2026-05-07'), '2026-05-13').toca_hoy], [true, false, false]);
  assert.equal(L.calendario({ ...j('2026-04-30', '2026-05-07'), ritmo: undefined }, '2026-05-14').toca_hoy, true);      // sin decirlo, sale de las últimas dos
});

test('el repaso y el orden del día traen lo que vence antes de la próxima junta, sea en una semana o en cinco', () => {
  const datos = { ...con(ac({ fecha: d(3) }), ac({ fecha: d(20) }), ac({ fecha: d(40) })), juntas: [...juntas, { id: 'luego', serie: 'Comité', fecha: d(35), asistentes: [], faltaron: [] }] };
  assert.deepEqual([L.repaso(datos, HOY).total, L.ordenDelDia(datos, HOY).pendientes.length, L.juntaDeHoy(datos, HOY).grupos[1].total], [2, 2, 2]);
  assert.equal(L.juntaDeHoy(datos, HOY).grupos[1].titulo, 'Vencen antes de la próxima junta'); assert.equal(L.repaso(con(ac({ fecha: d(3) }), ac({ fecha: d(20) })), HOY).total, 1);
});

test('una decisión que venía en las notas destraba el acuerdo que la esperaba', () => {
  const a = ac({ fecha: d(-3), texto: 'Cambiar las bombas.', avances: [{ dia: d(-7), que: 'decision', de: 'caro', texto: 'Pide permiso.' }] }), datos = con(a), notas = 'Caro autoriza las bombas';
  const g = L.guardaPropuestas(datos, [{ id: 'p1', tipo: 'decision', texto: 'Se autorizan las bombas', acuerdo: a.id, de: 'caro', cita: notas, estado: 'confirmada' }, { id: 'p2', tipo: 'decision', texto: 'Se cierra el 31', cita: null, estado: 'confirmada' }], 'j0', HOY, { notas });
  assert.deepEqual([g.decisiones.map((x) => x.id), g.decididos], [['p2'], [a.id]]); const v = L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY)[0];
  assert.equal(v.detiene, null); assert.deepEqual([v.decisiones[0].texto, v.decisiones[0].de.trato], ['Se autorizan las bombas', 'Carolina']); assert.equal(a.decisiones, undefined);
});

test('lo que se completa en una junta sale en su minuta con quién y para cuándo', () => {
  const a = ac({ responsable: null, fecha: null, texto: 'Precios de refacciones.', avances: [{ dia: d(-7), que: null, de: null, texto: 'Cuando regrese el contador.' }] }), b = L.completa(a, HOY, { responsable: 'beto', fecha: d(3) }).acuerdo, m = L.minuta(con(b), HOY, { junta: 'j0' });
  assert.match(m.texto, /Ya tienen responsable y fecha \(1\)\n- Precios de refacciones\. Lo lleva Beto Sosa Díaz, para el vie 25 dic\./); assert.match(m.texto_grupo, /Ya tienen responsable y fecha:\n- Beto, vie 25 dic: Precios de refacciones\./);
  assert.match(L.minuta(con(a), HOY, { junta: 'j0' }).texto, /Sin responsable ni fecha\. Cuando regrese el contador\./);      // lo que se dijo de él no se pierde
});

test('la minuta no pide contestar en fin de semana, y lo reservado no se asoma en «¿es el mismo?»', () => {
  const jueves = { personas, acuerdos: [], juntas: [{ id: 'x', serie: 'S', fecha: '2026-05-07', asistentes: [], faltaron: [] }, { id: 'y', serie: 'S', fecha: '2026-05-14', asistentes: [], faltaron: [] }] };
  assert.match(L.minuta(jueves, '2026-05-14', { junta: 'y' }).texto, /a más tardar el lun 18 may/);
  const a = ac({ texto: 'Revisar el sueldo del técnico de Celaya.', reservado: true }); assert.deepEqual([L.parecidos(con(a), a.texto, HOY).length, L.parecidos(con({ ...a, reservado: false }), a.texto, HOY).length], [0, 1]);
});

test('las fechas con diagonal y las respuestas a la carrera se entienden', () => {
  const hoy = '2026-05-14', f = (t) => L.fechaDicha(t, hoy, {})?.fecha ?? null; assert.deepEqual(['el viernes 29', 'el viernes 22/05', '22/05', 'para el 22', 'el jueves 22/05', '1/2 tarima', '24/7'].map(f), ['2026-05-29', '2026-05-22', '2026-05-22', '2026-05-22', null, null, null]);
  const lista = L.acuerdosAl(con(ac({}), ac({}), ac({})), HOY), que = (t) => L.leeRespuesta(t, lista, HOY, { personas }).respuestas.map((x) => [x.numero, x.que]);
  assert.deepEqual(que('1 y 2 listos, 3 para el viernes'), [[1, 'cumplido'], [2, 'cumplido'], [3, 'fecha']]); assert.deepEqual(que('1, 2 listos'), [[1, 'cumplido'], [2, 'cumplido']]); assert.deepEqual(que('1 ok 2 ok 3 no'), [[1, 'cumplido'], [2, 'cumplido'], [3, 'sigue']]); assert.deepEqual(que('1 ya, 2 ya estuvo'), [[1, 'cumplido'], [2, 'cumplido']]);
});

test('el encabezado, Hoy, Personas y los recordatorios usan una sola cuenta, sin lo reservado, y Hoy dice aparte cuántos son', () => {
  const lo = (x) => L.reserva(ac(x), d(-10)).acuerdo, datos = con(ac({ id: 'a', fecha: d(-3) }), ac({ id: 'b', fecha: d(3) }), ac({ id: 'c', responsable: 'beto', fecha: d(20) }), lo({ id: 'x', fecha: d(-9) }), lo({ id: 'y', responsable: 'beto', fecha: d(4) }), lo({ id: 'z', responsable: null }), lo({ id: 'w', fecha: d(-9), cumplido: { dia: d(-8) } }));
  const j = L.juntaDeHoy(datos, HOY), r = L.repaso(datos, HOY), p = L.porPersona(datos, HOY), de = (l) => l.reduce((n, x) => n + x, 0);
  assert.deepEqual([j.cifras.sin_cumplir.valor, r.total + r.despues, p.equipo.abiertos.valor, de(p.personas.map((x) => x.abiertos.valor)), de(['ana', 'beto'].map((q) => L.recordatorio(datos, q, HOY).numerados.length))], [3, 3, 3, 3, 3]);
  assert.deepEqual([j.cifras.atrasados.valor, de(p.personas.map((x) => x.atrasados)), L.atrasadosPorSemana(datos, HOY).at(-1).atrasados, j.mas_viejo.acuerdo.id], [1, 1, 1, 'a']);
  assert.equal(j.reservados, 3); assert.match(j.frase, /^Quedan 3 acuerdos sin cumplir/); assert.equal(p.equipo.vencieron, 1);
  assert.deepEqual([j.cifras.registrados.de.at(-1).que, j.cifras.registrados.de.at(-1).valor], ['Reservados', 4]); assert.equal(de(j.cifras.registrados.de.map((x) => x.valor)), j.cifras.registrados.valor);
  const sin = L.juntaDeHoy(con(ac({})), HOY); assert.equal(sin.reservados, 0); assert.ok(!sin.cifras.registrados.de.some((x) => x.que === 'Reservados')); assert.equal(L.aparteReservados(0), ''); assert.equal(L.aparteReservados(1), 'Aparte hay 1 reservado.'); assert.equal(L.aparteReservados(3), 'Aparte hay 3 reservados.');
});

test('lo que cambió de una semana a otra se cuenta igual que el encabezado, sin lo reservado', () => {
  const datos = con(ac({ fecha: d(-3) }), ac({ fecha: d(9) }), L.reserva(ac({ fecha: d(-2) }), HOY).acuerdo, L.reserva(ac({ fecha: d(-9), cumplido: { dia: d(-1) } }), HOY).acuerdo), q = L.queCambio(datos, d(-7), HOY), hoy = L.juntaDeHoy(datos, HOY).cifras;
  assert.deepEqual([q.abiertos.ahora, q.atrasados.ahora], [hoy.sin_cumplir.valor, hoy.atrasados.valor]); assert.deepEqual([q.abiertos.antes, q.abiertos.ahora, q.atrasados.antes, q.atrasados.ahora], [2, 2, 0, 1]);
  assert.equal(q.atrasados.antes + q.atrasados.pasos.reduce((n, x) => n + x.signo * x.valor, 0), q.atrasados.ahora); assert.equal(L.atrasadosPorSemana(datos, HOY).at(-2).atrasados, 0);
});

test('un día en que se dijo que no hubo junta deja de faltar por registrar, y no toca', () => {
  const jueves = { personas, acuerdos: [], ritmo: { semanas: 1, dia: 4 }, juntas: ['2026-12-03', '2026-12-10'].map((fecha) => ({ id: fecha, serie: 'Comité', fecha, asistentes: [], faltaron: [], cerrada: true })) }, al = (hoy, ...sin_junta) => L.calendario({ ...jueves, sin_junta }, hoy);
  assert.equal(L.calendario(jueves, '2026-12-26').sin_registro, '2026-12-24'); assert.equal(al('2026-12-26', '2026-12-24').sin_registro, '2026-12-17');      // la de antes sigue faltando
  assert.equal(al('2026-12-26', '2026-12-17', '2026-12-24').sin_registro, null); assert.equal(al('2026-12-26', '2026-12-24').proxima, '2026-12-31');
  assert.deepEqual([al('2026-12-24').toca_hoy, al('2026-12-24', '2026-12-24').toca_hoy], [true, false]); assert.equal(al('2026-12-20', '2026-12-24').proxima, '2026-12-31');      // se avisó antes: la próxima ya es la otra
  const s = { ...jueves, sin_junta: ['2026-12-17', '2026-12-24'] }; assert.equal(L.juntaDeHoy(s, '2026-12-26').sin_registro, null);
});

test('la minuta y el orden del día dicen la próxima junta que sí va a haber, y la minuta que ya salió no se da por cambiada', () => {
  const datos = { ...con(ac({ fecha: d(3) })), ritmo: { semanas: 1, dia: 2 }, juntas: juntas.map((j) => ({ ...j, cerrada: true })) }, sale = (x) => L.minuta(x, HOY, { junta: 'j0' });
  assert.match(sale(datos).texto, /La próxima junta es el mar 29 dic/); const sin = { ...datos, sin_junta: [d(7)] };
  assert.equal(L.juntaDeHoy(sin, HOY).proxima_junta, d(14)); assert.equal(L.calendario(sin, HOY).proxima, d(14)); assert.match(L.ordenDelDia(datos, d(1)).texto, /mar 29 dic/); assert.match(L.ordenDelDia(sin, d(1)).texto, /mar 5 ene/);
  const mandada = { ...datos, juntas: datos.juntas.map((j) => (j.id === 'j0' ? { ...j, mandada: { dia: HOY, texto: sale(datos).texto } } : j)) };
  for (const x of [mandada, { ...mandada, sin_junta: [d(7)] }, { ...mandada, sin_junta: [HOY, d(-7)] }]) assert.equal(L.minuta(x, d(1), { junta: 'j0' }).corregida, false);
});

test('las fechas a un toque no caen en fin de semana ni en día de descanso obligatorio', () => {
  for (const x of ['2027-01-01', '2027-02-01', '2027-03-15', '2027-05-01', '2027-09-16', '2027-11-15', '2026-12-25', '2030-10-01']) assert.ok(L.esDescanso(x), x);
  for (const x of ['2027-02-05', '2027-03-21', '2027-11-20', '2026-12-24', '2026-10-01', '2027-02-08']) assert.ok(!L.esDescanso(x), x);
  const p = (dia, x = {}) => ({ personas, acuerdos: [], ritmo: { semanas: 1, dia }, juntas: [{ id: 'j', serie: 'Comité', fecha: '2026-12-01', asistentes: [], faltaron: [] }], ...x }), dice = (datos, hoy) => L.fechasRapidas(datos, hoy).map((x) => [x.que, x.fecha]);
  assert.deepEqual(dice(p(2), '2026-12-22'), [['La próxima junta', '2026-12-29'], ['El lunes', '2026-12-28'], ['En dos semanas', '2027-01-05']]);      // el viernes es Navidad
  assert.deepEqual(dice(p(6), '2026-12-19'), [['La próxima junta', '2026-12-26'], ['El lunes 28', '2026-12-28'], ['En dos semanas', '2027-01-04']]);     // se juntan en sábado; antes hay otro lunes, el 21
  assert.deepEqual(dice(p(5), '2026-12-18'), [['Hoy', '2026-12-18'], ['En dos semanas', '2027-01-04']]);                                                 // la próxima cae en Navidad, y a dos semanas es año nuevo
  for (let i = 0; i < 400; i += 1) { const hoy = L.sumaDias('2026-06-01', i); for (const x of L.fechasRapidas(p(2), hoy)) { const s = new Date(`${x.fecha}T12:00:00`).getDay(); assert.ok(s > 0 && s < 6 && !L.esDescanso(x.fecha), `${hoy}: ${x.que}, ${x.fecha}`); } }
});

test('si las notas preguntan quién y cuándo en una sola pregunta, cada dato se pide una vez', () => {
  const notas = 'Alguien revisa las quejas del barniz', de = (pregunta, pregunta_por, x = {}) => L.revisaPropuestas(con(), [{ id: 'p', tipo: 'nuevo', texto: 'Revisar las quejas del barniz.', cita: notas, pregunta, pregunta_por, ...x }], HOY, { notas }).propuestas[0], pide = (p) => p.falta.map((y) => y.pregunta);
  const p = de('Las notas dicen «alguien». ¿Quién revisa las quejas y para cuándo?', 'responsable'); assert.deepEqual(pide(p), ['Las notas dicen «alguien». ¿Quién revisa las quejas?', '¿Para cuándo?']); assert.equal(p.pregunta, 'Las notas dicen «alguien». ¿Quién revisa las quejas y para cuándo?');
  const una = de('¿Quién revisa las quejas y para cuándo?', 'responsable', { responsable: 'ana' }); assert.deepEqual(pide(una), ['¿Para cuándo?']); assert.equal(una.pregunta, null);      // ya se sabe quién
  assert.deepEqual(pide(de('¿Quién es «Pepe»?', 'responsable')), ['¿Quién es «Pepe»?', '¿Para cuándo?']); assert.deepEqual(pide(de('¿Es el viernes 15 o el 22?', 'fecha', { responsable: 'ana' })), ['¿Es el viernes 15 o el 22?']);
});

test('el nombre de una fecha a un toque nunca se entiende como otro día', () => {
  const p = (dia) => ({ personas, acuerdos: [], ritmo: { semanas: 1, dia }, juntas: [{ id: 'j', serie: 'Comité', fecha: '2026-06-01', asistentes: [], faltaron: [] }] }), SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  assert.deepEqual(L.fechasRapidas(p(2), '2026-12-26').map((x) => [x.que, x.fecha])[1], ['El lunes 4', '2027-01-04']);      // el viernes es año nuevo y el próximo lunes es el 28
  for (const datos of [p(2), p(5), { personas, juntas: [], acuerdos: [] }]) for (let i = 0; i < 400; i += 1) {
    const hoy = L.sumaDias('2026-06-02', i);
    for (const { que, fecha } of L.fechasRapidas(datos, hoy)) {
      const m = que.match(/^El (\S+)(?: (\d+))?$/); if (!m) continue; let primero = L.sumaDias(hoy, 1); while (SEMANA[new Date(`${primero}T12:00:00`).getDay()] !== m[1]) primero = L.sumaDias(primero, 1);
      assert.equal(SEMANA[new Date(`${fecha}T12:00:00`).getDay()], m[1]); if (m[2]) assert.equal(+m[2], +fecha.slice(8)); else assert.equal(fecha, primero, `${hoy}: «${que}» es ${fecha}`);
    }
  }
});

// ───────────── Cuándo quedó lo que se da por cumplido ─────────────

test('solo se pregunta si quedó a tiempo cuando su primera fecha ya pasó y nadie lo ha visto pendiente desde entonces', () => {
  const pregunta = (x, mas = {}) => L.acuerdosAl({ ...con(ac(x)), ...mas }, HOY)[0].pudo_a_tiempo, aviso = (dia) => [{ dia: d(dia), que: null, de: null, texto: '' }];
  assert.equal(pregunta({ fecha: d(-4) }), true);                                                   // era para el viernes y la junta es el martes
  assert.equal(pregunta({ fecha: d(-7) }), true);                                                   // vencía el día de la junta pasada
  assert.equal(pregunta({ fecha: d(-4), cambios: [{ dia: d(-7), fecha: d(3) }] }), true);           // se le dio otra fecha antes de que venciera
  assert.equal(pregunta({ fecha: d(-4), avances: aviso(0) }), true);                                // hoy se dijo que seguía y se está corrigiendo
  assert.equal(pregunta({ fecha: d(0) }), false); assert.equal(pregunta({ fecha: d(3) }), false); assert.equal(pregunta({ fecha: null }), false);
  assert.equal(pregunta({ fecha: d(-8) }), false);                                                  // el martes pasado llegó vencido a la junta
  assert.equal(pregunta({ fecha: d(-4), avances: aviso(-2) }), false); assert.equal(pregunta({ fecha: d(-4), cambios: [{ dia: d(-1), fecha: d(5) }] }), false);
  assert.equal(pregunta({ fecha: d(-20), creado: d(-14) }), false);                                 // cuando se anotó ya estaba vencido
  assert.equal(pregunta({ fecha: d(-4), cumplido: { dia: d(-1), nota: null } }), false); assert.equal(pregunta({ fecha: d(-4), cancelado: { dia: d(-1), motivo: 'x' } }), false);
  // si quien lo lleva no vino a esa junta, no se repasó
  const falto = { juntas: juntas.map((j) => (j.id === 'j-7' ? { ...j, asistentes: ['beto'], faltaron: ['ana'] } : j)) }; assert.equal(pregunta({ fecha: d(-8) }, falto), true); assert.equal(pregunta({ fecha: d(-8), responsable: 'beto' }, falto), false);
  // la junta de otra serie no cuenta
  assert.equal(pregunta({ fecha: d(-8) }, { juntas: juntas.map((j) => (j.id === 'j-7' ? { ...j, serie: 'Otra' } : j)) }), true);
});

test('lo que se contesta decide si quedó a tiempo, y el día en que se anotó sigue siendo el de la junta', () => {
  const x = ac({ id: 'x', fecha: d(-4) }), marca = (como, a = x) => L.cumple(a, HOY, '', como).acuerdo, ve = (a) => L.acuerdosAl(con(a), HOY)[0];
  const si = marca({ a_tiempo: true }), no = marca({ a_tiempo: false }), dia = marca({ quedo: d(-6) }), tarde = marca({ quedo: d(-2) }), sin = marca({});
  assert.deepEqual([si, no, dia, tarde, sin].map((a) => ve(a).a_tiempo), [true, false, true, false, false]); assert.deepEqual([si, no, dia, sin].map((a) => a.cumplido.dia), [HOY, HOY, HOY, HOY]);
  assert.deepEqual(sin.cumplido, { dia: HOY, nota: null }); assert.deepEqual(marca({ quedo: HOY }).cumplido, { dia: HOY, nota: null }); assert.deepEqual(marca({ quedo: d(2) }).cumplido, { dia: HOY, nota: null });      // lo que no agrega nada no se guarda
  assert.deepEqual([si, no, dia, tarde, sin].map((a) => ve(a).detalle), [`Se cumplió a tiempo. Se anotó el ${L.fechaCorta(HOY)}.`, `Se cumplió después de su fecha. Se anotó el ${L.fechaCorta(HOY)}.`, `Se cumplió el ${L.fechaCorta(d(-6))}, a tiempo.`, `Se cumplió el ${L.fechaCorta(d(-2))}, 2 días después de su fecha.`, `Se cumplió el ${L.fechaCorta(HOY)}, 4 días después de su fecha.`]);
  assert.equal(ve(marca({ a_tiempo: false }, ac({ fecha: d(-4), cambios: [{ dia: d(-7), fecha: d(3) }] }))).detalle, `Se cumplió después de cambiar de fecha una vez. Se anotó el ${L.fechaCorta(HOY)}.`);
  // cuenta para Personas y para «Cumplidos a tiempo»; sin contestar, se cuenta como siempre
  const cuenta = (a) => { const y = L.porPersona(con(a), HOY).equipo; return [y.a_tiempo, y.vencieron]; }; assert.deepEqual([cuenta(si), cuenta(dia), cuenta(no), cuenta(sin)], [[1, 1], [1, 1], [0, 1], [0, 1]]);
  // sigue siendo un cumplido desde la junta anterior, y la minuta dice lo que se sabe
  for (const a of [si, dia]) assert.deepEqual(id(L.juntaDeHoy(con(a), HOY).grupos.find((g) => g.clave === 'cumplidos').acuerdos), ['x']);
  const minuta = (a) => L.minuta(con(a), HOY, { junta: 'j0' }).texto; assert.match(minuta(si), /Algo\. Ana Ruiz Lara, a tiempo\./); assert.match(minuta(no), /Ana Ruiz Lara, después de su fecha\./); assert.match(minuta(dia), new RegExp(`Ana Ruiz Lara, ${L.fechaCorta(d(-6))}\\.`)); assert.match(minuta(sin), new RegExp(`Ana Ruiz Lara, ${L.fechaCorta(HOY)}\\.`));
  const historia = (a) => L.fichaDeAcuerdo(con(a), 'x', HOY).historia.at(-1); assert.deepEqual([si, dia, sin].map((a) => [historia(a).dia, historia(a).texto]), [[HOY, 'Se cumplió a tiempo.'], [HOY, `Se cumplió el ${L.fechaCorta(d(-6))}.`], [HOY, 'Se cumplió.']]);
  // la nota y volver a abrirlo no pierden lo que se contestó
  assert.equal(L.anotaCierre(si, HOY, 'Quedó.').acuerdo.cumplido.a_tiempo, true); const otra = L.reabre({ ...si, cumplido: { ...si.cumplido, dia: d(-1) } }, HOY).acuerdo; assert.equal(ve(otra).pudo_a_tiempo, true); assert.equal(L.fichaDeAcuerdo(con(otra), 'x', HOY).historia.at(-2).texto, 'Se cumplió a tiempo.');
  // confirmado desde las notas, igual
  const g = (mas) => L.guardaPropuestas(con(x), [{ id: 'p', tipo: 'cumplido', acuerdo: 'x', estado: 'confirmada', ...mas }], 'j0', HOY).acuerdos[0].cumplido; assert.deepEqual([g({ a_tiempo: true }), g({ quedo: d(-5) }), g({})], [{ dia: HOY, nota: null, a_tiempo: true }, { dia: HOY, nota: null, quedo: d(-5) }, { dia: HOY, nota: null }]);
});

test('si quien contesta dice qué día quedó, se toma ese día, siempre hacia atrás', () => {
  const lista = L.acuerdosAl(con(ac({ fecha: d(-4) }), ac({ fecha: d(-4) })), HOY), lee = (t) => L.leeRespuesta(t, lista, HOY, { proxima: d(7), personas }).respuestas.map((x) => [x.que, x.quedo]);      // hoy es martes 22 de diciembre
  for (const [t, quedo] of [['1 quedó desde el miércoles', d(-6)], ['1 ya quedó el viernes pasado', d(-4)], ['1 listo desde ayer', d(-1)], ['1 quedó antier', d(-2)], ['1 lo entregué el jueves', d(-5)], ['1 se mandó el 18 de diciembre', d(-4)], ['1 ya quedó el 18', d(-4)], ['1 ya quedó desde el 18/12', d(-4)], ['1 terminado el pasado lunes', d(-1)],
    ['1 listo hace 3 días', d(-3)], ['1 hecho desde el lunes de la semana pasada', d(-8)], ['1 ya quedó el martes pasado', d(-7)], ['1 ya quedó hoy', HOY]]) assert.deepEqual(lee(t), [['cumplido', quedo]], t);
  // no dijo cuándo, dijo dos días o puede ser más de uno: se pregunta
  for (const t of ['1 listo', '1 quedó la semana pasada', '1 ya quedó antes del viernes', '1 ya quedó el martes', '1 ya quedó el jueves y el viernes lo mandé', '1 el reporte del lunes ya quedó']) assert.deepEqual(lee(t), [['cumplido', undefined]], t);
  assert.deepEqual(lee('1 y 2 listos desde el jueves'), [['cumplido', d(-5)], ['cumplido', d(-5)]]); assert.deepEqual(lee('1 ya quedó para el jueves'), [['fecha', undefined]]);
});

test('de lo que ya venía pendiente no se dice cuándo se acordó ni se cuentan juntas que no se saben', () => {
  const x = ac({ id: 'x', fecha: d(-40), creado: d(-14) }), v = L.acuerdosAl(con(x), HOY)[0]; assert.equal(L.vieneDeAntes(v), true); assert.equal(v.juntas_vencido, 2);      // las dos que siguieron a la junta en que se anotó
  assert.equal(L.fichaDeAcuerdo(con(x), 'x', HOY).historia[0].texto, `Ya venía de antes. Era para el ${L.fechaCorta(d(-40))}.`);
  const mismo = ac({ id: 'y', fecha: d(-14), creado: d(-14) }); assert.equal(L.vieneDeAntes(L.acuerdosAl(con(mismo), HOY)[0]), false); assert.match(L.fichaDeAcuerdo(con(mismo), 'y', HOY).historia[0].texto, /^Se acordó en la junta, para el/);
});

test('una junta que sigue abierta no prueba que se vio pendiente, y pasarlo a otra fecha el día en que vencía sí', () => {
  const pregunta = (x, cerrada) => L.acuerdosAl({ ...con(ac(x)), juntas: juntas.map((j) => (j.id === 'j-7' ? { ...j, cerrada } : j)) }, HOY)[0].pudo_a_tiempo;
  assert.equal(pregunta({ fecha: d(-8) }, false), true); assert.equal(pregunta({ fecha: d(-8) }, true), false); assert.equal(pregunta({ fecha: d(-8), avances: [{ dia: d(-7), que: null, de: null, texto: '' }] }, false), false);
  assert.equal(pregunta({ fecha: d(-7), cambios: [{ dia: d(-7), fecha: d(3) }] }, true), false); assert.equal(pregunta({ fecha: d(-7) }, true), true);
  // y si se movió, no se dice que quedó después de su fecha: pudo cumplirse antes de la nueva
  const v = L.acuerdosAl(con(ac({ fecha: d(-4), cambios: [{ dia: d(-7), fecha: d(3) }], cumplido: { dia: HOY, nota: null, a_tiempo: false } })), HOY)[0]; assert.equal(L.cuandoQuedo(v, L.fechaCorta), 'después de cambiar de fecha una vez');
});

test('«2 quedó hoy» y «1 lo mandé ayer» dicen que ya se hizo', () => {
  const l = [ac({ fecha: d(3) }), ac({ fecha: d(3) })], lee = (t) => L.leeRespuesta(t, L.acuerdosAl(con(...l), HOY), HOY, { personas }).respuestas.map((x) => [x.que, x.quedo ?? x.fecha]);
  for (const t of ['1 quedó hoy', '1 listo hoy', '1 hecho hoy en la mañana']) assert.deepEqual(lee(t), [['cumplido', HOY]], t); assert.deepEqual(lee('1 lo mandé ayer'), [['cumplido', d(-1)]]);
  assert.deepEqual(lee('1 queda para hoy'), [['fecha', HOY]]); assert.deepEqual(lee('1 listo para hoy'), [['fecha', HOY]]); assert.deepEqual(lee('1 hoy lo mando'), [['fecha', HOY]]);
});

test('si las notas dicen quién toma un acuerdo que ya existe, queda a su nombre', () => {
  const guarda_ = (a, p) => L.guardaPropuestas(con({ ...a, id: 'x' }), [{ id: 'p', tipo: 'cambio_de_fecha', acuerdo: 'x', estado: 'confirmada', fecha: d(5), ...p }], 'j0', HOY).acuerdos[0], ve = (a) => { const v = L.acuerdosAl(con(a), HOY)[0]; return [v.responsable?.id ?? null, v.fecha, v.movido, v.estado]; };
  assert.deepEqual(ve(guarda_(ac({ responsable: null, fecha: null }), { toma: 'beto' })), ['beto', d(5), 0, 'abierto']); assert.deepEqual(ve(guarda_(ac({ responsable: null }), { toma: 'beto' })), ['beto', d(5), 1, 'abierto']);
  assert.deepEqual(ve(guarda_(ac({}), { toma: 'beto' })), ['beto', d(5), 1, 'abierto']); assert.deepEqual(ve(guarda_(ac({}), { toma: 'beto', fecha: d(10) })), ['beto', d(10), 0, 'abierto']); assert.deepEqual(ve(guarda_(ac({}), {})), ['ana', d(5), 1, 'abierto']);
  const x = ac({ id: 'x' }), p = (mas) => L.revisaPropuestas(con(x), [{ id: 'p', tipo: 'cambio_de_fecha', acuerdo: 'x', fecha: d(10), ...mas }], HOY).propuestas[0]; assert.deepEqual([p({}).ya_quedo, p({ toma: 'beto' }).ya_quedo, p({ otra: 'beto' }).ya_quedo], [true, false, false]); assert.equal(p({ toma: 'beto' }).responsable.id, 'beto'); assert.equal(p({ toma: 'nadie' }).responsable.id, 'ana'); assert.ok(p({ toma: 'nadie' }).avisos.some((y) => y.clase === 'toma_desconocida')); assert.ok(!p({ toma: 'beto' }).avisos.some((y) => y.clase === 'toma_desconocida'));
});

test('la historia sigue diciendo lo que faltaba el día en que se acordó, aunque ya se haya completado una parte', () => {
  const a = L.completa(ac({ id: 'x', responsable: null, fecha: null, creado: d(-14) }), HOY, { fecha: d(5) }).acuerdo, h = L.fichaDeAcuerdo(con(a), 'x', HOY).historia.map((y) => y.texto); assert.match(h.find((t) => /^Se acordó/.test(t)), /sin responsable ni fecha/); assert.ok(h.some((t) => /^Ya tiene fecha/.test(t)));
});
