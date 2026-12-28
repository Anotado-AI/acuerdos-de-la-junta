// Maneja un Chrome sin ventana para probar las pantallas. No instala nada: usa el Chrome o el Edge de la computadora. Necesita Node 22.
// Si está en otro lado: CHROME=/ruta/al/ejecutable. La app lo usa desde sus pruebas, con la empresa de ejemplo abierta en otro proceso:
//   node acuerdos/motor/orden.mjs empieza --ejemplo   y luego   node acuerdos/motor/orden.mjs abre --ejemplo
//
//   const n = await abreNavegador(), p = await n.pagina({ ancho: 390, alto: 844 });
//   await p.abre('http://127.0.0.1:8477/?hoy=2026-03-23'); await p.toca('Empezar el repaso');
//   assert.match(await p.texto(), /1 de 5/); assert.deepEqual(p.errores, []); await n.cierra();
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((x) => x && existsSync(x));
const TECLAS = { Tab: [9], Enter: [13, '\r'], Escape: [27], Espacio: [32, ' '], ArrowLeft: [37], ArrowUp: [38], ArrowRight: [39], ArrowDown: [40] };
const duerme = (ms) => new Promise((r) => setTimeout(r, ms));

export async function abreNavegador() {
  if (!CHROME) throw new Error('No encontré Chrome. Dime dónde está con CHROME=/ruta/al/ejecutable'); if (typeof WebSocket === 'undefined') throw new Error('Para probar las pantallas hace falta Node 22 o una versión posterior.');
  const perfil = await mkdtemp(join(tmpdir(), 'acuerdos-')), proceso = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  process.once('exit', () => { if (proceso.exitCode === null) proceso.kill(); });      // si la prueba truena, no se queda prendido
  let donde = null; for (let i = 0; i < 150 && !donde; i++) { await duerme(100); donde = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').then((t) => t.trim().split('\n'), () => null); }
  if (!donde) { proceso.kill(); throw new Error('Chrome no abrió.'); }
  const hilo = new WebSocket(`ws://127.0.0.1:${donde[0]}${donde[1]}`), esperan = new Map(), oyen = new Set(); await new Promise((si, no) => { hilo.onopen = si; hilo.onerror = no; });
  hilo.onmessage = ({ data }) => { const m = JSON.parse(data); if (!m.id) return oyen.forEach((f) => f(m)); const e = esperan.get(m.id); esperan.delete(m.id); m.error ? e.no(new Error(m.error.message)) : e.si(m.result); };
  let n = 0; const manda = (method, params = {}, sessionId) => new Promise((si, no) => { esperan.set(++n, { si, no }); hilo.send(JSON.stringify({ id: n, method, params, sessionId })); });

  // si hay dos hojas, porque una se está cerrando, cuenta la de encima
  async function pagina({ ancho = 390, alto = 844 } = {}) {
    const { targetId } = await manda('Target.createTarget', { url: 'about:blank' }), { sessionId } = await manda('Target.attachToTarget', { targetId, flatten: true }), di = (m, p) => manda(m, p, sessionId), errores = [], enCamino = new Set();
    oyen.add(({ sessionId: s, method, params: p }) => { if (s !== sessionId) return; if (method === 'Network.requestWillBeSent') enCamino.add(p.requestId); if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') enCamino.delete(p.requestId); });
    oyen.add(({ sessionId: s, method, params: p }) => { if (s !== sessionId) return; if (method === 'Runtime.exceptionThrown') errores.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text); if (method === 'Runtime.consoleAPICalled' && p.type === 'error') errores.push(p.args.map((a) => a.description ?? a.value).join(' ')); if (method === 'Log.entryAdded' && p.entry.level === 'error' && !/status of 409/.test(p.entry.text)) errores.push(`${p.entry.text} ${p.entry.url ?? ''}`); });
    await Promise.all([di('Page.enable'), di('Runtime.enable'), di('Log.enable'), di('Network.enable'), di('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: 2, mobile: ancho < 800 })]);
    /** Corre código en la página y regresa lo que contesta. */
    const evalua = async (codigo) => { const r = await di('Runtime.evaluate', { expression: codigo, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
    /** Hasta que la página deja de cambiar, termina de moverse y acaba de guardar. */
    const reposa = async () => { let antes = null; for (let i = 0, iguales = 0; i < 80 && iguales < 2; i++) { await duerme(80); const x = await evalua(`document.readyState + document.documentElement.outerHTML.length + (document.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity) ? Math.random() : '')`).catch(() => null); iguales = x && x === antes && !enCamino.size ? iguales + 1 : 0; antes = x; } };
    return {
      errores, evalua, reposa, texto: () => evalua("([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).innerText"),
      /** Tab, Enter, Escape, Espacio o una flecha: `tecla('Tab')`, `tecla('ArrowDown')`. Con `{ mayus: true }`, Tab regresa. */
      async tecla(key, { mayus = false } = {}) { const [codigo, texto] = TECLAS[key] ?? [key.toUpperCase().charCodeAt(0), key], x = { key: key === 'Espacio' ? ' ' : key, code: key === 'Espacio' ? 'Space' : key, windowsVirtualKeyCode: codigo, modifiers: mayus ? 8 : 0 }; await di('Input.dispatchKeyEvent', { type: 'keyDown', ...x, ...(texto ? { text: texto } : {}) }); await di('Input.dispatchKeyEvent', { type: 'keyUp', ...x }); await reposa(); },
      async abre(url) { await di('Page.navigate', { url }); await reposa(); },
      /** Toca el botón, la liga o la opción que diga ese texto. */
      async toca(t) {
        const mal = await evalua(`(() => { const t = ${JSON.stringify(t)}, l = [...([...document.querySelectorAll('dialog[open]')].at(-1) ?? document).querySelectorAll('a, button, summary, label, [role=button]')].filter((x) => x.checkVisibility() && !x.disabled), dice = (x) => (x.innerText || x.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim();
          const x = l.find((y) => dice(y) === t) ?? l.find((y) => dice(y).includes(t)); if (!x) return 'No encontré «' + t + '». Se puede tocar: ' + l.map(dice).join(' | '); x.scrollIntoView({ block: 'center' }); x.click(); return null; })()`);
        if (mal) throw new Error(mal); await reposa();
      },
      async escribe(selector, t) { await evalua(`(() => { const x = [...document.querySelectorAll('dialog[open]')].at(-1)?.querySelector(${JSON.stringify(selector)}) ?? document.querySelector(${JSON.stringify(selector)}); x.focus(); x.select?.(); })()`); await di('Input.insertText', { text: t }); await reposa(); },
      /** Lo que se sale a lo ancho. Vacío quiere decir que todo cabe. Lo que está escondido fuera de la pantalla, como una liga para saltar al contenido, y lo que va en una tira que se desliza no cuentan. */
      seSale: () => evalua("{ const enTira = (x) => { for (let y = x.parentElement; y && y !== document.body; y = y.parentElement) if (/auto|scroll/.test(getComputedStyle(y).overflowX)) return true; }; [...document.querySelectorAll('body *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && x.checkVisibility() && (r.right > innerWidth + 1 || (r.left < -1 && r.right > 0)) && !enTira(x); }).slice(0, 5).map((x) => x.tagName + ' ' + (x.innerText ?? '').slice(0, 40)); }"),
      /** Como sale en papel, o de regreso a la pantalla con `false`. */
      enPapel: (si = true) => di('Emulation.setEmulatedMedia', { media: si ? 'print' : '' }),
      /** Un PNG. Para que pese menos: `foto({ format: 'webp', quality: 80 })`. */
      async foto(como = {}) { const una = () => di('Page.captureScreenshot', { format: 'png', ...como }); return Buffer.from((await una().catch(async () => { await duerme(500); return una(); })).data, 'base64'); },
    };
  }
  return { pagina, async cierra() { await manda('Browser.close').catch(() => {}); hilo.close(); await Promise.race([new Promise((r) => proceso.once('exit', r)), duerme(3000)]); if (proceso.exitCode === null) proceso.kill(); await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {}); } };
}
