// node --test pruebas/*.test.js     Los casos de REGLAS.md, con sus cuentas a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../motor/acuerdos.js';

const HOY = '2026-12-22';      // martes
const d = (n) => L.sumaDias(HOY, n);
const personas = [{ id: 'ana', nombre: 'Ana Ruiz Lara', area: 'Ventas' }, { id: 'beto', nombre: 'Beto Sosa Díaz', area: 'Compras' }, { id: 'caro', nombre: 'Carolina Paz Gil', area: 'Finanzas' }];
const juntas = [-14, -7, 0].map((n) => ({ id: `j${n}`, serie: 'Comité', fecha: d(n), asistentes: ['ana', 'beto'], faltaron: ['caro'], cerrada: n < 0 }));
let serial = 0;
const ac = (x) => ({ id: `a${(serial += 1)}`, texto: 'Algo.', responsable: 'ana', fecha: d(10), junta: 'j-14', creado: d(-60), cambios: [], cumplido: null, cancelado: null, ...x });
const con = (...acuerdos) => ({ juntas, personas, acuerdos });
const uno = (x, hoy = HOY) => L.acuerdosAl(con(ac(x)), hoy)[0];
const id = (v) => v.map((a) => a.id);
const sumaBien = (c) => assert.equal(c.de.reduce((s, p) => s + p.valor, 0), c.valor);

test('1. sin responsable o sin fecha queda por completar y no cuenta como abierto', () => {
  const datos = con(ac({ id: 'x', responsable: null }), ac({ id: 'y', fecha: null }), ac({ id: 'z', responsable: '', fecha: '2026-02-30' }), ac({ id: 'ok' }));
  const v = Object.fromEntries(L.acuerdosAl(datos, HOY).map((a) => [a.id, a]));
  assert.deepEqual([v.x.estado, v.y.estado, v.z.estado, v.ok.estado], ['por_completar', 'por_completar', 'por_completar', 'abierto']);
  assert.deepEqual([v.x.falta, v.y.falta, v.z.falta], [['responsable'], ['fecha'], ['responsable', 'fecha']]);
  const j = L.juntaDeHoy(datos, HOY);
  assert.equal(j.cifras.sin_cumplir.valor, 1);
  assert.equal(j.frase, 'Queda 1 acuerdo sin cumplir y va en tiempo. A otros 3 les falta responsable o fecha.');
  assert.equal(L.porPersona(datos, HOY).personas.find((p) => p.persona.id === 'ana').abiertos.valor, 1);
});

test('sin responsable y con fecha pasada sigue por completar, no atrasado', () => assert.equal(uno({ responsable: null, fecha: d(-5) }).atrasado, false));

test('2. con fecha de ayer está atrasado; con fecha de hoy vence hoy', () => {
  const ayer = uno({ fecha: d(-1) }), hoy = uno({ fecha: d(0) });
  assert.deepEqual([ayer.estado, ayer.atrasado, ayer.dias_de_atraso, ayer.detalle], ['abierto', true, 1, 'Era para ayer.']);
  assert.deepEqual([hoy.atrasado, hoy.dias_para_vencer, hoy.detalle], [false, 0, 'Vence hoy.']);
});

test('3. movido dos veces y cumplido en su tercera fecha: cumplido, pero no a tiempo', () => {
  const x = { fecha: d(-30), cambios: [{ dia: d(-30), fecha: d(-20) }, { dia: d(-20), fecha: d(-10) }], cumplido: { dia: d(-10), nota: null } };
  const v = uno(x);
  assert.deepEqual([v.estado, v.a_tiempo, v.movido, v.fecha_original, v.fecha], ['cumplido', false, 2, d(-30), d(-10)]);
  assert.equal(v.detalle, 'Se cumplió el sáb 12 dic, después de cambiar de fecha dos veces.');
  const c = L.porPersona(con(ac(x)), HOY).equipo;
  assert.deepEqual([c.a_tiempo, c.vencieron], [0, 1]);
});

