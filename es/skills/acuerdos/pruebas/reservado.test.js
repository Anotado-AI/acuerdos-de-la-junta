// Lo que imprime una orden lo lee la IA. Aquí se corren todas, también las que terminan en error, con la empresa de ejemplo y varias cosas reservadas, y falla si sale el texto de una.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as L from '../motor/acuerdos.js';
import { HOY, PAQUETE, cambia, conPersona, ejemplo, libre } from './ayudas.mjs';

const SECRETO = /finiquito|notari|pino|sucursal|bono|abogad|demanda/i;
const reservado = { id: 'r1', texto: 'Preparar el finiquito del jefe de almacén.', responsable: 'oscar', fecha: '2026-03-13', junta: 'j-0309', creado: '2026-03-09', reservado: true, cambios: [], avances: [{ dia: '2026-03-16', que: 'persona', de: 'elena', texto: 'Falta la cita con el notario.' }], cumplido: null, cancelado: null };
/** Un acuerdo que nació reservado, otro que se reservó después de salir en una minuta, una decisión reservada de la junta y otra sobre un acuerdo que sí se ve. */
function datos() {
  const d = ejemplo(), texto = L.minuta(d, '2026-03-16', { junta: 'j-0316', anio: false }).texto; assert.match(texto, /pino/);
  const juntas = d.juntas.map((j) => (j.id === 'j-0316' ? { ...j, mandada: { dia: j.fecha, texto, enviado: texto } } : j.id === 'j-0309' ? { ...j, decisiones: [{ id: 'd1', texto: 'Se cierra la sucursal del centro.', reservado: true }] } : j));
  const otros = cambia(cambia(d, 'a6', (a) => L.reserva(a, HOY).acuerdo), 'a2', (a) => L.reservaDecision(L.decide(a, '2026-03-16', { texto: 'Se le quita el bono.', de: 'elena', trato: 'Elena' }).acuerdo, 'Se le quita el bono.'));
  return { ...d, juntas, acuerdos: [...otros.acuerdos, reservado] };
}
/** Las notas de ejemplo con cuatro propuestas más: una reservada a la que le falta todo, dos que hablan de un acuerdo reservado sin decirlo y una decisión reservada. */
function notas() {
  const p = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo', 'propuestas.json'), 'utf8')), cita = 'Ver a un abogado por la demanda y mover el finiquito al 30', mas = [
    { tipo: 'nuevo', texto: 'Ver a un abogado por la demanda.', responsable: null, fecha: null, pregunta: '¿Quién ve al abogado de la demanda?', pregunta_por: 'responsable', reservado: true },
    { tipo: 'cambio_de_fecha', acuerdo: 'r1', texto: null, fecha: '2026-03-30' }, { tipo: 'cancelacion', acuerdo: 'r1', texto: null }, { tipo: 'decision', acuerdo: 'a1', texto: 'Se paga la demanda.', reservado: true }];
  return { ...p, notas: `${p.notas}- ${cita}\n`, propuestas: [...p.propuestas, ...mas.map((x) => ({ ...x, cita }))], no_tomados: [{ cita: 'El bono, luego', reservado: true }] };
}

