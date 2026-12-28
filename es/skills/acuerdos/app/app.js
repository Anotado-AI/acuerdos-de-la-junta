// Lo que hospeda las pantallas: pide los datos al servidor de esta computadora, lee la dirección, pinta la pantalla que toca y guarda lo que se anota.
// Las cuentas están en motor/, las pantallas en vistas/ y propias.js, y cómo se guarda, en registro.js.
import * as v from './piezas/componentes.js';
import * as L from '../motor/acuerdos.js';
import { relojReal } from './piezas/reloj.js';
import { losVivos, separa } from './anota.js';
import { calcula, una } from './calcula.js';
import './estilo.js';
import * as P from './propias.js';
import * as R from './registro.js';
import { encabezado, pantallas, pestanas } from './vistas/index.js';
import { apuntaUno } from './vistas/junta.js';
import { juntaDeLaMinuta } from './vistas/minuta.js';
import { f, sinPunto } from './vistas/piezas.js';

const { crea } = v, APP = 'acuerdos', raiz = document.getElementById('app'), params = new URLSearchParams(location.search);
raiz.dataset.app = APP; history.scrollRestoration = 'manual';
/** Lo que la persona puso en propio.css. */
const propio = (k) => { const t = getComputedStyle(document.documentElement).getPropertyValue(k).trim(); return t.replace(/^(["'])(.*)\1$/, '$2').trim(); };
const EMPRESA = propio('--empresa'), NOMBRE = propio('--app') || 'Acuerdos de la junta';

// `?hoy=2026-03-30` es para probar con otra fecha
const deHoy = () => { const x = new Date(), dos = (n) => String(n).padStart(2, '0'); return L.esFecha(params.get('hoy')) ? params.get('hoy') : `${x.getFullYear()}-${dos(x.getMonth() + 1)}-${dos(x.getDate())}`; };
let S = null, HOY = deHoy(), casa = null, caida = false, mem = {}, ruta = null, viva = null, ancho = v.enCompu(), destapados = new Set();
const reloj = relojReal({ ahora: () => new Date(`${HOY}T12:00:00`) }), alturas = new Map(), camino = [];

// ───────────── Hablar con el servidor ─────────────

// a un celular no le llega lo que se anotó en la computadora: lo suyo, y solo lo que todavía puede deshacer, lo recuerda él mientras no se cierre
const enElCelular = 'acuerdos/anotado', recuerda = (d) => { if (!d.en_celular) return d; const x = sessionStorage.getItem(enElCelular); return x ? { ...d, anotado: JSON.parse(x) } : d; };
async function pide(donde, metodo = 'GET', cuerpo) {
  let r; try { r = await fetch(donde, { method: metodo, body: cuerpo && JSON.stringify(cuerpo) }); } catch { throw Object.assign(new Error(), { cayo: true }); }
  const x = await r.json().catch(() => ({})); if (!r.ok) { if (x.errores?.length) console.error(x.errores.join('\n')); throw Object.assign(new Error(x.clave === 'no_pasa' ? NO_CUADRA() : x.error ?? 'No se pudo.'), { status: r.status, clave: x.clave }); } return x;
}
// lo que el servidor contesta cuando algo no cuadra trae ids y nombres de campos: eso va a la consola, para la IA
const NO_CUADRA = () => (S?.en_celular ? 'Eso no se pudo guardar desde el celular. Hazlo en la computadora.' : 'Eso no se guardó, porque no cuadra con lo que ya había. Pídele a tu IA que lo revise.');
const SE_CERRO = () => (S?.en_celular ? 'No pude hablar con la computadora, y esto no se guardó. Revisa que la app siga abierta ahí.' : 'La app se cerró y esto no se guardó. Ábrela otra vez con «Abrir la junta», el archivo que está en tu carpeta. Lo que escribiste sigue aquí.');
/** Si el archivo ya es otro, porque se empezó de nuevo o porque regresaron uno viejo, lo que se tenía a medio escribir no es de estos datos. */
const pasaA = (d) => { if (S && ((S.creado && d.creado !== S.creado) || d.version < S.version)) { mem = {}; viva?.olvida(); } S = d; };
async function lee() { const d = recuerda(await pide('/datos')); caida = false; return d; }
/** Guarda lo que regrese `hace(datos)`. Si alguien más guardó antes, vuelve a leer y lo repite encima; si cambió justo lo mismo, lo dice y no guarda. */
async function guarda(hace, choca = () => null) {
  for (let vuelta = 0; ; vuelta += 1) {
    const r = hace(S); if (r.error) throw new Error(r.error);
    try {
      const d = await pide('/datos', 'PUT', r.datos); caida = false; if (d.en_celular) sessionStorage.setItem(enElCelular, JSON.stringify(R.loQueSeQuita({ ...d, anotado: R.conSusIds(r.datos.anotado, r.datos, d) }, HOY))); S = recuerda(d); return r;
    } catch (e) {
      if (e.status !== 409 || vuelta > 4) throw e;
      const antes = S; pasaA(await lee()); const con = choca(antes, S); if (con) throw new Error(yaCambio(con));
    }
  }
}
function yaCambio(x) {
  if (x.notas) return 'Mientras tanto llegaron otras propuestas para esta junta. Revisa primero esas.'; if (x.propuesta) return 'Esa propuesta ya se contestó en otra ventana, así que no la guardé otra vez.';
  if (x.junta) return R.YA_EMPEZO;
  if (x.persona) return 'Alguien más cambió sus datos en otra ventana, así que no guardé los tuyos.';
  const a = L.acuerdosAl(S, HOY).find((y) => y.id === x.acuerdo); return `Alguien más lo cambió desde otra ventana, y no guardé lo tuyo. ${a && !a.reservado ? `Así quedó: ${sinPunto(a.texto)}. ${a.detalle}` : 'Revisa cómo quedó.'}`;
}
let cola = Promise.resolve();
/** Una cosa a la vez, en el orden en que se tocaron. Si no se pudo, dice por qué y todo sigue como estaba. */
const conAviso = (fn) => { cola = cola.then(async () => { try { return await fn(); } catch (e) { const raro = e.name !== 'Error'; if (e.cayo) caida = true; if (raro) console.error(e); pinta(); v.aviso(e.cayo ? SE_CERRO() : raro ? 'Algo falló y esto no se guardó. Pídele a tu IA que lo revise.' : e.message, { tono: 'mal' }); return null; } }); return cola; };

// ───────────── Lo que se puede hacer desde una pantalla ─────────────

const DE_JUNTA = ['nueva', 'cierre', 'repaso'];
const liga = (pantalla, id, consulta) => { const q = new URLSearchParams(Object.entries(consulta ?? {}).filter(([, x]) => x != null)).toString(); return `#/${[APP, pantalla, id].filter((x) => x != null).map((x) => encodeURIComponent(String(x))).join('/')}${q ? `?${q}` : ''}`; };
const leeRuta = (hash) => { const [camino_, q = ''] = hash.replace(/^#/, '').split('?'), [, pantalla = null, id = null] = camino_.split('/').filter(Boolean).map((t) => { try { return decodeURIComponent(t); } catch { return t; } }); return { app: APP, pantalla, id, consulta: Object.fromEntries(new URLSearchParams(q)) }; };

function contexto(e) {
  const donde = { dia: HOY, hoy: e.hoy, junta: e.junta_id }, otra = e.hoy !== HOY ? e.junta_id : null, idDe = L.diasEntre(reloj.dia_cero, e.hoy);
  const ligaDeJunta = (pantalla, junta) => liga(pantalla, null, { junta });
  // en una junta de otro día, las ligas del cierre siguen siendo de esa junta
  const suLiga = (pantalla, id, consulta) => (['nueva', 'cierre'].includes(pantalla) && id ? ligaDeJunta(pantalla, id) : liga(pantalla, id, otra && DE_JUNTA.includes(pantalla) ? { ...consulta, junta: otra } : consulta));
  const irA = (h) => { if (location.hash === h) navega(); else location.hash = h; };
  const alQuitar = (e) => { throw e.clave === 'no_pasa' ? new Error('Eso ya no se puede deshacer desde aquí. Corrígelo en su acuerdo.') : e; };
  const deshace = (id) => () => conAviso(async () => { await guarda((d) => R.quita(d, id, HOY)).catch(alQuitar); pinta(); });
  // el botón solo sale si de verdad se puede: a un celular ya no le llega lo que acaba de marcar como reservado, así que ahí no hay cómo regresarlo
  const avisa = (x, id) => {
    const dice = x.aviso ?? x.dice, puede = R.vigente(S, HOY).capturas.some((y) => y.id === id); if (S.en_celular && ruta.pantalla === 'acuerdo' && !S.acuerdos.some((a) => String(a.id) === String(ruta.id))) c.ve('acuerdos');      // su ficha ya no está aquí
    if (dice) v.aviso((!puede && S.en_celular && R.quedoReservado(x)) || dice, { tono: 'bien', ...(puede ? { deshacer: deshace(id) } : {}) });
  };
  const c = {
    ruta, mem, compu: v.enCompu(), reloj, dia: idDe, martes: reloj.dia_cero, hoy: HOY, datos: S, destapados, en_celular: !!S.en_celular, sinNotas: !!S.en_celular, sin_registro: L.calendario(S, HOY).sin_registro,
    liga: suLiga, ligaDeJunta, irA, ve: (...x) => irA(suLiga(...x)), pinta: () => pinta(),
    anota: (x) => conAviso(async () => { const { id } = await guarda((d) => R.anota(d, x, donde), (antes, ahora) => R.choca(antes, ahora, x)); c.datos = S; if (x.clase === 'notas') (mem.leidas ??= new Set()).add(x.datos.texto.trim()); setTimeout(guardaAparte); pinta(); avisa(x, id); return id; }),
    quita: (id, aviso = 'Quedó como estaba') => {
      // lo que ya se había contestado otro día no se quita: se corrige en su acuerdo. Lo que se dijo que no quedaba sí se puede revisar otra vez
      if (id.startsWith('si/')) return v.aviso('Eso ya quedó guardado otro día. Corrígelo en su acuerdo.');
      if (id === 'notas' || id.startsWith('no/')) return c.anota({ ...(id === 'notas' ? { clase: 'sin_notas', datos: {} } : { clase: 'vuelve', datos: { de: id.slice(3) } }), aviso });
      return conAviso(async () => { const { quitada } = await guarda((d) => R.quita(d, id, HOY)).catch(alQuitar); if (quitada.x.clase === 'notas') { const n = (mem.notas ??= { cual: 'propias', escrito: {} }); n.escrito[n.cual] ??= quitada.x.datos.texto; } pinta(); v.aviso(aviso, { deshacer: () => conAviso(async () => { await guarda((d) => R.repone(d, quitada, HOY)); pinta(); }) }); });
    },
    destapa: (id) => { destapados.add(id); pinta(); }, apunta: () => apuntaUno(e, c), editaPersona: (id) => P.editaPersona(c, id), enQueVa: (y, deSiempre) => P.enQueVa(y, c, deSiempre),
    /** El mensaje sale ya dirigido: a una persona, o a todos los de esa junta. */
    ligas: ({ persona, junta, asunto = '' }) => {
      const j = S.juntas.find((x) => x.id === junta), van = persona != null ? S.personas.filter((p) => p.id === persona) : S.personas.filter((p) => { const van = j ? [...j.asistentes, ...j.faltaron] : []; return van.length ? van.includes(p.id) : !R.soloEnNotas(S, p); }), a = { correo: van.map((p) => p.correo).filter(Boolean).join(','), telefono: persona != null ? van[0]?.telefono : null };
      return (texto) => { const l = L.enlaces(asunto, texto, a); return { whatsapp: l.whatsapp, correo: l.correo_muy_largo ? L.enlaces(asunto, '', a).correo : l.correo, copia: l.correo_muy_largo }; };
    },
  };
  return c;
}

/** Los datos de una pantalla, ya contados. */
function prepara() {
  // lo que se iba corrigiendo de una propuesta no pasa a otra que llegue con el mismo id
  if (S.por_revisar) { const son = Object.fromEntries(S.por_revisar.propuestas.map((p) => [p.id, L.huellaDe(JSON.stringify([S.por_revisar.junta, p.tipo, p.acuerdo, p.texto, p.cita, p.fecha, p.responsable]))])); for (const id of Object.keys(mem.ediciones ?? {})) if (mem.deNotas?.[id] && mem.deNotas[id] !== son[id]) delete mem.ediciones[id]; mem.deNotas = son; }
  const deJunta = ['nueva', 'cierre'].includes(ruta.pantalla), { hoy, junta } = R.dondeVa(S, HOY, { cual: ruta.consulta.junta, deJunta }), { datos, tapados } = R.tapa(S, destapados), j = S.juntas.find((x) => x.id === junta), ultima = R.ultimaJunta(S, HOY);
  const minuta = una((id) => { const m = L.minuta(S, HOY, { junta: id, anio: false }); return m.mandada?.solo_en_computadora ? { ...m, corregida: false } : m; }), hoyAnotado = R.deHoy(S, { dia: HOY, hoy, junta });
  const nuevas = new Set((S.anotado?.dia === HOY ? S.anotado.capturas : []).filter((x) => x.clase === 'personas').flatMap((x) => x.datos.nuevas.map((p) => p.id))), van = j && j.asistentes.length + j.faltaron.length ? new Set([...j.asistentes, ...j.faltaron]) : null, gente = S.personas.map((p) => ({ ...p, comite: van ? van.has(p.id) : !R.soloEnNotas(S, p), nueva: nuevas.has(p.id) }));
  const juntas = L.juntasConMinuta(S, HOY, { anio: false }).map((x, i) => { const mandada = !!S.juntas.find((y) => y.id === x.id).mandada, reciente = x.cerrada && i === 0; return { ...x, mandada, reciente, suya: mandada || reciente }; });
  const e = calcula({
    datos, hoy, junta, gente, tapados, minuta, juntas, deHoy: hoyAnotado, crudos: new Map(S.acuerdos.map((a) => [a.id, a])), historia: true, desde: HOY, empresa: EMPRESA, apuntes: [],
    ...(j ? { faltaron: j.faltaron } : {}), alFinal: j?.al_final ?? [], dondeQueda: !j && ultima ? `Hoy no hay junta: queda en la del ${f(ultima.fecha)}.` : null, ...(hoy !== HOY ? { cuando: `Junta del ${f(hoy)}${j?.cerrada === false ? '. Quedó abierta' : ''}` } : {}),
    lee: async (texto) => ({ ...separa(L.renglonesDeNotas(texto, gente, hoy, { proxima: L.calendario(S, hoy).proxima, acuerdos: losVivos(S, hoy) })), propias: true }),
    idNuevo: () => { const de = junta ?? ultima?.id ?? 'a'; let n = 1; while (R.idLibre(S, `${de}-m${n}`) !== `${de}-m${n}`) n += 1; return `${de}-m${n}`; },
    numera: (nombres) => nombres.reduce((l, nombre) => [...l, { id: R.idDePersona({ ...S, personas: [...S.personas, ...l] }, nombre), nombre }], []),
  });
  e.junta_id = junta; e.junta.sin_registro = null;      // ese aviso lo pone propias.js, con su botón
  return e;
}

/** Lo que se agrega a una pantalla, o lo que la reemplaza cuando todavía no hay con qué llenarla. */
function contenido(id, e, c) {
  const tras = (x, ...mas) => { const l = [].concat(x), hay = mas.flat().filter(Boolean); return hay.length ? [l[0], ...hay, ...l.slice(1)] : x; };
  if (!S.personas.length) return P.sinGente(c, id);
  if (!S.juntas.length && ['hoy', 'nueva', 'repaso', 'cierre'].includes(id)) return P.sinJunta(e, c);
  if (id === 'nueva' && !e.junta_id) return tras(P.sinEmpezar(e, c), P.pendientesDeAntes(e, c));
  if (id === 'cierre' && !e.junta_id) return P.sinEmpezar(e, c);
  const p = pantallas[id]; if (id === 'hoy' && e.junta.vacio) e.junta.vacio = null;
  const x = (p.pinta ?? p)(e, c);
  if (id === 'hoy' || id === 'nueva') return tras(x, P.pendientesDeAntes(e, c));
  if (id === 'acuerdo') return x && [P.conDecisionReservada(c, S.acuerdos.find((a) => String(a.id) === ruta.id)), x];
  if (id === 'cierre') return [x, P.reservaDecisiones(e, c, e.minuta(e.junta_id))].flat();
  if (id === 'minuta' && x && mem.ver !== 'recordatorios') {
    const j = juntaDeLaMinuta(e, c), m = j && e.minuta(j.id);
    return !m ? x : tras([x, !(m.reservados_hoy > 0) && P.reservaDecisiones(e, c, m)].flat(), m.mandada?.solo_en_computadora && v.consejo({ titulo: 'La que se mandó se ve en la computadora', texto: 'Trae algo que ahora es reservado. Aquí sale cómo quedaría hoy.', tono: 'gris' }));
  }
  return x;
}
function losDelPie(id, e, c) {
  if (!S.personas.length) return [];
  const abre = (texto, icono, alTocar) => v.boton({ texto, icono, tipo: 'claro', alTocar });
  return [id === 'hoy' && e.repaso.total > 0 && !e.estaJunta?.cerrada && abre('Mandar el orden del día', 'comparte', () => P.mandaOrden(e, c)), S.juntas.length > 0 && ['hoy', 'nueva'].includes(id) && abre('Nombre y ritmo de la junta', 'calendario', () => P.laJunta(e, c)),
    casa?.wifi && abre('Abrirla en un celular', 'telefono', () => conAviso(async () => { casa = await pide('/abierta'); P.direccion(c, casa.celulares); })),
    S.en_celular && crea('p.p-pie', null, 'Lo reservado y las notas de la junta se ven en la computadora.')];
}

// ───────────── Pintar ─────────────

const franja = crea('div.p-franja', { role: 'status' });
function pinta({ altura = 0 } = {}) {
  if (!S) return;
  let e, c, x, lista, id = pantallas[ruta.pantalla] ? ruta.pantalla : 'hoy', p = pantallas[id];
  if (id !== ruta.pantalla) ruta = { ...ruta, pantalla: id };
  try {
    e = prepara(); c = contexto(e); lista = pestanas(e, { reloj, dia: reloj.hoy }).map((y) => ({ ...y, href: liga(y.id) }));
    x = contenido(id, e, c) ?? v.panel({}, v.vacio({ icono: 'lupa', titulo: 'No encontré lo que buscas', texto: 'Puede que ya no esté, o que sea reservado y se vea solo en la computadora.', boton: { texto: 'Ir a Hoy', href: liga('hoy') } }));
  } catch (y) { console.error(y); x = v.panel({}, v.vacio({ icono: 'aviso', titulo: 'No pude armar esta pantalla', texto: 'Tus datos están bien y las demás pantallas siguen funcionando. Pídele a tu IA que la revise.' })); lista ??= ['hoy', 'nueva', 'acuerdos', 'personas', 'minuta'].map((y) => ({ id: y, nombre: { hoy: 'Hoy', nueva: 'Junta nueva', acuerdos: 'Acuerdos', personas: 'Personas', minuta: 'Minuta' }[y], icono: { hoy: 'calendario', minuta: 'resumen' }[y] ?? y, href: liga(y) })); }
  const activa = p.de ?? id, de = S.serie ?? '';
  if (viva?.raiz.dataset.de !== de) { viva = v.armazon({ app: { nombre: NOMBRE, corto: propio('--app-corto') || NOMBRE, imagen: 'lista' }, empresa: S.serie ?? '', pestanas: lista, inicio: liga('hoy'), marca: crea('span.p-marca', null, EMPRESA) }); viva.raiz.dataset.de = de; raiz.replaceChildren(franja, viva.raiz); }
  let cifras = null, pie = []; try { cifras = e && S.juntas.length ? encabezado(e, c) : null; pie = e ? losDelPie(id, e, c) : []; } catch (y) { console.error(y); }
  const suyo = id === 'acuerdo' && S.acuerdos.find((a) => String(a.id) === String(ruta.id));      // el título queda en la pestaña y en el historial del navegador, aunque en la pantalla ya se haya tapado
  document.title = `${(suyo && L.esReservado(suyo) ? 'Acuerdo reservado' : typeof p.titulo === 'function' ? e && p.titulo(e, c) : p.titulo) ?? lista.find((y) => y.id === activa)?.nombre} | ${NOMBRE}`;
  franja.replaceChildren(...[caida && crea('p', { datos: { tono: 'mal' } }, S.en_celular ? 'La app se cerró en la computadora. Lo que anotes no se guarda hasta que la abran otra vez.' : 'La app se cerró. Ábrela otra vez con «Abrir la junta», el archivo que está en tu carpeta, y sigue donde ibas.'), casa?.ejemplo && crea('p', null, 'Empresa inventada. Lo que anotes no toca tus datos.')].filter(Boolean));
  viva.pon({ activa, lista, contenido: x, altura, datos: cifras, vista: [id, ruta.id, ruta.consulta.junta].filter(Boolean).join('/'), pie });
}

function navega() {
  const hash = location.hash || '#/', regresa = camino.at(-2) === hash; if (regresa) camino.pop(); else if (camino.at(-1) !== hash) camino.push(hash);
  // lo reservado que se destapó se tapa al cambiar de pantalla
  destapados = new Set(); delete mem.destapada; delete mem.descubiertas; v.cierraHoja(true); ruta = leeRuta(hash); pinta({ altura: regresa ? alturas.get(hash) ?? 0 : 0 });
}
/** Vuelve a leer por si las órdenes, un celular u otra ventana cambiaron algo, o si ya es otro día. No interrumpe a quien está escribiendo. */
// va en la misma cola que lo que se guarda, para no enseñar una versión anterior a la que se acaba de guardar
const alDia = () => { if (S && !document.hidden) cola = cola.then(relee); };
async function relee() {
  const escribe = document.querySelector('dialog[open]') || (document.activeElement?.matches('textarea, input') && document.activeElement.value);
  try { const d = await lee(), hoy = deHoy(); if (escribe || (d.version === S.version && d.creado === S.creado && hoy === HOY && !franja.querySelector('[data-tono=mal]'))) return; if (hoy !== HOY) { HOY = hoy; mem = { borradores: mem.borradores }; viva?.olvida(); } pasaA(d); pinta(); } catch (e) { if (e.cayo && !caida) { caida = true; if (!escribe) pinta(); } }
}

// ───────────── Lo que se tenía a medio escribir no se pierde ─────────────

const APARTE = 'acuerdos/a_medias';
/** Se guarda solo lo que falta por guardar: ni las notas que ya se leyeron ni lo que se corrigió de una propuesta ya contestada. Lleva de qué datos es, para que otros no lo hereden. */
function guardaAparte() {
  try {
    const { borradores, notas, ediciones = {}, deNotas, leidas } = mem, faltan = new Set((S.por_revisar?.propuestas ?? []).filter((p) => R.sinRevisar(p) || p.ya_quedo).map((p) => p.id)), solo = (o, si) => Object.fromEntries(Object.entries(o ?? {}).filter(si));
    localStorage.setItem(APARTE, JSON.stringify({ dia: HOY, creado: S.creado, version: S.version, borradores, notas: notas && { ...notas, escrito: solo(notas.escrito, ([, t]) => !leidas?.has(String(t).trim())) }, ediciones: solo(ediciones, ([id]) => faltan.has(id)), deNotas }));
  } catch { /* sin espacio: se queda en la página */ }
}
const deAparte = () => { try { const x = JSON.parse(localStorage.getItem(APARTE)); if (x?.dia === HOY && x.creado === S.creado && x.version <= S.version) { for (const k of ['borradores', 'notas', 'ediciones', 'deNotas']) if (x[k]) mem[k] = x[k]; } else localStorage.removeItem(APARTE); } catch { /* no había */ } };
for (const t of ['input', 'click', 'pagehide']) addEventListener(t, () => setTimeout(guardaAparte));

addEventListener('hashchange', navega); addEventListener('focus', alDia); document.addEventListener('visibilitychange', alDia); setInterval(alDia, 15000);
addEventListener('scroll', () => { if (camino.length) alturas.set(camino.at(-1), scrollY); }, { passive: true });
addEventListener('resize', () => { if (ancho !== v.enCompu()) { ancho = v.enCompu(); if (S) pinta(); } });
try { S = await lee(); casa = S.en_celular ? null : await pide('/abierta').catch(() => null); deAparte(); navega(); } catch (e) {
  console.error(e); raiz.replaceChildren(crea('main.v-contenido', null, v.panel({}, v.vacio({ icono: 'aviso', titulo: 'No pude leer tus acuerdos', texto: e.cayo ? 'La app está cerrada. Ábrela con «Abrir la junta», el archivo que está en tu carpeta.' : `${e.message || 'Algo falló.'} Pídele a tu IA que lo revise.` }))));
}