test('adelantar la fecha no castiga: la cuenta usa la fecha que se acordó primero', () => {
  const x = { fecha: d(5), cambios: [{ dia: d(-20), fecha: d(-3) }] }, c = (cumplido) => L.porPersona(con(ac({ ...x, cumplido })), HOY).equipo;
  assert.equal(uno({ ...x, cumplido: { dia: d(-2) } }).a_tiempo, true);
  assert.deepEqual([c({ dia: d(-2) }).vencieron, c({ dia: d(-2) }).antes_de_vencer.valor, uno(x).atrasado], [0, 1, true]);
});

test('4. cumplió 5 de 8 a tiempo', () => {
  // Le vencieron ocho: cinco a tiempo (uno el mero día), uno tarde, uno movido y luego cumplido, y uno que sigue abierto.
  const listo = (fecha, dia, mas = {}) => ac({ fecha: d(fecha), cumplido: { dia: d(dia) }, ...mas });
  const datos = con(
    listo(-50, -51), listo(-40, -40), listo(-30, -33), listo(-20, -21), listo(-1, -2),
    listo(-25, -22), listo(-35, -15, { cambios: [{ dia: d(-35), fecha: d(-14) }] }), ac({ fecha: d(-9) }),
    // Estos no entran: venció hace más de ocho semanas, vence hoy, se canceló, ya se cumplió pero no vencía, y uno de otra persona.
    listo(-57, -57), ac({ fecha: d(0) }), ac({ fecha: d(-12), cancelado: { dia: d(-13), motivo: 'Ya no hace falta' } }), listo(6, -3), listo(-5, -5, { responsable: 'beto' }),
  );
  const r = L.porPersona(datos, HOY), ana = r.personas.find((p) => p.persona.id === 'ana'), c = ana.cumplimiento;
  assert.equal(c.frase, 'cumplió 5 de 8 a tiempo');
  assert.deepEqual(c.de.map((p) => [p.que, p.valor]), [['A tiempo', 5], ['Cumplidos tarde', 1], ['Cumplidos tras cambiar de fecha', 1], ['Vencieron y siguen sin cumplirse', 1]]);
  sumaBien({ valor: c.vencieron, de: c.de });
  assert.equal(c.antes_de_vencer.valor, 1);
  assert.deepEqual([ana.abiertos.valor, ana.atrasados, ana.cancelados], [2, 1, 1]);
  assert.equal(r.equipo.frase, 'Entre todos cumplieron 6 de 9 a tiempo');
  assert.deepEqual(r.sin_acuerdos.map((p) => p.id), ['caro']);
});

test('la orilla de las ocho semanas: hace 56 días entra y hace 57 no', () => {
  const n = (dia) => L.porPersona(con(ac({ fecha: d(dia), cumplido: { dia: d(dia) } })), HOY).equipo.vencieron;
  assert.deepEqual([n(-57), n(-56), n(-1), n(0)], [0, 1, 1, 0]);
});

test('mover la fecha hacia adelante no saca al acuerdo de «le vencieron»', () => {
  const c = L.porPersona(con(ac({ fecha: d(-3), cambios: [{ dia: d(-3), fecha: d(20) }] })), HOY).personas[0];
  assert.deepEqual([c.atrasados, c.abiertos.valor, c.cumplimiento.frase], [0, 1, 'cumplió 0 de 1 a tiempo']);
});

test('un abierto muy viejo sigue contando como abierto aunque pasen más de ocho semanas', () => {
  const c = L.porPersona(con(ac({ creado: d(-200), fecha: d(-190) })), HOY).personas[0];
  assert.deepEqual([c.abiertos.valor, c.atrasados, c.cumplimiento.vencieron, c.cumplimiento.frase], [1, 1, 0, 'todavía no le vence ninguno']);
});

test('por persona va primero quien trae más atrasados, como en el repaso; después por pendientes y por orden alfabético', () => {
  const r = L.porPersona(con(ac({ responsable: 'caro' }), ac({ responsable: 'beto', fecha: d(-9) }), ac({ responsable: 'ana' }), ac({ responsable: 'caro' })), HOY);
  assert.deepEqual(r.personas.map((p) => p.persona.id), ['beto', 'caro', 'ana']);
});

