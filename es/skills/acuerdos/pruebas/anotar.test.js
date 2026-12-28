// Lo que la app anota y cómo se quita: el archivo siempre dice la verdad, y al deshacer queda idéntico.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as L from '../motor/acuerdos.js';
import { separa } from '../app/anota.js';
import { loDeHoy } from '../app/vistas/contesta.js';
import { YA_EMPEZO, anota, choca, deHoy, dondeVa, idDePersona, idLibre, juntaNueva, losQueVan, porContestar, quedoReservado, quita, repone, tapa, ultimaJunta, vigente } from '../app/registro.js';
import { revisa } from '../motor/guarda.mjs';
import { paraCelular } from '../motor/reservado.mjs';
import { HOY, PAQUETE, cambia, conCarpeta, conPersona, ejemplo } from './ayudas.mjs';

const EN = { dia: HOY, junta: 'j-0323' }, datos = () => ({ version: 1, ...ejemplo(), por_revisar: null }), el = (d, id) => d.acuerdos.find((a) => a.id === id), junta = (d, id = 'j-0323') => d.juntas.find((j) => j.id === id);
const pon = (d, clase, x, en = EN) => { const r = anota(d, { clase, datos: x }, en); assert.equal(r.error, undefined, r.error); return r; }, cambios = (acuerdo, ...pasos) => ['cambios', { acuerdo, pasos }];
const texto = (x) => JSON.stringify(x), igual = (a, b) => assert.equal(texto(a), texto(b));
/** Las propuestas del ejemplo, como las deja la orden «propone». */
const propuestas = () => { const p = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo', 'propuestas.json'), 'utf8')), con = (l, k) => l.map((x, i) => ({ id: `${p.junta}-${k}${i + 1}`, ...x, estado: 'por_revisar' })); return { junta: p.junta, notas: p.notas, propuestas: con(p.propuestas, 'p'), no_tomados: con(p.no_tomados, 'c') }; };
const confirma = (d, de, mas = {}, en = EN) => { const p = d.por_revisar.propuestas.find((x) => x.id === de); return pon(d, 'propuesta', { de, propuesta: { ...p, ...mas, estado: 'confirmada' } }, en); };

test('cada cosa que se anota se quita y el registro queda idéntico', () => {
  const base = { ...datos(), por_revisar: propuestas() }, nuevo = { id: 'j-0323-m1', propia: true, tipo: 'nuevo', texto: 'Traer tres cotizaciones de tarimas.', responsable: 'oscar', fecha: '2026-03-30', es_otro: true, estado: 'confirmada' };
  const cosas = [
    cambios('a6', { que: 'mueve', fecha: '2026-04-03', detiene: null }), cambios('a5', { que: 'cumple' }), cambios('a2', { que: 'avanza', detiene: { que: 'tiempo', de: null, texto: 'Falta un turno.' } }), cambios('a7', { que: 'cancela', motivo: 'Ya no hace falta.' }), cambios('a9', { que: 'completa', responsable: 'nadia', fecha: '2026-03-30' }),
    cambios('a6', { que: 'traspasa', responsable: 'oscar', detiene: null }), cambios('a6', { que: 'reescribe', texto: 'Contar toda la madera.' }), cambios('a5', { que: 'reserva', si: true }), cambios('a3', { que: 'reabre' }), cambios('a1', { que: 'decide', texto: 'Se compra reconstruida.', de: 'elena' }), ['cambios', { varios: [{ acuerdo: 'a2', pasos: [{ que: 'cumple' }] }, { acuerdo: 'a6', pasos: [{ que: 'cumple' }] }] }],
    ['propuesta', { de: null, propuesta: nuevo }], ['propuesta', { de: 'j-0323-p1', propuesta: { ...base.por_revisar.propuestas[0], estado: 'confirmada' } }], ['fuera', { de: 'j-0323-p3' }], ['sin_notas', {}], ['personas', { nuevas: [{ id: 'wendy', nombre: 'Wendy' }] }], ['persona', { id: 'raul', campos: { nombre: 'Raúl Pineda', puesto: '' } }], ['persona', { id: 'tomas', campos: { correo: 'tomas@ejemplo.mx', trato: 'Tom' } }],
    ['falta', { persona: 'oscar', no_vino: true }], ['final', { acuerdo: 'a1' }], ['cierra', { faltaron: ['irene'] }], ['manda', { junta: 'j-0316', texto: 'uno', enviado: 'dos', cual: 'grupo', a_mano: true }], ['recuerda', { persona: 'tomas', traia: ['a2', 'a6'] }], ['junta_datos', { serie: 'Comité', ritmo: { semanas: 1, dia: 1 } }], ['empieza', { junta: juntaNueva(base, '2026-03-19', ['elena'], 'Comité de los lunes'), serie: 'Comité de los lunes' }],
  ];
  for (const [clase, x] of cosas) { const r = pon(base, clase, x); assert.notEqual(texto({ ...r.datos, anotado: null }), texto({ ...base, anotado: null }), `${clase} no cambió nada`); igual(quita(r.datos, r.id, HOY).datos, base); }
  // todas juntas, y se quitan en desorden
  let d = base; const ids = []; for (const [clase, x] of cosas.slice(0, 10).concat(cosas.slice(15, 23))) { const r = anota(d, { clase, datos: x }, EN); if (!r.error) { d = r.datos; ids.push(r.id); } } assert.ok(ids.length > 14);
  for (const id of [...ids.filter((_, i) => i % 3 === 1), ...ids.filter((_, i) => i % 3 === 0), ...ids.filter((_, i) => i % 3 === 2)]) d = quita(d, id, HOY).datos;
  igual(d, base);
});

test('lo que se quitó se puede regresar, y «Quitar lo que anotaste hoy» no toca lo de los demás', () => {
  const base = datos(), a = pon(base, ...cambios('a6', { que: 'mueve', fecha: '2026-04-03', detiene: null })), b = pon(a.datos, 'cambios', { varios: [{ acuerdo: 'a6', pasos: [{ que: 'avanza', detiene: { que: null, de: null, texto: 'Va a la mitad.' } }] }, { acuerdo: 'a2', pasos: [{ que: 'cumple' }] }] });
  const q = quita(b.datos, a.id, HOY); assert.equal(el(q.datos, 'a6').cambios.length, 0); igual(repone(q.datos, q.quitada, HOY).datos, b.datos);
  const s = pon(b.datos, 'quita', { acuerdo: 'a6' }); igual(el(s.datos, 'a6'), el(base, 'a6')); assert.equal(el(s.datos, 'a2').cumplido.dia, HOY); igual(quita(s.datos, s.id, HOY).datos, b.datos);
  assert.deepEqual(deHoy(s.datos, { ...EN, hoy: HOY }).map((x) => x.datos.varios?.map((y) => y.acuerdo)), [['a2']]);
});

test('si las órdenes o alguien más cambian algo de lo anotado, manda el archivo y solo eso deja de poderse quitar', () => {
  const base = datos(), a = pon(base, ...cambios('a6', { que: 'mueve', fecha: '2026-04-03', detiene: null })), b = pon(a.datos, ...cambios('a5', { que: 'cumple' })), ajeno = cambia(b.datos, 'a6', (x) => L.cumple(x, HOY).acuerdo);
  assert.deepEqual(vigente(ajeno, HOY).capturas.map((x) => x.id), [b.id]); assert.match(quita(ajeno, a.id, HOY).error, /cambió desde otro lado/);
  const d = quita(ajeno, b.id, HOY).datos; igual(el(d, 'a5'), el(base, 'a5')); igual(el(d, 'a6'), el(ajeno, 'a6')); assert.equal(d.anotado, undefined);
  // lo nuevo de otro lado se queda
  const mas = { ...b.datos, acuerdos: [...b.datos.acuerdos, { id: 'otro', texto: 'Uno de la IA.', responsable: 'irene', fecha: '2026-04-01', junta: 'j-0323', creado: HOY, cambios: [], cumplido: null, cancelado: null }] }; assert.ok(el(quita(mas, a.id, HOY).datos, 'otro'));
  // una propuesta que tocó dos cosas se suelta completa
  const c = { ...base, por_revisar: propuestas() }, p = confirma(c, 'j-0323-p5'), otra = cambia(p.datos, 'a7', (x) => L.cumple(x, HOY).acuerdo); assert.deepEqual(vigente(otra, HOY).capturas, []);
  // al otro día se empieza de cero, sin tocar los datos
  const n = pon(b.datos, ...cambios('a2', { que: 'cumple' }), { dia: '2026-03-24', junta: null }); assert.equal(n.datos.anotado.capturas.length, 1); assert.equal(el(n.datos, 'a5').cumplido.dia, HOY);
});

test('dos ventanas: se repite encima de lo ajeno, y si es lo mismo se dice', () => {
  const base = { ...datos(), por_revisar: propuestas() }, x = { clase: 'cambios', datos: { acuerdo: 'a6', pasos: [{ que: 'cumple' }] } };
  assert.equal(choca(base, cambia(base, 'a5', (a) => L.cumple(a, HOY).acuerdo), x), null); assert.deepEqual(choca(base, cambia(base, 'a6', (a) => L.mueve(a, HOY, '2026-04-02').acuerdo), x), { acuerdo: 'a6' });
  const p = { clase: 'propuesta', datos: { de: 'j-0323-p1', propuesta: { ...base.por_revisar.propuestas[0], estado: 'confirmada' } } }; assert.deepEqual(choca(base, confirma(base, 'j-0323-p1').datos, p), { propuesta: 'j-0323-p1' }); assert.equal(choca(base, confirma(base, 'j-0323-p3').datos, p), null);
  assert.deepEqual(choca(datos(), base, { clase: 'notas', datos: {} }), { notas: true }); assert.deepEqual(choca(base, pon(base, 'persona', { id: 'tomas', campos: { correo: 'a@b.mx' } }).datos, { clase: 'persona', datos: { id: 'tomas' } }), { persona: 'tomas' });
  // un acuerdo escrito a la vez en las dos ventanas no se encima
  const nuevo = { de: null, propuesta: { id: 'j-0323-m1', propia: true, tipo: 'nuevo', texto: 'Uno.', responsable: null, fecha: null, estado: 'confirmada' } }, uno = pon(base, 'propuesta', nuevo).datos, dos = pon(uno, 'propuesta', { de: null, propuesta: { ...nuevo.propuesta, texto: 'Otro.' } }).datos; assert.deepEqual(dos.acuerdos.slice(-2).map((a) => a.id), ['j-0323-m1', 'j-0323-m1-2']);
  assert.match(anota(cambia(base, 'a6', (a) => L.cumple(a, HOY).acuerdo), x, EN).error, /./);
});

test('las propuestas de la IA: se contestan, se recuerdan al otro día y se cierran solas', () => {
  let d = { ...datos(), por_revisar: propuestas() }; assert.equal(porContestar(d.por_revisar), 5);
  d = confirma(d, 'j-0323-p1').datos; d = pon(d, 'fuera', { de: 'j-0323-p3' }).datos; assert.equal(porContestar(d.por_revisar), 3);
  // en el repaso se le da la misma fecha que piden las notas: ya no se pregunta
  d = pon(d, ...cambios('a7', { que: 'mueve', fecha: '2026-05-11', detiene: null })).datos; assert.equal(porContestar(d.por_revisar), 2); assert.equal(d.por_revisar.propuestas[4].ya_quedo, true);
  const manana = deHoy(d, { dia: '2026-03-24', hoy: HOY, junta: 'j-0323' }); assert.deepEqual(manana.map((x) => [x.clase, x.datos.de ?? null]), [['notas', null], ['propuesta', 'j-0323-p1'], ['fuera', 'j-0323-p3']]); assert.equal(manana[1].datos.propuesta.id, 'j-0323-p1');
  d = confirma(d, 'j-0323-p2').datos; assert.equal(d.por_revisar.no_tomados[0].estado, 'por_revisar'); d = confirma(d, 'j-0323-p4').datos; assert.equal(porContestar(d.por_revisar), 0); assert.equal(d.por_revisar.no_tomados[0].estado, 'descartada');
  const c = pon(d, 'cierra', { faltaron: [] }); assert.equal(c.datos.por_revisar, null); assert.equal(junta(c.datos).cerrada, true); igual(quita(c.datos, c.id, HOY).datos, d);
  const m = L.minuta(c.datos, HOY, { junta: 'j-0323' }); assert.equal(m.nuevos.length, 2); assert.equal(m.decisiones.length, 1); assert.equal(m.movidos.length, 1);
});

test('las notas que pega la persona se guardan con lo que salió, y otras no enciman las que faltan de contestar', () => {
  const base = datos(), t = 'Óscar manda la cotización del flete el viernes\nIrene revisa las facturas vencidas para el 30 de marzo', leyo = separa(L.renglonesDeNotas(t, base.personas, HOY)), r = pon(base, 'notas', { texto: t, propias: true, ...leyo });
  assert.equal(r.datos.por_revisar.propias, true); assert.equal(porContestar(r.datos.por_revisar), 2); assert.equal(deHoy(r.datos, { ...EN, hoy: HOY })[0].id, r.id);
  const manana = { ...r.datos, juntas: r.datos.juntas.map((j) => ({ ...j, cerrada: true })).concat(juntaNueva(r.datos, '2026-03-30', ['elena'], 'Comité de los lunes')) }; assert.match(anota(manana, { clase: 'notas', datos: { texto: 'x', propuestas: [], no_tomados: [] } }, { dia: '2026-03-30', junta: 'j-2026-03-30' }).error, /otra junta/);
});

test('si dos ventanas empiezan la misma junta, la segunda se entera y no se guarda otra', () => {
  const base = { ...datos(), juntas: datos().juntas.slice(0, -1) }, x = { clase: 'empieza', datos: { junta: juntaNueva(base, HOY, ['elena'], base.serie), serie: base.serie } }, en = { dia: HOY, junta: null }, ya = anota(base, x, en).datos;
  assert.deepEqual(choca(base, ya, x), { junta: HOY }); assert.equal(choca(base, { ...base, serie: 'Otra' }, x), null); assert.equal(anota(ya, x, en).error, YA_EMPEZO); assert.match(YA_EMPEZO, /ya se empezó en otra ventana/);
});

test('la junta que se empezó por error se quita sola, no con lo que ya tiene anotado', () => {
  const base = { ...datos(), juntas: datos().juntas.slice(0, -1) }, r = pon(base, 'empieza', { junta: juntaNueva(base, HOY, ['elena'], base.serie), serie: base.serie }, { dia: HOY, junta: null }), en = { dia: HOY, junta: `j-${HOY}` }; igual(quita(r.datos, r.id, HOY).datos, base);
  const n = pon(r.datos, 'propuesta', { de: null, propuesta: { id: 'n1', propia: true, tipo: 'nuevo', texto: 'Uno.', responsable: 'irene', fecha: '2026-03-30', estado: 'confirmada' } }, en); assert.match(quita(n.datos, r.id, HOY).error, /ya tiene algo anotado/); igual(quita(quita(n.datos, n.id, HOY).datos, r.id, HOY).datos, base);
});

test('quitar lo que se anotó hoy de un acuerdo no le quita la marca de reservado', () => {
  const base = datos(), marcado = pon(base, ...cambios('a5', { que: 'reserva', si: true })).datos, con = pon(pon(marcado, ...cambios('a5', { que: 'avanza', detiene: { que: 'otro', texto: 'Falta la visita.' } })).datos, 'cambios', { varios: [{ acuerdo: 'a5', pasos: [{ que: 'mueve', fecha: '2026-04-06' }] }, { acuerdo: 'a6', pasos: [{ que: 'cumple' }] }] }).datos, r = pon(con, 'quita', { acuerdo: 'a5' });
  igual(el(r.datos, 'a5'), el(marcado, 'a5')); assert.ok(L.esReservado(el(r.datos, 'a5'))); assert.equal(el(r.datos, 'a6').cumplido.dia, HOY); assert.doesNotMatch(texto(paraCelular(r.datos)), /Mirador/); igual(quita(r.datos, r.id, HOY).datos, con);
  // en la pantalla, la marca sola no cuenta como algo que quitar; y si hoy se la quitaron, tampoco regresa con lo demás
  const e = (d) => ({ deHoy: deHoy(d, { dia: HOY, hoy: HOY, junta: 'j-0323' }) }), dos = pon(pon({ ...base, acuerdos: base.acuerdos.map((a) => (a.id === 'a5' ? { ...a, reservado: true } : a)) }, ...cambios('a5', { que: 'reserva', si: false })).datos, ...cambios('a5', { que: 'cumple' })).datos;
  assert.deepEqual([loDeHoy(e(marcado), 'a5').length, loDeHoy(e(con), 'a5').length, loDeHoy(e(r.datos), 'a5').length], [0, 2, 0]); assert.equal(L.esReservado(el(pon(dos, 'quita', { acuerdo: 'a5' }).datos, 'a5')), false);
});
test('a quien marca algo como reservado en un celular se le dice dónde quedó', () => {
  const nuevo = (mas) => ({ clase: 'propuesta', datos: { propuesta: { tipo: 'nuevo', reservado: true, ...mas } } }), c = (...pasos) => ({ clase: 'cambios', datos: { acuerdo: 'a5', pasos } });
  for (const x of [c({ que: 'reserva', si: true }), nuevo()]) assert.match(quedoReservado(x), /^Quedó reservado\. Ya solo se ve en la computadora/); for (const x of [nuevo({ tipo: 'decision' }), { clase: 'reserva_decision', datos: { junta: 'j', texto: 'x', si: true } }]) assert.match(quedoReservado(x), /^Quedó reservada\./);
  for (const x of [c({ que: 'reserva', si: false }), c({ que: 'cumple' }), nuevo({ reservado: false }), { clase: 'cierra', datos: {} }]) assert.equal(quedoReservado(x), null);
});

test('en qué junta se está: la de hoy, la que quedó abierta o la que pide la dirección', () => {
  const d = datos(), va = (dia, o) => dondeVa(d, dia, o); assert.deepEqual(va(HOY), { junta: 'j-0323', hoy: HOY }); assert.deepEqual(va('2026-03-24'), { junta: null, hoy: '2026-03-24' });
  assert.deepEqual(va('2026-03-24', { deJunta: true }), { junta: 'j-0323', hoy: HOY }); assert.deepEqual(va('2026-03-24', { cual: 'j-0316' }), { junta: 'j-0316', hoy: '2026-03-16' });
  const cerrada = { ...d, juntas: d.juntas.map((j) => ({ ...j, cerrada: true })) }; assert.equal(dondeVa(cerrada, '2026-03-24', { deJunta: true }).junta, null); assert.equal(dondeVa({ ...cerrada, por_revisar: propuestas() }, '2026-03-24', { deJunta: true }).junta, 'j-0323');
  // lo que se contesta al cerrarla otro día cuenta en ella
  const en = { dia: '2026-03-24', hoy: HOY, junta: 'j-0323' }, c = pon(pon(d, ...cambios('a9', { que: 'completa', responsable: 'nadia', fecha: '2026-03-30' }), en).datos, 'cierra', { faltaron: [] }, en); assert.deepEqual(L.minuta(c.datos, '2026-03-24', { junta: 'j-0323' }).completados.map((x) => x.id), ['a9']);
  assert.equal(deHoy(c.datos, en).length, 2); assert.equal(deHoy(c.datos, { ...en, hoy: '2026-03-24', junta: null }).length, 0);
  // un día sin junta, lo nuevo queda en la última
  const s = pon(cerrada, 'propuesta', { de: null, propuesta: { id: 'x1', propia: true, tipo: 'nuevo', texto: 'Uno que faltó.', responsable: 'irene', fecha: '2026-03-30', estado: 'confirmada' } }, { dia: '2026-03-25', junta: null }); assert.equal(el(s.datos, 'x1').junta, ultimaJunta(d, '2026-03-25').id);
  assert.match(anota({ ...d, juntas: [], acuerdos: [] }, { clase: 'propuesta', datos: { propuesta: { tipo: 'nuevo' } } }, { dia: HOY }).error, /empieza una junta/);
});

test('lo reservado se tapa, y los nombres de los números no dicen de qué trata', () => {
  let d = pon(datos(), ...cambios('a5', { que: 'reserva', si: true })).datos; d = pon(d, ...cambios('a1', { que: 'decide', texto: 'Se compra la reconstruida.', de: 'elena' })).datos; d = pon(d, 'reserva_decision', { acuerdo: 'a1', texto: 'Se compra la reconstruida.', si: true }).datos;
  const t = tapa(d); assert.deepEqual([...t.tapados], ['a5']); assert.doesNotMatch(texto(t.datos.acuerdos), /Mirador|compra la reconstruida/); assert.match(texto(tapa(d, new Set(['a5'])).datos.acuerdos), /Mirador/); assert.doesNotMatch(L.minuta(d, HOY, { junta: 'j-0323' }).texto, /Mirador|compra la reconstruida/);
  assert.equal(idDePersona(d, 'Ing. Tomás Peña'), 'tomas-2'); assert.equal(idLibre(d, 'j-0323'), 'j-0323-2');
});

test('deshacer también pasa por el guardado: una primera fecha y uno que nació hoy regresan a como estaban', conCarpeta((c) => {
  const cerrada = { ...datos(), juntas: ejemplo().juntas.map((j) => ({ ...j, cerrada: true })) }; delete cerrada.version; let d = c.guarda(cerrada), quieto = texto({ ...d, version: 0, guardado: 0 });
  for (const [clase, x] of [cambios('a9', { que: 'completa', responsable: 'nadia', fecha: '2026-04-06' }), ['propuesta', { de: null, propuesta: { id: 'n1', propia: true, tipo: 'nuevo', texto: 'Uno.', responsable: 'irene', fecha: '2026-03-30', estado: 'confirmada' } }]]) { const r = pon(d, clase, x, { dia: HOY, junta: null }); d = c.guarda(r.datos); d = c.guarda(quita(d, r.id, HOY).datos); assert.equal(texto({ ...d, version: 0, guardado: 0 }), quieto); }
  // sin eso anotado, el guardado lo sigue cuidando
  const r = pon(d, ...cambios('a9', { que: 'completa', responsable: 'nadia', fecha: '2026-04-06' }), { dia: HOY, junta: null }), { anotado, ...limpio } = r.datos; d = c.guarda(limpio); assert.ok(anotado); assert.throws(() => c.guarda({ ...d, acuerdos: d.acuerdos.map((a) => (a.id === 'a9' ? { ...a, responsable: 'oscar', traspasos: [] } : a)) }), /primer responsable/);
}));

test('las órdenes y la app trabajan sobre los mismos datos', conPersona(async ({ d, corre }) => {
  const { writeFileSync, mkdirSync } = await import('node:fs'), { abreCarpeta } = await import('../motor/guarda.mjs'); mkdirSync(join(d, 'entrada')); writeFileSync(join(d, 'entrada', 'todo.json'), texto(ejemplo())); const hoy = ['--hoy', HOY];
  assert.equal((await corre('empieza', 'entrada/todo.json', ...hoy)).codigo, 0); const c = abreCarpeta(d, { hoy: HOY });
  assert.equal((await corre('propone', 'acuerdos/ejemplo/propuestas.json', ...hoy)).codigo, 0); let x = c.guarda(confirma(c.lee(), 'j-0323-p1').datos);
  assert.match((await corre('estado', '--todo', ...hoy)).sale, /falta contestar 4 propuestas y 1 comentario en la app[\s\S]*40 sillas/); assert.equal((await corre('propone', 'acuerdos/ejemplo/propuestas.json', ...hoy)).codigo, 1);
  assert.equal((await corre('propone', 'acuerdos/ejemplo/propuestas.json', '--encima', ...hoy)).codigo, 0); x = c.lee(); assert.equal(porContestar(x.por_revisar), 4); assert.equal(vigente(x, HOY).capturas.length, 1);      // la que se confirmó no se vuelve a preguntar, y todavía se puede quitar
  const r = pon(x, ...cambios('a6', { que: 'cumple' })); c.guarda(r.datos); assert.equal((await corre('deshaz', ...hoy)).codigo, 0); assert.equal(el(c.lee(), 'a6').cumplido, null); assert.equal(vigente(c.lee(), HOY).capturas.length, 1);
}));

// ───────────── Que la app no diga de nadie algo que no es cierto ─────────────

test('el día en que se anota y lo que se contestó van aparte, y deshacer regresa los dos', () => {
  const base = datos(), hizo = (como) => el(pon(base, ...cambios('a2', { que: 'cumple', ...como })).datos, 'a2').cumplido;
  assert.deepEqual(hizo({ a_tiempo: true }), { dia: HOY, nota: null, a_tiempo: true }); assert.deepEqual(hizo({ a_tiempo: false }), { dia: HOY, nota: null, a_tiempo: false }); assert.deepEqual(hizo({ quedo: '2026-03-14' }), { dia: HOY, nota: null, quedo: '2026-03-14' }); assert.deepEqual(hizo({}), { dia: HOY, nota: null });
  const r = pon(base, ...cambios('a2', { que: 'cumple', a_tiempo: true })), m = L.minuta(r.datos, HOY, { junta: 'j-0323' });
  assert.ok(m.cumplidos.some((x) => x.id === 'a2')); assert.match(m.texto, /Bajar a tres días[^\n]*a tiempo/i); assert.doesNotMatch(m.texto, /Bajar a tres días[^\n]*(después de su fecha|23 mar)/);      // sale en la minuta de hoy, sin decir que quedó tarde
  const van = (d) => L.porPersona(d, HOY).equipo.a_tiempo; assert.deepEqual([van(r.datos) - van(base), van(pon(base, ...cambios('a2', { que: 'cumple', a_tiempo: false })).datos) - van(base)], [1, 0]); igual(quita(r.datos, r.id, HOY).datos, base);
});
test('una propuesta de «ya se hizo» que sale de las notas guarda lo mismo', () => {
  const notas = 'Tomás ya bajó a tres días la entrega de comedores', p = { id: 'j-0323-p1', tipo: 'cumplido', acuerdo: 'a2', texto: null, cita: notas }, d = { ...datos(), por_revisar: { junta: 'j-0323', notas, propuestas: [{ ...p, estado: 'por_revisar' }], no_tomados: [] } };
  assert.deepEqual(el(confirma(d, 'j-0323-p1', { a_tiempo: true }).datos, 'a2').cumplido, { dia: HOY, nota: null, a_tiempo: true }); assert.deepEqual(el(confirma(d, 'j-0323-p1', { quedo: '2026-03-16' }).datos, 'a2').cumplido, { dia: HOY, nota: null, quedo: '2026-03-16' }); assert.deepEqual(el(confirma(d, 'j-0323-p1').datos, 'a2').cumplido, { dia: HOY, nota: null });
});
test('a quien se agrega desde las notas no se le cuenta como que fue ni como que faltó, hasta que alguien lo marca', () => {
  const base = datos(), con = pon(base, 'personas', { nuevas: [{ id: 'cuca', nombre: 'Doña Cuca' }] }), donde = (d, id) => [junta(d, id).asistentes.includes('cuca'), junta(d, id).faltaron.includes('cuca')];
  assert.ok(con.datos.personas.some((p) => p.id === 'cuca')); assert.deepEqual(donde(con.datos), [false, false]); assert.ok(revisa(con.datos).length === 0); igual(quita(con.datos, con.id, HOY).datos, base);
  const cerrada = pon(con.datos, 'cierra', { faltaron: ['irene'] }).datos; assert.deepEqual(donde(cerrada), [false, false]); assert.doesNotMatch(L.minuta(cerrada, HOY, { junta: 'j-0323' }).texto, /(Asistieron|Falt)[^\n]*Cuca/);
  // en la que sigue no viene marcada, y tampoco sale entre quienes faltaron
  const sigue = juntaNueva(cerrada, '2026-03-30', base.personas.map((p) => p.id), 'Comité de los lunes'); assert.deepEqual([sigue.asistentes.length, sigue.faltaron], [5, []]); assert.deepEqual(losQueVan(cerrada), base.personas.map((p) => p.id));
  // si alguien la marca, desde ahí es una más del comité
  const vino = { ...cerrada, juntas: [...cerrada.juntas, juntaNueva(cerrada, '2026-03-30', ['elena', 'cuca'], 'Comité de los lunes')] }; assert.ok(vino.juntas.at(-1).asistentes.includes('cuca')); assert.ok(losQueVan(vino).includes('cuca')); assert.ok(juntaNueva(vino, '2026-04-06', ['elena'], 'Comité de los lunes').faltaron.includes('cuca'));
});
test('en una junta sin lista, marcar que alguien faltó no pone a quien solo salió en las notas', () => {
  const base = datos(), d = { ...base, personas: [...base.personas, { id: 'cuca', nombre: 'Doña Cuca', de_notas: true }], juntas: base.juntas.map((j) => (j.id === 'j-0323' ? { ...j, asistentes: [], faltaron: [] } : j)) }, j = junta(pon(d, 'falta', { persona: 'oscar', no_vino: true }).datos);
  assert.deepEqual([j.asistentes, j.faltaron], [['elena', 'tomas', 'nadia', 'irene'], ['oscar']]);
});

test('a un celular no le llega lo anotado', () => { const r = pon(datos(), ...cambios('a5', { que: 'reserva', si: true })), t = paraCelular(r.datos); assert.equal(t.anotado, undefined); assert.doesNotMatch(texto(t), /Mirador/); });
