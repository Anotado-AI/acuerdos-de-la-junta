// Lo que la persona anota y cómo queda en datos/acuerdos.json. Funciones puras: reciben los datos y regresan otros, sin red ni pantalla.
//
// El archivo guarda los datos ya resueltos. Aparte, en `anotado`, va lo que se anotó hoy y cómo estaba cada cosa que eso tocó:
//   anotado: { dia, capturas: [{ id, clase, datos, hoy, junta }], antes: { 'acuerdos/a1': { era }, 'juntas/j-1': { era }, por_revisar: { era } } }
// Con eso se quita una sola cosa: se regresa a como estaba y se vuelve a hacer lo demás. Si no queda nada, `anotado` se va y el archivo queda idéntico.
// Un `antes` sin `era` quiere decir que no existía. Si las órdenes, un celular u otra ventana cambiaron después algo de lo anotado, manda lo que dice el
// archivo y eso ya no se quita desde aquí. Al otro día se empieza de cero.
//
//   clase       datos
//   cambios     { acuerdo, pasos: [{ que, … }] } o { varios: [{ acuerdo, pasos }] }. `que` es una de las claves de HACE, en anota.js
//   quita       { acuerdo }      quita lo que se anotó hoy de ese acuerdo
//   notas       { texto, propias, propuestas, no_tomados }      las notas que se leyeron. Quedan en por_revisar
//   sin_notas   {}      deja de lado las notas que faltaba revisar
//   propuesta   { de, propuesta }      una propuesta confirmada; con `propia: true`, la escribió la persona
//   fuera       { de }      una propuesta que no quedó.      vuelve  { de }  regresa a por revisar
//   personas    { nuevas: [{ id, nombre }] }      gente que nombran las notas. Entra a la lista, no a la junta
//   persona     { id, campos }      agrega a alguien o cambia sus datos
//   empieza     { junta, serie, ritmo }      empieza una junta.      junta_datos  { serie, ritmo }  su nombre y cada cuándo es
//   sin_junta   { fecha }      ese día no hubo junta. Va en la raíz, en sin_junta; si después se registra una de ese día, la fecha se quita
//   falta       { persona, no_vino }      final  { acuerdo }      cierra  { faltaron }      manda  { junta, texto, enviado, cual, a_mano }
//   recuerda    { persona, traia: [ids] }      reserva_decision  { junta o acuerdo, texto, si }
import * as L from '../motor/acuerdos.js';
import { iguales } from '../motor/comun.js';
import { aplica, cambiosDe, haz, sinLoQuitado } from './anota.js';

const LISTAS = ['acuerdos', 'juntas', 'personas'], SUELTAS = ['por_revisar', 'recordatorios', 'serie', 'ritmo', 'sin_junta'];
export const sinRevisar = (p) => (p.estado ?? 'por_revisar') === 'por_revisar';
/** Cuántas propuestas quedaron sin contestar. */
export const porContestar = (r) => (r?.propuestas ?? []).filter(sinRevisar).length;
/** Un id que nadie usa todavía. No dice de qué trata, porque sí llega a los celulares. */
export function idLibre(datos, base) {
  const usados = new Set([...LISTAS.flatMap((k) => datos[k].map((x) => x.id)), ...[...datos.juntas, ...datos.acuerdos].flatMap((x) => (x.decisiones ?? []).map((y) => y.id))]);
  if (base && !usados.has(base)) return base; let n = 2; while (usados.has(`${base}-${n}`)) n += 1; return `${base}-${n}`;
}
/** Junto al nombre, algo que se pueda leer en el archivo: «Tomás Ibarra» es tomas. */
export const idDePersona = (datos, nombre) => idLibre(datos, String(nombre).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).find((x) => !['ing', 'lic', 'dr', 'dra', 'don', 'dona'].includes(x)) || 'persona');

// ───────────── Hacer una cosa ─────────────