test('5. el orden de «Junta de hoy» con los cuatro grupos', () => {
  const datos = con(
    ac({ id: 'vence2', fecha: d(6) }), ac({ id: 'incompleto', fecha: null }), ac({ id: 'despues', fecha: d(7) }), ac({ id: 'vence1', fecha: d(0) }),
    ac({ id: 'ana_nuevo', fecha: d(-2) }), ac({ id: 'beto_medio', responsable: 'beto', fecha: d(-9) }),
    ac({ id: 'ana_viejo', fecha: d(-40), cambios: [{ dia: d(-40), fecha: d(-1) }] }),
    ac({ id: 'cumplido_antes', cumplido: { dia: d(-7) } }), ac({ id: 'cumplido_hoy', cumplido: { dia: d(0) } }), ac({ id: 'cumplido', cumplido: { dia: d(-6) } }),
    ac({ id: 'cancelado', cancelado: { dia: d(-3), motivo: 'x' } }),
  );
  const j = L.juntaDeHoy(datos, HOY);
  assert.deepEqual(j.grupos.map((g) => g.clave), ['atrasados', 'vencen', 'cumplidos', 'por_completar']);
  assert.deepEqual(j.grupos[0].por_responsable.map((g) => [g.responsable.id, id(g.acuerdos)]), [['ana', ['ana_viejo', 'ana_nuevo']], ['beto', ['beto_medio']]]);
  assert.deepEqual(j.grupos.slice(1).map((g) => id(g.acuerdos)), [['vence1', 'vence2'], ['cumplido_hoy', 'cumplido'], ['incompleto']]);
  assert.deepEqual(id(j.despues.acuerdos), ['despues']);
  assert.equal(j.mas_viejo.acuerdo.id, 'ana_viejo');
  assert.deepEqual([j.cifras.sin_cumplir.valor, j.cifras.atrasados.valor, j.cifras.registrados.valor], [6, 3, 11]);
  Object.values(j.cifras).forEach(sumaBien);
});

test('6. la minuta trae lo cancelado con su motivo, y a los que faltaron', () => {
  const datos = con(ac({ id: 'c', texto: 'Abrir los domingos', cancelado: { dia: d(-7), motivo: 'No llegó nadie' } }), ac({ id: 'n', junta: 'j-7', creado: d(-7), texto: 'Llamar al banco.', responsable: null }), ac({ id: 'p', texto: 'Cotizar.' }), ac({ id: 'futuro', junta: 'j0', creado: d(0) }));
  const m = L.minuta(datos, HOY);
  assert.equal(m.junta.id, 'j-7');
  assert.deepEqual([id(m.nuevos), id(m.pendientes), id(m.cumplidos), id(m.cancelados)], [['n'], ['p'], [], ['c']]);
  assert.match(m.texto, /Ya no van \(1\)\n- Abrir los domingos\. Ana Ruiz Lara\. Motivo: No llegó nadie\./);
  assert.ok(m.texto.indexOf('Faltó: Carolina Paz Gil.') < m.texto.indexOf('Ya no van (1)'), 'quién faltó va arriba');
  assert.ok(m.texto.indexOf('Asistieron: Ana Ruiz Lara y Beto Sosa Díaz.') > m.texto.indexOf('Ya no van (1)'), 'quién asistió va al final');
  assert.match(m.texto, /- Llamar al banco\. Sin responsable, para el vie 1 ene\./);
  assert.doesNotMatch(L.minuta(datos, HOY, { junta: 'j0' }).texto, /No llegó nadie/);      // ya salió en la anterior
});

test('la minuta de una junta pasada queda como estaba ese día', () => {
  const datos = con(ac({ id: 'x', fecha: d(-10), cambios: [{ dia: d(-3), fecha: d(9) }], cumplido: { dia: d(-1) } }));
  const m = L.minuta(datos, HOY, { junta: 'j-7' });
  assert.deepEqual([id(m.atrasados), m.atrasados[0].atrasado, m.atrasados[0].movido], [['x'], true, 0]);
  assert.deepEqual(id(L.minuta(datos, HOY, { junta: 'j0' }).cumplidos), ['x']);
});

