// El guardado, los respaldos, deshacer, el servidor y las órdenes, en una carpeta temporal. No abre el navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import * as L from '../motor/acuerdos.js';
import * as N from '../motor/notas.js';
import { anota, conSusIds, juntaNueva, loQueSeQuita, quita, vigente } from '../app/registro.js';
import { abreCarpeta, revisa } from '../motor/guarda.mjs';
import { desdeCelular, paraCelular } from '../motor/reservado.mjs';
import { quienEsta, sirve } from '../motor/sirve.mjs';
import { HOY, PAQUETE, cambia, conCarpeta, conPersona, ejemplo, libre, pide } from './ayudas.mjs';

test('guardar sube la versión y deja respaldo; deshacer regresa todo, sin rastro del cambio', conCarpeta((c) => {
  const uno = c.guarda({ ...ejemplo(), por_revisar: null }); assert.equal(uno.version, 1); assert.equal(c.cuantosRespaldos(), 0);
  const mueve = (d, f) => cambia(d, 'a6', (a) => L.mueve(a, HOY, f).acuerdo), dos = c.guarda(mueve(uno, '2026-03-31')); assert.equal(L.fichaDeAcuerdo(dos, 'a6', HOY).movido, 1);
  const tres = c.deshaz({ version: dos.version }); assert.equal(L.fichaDeAcuerdo(tres, 'a6', HOY).movido, 0); assert.deepEqual(tres.acuerdos, uno.acuerdos); assert.ok(tres.version > dos.version); assert.throws(() => c.deshaz(), /nada que deshacer/);
}));
const copias = (d, donde = 'respaldos/acuerdos') => (existsSync(join(d, donde)) ? readdirSync(join(d, donde)).filter((x) => x.endsWith('.json') && !x.startsWith('lista_de_la_app')).sort() : []), leeCopia = (d, x) => JSON.parse(readFileSync(join(d, x), 'utf8')), sinVersion = ({ version, ...x }) => JSON.stringify(x);
test('cada copia va en respaldos/acuerdos/ con la marca de la app, y lo que regresa al deshacer es idéntico y sin la marca', conCarpeta((c, d) => {
  const uno = c.guarda({ ...ejemplo(), algo_nuevo: { de: 'otra versión' } }), dos = c.guarda(cambia(uno, 'a6', (a) => L.cumple(a, HOY).acuerdo)); c.guarda(cambia(dos, 'a5', (a) => L.cumple(a, HOY).acuerdo)); const tres = c.lee();
  assert.deepEqual(copias(d), ['00000001.json', '00000002.json']); for (const x of copias(d)) assert.equal(leeCopia(d, `respaldos/acuerdos/${x}`).app, 'acuerdos'); assert.equal(leeCopia(d, 'datos/acuerdos.json').app, undefined);
  assert.equal(sinVersion(c.deshaz()), sinVersion(dos)); assert.equal(sinVersion(c.deshaz()), sinVersion(uno)); assert.equal(leeCopia(d, 'datos/acuerdos.json').app, undefined);
  // lo que se deshizo no se pierde: queda aparte, y no es lo que regresa el siguiente «deshaz»
  assert.deepEqual(copias(d), ['deshecho_00000003.json', 'deshecho_00000004.json']); const { app, ...era } = leeCopia(d, 'respaldos/acuerdos/deshecho_00000003.json'); assert.equal(app, 'acuerdos'); assert.deepEqual(era, tres); assert.throws(() => c.deshaz(), /nada que deshacer/);
}));
const conOtro = (c, id) => { const x = c.lee(); return c.guarda({ ...x, acuerdos: [...x.acuerdos, { ...x.acuerdos[0], id, texto: `Acuerdo ${id}` }] }); }, losOtros = (c) => c.lee().acuerdos.map((x) => x.id).filter((x) => x.startsWith('y')), LISTA = 'respaldos/acuerdos/lista_de_la_app.json';
test('lo que la persona deja en respaldos/ no se regresa, no se borra ni se encima, se llame como se llame', conCarpeta((c, d) => {
  const suyos = new Map(), deja = (x, y) => { const t = typeof y === 'string' ? y : JSON.stringify(y); mkdirSync(join(d, 'respaldos/acuerdos'), { recursive: true }); writeFileSync(join(d, x), t); suyos.set(x, t); }, marcada = { app: 'acuerdos', ...ejemplo(), version: 1 };
  deja('respaldos/20261224.json', { ...ejemplo(), version: 1 }); deja('respaldos/00000001.json', { ...ejemplo(), version: 1 }); c.guarda(ejemplo()); assert.equal(c.lee().version, 1); conOtro(c, 'y1');
  // una copia de la copia, con la fecha por nombre; los números que siguen, también los de lo deshecho; una sin marca, una de otra app y una mal escrita
  deja('respaldos/acuerdos/20261224.json', readFileSync(join(d, 'respaldos/acuerdos/00000001.json'), 'utf8')); deja('respaldos/acuerdos/00000002.json', { app: 'otra', dato: 'archivado' }); deja('respaldos/acuerdos/00000003.json', marcada); deja('respaldos/acuerdos/00000009.json', ejemplo()); deja('respaldos/acuerdos/00000010.json', '{"texto": sin cerrar');
  for (const x of ['y2', 'y3']) conOtro(c, x); for (let n = c.lee().version; n < 12; n += 1) deja(`respaldos/acuerdos/deshecho_${String(n).padStart(8, '0')}.json`, marcada);
  for (const quedan of [['y1', 'y2'], ['y1'], []]) { c.deshaz(); assert.deepEqual(losOtros(c), quedan); } assert.throws(() => c.deshaz(), /nada que deshacer/); assert.equal(c.lee().acuerdos.length, 9);
  for (const [x, t] of suyos) assert.equal(readFileSync(join(d, x), 'utf8'), t, x); assert.equal(copias(d).length, suyos.size - 2 + 3);      // las suyas y las tres que se deshicieron
}));
test('si la última copia ya no está, o alguien la cambió, deshacer lo dice y no toca nada', conCarpeta((c, d) => {
  c.guarda(ejemplo()); for (const x of ['y1', 'y2']) conOtro(c, x); const u = join(d, 'respaldos/acuerdos/00000002.json'), era = readFileSync(u, 'utf8'), antes = readFileSync(c.archivo, 'utf8'), no = (dice) => { const hay = copias(d); assert.throws(() => c.deshaz(), (e) => e.clave === 'respaldo_ajeno' && dice.test(e.message) && !/\. ./.test(e.message)); assert.equal(readFileSync(c.archivo, 'utf8'), antes); assert.deepEqual(copias(d), hay); };
  const otra = JSON.stringify({ app: 'acuerdos', ...ejemplo() }); writeFileSync(u, otra); no(/alguien cambió la última copia, respaldos\/acuerdos\/00000002\.json/); assert.equal(readFileSync(u, 'utf8'), otra); rmSync(u); no(/ya no está la última copia/);
  writeFileSync(u, era); c.deshaz(); assert.deepEqual(losOtros(c), ['y1']);
}));
test('si la lista de copias no se puede leer, se aparta sin borrarla y se sigue guardando', conCarpeta((c, d) => {
  c.guarda(ejemplo()); conOtro(c, 'y1'); const dentro = (x) => readFileSync(join(d, 'respaldos/acuerdos', x), 'utf8'), uno = dentro('00000001.json');
  // tampoco vale una que mande a borrar en otra carpeta
  for (const [i, mala] of ['{"app": "acuerdos", "copias": [', '{}', JSON.stringify({ app: 'acuerdos', copias: [{ archivo: '../../datos/acuerdos.json', huella: 'x' }], deshechos: [] })].entries()) {
    writeFileSync(join(d, LISTA), mala); assert.throws(() => c.deshaz(), (e) => e.clave === 'respaldo_ajeno' && /no pude leer respaldos\/acuerdos\/lista_de_la_app\.json/.test(e.message)); const antes = losOtros(c); conOtro(c, `y${i + 2}`); assert.equal(dentro(`lista_de_la_app_anterior_${i + 1}.json`), mala);
    c.deshaz(); assert.deepEqual(losOtros(c), antes); assert.throws(() => c.deshaz(), /nada que deshacer/); assert.equal(dentro('00000001.json'), uno);
  }
}));
test('si se empieza otra carga, deshacer no regresa la anterior', conCarpeta((c, d) => {
  c.guarda({ ...ejemplo(), creado: '2026-03-16T10:00:00.000Z' }); conOtro(c, 'y1'); rmSync(c.archivo); c.guarda({ ...ejemplo(), acuerdos: [], creado: '2026-03-23T10:00:00.000Z' }); assert.throws(() => c.deshaz(), /nada que deshacer/); assert.equal(c.lee().acuerdos.length, 0);
  const x = c.lee(); c.guarda({ ...x, serie: 'Otra junta' }); assert.equal(c.deshaz().serie, x.serie); assert.throws(() => c.deshaz(), /nada que deshacer/); assert.ok(copias(d).includes('00000001.json'));
}));
test('de las copias quedan las 300 más nuevas y la última de cada día, y de lo deshecho 50; las de la persona no cuentan', conCarpeta((c, d) => {
  const poco = { serie: 'Comité', personas: [{ id: 'ana', nombre: 'Ana Peña' }], juntas: [], acuerdos: [] }, numeros = () => copias(d).filter((x) => !x.startsWith('deshecho')), lista = () => leeCopia(d, LISTA); c.guarda(poco); for (let i = 0; i < 4; i += 1) c.guarda(c.lee());
  const l = lista(); l.copias.forEach((x, i) => { x.dia = ['2026-01-05', '2026-01-05', '2026-01-06', '2026-01-07'][i]; }); writeFileSync(join(d, LISTA), JSON.stringify(l)); const suya = join(d, 'respaldos/acuerdos/19990101.json'); writeFileSync(suya, '{}');
  for (let i = 0; i < 301; i += 1) c.guarda(c.lee()); const quedan = numeros(); assert.equal(quedan.length, 304); assert.deepEqual(quedan.slice(0, 4), ['00000002.json', '00000003.json', '00000004.json', '00000006.json']); assert.deepEqual(lista().copias.map((x) => x.archivo), quedan.filter((x) => x !== '19990101.json'));
  for (let i = 0; i < 52; i += 1) c.deshaz(); assert.equal(copias(d).filter((x) => x.startsWith('deshecho')).length, 50); assert.equal(lista().deshechos.length, 50); assert.equal(readFileSync(suya, 'utf8'), '{}');
}));
test('si alguien regresa a mano unos datos viejos, o empieza de nuevo, ninguna copia se encima', conCarpeta((c, d) => {
  let x = c.guarda(ejemplo()); for (let i = 0; i < 4; i += 1) x = c.guarda(x); const eran = copias(d), textos = eran.map((y) => readFileSync(join(d, 'respaldos/acuerdos', y), 'utf8'));
  writeFileSync(c.archivo, textos[1]); const vieja = c.lee(); assert.equal(vieja.app, undefined); assert.equal(vieja.version, 2); c.guarda(cambia(vieja, 'a6', (a) => L.cumple(a, HOY).acuerdo)); assert.equal(sinVersion(c.deshaz()), sinVersion(vieja));
  rmSync(c.archivo); c.guarda(c.guarda(ejemplo())); eran.forEach((y, i) => assert.equal(readFileSync(join(d, 'respaldos/acuerdos', y), 'utf8'), textos[i]));
}));
test('si alguien más guardó mientras tanto, no se encima', conCarpeta((c) => { const uno = c.guarda(ejemplo()); c.guarda(uno); assert.throws(() => c.guarda(uno), (e) => e.clave === 'otra_version'); }));
test('si se empieza de nuevo la carga, una página que se quedó abierta con la anterior no la encima, aunque lleven el mismo número', conCarpeta((c) => {
  const vieja = c.guarda(ejemplo()); assert.match(vieja.creado, /^\d{4}-\d\d-\d\dT/); assert.equal(c.guarda(vieja).creado, vieja.creado); rmSync(c.archivo); rmSync(join(c.base, 'respaldos'), { recursive: true }); const otra = c.guarda({ ...ejemplo(), acuerdos: [], creado: '2026-03-23T10:00:00.000Z' }); assert.equal(otra.version, vieja.version);
  assert.throws(() => c.guarda(vieja), (e) => e.clave === 'otra_version'); assert.equal(c.lee().acuerdos.length, 0); assert.equal(c.guarda(otra).version, 2);
}));
test('no deja borrar un acuerdo, ni cambiar su primera fecha o su primer responsable', conCarpeta((c) => {
  const uno = c.guarda(ejemplo());
  assert.throws(() => c.guarda({ ...uno, acuerdos: uno.acuerdos.slice(1) }), /no se borra/); assert.throws(() => c.guarda(cambia(uno, 'a1', (a) => ({ ...a, fecha: '2026-04-01' }))), /fecha original/); assert.throws(() => c.guarda(cambia(uno, 'a1', (a) => ({ ...a, responsable: 'nadia' }))), /traspasos/);
  assert.equal(c.guarda(cambia(uno, 'a9', (a) => L.completa(a, HOY, { responsable: 'nadia' }).acuerdo)).version, 2); assert.equal(c.lee().version, 2);
}));
test('lo que se anotó por error se puede quitar mientras su junta siga abierta', conCarpeta((c) => {
  const d = ejemplo(), nuevo = { id: 'n1', texto: 'Algo que no era.', responsable: 'nadia', fecha: '2026-04-01', junta: 'j-0323', creado: HOY, cambios: [], cumplido: null, cancelado: null }, uno = c.guarda({ ...d, acuerdos: [...d.acuerdos, nuevo] }), dos = c.guarda({ ...uno, acuerdos: d.acuerdos }); assert.equal(dos.acuerdos.length, d.acuerdos.length);
  const tres = c.guarda({ ...dos, acuerdos: [...d.acuerdos, nuevo] }), cerrada = c.guarda({ ...tres, juntas: tres.juntas.map((j) => ({ ...j, cerrada: true })) }); assert.throws(() => c.guarda({ ...cerrada, acuerdos: d.acuerdos }), /no se borra/);
}));
test('una decisión que se reserva después no llega al celular ni en lo que se dijo, y al guardar regresa', () => {
  const d = cambia(ejemplo(), 'a1', (a) => L.reservaDecision(L.decide(a, HOY, { texto: 'Se corta el bono.', de: 'elena', trato: 'Elena' }).acuerdo, 'Se corta el bono.')), ve = paraCelular(d); assert.doesNotMatch(JSON.stringify(ve), /bono/);
  assert.deepEqual(desdeCelular(d, ve).acuerdos.find((a) => a.id === 'a1'), d.acuerdos.find((a) => a.id === 'a1'));
});
test('revisa dice qué está mal, con el acuerdo y el dato', () => {
  const d = ejemplo(); assert.deepEqual(revisa(d), []); assert.match(revisa(cambia(d, 'a1', (a) => ({ ...a, responsable: 'x' })))[0], /no existe la persona x/); assert.match(revisa(cambia(d, 'a1', (a) => ({ ...a, fecha: '9 de marzo' })))[0], /no es una fecha/);
  assert.match(revisa({ ...d, acuerdos: [...d.acuerdos, d.acuerdos[0]] })[0], /repetido/); assert.match(revisa(cambia(d, 'a8', (a) => ({ ...a, cancelado: { dia: '2026-03-16', motivo: '' } })))[0], /sin motivo/); assert.ok(revisa(null).length); assert.ok(revisa({}).length);
});
test('el servidor guarda, avisa si la versión es otra, deshace y no enseña nada fuera de app/', conCarpeta(async (c, d) => {
  const uno = c.guarda(ejemplo()); mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'index.html'), '<p>hola</p>'); const s = await sirve(c, { puerto: 0 });
  try {
    assert.match((await pide(s.puerto)).texto, /hola/); assert.equal((await pide(s.puerto, { ruta: '/motor/acuerdos.js' })).codigo, 200);
    for (const ruta of ['/datos/acuerdos.json', '/../datos/acuerdos.json', '/%2e%2e/datos/acuerdos.json', '/motor/guarda.mjs', '/motor/../orden.mjs', '/.oculto']) assert.equal((await pide(s.puerto, { ruta })).codigo, 404, ruta);
    const nuevo = JSON.stringify(cambia(uno, 'a6', (a) => L.cumple(a, HOY).acuerdo)), manda = { ruta: '/datos', metodo: 'PUT', cuerpo: nuevo }; assert.equal((await pide(s.puerto, manda)).codigo, 200); assert.equal((await pide(s.puerto, manda)).codigo, 409);
    assert.equal((await pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: '{mal' })).codigo, 400); assert.equal((await pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: JSON.stringify({ ...c.lee(), acuerdos: [] }) })).codigo, 422);
    assert.equal((await pide(s.puerto, { ruta: '/deshaz', metodo: 'POST', cuerpo: JSON.stringify({ version: c.lee().version }) })).codigo, 200); assert.equal(c.lee().acuerdos.find((a) => a.id === 'a6').cumplido, null);
    assert.equal((await pide(s.puerto, { ruta: '/datos', cabezas: { host: 'otra-pagina.example' } })).codigo, 403); assert.equal((await pide(s.puerto, { ...manda, cabezas: { origin: 'http://otra-pagina.example' } })).codigo, 403);
  } finally { await s.cierra(); }
}));
test('la página solo se puede conectar con esta app, y cada archivo sale con su tipo', conCarpeta(async (c, d) => {
  c.guarda(ejemplo()); mkdirSync(join(d, 'app/letras'), { recursive: true }); for (const x of ['index.html', 'letras/inter.woff2', 'logo.webp', 'raro.exe']) writeFileSync(join(d, 'app', x), 'x'); const s = await sirve(c, { puerto: 0 });
  try {
    for (const [ruta, codigo, tipo] of [['/', 200, 'text/html; charset=utf-8'], ['/letras/inter.woff2', 200, 'font/woff2'], ['/logo.webp', 200, 'image/webp'], ['/motor/acuerdos.js', 200, 'text/javascript; charset=utf-8'], ['/raro.exe', 404, 'application/json; charset=utf-8'], ['/%', 400, 'application/json; charset=utf-8']]) {
      const x = await pide(s.puerto, { ruta }), regla = x.cabezas['content-security-policy']; assert.deepEqual([x.codigo, x.cabezas['content-type']], [codigo, tipo], ruta); assert.match(regla, /default-src 'self'/); assert.match(regla, /connect-src 'self'/); assert.doesNotMatch(regla, /https?:|\*|script-src|unsafe-eval/); }
  } finally { await s.cierra(); }
}));
test('las pantallas que cambió la persona ganan a las del paquete, y nada sale de esas dos carpetas', conPersona(async ({ d, raiz, corre, prende }) => {
  const pon = (x, t) => { mkdirSync(join(d, x, '..'), { recursive: true }); writeFileSync(join(d, x), t); }; for (const x of ['hoy', 'minuta']) pon(`acuerdos/app/vistas/${x}.js`, `del paquete: ${x}`); pon('app/vistas/hoy.js', 'suya: hoy'); pon('app/.oculto.js', 'no'); pon('acuerdos/app/.git/config.json', 'no'); pon('acuerdos/motor/nuevas.js', 'cuentas nuevas');
  writeFileSync(join(raiz, 'fuera.json'), 'no'); if (process.platform !== 'win32') { symlinkSync(join(raiz, 'fuera.json'), join(d, 'app', 'liga.json')); symlinkSync(join(d, 'datos'), join(d, 'acuerdos', 'app', 'datos')); }
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); await corre('agrega', 'acuerdos/package.json'); /* no trae nada que sumar, pero deja una copia */ const puerto = await libre(); await prende('abre', '--puerto', String(puerto)); const ve = async (ruta) => { const x = await pide(puerto, { ruta }); return x.codigo === 200 ? x.texto : x.codigo; };
  assert.deepEqual([await ve('/'), await ve('/vistas/hoy.js'), await ve('/vistas/minuta.js'), await ve('/motor/nuevas.js')], ['mis pantallas', 'suya: hoy', 'del paquete: minuta', 'cuentas nuevas']); assert.ok(copias(d).length);
  for (const x of ['/datos/acuerdos.json', '/respaldos/acuerdos/00000001.json', '/../datos/acuerdos.json', '/%2e%2e/datos/acuerdos.json', '/..%2f..%2fdatos%2facuerdos.json', '/vistas/%2e%2e/%2e%2e/datos/acuerdos.json', '/..%5cdatos%5cacuerdos.json', '/.oculto.js', '/.git/config.json', '/liga.json', '/vistas', '/%00.js', '/package.json', '/motor/orden.mjs', '/motor/sirve.mjs', '/motor/../package.json', '/motor/..%2fejemplo%2fdatos.json']) assert.equal(await ve(x), 404, x);
}));
test('por la red de la oficina solo se entra con la clave', conCarpeta(async (c, d) => {
  c.guarda(ejemplo()); mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'index.html'), 'hola'); const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' }), host = `192.168.1.20:${s.puerto}`;
  try {
    assert.equal((await pide(s.puerto, { ruta: '/datos', cabezas: { host } })).codigo, 403); assert.equal((await pide(s.puerto, { ruta: '/?clave=mala', cabezas: { host } })).codigo, 403);
    const entra = await pide(s.puerto, { ruta: '/?clave=abc123', cabezas: { host } }); assert.equal(entra.codigo, 302); assert.equal((await pide(s.puerto, { ruta: '/datos', cabezas: { host, cookie: entra.cabezas['set-cookie'][0].split(';')[0] } })).codigo, 200);
  } finally { await s.cierra(); }
}));
const enRed = Object.values(networkInterfaces()).flat().find((x) => x.family === 'IPv4' && !x.internal)?.address;
test('la clave no se salta diciendo que se viene de esta computadora', { skip: !enRed && 'no hay red' }, conCarpeta(async (c, d) => {
  c.guarda(ejemplo()); mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'index.html'), 'hola'); const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' });
  const desdeRed = (cabezas, ruta = '/datos') => new Promise((si, no) => { const r = request({ host: enRed, port: s.puerto, localAddress: enRed, path: ruta, headers: cabezas }, (x) => { x.resume(); x.on('end', () => si(x.statusCode)); }); r.on('error', no); r.end(); });
  try { for (const host of ['localhost', '127.0.0.1', '[::1]', `localhost:${s.puerto}`, `${enRed}:${s.puerto}`]) assert.equal(await desdeRed({ host }), 403, host); assert.equal((await pide(s.puerto, { ruta: '/datos' })).codigo, 200); } finally { await s.cierra(); }
}));
test('a un celular no le llega lo reservado ni las notas, y al guardar no se pierden', conCarpeta(async (c, d) => {
  const uno = c.guarda({ ...cambia(ejemplo(), 'a1', (a) => L.reserva(a, HOY).acuerdo), por_revisar: { junta: 'j-0302', notas: 'lo del sueldo', propuestas: [], no_tomados: [] } }), ve = paraCelular(uno);
  assert.equal(ve.acuerdos.length, uno.acuerdos.length - 1); assert.doesNotMatch(JSON.stringify(ve), new RegExp(`sueldo|${uno.acuerdos.find((a) => a.id === 'a1').texto.slice(0, 20)}`));
  const vuelve = desdeCelular(uno, cambia(ve, 'a6', (a) => L.cumple(a, HOY).acuerdo)); assert.deepEqual(vuelve.acuerdos.map((a) => a.id), uno.acuerdos.map((a) => a.id)); assert.equal(vuelve.por_revisar.notas, 'lo del sueldo'); assert.equal(vuelve.en_celular, undefined); assert.equal(c.guarda(vuelve).acuerdos.find((a) => a.id === 'a6').cumplido.dia, HOY);
  assert.throws(() => c.guarda(desdeCelular(c.lee(), { ...paraCelular(c.lee()), acuerdos: ve.acuerdos.slice(1) })), /no se borra/);      // si falta uno que sí veía, no se guarda
  mkdirSync(join(d, 'app')); const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' }), host = `192.168.1.20:${s.puerto}`, cookie = 'clave=abc123';
  try { const r = await pide(s.puerto, { ruta: '/datos', cabezas: { host, cookie } }); assert.equal(r.codigo, 200); assert.equal(JSON.parse(r.texto).acuerdos.some((a) => a.id === 'a1'), false); assert.equal(JSON.parse(r.texto).por_revisar, null); } finally { await s.cierra(); }
}));
test('lo que se agregue a los datos no llega al celular mientras nadie lo revise, y al guardar desde ahí no se pierde', () => {
  const e = ejemplo(), d = { ...e, por_revisar: null, juntas: e.juntas.map((j, i) => (i ? j : { ...j, apuntes: 'Se corta el bono.' })), recordatorios: [{ persona: 'nadia', dia: HOY, acuerdos: ['a5'] }], anotado: { notas: 'Se corta el bono.' } }, ve = paraCelular(d); assert.doesNotMatch(JSON.stringify(ve), /bono/); assert.deepEqual(ve.recordatorios, d.recordatorios);
  const vuelve = desdeCelular(d, { ...ve, anotado: 'otra cosa' }); assert.deepEqual(vuelve, d);
});
test('si datos/clave_wifi.txt es de la persona o está vacío, no se usa, no se cambia y ningún celular entra sin clave', async () => {
  for (const suyo of ['Clave de la casa: Robledo2026\n', '', 'abc123']) await conCarpeta(async (c, d) => {
    c.guarda(ejemplo()); const u = join(d, 'datos/clave_wifi.txt'); writeFileSync(u, suyo); const uno = c.clave(); assert.match(uno, /^[\da-f]{24}$/); assert.equal(c.clave(), uno); const s = await sirve(c, { puerto: 0, wifi: true });
    try { const entra = async (cookie) => (await pide(s.puerto, { ruta: '/datos', cabezas: { host: `192.168.1.20:${s.puerto}`, ...(cookie == null ? {} : { cookie: `clave=${cookie}` }) } })).codigo; assert.deepEqual([await entra(null), await entra(''), await entra('abc123'), await entra(uno)], [403, 403, 403, 200]); } finally { await s.cierra(); }
    const dos = c.clave({ otra: true }); assert.notEqual(dos, uno); assert.equal(c.clave(), dos); assert.equal(readFileSync(u, 'utf8'), suyo); assert.equal(readFileSync(join(d, 'datos/clave_wifi_2.txt'), 'utf8').trim(), dos);
  })();
});
test('al cambiar la clave, la anterior deja de servir en todas las ventanas donde esté abierta la app', conCarpeta(async (c, d) => {
  c.guarda(ejemplo()); mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'index.html'), 'hola'); const s = [await sirve(c, { puerto: 0, wifi: true }), await sirve(abreCarpeta(d), { puerto: 0, wifi: true })], vieja = c.clave();
  const entra = (cookie, ruta = '/datos') => Promise.all(s.map(async ({ puerto }) => (await pide(puerto, { ruta, cabezas: { host: `192.168.1.20:${puerto}`, ...(cookie ? { cookie: `clave=${cookie}` } : {}) } })).codigo));
  try {
    assert.deepEqual(await entra(vieja), [200, 200]); const nueva = abreCarpeta(d).clave({ otra: true }); assert.deepEqual([await entra(vieja), await entra(null, `/?clave=${vieja}`), await entra(nueva), await entra(null, `/?clave=${nueva}`)], [[403, 403], [403, 403], [200, 200], [302, 302]]);
    // guardar y deshacer tampoco se puede con la vieja, y la dirección que da la app ya trae la nueva
    for (const [metodo, ruta] of [['PUT', '/datos'], ['POST', '/deshaz']]) for (const { puerto } of s) assert.equal((await pide(puerto, { ruta, metodo, cuerpo: '{}', cabezas: { host: `192.168.1.20:${puerto}`, cookie: `clave=${vieja}` } })).codigo, 403); if (enRed) assert.match((await quienEsta(s[0].puerto)).celulares, new RegExp(`clave=${nueva}`));
    // sin el archivo de la clave no hay con qué comparar: no entra nadie, y preguntar no crea otro
    rmSync(join(d, 'datos/clave_wifi.txt')); assert.deepEqual([await entra(nueva), await entra(null), await entra(null, '/?clave=')], [[403, 403], [403, 403], [403, 403]]); assert.equal(existsSync(join(d, 'datos/clave_wifi.txt')), false);
  } finally { for (const x of s) await x.cierra(); }
  assert.deepEqual(readdirSync(join(d, 'datos')).filter((x) => x.endsWith('.nuevo')), []);
}));
test('la clave de los celulares es la misma cada vez, hasta que se pide otra', conCarpeta((c) => { const uno = c.clave(); assert.match(uno, /^[\da-f]{24}$/); assert.equal(c.clave(), uno); assert.notEqual(c.clave({ otra: true }), uno); }));
test('la fecha de un acuerdo se corrige el mismo día en que nació, y el ritmo de la junta se revisa', conCarpeta((c) => {
  const d = ejemplo(), uno = c.guarda({ ...d, juntas: [...d.juntas, { id: 'hoy', serie: d.serie, fecha: HOY, asistentes: [], faltaron: [], cerrada: false }], acuerdos: [...d.acuerdos, { id: 'nuevo', texto: 'Algo.', responsable: 'nadia', fecha: '2026-03-30', junta: 'hoy', creado: HOY, cambios: [], cumplido: null, cancelado: null }] });
  assert.equal(c.guarda(cambia(uno, 'nuevo', (a) => L.mueve(a, HOY, '2026-04-02').acuerdo)).acuerdos.at(-1).fecha, '2026-04-02');
  assert.deepEqual(revisa({ ...d, ritmo: { semanas: 1, dia: 1 } }), []); assert.match(revisa({ ...d, ritmo: { semanas: 'cada lunes' } })[0], /El ritmo de la junta va así/);
}));