const conJunta = (d, id, fn) => ({ ...d, juntas: d.juntas.map((j) => (j.id === id ? fn(j) : j)) });
const sueltoDe = (x) => `suelto-${L.huellaDe(x.cita)}`;
const marca = (d, de, estado, mas = {}) => (!d.por_revisar || de == null ? d : { ...d, por_revisar: { ...d.por_revisar, propuestas: d.por_revisar.propuestas.map((p) => (p.id === de ? { ...p, estado, ...mas } : p)), no_tomados: (d.por_revisar.no_tomados ?? []).map((x) => (sueltoDe(x) === de ? { ...x, estado, ...mas } : x)) } });
const conCampos = (p, campos) => Object.fromEntries(Object.entries({ ...p, ...campos }).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
// una junta sin listas es una en la que no se dijo quién fue: ahí caben todos
const sinListas = (j) => !(j.asistentes?.length || j.faltaron?.length);
/** Alguien que solo se nombró en unas notas, como un proveedor. Mientras nadie lo marque en una junta, no cuenta como que fue ni como que faltó. */
export const soloEnNotas = (d, p) => !!p.de_notas && !d.juntas.some((j) => j.asistentes?.includes(p.id) || j.faltaron?.includes(p.id));
/** A quiénes se espera en la junta: a todos, menos a quien solo se nombró en las notas. */
export const losQueVan = (d) => d.personas.filter((p) => !soloEnNotas(d, p)).map((p) => p.id);
const conGente = (d, nuevas) => { const d2 = { ...d, personas: [...d.personas, ...nuevas] }, abierta = d.juntas.findLast((j) => j.cerrada === false); return abierta && !sinListas(abierta) ? conJunta(d2, abierta.id, (j) => ({ ...j, asistentes: [...(j.asistentes ?? []), ...nuevas.map((p) => p.id)] })) : d2; };
const sinEseDia = ({ sin_junta: l, ...d }, fecha) => { const quedan = (l ?? []).filter((x) => x !== fecha); return quedan.length ? { ...d, sin_junta: quedan.length === l.length ? l : quedan } : d; };
const CONTESTA = new Set(['mueve', 'completa', 'cumple', 'cancela']);
const HACE = {
  notas: (d, x) => { const por = (l) => (l ?? []).map((p) => ({ ...p, estado: 'por_revisar' })); return { ...d, por_revisar: { junta: x.junta, notas: x.datos.texto, propias: !!x.datos.propias, propuestas: por(x.datos.propuestas), no_tomados: por(x.datos.no_tomados) } }; },
  sin_notas: (d) => ({ ...d, por_revisar: null }), fuera: (d, x) => marca(d, x.datos.de, 'descartada', x.datos.reservado ? { reservado: true } : {}), vuelve: (d, x) => marca(d, x.datos.de, 'por_revisar'),
  propuesta: (d, x) => marca(aplica(d, x, x.hoy, x.junta, d.personas), x.datos.de, 'confirmada', { quedo: x.datos.propuesta.id }),
  // si en la hoja del acuerdo se contestó lo mismo que piden las notas, ya no se pregunta otra vez
  cambios: (d, x) => { const ya = new Set(cambiosDe(x).filter((y) => y.pasos.some((p) => CONTESTA.has(p.que))).map((y) => y.acuerdo)), n = aplica(d, x, x.hoy, x.junta, d.personas); return (d.por_revisar?.propuestas ?? []).filter((p) => sinRevisar(p) && p.tipo === 'cambio_de_fecha' && ya.has(p.acuerdo)).reduce((e, p) => marca(e, p.id, 'descartada', { ya_quedo: true }), n); },
  personas: (d, x) => ({ ...d, personas: [...d.personas, ...x.datos.nuevas.map((p) => ({ id: p.id, nombre: p.nombre, trato: p.nombre, de_notas: true }))] }),
  persona: (d, { datos: { id, campos } }) => (d.personas.some((p) => p.id === id) ? { ...d, personas: d.personas.map((p) => (p.id === id ? conCampos(p, campos) : p)) } : conGente(d, [conCampos({ id }, campos)])),
  empieza: (d, { datos: { junta, serie, ritmo } }) => ({ ...sinEseDia(d, junta.fecha), serie: serie ?? d.serie, ...(ritmo ? { ritmo } : {}), juntas: d.juntas.toSpliced((d.juntas.findIndex((j) => j.fecha > junta.fecha) + 1 || d.juntas.length + 1) - 1, 0, junta) }),
  sin_junta: (d, { datos: { fecha } }) => ((d.sin_junta ?? []).includes(fecha) ? d : { ...d, sin_junta: [...(d.sin_junta ?? []), fecha].sort() }),
  junta_datos: (d, { datos: { serie, ritmo } }) => { const era = d.serie; return { ...d, serie, ritmo, juntas: d.juntas.map((j) => ((era == null || j.serie === era) && j.serie !== serie ? { ...j, serie } : j)) }; },
  falta: (d, { junta, datos: { persona, no_vino } }) => conJunta(d, junta, (j) => { const sin = (l) => (l ?? []).filter((id) => id !== persona), van = sinListas(j) ? losQueVan(d) : j.asistentes; return no_vino ? { ...j, asistentes: sin(van), faltaron: [...sin(j.faltaron), persona] } : { ...j, asistentes: [...sin(van), persona], faltaron: sin(j.faltaron) }; }),
  final: (d, x) => conJunta(d, x.junta, (j) => ({ ...j, al_final: [...new Set([...(j.al_final ?? []), x.datos.acuerdo])] })),
  recuerda: (d, x) => ({ ...d, recordatorios: [...(d.recordatorios ?? []).filter((y) => y.persona !== x.datos.persona), { persona: x.datos.persona, dia: x.hoy, acuerdos: x.datos.traia }] }),
  reserva_decision: (d, { datos: { junta, acuerdo, texto, si } }) => (acuerdo != null ? { ...d, acuerdos: d.acuerdos.map((a) => (a.id === acuerdo ? L.reservaDecision(a, texto, si) : a)) } : conJunta(d, junta, (j) => L.reservaDecision(j, texto, si))),
};
/** Lo de las notas que ya no hace falta contestar se cierra solo: lo que ya había quedado en el repaso, lo que se comentó y, al cerrar la junta, todo. */
function asienta(d, hoy) {
  const r = d.por_revisar; if (!r) return d;
  const vistas = new Map(porContestar(r) ? L.revisaPropuestas(d, r.propuestas.filter(sinRevisar), hoy, { notas: r.notas }).propuestas.map((p) => [p.id, p]) : []);
  const propuestas = r.propuestas.map((p) => (!sinRevisar(p) || (vistas.has(p.id) && !vistas.get(p.id).ya_quedo) ? p : { ...p, estado: 'descartada', ...(vistas.has(p.id) ? { ya_quedo: true } : {}) })), quedan = propuestas.some(sinRevisar);
  if (!quedan && d.juntas.find((j) => j.id === r.junta)?.cerrada !== false) return { ...d, por_revisar: null };
  const no_tomados = (r.no_tomados ?? []).map((x) => (quedan || !sinRevisar(x) ? x : { ...x, estado: 'descartada' }));
  return iguales(propuestas, r.propuestas) && iguales(no_tomados, r.no_tomados ?? []) ? d : { ...d, por_revisar: { ...r, propuestas, no_tomados } };
}
const pon = (d, x) => asienta((HACE[x.clase] ?? ((e, y) => aplica(e, y, y.hoy, y.junta, e.personas)))(d, x), x.hoy);

// ───────────── Qué tocó cada cosa, y cómo se regresa ─────────────

const pieza = (d, k) => { const [lista, ...id] = k.split('/'); return id.length ? d[lista].find((x) => String(x.id) === id.join('/')) : d[lista]; };
/** Qué cambió de unos datos a otros. Lo que nadie tocó es el mismo objeto, así que basta con comparar eso. */
function loTocado(a, b) {
  const l = SUELTAS.filter((k) => a[k] !== b[k]);
  for (const k of LISTAS) if (a[k] !== b[k]) { const era = new Map(a[k].map((x) => [x.id, x])), es = new Map(b[k].map((x) => [x.id, x])); for (const id of new Set([...era.keys(), ...es.keys()])) if (era.get(id) !== es.get(id)) l.push(`${k}/${id}`); }
  return l;
}
/** Hace las capturas una tras otra y dice qué tocó cada una. */
function haceTodo(base, capturas) {
  const toco = new Map(); let d = base;
  for (const x of sinLoQuitado(capturas.map((y) => ({ ...y, dia: 0 })))) { const n = pon(d, x); toco.set(x.id, new Set(loTocado(d, n))); d = n; }
  return { datos: d, toco };
}
const sinAnotado = ({ anotado, ...d }) => d;
/** Los datos con esas piezas como estaban antes. */
function regresa(d, antes) {
  const r = { ...d };
  for (const [k, y] of Object.entries(antes)) {
    const [lista, ...id] = k.split('/'); if (!id.length) { if ('era' in y) r[lista] = y.era; else delete r[lista]; continue; }
    const es = (x) => String(x.id) === id.join('/'); r[lista] = !('era' in y) ? r[lista].filter((x) => !es(x)) : r[lista].some(es) ? r[lista].map((x) => (es(x) ? y.era : x)) : [...r[lista], y.era];
  }
  return r;
}
/** Lo anotado hoy que todavía se puede quitar, y los datos como estaban antes de eso. Lo que alguien más cambió después ya no entra. */
export function vigente(datos, dia) {
  const a = datos.anotado, limpios = sinAnotado(datos), nada = { base: limpios, capturas: [] }; if (!a || a.dia !== dia) return nada;
  let { capturas, antes } = a;
  try {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const base = regresa(limpios, antes), h = haceTodo(base, capturas), ajenas = new Set(Object.keys(antes).filter((k) => !iguales(pieza(h.datos, k), pieza(limpios, k))));
      if (!ajenas.size) return { base, capturas };
      // una captura que tocó algo ajeno se queda como está, junto con todo lo demás que tocó
      let mas = true; const fuera = new Set(); while (mas) { mas = false; for (const [id, l] of h.toco) if (!fuera.has(id) && [...l].some((k) => ajenas.has(k))) { fuera.add(id); l.forEach((k) => ajenas.add(k)); mas = true; } }
      capturas = capturas.filter((x) => !fuera.has(x.id)); antes = Object.fromEntries(Object.entries(antes).filter(([k]) => !ajenas.has(k)));
    }
  } catch { /* algo de lo anotado ya no cuadra con los datos: manda lo que dice el archivo */ }
  return nada;
}
function arma(base, capturas, dia) {
  const { datos, toco } = haceTodo(base, capturas); if (!capturas.length) return datos;
  const antes = Object.fromEntries([...new Set([...toco.values()].flatMap((l) => [...l]))].map((k) => { const era = pieza(base, k); return [k, era === undefined ? {} : { era }]; }));
  return { ...datos, anotado: { dia, capturas, antes } };
}