test('7. sin juntas ni acuerdos cada pantalla dice cómo empezar', () => {
  for (const nada of [{}, { juntas: [], acuerdos: [], personas: [] }]) {
    const j = L.juntaDeHoy(nada, HOY);
    assert.deepEqual([j.vacio.clave, j.vacio.accion, j.vacio.va, j.frase, j.mas_viejo, j.cifras.registrados.valor], ['sin_nadie', 'Agregar personas', 'personas', null, null, 0]);
    const a = L.acuerdosPorEstado(nada, HOY).vacio, b = L.juntaDeHoy({ ...nada, personas }, HOY).vacio, c = L.minuta(nada, HOY).vacio;      // el botón lleva a lo que nombra
    assert.deepEqual([a.clave, a.va, b.clave, b.accion, b.va], ['sin_nadie', 'personas', 'sin_juntas', 'Empezar una junta', 'nueva']);
    assert.equal(L.porPersona(nada, HOY).vacio.clave, 'sin_personas');
    assert.deepEqual([c.clave, c.accion, c.va], ['sin_minuta', 'Empezar una junta', 'nueva']);
    assert.deepEqual(L.recordatorios(nada, HOY), []);
    assert.equal(L.queCambio(nada, d(-7), HOY).frase, 'No cambió nada.');
    assert.equal(L.revisaPropuestas(nada, [], HOY).frase, 'No hay acuerdos por revisar.');
    assert.equal(L.fechasRapidas(nada, HOY)[0].fecha, d(7));
  }
  const x = L.juntaDeHoy(con(), HOY).vacio; assert.deepEqual([x.clave, x.accion, x.va], ['sin_acuerdos', 'Anotar acuerdos', 'nueva']);
});

test('las frases de apertura con uno, con todos atrasados y con nada pendiente', () => {
  const f = (...x) => L.juntaDeHoy(con(...x.map(ac)), HOY).frase;
  assert.equal(f({ fecha: d(-1) }), 'Queda 1 acuerdo sin cumplir y está atrasado.');
  assert.equal(f({ fecha: d(-1) }, {}), 'Quedan 2 acuerdos sin cumplir y 1 está atrasado.');
  assert.equal(f({ fecha: d(-1) }, { fecha: d(-2) }), 'Quedan 2 acuerdos sin cumplir y todos están atrasados.');
  assert.equal(f({ cumplido: { dia: d(-1) } }), 'No queda ningún acuerdo sin cumplir.');
  // la misma cola en el orden del día, en Hoy, en Personas y en la hoja impresa
  assert.deepEqual([[0, 0], [0, 3], [1, 1], [1, 3], [2, 3], [2, 2]].map(([tarde, de]) => L.yAtrasados(tarde, de)), ['', '', ' y está atrasado', ' y 1 está atrasado', ' y 2 están atrasados', ' y todos están atrasados']);
});

test('cancelar pide motivo, mover deja rastro y nada cambia el acuerdo que recibe', () => {
  const a = ac({ fecha: d(-1) }), copia = structuredClone(a);
  assert.match(L.cancela(a, HOY, '  ').error, /Escribe por qué/);
  assert.equal(L.cancela(a, HOY, 'Ya no').acuerdo.cancelado.motivo, 'Ya no');
  const m = L.mueve(a, HOY, d(5)).acuerdo;
  assert.deepEqual([m.fecha, m.cambios], [d(-1), [{ dia: HOY, fecha: d(5) }]]);
  assert.match(L.mueve(m, HOY, d(5)).error, /misma fecha/);
  assert.match(L.mueve(a, HOY, d(-3)).error, /ya pasó/);
  const c = L.cumple(a, HOY, 'Quedó en acta').acuerdo;
  assert.equal(c.cumplido.nota, 'Quedó en acta');
  assert.match(L.cumple(c, HOY).error, /ya se cumplió/);
  assert.equal(L.reabre(c).acuerdo.cumplido, null);
  assert.deepEqual(a, copia);
});

