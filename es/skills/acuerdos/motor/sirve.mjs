// El servidor de la app: enseña las pantallas, presta las cuentas y guarda los datos. Solo contesta a esta computadora, salvo que se abra con --wifi.
// En los celulares pide una clave, y no viajan lo reservado, las notas por revisar ni la minuta que ya se mandó con algo que hoy es reservado.
//   GET /datos            los datos completos, con su versión
//   PUT /datos            guarda; lleva la versión que se leyó. 409 si ya es otra, 422 si algo no pasa
//   POST /deshaz          { version } regresa la copia anterior completa
//   GET /abierta          solo desde esta computadora: de qué carpeta es la app y qué dirección se les da a los celulares
//   POST /cierra          solo desde esta computadora: { carpeta } la cierra. Lo usa `abre` cuando se vuelve a abrir de otro modo
//   /motor/…              las cuentas, para usarlas desde la página: los .js de motor/, nunca los .mjs
//   lo demás              las pantallas: cada archivo sale de app/, en la carpeta de la persona, y si ahí no está, de app/ en el paquete
import { createServer, request } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desdeCelular, deshaceCelular, memoriaDeCelulares, paraCelular } from './reservado.mjs';

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
// El navegador no deja que la página se conecte a otro lado ni que otra página la meta en un marco
const REGLA = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'";
const MOTOR = fileURLToPath(new URL('.', import.meta.url)), DEL_PAQUETE = join(MOTOR, '..', 'app');
/** La seña de este motor. Si el paquete se actualizó con la app abierta, la que está prendida trae otra, y `abre` la cambia por la nueva. */
export const SENA = readdirSync(MOTOR).filter((x) => /\.m?js$/.test(x)).sort().reduce((h, x) => h.update(readFileSync(join(MOTOR, x))), createHash('sha256')).digest('hex').slice(0, 16);
/** El archivo de una pantalla: el que cambió la persona o, si no hay, el del paquete. Nulo si no existe o si queda fuera de esas dos carpetas. */
export function pantalla(suya, nombre) {
  for (const carpeta of [suya, DEL_PAQUETE]) { try { const base = realpathSync(carpeta), f = realpathSync(join(base, nombre)); if (f.startsWith(base + sep) && statSync(f).isFile()) return f; } catch { /* aquí no está */ } }
  return null;
}
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

// Quién se conecta se sabe por su dirección real; lo que dice el encabezado Host lo puede escribir cualquiera
const deEstaMaquina = (x) => /^(?:::ffff:)?127\.|^::1$/.test(x ?? '');

// ───────────── Saber si la app ya está abierta ─────────────

const APP = 'acuerdos-de-la-junta';
// Con la computadora muy ocupada, la app abierta puede tardar varios segundos en contestar. Si no se le espera, parece otro programa y se prende una segunda.
const ESPERA = 8000;
const enCasa = (puerto, ruta, { metodo = 'GET', cuerpo = null } = {}) => new Promise((si, no) => {
  const r = request({ host: '127.0.0.1', port: puerto, path: ruta, method: metodo, agent: false, timeout: ESPERA }, (x) => { let t = ''; x.setEncoding('utf8'); x.on('data', (y) => { t += y; if (t.length > 1e4) r.destroy(); }); x.on('end', () => si(t)); x.on('error', no); x.on('close', () => no(new Error('Se cortó.'))); });
  r.on('timeout', () => r.destroy(new Error('Tardó demasiado.'))); r.on('error', no); r.end(cuerpo);
});
/** Quién contesta en un puerto de esta computadora: { libre: true }, { ajeno: true } si es otro programa, o lo que dice `/abierta` si es esta app. */
export const quienEsta = (puerto) => enCasa(puerto, '/abierta').then((t) => { const d = JSON.parse(t); return d?.app === APP ? d : { ajeno: true }; }).catch((e) => (e.code === 'ECONNREFUSED' ? { libre: true } : e.code === 'EPERM' || e.code === 'EACCES' ? { bloqueado: true } : { ajeno: true }));
/** Cierra la app que quedó abierta en otra ventana y espera a que suelte el puerto. */
export async function cierraLaOtra(puerto, carpeta) { await enCasa(puerto, '/cierra', { metodo: 'POST', cuerpo: JSON.stringify({ carpeta }) }).catch(() => {}); for (let i = 0; i < 30 && !(await quienEsta(puerto)).libre; i += 1) await new Promise((r) => setTimeout(r, 100)); }