/** Lo que se le dice a quien marca algo como reservado en un celular, donde desde ese momento ya no se ve. Nulo si no era eso. */
export function quedoReservado({ clase, datos: x }) {
  const decision = clase === 'reserva_decision' ? !!x.si : clase === 'propuesta' && x.propuesta.tipo === 'decision' && !!x.propuesta.reservado, acuerdo = clase === 'cambios' ? cambiosDe({ clase, datos: x }).some((y) => y.pasos.some((p) => p.que === 'reserva' && p.si)) : clase === 'propuesta' && !!x.propuesta.reservado;
  return decision || acuerdo ? `Quedó ${decision ? 'reservada' : 'reservado'}. Ya solo se ve en la computadora, y ahí se le quita la marca.` : null;
}
/** De lo anotado hoy, solo lo que todavía se puede quitar. Es lo que recuerda un celular: lo que se marcó como reservado ya no le llega, y su texto no se queda en el navegador. */
export const loQueSeQuita = (datos, dia) => { const { base, capturas } = vigente(datos, dia); return arma(base, capturas, dia).anotado ?? null; };
/** La computadora le da otro id a lo nuevo de un celular si choca con algo que ahí no se enseña. Aquí se le pone el mismo, para poder quitarlo después. */
export function conSusIds(anotado, mando, llega) {
  if (!anotado) return anotado; const todos = (d) => [...d.acuerdos, ...d.juntas.flatMap((j) => j.decisiones ?? [])], hay = new Map(todos(llega).map((x) => [x.id, x])), eran = new Map(todos(mando).map((x) => [x.id, x])), otro = new Map();
  for (const { clase, datos: { propuesta: p } } of anotado.capturas) if (clase === 'propuesta' && eran.has(p.id) && !hay.has(p.id)) { const n = [...hay.values()].find((x) => x.id.startsWith(`${p.id}-`) && !eran.has(x.id) && iguales({ ...x, id: p.id }, eran.get(p.id))); if (n) otro.set(p.id, n.id); }
  if (!otro.size) return anotado; const es = (id) => otro.get(id) ?? id;
  return { ...anotado, capturas: anotado.capturas.map((x) => (x.clase === 'propuesta' ? { ...x, datos: { ...x.datos, propuesta: { ...x.datos.propuesta, id: es(x.datos.propuesta.id) } } } : x)), antes: Object.fromEntries(Object.entries(anotado.antes).map(([k, y]) => { const [lista, ...id] = k.split('/'); return [lista === 'acuerdos' ? `acuerdos/${es(id.join('/'))}` : k, y]; })) };
}