test('completar pone lo que falta y no cuenta como mover la fecha', () => {
  const a = ac({ fecha: null }), b = L.completa(a, HOY, { fecha: d(4) }).acuerdo, v = L.acuerdosAl(con(b), HOY)[0];
  assert.deepEqual([v.estado, v.movido, v.fecha_original], ['abierto', 0, d(4)]);
  assert.equal(L.acuerdosAl(con(b), HOY, { corte: d(-1) })[0].estado, 'por_completar');
  const q = L.queCambio(con(b), d(-7), HOY);
  assert.deepEqual([q.abiertos.antes, q.abiertos.ahora], [0, 1]);
  assert.match(L.completa(b, HOY, {}).error, /no le falta nada/);
});

test('qué cambió: los dos saldos llegan a lo que hay hoy', () => {
  const datos = con(
    ac({ fecha: d(-20), cumplido: { dia: d(-2) } }), ac({ fecha: d(-20), cancelado: { dia: d(-2), motivo: 'x' } }), ac({ fecha: d(-20), cambios: [{ dia: d(-2), fecha: d(9) }] }),
    ac({ fecha: d(-3) }), ac({ fecha: d(3), creado: d(-7) }), ac({ fecha: d(-4), creado: d(-7), cumplido: { dia: d(-5) } }), ac({ fecha: null, cumplido: { dia: d(-1) } }), ac({ fecha: null, creado: d(-7) }),
  );
  const q = L.queCambio(datos, d(-7), HOY), j = L.juntaDeHoy(datos, HOY);
  assert.deepEqual([q.abiertos.antes, q.abiertos.pasos.map((p) => p.valor), q.abiertos.ahora], [4, [2, 2, 1], 3]);
  assert.deepEqual([q.atrasados.antes, q.atrasados.pasos.map((p) => p.valor), q.atrasados.ahora], [3, [1, 1, 1, 1], 1]);
  assert.deepEqual([q.abiertos.ahora, q.atrasados.ahora], [j.cifras.sin_cumplir.valor, j.cifras.atrasados.valor]);
});

test('junta nueva: lo que la IA no encontró o inventó queda vacío y marcado', () => {
  const datos = con(ac({ id: 'viejo', texto: 'Visitar a la ferretería Peña Larga.', fecha: d(-5) }));
  const r = L.revisaPropuestas(datos, [
    { id: '1', texto: 'Comprar 40 tarimas.', responsable: 'ana', fecha: d(3) },
    { id: '2', texto: 'Comprar 50 tarimas.', responsable: 'nadie', fecha: d(-3) },
    { id: '3', texto: 'Ir a la ferretería Peña Larga.', responsable: null, fecha: d(2) },
    { id: '4', tipo: 'cambio_de_fecha', acuerdo: 'viejo', fecha: d(8) },
    { id: '5', tipo: 'cambio_de_fecha', acuerdo: 'no existe', fecha: d(8) },
  ], HOY, { notas: 'comprar 40 tarimas' });
  assert.deepEqual(r.propuestas.map((p) => [p.falta.map((x) => x.dato), p.avisos.map((x) => x.clase)]), [[[], []], [['responsable', 'fecha'], ['fecha_pasada', 'responsable_desconocido', 'cifra_ajena']], [['responsable'], ['parecido']], [[], ['cambio']], [[], ['cambio_perdido']]]);
  assert.equal(r.propuestas[3].avisos[0].texto, 'Este acuerdo ya existe. Su fecha pasa del jue 17 dic al mié 30 dic.');
  assert.equal(r.frase, '3 acuerdos nuevos y 2 cambios de fecha. A 2 les falta responsable o fecha.');
  assert.equal(r.lista_para_cerrar, false);
});

test('nada se guarda sin confirmar, y lo confirmado con hueco queda por completar', () => {
  const datos = con(ac({ id: 'v', fecha: d(2) }));
  const g = L.guardaPropuestas(datos, [
    { id: '1', texto: 'Uno', responsable: 'ana', fecha: d(3), estado: 'confirmada' }, { id: '2', texto: 'Dos', responsable: null, fecha: d(3), estado: 'confirmada' },
    { id: '3', texto: 'Tres', responsable: 'ana', fecha: d(3) }, { id: '4', texto: 'Cuatro', responsable: 'ana', fecha: d(3), estado: 'descartada' },
    { id: '5', tipo: 'cambio_de_fecha', acuerdo: 'v', fecha: d(9), estado: 'confirmada' },
  ], 'j0', HOY);
  assert.deepEqual([g.guardados, g.movidos, g.por_completar, g.sin_guardar], [['1', '2'], ['v'], ['2'], ['3', '4']]);
  assert.deepEqual(L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY).map((a) => [a.id, a.estado, a.movido]), [['v', 'abierto', 1], ['1', 'abierto', 0], ['2', 'por_completar', 0]]);
  assert.equal(datos.acuerdos[0].cambios.length, 0);
});