test('ninguna orden enseña lo reservado, tampoco cuando falla', { timeout: 120000 }, conPersona(async ({ corre, prende, d }) => {
  const corrieron = new Set(), pon = (n, x) => { writeFileSync(join(d, n), typeof x === 'string' ? x : JSON.stringify(x)); return n; };
  const ve = async (codigo, ...x) => { corrieron.add(x[0]); const r = await corre(...x, '--hoy', HOY), t = `${r.sale}${r.mal}`; assert.doesNotMatch(t, SECRETO, `«${x.join(' ')}» enseñó algo reservado`); assert.equal(r.codigo, codigo, `«${x.join(' ')}»: ${t}`); assert.ok(t.trim(), x.join(' ')); assert.doesNotMatch(t, /undefined|\bnull\b|\[object|is not|Cannot|Unexpected|ENOENT/, x.join(' ')); return t; };
  const D = datos(), N = notas(), roto = pon('roto.json', `{ "acuerdos": [{ "texto": finiquito del jefe`), cortado = pon('cortado.json', JSON.stringify(D, null, 1).slice(0, -40)), forma = pon('forma.json', { personas: 'el bono', juntas: 'la demanda', acuerdos: 'el finiquito' });
  const mal = pon('mal.json', { ...D, acuerdos: [...D.acuerdos, { ...reservado, id: 'r2', fecha: 'cuando firme el finiquito', cambios: [{ dia: 'tras el bono', fecha: 'el abogado dirá' }], avances: [{ dia: HOY, que: 'el notario', de: 'nadie' }], cumplido: { dia: 'con el notario' }, cancelado: { dia: 'ya sin bono', motivo: '' } }, { ...D.acuerdos[1], id: 'a2-b', decisiones: [{ dia: 'antes del bono', texto: 'Se le quita el bono.', reservado: true }] }, { ...reservado, texto: '' }] });

  await ve(1, 'empieza'); for (const x of [roto, cortado, forma, mal, 'no_esta.json']) await ve(1, 'empieza', x); await ve(1, 'estado'); assert.match(await ve(0, 'empieza', pon('datos.json', D)), /10 acuerdos/); await ve(1, 'empieza', 'datos.json');
  // lo que la app deja en `anotado` repite el texto de lo que se tocó hoy
  const f = join(d, 'datos', 'acuerdos.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), anotado: { dia: HOY, capturas: [{ id: 'c1', clase: 'cambios', datos: { acuerdo: 'r1', pasos: [{ que: 'avanza', texto: 'Ya hay cita con el notario.' }] }, hoy: HOY, junta: 'j-0316' }], antes: { 'acuerdos/r1': { era: reservado } } } }));
  await ve(0, 'valida'); for (const x of [roto, cortado, forma, mal]) await ve(1, 'valida', x); assert.match(await ve(1, 'valida', mal), /Acuerdo r2, su fecha: lo que trae no es una fecha/);
  for (const x of [roto, cortado, forma, mal, 'datos.json']) await ve(1, 'agrega', x); await ve(0, 'agrega', pon('mas.json', { acuerdos: [{ ...reservado, id: 'r3' }] })); await ve(0, 'deshaz');

  for (const x of [roto, forma, pon('sin_junta.json', { ...N, junta: 'otra' }), pon('sin_notas.json', { ...N, notas: '' }), pon('sin_cita.json', { ...N, propuestas: N.propuestas.map(({ cita, ...y }) => y) })]) await ve(1, 'propone', x);
  assert.match(await ve(0, 'propone', pon('ajena.json', { ...N, no_tomados: [], propuestas: [{ ...N.propuestas[5], cita: 'el abogado ya vio la demanda' }] })), /1 no se guardaron/);
  const dijo = await ve(0, 'propone', pon('notas.json', N)); assert.match(dijo, /Revisar las quejas de barniz/); for (const n of [6, 7, 8]) assert.match(dijo, new RegExp(`- \\[j-0323-p${n}\\] Es reservada`)); await ve(1, 'propone', 'notas.json'); await ve(0, 'propone', 'notas.json', '--encima');

  await ve(0, 'estado'); const todo = await ve(0, 'estado', '--todo'); assert.match(todo, /- \[a1\] Cotizar la sierra/); assert.match(todo, /Además hay 2 acuerdos reservados y 2 decisiones reservadas, que no están en estas cuentas\. Lo que dicen se ve en la app\./); assert.doesNotMatch(todo, /\[(r1|a6)\]/);
  assert.match(await ve(0, 'minuta', 'j-0316'), /Aquí no sale lo reservado, que son \d cosas\. Se ve en la app\./); for (const j of [...D.juntas.map((x) => x.id), 'no-existe']) await ve(0, 'minuta', j); await ve(0, 'minuta');
  for (const p of D.personas) await ve(0, 'recordatorio', p.id); await ve(1, 'recordatorio', 'Nadie'); await ve(1, 'recordatorio');

  await ve(0, 'acceso'); await ve(0, 'acceso', '--wifi'); await ve(1, 'abre', '--puerto', 'x'); corrieron.add('abre'); for (const x of [[], ['--wifi']]) { const y = await prende('abre', '--puerto', String(await libre()), ...x); assert.doesNotMatch(y.sale, SECRETO); }
  const lista = join(d, 'respaldos/acuerdos/lista_de_la_app.json'), ultima = join(d, 'respaldos/acuerdos', JSON.parse(readFileSync(lista, 'utf8')).copias.at(-1).archivo); for (const x of [ultima, lista]) for (const y of [JSON.stringify(D), '{"texto": finiquito']) { writeFileSync(x, y); await ve(1, 'deshaz'); }
  writeFileSync(f, '{"texto": finiquito'); for (const x of ['estado', 'valida', 'minuta', 'recordatorio', 'deshaz', 'acceso', 'abre']) await ve(1, x);

  await ve(0, 'ayuda'); await ve(1, 'otra'); const hay = [...readFileSync(join(PAQUETE, 'motor', 'orden.mjs'), 'utf8').matchAll(/^ {2}(?:async )?(\w+)\(\) \{/gm)].map((x) => x[1]); assert.ok(hay.length >= 10); assert.deepEqual(hay.filter((x) => !corrieron.has(x)), [], 'falta probar una orden');
}));