/** La clave de los celulares se lee en cada petición, porque la pueden cambiar desde otra ventana; con `clave` se fija una, para probar. `app` es la carpeta de la persona con las pantallas que cambió; `hoy`, la fecha si se abrió para probar con otra; `ejemplo`, si es la empresa de ejemplo; `alCerrar` avisa que alguien la volvió a abrir en otra ventana. */
export async function sirve(carpeta, { puerto = 8377, wifi = false, clave: fija = null, app = join(carpeta.base, 'app'), hoy = null, ejemplo = false, alCerrar = () => {} } = {}) {
  const CUENTAS = new Set(readdirSync(MOTOR).filter((x) => x.endsWith('.js'))), memoria = memoriaDeCelulares();
  const delCelular = (d) => { const antes = carpeta.lee(), hoyEs = carpeta.hoy(), n = carpeta.guarda(desdeCelular(antes, d), { estaba: memoria.deHoy(hoyEs) }); memoria.apunta(hoyEs, antes, n); return n; };
  if (wifi && !fija) carpeta.clave();
  // se calcula cada vez, porque la computadora puede cambiar de red con la app abierta
  const enWifi = () => { const clave = wifi && (fija ?? carpeta.clave()), casa = wifi && Object.values(networkInterfaces()).flat().find((x) => x.family === 'IPv4' && !x.internal)?.address; return casa ? `http://${casa}:${s.address().port}/?clave=${clave}${hoy ? `&hoy=${hoy}` : ''}` : null; }, cierra = () => new Promise((r) => { s.close(r); s.closeAllConnections?.(); });
  const s = createServer(async (pide, da) => {
    const contesta = (codigo, cuerpo, tipo = 'application/json') => { da.writeHead(codigo, { 'content-type': /^(?:text|application)\/|svg/.test(tipo) ? `${tipo}; charset=utf-8` : tipo, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': REGLA }); da.end(tipo === 'application/json' && !Buffer.isBuffer(cuerpo) ? JSON.stringify(cuerpo) : cuerpo); };
    try {
      const url = new URL(pide.url, 'http://x'), ruta = decodeURIComponent(url.pathname), anfitrion = String(pide.headers.host ?? '').replace(/:\d+$/, ''), deCasa = deEstaMaquina(pide.socket.remoteAddress) && ['127.0.0.1', 'localhost', '[::1]'].includes(anfitrion), sale = (d) => (deCasa ? d : paraCelular(d));
      if (!deCasa && !(wifi && /^\d+\.\d+\.\d+\.\d+$/.test(anfitrion))) return contesta(403, { error: 'No.' });                            // otra página no puede hacerse pasar por esta
      const origen = pide.headers.origin; if (origen && new URL(origen).host !== pide.headers.host) return contesta(403, { error: 'No.' });
      if (!deCasa) {
        const clave = fija ?? carpeta.claveDeAhora(); if (!clave) return contesta(403, 'Falta la clave. Abre otra vez la app con celulares.', 'text/plain');
        const trae = /(?:^|;\s*)clave=([\da-f]+)/.exec(pide.headers.cookie ?? '')?.[1];
        if (url.searchParams.has('clave') && igual(url.searchParams.get('clave'), clave)) { da.writeHead(302, { location: `${ruta}${/^\d{4}-\d\d-\d\d$/.test(url.searchParams.get('hoy') ?? '') ? `?hoy=${url.searchParams.get('hoy')}` : ''}`, 'set-cookie': `clave=${clave}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000` }); return da.end(); }
        if (!trae || !igual(trae, clave)) return contesta(403, 'Abre la dirección completa, con su clave.', 'text/plain');
      }
      if (ruta === '/datos' && pide.method === 'GET') return contesta(200, sale(carpeta.lee()));
      if (ruta === '/abierta' && pide.method === 'GET' && deCasa) return contesta(200, { app: APP, motor: SENA, carpeta: carpeta.base, wifi, hoy, ejemplo: !!ejemplo, celulares: enWifi() });
      if ((ruta === '/datos' && pide.method === 'PUT') || (['/deshaz', '/cierra'].includes(ruta) && pide.method === 'POST')) {
        let t = ''; pide.setEncoding('utf8'); for await (const x of pide) { t += x; if (t.length > 2e7) return contesta(413, { error: 'Es demasiado grande.' }); }
        const d = JSON.parse(t || '{}');
        if (ruta === '/cierra') { if (!deCasa || d.carpeta !== carpeta.base) return contesta(403, { error: 'No.' }); da.once('finish', () => cierra().then(alCerrar)); return contesta(200, { cerrada: true }); }
        return contesta(200, sale(ruta === '/datos' ? (deCasa ? carpeta.guarda(d) : delCelular(d)) : carpeta.deshaz({ version: d.version, revisa: deCasa ? null : deshaceCelular })));
      }
      if (pide.method !== 'GET' && pide.method !== 'HEAD') return contesta(405, { error: 'Eso no se puede.' });
      if (ruta === '/favicon.ico') { da.writeHead(204); return da.end(); }
      const motor = ruta.startsWith('/motor/'), nombre = normalize(motor ? ruta.slice(7) : ruta === '/' ? 'index.html' : ruta.slice(1)), tipo = TIPOS[extname(nombre).toLowerCase()];
      if (!tipo || nombre.split(sep).some((x) => x.startsWith('.')) || (motor && !CUENTAS.has(nombre))) return contesta(404, { error: 'No existe.' });      // «..» también empieza con punto
      const archivo = motor ? join(MOTOR, nombre) : pantalla(app, nombre); return archivo ? contesta(200, readFileSync(archivo), tipo) : contesta(404, { error: 'No existe.' });
    } catch (e) { return contesta(e.clave === 'otra_version' ? 409 : e.clave ? 422 : e instanceof SyntaxError || e instanceof URIError || e.code === 'ERR_INVALID_URL' ? 400 : 500, { clave: e.clave ?? null, error: e.clave ? e.message : 'No se pudo.', errores: e.errores ?? [] }); }
  });
  await new Promise((si, no) => { s.once('error', no); s.listen(puerto, wifi ? '0.0.0.0' : '127.0.0.1', si); });
  const p = s.address().port; return { puerto: p, url: `http://127.0.0.1:${p}/`, enWifi: enWifi(), cierra };
}