test('sin IA: un borrador por renglón, sin adivinar fechas ni escoger entre dos personas', () => {
  const v = L.renglonesDeNotas('Junta\n- Ana llama al banco el viernes\n- beto y Ana ven la bodega\n\n2) 3 camiones a servicio', personas);
  assert.deepEqual(v.map((p) => [p.texto, p.responsable, p.fecha]), [['Ana llama al banco el viernes.', 'ana', null], ['Beto y Ana ven la bodega.', null, null], ['3 camiones a servicio.', null, null]]);
  assert.deepEqual(L.renglonesDeNotas('  \n', personas), []);
});

test('el recordatorio lleva solo lo suyo', () => {
  const datos = con(ac({ texto: 'De Ana', fecha: d(-1) }), ac({ texto: 'De Beto', responsable: 'beto' }), ac({ texto: 'Ya hecho', cumplido: { dia: d(-1) } }), ac({ texto: 'Sin día', fecha: null }));
  const r = L.recordatorio(datos, 'ana', HOY);
  assert.match(r.texto, /^Hola, Ana\./);
  assert.match(r.texto, /De Ana\.[\s\S]*Sin día\. ¿Para cuándo queda\?/);
  assert.doesNotMatch(r.texto, /Beto|Ya hecho/);
  assert.equal(decodeURIComponent(r.enlaces.whatsapp.split('text=')[1]), r.texto);
  assert.equal(L.recordatorio(datos, 'caro', HOY).texto, null);
});

test('dos series de juntas no se mezclan', () => {
  const datos = { personas, juntas: [...juntas, { id: 'k', serie: 'Consejo', fecha: d(-3), asistentes: [], faltaron: [] }], acuerdos: [ac({}), ac({ junta: 'k', creado: d(-3) })] };
  assert.equal(L.juntaDeHoy(datos, HOY, { serie: 'Consejo' }).cifras.sin_cumplir.valor, 1);
  assert.equal(L.juntaDeHoy(datos, HOY, { serie: 'Comité' }).junta_anterior.fecha, d(-7));
  assert.equal(L.juntaDeHoy(datos, HOY).cifras.sin_cumplir.valor, 2);
});

test('la lista va del más atrasado al menos atrasado, con la fecha que rige, y no con la primera', () => {
  const movido = ac({ id: 'movido', fecha: d(-60), cambios: [{ dia: d(-50), fecha: d(-3) }] }), viejo = ac({ id: 'viejo', fecha: d(-20) }), poco = ac({ id: 'poco', fecha: d(-1) });
  assert.deepEqual(L.acuerdosPorEstado(con(movido, poco, viejo), HOY).grupos.find((g) => g.clave === 'atrasados').acuerdos.map((x) => x.id), ['viejo', 'movido', 'poco']);
});

test('buscar no distingue acentos y avisa si no hay resultados', () => {
  const datos = con(ac({ id: 'x', texto: 'Revisar la película' }), ac({ responsable: 'beto' }));
  assert.equal(L.acuerdosPorEstado(datos, HOY, { busca: 'PELICULA ana' }).total.valor, 1);
  assert.equal(L.acuerdosPorEstado(datos, HOY, { responsable: 'beto' }).total.valor, 1);
  assert.match(L.acuerdosPorEstado(datos, HOY, { busca: 'zzz' }).sin_resultados, /Ningún acuerdo/);
});

