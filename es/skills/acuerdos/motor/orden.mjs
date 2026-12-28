#!/usr/bin/env node
// Las órdenes. Se corren desde la carpeta de la persona, la que tiene adentro la del paquete:   node acuerdos/motor/orden.mjs <orden>
// Lo que aquí se imprime lo lee la IA, así que ninguna enseña lo reservado: dice cuántos hay y que se ven en la app. Lo cuida pruebas/reservado.test.js
import './nodo.mjs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SELLO, paraMac, paraWindows } from './acceso.mjs';
import * as L from './acuerdos.js';
import { NoSeGuardo, abreCarpeta, leeJSON, revisa } from './guarda.mjs';
import { cuentaReservados, paraCelular } from './reservado.mjs';
import { pareceDelicado } from './notas.js';

const AYUDA = `Órdenes:
  empieza <archivo.json>       crea datos/acuerdos.json con { serie, ritmo, personas, juntas, acuerdos, sin_junta }. No escribe sobre uno que ya existe
  valida [archivo.json]        revisa los datos y dice qué está mal
  agrega <archivo.json>        suma personas, juntas, acuerdos y días sin junta a los que ya hay. Si una persona ya existe, le cambia lo que traiga: su correo, su puesto
  propone <archivo.json> [--encima]
                               deja propuestas sin confirmar: { junta, notas, propuestas, no_tomados }. La persona las confirma en la app.
                               Si de las anteriores queda algo sin contestar, no las cambia; con --encima, sí. Lo que ya se contestó no se vuelve a preguntar.
                               Si algo suena delicado y no dice si es reservado, no guarda nada y pide que se diga
  estado [--todo]              cómo va todo hoy y qué trae cada quien, sin contar lo reservado; con --todo, el id de cada persona y de cada junta, y cada acuerdo con su responsable y su fecha.
                               De los reservados solo dice cuántos hay
  minuta [junta]               el texto de la minuta; sin junta, la última que ya cerró
  recordatorio <persona>       el mensaje con sus pendientes, numerados
  deshaz                       regresa los datos a como estaban antes del último cambio. Lo que había queda aparte, en respaldos/acuerdos/
  abre [--puerto N] [--ventana] [--wifi] [--otra-clave]
                               prende la app en esta computadora. --ventana la abre en el navegador; --wifi la abre también en los celulares de la misma red.
                               Si ya estaba abierta igual, usa esa; si estaba abierta de otro modo, la cierra y la abre como se pidió
  acceso [--wifi]              deja el archivo «Abrir la junta», para abrir la app con doble clic; con --wifi, también «Abrir la junta con celulares»
  --hoy AAAA-MM-DD             sirve en todas, para probar con otra fecha
  --ejemplo                    sirve en todas: usa la empresa de ejemplo, el 23 de marzo de 2026, en una carpeta temporal y sin tocar los datos de la persona.
                               «empieza --ejemplo» la deja como nueva`;