// ───────────── Anotar y quitar ─────────────

export const YA_EMPEZO = 'Esa junta ya se empezó en otra ventana. Aquí ya se ve como va.';
const siguiente = (capturas) => 1 + Math.max(0, ...capturas.map((x) => Number(x.id.slice(1)) || 0));
/** Los datos con una cosa más. `dia` es el de hoy de verdad; `hoy` y `junta`, los de la junta que se está viendo. Regresa { datos, id } o { error }. */
export function anota(datos, { clase, datos: x }, { dia, hoy = dia, junta = null }) {
  const { base, capturas } = vigente(datos, dia), ahora = sinAnotado(datos), donde = junta ?? ultimaJunta(datos, hoy)?.id ?? null;
  if (clase === 'propuesta' && ['nuevo', 'decision'].includes(x.propuesta.tipo)) { if (!donde) return { error: 'Primero empieza una junta: cada acuerdo se guarda en la suya.' }; x = { ...x, propuesta: { ...x.propuesta, id: idLibre(ahora, x.propuesta.id) } }; }
  if (clase === 'empieza' && ahora.juntas.some((j) => j.fecha === x.junta.fecha)) return { error: YA_EMPEZO };
  if (clase === 'notas' && porContestar(datos.por_revisar) && datos.por_revisar.junta !== donde) return { error: 'Primero contesta las propuestas que quedaron de la otra junta.' };
  for (const y of clase === 'cambios' ? cambiosDe({ clase, datos: x }) : []) { const a = ahora.acuerdos.find((z) => z.id === y.acuerdo), r = a ? haz(a, hoy, y.pasos) : { error: 'Ese acuerdo ya no está.' }; if (r.error) return { error: r.error }; }
  // `dice` y `aviso` no se guardan: pueden repetir algo que después se reserve
  const id = `c${siguiente(capturas)}`, d = arma(base, [...capturas, { id, clase, datos: x, hoy, junta: donde }], dia); return { datos: d, id };
}
/** Los datos sin una de las cosas de hoy, con lo demás otra vez encima. `quitada` sirve para arrepentirse. */
export function quita(datos, id, dia) {
  const { base, capturas } = vigente(datos, dia); if (!capturas.some((x) => x.id === id)) return { error: 'Eso ya cambió desde otro lado, así que no lo quité. Corrígelo en su acuerdo.' };
  const en = capturas.findIndex((x) => x.id === id), d = arma(base, capturas.toSpliced(en, 1), dia), juntas = new Set(d.juntas.map((j) => j.id));
  if (capturas[en].clase === 'empieza' && (d.acuerdos.some((a) => !juntas.has(a.junta)) || (d.por_revisar && !juntas.has(d.por_revisar.junta)))) return { error: 'Esa junta ya tiene algo anotado, así que no la quité.' };
  return { datos: d, quitada: { x: capturas[en], en } };
}
/** Regresa lo que se acaba de quitar, a su mismo lugar. */
export function repone(datos, { x, en }, dia) { const { base, capturas } = vigente(datos, dia); return capturas.some((y) => y.id === x.id) ? { error: 'Eso ya cambió desde otro lado.' } : { datos: arma(base, capturas.toSpliced(en, 0, x), dia) }; }
/** Si alguien más cambió justo lo que se iba a guardar, qué fue: { acuerdo }, { persona }, { propuesta }, { notas } o { junta }. Nulo si se puede repetir encima de lo suyo. */
export function choca(antes, ahora, { clase, datos: x }) {
  const cambio = (k) => { const a = pieza(antes, k), b = pieza(ahora, k); return a !== undefined && !iguales(a, b); }, p = x?.propuesta;
  const suyos = clase === 'cambios' ? cambiosDe({ clase, datos: x }).map((y) => y.acuerdo) : [clase === 'quita' ? x.acuerdo : p && p.tipo !== 'nuevo' ? p.acuerdo : null];
  const acuerdo = suyos.find((id) => id != null && cambio(`acuerdos/${id}`)); if (acuerdo != null) return { acuerdo };
  if (clase === 'persona' && cambio(`personas/${x.id}`)) return { persona: x.id };
  if (clase === 'empieza') return ahora.juntas.some((j) => j.fecha === x.junta.fecha) ? { junta: x.junta.fecha } : null;
  if (clase === 'notas') return iguales(antes.por_revisar ?? null, ahora.por_revisar ?? null) ? null : { notas: true };
  const deLasNotas = (d) => [...(d.por_revisar?.propuestas ?? []), ...(d.por_revisar?.no_tomados ?? []).map((y) => ({ ...y, id: sueltoDe(y) }))].find((y) => y.id === x.de)?.estado;
  return ['propuesta', 'fuera'].includes(clase) && x.de != null && deLasNotas(antes) !== deLasNotas(ahora) ? { propuesta: x.de } : null;
}