test('fechas y nombres', () => {
  assert.deepEqual([L.fechaCorta(HOY), L.fechaLarga(HOY), L.fechaCorta('2027-12-22', HOY)], ['mar 22 dic', 'Martes 22 de diciembre de 2026', 'mié 22 dic 2027']);
  assert.deepEqual([L.sumaDias('2028-02-28', 1), L.diasEntre('2026-12-31', '2027-01-01'), L.esFecha('2026-02-29'), L.esFecha('22/12/2026')], ['2028-02-29', 1, false, false]);
  assert.deepEqual(['Óscar Medrano Solís', 'Rosa Elena Macías Huerta', 'Ana', 'Luis Gil', 'Juan de la Torre Pérez'].map((nombre) => L.trato({ nombre })), ['Óscar', 'Rosa Elena', 'Ana', 'Luis', 'Juan']);
  assert.throws(() => L.juntaDeHoy({}, '22/12/2026'), /AAAA-MM-DD/);
});

// ───────────── Los casos raros ─────────────
test('si solo hay acuerdos por completar, la frase no dice que no queda ninguno', () => {
  const f = (...x) => L.juntaDeHoy(con(...x.map(ac)), HOY).frase;
  assert.equal(f({ fecha: null }, { responsable: null }), 'Hay 2 acuerdos por completar: les falta responsable o fecha.');
  assert.equal(f({ fecha: null }, { cumplido: { dia: d(-1) } }), 'Hay 1 acuerdo por completar: le falta responsable o fecha.');
  assert.equal(f({}, {}), 'Quedan 2 acuerdos sin cumplir y ninguno está atrasado.');
});

test('qué cambió cuenta los acuerdos nuevos aunque hayan nacido incompletos', () => {
  const f = (...x) => L.queCambio(con(...x.map((y) => ac({ creado: d(-3), ...y }))), d(-7), HOY);
  const q = f({ fecha: null }, { responsable: null });
  assert.equal(q.frase, 'No se cumplió ningún acuerdo y se tomaron 2 nuevos. A los 2 les falta responsable o fecha. No hay atrasados.');
  assert.deepEqual([q.nuevos.length, q.abiertos.ahora], [2, 0]);
  assert.match(f({ fecha: null }).frase, /se tomó 1 nuevo\. Le falta responsable o fecha\./);
  assert.match(f({ fecha: null }, {}, {}).frase, /se tomaron 3 nuevos\. A 1 le falta responsable o fecha\./);
});

test('cumplir sin nota no guarda la palabra «null»', () => {
  for (const nota of [null, undefined, '', '  ']) assert.equal(L.cumple(ac({}), HOY, nota).acuerdo.cumplido.nota, null);
});

test('la ficha cuenta cómo nació el acuerdo y qué día se completó', () => {
  const ficha = (a) => L.fichaDeAcuerdo(con(a), a.id, HOY).historia.map((h) => [h.dia, h.texto]);
  assert.deepEqual(ficha(L.completa(ac({ creado: d(-14), fecha: null }), d(-3), { fecha: d(5) }).acuerdo),
    [[d(-14), 'Se acordó en la junta, sin fecha.'], [d(-3), 'Se completó: queda para el dom 27 dic.']]);
  // en dos pasos: primero quién y luego cuándo
  const aMedias = L.completa(ac({ creado: d(-14), fecha: null, responsable: null }), d(-5), { responsable: 'beto' }).acuerdo;
  assert.equal(L.acuerdosAl(con(aMedias), HOY)[0].estado, 'por_completar');
  assert.deepEqual(ficha(L.completa(aMedias, d(-3), { fecha: d(5) }).acuerdo),
    [[d(-14), 'Se acordó en la junta, sin responsable ni fecha.'], [d(-3), 'Se completó: queda a cargo de Beto Sosa Díaz, para el dom 27 dic.']]);
  assert.deepEqual(ficha(ac({ creado: d(-14), responsable: null, fecha: d(5) })), [[d(-14), 'Se acordó en la junta, para el dom 27 dic, sin responsable.']]);
});

