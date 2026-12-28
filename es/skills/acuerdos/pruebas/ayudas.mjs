// Lo que comparten las pruebas del guardado, del servidor y de las órdenes. Todo pasa en carpetas temporales, y ninguna prueba abre un navegador de verdad.
import { execFile, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abreCarpeta } from '../motor/guarda.mjs';

export const PAQUETE = dirname(dirname(fileURLToPath(import.meta.url))), HOY = '2026-03-23';
export const ejemplo = () => JSON.parse(readFileSync(join(PAQUETE, 'ejemplo', 'datos.json'), 'utf8'));
export const cambia = (datos, id, fn) => ({ ...datos, acuerdos: datos.acuerdos.map((a) => (a.id === id ? fn(a) : a)) });
export const conCarpeta = (fn) => async () => { const d = mkdtempSync(join(tmpdir(), 'acuerdos-')); try { await fn(abreCarpeta(d, { hoy: HOY }), d); } finally { rmSync(d, { recursive: true, force: true }); } };
export const pide = (puerto, { ruta = '/', metodo = 'GET', cuerpo = null, cabezas = {} } = {}) => new Promise((si, no) => { const r = request({ host: '127.0.0.1', port: puerto, path: ruta, method: metodo, headers: cabezas }, (x) => { let t = ''; x.on('data', (y) => { t += y; }); x.on('end', () => si({ codigo: x.statusCode, texto: t, cabezas: x.headers })); }); r.on('error', no); if (cuerpo) r.write(cuerpo); r.end(); });
/**
 * Un puerto libre, con los que siguen para él solo: `abre` prueba diez seguidos. Los que reparte la computadora van en fila, y dos archivos de pruebas que corren a la vez se quitaban el puerto.
 * Aquí cada archivo toma los suyos según el número de su proceso, de veinte en veinte, del 10000 al 31999, donde la computadora no reparte.
 */
let tomados = 0;
export const libre = () => new Promise((si) => { const p = 10000 + ((process.pid * 7 + tomados) % 1100) * 20, s = createServer(); tomados += 1; s.once('error', () => si(libre())); s.listen(p, '127.0.0.1', () => s.close(() => si(p))); });

/**
 * Una carpeta de persona, con espacios y acento, y el paquete adentro. `corre` espera a que la orden termine; `prende` deja algo corriendo y contesta en cuanto dice que está listo.
 * En app/ de la persona hay una pantalla que dice «mis pantallas»; con `propias: false`, ninguna.
 */
export const conPersona = (fn, { propias = true } = {}) => async () => {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'acuerdos-persona-'))), d = join(raiz, "Año de Ana's"), prendidas = [], orden = join('acuerdos', 'motor', 'orden.mjs');
  for (const x of ['app', 'motor', 'ejemplo', 'package.json']) if (existsSync(join(PAQUETE, x))) cpSync(join(PAQUETE, x), join(d, 'acuerdos', x), { recursive: true });
  if (propias) { mkdirSync(join(d, 'app')); writeFileSync(join(d, 'app', 'index.html'), 'mis pantallas'); }
  const corre = (...x) => new Promise((si) => { execFile(process.execPath, [orden, ...x], { cwd: d }, (e, sale, mal) => si({ codigo: e?.code ?? 0, sale, mal })); });
  const deja = (programa, l, opciones = {}) => new Promise((si, no) => { const p = spawn(programa, l, { cwd: d, ...opciones }), y = { p, sale: '', fin: new Promise((f) => { p.once('exit', f); }) }; prendidas.push(y); p.stdout.on('data', (t) => { y.sale += t; if (/ventana/.test(y.sale)) si(y); }); p.stderr.on('data', (t) => { y.sale += t; }); p.once('exit', () => no(new Error(y.sale))); setTimeout(() => no(new Error(`No contestó: ${y.sale}`)), 20000).unref(); });
  try { await fn({ raiz, d, corre, deja, prende: (...x) => deja(process.execPath, [orden, ...x]) }); } finally { for (const { p, fin } of prendidas) { if (p.exitCode === null && p.signalCode === null) { p.kill(); await fin; } } rmSync(raiz, { recursive: true, force: true }); }
};