// ───────────── Lo que ven las pantallas ─────────────

export const ultimaJunta = (datos, hoy) => [...datos.juntas].filter((j) => j.fecha <= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha)).pop() ?? null;
/**
 * En qué día y en qué junta se está. Casi siempre es hoy. Al terminar una junta de otro día, `hoy` es ese día: lo que se conteste cuenta en ella.
 * `cual` es la junta que pide la dirección; sin ella, «Junta nueva» y «Cierre» van a la de hoy, a la que tiene notas por revisar o a la que quedó abierta.
 */
export function dondeVa(datos, dia, { cual = null, deJunta = false } = {}) {
  const deHoy = datos.juntas.find((j) => j.fecha === dia) ?? null, pasadas = datos.juntas.filter((j) => j.fecha < dia), r = datos.por_revisar;
  const j = datos.juntas.find((x) => x.id === cual && x.fecha <= dia) ?? (!deJunta || deHoy ? deHoy : pasadas.find((x) => porContestar(r) && x.id === r.junta) ?? pasadas.findLast((x) => x.cerrada === false) ?? null);
  return { junta: j?.id ?? null, hoy: j && (cual != null || deJunta) ? j.fecha : dia };
}
/** Lo anotado en la junta que se está viendo, con la forma que usan las pantallas. Lo que ya venía de antes sale de por_revisar y de recordatorios. */
export function deHoy(datos, { dia, hoy, junta }) {
  const vivas = sinLoQuitado(vigente(datos, dia).capturas.filter((x) => x.hoy === hoy).map((x) => ({ ...x, dia: 0 }))), corte = vivas.findLastIndex((x) => x.clase === 'notas'), demas = (l) => l.filter((x) => !['notas', 'recuerda'].includes(x.clase));
  // el recordatorio vale desde la última junta que cerró: con esos números se lee lo que conteste
  const ultima = ultimaJunta({ juntas: datos.juntas.filter((j) => j.cerrada !== false && j.fecha < dia) }, dia), recordados = (datos.recordatorios ?? []).filter((y) => !ultima || y.dia >= ultima.fecha).map((y) => ({ id: `recuerda/${y.persona}`, dia: 0, clase: 'recuerda', datos: { persona: y.persona, traia: y.acuerdos } }));
  const r = datos.por_revisar; if (!r || r.junta !== junta) return [...recordados, ...demas(vivas)];
  const notas = { id: vivas[corte]?.id ?? 'notas', dia: 0, clase: 'notas', datos: { texto: r.notas, propias: !!r.propias, propuestas: r.propuestas, no_tomados: r.no_tomados ?? [] } };
  // lo que ya se había contestado otro día, o antes de que alguien más cambiara algo
  const conCaptura = new Set(vivas.filter((x) => ['propuesta', 'fuera'].includes(x.clase)).map((x) => x.datos.de)), sueltos = notas.datos.no_tomados.filter((x) => x.estado === 'confirmada').map((x) => ({ ...x, id: sueltoDe(x), tipo: 'nuevo' }));
  const contestadas = [...r.propuestas, ...sueltos].filter((p) => !sinRevisar(p) && !p.ya_quedo && !conCaptura.has(p.id)).map((p) => (p.estado === 'confirmada' ? { id: `si/${p.id}`, dia: 0, clase: 'propuesta', datos: { de: p.id, propuesta: { ...p, id: p.quedo ?? p.id } } } : { id: `no/${p.id}`, dia: 0, clase: 'fuera', datos: { de: p.id, ...(p.reservado ? { reservado: true } : {}) } }));
  return [...recordados, ...demas(vivas.slice(0, Math.max(0, corte))), notas, ...contestadas, ...demas(vivas.slice(corte + 1))];
}
/** Lo reservado, sin decir qué es: así ninguna pantalla lo enseña por accidente. `destapados` son los que la persona pidió ver. */
export function tapa(datos, destapados = new Set()) {
  const tapados = new Set(datos.acuerdos.filter((a) => L.esReservado(a) && !destapados.has(a.id)).map((a) => a.id));
  const sinSecreto = (a) => (destapados.has(a.id) || !(a.decisiones ?? []).some((y) => y.reservado) ? a : { ...a, decisiones: a.decisiones.map((y) => (y.reservado ? { ...y, texto: 'Una decisión reservada.' } : y)), avances: (a.avances ?? []).map((y) => ({ ...y, texto: L.tapaDecision(a, y.texto) })) });
  return { tapados, datos: { ...datos, acuerdos: datos.acuerdos.map((a) => (!tapados.has(a.id) ? sinSecreto(a) : { ...a, texto: 'Un acuerdo reservado.', tema: null, textos: [], decisiones: [], avances: [], cumplido: a.cumplido && { ...a.cumplido, nota: null }, cancelado: a.cancelado && { ...a.cancelado, motivo: 'Reservado.' }, reservado: true, reservas: [] })) } };
}
/** La junta que empieza, con toda la gente mientras no se diga otra cosa. */
export const juntaNueva = (datos, fecha, asistentes, serie) => ({ id: idLibre(datos, `j-${fecha}`), serie, fecha, asistentes: datos.personas.map((p) => p.id).filter((id) => asistentes.includes(id)), faltaron: losQueVan(datos).filter((id) => !asistentes.includes(id)), cerrada: false });
