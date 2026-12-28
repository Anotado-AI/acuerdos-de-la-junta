// El doble clic: qué archivo deja la orden «acceso», que encuentre Node aunque haya cambiado de lugar y qué dice si falta o es viejo. Ninguna prueba abre un navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FALTA, LEJOS, VIEJO, paraMac, paraWindows } from '../motor/acceso.mjs';
import { avisaNodo } from '../motor/nodo.mjs';
import { quienEsta } from '../motor/sirve.mjs';
import { PAQUETE, conPersona, libre } from './ayudas.mjs';

const EN_WINDOWS = process.platform === 'win32', soloMac = { skip: EN_WINDOWS && 'en Windows el archivo es .bat' }, UNO = `Abrir la junta.${EN_WINDOWS ? 'bat' : 'command'}`, OTRO = `Abrir la junta con celulares.${EN_WINDOWS ? 'bat' : 'command'}`;
const conDatos = (fn) => conPersona(async (x) => { assert.equal((await x.corre('empieza', 'acuerdos/ejemplo/datos.json')).codigo, 0); await fn(x); }), accesos = (d) => readdirSync(d).filter((x) => x.startsWith('Abrir')).sort();
const programa = (f, texto) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, `#!/bin/sh\n${texto}\n`); chmodSync(f, 0o755); return f; };
/** Corre el archivo de doble clic como lo haría la Mac, con otro PATH y sin los lugares donde esta computadora sí tiene Node. */
const abre = (f, { camino = '/usr/bin:/bin', casa = '/no/existe', nodo = '/ya/no/esta/node' } = {}) => { const t = readFileSync(f, 'utf8'); assert.ok(t.includes(`'${process.execPath}'`)); writeFileSync(`${f}.prueba`, t.replace(`'${process.execPath}'`, `'${nodo}'`).replace(' /usr/local/bin/node /opt/homebrew/bin/node ', ' ')); return spawnSync('/bin/sh', [`${f}.prueba`], { encoding: 'utf8', cwd: tmpdir(), env: { PATH: camino, HOME: casa } }); };