test('la junta que se empezó hoy por error se quita; las demás no se pueden borrar', conCarpeta((c) => {
  const d = ejemplo(), cerrada = c.guarda({ ...d, por_revisar: null, juntas: d.juntas.map((j) => ({ ...j, cerrada: true })) }), en = { dia: HOY, junta: null }, sin = ({ version, guardado, ...x }) => x;
  for (const fecha of ['2026-03-20', '2026-03-22']) { const antes = c.lee(), r = anota(antes, { clase: 'empieza', datos: { junta: juntaNueva(antes, fecha, ['elena', 'nadia'], antes.serie), serie: antes.serie } }, en), con = c.guarda(r.datos); assert.equal(con.juntas.length, 5); assert.deepEqual(sin(c.guarda(quita(con, r.id, HOY).datos)), sin(antes)); }
  assert.throws(() => c.guarda({ ...c.lee(), juntas: cerrada.juntas.slice(1), acuerdos: cerrada.acuerdos.filter((a) => a.junta !== cerrada.juntas[0].id) }), (e) => e.errores.includes(`Se perdió la junta ${cerrada.juntas[0].id}.`));
  // al otro día ya no
  const x = c.lee(), r = anota(x, { clase: 'empieza', datos: { junta: juntaNueva(x, '2026-03-20', ['elena'], x.serie), serie: x.serie } }, en), con = c.guarda(r.datos), manana = abreCarpeta(c.base, { hoy: '2026-03-24' }); assert.throws(() => manana.guarda({ ...con, juntas: con.juntas.filter((j) => j.fecha !== '2026-03-20') }), /Se perdió la junta/);
}));
test('un archivo hecho a mano, sin versión ni lo opcional, se guarda y se deshace como cualquiera', conCarpeta((c, d) => {
  for (const version of [undefined, null, 'dos', -1]) {
    rmSync(join(d, 'respaldos'), { recursive: true, force: true }); mkdirSync(join(d, 'datos'), { recursive: true }); writeFileSync(c.archivo, JSON.stringify({ ...ejemplo(), version })); const uno = c.lee(), otra = c.lee(); assert.equal(uno.version, 0);
    const dos = c.guarda(cambia(uno, 'a6', (a) => L.cumple(a, HOY).acuerdo)); assert.ok(Number.isInteger(dos.version) && dos.version > 0); assert.deepEqual(copias(d), ['00000001.json']);
    assert.throws(() => c.guarda(cambia(otra, 'a7', (a) => L.cumple(a, HOY).acuerdo)), (e) => e.clave === 'otra_version'); assert.equal(c.deshaz().acuerdos.find((a) => a.id === 'a6').cumplido, null); assert.equal(copias(d).filter((x) => !x.startsWith('deshecho')).length, 0);
  }
}));
/** Solo lo que DATOS.md pide: de la junta, su id, su serie y su fecha; de la persona, id y nombre; del acuerdo, id, texto, junta y el día en que nació. */
const LO_MINIMO = () => ({ personas: [{ id: 'ana', nombre: 'Ana Peña' }, { id: 'beto', nombre: 'Beto Luna' }], juntas: [{ id: 'j1', serie: 'Comité', fecha: '2026-03-16' }, { id: 'j2', serie: 'Comité', fecha: HOY, cerrada: false }], acuerdos: [{ id: 'x1', texto: 'Pintar la bodega.', junta: 'j1', creado: '2026-03-16' }, { id: 'x2', texto: 'Cambiar el portón.', junta: 'j1', creado: '2026-03-16', responsable: 'ana', fecha: '2026-03-20' }] });
test('lo opcional que falta vale como vacío, y las cuentas de todas las pantallas salen', conCarpeta((c) => {
  for (const quita of [(d) => d, (d) => ({ ...d, juntas: d.juntas.map((j) => ({ ...j, asistentes: null, faltaron: null })) }), (d) => ({ ...d, juntas: d.juntas.map((j, i) => ({ ...j, ...(i ? { asistentes: ['ana'] } : { faltaron: ['beto'] }) })) })]) {
    const d = quita(LO_MINIMO()); assert.deepEqual(revisa(d), []); rmSync(c.archivo, { force: true }); c.guarda(d); const x = c.lee(); for (const j of x.juntas) assert.ok(Array.isArray(j.asistentes) && Array.isArray(j.faltaron), j.id);
    assert.equal(L.repaso(x, HOY).total, 2); assert.match(L.minuta(x, HOY, { junta: 'j1' }).texto, /Pintar la bodega/); assert.match(L.recordatorio(x, 'ana', HOY).texto, /portón/); assert.match(JSON.stringify(L.fichaDeAcuerdo(x, 'x1', HOY)), /Pintar la bodega/); assert.ok(L.ordenDelDia(x, HOY).texto);
    // y también lo que se anota encima
    const en = { dia: HOY, junta: 'j2' }; let n = x; for (const [clase, datos] of [['falta', { persona: 'beto', no_vino: true }], ['persona', { id: 'caro', campos: { nombre: 'Caro' } }], ['cambios', { acuerdo: 'x1', pasos: [{ que: 'completa', responsable: 'beto', fecha: '2026-03-30' }] }], ['cambios', { acuerdo: 'x2', pasos: [{ que: 'mueve', fecha: '2026-04-06', detiene: null }] }], ['cierra', { faltaron: ['beto'] }]]) { const r = anota(n, { clase, datos }, en); assert.equal(r.error, undefined); n = c.guarda(r.datos); }
    assert.deepEqual([n.juntas[1].asistentes, n.juntas[1].faltaron], [['ana', 'caro'], ['beto']]); assert.equal(paraCelular(n).acuerdos.length, 2);
  }
  writeFileSync(c.archivo, JSON.stringify({ ...LO_MINIMO(), por_revisar: { junta: 'j2', notas: 'x' } })); const r = c.lee().por_revisar; assert.deepEqual([r.propuestas, r.no_tomados], [[], []]);
  assert.match(revisa({ ...ejemplo(), juntas: [{ id: 'j1', serie: 'Comité', fecha: HOY, asistentes: 'ana' }] })[0], /son listas/);
}));
test('los días sin junta se revisan, llegan al celular, se suman con «agrega» y se quitan al registrar esa junta', conCarpeta((c) => {
  const d = { ...ejemplo(), por_revisar: null }; assert.deepEqual(revisa({ ...d, sin_junta: ['2026-04-06', '2026-12-24'] }), []);
  assert.match(revisa({ ...d, sin_junta: ['24 de diciembre'] })[0], /Días sin junta: «24 de diciembre» no es una fecha/); assert.match(revisa({ ...d, sin_junta: ['2026-04-06', '2026-04-06'] })[0], /repetida/); assert.match(revisa({ ...d, sin_junta: '2026-04-06' })[0], /van en una lista/);
  const en = { dia: HOY, junta: 'j-0323' }, uno = c.guarda(d), r = anota(uno, { clase: 'sin_junta', datos: { fecha: '2026-03-20' } }, en), dos = c.guarda(r.datos); assert.deepEqual(dos.sin_junta, ['2026-03-20']); assert.deepEqual(paraCelular(dos).sin_junta, ['2026-03-20']); assert.equal(quita(dos, r.id, HOY).datos.sin_junta, undefined);
  assert.deepEqual(desdeCelular(dos, { ...paraCelular(dos), sin_junta: ['2026-03-18', '2026-03-20'] }).sin_junta, ['2026-03-18', '2026-03-20']);
  const tres = anota(dos, { clase: 'sin_junta', datos: { fecha: '2026-03-18' } }, en).datos, cuatro = anota(tres, { clase: 'empieza', datos: { junta: juntaNueva(tres, '2026-03-20', ['elena'], d.serie), serie: d.serie } }, en); assert.deepEqual(cuatro.datos.sin_junta, ['2026-03-18']); assert.deepEqual(quita(cuatro.datos, cuatro.id, HOY).datos.sin_junta, ['2026-03-18', '2026-03-20']);
}));