test('guardar dos veces no duplica, y dos acuerdos nunca comparten id', () => {
  const datos = con(ac({ id: 'v' })), uno_ = { id: 'nota-1', texto: 'Comprar tarimas.', responsable: 'ana', fecha: d(3), estado: 'confirmada' };
  const g = L.guardaPropuestas(datos, [uno_], 'j0', HOY), otraVez = L.guardaPropuestas({ ...datos, acuerdos: g.acuerdos }, [uno_], 'j0', HOY);
  assert.deepEqual([id(otraVez.acuerdos), otraVez.guardados, otraVez.sin_guardar], [['v', 'nota-1'], ['nota-1'], []]);
  const despues = L.guardaPropuestas({ ...datos, acuerdos: g.acuerdos }, [{ ...uno_, texto: 'Otra cosa.' }, { ...uno_, id: undefined, texto: 'Sin id.' }, { ...uno_, id: undefined, texto: 'Tampoco.' }], 'j0', HOY);
  assert.equal(despues.acuerdos.length, 5);
  assert.equal(new Set(id(despues.acuerdos)).size, 5);
  assert.ok(id(despues.acuerdos).every(Boolean));
  assert.deepEqual(despues.guardados, id(despues.acuerdos).slice(2));
});

test('mover compara contra la fecha que rige, y cerrar tarde una junta no pierde el cambio de fecha', () => {
  const a = ac({ id: 'x', fecha: d(-20), cambios: [{ dia: d(-2), fecha: d(5) }, { dia: d(-7), fecha: d(1) }] });
  assert.equal(L.acuerdosAl(con(a), HOY)[0].fecha, d(5));
  assert.match(L.mueve(a, HOY, d(5)).error, /misma fecha/);
  assert.equal(L.mueve(a, HOY, d(1)).error, null);
  // La junta fue hace siete días; el acuerdo se movió hace dos y hoy se confirma lo de la junta
  const datos = con(ac({ id: 'y', fecha: d(2), cambios: [{ dia: d(-2), fecha: d(4) }] }));
  const g = L.guardaPropuestas(datos, [{ id: 'p', tipo: 'cambio_de_fecha', acuerdo: 'y', fecha: d(9), estado: 'confirmada' }], 'j-7', HOY);
  assert.deepEqual(g.movidos, ['y']);
  assert.equal(L.acuerdosAl({ ...datos, acuerdos: g.acuerdos }, HOY)[0].fecha, d(9));
});

test('una respuesta rara de la IA no truena', () => {
  for (const rara of [null, 'texto', {}, [null], [undefined, 5, 'x']]) assert.equal(L.revisaPropuestas(con(), rara, HOY).propuestas.length, 0);
  assert.equal(L.revisaPropuestas(con(), [null, { id: 'p', texto: 'Uno', responsable: 'ana', fecha: d(3) }], HOY).propuestas.length, 1);
});

test('las cifras se comparan completas: 655 mil es $655,000, y $10 mil no es 10 millones', () => {
  const f = L.cifrasFueraDeLasNotas;
  assert.deepEqual([f('Cobrar $655,000.', 'debe 655 mil'), f('Cobrar $1.8 millones.', 'son 1,800,000'), f('Juntar 12 cajas.', 'doce no, 12')], [[], [], []]);
  assert.deepEqual([f('Cobrar $10 mil.', 'son 10 millones'), f('Cobrar $10 mil.', 'faltan 10 tarimas'), f('Comprar 50.', 'comprar 40')], [['$10 mil'], ['$10 mil'], ['50']]);
});

test('la liga de WhatsApp sale bien con los teléfonos como los escribe la gente', () => {
  const liga = (telefono) => L.recordatorio({ ...con(ac({})), personas: [{ ...personas[0], telefono }] }, 'ana', HOY).enlaces.whatsapp.split('?')[0];
  for (const t of ['477 123 4567', '(477) 123-4567', '044 477 123 4567', '045 477 123 4567', '01 477 123 4567', '+52 477 123 4567', '+52 1 477 123 4567', '477 123 4567 ext. 12']) assert.equal(liga(t), 'https://wa.me/524771234567', t);
  assert.equal(liga('+1 (956) 555-0100'), 'https://wa.me/19565550100');
  for (const t of [undefined, '', '123 4567']) assert.equal(liga(t), 'https://wa.me/', String(t));      // sin número completo, WhatsApp pregunta a quién
});