const l = process.argv.slice(2), toma = (k) => { const i = l.indexOf(k); return i < 0 ? null : l.splice(i, 2)[1]; }, hay = (k) => { const i = l.indexOf(k); if (i >= 0) l.splice(i, 1); return i >= 0; };
const ahora = new Date(), otroDia = toma('--hoy') ?? (process.argv.includes('--ejemplo') ? '2026-03-23' : null), hoy = otroDia ?? `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`, ejemplo = hay('--ejemplo'), puerto = Number(toma('--puerto') ?? (ejemplo ? 8477 : 8377)), wifi = hay('--wifi'), ventana = hay('--ventana'), otraClave = hay('--otra-clave'), todo = hay('--todo'), encima = hay('--encima'), [orden, arg] = l;
// La empresa de ejemplo vive en la carpeta temporal de la computadora, una por cada carpeta de persona. Las pantallas son las mismas
const temporal = join(tmpdir(), `acuerdos-ejemplo-${createHash('sha256').update(process.cwd()).digest('hex').slice(0, 12)}`);
const PAQUETE = dirname(dirname(fileURLToPath(import.meta.url))), suyas = join(process.cwd(), 'app');
const carpeta = abreCarpeta(ejemplo ? temporal : undefined, otroDia ? { hoy } : {}), json = (r) => { if (!r) throw new Error('Falta decir qué archivo.'); return leeJSON(r); }, di = (...x) => console.log(...x);
const deEjemplo = () => { if (orden === 'empieza') rmSync(temporal, { recursive: true, force: true }); if (!carpeta.existe()) carpeta.guarda({ ...leeJSON(join(PAQUETE, 'ejemplo', 'datos.json')), por_revisar: null }); };
// Sin adónde ir, los datos caerían dentro del paquete y se perderían al actualizarlo
const enSuLugar = () => { const de = relative(PAQUETE, process.cwd()); if (!de.startsWith('..') && !isAbsolute(de)) throw new Error(`Corre las órdenes desde la carpeta de la persona, la que tiene adentro ${basename(PAQUETE)}/. Así sus datos no se quedan dentro del paquete.`); };
const porContestar = (x) => (x ?? []).filter((y) => (y.estado ?? 'por_revisar') === 'por_revisar').length, cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const sinContestar = (r) => { const p = porContestar(r?.propuestas), c = porContestar(r?.no_tomados); return p + c ? [p && cuantos(p, 'propuesta', 'propuestas'), c && cuantos(c, 'comentario', 'comentarios')].filter(Boolean).join(' y ') : null; };
const reservados = (a) => { const c = cuentaReservados(a); return { ...c, son: c.acuerdos + c.decisiones, dicho: [c.acuerdos && cuantos(c.acuerdos, 'acuerdo reservado', 'acuerdos reservados'), c.decisiones && cuantos(c.decisiones, 'decisión reservada', 'decisiones reservadas')].filter(Boolean).join(' y ') }; };
// ───────────── Lo que revisa «propone» antes de guardar ─────────────
const liso = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), contestada = (x) => (x.estado ?? 'por_revisar') !== 'por_revisar';
/** Lo que suena delicado y no dice si es reservado, por su lugar en el archivo. Se nombra sin repetir su texto. De un acuerdo que ya es reservado no hace falta decirlo. */
function delicadas(a, p) {
  const suena = (...l) => l.some((t) => t && pareceDelicado(t, a.personas)), sinDecir = (x) => typeof x.reservado !== 'boolean' && !a.acuerdos.some((y) => y.id === x.acuerdo && L.esReservado(y));
  const de = (l, que) => (l ?? []).flatMap((x, i) => (x && sinDecir(x) && suena(x.texto, x.cita, x.pregunta, x.motivo) ? [`${que} ${i + 1}`] : [])); return [...de(p.propuestas, 'la propuesta'), ...de(p.no_tomados, 'el comentario')];
}
/** Lo que ya se contestó de esas notas, y cómo saber si algo del archivo es lo mismo. Si las propuestas ya se cerraron, se compara con lo que quedó en esa junta. */
function yaContestado(a, p) {
  const r = a.por_revisar?.junta === p.junta ? a.por_revisar : null, propuestas = (r?.propuestas ?? []).filter(contestada), sueltos = (r?.no_tomados ?? []).filter(contestada), clave = (x) => `${x.tipo ?? 'nuevo'}/${x.acuerdo ?? ''}/${liso(x.cita)}`, usadas = new Set();
  const quedo = r ? [] : [...a.acuerdos.filter((x) => x.junta === p.junta).map((x) => ({ tipo: 'nuevo', texto: x.texto })), ...(a.juntas.find((j) => j.id === p.junta)?.decisiones ?? []).map((x) => ({ tipo: 'decision', texto: x.texto }))];
  const iguala = (x, y) => (x.tipo ?? 'nuevo') === (y.tipo ?? 'nuevo') && liso(x.texto) === liso(y.texto), delMismoRenglon = (l, x) => l.filter((y) => clave(y) === clave(x));
  // primero la que dice lo mismo; si no, la del mismo renglón cuando de ahí salió una sola, porque pudo corregirse su texto
  const es = (x) => { const y = propuestas.find((z) => !usadas.has(z) && clave(z) === clave(x) && iguala(z, x)) ?? (delMismoRenglon(propuestas, x).length === 1 && delMismoRenglon(p.propuestas ?? [], x).length === 1 ? delMismoRenglon(propuestas, x).find((z) => !usadas.has(z)) : null); if (y) usadas.add(y); return !!y || (x.texto != null && quedo.some((z) => iguala(z, x))); };
  return { propuestas, sueltos, es, elSuelto: (x) => sueltos.some((y) => liso(y.cita) === liso(x.cita)) };
}
const HAZ = {
  empieza() { if (ejemplo) return di('Listo: la empresa de ejemplo quedó como nueva.'); if (carpeta.existe()) throw new Error('Ya hay datos/acuerdos.json. Para sumar algo usa «agrega».'); const d = json(arg), n = carpeta.guarda({ serie: d.serie ?? 'Junta', ...(d.ritmo ? { ritmo: d.ritmo } : {}), ...(d.sin_junta ? { sin_junta: d.sin_junta } : {}), personas: d.personas ?? [], juntas: d.juntas ?? [], acuerdos: d.acuerdos ?? [], por_revisar: null }); di(`Listo: ${cuantos(n.personas.length, 'persona', 'personas')}, ${cuantos(n.juntas.length, 'junta', 'juntas')} y ${cuantos(n.acuerdos.length, 'acuerdo', 'acuerdos')}.`); },
  valida() { const mal = revisa(arg ? json(arg) : carpeta.lee()); di(mal.length ? mal.join('\n') : 'Los datos están bien.'); if (mal.length) process.exitCode = 1; },
  agrega() { const d = json(arg), a = carpeta.lee(), suma = (k) => [...a[k], ...(d[k] ?? [])], trae = new Map((d.personas ?? []).map((p) => [p.id, p])), ya = new Set(a.personas.map((p) => p.id)), personas = [...a.personas.map((p) => ({ ...p, ...trae.get(p.id) })), ...(d.personas ?? []).filter((p) => !ya.has(p.id))], conJunta = new Set((d.juntas ?? []).map((j) => j.fecha)), sin_junta = [...new Set([...(a.sin_junta ?? []), ...(d.sin_junta ?? [])])].filter((x) => !conJunta.has(x)).sort(), n = carpeta.guarda({ ...a, ...(d.ritmo ? { ritmo: d.ritmo } : {}), ...(sin_junta.length || a.sin_junta ? { sin_junta } : {}), personas, juntas: suma('juntas'), acuerdos: suma('acuerdos') }); di(`Listo: ahora hay ${cuantos(n.personas.length, 'persona', 'personas')}, ${cuantos(n.juntas.length, 'junta', 'juntas')} y ${cuantos(n.acuerdos.length, 'acuerdo', 'acuerdos')}.`); },
  propone() {
    const p = json(arg), a = carpeta.lee(), quedan = sinContestar(a.por_revisar); if (p.junta == null) throw new Error('Falta decir de qué junta son las notas, en «junta».'); if (!a.juntas.some((j) => j.id === p.junta)) throw new Error(`No existe la junta ${p.junta}. Agrégala primero.`); if (!String(p.notas ?? '').trim()) throw new Error('Faltan las notas: sin ellas no se puede comprobar de dónde salió cada propuesta.');
    if (quedan && !encima) throw new Error(`De las notas anteriores falta contestar ${quedan}. Pídele a la persona que lo conteste en la app. Si ya no hace falta, agrega --encima y se cambia por esto.`);
    const suenan = delicadas(a, p); if (suenan.length) throw new Error(`No guardé nada: ${L.enLista(suenan)} ${suenan.length === 1 ? 'parece delicada' : 'parecen delicadas'}. En ${suenan.length === 1 ? 'esa' : 'cada una'} pon "reservado": true, o confirma que no lo es con "reservado": false, y corre otra vez la orden.`);
    const ya = yaContestado(a, p), usados = new Set([...ya.propuestas, ...ya.sueltos].map((x) => x.id)), idDe = (x, base) => { let id = x.id ?? base, n = 2; while (usados.has(id)) { id = `${x.id ?? base}-${n}`; n += 1; } usados.add(id); return id; };
    // si faltan los dos datos, la pregunta va con el que pide; sin `pregunta_por` no se enseñaría
    const todas = (p.propuestas ?? []).map((x, i) => ({ x, i })), lista = todas.filter(({ x }) => !ya.es(x)).map(({ x, i }) => ({ ...x, id: idDe(x, `${p.junta}-p${i + 1}`), estado: 'por_revisar', ...(x.pregunta && !x.pregunta_por ? { pregunta_por: /qui[eé]n/i.test(x.pregunta) ? 'responsable' : 'fecha' } : {}) }));
    const sueltos = (p.no_tomados ?? []).map((x, i) => ({ x, i })).filter(({ x }) => !ya.elSuelto(x)).map(({ x, i }) => ({ ...x, id: idDe(x, `${p.junta}-c${i + 1}`), estado: 'por_revisar' })), fuera = todas.length - lista.length + (p.no_tomados ?? []).length - sueltos.length;
    const r = L.revisaPropuestas(a, lista, hoy, { notas: p.notas, junta: p.junta }), buenas = new Set(r.propuestas.map((x) => x.id)), sinCita = lista.filter((x) => !x.cita);
    if (sinCita.length) throw new Error(`Estas propuestas no dicen de qué renglón salieron: ${sinCita.map((x) => x.id).join(', ')}.`);
    const nuevas = lista.filter((x) => buenas.has(x.id)), dejaFuera = fuera && `Dejé fuera ${fuera === 1 ? 'una cosa que ya se había contestado' : `${fuera} cosas que ya se habían contestado`} en la app. Si algo de eso quedó mal, se corrige en su acuerdo.`;
    if (fuera && !nuevas.length && !sueltos.length && !quedan && !r.sin_cita) return di(`No quedó nada nuevo por revisar. ${dejaFuera}`);
    carpeta.guarda({ ...a, por_revisar: { junta: p.junta, notas: p.notas, propuestas: [...ya.propuestas, ...nuevas], no_tomados: [...ya.sueltos, ...sueltos] } }); di(r.frase); if (dejaFuera) di(dejaFuera); if (r.sin_cita) di(`${r.sin_cita} no se guardaron: su frase no está en las notas.`);
    // de una reservada, o de una que habla de un acuerdo reservado, solo su id: su texto, sus avisos y sus preguntas dicen de qué trata
    const oculta = (x) => x.reservado || a.acuerdos.some((y) => y.id === x.acuerdo && L.esReservado(y));
    for (const x of r.propuestas) if (!oculta(x)) for (const y of [...x.avisos.map((z) => z.texto), ...x.falta.map((z) => z.pregunta)]) di(`- ${x.texto} ${y}`); else if (x.avisos.length || x.falta.length) di(`- [${x.id}] Es reservada y le falta algo por revisar: se ve en la app.`);
  },
  estado() {
    // todo se cuenta sin lo reservado, y aparte se dice cuántos hay: si no, la cuenta de una persona diría que trae uno
    const todos = carpeta.lee(), a = paraCelular(todos), j = L.juntaDeHoy(a, hoy), r = L.repaso(a, hoy), quedan = sinContestar(todos.por_revisar), c = reservados(todos); di(j.frase ?? 'Todavía no hay acuerdos.'); di(r.frase); if (quedan) di(`De las notas falta contestar ${quedan} en la app.`);
    for (const p of L.porPersona(a, hoy).personas) if (p.abiertos.valor) di(`${p.persona.nombre}: ${p.abiertos.valor} ${p.abiertos.valor === 1 ? 'pendiente' : 'pendientes'}, ${p.atrasados} ${p.atrasados === 1 ? 'atrasado' : 'atrasados'}`);
    if (todo) {
      // con estos ids se arma un archivo para «propone» o «agrega» sin abrir los datos, donde sí está lo reservado
      const van = [...a.juntas].sort((x, y) => (x.fecha < y.fecha ? 1 : -1)).slice(0, 5); if (a.personas.length) di(`\nPersonas: ${a.personas.map((p) => `[${p.id}] ${p.nombre}`).join(', ')}.`); if (van.length) di(`Juntas de «${a.serie}», de la más nueva a la más vieja: ${van.map((x) => `[${x.id}] ${L.fechaCorta(x.fecha, hoy)}, ${x.cerrada === false ? 'abierta' : 'cerrada'}`).join('; ')}.`);
      for (const g of L.acuerdosPorEstado(a, hoy).grupos) if (g.acuerdos.length) { di(`\n${g.titulo} (${g.acuerdos.length})`); for (const x of g.acuerdos) di(`- [${x.id}] ${x.texto} ${x.responsable ? `${x.responsable.nombre}. ` : ''}${x.detalle}${x.detiene && !x.detalle.includes(x.detiene.frase) ? ` ${x.detiene.frase}.` : ''}`); }
    }
    if (c.son) di(`\nAdemás hay ${c.dicho}, que no ${c.son === 1 ? 'está' : 'están'} en estas cuentas. ${c.son === 1 ? 'Lo que dice' : 'Lo que dicen'} se ve en la app.`);
  },
  minuta() { const a = carpeta.lee(), de = (d) => L.minuta(d, hoy, { junta: arg ?? null, anio: false }), m = de(paraCelular(a)), t = de(a), n = (t.reservados ?? 0) + (t.reservados_hoy ?? 0); di(m.vacio ? m.vacio.texto : m.texto); if (n) di(`\nAquí no sale ${n === 1 ? 'una cosa reservada' : `lo reservado, que son ${n} cosas`}. Se ve en la app.`); },
  recordatorio() { if (!arg) throw new Error('Falta decir de quién.'); const todos = carpeta.lee(), a = paraCelular(todos), c = reservados(todos), p = a.personas.find((x) => String(x.id) === arg || x.nombre === arg || L.trato(x) === arg); if (!p) throw new Error(`No encontré a ${arg}.`); const r = L.recordatorio(a, p.id, hoy); di(r.texto || r.aviso);
    // se dice siempre que hay algo reservado, y no solo si es de esa persona: si no, el aviso diría quién lo lleva
    if (c.acuerdos) di(`\nLo reservado no va en este mensaje. En total hay ${cuantos(c.acuerdos, 'acuerdo reservado', 'acuerdos reservados')}, y esta orden no dice de quién ${c.acuerdos === 1 ? 'es' : 'son'}: se ve en la app.`); },
  deshaz() { const n = carpeta.deshaz(); di(`Listo: los datos quedaron como estaban antes, con ${cuantos(n.acuerdos.length, 'acuerdo', 'acuerdos')}. Lo que había quedó en respaldos/acuerdos/, en el archivo «deshecho» más nuevo.`); if (reservados(n).son) di('Lo que era reservado sigue reservado. Si algo ya no debe serlo, la persona le quita la marca en la app, en la computadora.'); },
  acceso() {
    if (relative(dirname(PAQUETE), carpeta.base)) throw new Error(`La carpeta ${basename(PAQUETE)}/ tiene que estar dentro de la carpeta de la persona, y esta orden se corre desde ahí.`);
    carpeta.lee(); const win = process.platform === 'win32';      // sin datos todavía no hay qué abrir
    const NOMBRES = ['Abrir la junta', 'Abrir la junta con celulares'], ruta = (nombre) => join(carpeta.base, `${nombre}.${win ? 'bat' : 'command'}`), ajeno = NOMBRES.slice(0, wifi ? 2 : 1).find((x) => existsSync(ruta(x)) && !readFileSync(ruta(x), 'utf8').includes(SELLO));
    if (ajeno) throw new Error(`Ya hay un archivo «${basename(ruta(ajeno))}» que no hizo la app, y no lo toqué. Pídele a la persona que le cambie el nombre y corre otra vez esta orden.`);
    const deja = (nombre, conWifi) => { const u = ruta(nombre); writeFileSync(u, (win ? paraWindows : paraMac)({ nodo: process.execPath, paquete: basename(PAQUETE), wifi: conWifi })); if (!win) chmodSync(u, 0o755); return `«${nombre}»`; };
    const uno = deja(NOMBRES[0], false), otro = wifi ? deja(NOMBRES[1], true) : null;
    di(`Listo: ${uno} abre la app con doble clic${otro ? `, y ${otro} la abre también en los celulares de la misma red` : ''}. Sale también una ventana con texto: la app funciona mientras esté abierta y se cierra al cerrarla.`);
  },
  async abre() {
    carpeta.lee(); if (!Number.isInteger(puerto) || puerto < 0 || puerto > 65535) throw new Error('El puerto es un número entre 1 y 65535.'); if (otraClave) carpeta.clave({ otra: true });
    const { SENA, cierraLaOtra, pantalla, quienEsta, sirve } = await import('./sirve.mjs'); if (!pantalla(suyas, 'index.html')) throw new Error(`Faltan las pantallas de la app: no está ${basename(PAQUETE)}/app/index.html. Baja otra vez el paquete.`);
    const puertos = puerto ? Array.from({ length: 10 }, (_, i) => puerto + i).filter((x) => x < 65536) : [0], conDia = (u) => `${u}${otroDia ? `?hoy=${hoy}` : ''}`;
    const BLOQUEADO = 'La computadora no dejó abrir la app. Si lo intentó tu IA, su modo protegido no la deja: que te pida permiso para correr esta orden o, si tu app ya está armada, ábrela tú con «Abrir la junta». Si lo intentaste tú, corre la misma orden con otro número, como --puerto 8410.', negados = new Set();
    let s = null, ya = null, deOtro = false, cambia = otraClave;
    for (let vuelta = 0; vuelta < 4 && !s && !ya; vuelta += 1) {
      const estan = puerto ? await Promise.all(puertos.map(quienEsta)) : [{ libre: true }], i = estan.findIndex((x) => x.carpeta === carpeta.base); deOtro = !estan[0].libre && i !== 0;
      if (estan.every((x) => x.bloqueado)) throw new Error(BLOQUEADO);
      if (i >= 0 && !cambia && estan[i].wifi === wifi && estan[i].hoy === otroDia && estan[i].motor === SENA) { ya = { ...estan[i], puerto: puertos[i] }; break; }
      if (i >= 0) { await cierraLaOtra(puertos[i], carpeta.base); cambia = false; }      // gana lo último que se pidió, con celulares o sin ellos, y el paquete nuevo si se actualizó
      const libre = i >= 0 && !negados.has(i) ? i : estan.findIndex((x, k) => x.libre && !negados.has(k)); if (libre < 0) break;
      try { s = await sirve(carpeta, { puerto: puertos[libre], wifi, app: suyas, hoy: otroDia, ejemplo, alCerrar: () => di('La app se volvió a abrir en otra ventana. Esta ya la puedes cerrar.') }); } catch (e) { if (e.code === 'EPERM' || e.code === 'EACCES') { negados.add(libre); vuelta -= 1; } else if (e.code !== 'EADDRINUSE') throw e; }
    }
    if (!s && !ya && negados.size) throw new Error(BLOQUEADO);
    if (!s && !ya) throw new Error(`No pude abrir la app: los puertos del ${puertos[0]} al ${puertos.at(-1)} están ocupados por otros programas. Prueba con --puerto y otro número.`);
    const url = conDia(s?.url ?? `http://127.0.0.1:${ya.puerto}/`), celulares = s ? s.enWifi : ya.celulares;
    di(`La app ${ya ? 'ya estaba abierta' : 'está'} en ${url}`); if (s && deOtro) di(`El puerto ${puerto} ya lo usa otro programa, así que esta vez quedó en el ${s.puerto}.`);
    if (ventana) spawn(...({ darwin: ['open', [url]], win32: ['cmd', ['/c', 'start', '', url]] }[process.platform] ?? ['xdg-open', [url]]), { stdio: 'ignore', detached: true }).on('error', () => di('No pude abrir el navegador: copia esa dirección.')).unref();
    if (wifi) di(celulares ? `En los celulares de esta red: ${celulares}\nQuien tenga esa dirección puede ver y cambiar los acuerdos, menos los reservados. Si alguien ya no debe entrar, pídele a tu IA que cambie la clave.` : 'Esta computadora no está en una red, así que por ahora no se puede abrir en los celulares.');
    di(ya ? 'Esta ventana ya la puedes cerrar.' : 'Deja esta ventana abierta mientras la uses. Al cerrarla se cierra la app.');
  },
};
// Un error de Node puede repetir un pedazo de los datos: de esos solo se dice en qué parte del código fue
const queDecir = (e) => {
  if (e.errores?.length) return e.errores.join('\n'); if (e instanceof NoSeGuardo || (e.constructor === Error && !e.code)) return e.message;
  return e.syscall ? `No pude usar ${e.path ?? 'la red de esta computadora'} (${e.code}).` : `No pude terminar: algo de lo que recibí no tiene la forma de DATOS.md (${/([\w.]+\.m?js:\d+):\d+\)?$/m.exec(e.stack)?.[1] ?? e.name}).`;
};
try { if (!Object.hasOwn(HAZ, orden ?? '')) { di(AYUDA); process.exitCode = orden && orden !== 'ayuda' ? 1 : 0; } else { if (ejemplo) deEjemplo(); else enSuLugar(); await HAZ[orden](); } } catch (e) { console.error(queDecir(e)); process.exitCode = 1; }