// ───────────── Lo que un celular no ve ni cambia ─────────────

const MARTES = '2026-03-24', enCelular = { cookie: 'clave=abc123' };
/** El ejemplo, con la minuta del 16 de marzo ya mandada. */
const conMandada = () => { const d = ejemplo(), texto = L.minuta(d, '2026-03-16', { junta: 'j-0316', anio: false }).texto; assert.match(texto, /Mirador Azul/); return { ...d, por_revisar: null, juntas: d.juntas.map((j) => (j.id === 'j-0316' ? { ...j, mandada: { dia: '2026-03-16', texto, enviado: `${texto}\nCorregida.` } } : j)) }; };
const junta = (d, id) => d.juntas.find((j) => j.id === id);
test('al celular no le llega la minuta mandada que traía algo que hoy es reservado, y al guardar no se pierde', conCarpeta((c) => {
  const sin = conMandada(); assert.deepEqual(junta(paraCelular(sin), 'j-0316').mandada, junta(sin, 'j-0316').mandada);
  const uno = c.guarda(cambia(sin, 'a5', (a) => L.reserva(a, HOY).acuerdo)), ve = paraCelular(uno); assert.doesNotMatch(JSON.stringify(ve), /Mirador Azul/); assert.deepEqual(junta(ve, 'j-0316').mandada, { dia: '2026-03-16', texto: null, enviado: null, solo_en_computadora: true });
  const dos = c.guarda(desdeCelular(uno, cambia(ve, 'a6', (a) => L.cumple(a, HOY).acuerdo))); assert.deepEqual(junta(dos, 'j-0316').mandada, junta(uno, 'j-0316').mandada); assert.equal(dos.juntas.length, uno.juntas.length);
  const quita = { ...paraCelular(dos), juntas: paraCelular(dos).juntas.map(({ mandada, ...j }) => j) }; assert.deepEqual(junta(desdeCelular(dos, quita), 'j-0316').mandada, junta(uno, 'j-0316').mandada);
}));
test('si se marca como reservado el mismo día de la junta tampoco llega; si ya lo era desde antes, la minuta no lo traía y sí llega', () => {
  const d = conMandada(), esa = (x) => junta(paraCelular(x), 'j-0316').mandada;
  assert.equal(esa(cambia(d, 'a5', (a) => L.reserva(a, '2026-03-16').acuerdo)).texto, null); assert.equal(esa(cambia(d, 'a7', (a) => L.reserva(a, '2026-03-16').acuerdo)).texto, null);
  assert.equal(typeof esa(cambia(d, 'a7', (a) => L.reserva(a, '2026-03-12').acuerdo)).texto, 'string');
  assert.equal(esa(cambia(d, 'a7', (a) => ['2026-03-12', '2026-03-16', '2026-03-18'].reduce((x, dia, i) => L.reserva(x, dia, i !== 1).acuerdo, a))).texto, null);      // el día de la junta no lo era
});
test('una decisión reservada no sale al celular, y al guardar regresa a su lugar', conCarpeta((c) => {
  const d = ejemplo(), l = [{ id: 'd1', texto: 'Se pinta el taller.' }, { id: 'd2', texto: 'Se despide al jefe de almacén.', reservado: true }, { id: 'd3', texto: 'Se cambia el horario.' }];
  const uno = c.guarda({ ...d, por_revisar: null, juntas: d.juntas.map((j) => (j.id === 'j-0323' ? { ...j, decisiones: l } : j)) }), ve = paraCelular(uno); assert.doesNotMatch(JSON.stringify(ve), /despide/); assert.deepEqual(junta(ve, 'j-0323').decisiones.map((x) => x.id), ['d1', 'd3']);
  const mas = { ...ve, juntas: ve.juntas.map((j) => (j.id === 'j-0323' ? { ...j, decisiones: [...j.decisiones, { id: 'd2', texto: 'Se compra otra báscula.' }] } : j)) }, quedan = junta(desdeCelular(uno, mas), 'j-0323').decisiones;
  assert.deepEqual(quedan.map((x) => x.texto), ['Se pinta el taller.', 'Se despide al jefe de almacén.', 'Se cambia el horario.', 'Se compra otra báscula.']); assert.equal(new Set(quedan.map((x) => x.id)).size, 4);
}));
test('lo que se decidió en reserva sobre un acuerdo que sí se ve tampoco sale, y al guardar regresa', conCarpeta((c) => {
  const secreta = { dia: '2026-03-16', texto: 'Se le quita el bono.', de: 'elena', reservado: true }, uno = c.guarda(cambia(conMandada(), 'a2', (a) => ({ ...a, decisiones: [secreta] }))), ve = paraCelular(uno); assert.doesNotMatch(JSON.stringify(ve), /bono/); assert.deepEqual(ve.acuerdos.find((a) => a.id === 'a2').decisiones, []); assert.equal(junta(ve, 'j-0316').mandada.texto, null);
  const dos = c.guarda(desdeCelular(uno, cambia(ve, 'a2', (a) => L.decide(a, HOY, { texto: 'Se contrata otro flete.', de: 'elena', trato: 'Elena' }).acuerdo))).acuerdos.find((a) => a.id === 'a2'); assert.deepEqual(dos.decisiones[0], secreta); assert.equal(dos.decisiones.length, 2);
}));
test('un acuerdo anotado en el celular no se pierde aunque traiga el id de uno reservado', () => {
  const d = cambia(ejemplo(), 'a5', (a) => L.reserva(a, HOY).acuerdo), ve = paraCelular(d), nuevo = { ...ve.acuerdos[0], id: 'a5', texto: 'Pintar la entrada.' }, r = desdeCelular(d, { ...ve, acuerdos: [...ve.acuerdos, nuevo] });
  assert.equal(r.acuerdos.length, d.acuerdos.length + 1); assert.match(r.acuerdos.find((a) => a.id === 'a5').texto, /Mirador/); assert.equal(r.acuerdos.at(-1).texto, 'Pintar la entrada.'); assert.notEqual(r.acuerdos.at(-1).id, 'a5'); assert.deepEqual(revisa(r), []);
});
test('desde el celular no se guardan notas: contesta con un error y no cambia nada; en la computadora, sí', conCarpeta(async (c, d) => {
  const uno = c.guarda({ ...ejemplo(), por_revisar: null }), notas = { junta: 'j-0323', notas: 'Nadia manda la lista el viernes', propuestas: [], no_tomados: [] }; mkdirSync(join(d, 'app')); const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' }), host = `192.168.1.20:${s.puerto}`;
  try {
    const manda = (cabezas) => pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: JSON.stringify({ ...(cabezas ? paraCelular(uno) : uno), por_revisar: notas }), ...(cabezas ? { cabezas } : {}) });
    const r = await manda({ ...enCelular, host }); assert.equal(r.codigo, 422); assert.equal(JSON.parse(r.texto).clave, 'solo_en_computadora'); assert.match(JSON.parse(r.texto).error, /se leen en la computadora/); assert.equal(c.lee().version, uno.version);
    assert.equal((await manda()).codigo, 200); assert.equal(c.lee().por_revisar.notas, notas.notas);
  } finally { await s.cierra(); }
}));
test('deshacer no le quita a nada la marca de reservado: esa solo la quita la persona', conCarpeta((c) => {
  const a = (id) => c.lee().acuerdos.find((x) => x.id === id), cambiaA = (id, fn) => c.guarda(cambia(c.lee(), id, fn)), enElCelular = () => JSON.stringify(paraCelular(c.lee())), nota = { cita: 'Óscar pidió un aumento', texto: 'Óscar pidió un aumento', estado: 'por_revisar' }, p = { id: 'j-0323-p1', cita: 'Ver a un abogado', texto: 'Ver a un abogado', tipo: 'nuevo', estado: 'por_revisar' };
  c.guarda({ ...ejemplo(), por_revisar: { junta: 'j-0323', notas: 'Ver a un abogado\nÓscar pidió un aumento', propuestas: [p], no_tomados: [nota] }, juntas: ejemplo().juntas.map((j) => (j.id === 'j-0316' ? { ...j, decisiones: [{ id: 'd1', texto: 'Se cierra el turno de noche.' }, { id: 'd2', texto: 'Se pinta la entrada.' }] } : j)) });
  cambiaA('a6', (x) => L.decide(x, HOY, { texto: 'Se liquida a dos.', de: 'elena' }).acuerdo); const antes = c.lee(); assert.match(enElCelular(), /Mirador[\s\S]*Se liquida a dos/);
  // en un solo cambio se marca todo: un acuerdo, una decisión de otro, una de una junta, lo que salió de una propuesta y un comentario de las notas
  const nace = { id: p.id, texto: 'Ver a un abogado.', responsable: 'oscar', fecha: '2026-03-30', creado: HOY, junta: 'j-0323', reservado: true };
  c.guarda({ ...antes, juntas: antes.juntas.map((j) => (j.id === 'j-0316' ? L.reservaDecision(j, 'Se cierra el turno de noche.') : j)), por_revisar: { ...antes.por_revisar, propuestas: [{ ...p, estado: 'confirmada', quedo: p.id }], no_tomados: [{ ...nota, estado: 'descartada', reservado: true }] }, acuerdos: [...antes.acuerdos.map((x) => (x.id === 'a5' ? L.reserva(x, HOY).acuerdo : x.id === 'a6' ? L.reservaDecision(x, 'Se liquida a dos.') : x)), nace] });
  const secreto = /Mirador|liquida a dos|turno de noche|abogado|aumento/; assert.doesNotMatch(enElCelular(), secreto);
  const n = c.deshaz(); assert.doesNotMatch(enElCelular(), secreto); assert.match(enElCelular(), /Se pinta la entrada/); assert.deepEqual(a('a5').reservas, [{ dia: HOY, si: true }]); assert.equal(a(p.id), undefined);
  // de las notas vuelve lo que faltaba contestar, y vuelve tapado
  assert.deepEqual([n.por_revisar.propuestas[0].estado, n.por_revisar.propuestas[0].reservado, n.por_revisar.no_tomados[0].estado, n.por_revisar.no_tomados[0].reservado], ['por_revisar', true, 'por_revisar', true]); assert.deepEqual(revisa(n), []);
  // lo demás regresó tal cual, y al ir más atrás la marca sigue
  const sinMarcas = (d) => JSON.stringify({ ...d, version: 0, guardado: '' }, (k, x) => (['reservado', 'reservas'].includes(k) ? undefined : x)); assert.equal(sinMarcas(n), sinMarcas(antes)); c.deshaz(); assert.deepEqual(a('a6').decisiones ?? [], []); assert.ok(L.esReservado(a('a5'))); assert.doesNotMatch(enElCelular(), secreto);
  // si ella se la quita, ya no regresa; y si lo que deshace es justo eso, vuelve a ser reservado
  cambiaA('a5', (x) => L.reserva(x, HOY, false).acuerdo); cambiaA('a6', (x) => L.cumple(x, HOY).acuerdo); c.deshaz(); assert.equal(L.esReservado(a('a5')), false); assert.match(enElCelular(), /Mirador/); c.deshaz(); assert.ok(L.esReservado(a('a5')));
}));
test('una minuta mandada que traía algo hoy reservado sigue sin llegar a los celulares después de deshacer', conCarpeta((c) => {
  const uno = c.guarda({ ...ejemplo(), juntas: ejemplo().juntas.map((j) => (j.id === 'j-0316' ? { ...j, mandada: { dia: '2026-03-16', texto: 'Visitar a Hotel Mirador Azul', enviado: null } } : j)) }), laMinuta = () => paraCelular(c.lee()).juntas.find((j) => j.id === 'j-0316').mandada;
  assert.match(laMinuta().texto, /Mirador/); c.guarda(cambia(uno, 'a5', (a) => L.reserva(a, HOY).acuerdo)); assert.equal(laMinuta().texto, null); c.deshaz(); assert.equal(laMinuta().texto, null); assert.equal(laMinuta().solo_en_computadora, true);
}));
test('desde el celular se deshace lo suyo, pero no una marca de reservado', conCarpeta(async (c, d) => {
  const uno = c.guarda({ ...ejemplo(), por_revisar: null }); c.guarda(cambia(uno, 'a5', (a) => L.reserva(a, HOY).acuerdo)); mkdirSync(join(d, 'app')); const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' }), cabezas = { ...enCelular, host: `192.168.1.20:${s.puerto}` };
  const deshaz = () => pide(s.puerto, { ruta: '/deshaz', metodo: 'POST', cuerpo: JSON.stringify({ version: c.lee().version }), cabezas });
  try {
    const no = await deshaz(); assert.equal(no.codigo, 422); assert.doesNotMatch(no.texto, /Mirador/); assert.ok(L.esReservado(c.lee().acuerdos.find((a) => a.id === 'a5')));
    const ve = JSON.parse((await pide(s.puerto, { ruta: '/datos', cabezas })).texto); assert.equal((await pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: JSON.stringify(cambia(ve, 'a6', (a) => L.cumple(a, HOY).acuerdo)), cabezas })).codigo, 200);
    const si = await deshaz(); assert.equal(si.codigo, 200); assert.doesNotMatch(si.texto, /Mirador/); assert.equal(c.lee().acuerdos.find((a) => a.id === 'a6').cumplido, null); assert.ok(L.esReservado(c.lee().acuerdos.find((a) => a.id === 'a5')));
  } finally { await s.cierra(); }
}));
test('desde el celular también se deshace lo que toca otra junta, aunque el acuerdo haya cambiado de id', conCarpeta(async (c, d) => {
  const quitaTodo = ({ version, guardado, ...x }) => x, base = c.guarda({ ...ejemplo(), por_revisar: null, juntas: ejemplo().juntas.map((j) => ({ ...j, cerrada: true })), acuerdos: [...ejemplo().acuerdos, { id: 'j-0323-m1', texto: 'Ver a un abogado.', responsable: 'oscar', fecha: '2026-03-30', junta: 'j-0323', creado: HOY, reservado: true, cambios: [], cumplido: null, cancelado: null }] });
  mkdirSync(join(d, 'app')); let s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123' }); const cabezas = () => ({ ...enCelular, host: `192.168.1.20:${s.puerto}` }); let suyo = null;
  // lo mismo que hace la página en un celular: recuerda lo suyo, y se lo quita cuando ya no se puede
  const lee = async () => ({ ...JSON.parse((await pide(s.puerto, { ruta: '/datos', cabezas: cabezas() })).texto), ...(suyo ? { anotado: suyo } : {}) }), guarda = async (x) => { const r = await pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: JSON.stringify(x), cabezas: cabezas() }), n = JSON.parse(r.texto); if (r.codigo === 200) suyo = loQueSeQuita({ ...n, anotado: conSusIds(x.anotado, x, n) }, HOY); return { codigo: r.codigo, texto: r.texto }; };
  try {
    const nuevo = { id: 'j-0323-m1', propia: true, tipo: 'nuevo', texto: 'Pintar la entrada.', responsable: 'irene', fecha: '2026-04-06', es_otro: true, estado: 'confirmada' };
    for (const [clase, datos] of [['cambios', { acuerdo: 'a9', pasos: [{ que: 'completa', responsable: 'nadia', fecha: '2026-04-06' }] }], ['propuesta', { de: null, propuesta: nuevo }], ['empieza', { junta: juntaNueva(base, '2026-03-20', ['elena'], base.serie), serie: base.serie }]]) {
      const r = anota(await lee(), { clase, datos }, { dia: HOY, junta: null }); assert.equal((await guarda(r.datos)).codigo, 200, clase); assert.notDeepEqual(quitaTodo(c.lee()), quitaTodo(base)); if (clase === 'propuesta') assert.equal(c.lee().acuerdos.at(-1).id, 'j-0323-m1-2');
      const q = quita(await lee(), r.id, HOY); assert.equal(q.error, undefined, clase); const y = await guarda(q.datos); assert.equal(y.codigo, 200, `${clase}: ${y.texto}`); assert.deepEqual(quitaTodo(c.lee()), quitaTodo(base), clase);
    }
    // lo que se marca como reservado deja de llegarle: no hay cómo quitarlo desde ahí, y su texto tampoco se queda en el navegador
    const r = anota(await lee(), { clase: 'cambios', datos: { acuerdo: 'a5', pasos: [{ que: 'reserva', si: true }] } }, { dia: HOY, junta: null }); assert.equal((await guarda(r.datos)).codigo, 200); assert.equal(suyo, null); assert.equal(vigente(await lee(), HOY).capturas.length, 0);
    const otro = anota(await lee(), { clase: 'propuesta', datos: { de: null, propuesta: { ...nuevo, id: 'j-0323-m9', texto: 'Revisar el finiquito.', reservado: true } } }, { dia: HOY, junta: null }); assert.equal((await guarda(otro.datos)).codigo, 200); assert.equal(suyo, null); assert.ok(c.lee().acuerdos.some((a) => /finiquito/.test(a.texto)));
    // un celular no puede borrar lo que no cambió hoy
    const sin = await lee(); assert.equal((await guarda({ ...sin, acuerdos: sin.acuerdos.slice(1) })).codigo, 422);
  } finally { await s.cierra(); }
}));
test('de qué carpeta es la app y cerrarla solo se contesta en esta computadora, y otra página no puede cerrarla', conCarpeta(async (c, d) => {
  c.guarda(ejemplo()); mkdirSync(join(d, 'app')); let cerro = 0; const s = await sirve(c, { puerto: 0, wifi: true, clave: 'abc123', alCerrar: () => { cerro += 1; } }), cabezas = { ...enCelular, host: `192.168.1.20:${s.puerto}` }, cierra = (cuerpo, mas = {}) => pide(s.puerto, { ruta: '/cierra', metodo: 'POST', cuerpo: JSON.stringify(cuerpo), ...mas });
  try {
    assert.equal((await pide(s.puerto, { ruta: '/abierta', cabezas })).codigo, 404); assert.equal((await quienEsta(s.puerto)).carpeta, c.base);
    assert.equal((await cierra({ carpeta: c.base }, { cabezas })).codigo, 403); assert.equal((await cierra({ carpeta: '/otra' })).codigo, 403); assert.equal((await cierra({ carpeta: c.base }, { cabezas: { origin: 'http://otra-pagina.example' } })).codigo, 403); assert.equal(cerro, 0);
    assert.equal((await cierra({ carpeta: c.base })).codigo, 200); for (let i = 0; i < 50 && !cerro; i += 1) await new Promise((si) => setTimeout(si, 20)); assert.equal(cerro, 1); assert.deepEqual(await quienEsta(s.puerto), { libre: true });
  } finally { await s.cierra(); }
}));
test('un guardado grande no echa a perder los acentos', conCarpeta(async (c, d) => {
  const uno = c.guarda({ ...ejemplo(), por_revisar: { junta: 'j-0323', notas: 'ñáéíóú '.repeat(60000), propuestas: [], no_tomados: [] } }); mkdirSync(join(d, 'app')); const s = await sirve(c, { puerto: 0 });
  try { assert.equal((await pide(s.puerto, { ruta: '/datos', metodo: 'PUT', cuerpo: `${JSON.stringify(uno)} ` })).codigo, 200); assert.equal(c.lee().por_revisar.notas, uno.por_revisar.notas); } finally { await s.cierra(); }
}));
test('mientras no se cierra una junta de otro día, se corrige lo que ahí se acordó, su fecha y su responsable; después ya no', conCarpeta((c) => {
  const d = ejemplo(), al = abreCarpeta(c.base, { hoy: MARTES }), nuevo = { id: 'n1', texto: 'Algo.', responsable: 'nadia', fecha: '2026-03-27', junta: 'j-0323', creado: HOY, cambios: [], cumplido: null, cancelado: null }, uno = al.guarda({ ...d, por_revisar: null, acuerdos: [...d.acuerdos, nuevo] });
  const dos = al.guarda(cambia(uno, 'n1', (a) => L.mueve(a, HOY, '2026-03-30').acuerdo)); assert.equal(dos.acuerdos.at(-1).fecha, '2026-03-30'); assert.equal(L.fichaDeAcuerdo(dos, 'n1', MARTES).movido, 0);
  const otro = al.guarda(cambia(dos, 'n1', (a) => ({ ...a, responsable: 'oscar' }))), tres = al.guarda({ ...otro, juntas: otro.juntas.map((j) => ({ ...j, cerrada: true })) }); assert.throws(() => al.guarda(cambia(tres, 'n1', (a) => L.mueve(a, HOY, '2026-04-02').acuerdo)), /fecha original/); assert.throws(() => al.guarda(cambia(tres, 'n1', (a) => ({ ...a, responsable: 'nadia' }))), /primer responsable/);
}));