test('acceso deja un archivo para esta computadora, y otro para los celulares solo si se pide', conDatos(async ({ corre, d }) => {
  const lista = () => readdirSync(join(d, 'acuerdos'), { recursive: true }).sort(), antes = lista(), r = await corre('acceso'); assert.equal(r.codigo, 0, r.mal); assert.match(r.sale, /«Abrir la junta» abre la app con doble clic\..*se cierra al cerrarla/); assert.deepEqual(accesos(d), [UNO]); assert.deepEqual(lista(), antes);
  const uno = readFileSync(join(d, UNO), 'utf8'); assert.match(uno, /abre --ventana\r?\n/); assert.doesNotMatch(uno, /--wifi|https?:|curl|install/); if (!EN_WINDOWS) assert.equal(statSync(join(d, UNO)).mode & 0o111, 0o111);
  assert.equal((await corre('acceso', '--wifi')).codigo, 0); assert.deepEqual(accesos(d), [OTRO, UNO]); assert.match(readFileSync(join(d, OTRO), 'utf8'), /abre --ventana --wifi\r?\n/); assert.equal(readFileSync(join(d, UNO), 'utf8'), uno);
}));
test('acceso no escribe encima de un archivo de la persona con el mismo nombre', conDatos(async ({ corre, d }) => {
  for (const [suyo, ...mas] of [[OTRO, '--wifi'], [UNO], [UNO, '--wifi']]) {
    writeFileSync(join(d, suyo), 'algo suyo'); const antes = accesos(d), r = await corre('acceso', ...mas); assert.equal(r.codigo, 1); assert.ok(r.mal.includes(`Ya hay un archivo «${suyo}» que no hizo la app, y no lo toqué`), r.mal); assert.deepEqual(accesos(d), antes); assert.equal(readFileSync(join(d, suyo), 'utf8'), 'algo suyo'); rmSync(join(d, suyo));
  }
  for (const _ of [1, 2]) assert.equal((await corre('acceso', '--wifi')).codigo, 0); assert.deepEqual(accesos(d), [OTRO, UNO]);      // los suyos sí los vuelve a hacer
}));
test('sin datos no se hace ningún archivo, y fuera de la carpeta de la persona tampoco', conPersona(async ({ corre, raiz, d }) => {
  const r = await corre('acceso'); assert.equal(r.codigo, 1); assert.match(r.mal, /Todavía no hay datos/); assert.deepEqual(accesos(d), []);
  const lejos = spawnSync(process.execPath, [join(d, 'acuerdos/motor/orden.mjs'), 'acceso'], { cwd: raiz, encoding: 'utf8' }); assert.equal(lejos.status, 1); assert.match(lejos.stderr, /tiene que estar dentro de la carpeta de la persona/); assert.deepEqual(accesos(raiz), []);
}));
test('el doble clic encuentra Node donde esté, y si no hay o es viejo lo dice en español', soloMac, conDatos(async ({ corre, raiz, d }) => {
  await corre('acceso', '--wifi'); const f = join(d, UNO), repite = '[ "$1" = -e ] && exit 0\necho "en $(pwd): $*"', dice = (mas = '') => `en ${d}: acuerdos/motor/orden.mjs abre --ventana${mas}\n`, uno = programa(join(raiz, 'uno/node'), repite);
  assert.equal(abre(f, { nodo: uno }).stdout, dice()); assert.equal(abre(join(d, OTRO), { nodo: uno }).stdout, dice(' --wifi'));      // donde estaba
  assert.equal(abre(f, { camino: `${join(raiz, 'uno')}:/usr/bin:/bin` }).stdout, dice());      // en otro lugar que la computadora conoce
  programa(join(raiz, 'casa/.nvm/versions/node/v18.0.0/bin/node'), 'exit 44'); programa(join(raiz, 'casa/.nvm/versions/node/v24.0.0/bin/node'), repite); assert.equal(abre(f, { casa: join(raiz, 'casa') }).stdout, dice());      // se salta el viejo y usa el nuevo
  programa(join(raiz, 'viejo/node'), 'exit 44'); const v = abre(f, { camino: `${join(raiz, 'viejo')}:/usr/bin:/bin` }); assert.deepEqual([v.status, v.stdout], [1, `${VIEJO}\n`]);
  const n = abre(f); assert.deepEqual([n.status, n.stdout], [1, `${FALTA}\n`]);
  cpSync(f, join(raiz, UNO)); const l = abre(join(raiz, UNO)); assert.deepEqual([l.status, l.stdout], [1, `${LEJOS('acuerdos')}\n`]);
}));
test('el doble clic abre la app de verdad y le pide su dirección al navegador; si ya estaba abierta, usa esa, y si el puerto es de otro, el que sigue', { ...soloMac, timeout: 60000 }, conDatos(async ({ corre, deja, raiz, d }) => {
  await corre('acceso'); const f = join(d, UNO), pidio = join(raiz, 'pidio.txt'), bin = join(raiz, 'bin'), puerto = await libre(); for (const x of ['open', 'xdg-open']) programa(join(bin, x), `echo "$1" >> '${pidio}'`);      // un navegador de mentira
  const otro = createServer((_, da) => da.end('otro programa')); await new Promise((si) => { otro.listen(puerto, '127.0.0.1', si); });
  writeFileSync(f, readFileSync(f, 'utf8').replace('abre --ventana', `abre --ventana --puerto ${puerto}`)); const prende = () => deja('/bin/sh', [f], { cwd: tmpdir(), env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` } });
  try {
    const uno = await prende(), url = /^La app está en (http:\/\/127\.0\.0\.1:\d+\/)$/m.exec(uno.sale)?.[1]; assert.ok(url, uno.sale); assert.match(uno.sale, new RegExp(`El puerto ${puerto} ya lo usa otro programa`)); assert.match(uno.sale, /Al cerrarla se cierra la app/); assert.equal((await (await fetch(`${url}datos`)).json()).acuerdos.length, 9); assert.equal(await (await fetch(url)).text(), 'mis pantallas');
    const dos = await prende(); assert.match(dos.sale, new RegExp(`^La app ya estaba abierta en ${url}\\nEsta ventana ya la puedes cerrar`)); for (let i = 0; i < 50 && !(existsSync(pidio) && readFileSync(pidio, 'utf8').split('\n').length > 2); i += 1) await new Promise((r) => { setTimeout(r, 100); }); assert.equal(readFileSync(pidio, 'utf8'), `${url}\n${url}\n`);
    assert.equal((await quienEsta(Number(new URL(url).port))).carpeta, d);
  } finally { otro.closeAllConnections?.(); await new Promise((si) => { otro.close(si); }); }
}));
test('el de Windows lleva lo mismo: entra a la carpeta, busca Node, avisa y abre', () => {
  const b = paraWindows({ nodo: 'C:\\Program Files\\100% mío\\node.exe', paquete: 'acuerdos' });
  assert.ok(b.endsWith('pause\r\n')); assert.ok(b.split('\n').slice(0, -1).every((x) => x.endsWith('\r'))); assert.match(b, /\r\ncd \/d "%~dp0"\r\nset "APP=acuerdos\\motor\\orden\.mjs"\r\n/); assert.match(b, /"C:\\Program Files\\100%% mío\\node\.exe" "node\.exe" "%ProgramFiles%\\nodejs\\node\.exe"/); assert.match(b, /"%NODO%" "%APP%" abre --ventana\r/); assert.match(paraWindows({ nodo: 'x', paquete: 'p', wifi: true }), /abre --ventana --wifi\r/);
  for (const x of [FALTA, VIEJO, LEJOS('acuerdos')]) { assert.ok(b.includes(`echo ${x}\r\n`), x); assert.doesNotMatch(x, /[&|<>^()%!"]/); assert.ok(paraMac({ nodo: 'x', paquete: 'acuerdos' }).includes(x)); }      // sin nada que cmd entienda como orden
});
test('un Node viejo se dice en español, y package.json pide el mismo', () => {
  for (const v of ['22.0.0', '22.23.1', '24.1.0', '26.0.0']) assert.equal(avisaNodo(v), null); for (const v of ['20.19.0', '18.0.0', '6.1.0']) assert.match(avisaNodo(v), /necesita el 22 o uno más nuevo.*nodejs\.org/);
  assert.equal(JSON.parse(readFileSync(join(PAQUETE, 'package.json'), 'utf8')).engines.node, '>=22'); assert.match(readFileSync(join(PAQUETE, 'motor/orden.mjs'), 'utf8'), /^(?:(?:#!|\/\/).*\n)*import '\.\/nodo\.mjs';/);
});
