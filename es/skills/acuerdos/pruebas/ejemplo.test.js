// La empresa de ejemplo del paquete, con sus cifras hechas a mano. Si cambias algo y esto falla, la cuenta ya no es la misma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../motor/acuerdos.js';
const lee = (n) => JSON.parse(readFileSync(new URL(`../ejemplo/${n}`, import.meta.url), 'utf8')), HOY = '2026-03-23', datos = lee('datos.json');

test('la junta del 23 de marzo: 5 sin cumplir, 2 atrasados y uno sin responsable', () => {
  const j = L.juntaDeHoy(datos, HOY); assert.equal(j.cifras.sin_cumplir.valor, 5); assert.deepEqual(j.cifras.atrasados.de.flatMap((x) => x.acuerdos).sort(), ['a1', 'a2']); assert.equal(j.esperan_decision.total, 1); assert.equal(j.proxima_junta, '2026-03-30');
  const e = L.acuerdosPorEstado(datos, HOY).grupos; assert.deepEqual(e.find((g) => g.clave === 'por_completar').acuerdos.map((x) => x.id), ['a9']);
});
test('el repaso: persona por persona, lo atrasado primero; la tienda en línea no toca todavía', () => {
  const r = L.repaso(datos, HOY); assert.deepEqual(r.lista.map((x) => x.acuerdo.id).sort(), ['a1', 'a2', 'a5', 'a6', 'a9']); assert.ok(['a1', 'a2'].includes(r.lista[0].acuerdo.id)); assert.equal(r.despues, 1);
});
test('a tiempo: vencieron cuatro y uno se cumplió en su fecha original; lo cancelado no cuenta', () => {
  const q = L.porPersona(datos, HOY).equipo; assert.deepEqual([q.a_tiempo, q.vencieron], [1, 4]);
});
test('las notas: ninguna propuesta se guarda sola, y al confirmar quedan tres nuevos, una decisión y un cambio de fecha', () => {
  const p = lee('propuestas.json'), l = p.propuestas.map((x, i) => ({ ...x, id: `p${i}` })), r = L.revisaPropuestas(datos, l, HOY, { notas: p.notas }); assert.equal(r.propuestas.length, 5); assert.equal(r.sin_cita, 0);
  assert.equal(L.guardaPropuestas(datos, l, 'j-0323', HOY, { notas: p.notas }).guardados.length, 0);
  const g = L.guardaPropuestas(datos, l.map((x) => ({ ...x, estado: 'confirmada', es_otro: true })), 'j-0323', HOY, { notas: p.notas }); assert.deepEqual([g.guardados.length, g.movidos, g.por_completar.length], [3, ['a7'], 1]);
  // la decisión de la sierra se queda en su acuerdo, que deja de esperar a Elena, y sale en la minuta de esa junta
  const m = L.minuta({ ...datos, acuerdos: g.acuerdos }, HOY, { junta: 'j-0323' }); assert.equal(g.decisiones.length + m.decisiones.length, 1); assert.equal(L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY).find((x) => x.id === 'a1').detiene, null);
  assert.equal(L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY).find((x) => x.id === 'a7').fecha, '2026-05-11');
});