// ───────────── Las órdenes, como las corre una persona ─────────────

test('abrir dos veces no da error: la segunda usa la que ya está; si se pide de otro modo, gana lo último', conPersona(async ({ corre, prende, d }) => {
  assert.equal((await corre('empieza', 'acuerdos/ejemplo/datos.json')).codigo, 0); const puerto = String(await libre()), abre = ['abre', '--puerto', puerto], uno = await prende(...abre); assert.match(uno.sale, new RegExp(`La app está en http://127\\.0\\.0\\.1:${puerto}/`));
  const dos = await corre(...abre); assert.deepEqual([dos.codigo, dos.mal], [0, '']); assert.match(dos.sale, new RegExp(`ya estaba abierta en http://127\\.0\\.0\\.1:${puerto}/`));
  const tres = await prende(...abre, '--wifi'); assert.equal(await uno.fin, 0); assert.match(uno.sale, /se volvió a abrir en otra ventana/); assert.equal((await quienEsta(+puerto)).wifi, true); assert.match(tres.sale, new RegExp(`La app está en http://127\\.0\\.0\\.1:${puerto}/`));
  const clave = () => readFileSync(join(d, 'datos', 'clave_wifi.txt'), 'utf8').trim(), vieja = clave(), entra = async (x) => (await pide(+puerto, { ruta: '/datos', cabezas: { host: `192.168.1.20:${puerto}`, cookie: `clave=${x}` } })).codigo; assert.equal(await entra(vieja), 200);
  await prende(...abre, '--wifi', '--otra-clave'); assert.notEqual(clave(), vieja); assert.deepEqual([await entra(vieja), await entra(clave())], [403, 200]);      // la clave vieja deja de servir aunque la app ya estuviera abierta
  await prende(...abre); assert.equal((await quienEsta(+puerto)).wifi, false);
}));
test('si el paquete se actualiza con la app abierta, al abrirla otra vez queda la nueva', conPersona(async ({ corre, prende, d }) => {
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const puerto = String(await libre()), uno = await prende('abre', '--puerto', puerto); writeFileSync(join(d, 'acuerdos/motor/textos.js'), `${readFileSync(join(d, 'acuerdos/motor/textos.js'), 'utf8')}// otra versión\n`);
  const dos = await prende('abre', '--puerto', puerto); assert.equal(await uno.fin, 0); assert.match(dos.sale, new RegExp(`La app está en http://127\\.0\\.0\\.1:${puerto}/`)); assert.match((await corre('abre', '--puerto', puerto)).sale, /ya estaba abierta/);
}));
test('si la app abierta tarda en contestar porque la computadora está ocupada, se usa esa y no se prende otra', { skip: process.platform === 'win32' && 'Windows no deja pausar un programa' }, conPersona(async ({ corre, prende }) => {
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const puerto = String(await libre()), { p } = await prende('abre', '--puerto', puerto); p.kill('SIGSTOP'); const sigue = setTimeout(() => p.kill('SIGCONT'), 2500);
  try { const dos = await prende('abre', '--puerto', puerto); assert.match(dos.sale, new RegExp(`ya estaba abierta en http://127\\.0\\.0\\.1:${puerto}/`)); } finally { clearTimeout(sigue); p.kill('SIGCONT'); }
}));
test('las órdenes no guardan nada dentro del paquete, y sin pantallas la app dice qué falta', conPersona(async ({ corre, d }) => {
  rmSync(join(d, 'acuerdos/app'), { recursive: true, force: true }); await corre('empieza', 'acuerdos/ejemplo/datos.json'); const r = await corre('abre'); assert.equal(r.codigo, 1); assert.match(r.mal, /no está acuerdos\/app\/index\.html/);
  const dentro = spawnSync(process.execPath, ['motor/orden.mjs', 'empieza', 'ejemplo/datos.json'], { cwd: join(d, 'acuerdos'), encoding: 'utf8' }); assert.equal(dentro.status, 1); assert.match(dentro.stderr, /desde la carpeta de la persona/); assert.equal(existsSync(join(d, 'acuerdos/datos')), false);
}, { propias: false }));
test('si el puerto lo usa otro programa, la app abre en el que sigue y lo dice', conPersona(async ({ corre, prende }) => {
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const otro = createServer((_, da) => da.end('{"app":"otra"}')), puerto = await libre(); await new Promise((si) => otro.listen(puerto, '127.0.0.1', si));
  try { const s = await prende('abre', '--puerto', String(puerto)); assert.match(s.sale, new RegExp(`El puerto ${puerto} ya lo usa otro programa, así que esta vez quedó en el \\d+`)); assert.doesNotMatch(s.sale, /EADDRINUSE/); assert.match((await corre('abre', '--puerto', String(puerto))).sale, /ya estaba abierta/); } finally { otro.closeAllConnections?.(); await new Promise((si) => otro.close(si)); }
}));
test('propone no borra lo que la persona no ha contestado, tampoco un comentario; estado enseña los ids', conPersona(async ({ corre, d }) => {
  const u = join(d, 'datos', 'acuerdos.json'), datos = () => JSON.parse(readFileSync(u, 'utf8')), propone = (...x) => corre('propone', 'acuerdos/ejemplo/propuestas.json', '--hoy', HOY, ...x), contesta = (k, estado) => writeFileSync(u, JSON.stringify({ ...datos(), por_revisar: { ...datos().por_revisar, [k]: datos().por_revisar[k].map((x) => ({ ...x, estado })) } }));
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); assert.equal((await propone()).codigo, 0); assert.deepEqual(datos().por_revisar.no_tomados.map((x) => [x.id, x.estado]), [['j-0323-c1', 'por_revisar']]);
  assert.match((await propone()).mal, /5 propuestas y 1 comentario/); contesta('propuestas', 'confirmada'); const no = await propone(); assert.equal(no.codigo, 1); assert.match(no.mal, /falta contestar 1 comentario\..*--encima/); assert.match((await corre('estado', '--hoy', HOY)).sale, /falta contestar 1 comentario en la app/);
  contesta('no_tomados', 'descartada'); assert.equal((await propone()).codigo, 0); assert.equal((await propone('--encima')).codigo, 0);
  const barniz = L.revisaPropuestas(datos(), datos().por_revisar.propuestas, HOY, { notas: datos().por_revisar.notas }).propuestas[3]; assert.match(barniz.falta.find((x) => x.dato === 'responsable').pregunta, /¿Quién revisa las quejas/);      // la pregunta de las notas no se pierde aunque falten los dos datos
  assert.match((await corre('estado', '--todo', '--hoy', HOY)).sale, /\[elena\] Elena Robledo Paz[\s\S]*\[j-0323\] lun 23 mar, abierta[\s\S]*- \[a1\] Cotizar la sierra/); assert.match((await corre('ayuda')).sale, /--encima/);
}));
test('lo que ya se contestó no se vuelve a proponer, aunque se corra otra vez con --encima o ya se hayan cerrado las propuestas', conPersona(async ({ corre, d }) => {
  const u = join(d, 'datos', 'acuerdos.json'), datos = () => JSON.parse(readFileSync(u, 'utf8')), propone = (...x) => corre('propone', 'acuerdos/ejemplo/propuestas.json', '--hoy', HOY, ...x), c = abreCarpeta(d, { hoy: HOY }), porVer = () => datos().por_revisar.propuestas.filter((x) => x.estado === 'por_revisar').map((x) => x.id);
  const confirma = (id) => { const x = c.lee(), p = x.por_revisar.propuestas.find((y) => y.id === id); c.guarda(anota(x, { clase: 'propuesta', datos: { de: id, propuesta: { ...p, estado: 'confirmada', es_otro: true } } }, { dia: HOY, junta: 'j-0323' }).datos); };
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); await propone(); confirma('j-0323-p3'); c.guarda(anota(c.lee(), { clase: 'fuera', datos: { de: 'j-0323-p4' } }, { dia: HOY, junta: 'j-0323' }).datos);
  for (let i = 0; i < 2; i += 1) { const r = await propone('--encima'); assert.equal(r.codigo, 0); assert.match(r.sale, /Dejé fuera 2 cosas que ya se habían contestado en la app/); assert.deepEqual(porVer(), ['j-0323-p1', 'j-0323-p2', 'j-0323-p5']); assert.equal(datos().por_revisar.propuestas.length, 5); }
  // una corregida del mismo renglón es la misma; otra que trae el id de una contestada llega con el suyo
  const p = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo/propuestas.json'), 'utf8')), cita = 'Pintar la entrada, Irene, 30 de marzo'; writeFileSync(join(d, 'mas.json'), JSON.stringify({ ...p, notas: `${p.notas}\n- ${cita}`, propuestas: [{ ...p.propuestas[2], texto: 'Cerrar ya la compra de la sierra.' }, { id: 'j-0323-p3', tipo: 'nuevo', texto: 'Pintar la entrada.', responsable: 'irene', fecha: '2026-03-30', cita }], no_tomados: [] }));
  assert.match((await corre('propone', 'mas.json', '--encima', '--hoy', HOY)).sale, /Dejé fuera una cosa/); assert.deepEqual(porVer(), ['j-0323-p3-2']);
  // ya cerradas las propuestas, se compara con lo que quedó en esa junta
  c.guarda({ ...c.lee(), por_revisar: null }); assert.match((await corre('propone', 'acuerdos/ejemplo/propuestas.json', '--hoy', HOY)).sale, /Dejé fuera una cosa/); assert.equal(datos().por_revisar.propuestas.some((x) => /Cerrar la compra/.test(x.texto)), false);
  writeFileSync(join(d, 'igual.json'), JSON.stringify({ ...p, propuestas: [p.propuestas[2]], no_tomados: [] })); c.guarda({ ...c.lee(), por_revisar: null }); const v = datos().version; assert.match((await corre('propone', 'igual.json', '--hoy', HOY)).sale, /^No quedó nada nuevo por revisar\. Dejé fuera una cosa/); assert.equal(datos().version, v);
}));
test('lo que suena delicado y no dice si es reservado no se guarda, y la orden lo nombra sin repetirlo', conPersona(async ({ corre, d }) => {
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const p = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo/propuestas.json'), 'utf8')), cita = 'Subirle el sueldo a Nadia el viernes', u = join(d, 'datos', 'acuerdos.json'), datos = () => JSON.parse(readFileSync(u, 'utf8'));
  const propone = (mas, sueltos = []) => { writeFileSync(join(d, 'x.json'), JSON.stringify({ ...p, notas: `${p.notas}\n- ${cita}`, propuestas: [...p.propuestas, { tipo: 'nuevo', texto: 'Subirle el sueldo a Nadia.', responsable: 'elena', fecha: '2026-03-27', cita, ...mas }], no_tomados: sueltos })); return corre('propone', 'x.json', '--hoy', HOY); };
  const no = await propone({}, [{ cita }]); assert.equal(no.codigo, 1); assert.match(no.mal, /^No guardé nada: la propuesta 6 y el comentario 1 parecen delicadas\. En cada una pon "reservado": true, o confirma que no lo es con "reservado": false/); assert.doesNotMatch(no.mal + no.sale, /sueldo|Nadia/); assert.equal(datos().por_revisar, null);
  const si = await propone({ reservado: true }); assert.equal(si.codigo, 0); assert.doesNotMatch(si.sale, /sueldo/); assert.equal(datos().por_revisar.propuestas[5].reservado, true); assert.equal((await corre('deshaz', '--hoy', HOY)).codigo, 0); assert.equal((await propone({ reservado: false })).codigo, 0);
  // con la lista de personas reconoce también un nombre poco común
  const c = abreCarpeta(d, { hoy: HOY }); c.guarda({ ...c.lee(), personas: [...c.lee().personas, { id: 'ixmukane', nombre: 'Ixmukané Canul' }], por_revisar: null }); const rara = await propone({ texto: 'Ver el bono para Ixmukané.', cita: 'Ver el bono para Ixmukané' }); assert.equal(rara.codigo, 1); assert.match(rara.mal, /la propuesta 6 parece delicada/); assert.doesNotMatch(rara.mal, /bono|Ixmukan/);
}));
test('estado no dice quién lleva algo reservado, y recordatorio avisa que lo dejó fuera', conPersona(async ({ corre, d }) => {
  const x = ejemplo(), corto = (r) => r.sale.split('\n').filter((y) => /pendientes?, /.test(y)); writeFileSync(join(d, 'uno.json'), JSON.stringify({ ...x, acuerdos: [...x.acuerdos, { id: 'r1', texto: 'Ver a un abogado.', responsable: 'irene', fecha: '2026-03-13', junta: 'j-0309', creado: '2026-03-09', reservado: true }] }));
  await corre('empieza', 'uno.json'); const r = await corre('estado', '--hoy', HOY); assert.equal(corto(r).some((y) => /Irene/.test(y)), false); assert.match(r.sale, /Quedan 5 acuerdos sin cumplir/); assert.match(r.sale, /Además hay 1 acuerdo reservado, que no está en estas cuentas\. Lo que dice se ve en la app\./); assert.doesNotMatch(r.sale, /abogado/);
  // a todos les dice lo mismo, para no decir de quién es
  const avisos = await Promise.all(['irene', 'tomas'].map(async (p) => (await corre('recordatorio', p, '--hoy', HOY)).sale.split('\n').filter((y) => /reservado/.test(y)).join())); assert.match(avisos[0], /Lo reservado no va en este mensaje\. En total hay 1 acuerdo reservado, y esta orden no dice de quién es/); assert.equal(avisos[0], avisos[1]);
  writeFileSync(join(d, 'dias.json'), JSON.stringify({ sin_junta: ['2026-04-06', '2026-04-13'] })); await corre('agrega', 'dias.json'); await corre('agrega', 'dias.json'); assert.deepEqual(JSON.parse(readFileSync(join(d, 'datos/acuerdos.json'), 'utf8')).sin_junta, ['2026-04-06', '2026-04-13']);
  writeFileSync(join(d, 'junta.json'), JSON.stringify({ juntas: [{ id: 'j-0406', serie: x.serie, fecha: '2026-04-06', asistentes: ['elena'] }] })); await corre('agrega', 'junta.json'); assert.deepEqual(JSON.parse(readFileSync(join(d, 'datos/acuerdos.json'), 'utf8')).sin_junta, ['2026-04-13']);
}));
test('--ejemplo prueba las pantallas de la persona con la empresa inventada, sin tocar sus datos', conPersona(async ({ corre, prende, d }) => {
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const u = join(d, 'datos', 'acuerdos.json'), suyos = readFileSync(u, 'utf8'); await corre('empieza', '--ejemplo'); assert.equal((await corre('propone', 'acuerdos/ejemplo/propuestas.json', '--ejemplo')).codigo, 0);
  const puerto = await libre(), s = await prende('abre', '--ejemplo', '--puerto', String(puerto)); assert.match(s.sale, /\?hoy=2026-03-23/); assert.equal((await pide(puerto)).texto, 'mis pantallas'); assert.equal(JSON.parse((await pide(puerto, { ruta: '/datos' })).texto).por_revisar.propuestas.length, 5);
  const { carpeta } = await quienEsta(puerto); assert.notEqual(carpeta, d); await corre('empieza', '--ejemplo'); assert.equal(JSON.parse((await pide(puerto, { ruta: '/datos' })).texto).por_revisar, null); assert.equal(readFileSync(u, 'utf8'), suyos); assert.equal(existsSync(join(d, 'respaldos')), false); rmSync(carpeta, { recursive: true, force: true });
}));
test('lo que CONSTRUYELA.md dice que hay en el código es lo que hay, y ningún programa del motor se queda sin leer', () => {
  const guia = readFileSync(join(PAQUETE, 'CONSTRUYELA.md'), 'utf8'), completos = /```\n(motor\/orden\.mjs[\s\S]*?)```/.exec(guia)[1].trim().split(/\s+/), [, busca, menos] = /grep -rnoIE '([^']+)' app motor \| grep -vE '([^']+)'/.exec(guia);
  const todos = (k) => readdirSync(join(PAQUETE, k), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? todos(`${k}/${x.name}`) : [`${k}/${x.name}`])), hay = [...todos('app'), ...todos('motor')], texto = (n) => readFileSync(join(PAQUETE, n), 'utf8');
  assert.equal(completos.length, 10); for (const n of completos) assert.ok(existsSync(join(PAQUETE, n)), n); for (const n of hay.filter((x) => x.endsWith('.mjs') || new RegExp(menos).test(`${x}:`))) assert.ok(completos.includes(n), `${n} se salta la búsqueda y no está entre los que se leen completos`);
  const sale = hay.filter((n) => /\.(js|mjs|css|html|txt)$/.test(n) && !new RegExp(menos).test(`${n}:`)).flatMap((n) => [...texto(n).matchAll(new RegExp(busca, 'g'))].map(([x]) => `${n} ${x}`));
  assert.deepEqual([...new Set(sale)].sort(), ['app/piezas/componentes.js https://wa.me', 'app/piezas/graficas.js innerHTML', 'app/piezas/iconos.js innerHTML', 'app/piezas/letras/inter-LICENSE.txt http://scripts.sil.org', 'app/piezas/letras/inter-LICENSE.txt https://github.com', 'motor/acuerdos.js https://wa.me']); assert.equal(sale.filter((x) => /LICENSE/.test(x)).length, 3);
  assert.deepEqual(todos('pruebas').filter((n) => /\b(spawn|spawnSync|execFile|createServer)\(/.test(texto(n)) && !completos.includes(n)).sort(), ['pruebas/acceso.test.js', 'pruebas/guarda.test.js', 'pruebas/recorrido.mjs']); assert.equal([...texto('app/app.js').matchAll(/\bfetch\(/g)].length, 1);
});
test('las órdenes de ACTUALIZAR.md sirven dos veces seguidas, y nada se pierde', { skip: process.platform !== 'darwin' && 'son las de Mac' }, conPersona(async ({ d, corre }) => {
  const guia = readFileSync(join(PAQUETE, 'ACTUALIZAR.md'), 'utf8'), ordenes = [...guia.matchAll(/```sh\n([\s\S]*?)```/g)].map((x) => x[1].replace(/^ {3}/gm, '')), la = (que) => { const l = ordenes.filter((x) => que.test(x)); assert.equal(l.length, 1, String(que)); return l[0]; }, hace = (t) => spawnSync('bash', ['-c', t], { cwd: d, encoding: 'utf8' });
  await corre('empieza', 'acuerdos/ejemplo/datos.json'); const datos = readFileSync(join(d, 'datos/acuerdos.json'), 'utf8'), huellas = () => hace("cd acuerdos && find . -type f ! -name HUELLAS.txt | sed 's|^./||' | sort | xargs shasum -a 256 > HUELLAS.txt"); huellas();
  for (const vez of [1, 2]) {
    const uno = hace(la(/mkdir nuevo/)); assert.equal(uno.status, 0, uno.stderr); assert.deepEqual(readdirSync(join(d, 'nuevo')), []);
    // ella deja ahí el .zip y el paquete nuevo, que trae un archivo distinto
    writeFileSync(join(d, 'nuevo/acuerdos.zip'), 'x'); hace(`cp -R acuerdos nuevo/acuerdos && echo '// vez ${vez}' >> nuevo/acuerdos/motor/textos.js && cd nuevo/acuerdos && shasum -a 256 $(awk '{print $2}' HUELLAS.txt) > H && mv H HUELLAS.txt`);
    assert.equal(hace(la(/HUELLAS\.txt nuevo/)).stdout.trim(), 'motor/textos.js'); const igual = hace(la(/estado --todo/)); assert.deepEqual([igual.status, igual.stdout], [0, '']);
    const cambia = hace(la(/mv acuerdos/)); assert.equal(cambia.status, 0, cambia.stderr); assert.match(readFileSync(join(d, 'acuerdos/motor/textos.js'), 'utf8'), new RegExp(`// vez ${vez}\\n$`)); assert.equal(hace(la(/orden\.mjs acceso/)).status, 0); assert.deepEqual(readdirSync(join(d, 'nuevo')), ['acuerdos.zip']);
  }
  const hay = readdirSync(join(d, 'respaldos/acuerdos')); assert.ok(hay.some((x) => x.startsWith('paquete_anterior_'))); assert.equal(hay.filter((x) => x.startsWith('nuevo_anterior_')).length, 1); assert.equal(readFileSync(join(d, 'datos/acuerdos.json'), 'utf8'), datos);
}));
test('las órdenes de DATOS.md y PANTALLAS.md no escriben encima de lo que ya había', { skip: process.platform !== 'darwin' && 'son las de Mac' }, conPersona(async ({ d, corre }) => {
  const la = (n, que) => { const l = [...readFileSync(join(PAQUETE, n), 'utf8').matchAll(/```sh\n([\s\S]*?)```/g)].map((x) => x[1]).filter((x) => que.test(x)); assert.equal(l.length, 1, `${n}: ${que}`); return () => spawnSync('bash', ['-c', l[0]], { cwd: d, encoding: 'utf8' }); };
  const aparta = la('DATOS.md', /primera_carga/), copia = la('PANTALLAS.md', /app\/vistas\/hoy\.js/), cargas = [];
  for (const vez of [1, 2]) { assert.equal((await corre('empieza', 'acuerdos/ejemplo/datos.json')).codigo, 0); cargas.push(readFileSync(join(d, 'datos/acuerdos.json'), 'utf8')); assert.equal(aparta().status, 0); if (vez === 1) await new Promise((r) => setTimeout(r, 1100)); }
  assert.deepEqual(readdirSync(join(d, 'respaldos/acuerdos')).filter((x) => x.startsWith('primera_carga')).map((x) => readFileSync(join(d, 'respaldos/acuerdos', x), 'utf8')).sort(), [...cargas].sort());
  copia(); const suya = join(d, 'app/vistas/hoy.js'); assert.equal(readFileSync(suya, 'utf8'), readFileSync(join(d, 'acuerdos/app/vistas/hoy.js'), 'utf8')); writeFileSync(suya, '// lo que ella pidió'); copia(); assert.equal(readFileSync(suya, 'utf8'), '// lo que ella pidió');
}));
test('de un cumplido se acepta el día en que quedó o si quedó a tiempo, y se rechaza lo que no puede ser', conCarpeta((c) => {
  const con = (mas) => ({ ...cambia(ejemplo(), 'a4', (a) => ({ ...a, cumplido: { ...a.cumplido, ...mas } })), por_revisar: null }), mal = (mas) => revisa(con(mas)).join(' ');
  for (const x of [{}, { quedo: '2026-03-12' }, { a_tiempo: true }, { a_tiempo: false }]) assert.equal(mal(x), ''); assert.match(mal({ quedo: '2026-03-20' }), /quedó después del día en que se anotó/); assert.match(mal({ quedo: 'el jueves' }), /el día en que quedó/); assert.match(mal({ a_tiempo: 'sí' }), /«a_tiempo» solo puede ser true o false/);
  c.guarda(con({ a_tiempo: true })); assert.equal(c.lee().acuerdos.find((a) => a.id === 'a4').cumplido.a_tiempo, true); assert.throws(() => c.guarda({ ...con({ a_tiempo: 'sí' }), version: 1 }));
}));
test('desde un celular se anota si quedó a tiempo, y llega completo a la computadora', () => {
  const d = { version: 1, ...ejemplo(), por_revisar: null }, suyo = paraCelular(d), hizo = (como) => desdeCelular(d, anota(suyo, { clase: 'cambios', datos: { acuerdo: 'a2', pasos: [{ que: 'cumple', ...como }] } }, { dia: HOY, junta: 'j-0323' }).datos);
  for (const como of [{ a_tiempo: true }, { a_tiempo: false }, { quedo: '2026-03-16' }]) { const x = hizo(como), y = x.datos ?? x, a = y.acuerdos.find((z) => z.id === 'a2'); assert.deepEqual(a.cumplido, { dia: HOY, nota: null, ...como }); assert.deepEqual(paraCelular(y).acuerdos.find((z) => z.id === 'a2').cumplido, a.cumplido); }
});
test('las funciones y las órdenes que nombran las guías existen', () => {
  const guia = (n) => readFileSync(join(PAQUETE, n), 'utf8'), orden = guia('motor/orden.mjs') + guia('pruebas/recorrido.mjs'), propio = guia('app/propio.css'), guias = ['CONSTRUYELA.md', 'DATOS.md', 'PANTALLAS.md', 'ACTUALIZAR.md'];
  for (const n of guias) for (const [, f] of guia(n).matchAll(/`([a-z]\w+)\(/gi)) assert.equal(typeof L[f], 'function', `${n} nombra ${f}, que no existe`);
  for (const n of guias) for (const [x] of guia(n).matchAll(/(?<![\w-])--(?!test\b|version\b)[a-z][a-z-]+/g)) assert.ok(orden.includes(`'${x}'`) || propio.includes(`${x}:`), `${n} nombra ${x}, que no existe`);
});
