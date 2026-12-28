// Acuerdos de la junta: todas las cuentas. Funciones puras: no tocan el documento, el almacén ni el reloj.
//
// ENTRADAS (sirven para cualquier empresa). Las fechas son textos 'AAAA-MM-DD'.
//
//   datos = { juntas, acuerdos, personas }
//
//   junta    { id, serie, fecha, asistentes: [idPersona], faltaron: [idPersona], cerrada: true|false, decisiones?: [{ id, texto }] lo que se resolvió sin dejar tarea, mandada?: { dia, texto } la minuta tal como salió }
//   persona  { id, nombre, area, puesto?, trato?, correo?, telefono? }     trato es como se le dice: «Rosa Elena»
//   acuerdo  { id, texto, responsable: idPersona|null, fecha: original|null, junta: idJunta, creado: día en que nació,
//              cambios:   [{ dia, fecha }]      cada vez que se movió la fecha: qué día se movió y a cuál
//              traspasos?: [{ dia, responsable }]      cada vez que pasó a otra persona; `responsable` es quien lo recibió al nacer
//              textos?:    [{ dia, texto }]      cada vez que se escribió de otro modo o se recortó al primer paso
//              reservado?: true      no sale en la minuta, en el repaso ni en los recordatorios
//              avances?:   [{ dia, que, de, depende_de, texto }]      lo que se dijo de él en una junta mientras seguía abierto;
//                          `que` es lo que lo detiene (ver DETIENE) o null si nada; `de`, quién lo destraba; `depende_de`, otro acuerdo
//              cumplido:  null | { dia, nota, quedo?, a_tiempo? }      `dia` es cuándo se anotó. Si de verdad quedó antes, `quedo` es ese día; si solo se sabe
//                          que quedó a tiempo o que quedó después de su primera fecha, `a_tiempo` lo dice. Sin ninguno de los dos, quedó el día en que se anotó
//              cancelado: null | { dia, motivo }
//              completado?: { dia, faltaba: ['responsable'|'fecha'] }      si nació incompleto y luego se completó
//              nacio_sin?: [...]      lo que le faltaba al nacer, mientras se completa en dos pasos
//              tema?, liga? }
//
//   `fecha` nunca se cambia: es la original. La que rige es la del último cambio. Lo mismo con el responsable y sus traspasos.
//   Un hecho cuenta si su día es igual o anterior a `hoy`. Lo que tenga un día posterior se ignora.
//
// CIFRAS. Toda cifra que se enseña es { valor, de: [{ que, valor, acuerdos: [ids] }] } y la suma de `de` da `valor`.

import { fechaCorta as corta, fechaLarga as larga } from './formato.js';
import { revisaCifras } from './cifras.js';
import { PLANTILLAS } from './textos.js';
import { MES, conPunto, cualMes, diaHabil, diaSemana, diasEntre, enLista, esDescanso, esFecha, fechaDicha, huellaDe, mayuscula, nombrada, sinAcentos, sumaDias, trato } from './notas.js';

// Las palabras, las fechas y la lectura de las notas de una junta viven en notas.js
export { diaHabil, diasEntre, enLista, esDescanso, esFecha, fechaDicha, huellaDe, renglonesDeNotas, sumaDias, textoDeTarea, trato } from './notas.js';

export const SEMANAS_DE_HISTORIA = 8;
export const DIAS_POR_VENCER = 7;      // si todavía no hay juntas: de hoy a un día antes de la de la próxima semana
export const DIAS_LEJOS = 35;          // una fecha a más de cinco semanas se sugiere partir en un primer paso
export const FECHAS_SIN_MOTIVO = 2;    // a la tercera fecha nueva hay que decir qué lo detiene

/** Lo que puede detener un acuerdo. `pide` es la pregunta de quién lo destraba, si hace falta. */
export const DETIENE = {
  decision: { nombre: 'Falta una decisión', con: 'Espera una decisión de {trato}', pide: '¿Quién la toma?' },
  persona: { nombre: 'Depende de alguien más', con: 'Depende de {trato}', pide: '¿De quién depende?' },
  informacion: { nombre: 'Falta un dato', con: 'Falta un dato de {trato}' },
  tiempo: { nombre: 'No dio tiempo', con: 'No dio tiempo' },
  prioridad: { nombre: 'Cambió la prioridad', con: 'Cambió la prioridad' },
};

const leFalta = (n, f) => `${n === 1 ? 'le' : 'les'} ${minuscula(f)}`, aQuien = (que, f) => que === 'informacion' || (que === 'decision' && /^Falta/.test(f));      // «a 1 le falta una decisión»
const EN_VARIOS = {
  decision: (n, f) => (/^Falta/.test(f) ? leFalta(n, f) : n === 1 ? minuscula(f) : f.replace(/^Espera/, 'esperan')), persona: (n, f) => (n === 1 ? minuscula(f) : f.replace(/^Depende/, 'dependen')),
  informacion: leFalta, tiempo: () => 'no dio tiempo', prioridad: () => 'cambió la prioridad',
};
export const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
/** «2 de sus 4 esperan una decisión de Arturo», «A 2 de sus 4 les falta un dato». */
export const deSus = (n, total, { que, frase }) => `${aQuien(que, frase) ? 'A ' : { tiempo: 'En ', prioridad: 'En ' }[que] ?? ''}${n} de sus ${total} ${EN_VARIOS[que](n, frase)}`;
/** Qué detiene a varios acuerdos, en una oración y sin cargarle a todos la razón de uno. */
export function loQueLosDetiene(acuerdos) {
  const con = acuerdos.filter((x) => x.detiene), sin = acuerdos.length - con.length; if (!con.length) return null; if (acuerdos.length === 1) return `${con[0].detiene.frase}.`;
  const g = new Map(); for (const x of con) g.set(x.detiene.frase, [...(g.get(x.detiene.frase) ?? []), x]);
  if (g.size === 1 && !sin) { const n = acuerdos.length, que = con[0].detiene.que; return `${mayuscula(`${aQuien(que, con[0].detiene.frase) ? 'a ' : { tiempo: 'para ', prioridad: 'en ' }[que] ?? ''}los ${n} ${EN_VARIOS[que](n, con[0].detiene.frase)}`)}.`; }
  const partes = [...g].sort((a, b) => b[1].length - a[1].length).map(([frase, l], i) => { const n = l.length, que = l[0].detiene.que; return `${aQuien(que, frase) ? 'a ' : { tiempo: 'para ', prioridad: 'en ' }[que] ?? ''}${n > 1 ? n : i ? 'otro' : 'uno'} ${EN_VARIOS[que](n, frase)}`; });
  if (sin) partes.push(`falta saber qué detiene ${sin === 1 ? 'al otro' : `a los otros ${sin}`}`);
  return `${mayuscula(enLista(partes))}.`;
}

// ───────────── Fechas ─────────────

// Los nombres de los días y de los meses salen de formato.js
/** «mar 22 dic». Lleva el año solo si está a más de seis meses de `hoy`. */
export const fechaCorta = (f, hoy = f) => corta(f, { anio: Math.abs(diasEntre(hoy, f)) > 180 });
/** «Martes 22 de diciembre de 2026». Con `anio: false` va sin el año. */
export const fechaLarga = (f, { anio = true } = {}) => mayuscula(larga(f, { anio }));
function exigeHoy(hoy) {
  if (!esFecha(hoy)) throw new Error(`La fecha de hoy debe venir como AAAA-MM-DD y llegó «${hoy}».`);
}

// ───────────── Palabras ─────────────

const EN_LETRA = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
export const veces = (n) => `${EN_LETRA[n] ?? n} ${n === 1 ? 'vez' : 'veces'}`;
const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const llena = (plantilla, valores) => plantilla.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? '');


// ───────────── Un acuerdo, visto en una fecha ─────────────

const ids = (v) => v.map((a) => a.id);
const parte = (que, v) => ({ que, valor: v.length, acuerdos: ids(v) });
const cifra = (...partes) => ({ valor: partes.reduce((s, p) => s + p.valor, 0), de: partes });

function contexto(datos) {
  return {
    personas: new Map((datos.personas ?? []).map((p) => [p.id, p])),
    juntas: new Map((datos.juntas ?? []).map((j) => [j.id, j])), fechas: (datos.juntas ?? []).map((j) => [j.fecha, j.serie, j.faltaron ?? [], j.cerrada !== false]),
  };
}
function vePersona(id, personas) {
  const p = personas.get(id);
  if (!p) return { id, nombre: 'Persona fuera de la lista', trato: 'Persona fuera de la lista', area: null, puesto: null };
  return { id, nombre: p.nombre, trato: trato(p), area: p.area ?? null, puesto: p.puesto ?? null };
}

/** Si un acuerdo, como está guardado, no debe salir en la junta. */
export const esReservado = (a, corte = '9999') => porDia(a.reservas).filter((x) => x.dia <= corte).pop()?.si ?? !!a.reservado;

/** La nota con la que se cumplió, como estaba en una fecha: cambiarla después no cambia las minutas de antes. */
const notaAl = (c, corte) => (c.notas ? porDia(c.notas).filter((x) => x.dia <= corte).pop()?.nota ?? null : (c.nota_dia ?? '') <= corte ? c.nota ?? null : null);

/** De lo que se dijo al darlo por cumplido, lo que hay que guardar además del día en que se anotó. Nada, si quedó ese mismo día o si nadie dijo. */
const comoQuedo = ({ quedo, a_tiempo } = {}, dia) => (esFecha(quedo) && quedo <= dia ? (quedo < dia ? { quedo } : {}) : typeof a_tiempo === 'boolean' ? { a_tiempo } : {});
/** Cuándo quedó un acuerdo cumplido, con lo que se sabe: «mié 18 mar», «a tiempo» o «después de su fecha». `f` escribe la fecha y `el` va antes de ella: «Se cumplió el mié 18 mar». */
export const cuandoQuedo = ({ cumplido: c, pospuesto, movido }, f, el = '') => (!c.quedo && typeof c.a_tiempo === 'boolean' ? (c.a_tiempo ? 'a tiempo' : pospuesto ? `después de cambiar de fecha ${veces(movido)}` : 'después de su fecha') : `${el}${f(c.quedo ?? c.dia)}`);
/** Si ya se vio pendiente después de su primera fecha: ese día se dijo o se cambió algo de él, o hubo junta y estuvo quien lo llevaba. Lo de hoy no cuenta, porque se puede estar corrigiendo. */
function seVioPendiente(a, original, hoy, juntas, llevaba) {
  const entre = (dia) => dia > original && dia < hoy, cerrado_ = (dia) => (a.reaperturas ?? []).some((x) => dia >= (x.cancelado ?? x.cumplido).dia && dia < x.dia);
  return ['avances', 'cambios', 'traspasos', 'decisiones', 'textos', 'a_medias'].some((k) => (a[k] ?? []).some((x) => entre(x.dia))) || (a.cambios ?? []).some((x) => x.dia === original) || entre(a.completado?.dia) || juntas.some(([f, , faltaron, cerro]) => cerro && entre(f) && !cerrado_(f) && !faltaron.includes(llevaba(f)));
}

/** `corte` es el último día cuyos hechos cuentan; casi siempre es hoy. Devuelve null si el acuerdo todavía no nacía. */
function ve(a, ctx, hoy, corte = hoy) {
  const junta = ctx.juntas.get(a.junta) ?? null;
  const creado = a.creado ?? junta?.fecha ?? null;
  if (creado && creado > corte) return null;

  // lo que se fue completando, cada dato con su día: en las minutas de antes todavía faltaba
  const seSupo = (dato) => (a.a_medias ?? []).find((x) => x.dato === dato)?.dia ?? (a.completado?.faltaba.includes(dato) ? a.completado.dia : null), faltabaAun = ['responsable', 'fecha'].filter((dato) => (seSupo(dato) ?? '') > corte);
  const traspasos = [];
  let lleva = a.responsable != null && a.responsable !== '' && !faltabaAun.includes('responsable') ? vePersona(a.responsable, ctx.personas) : null;
  if (lleva) for (const t of porDia(a.traspasos).filter((t) => t.dia <= corte && t.responsable !== lleva.id)) { const recibe = vePersona(t.responsable, ctx.personas); traspasos.push({ dia: t.dia, de: lleva, a: recibe }); lleva = recibe; }
  const responsable = lleva;
  const original = esFecha(a.fecha) && !faltabaAun.includes('fecha') ? a.fecha : null;
  const falta = [...(responsable ? [] : ['responsable']), ...(original ? [] : ['fecha'])];

  const movimientos = [];
  let fecha = original;
  if (original) {
    for (const c of porDia(a.cambios).filter((c) => c.dia <= corte && esFecha(c.fecha))) {
      if (c.fecha === fecha) continue;
      movimientos.push({ dia: c.dia, de: fecha, a: c.fecha });
      fecha = c.fecha;
    }
  }
  const cierre = porDia(a.reaperturas).find((x) => x.dia > corte) ?? a;      // si se volvió a abrir después, ese día todavía estaba cerrado
  const cancelado = cierre.cancelado && cierre.cancelado.dia <= corte ? { dia: cierre.cancelado.dia, motivo: cierre.cancelado.motivo ?? '' } : null;
  const cumplido = !cancelado && cierre.cumplido && cierre.cumplido.dia <= corte ? { dia: cierre.cumplido.dia, nota: notaAl(cierre.cumplido, corte), ...comoQuedo(cierre.cumplido, cierre.cumplido.dia) } : null;
  const estado = cancelado ? 'cancelado' : cumplido ? 'cumplido' : falta.length ? 'por_completar' : 'abierto';
  const atrasado = estado === 'abierto' && fecha < hoy;
  const pospuesto = movimientos.some((m) => m.a > m.de);
  // «sigue pendiente», sin más, no borra lo último que se sabía
  const avances = porDia(a.avances).filter((x) => x.dia <= corte && dice(x)).map((x) => ({ ...x, texto: tapaDecision(a, x.texto) })), ultimo = avances[avances.length - 1] ?? null;
  // lo último que se dijo de verdad: si después solo se repitió la razón, sigue valiendo
  const desde = ultimo && avances.slice(0, -1).reduceRight((d, x) => (d.sigue && x.que === ultimo.que && (x.de ?? null) === (ultimo.de ?? null) ? { dia: x.dia, sigue: true } : { ...d, sigue: false }), { dia: ultimo.dia, sigue: true }).dia, dicho = avances.findLast((x) => x.dia >= desde && x.texto);
  const completado = a.completado && a.completado.dia <= corte ? { dia: a.completado.dia, faltaba: a.completado.faltaba } : null;
  // quién lo llevaba el día de su fecha original: de esa persona es el atraso, aunque después lo tome otra
  const llevaba = (dia) => traspasos.reduce((quien, t) => (t.dia <= dia ? t.a : quien), traspasos[0]?.de ?? responsable), respondia = original && responsable && !((seSupo('responsable') ?? '') > original) ? llevaba(original) : null;
  const juntas = ctx.fechas.filter(([f, serie]) => (!junta || serie === junta.serie) && !(f <= creado));      // de lo que ya venía de antes solo se saben las que siguieron a la junta en que se anotó

  const v = {
    id: a.id, texto: porDia(a.textos).filter((t) => t.dia <= corte).pop()?.texto ?? a.texto, reservado: esReservado(a, corte), tema: a.tema ?? null, liga: a.liga ?? null, creado,
    junta: junta ? { id: junta.id, serie: junta.serie, fecha: junta.fecha } : null,
    responsable, estado, atrasado, falta,
    fecha, fecha_original: original, movido: movimientos.length, movimientos, pospuesto,
    cumplido, cancelado, completado, traspasos, respondia, a_medias: (a.a_medias ?? []).filter((x) => x.dia <= corte && falta.length),
    decisiones: porDia(a.decisiones).filter((x) => x.dia <= corte).map((x) => ({ dia: x.dia, texto: x.texto, de: x.de != null ? vePersona(x.de, ctx.personas) : null, reservado: !!x.reservado })),
    ultimo_avance: ultimo && { dia: dicho?.dia ?? ultimo.dia, texto: dicho?.texto ?? '' },
    // nadie depende de sí mismo: si lo tomó quien lo detenía, ya no está detenido
    detiene: ultimo?.que && !(ultimo.de != null && ultimo.de === responsable?.id) && (estado === 'abierto' || estado === 'por_completar') ? queLoDetiene(avances, ctx) : null,
    a_tiempo: cumplido && original ? (cumplido.quedo ?? cumplido.dia) <= original || !!cumplido.a_tiempo : null,
    // su primera fecha ya pasó, pero nadie lo ha visto pendiente desde entonces: al darlo por cumplido hay que preguntar si quedó a tiempo
    pudo_a_tiempo: !cumplido && !cancelado && !!original && original < hoy && !(creado > original) && !seVioPendiente(a, original, hoy, juntas, (dia) => llevaba(dia)?.id),
    dias_de_atraso: atrasado ? diasEntre(fecha, hoy) : 0,
    dias_desde_original: atrasado ? diasEntre(original < fecha ? original : fecha, hoy) : 0,      // si la fecha se adelantó, cuenta la que rige
    dias_para_vencer: estado === 'abierto' && !atrasado ? diasEntre(hoy, fecha) : null,
    juntas_vencido: atrasado ? new Set(juntas.filter(([f]) => f > fecha && f <= hoy && !(a.reaperturas ?? []).some((x) => f > (x.cancelado ?? x.cumplido).dia && f <= x.dia)).map(([f]) => f)).size : 0,      // a cuántas juntas ha llegado ya vencido, sin contar las de antes de su última fecha
  };
  v.detalle = detalle(v, hoy);
  v.cuenta = atrasado ? `Del ${fechaCorta(fecha, hoy)} al ${fechaCorta(hoy)} van ${dias(v.dias_de_atraso)}.${v.dias_desde_original > v.dias_de_atraso ? ` Desde la fecha original, el ${fechaCorta(original, hoy)}, van ${dias(v.dias_desde_original)}.` : ''}` : null;
  return v;
}

/** Lo último que se dijo, con la fecha desde la que está detenido por lo mismo. */
function queLoDetiene(avances, ctx) {
  const u = avances[avances.length - 1], de = u.de != null ? vePersona(u.de, ctx.personas) : null;
  let desde = u.dia;
  for (let i = avances.length - 2; i >= 0 && avances[i].que === u.que && (avances[i].de ?? null) === (u.de ?? null); i -= 1) desde = avances[i].dia;
  const texto = u.texto || avances.findLast((x) => x.dia >= desde && x.texto)?.texto || '';      // si hoy solo se escogió la razón, vale lo que ya se había dicho de ella
  return { que: u.que, de, depende_de: u.depende_de ?? null, dia: u.dia, desde, texto, frase: de ? llena(DETIENE[u.que].con, de) : DETIENE[u.que].nombre };
}

/** Si su primera fecha es de antes del día en que se anotó: ya venía pendiente, y no se sabe cuándo se acordó. */
export const vieneDeAntes = (v) => !!v.fecha_original && v.fecha_original < v.creado;
const cuando = (v, hoy) => (v.dias_para_vencer === 0 ? 'Vence hoy' : v.dias_para_vencer === 1 ? 'Vence mañana' : `Vence el ${fechaCorta(v.fecha, hoy)}`);

function detalle(v, hoy) {
  const f = (x) => fechaCorta(x, hoy);
  const seMovio = v.movido ? `Era para el ${f(v.fecha_original)} y ya cambió de fecha ${veces(v.movido)}.` : '';
  if (v.estado === 'cancelado') return `Ya no va, desde el ${f(v.cancelado.dia)}. ${v.cancelado.motivo ? conPunto(v.cancelado.motivo) : 'Falta el motivo.'}`;
  if (v.estado === 'cumplido') {
    const { dia, quedo = dia, a_tiempo } = v.cumplido, el = `Se cumplió el ${f(quedo)}`, seMovio_ = `después de cambiar de fecha ${veces(v.movido)}`;
    if (!v.fecha) return `${el}. Nunca tuvo fecha.`;
    if (typeof a_tiempo === 'boolean') return `Se cumplió ${v.a_tiempo ? 'a tiempo' : v.pospuesto ? seMovio_ : 'después de su fecha'}. Se anotó el ${f(dia)}.`;
    return v.a_tiempo ? `${el}, a tiempo.` : v.pospuesto ? `${el}, ${seMovio_}.` : `${el}, ${dias(diasEntre(v.fecha, quedo))} después de su fecha.`;
  }
  if (v.estado === 'por_completar') return v.falta.length === 2 ? 'Sin responsable ni fecha.' : v.falta[0] === 'fecha' ? 'Falta la fecha.' : `Sin responsable. ${v.fecha < hoy ? 'Era' : 'Es'} para el ${f(v.fecha)}.`;
  if (v.atrasado) {
    const hace = v.dias_de_atraso === 1 ? 'ayer' : `hace ${dias(v.dias_de_atraso)}`;
    return v.movido ? `${seMovio} La última fecha fue el ${f(v.fecha)}, ${hace}.` : v.dias_de_atraso === 1 ? 'Era para ayer.' : `Era para el ${f(v.fecha)}, ${hace}.`;
  }
  return `${cuando(v, hoy)}.${seMovio ? ` ${seMovio}` : ''}`;
}

const porDia = (lista) => [...(lista ?? [])].sort((x, y) => (x.dia < y.dia ? -1 : x.dia > y.dia ? 1 : 0));
const compara = (...llaves) => (a, b) => {
  for (const k of llaves) {
    const x = k(a), y = k(b);
    if (x === y) continue;
    if (x == null) return 1;
    if (y == null) return -1;
    return x < y ? -1 : 1;
  }
  return 0;
};
const porAntiguedad = compara((v) => v.fecha_original, (v) => v.creado, (v) => v.fecha);      // del más viejo al más nuevo
const porVencer = compara((v) => v.fecha, (v) => v.fecha_original);
const recientes = (campo) => (a, b) => (a[campo].dia === b[campo].dia ? 0 : a[campo].dia < b[campo].dia ? 1 : -1);
const alfabetico = (a, b) => a.nombre.localeCompare(b.nombre, 'es');

const deLaSerie = (datos, serie) => (datos.juntas ?? []).filter((j) => !serie || j.serie === serie).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

/** Todos los acuerdos como se ven en `hoy`. Filtros opcionales: serie, corte. */
export function acuerdosAl(datos, hoy, { serie = null, corte = hoy } = {}) {
  exigeHoy(hoy);
  const ctx = contexto(datos);
  const todos = (datos.acuerdos ?? []).map((a) => ve(a, ctx, hoy, corte)).filter(Boolean), cerro = new Map(todos.map((v) => [v.id, (v.cumplido ?? v.cancelado)?.dia]));
  for (const v of todos) if (cerro.get(v.detiene?.depende_de) >= v.detiene?.dia) v.detiene = null;      // ya se cerró el acuerdo del que dependía
  // si lo que necesita va a estar listo después de su propia fecha, no se va a cumplir: conviene saberlo desde hoy
  const vivos = new Map(todos.filter((v) => v.estado === 'abierto').map((v) => [v.id, v]));
  for (const v of todos) { const b = !v.cumplido && !v.cancelado && vivos.get(v.detiene?.depende_de); v.necesita = b && (!b.reservado || v.reservado) ? { id: b.id, texto: b.texto, responsable: b.responsable, fecha: b.fecha, choca: v.fecha && b.fecha > v.fecha ? llegaTarde(v, b, hoy) : null } : null; }
  return todos.filter((v) => !serie || v.junta?.serie === serie);
}

const llegaTarde = (v, b, hoy) => `Lo ${b.responsable ? `de ${b.responsable.trato}` : 'que necesita'} es para el ${fechaCorta(b.fecha, hoy)}, ${dias(diasEntre(v.fecha, b.fecha))} después de la fecha de este acuerdo. ¿Qué pueden avanzar mientras tanto?`;

/** Una lista de acuerdos, junta por persona, en el orden en que salen. */
export const agrupaPorResponsable = (lista) => {
  const grupos = new Map();
  for (const v of lista) { const k = v.responsable?.id ?? null; grupos.set(k, [...(grupos.get(k) ?? []), v]); }
  return [...grupos.values()].map((g) => ({ responsable: g[0].responsable, total: g.length, acuerdos: g }));
};

/** Qué decir cuando no hay ningún acuerdo. `va` es la pantalla a la que lleva su botón: sin gente, lo primero es Personas. */
function vacio(datos, hoy, serie) {
  const juntas = deLaSerie(datos, serie).filter((j) => j.fecha <= hoy);
  const hay = acuerdosAl(datos, hoy, { serie }).length > 0;
  if (hay) return null;
  return juntas.length ? { clave: 'sin_acuerdos', va: 'nueva', ...PLANTILLAS.vacios.sin_acuerdos } : !(datos.personas ?? []).length ? { clave: 'sin_nadie', va: 'personas', ...PLANTILLAS.vacios.sin_nadie } : { clave: 'sin_juntas', va: 'nueva', ...PLANTILLAS.vacios.sin_juntas };
}

/**
 * La junta anterior, la de hoy si la hay, y la que sigue. Si los datos dicen cada cuándo es (`ritmo: { semanas: 1, dia: 4 }`, donde 0 es domingo),
 * sale de ahí, aunque una junta se haya saltado o recorrido; si no, de las últimas dos. Una junta registrada con fecha futura manda sobre todo.
 * `toca_hoy` dice que hoy es día de junta y nadie la ha empezado. Lo que está en `sin_junta`, las fechas en que la persona dijo que no hubo, no toca ni falta por registrar.
 */
export function calendario(datos, hoy, { serie = null } = {}) {
  exigeHoy(hoy);
  const juntas = deLaSerie(datos, serie);
  const pasadas = juntas.filter((j) => j.fecha < hoy);
  const deHoy = juntas.find((j) => j.fecha === hoy) ?? null;
  const futura = juntas.find((j) => j.fecha > hoy);
  const anterior = pasadas[pasadas.length - 1] ?? null;
  const hasta = deHoy ? [...pasadas, deHoy] : pasadas;
  const fechas = [...new Set(hasta.map((j) => j.fecha))];
  const dicho = datos.ritmo && datos.ritmo.semanas >= 1 && (!serie || !datos.ritmo.serie || datos.ritmo.serie === serie) ? datos.ritmo : null;
  const ritmo = dicho ? dicho.semanas * 7 : fechas.length > 1 ? diasEntre(fechas[fechas.length - 2], fechas[fechas.length - 1]) : 7;
  // el día de la semana que toca más cerca de la última junta: si el jueves se pasó al viernes, la siguiente vuelve a ser jueves
  const ultima = fechas.length ? fechas[fechas.length - 1] : null, desde = ultima && dicho?.dia != null ? sumaDias(ultima, ((dicho.dia - diaSemana(ultima) + 10) % 7) - 3) : ultima;
  const noHubo = new Set(datos.sin_junta ?? []);
  // la última junta que tocaba y nadie registró, para poder ponerse al corriente
  let perdida = ultima ? sumaDias(desde, ritmo * Math.floor((diasEntre(desde, hoy) - 1) / ritmo)) : null;
  while (perdida > ultima && noHubo.has(perdida)) perdida = sumaDias(perdida, -ritmo);
  let proxima = futura?.fecha ?? null;
  if (!proxima && ultima) {
    proxima = sumaDias(desde, ritmo);
    while (proxima <= hoy || noHubo.has(proxima)) proxima = sumaDias(proxima, ritmo);
  }
  const toca_hoy = !deHoy && !noHubo.has(hoy) && !!ultima && ultima < hoy && diasEntre(desde, hoy) > 0 && diasEntre(desde, hoy) % ritmo === 0 && !(futura && diasEntre(hoy, futura.fecha) < ritmo);      // si ya se registró para mañana, hoy no toca
  return { hay_junta_hoy: !!deHoy, junta: deHoy, anterior, proxima, ritmo_en_dias: ritmo, toca_hoy, sin_registro: perdida && perdida > ultima ? perdida : null };
}
/** Hasta cuándo se revisa: lo que vence antes de la próxima junta. */
function diasPorVencer(datos, hoy, serie) {
  const { proxima } = calendario(datos, hoy, { serie }); return proxima ? diasEntre(hoy, proxima) : DIAS_POR_VENCER;
}

// ───────────── Pantalla 1: Junta de hoy ─────────────

/** Las cifras del encabezado, de Hoy, de Personas y de los recordatorios son la misma cuenta. Esas pantallas se proyectan: lo reservado no entra, y solo se dice aparte cuántos son. */
export function juntaDeHoy(datos, hoy, { serie = null, dias_por_vencer = diasPorVencer(datos, hoy, serie) } = {}) {
  const cal = calendario(datos, hoy, { serie });
  const losQueHay = acuerdosAl(datos, hoy, { serie }), todos = losQueHay.filter((v) => !v.reservado), ocultos = losQueHay.filter((v) => v.reservado), reservados = ocultos.filter((v) => v.estado === 'abierto' || v.estado === 'por_completar').length;
  const abiertos = todos.filter((v) => v.estado === 'abierto');
  const atrasados = abiertos.filter((v) => v.atrasado).sort(porAntiguedad);
  const enTiempo = abiertos.filter((v) => !v.atrasado).sort(porVencer);
  const vencen = enTiempo.filter((v) => v.dias_para_vencer < dias_por_vencer);
  const despues = enTiempo.filter((v) => v.dias_para_vencer >= dias_por_vencer);
  const cumplidosTodos = todos.filter((v) => v.estado === 'cumplido');
  const cumplidos = cumplidosTodos.filter((v) => !cal.anterior || v.cumplido.dia > cal.anterior.fecha).sort(recientes('cumplido'));
  const cancelados = todos.filter((v) => v.estado === 'cancelado');
  const incompletos = todos.filter((v) => v.estado === 'por_completar').sort(porAntiguedad);
  const viejo = atrasados[0] ?? null;
  const ultimo = sumaDias(hoy, dias_por_vencer - 1);
  const T = PLANTILLAS.vacios, vencen_en = dias_por_vencer === 7 ? 'Vencen esta semana' : 'Vencen antes de la próxima junta';

  const grupos = [
    { clave: 'atrasados', titulo: 'Atrasados', total: atrasados.length, por_responsable: agrupaPorResponsable(atrasados), acuerdos: atrasados, vacio: T.sin_atrasados },
    { clave: 'vencen', titulo: vencen_en, nota: `De hoy al ${fechaCorta(ultimo, hoy)}`, total: vencen.length, acuerdos: vencen, vacio: T.sin_vencen },
    { clave: 'cumplidos', titulo: cal.anterior ? 'Cumplidos desde la junta anterior' : 'Cumplidos', nota: cal.anterior ? `La junta anterior fue el ${fechaCorta(cal.anterior.fecha, hoy)}` : null, total: cumplidos.length, acuerdos: cumplidos, vacio: T.sin_cumplidos },
  ];
  if (incompletos.length) grupos.push({ clave: 'por_completar', titulo: 'Por completar', total: incompletos.length, acuerdos: incompletos, vacio: null });

  return {
    hoy, vacio: vacio(datos, hoy, serie),
    hay_junta_hoy: cal.hay_junta_hoy, toca_hoy: cal.toca_hoy, sin_registro: cal.sin_registro, junta_anterior: cal.anterior && { id: cal.anterior.id, serie: cal.anterior.serie, fecha: cal.anterior.fecha }, proxima_junta: cal.proxima,
    frase: fraseDeApertura(abiertos.length, atrasados.length, incompletos.length, losQueHay.length), reservados,
    mas_viejo: viejo && { acuerdo: viejo, frase: `El más viejo: «${viejo.texto}» ${viejo.detalle}` },
    cifras: {
      sin_cumplir: cifra(parte('Atrasados', atrasados), parte(vencen_en, vencen), parte('Vencen después', despues)),
      atrasados: { valor: atrasados.length, de: agrupaPorResponsable(atrasados).map((g) => parte(g.responsable.nombre, g.acuerdos)) },
      registrados: cifra(parte('Sin cumplir', abiertos), parte('Cumplidos', cumplidosTodos), parte('Ya no van', cancelados), parte('Por completar', incompletos), ...(ocultos.length ? [parte('Reservados', ocultos)] : [])),
    },
    grupos, esperan_decision: esperanDecision([...abiertos, ...incompletos]),
    despues: { titulo: 'Vencen después', total: despues.length, acuerdos: despues },
  };
}

/** Lo que espera una decisión, junto por la persona que la toma y con lo que más lleva esperando primero. Lo reservado no sale: esa pantalla se proyecta. */
function esperanDecision(vivos) {
  const esperan = vivos.filter((v) => !v.reservado && v.detiene?.que === 'decision').sort(compara((v) => v.detiene.desde, (v) => v.fecha_original));
  const grupos = new Map();
  for (const v of esperan) { const k = v.detiene.de?.id ?? null; grupos.set(k, [...(grupos.get(k) ?? []), v]); }
  return { total: esperan.length, por_persona: [...grupos.values()].map((g) => ({ de: g[0].detiene.de, total: g.length, acuerdos: g })).sort((a, b) => !a.de - !b.de || b.total - a.total) };
}

// ───────────── El repaso: lo pendiente, uno por uno ─────────────

const RESPUESTAS = {
  cumplido: ['se cumplió', 'se cumplieron'], decidido: ['ya se decidió', 'ya se decidieron'], fecha: ['cambió de fecha', 'cambiaron de fecha'], completado: ['se completó', 'se completaron'], a_medias: ['se completó a medias', 'se completaron a medias'],
  sigue: ['sigue pendiente', 'siguen pendientes'], cancelado: ['ya no va', 'ya no van'], traspaso: ['pasó a otra persona', 'pasaron a otra persona'],
};
/** Qué se contestó de un acuerdo en `hoy`, o null si nadie lo ha tocado. */
function respuestaDe(a, hoy) {
  const hubo = (lista) => (lista ?? []).some((x) => x.dia === hoy);
  return a.cumplido?.dia === hoy ? 'cumplido' : a.cancelado?.dia === hoy ? 'cancelado' : hubo(a.decisiones) ? 'decidido' : hubo(a.traspasos) ? 'traspaso' : hubo(a.cambios) ? 'fecha' : a.completado?.dia === hoy ? 'completado' : hubo(a.a_medias) ? 'a_medias' : hubo(a.avances) ? 'sigue' : null;
}
/**
 * Lo que la junta tiene que revisar hoy: lo atrasado, lo que vence antes de la próxima, lo que espera una decisión y lo que quedó incompleto.
 * Va persona por persona, para que cada quien hable una sola vez: primero quien trae más atrasados; en empate, quien trae más por repasar, y después quien trae el más viejo.
 * De cada persona, primero lo atrasado, de la fecha original más vieja a la más nueva, y luego lo que vence antes.
 * Es la foto de como abrió el día, así que lo que ya se contestó se queda en la lista con su respuesta. Lo que se volvió a abrir hoy también se repasa.
 */
export function repaso(datos, hoy, { serie = null, dias_por_vencer = diasPorVencer(datos, hoy, serie) } = {}) {
  const alAbrir = { ...datos, acuerdos: (datos.acuerdos ?? []).map((a) => ((a.reaperturas ?? []).some((x) => x.dia === hoy) ? { ...a, cumplido: null, cancelado: null, reaperturas: a.reaperturas.filter((x) => x.dia !== hoy) } : a)) };
  const ahora = new Map(acuerdosAl(datos, hoy, { serie }).map((v) => [v.id, v])), vivos = acuerdosAl(alAbrir, hoy, { serie, corte: sumaDias(hoy, -1) }).filter((v) => v.estado === 'abierto' || v.estado === 'por_completar');
  const abrio = vivos.filter((v) => !ahora.get(v.id).reservado);      // el repaso se proyecta: lo que se reserva hoy sale desde hoy
  const toca = (v) => v.atrasado || v.estado === 'por_completar' || v.dias_para_vencer < dias_por_vencer || v.detiene?.que === 'decision';
  const orden = compara((v) => (v.atrasado ? 0 : 1), (v) => (v.atrasado ? v.fecha_original : v.fecha), (v) => v.creado);
  const grupos = agrupaPorResponsable(abrio.filter(toca).sort(orden));
  const tarde = (g) => g.acuerdos.filter((v) => v.atrasado).length;
  const viejo = (g) => g.acuerdos.filter((v) => v.atrasado).map((v) => v.fecha_original).sort()[0] ?? '9999';
  grupos.sort((a, b) => !a.responsable - !b.responsable || tarde(b) - tarde(a) || b.total - a.total || (viejo(a) < viejo(b) ? -1 : viejo(a) > viejo(b) ? 1 : 0) || (a.responsable ? alfabetico(a.responsable, b.responsable) : 0));
  const crudos = new Map((datos.acuerdos ?? []).map((a) => [a.id, a]));
  const lista = grupos.flatMap((g) => g.acuerdos).map((v) => ({ acuerdo: v, ahora: ahora.get(v.id), respuesta: respuestaDe(crudos.get(v.id), hoy) }));
  // lo que falta, en el orden en que toca: primero lo de quienes vinieron, luego lo que se dejó para platicarlo al final y después lo de quien no vino
  const laJunta = deLaSerie(datos, serie).findLast((j) => j.fecha === hoy), falto = new Set(laJunta?.faltaron ?? []), alFinal = new Set(laJunta?.al_final ?? []), sinVer = lista.filter((x) => !x.respuesta), ausente = (x) => falto.has((x.ahora ?? x.acuerdo).responsable?.id);
  const quedan = { ahora: ids(sinVer.filter((x) => !ausente(x) && !alFinal.has(x.acuerdo.id)).map((x) => x.acuerdo)), al_final: ids(sinVer.filter((x) => !ausente(x) && alFinal.has(x.acuerdo.id)).map((x) => x.acuerdo)), no_vinieron: ids(sinVer.filter(ausente).map((x) => x.acuerdo)) };
  const vistos = lista.filter((x) => x.respuesta).length, total = lista.length;
  const resumen = Object.keys(RESPUESTAS).map((clave) => { const v = lista.filter((x) => x.respuesta === clave).map((x) => x.ahora); return { clave, valor: v.length, acuerdos: ids(v), texto: `${v.length} ${RESPUESTAS[clave][v.length === 1 ? 0 : 1]}` }; }).filter((x) => x.valor);
  const van = !total ? 'No hay nada que repasar hoy.' : !vistos ? `Hay ${total} por repasar.` : vistos < total ? `${vistos === 1 ? 'Va' : 'Van'} ${vistos} de ${total}.` : total === 1 ? 'Ya se repasó el único que había.' : `Ya se repasaron los ${total}.`;
  return {
    hoy, por_persona: grupos, lista, total, vistos, cuenta: cifra(...partesDelRepaso(lista.map((x) => x.acuerdo), dias_por_vencer)), faltan: total - vistos, quedan, siguiente: [...quedan.ahora, ...quedan.al_final, ...quedan.no_vinieron][0] ?? null, despues: abrio.length - total, reservados: vivos.length - abrio.length,
    resumen, frase: resumen.length ? `${van} ${enLista(resumen.map((x) => x.texto))}.` : van,
  };
}

const partesDelRepaso = (lista, dias_por_vencer) => {
  const vence = (v) => v.estado === 'abierto' && !v.atrasado && v.dias_para_vencer < dias_por_vencer, partes = [
    parte('Atrasados', lista.filter((v) => v.atrasado)), parte('Vencen antes de la próxima junta', lista.filter(vence)),
    parte('Vencen después, pero esperan una decisión', lista.filter((v) => v.estado === 'abierto' && !v.atrasado && !vence(v))), parte('Les falta responsable o fecha', lista.filter((v) => v.estado === 'por_completar'))];
  return partes.filter((p, i) => i < 2 || p.valor);
};

/** El orden del día, para mandarlo antes de la junta. Cabe en un mensaje de WhatsApp: si no entran todos, dice cuántos faltan. */
export function ordenDelDia(datos, hoy, { serie = null, letras = 1500 } = {}) {
  // si se manda antes, lleva lo que se va a repasar ese día: lo que vence hasta la junta que sigue a esa
  const cal = calendario(datos, hoy, { serie }), antes = !cal.hay_junta_hoy && !cal.toca_hoy && !!cal.proxima, dia = antes ? cal.proxima : hoy;
  const r = repaso(datos, hoy, { serie, ...(antes ? { dias_por_vencer: diasEntre(hoy, cal.proxima) + cal.ritmo_en_dias } : {}) }), j = juntaDeHoy(datos, hoy, { serie }), P = PLANTILLAS.orden_del_dia, f = (x) => fechaCorta(x, hoy);
  const pendientes = r.lista.filter((x) => !x.respuesta).map((x) => x.acuerdo), tarde = pendientes.filter((v) => v.atrasado).length, cumplidos = j.grupos.find((g) => g.clave === 'cumplidos').total;
  const frase = !pendientes.length ? r.frase : `${pendientes.length === 1 ? 'Hay 1 acuerdo' : `Hay ${pendientes.length} acuerdos`} por repasar${yAtrasados(tarde, pendientes.length)}.`;
  const decide = j.esperan_decision.por_persona.filter((g) => g.de).map((g) => llena(g.total === 1 ? P.decision : P.decisiones, { total: g.total, trato: g.de.trato }));
  const arma = (n) => {
    const grupos = agrupaPorResponsable(pendientes.slice(0, n)).map((g) => [`${g.responsable?.trato ?? P.sin_responsable}:`, ...g.acuerdos.map((v) => llena(v.fecha ? P.renglon : P.renglon_sin_fecha, { texto: String(v.texto).replace(/\.$/, ''), fecha: v.fecha && f(v.fecha) }))].join('\n'));
    return [llena(P.titulo, { serie: j.junta_anterior?.serie ?? P.la_junta, fecha: f(dia) }), [frase, cumplidos && llena(cumplidos === 1 ? P.cumplido : P.cumplidos, { total: cumplidos }), ...decide].filter(Boolean).join(' '), ...grupos, n < pendientes.length && llena(P.faltan, { total: pendientes.length - n })].filter(Boolean).join('\n\n');
  };
  let n = pendientes.length; while (n > 0 && arma(n).length > letras) n -= 1;
  return { titulo: j.junta_anterior?.serie ?? P.la_junta, frase, texto: arma(n), pendientes, caben: n };
}

/** Los que hoy son reservados. Se quitan también de las semanas de antes, para que la cuenta de hoy no dé un salto. */
const reservadosHoy = (datos, hoy) => new Set((datos.acuerdos ?? []).filter((a) => esReservado(a, hoy)).map((a) => a.id));
/** Cuántos había sin cumplir y atrasados al abrir cada una de las últimas semanas, de la más vieja a hoy. */
export function atrasadosPorSemana(datos, hoy, { serie = null, semanas = SEMANAS_DE_HISTORIA } = {}) {
  const ocultos = reservadosHoy(datos, hoy);
  return Array.from({ length: semanas }, (_, i) => sumaDias(hoy, -7 * (semanas - 1 - i))).map((dia) => {
    const abiertos = acuerdosAl(datos, dia, { serie, corte: dia === hoy ? hoy : sumaDias(dia, -1) }).filter((v) => v.estado === 'abierto' && !ocultos.has(v.id));
    return { dia, abiertos: abiertos.length, atrasados: abiertos.filter((v) => v.atrasado).length };
  });
}

/** Los abiertos según la semana en que vencen. La semana empieza hoy, el día de la junta. Lo muy viejo y lo muy lejano van juntos en las orillas. Lo reservado no sale, porque esa pantalla se proyecta. */
export function porSemana(datos, hoy, { serie = null, atras = 3, adelante = 4 } = {}) {
  const abiertos = acuerdosAl(datos, hoy, { serie }).filter((v) => v.estado === 'abierto' && !v.reservado).sort(porVencer);
  const cual = (v) => Math.floor(diasEntre(hoy, v.fecha) / 7);
  const semanas = Array.from({ length: atras + adelante }, (_, i) => i - atras);
  return [
    { clave: 'antes', desde: null, hasta: sumaDias(hoy, -7 * atras - 1), acuerdos: abiertos.filter((v) => cual(v) < -atras) },
    ...semanas.map((s) => ({ clave: `s${s}`, desde: sumaDias(hoy, 7 * s), hasta: sumaDias(hoy, 7 * s + 6), acuerdos: abiertos.filter((v) => cual(v) === s) })),
    { clave: 'despues', desde: sumaDias(hoy, 7 * adelante), hasta: null, acuerdos: abiertos.filter((v) => cual(v) >= adelante) },
  ];
}

/** Cómo sigue «Hay 3 acuerdos»: « y está atrasado» si es el único, « y todos están atrasados», « y 2 están atrasados». Vacío si no hay ninguno. */
export const yAtrasados = (tarde, de) => (!tarde ? '' : tarde === de ? (de === 1 ? ' y está atrasado' : ' y todos están atrasados') : ` y ${tarde} ${tarde === 1 ? 'está atrasado' : 'están atrasados'}`);
/** «Aparte hay 2 reservados.», para decirlo junto a una cuenta que no los trae. Vacío si no hay. */
export const aparteReservados = (n) => (n ? `Aparte hay ${plural(n, 'reservado', 'reservados')}.` : '');
function fraseDeApertura(abiertos, atrasados, incompletos, total) {
  if (!total) return null;
  let f;
  if (!abiertos && incompletos) return `Hay ${plural(incompletos, 'acuerdo', 'acuerdos')} por completar: ${incompletos === 1 ? 'le' : 'les'} falta responsable o fecha.`;
  if (!abiertos) f = 'No queda ningún acuerdo sin cumplir.';
  else if (!atrasados) f = abiertos === 1 ? 'Queda 1 acuerdo sin cumplir y va en tiempo.' : `Quedan ${abiertos} acuerdos sin cumplir y ninguno está atrasado.`;
  else if (abiertos === 1) f = 'Queda 1 acuerdo sin cumplir y está atrasado.';
  else if (abiertos === atrasados) f = `Quedan ${abiertos} acuerdos sin cumplir y todos están atrasados.`;
  else f = `Quedan ${abiertos} acuerdos sin cumplir y ${atrasados} ${atrasados === 1 ? 'está atrasado' : 'están atrasados'}.`;
  return incompletos ? `${f} A ${incompletos === 1 ? 'otro le' : `otros ${incompletos} les`} falta responsable o fecha.` : f;
}

// ───────────── Pantalla 3: Acuerdos, todos por estado ─────────────

export function acuerdosPorEstado(datos, hoy, { serie = null, responsable = null, tema = null, busca = '', con_reservados = false } = {}) {
  const todos = acuerdosAl(datos, hoy, { serie });
  const palabras = sinAcentos(busca).split(/\s+/).filter(Boolean);
  const pasa = (v) => (responsable == null || v.responsable?.id === responsable) && (!tema || v.tema === tema)
    && (!palabras.length || !v.reservado || con_reservados)      // la búsqueda no debe delatar que existe
    && palabras.every((p) => sinAcentos(`${v.texto} ${v.responsable?.nombre ?? ''} ${v.tema ?? ''}`).includes(p));
  const lista = todos.filter(pasa);
  const de = (f, orden) => lista.filter(f).sort(orden);
  const grupos = [
    { clave: 'atrasados', titulo: 'Atrasados', acuerdos: de((v) => v.atrasado, porVencer) },      // como se lee en la lista: del más atrasado al menos atrasado
    { clave: 'en_tiempo', titulo: 'Pendientes en tiempo', acuerdos: de((v) => v.estado === 'abierto' && !v.atrasado, porVencer) },
    { clave: 'por_completar', titulo: 'Por completar', acuerdos: de((v) => v.estado === 'por_completar', porAntiguedad) },
    { clave: 'cumplidos', titulo: 'Cumplidos', acuerdos: de((v) => v.estado === 'cumplido', recientes('cumplido')) },
    { clave: 'cancelados', titulo: 'Ya no van', acuerdos: de((v) => v.estado === 'cancelado', recientes('cancelado')) },
  ].map((g) => ({ clave: g.clave, titulo: g.titulo, total: g.acuerdos.length, acuerdos: g.acuerdos }));
  const responsables = new Map(todos.filter((v) => v.responsable).map((v) => [v.responsable.id, v.responsable]));
  return {
    hoy, vacio: vacio(datos, hoy, serie),
    sin_resultados: todos.length && !lista.length ? PLANTILLAS.vacios.sin_resultados : null,
    total: { valor: lista.length, de: grupos.map((g) => parte(g.titulo, g.acuerdos)) },
    grupos,
    filtros: { responsables: [...responsables.values()].sort(alfabetico), temas: [...new Set(todos.map((v) => v.tema).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')) },
  };
}

/** Lo reservado no se asoma en la ficha de otro ni en lo que cambió: se sabe que existe, no qué dice. */
const sinReservado = (x) => (x?.reservado ? { ...x, texto: 'Un acuerdo reservado.', detalle: '', cuenta: null, responsable: null, detiene: null, ultimo_avance: null, decisiones: [], cumplido: x.cumplido && { ...x.cumplido, nota: null }, cancelado: x.cancelado && { ...x.cancelado, motivo: '' } } : x);
export const YA_SE_DECIDIO = 'Ya se decidió.';
/** Lo que se dijo de un acuerdo, sin las palabras de una decisión que se reservó: esa solo dice que ya se tomó. */
export const tapaDecision = (a, texto) => ((a.decisiones ?? []).some((x) => x.reservado && String(texto ?? '').includes(`«${String(x.texto).replace(/\.$/, '')}»`)) ? YA_SE_DECIDIO : texto);
const diceDecision = (texto, quien) => `${quien ? `${quien} decidió` : 'Se decidió'}: «${String(texto).replace(/\.$/, '')}».`;

/** Un acuerdo con su historia completa, en orden. Null si no existe. */
export function fichaDeAcuerdo(datos, id, hoy) {
  const v = acuerdosAl(datos, hoy).find((x) => x.id === id);
  if (!v) return null;
  const f = (x) => fechaCorta(x, hoy);
  const historia = [];
  const a = datos.acuerdos.find((x) => x.id === id), completado = a.completado && a.completado.dia <= hoy ? a.completado : null;
  const sin = (dato) => (completado ? completado.faltaba : [...v.falta, ...v.a_medias.map((x) => x.dato)]).includes(dato);      // lo que le faltaba al nacer
  const nacio = sin('responsable') && sin('fecha') ? ', sin responsable ni fecha' : `${sin('fecha') ? ', sin fecha' : `, para el ${f(v.fecha_original)}`}${sin('responsable') ? ', sin responsable' : ''}`;
  if (v.creado) historia.push({ dia: v.creado, clave: 'nace', texto: vieneDeAntes(v) && !sin('fecha') ? `Ya venía de antes. Era para el ${f(v.fecha_original)}${sin('responsable') ? ' y no tenía responsable' : ''}.` : `Se acordó${v.junta ? ' en la junta' : ''}${nacio}.` });
  v.a_medias.forEach((x) => historia.push({ dia: x.dia, clave: 'completo', texto: x.dato === 'responsable' ? `Ya lo lleva ${v.responsable.nombre}. Falta la fecha.` : `Ya tiene fecha: el ${f(v.fecha_original)}. Falta responsable.` }));
  if (completado) historia.push({ dia: completado.dia, clave: 'completo', texto: `Se completó: queda ${[sin('responsable') && `a cargo de ${v.responsable.nombre}`, sin('fecha') && `para el ${f(v.fecha_original)}`].filter(Boolean).join(', ')}.` });
  const razon = (x) => { const de = x.de != null && DETIENE[x.que].con !== DETIENE[x.que].nombre ? vePersona(x.de, contexto(datos).personas) : null; return de ? llena(DETIENE[x.que].con, de) : DETIENE[x.que].nombre; };
  const dichos = porDia(a.avances).filter((x) => x.dia <= hoy).map((x) => ({ ...x, texto: x.texto || (DETIENE[x.que] ? `Sigue pendiente. ${razon(x)}.` : 'Sigue pendiente.') })), decidido = porDia(a.decisiones).filter((x) => x.dia <= hoy), repite = (x) => decidido.some((y) => y.dia === x.dia && (x.texto === YA_SE_DECIDIO || x.texto.includes(`«${y.texto.replace(/\.$/, '')}»`)));      // una decisión tiene su propio renglón
  const dicho = (dia) => { const x = dichos.filter((y) => y.dia === dia && !repite(y)).map((y) => conPunto(y.texto)); return x.length ? ` ${x.join(' ')}` : ''; };
  v.movimientos.forEach((m, i) => historia.push({ dia: m.dia, clave: 'cambio', texto: `La fecha pasó del ${f(m.de)} al ${f(m.a)}.${i ? ` Con esta van ${veces(i + 1)}.` : ''}${dicho(m.dia)}` }));
  v.traspasos.forEach((t) => historia.push({ dia: t.dia, clave: 'traspaso', texto: `Pasó de ${t.de.nombre} a ${t.a.nombre}.${v.movimientos.some((m) => m.dia === t.dia) ? '' : dicho(t.dia)}` }));
  porDia(a.textos).filter((t) => t.dia <= hoy).forEach((t, i, l) => historia.push({ dia: t.dia, clave: 'texto', texto: `Se cambió la redacción. Antes decía: «${i ? l[i - 1].texto : a.texto}»` }));
  // lo que se dijo el mismo día que se movió la fecha o pasó a otra persona ya va en ese renglón
  decidido.forEach((x) => { const de = x.de != null ? vePersona(x.de, contexto(datos).personas) : null; historia.push({ dia: x.dia, clave: 'decision', reservado: !!x.reservado, texto: diceDecision(x.texto, de?.trato) }); });
  dichos.filter((x) => !repite(x) && !historia.some((h) => h.dia === x.dia && (h.clave === 'cambio' || h.clave === 'traspaso'))).forEach((x) => historia.push({ dia: x.dia, clave: 'avance', texto: conPunto(x.texto) }));
  const cerro = ({ cumplido, cancelado }) => (cancelado ? { dia: cancelado.dia, clave: 'cancelado', texto: `Ya no va. ${cancelado.motivo ? conPunto(cancelado.motivo) : 'Falta el motivo.'}` } : { dia: cumplido.dia, clave: 'cumplido', texto: `Se cumplió${cumplido.quedo || typeof cumplido.a_tiempo === 'boolean' ? ` ${cuandoQuedo({ cumplido }, f, 'el ')}` : ''}.${cumplido.nota ? ` ${conPunto(cumplido.nota)}` : ''}` });
  porDia(a.reaperturas).filter((x) => x.dia <= hoy).forEach((x) => historia.push(cerro(x), { dia: x.dia, clave: 'reabre', texto: 'Se volvió a abrir.' }));
  if (v.cumplido || v.cancelado) historia.push(cerro(v));
  const orden = { nace: 0, completo: 1, texto: 2, decision: 2, cambio: 3, traspaso: 4, avance: 5, cumplido: 6, cancelado: 6, reabre: 7 };
  historia.sort(compara((h) => h.dia, (h) => orden[h.clave]));
  const todos = acuerdosAl(datos, hoy), ve_ = (x) => (v.reservado ? x : sinReservado(x));
  return { ...v, depende_de: ve_(todos.find((x) => x.id === v.detiene?.depende_de) ?? null), dependen: todos.filter((x) => x.detiene?.depende_de === id).map(ve_), historia: historia.map((h) => ({ ...h, fecha: f(h.dia) })) };
}

// ───────────── Pantalla 4: Por persona ─────────────
// Abiertos y atrasados son todos los de hoy. Lo que se mide en ocho semanas es el cumplimiento.
// «Le vencieron»: los que tenían su fecha original dentro de esas semanas, antes de hoy. Se usa siempre la original, la que se
// acordó primero, para que mover la fecha o pasárselo a otra persona no cambie la cuenta de nadie: el atraso es de quien lo
// llevaba ese día. Lo cancelado no cuenta, porque si contara nadie cancelaría lo que ya no va; lo que se canceló ya vencido se dice aparte.
// Lo reservado no entra en ninguna: esta pantalla se proyecta, y con uno de más se adivina que alguien trae algo reservado.

function cumplimiento(lista, desde, hoy) {
  const enVentana = (v) => v.fecha_original >= desde && v.fecha_original < hoy;
  const conFecha = lista.filter((v) => v.fecha_original && (v.estado === 'abierto' || v.estado === 'cumplido')), vencieron = conFecha.filter(enVentana).sort(porAntiguedad);
  const aTiempo = vencieron.filter((v) => v.a_tiempo), cumplidos = vencieron.filter((v) => v.cumplido && !v.a_tiempo);
  const semanas = Math.round(diasEntre(desde, hoy) / 7);
  return {
    a_tiempo: aTiempo.length, vencieron: vencieron.length,
    frase: vencieron.length ? `cumplió ${aTiempo.length} de ${vencieron.length} a tiempo` : 'todavía no le vence ninguno',
    de: [
      parte('A tiempo', aTiempo),
      parte('Cumplidos tarde', cumplidos.filter((v) => !v.pospuesto)),
      parte('Cumplidos tras cambiar de fecha', cumplidos.filter((v) => v.pospuesto)),
      parte('Vencieron y siguen sin cumplirse', vencieron.filter((v) => v.estado === 'abierto')),
    ],
    cancelados_vencidos: parte('Ya no van y estaban vencidos', lista.filter((v) => v.cancelado && v.fecha_original && enVentana(v) && v.cancelado.dia > v.fecha_original)),
    por_semana: Array.from({ length: semanas }, (_, i) => {
      const lunes = sumaDias(desde, 7 * i), fin = sumaDias(lunes, 6), suyos = vencieron.filter((v) => v.fecha_original >= lunes && v.fecha_original <= fin);
      return { desde: lunes, hasta: fin, vencieron: suyos.length, a_tiempo: suyos.filter((v) => v.a_tiempo).length, tarde: suyos.filter((v) => v.cumplido && !v.a_tiempo).length, sin_cumplir: suyos.filter((v) => v.estado === 'abierto').length, acuerdos: ids(suyos) };
    }),
    antes_de_vencer: parte('Ya cumplidos, aunque todavía no vencían', conFecha.filter((v) => v.cumplido && v.fecha_original >= hoy)),
  };
}

/** Lo que otros no pueden avanzar hasta que esta persona haga algo: una decisión suya, un dato que tiene o un acuerdo que ella trae. */
export const loQueLeEsperan = (todos, id) => { const suyos = new Set(todos.filter((v) => v.responsable?.id === id).map((v) => v.id)); return todos.filter((v) => (v.estado === 'abierto' || v.estado === 'por_completar') && !v.reservado && v.detiene && v.responsable?.id !== id && (v.detiene.de?.id === id || suyos.has(v.detiene.depende_de))).sort(porAntiguedad); };

export function porPersona(datos, hoy, { serie = null, semanas = SEMANAS_DE_HISTORIA } = {}) {
  const losQueHay = acuerdosAl(datos, hoy, { serie }), todos = losQueHay.filter((v) => !v.reservado);
  const desde = sumaDias(hoy, -7 * semanas);
  const personas = new Map((datos.personas ?? []).map((p) => [p.id, vePersona(p.id, contexto(datos).personas)]));
  todos.flatMap((v) => [v.responsable, v.respondia]).forEach((p) => p && !personas.has(p.id) && personas.set(p.id, p));

  const renglones = [...personas.values()].map((persona) => {
    const suyos = todos.filter((v) => v.responsable?.id === persona.id);
    const abiertos = suyos.filter((v) => v.estado === 'abierto');
    const atrasados = abiertos.filter((v) => v.atrasado).sort(porAntiguedad);
    const enTiempo = abiertos.filter((v) => !v.atrasado).sort(porVencer);
    return {
      persona,
      abiertos: cifra(parte('Atrasados', atrasados), parte('Todavía en tiempo', enTiempo)),
      atrasados: atrasados.length,
      cumplimiento: cumplimiento(todos.filter((v) => (v.fecha_original ? v.respondia : v.responsable)?.id === persona.id), desde, hoy),
      detenidos: abiertos.filter((v) => v.detiene).length,
      por_completar: suyos.filter((v) => v.estado === 'por_completar').length, incompletos: suyos.filter((v) => v.estado === 'por_completar'),
      cancelados: suyos.filter((v) => v.estado === 'cancelado' && v.cancelado.dia >= desde).length,
      total: suyos.length,
      acuerdos: [...atrasados, ...enTiempo], lo_esperan: loQueLeEsperan(losQueHay, persona.id),
    };
  }).sort((a, b) => b.atrasados - a.atrasados || b.abiertos.valor - a.abiertos.valor || alfabetico(a.persona, b.persona));      // como en el repaso: primero quien trae más atrasados

  const con = renglones.filter((r) => r.total || r.cumplimiento.vencieron);
  const equipo = cumplimiento(todos.filter((v) => v.responsable), desde, hoy);
  return {
    hoy, vacio: personas.size ? null : { clave: 'sin_personas', texto: PLANTILLAS.vacios.sin_personas },
    ventana: { desde, hasta: sumaDias(hoy, -1), semanas, texto: `Lo que venció del ${fechaCorta(desde, hoy)} al ${fechaCorta(sumaDias(hoy, -1), hoy)}` },
    personas: con,
    sin_acuerdos: renglones.filter((r) => !con.includes(r)).map((r) => r.persona),
    esperados: renglones.filter((r) => r.lo_esperan.length).map((r) => ({ persona: r.persona, acuerdos: r.lo_esperan, decisiones: r.lo_esperan.filter((v) => v.detiene.que === 'decision').length })).sort((a, b) => b.acuerdos.length - a.acuerdos.length || alfabetico(a.persona, b.persona)),
    equipo: { ...equipo, frase: equipo.vencieron ? `Entre todos cumplieron ${equipo.a_tiempo} de ${equipo.vencieron} a tiempo` : 'Todavía no vence ningún acuerdo', abiertos: { valor: con.reduce((s, r) => s + r.abiertos.valor, 0), de: con.filter((r) => r.abiertos.valor).map((r) => ({ que: r.persona.nombre, valor: r.abiertos.valor, acuerdos: ids(r.acuerdos) })) } },
  };
}

/** Los de la gráfica por semana que todavía no se cumplen. No son los atrasados: ahí cuenta la primera fecha, y a algunos ya les pusieron otra que no ha pasado. */
export function siguenSinCumplirse({ personas, equipo }) {
  const enLaGrafica = new Set(equipo.por_semana.flatMap((s) => s.acuerdos)), pendientes = personas.flatMap((r) => r.acuerdos), siguen = pendientes.filter((v) => enLaGrafica.has(v.id));
  return { ...cifra(parte('Atrasados', siguen.filter((v) => v.atrasado)), parte('Con otra fecha', siguen.filter((v) => !v.atrasado))), fuera: parte('Atrasados que no salen en la gráfica', pendientes.filter((v) => v.atrasado && !enLaGrafica.has(v.id))) };
}

// ───────────── Pantalla 5: Minuta y recordatorios ─────────────

// De como se escribe un teléfono en México a como lo pide WhatsApp: 52 y diez dígitos. Vacío si no está completo: entonces WhatsApp pregunta a quién.
function telefonoParaWhatsapp(t) {
  const n = String(t ?? '').split(/ext/i)[0].replace(/\D/g, '').replace(/^(?:0?44|0?45|01)(?=\d{10}$)/, '').replace(/^521(?=\d{10}$)/, '52');
  return n.length === 10 ? `52${n}` : n.length > 10 ? n : '';
}
/** Las ligas para mandar un texto. Sirven también para el que la persona corrigió. `persona.correo` acepta varios, separados con comas. */
export function enlaces(asunto, texto, persona = {}) {
  const correo = `mailto:${persona.correo ? encodeURIComponent(persona.correo).replace(/%40/g, '@').replace(/%2C(?:%20)?/g, ',') : ''}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto.replace(/\n/g, '\r\n'))}`;
  return {
    whatsapp: `https://wa.me/${telefonoParaWhatsapp(persona.telefono)}?text=${encodeURIComponent(texto)}`,
    correo,
    correo_muy_largo: correo.length > 1900,      // algunos programas de correo cortan la liga: ahí conviene copiar
  };
}

/** Lo que no va en la minuta de una junta: lo que era reservado ese día y, mientras no se mande, lo que se haya reservado después. */
const noSale = (a, j, hoy) => esReservado(a, j.fecha) || (!j.mandada && esReservado(a, hoy));

/** Las juntas que ya tuvieron lugar o son hoy, de la más nueva a la más vieja, para escoger de cuál se ve la minuta. */
export function juntasConMinuta(datos, hoy, { serie = null, anio = true } = {}) {
  exigeHoy(hoy);
  return deLaSerie(datos, serie).filter((j) => j.fecha <= hoy).reverse()
    .map((j) => ({ id: j.id, serie: j.serie, fecha: j.fecha, titulo: fechaLarga(j.fecha, { anio }), cerrada: j.cerrada !== false, nuevos: (datos.acuerdos ?? []).filter((a) => a.junta === j.id && !noSale(a, j, hoy) && (a.cancelado ?? a.cumplido)?.dia !== j.fecha).length }));
}

/**
 * La minuta de una junta, como quedó al terminar ese día. Sin `junta`, la última cerrada; si no hay, la de hoy.
 * Cumplidos y cancelados: los que hubo después de la junta anterior y hasta el día de esta. `movidos` son los que cambiaron de fecha en esos días; `traspasos`, los que cambiaron de responsable, y `completados`, los que ya tienen quién y para cuándo.
 * Cada acuerdo sale en una sola parte: el que se tomó y se cerró en la misma junta sale solo como cumplido o cancelado, y el que no tiene responsable o fecha no cuenta como «en tiempo».
 * En `decisiones` van las de la junta y las que se tomaron sobre un acuerdo. `notas` trae, junto a cada acuerdo de una parte, qué lo detiene y qué se dijo.
 * `reservados` son los que no salen. `reservados_hoy`, los que sí venían en una minuta que ya se mandó y después se reservaron: antes de enseñarla, conviene avisar.
 * `texto` es la minuta completa, para copiar o mandar por correo. `texto_grupo` es la corta, para el grupo de WhatsApp: dice lo que cambió, no quién va atrasado, y cabe en un mensaje.
 */
export function minuta(datos, hoy, { junta = null, serie = null, anio = true, letras = 1500, reservados: ocultos = [] } = {}) {
  const lista = juntasConMinuta(datos, hoy, { serie, anio });
  const cual = junta != null ? lista.find((j) => j.id === junta) : lista.find((j) => j.cerrada) ?? lista[0];
  if (!cual) return { vacio: { clave: 'sin_minuta', titulo: PLANTILLAS.vacios.sin_juntas.titulo, texto: PLANTILLAS.vacios.sin_minuta, accion: PLANTILLAS.vacios.sin_juntas.accion, va: 'nueva' }, texto: null };
  const ctx = contexto(datos), j = ctx.juntas.get(cual.id), dia = j.fecha;
  const anterior = deLaSerie(datos, j.serie).filter((x) => x.fecha < dia).pop() ?? null;
  const deHoy = new Set([...ocultos, ...(datos.acuerdos ?? []).filter((a) => esReservado(a, hoy)).map((a) => a.id)]), oculto = (v) => v.reservado || ((!j.mandada || j.cerrada === false) && deHoy.has(v.id));      // con la junta abierta, el cierre se proyecta: vale lo reservado de hoy aunque la minuta ya se haya mandado
  const conReservados = acuerdosAl(datos, dia, { serie: j.serie }), todos = conReservados.filter((v) => !oculto(v)).map((v) => (deHoy.has(v.id) ? { ...v, reservado_hoy: true } : v));
  const nacioAqui = (v) => v.junta?.id === j.id;
  const vivo = (v) => v.estado === 'abierto' || v.estado === 'por_completar';
  const desde = (x) => !anterior || x.dia > anterior.fecha;
  const seMovio = (v) => !nacioAqui(v) && vivo(v) && v.movimientos.some(desde);
  const nuevos = todos.filter((v) => nacioAqui(v) && vivo(v));
  const pendientes = todos.filter((v) => !nacioAqui(v) && vivo(v)).sort(porVencer);
  const paso = (v) => v.traspasos.some(desde), traspasos = pendientes.filter(paso), seCompleto = (v) => !paso(v) && !!v.completado && desde(v.completado), completados = pendientes.filter(seCompleto);
  const movidos = pendientes.filter((v) => !paso(v) && !seCompleto(v) && seMovio(v)), quietos = pendientes.filter((v) => !paso(v) && !seCompleto(v) && !seMovio(v));
  const atrasados = quietos.filter((v) => v.atrasado).sort(porAntiguedad), enTiempo = quietos.filter((v) => !v.atrasado && !v.falta.length), incompletos = quietos.filter((v) => v.falta.length), a_medias = incompletos.filter((v) => v.a_medias.some(desde));
  const cumplidos = todos.filter((v) => v.estado === 'cumplido' && desde(v.cumplido)).sort(recientes('cumplido'));
  const cancelados = todos.filter((v) => v.estado === 'cancelado' && desde(v.cancelado)).sort(recientes('cancelado'));
  // lo que se reservó después de mandar la minuta sí salió en ella, aunque haya sido el mismo día: cuenta en `reservados_hoy`
  const salio = (x) => `${j.mandada?.texto ?? ''}\n${j.mandada?.enviado ?? ''}`.includes(mayuscula(x.texto).replace(/\.$/, '')), seVe = (x) => !x.reservado || salio(x);
  const secretas = (j.decisiones ?? []).filter((x) => !seVe(x)).length + todos.flatMap((v) => v.decisiones.filter((x) => !seVe(x) && desde(x))).length;
  const reservados = conReservados.filter((v) => oculto(v) && (vivo(v) || nacioAqui(v))).length + secretas;
  const nombres = (v) => (v ?? []).map((id) => vePersona(id, ctx.personas).nombre);
  const asistieron = nombres(j.asistentes), faltaron = nombres(j.faltaron);
  const decisiones = [...(j.decisiones ?? []).filter(seVe), ...todos.flatMap((v) => v.decisiones.filter((x) => desde(x) && seVe(x)).map((x, i) => ({ ...(x.reservado ? { reservado: true } : {}), id: `${v.id}-${x.dia}${i ? `-${i + 1}` : ''}`, texto: x.texto, de: x.de, acuerdo: v.id, sobre: v.texto })))];
  // si después se dijo que un día no hubo junta, la que ya se mandó sigue diciendo lo que se sabía ese día
  const proximaCon = (sin_junta) => calendario({ ...datos, sin_junta }, dia, { serie: j.serie }).proxima, proxima = proximaCon((datos.sin_junta ?? []).filter((x) => x <= (j.mandada?.dia ?? hoy))), proximas = [...new Set([proxima, proximaCon([])])];

  const P = PLANTILLAS.minuta, f = (x) => fechaCorta(x, dia);
  const quien = (v) => v.responsable?.nombre ?? P.sin_responsable;
  // qué lo detiene y lo último que se dijo, sin repetir lo que el renglón ya cuenta
  const queDice = (v) => { const t = v.detiene ? v.detiene.texto : v.ultimo_avance?.dia === dia || v.falta.length ? v.ultimo_avance?.texto : '', dicho = t && !/^(?:Lo tomó [^.]+|Sigue pendiente|Ya se decidió|(?:Se|\S+(?: \S+)?) decidió: «.*»)\.?$/.test(t) && sinAcentos(t).replace(/\.$/, '') !== sinAcentos(v.detiene?.frase) ? conPunto(t) : ''; return [v.detiene && conPunto(v.detiene.frase), dicho].filter(Boolean).join(' '); };
  const dijo = (v) => { const t = queDice(v); return t ? llena(P.nota_avance, { texto: t }) : ''; };
  const renglon = (v) => llena(!v.falta.length ? P.renglon : v.falta.length === 2 ? P.renglon_sin_nada : v.falta[0] === 'fecha' ? P.renglon_sin_fecha : v.fecha < dia ? P.renglon_sin_responsable_tarde : P.renglon_sin_responsable,
    { texto: conPunto(v.texto), responsable: quien(v), fecha: v.fecha && f(v.fecha), nota: (v.movido ? llena(P.nota_movido, { original: f(v.fecha_original), veces: veces(v.movido) }) : '') + dijo(v) });
  const movido = (v) => { const m = v.movimientos.filter(desde), veces_ = v.movido; return llena(P.renglon_movido, { texto: conPunto(v.texto), responsable: quien(v), antes: f(m[0].de), fecha: f(v.fecha), nota: (veces_ > 1 ? llena(P.nota_van, { veces: veces(veces_) }) : '') + dijo(v) }); };
  const cumplido = (v) => llena(P.renglon_cumplido, { texto: conPunto(v.texto), responsable: quien(v), fecha: cuandoQuedo(v, f), nota: v.cumplido.nota ? llena(P.nota_evidencia, { nota: conPunto(v.cumplido.nota) }) : '' });
  const tarde = (v) => llena(v.movido ? P.renglon_atrasado_movido : P.renglon_atrasado, { texto: conPunto(v.texto), responsable: quien(v), fecha: f(v.fecha), original: f(v.fecha_original), veces: veces(v.movido), nota: dijo(v) });
  const recibio = (v) => v.traspasos.filter(desde)[0].de, traspaso = (v) => llena(!v.fecha ? P.renglon_traspaso_sin_fecha : v.atrasado ? P.renglon_traspaso_atrasado : P.renglon_traspaso, { texto: conPunto(v.texto), antes: recibio(v).nombre, responsable: quien(v), fecha: v.fecha && f(v.fecha), nota: dijo(v) });
  const completo = (v) => llena(P.renglon_completado, { texto: conPunto(v.texto), responsable: quien(v), fecha: f(v.fecha), nota: dijo(v) });
  const decidio = (x) => llena(!x.sobre ? P.renglon_decision : x.de ? P.renglon_decidio : P.renglon_se_decidio, { texto: conPunto(mayuscula(x.texto)), trato: x.de?.trato, sobre: String(x.sobre ?? '').replace(/\.$/, '') });
  const cancelado = (v) => llena(P.renglon_cancelado, { texto: conPunto(v.texto), responsable: quien(v), motivo: v.cancelado.motivo ? conPunto(v.cancelado.motivo) : 'falta escribirlo.' });
  // Cada parte de la hoja: sus acuerdos y su renglón. La pantalla pinta estas mismas partes.
  const partes = [
    { clave: 'nuevos', titulo: P.titulo_nuevos, acuerdos: nuevos, uno: renglon, nada: P.sin_nuevos },
    { clave: 'decisiones', titulo: P.titulo_decisiones, acuerdos: decisiones, uno: decidio },
    { clave: 'traspasos', titulo: P.titulo_traspasos, acuerdos: traspasos, uno: traspaso },
    { clave: 'completados', titulo: P.titulo_completados, acuerdos: completados, uno: completo },
    { clave: 'movidos', titulo: P.titulo_movidos, acuerdos: movidos, uno: movido },
    { clave: 'cumplidos', titulo: P.titulo_cumplidos, acuerdos: cumplidos, uno: cumplido, nada: anterior ? P.sin_cumplidos : null },
    { clave: 'atrasados', titulo: P.titulo_atrasados, acuerdos: atrasados, uno: tarde },
    { clave: 'incompletos', titulo: P.titulo_incompletos, acuerdos: incompletos, uno: renglon },
    { clave: 'pendientes', titulo: P.titulo_pendientes, acuerdos: enTiempo, uno: renglon },
    { clave: 'cancelados', titulo: P.titulo_cancelados, acuerdos: cancelados, uno: cancelado },
  ].filter((p) => p.acuerdos.length || p.nada).map(({ uno, ...p }) => ({ ...p, titulo: llena(p.titulo, { total: p.acuerdos.length }), renglones: p.acuerdos.map(uno), notas: p.clave === 'decisiones' || p.clave === 'cumplidos' || p.clave === 'cancelados' ? [] : p.acuerdos.map(queDice) }));

  // arriba solo quién faltó: es lo que cambia de una junta a otra. Los que sí estuvieron van al final.
  const falto = faltaron.length && llena(faltaron.length === 1 ? P.falto : P.faltaron, { nombres: enLista(faltaron) }), estuvieron = asistieron.length && llena(P.asistieron, { nombres: enLista(asistieron) });
  let limite = sumaDias(dia, 2); while (diaSemana(limite) % 6 === 0) limite = sumaDias(limite, 1);      // no se pide contestar en sábado ni en domingo
  // si se manda días después, no pide contestar para una fecha que ya pasó ni anuncia una junta que ya fue
  const fin_ = (desdeCuando, cual = proxima) => [cual && cual >= desdeCuando && llena(P.proxima, { fecha: f(cual) }), cual && limite < cual && limite >= desdeCuando && llena(P.corrige, { fecha: f(limite) })].filter(Boolean).join(' '), cierre = fin_(j.mandada?.dia ?? hoy);
  const hoja = (al_final) => [llena(P.encabezado, { serie: j.serie, fecha_larga: fechaLarga(dia, { anio }) }), falto, ...partes.map((p) => [p.titulo, ...(p.renglones.length ? p.renglones : [p.nada])].join('\n')), al_final, estuvieron].filter(Boolean).join('\n\n'), texto = hoja(cierre);
  const corto = (v) => llena(P.grupo_nuevo, { texto: conPunto(v.texto), trato: v.responsable?.trato ?? P.sin_responsable, fecha: v.fecha ? f(v.fecha) : 'falta la fecha' });
  // La corta: primero lo nuevo y lo que cambió. Si no cabe en un mensaje, se quitan renglones desde el final y se dice cuántos faltan.
  const cortas = [[null, nuevos.map(corto)], [P.grupo_decisiones, decisiones.map(decidio)],
    [P.grupo_traspasos, traspasos.map((v) => llena(P.grupo_traspaso, { texto: conPunto(v.texto), antes: recibio(v).trato, trato: v.responsable?.trato ?? P.sin_responsable, fecha: !v.fecha ? 'falta la fecha' : `${v.atrasado ? 'era ' : ''}para el ${f(v.fecha)}` }))],
    [P.grupo_completados, completados.map(corto)], [P.grupo_a_medias, a_medias.map(corto)],
    [P.grupo_movidos, movidos.map((v) => llena(P.grupo_movido, { texto: conPunto(v.texto), trato: v.responsable?.trato ?? P.sin_responsable, fecha: f(v.fecha) }))], [P.grupo_cancelados, cancelados.map((v) => llena(P.grupo_cancelado, { texto: conPunto(v.texto), motivo: v.cancelado.motivo ? conPunto(v.cancelado.motivo) : '' }).trimEnd())]];
  const fin = [cumplidos.length && llena(cumplidos.length === 1 ? P.grupo_cumplido : P.grupo_cumplidos, { total: cumplidos.length }), atrasados.length && llena(atrasados.length === 1 ? P.grupo_atrasado : P.grupo_atrasados, { total: atrasados.length })].filter(Boolean).join(' ');
  const caben = cortas.reduce((n, [, l]) => n + l.length, 0), armaCorta = (n) => {
    let quedan = n; const partes_ = cortas.map(([titulo, l]) => { const van = l.slice(0, quedan); quedan -= van.length; return van.length ? [titulo, ...van].filter(Boolean).join('\n') : null; });
    return [llena(P.grupo_titulo, { serie: j.serie, fecha: f(dia), nuevos: nuevos.length ? plural(nuevos.length, 'acuerdo nuevo', 'acuerdos nuevos') : 'sin acuerdos nuevos' }), ...partes_, n < caben && llena(caben - n === 1 ? P.grupo_falta : P.grupo_faltan, { total: caben - n }), fin, cierre].filter(Boolean).join('\n\n');
  };
  let cuantos = caben; while (cuantos > 0 && armaCorta(cuantos).length > letras) cuantos -= 1;
  const texto_grupo = armaCorta(cuantos);
  const asunto = llena(P.asunto, { serie: j.serie, fecha: f(dia) }), mandada = j.mandada ?? null, salen = new Set([...partes.flatMap((p) => p.acuerdos.map((x) => x.acuerdo ?? x.id))]);
  return {
    vacio: null, junta: cual, anterior: anterior?.fecha ?? null, asistieron, faltaron, partes, nuevos, decisiones, traspasos, completados, movidos, cumplidos, atrasados, incompletos, a_medias, pendientes: enTiempo, cancelados, reservados, reservados_hoy: mandada ? conReservados.filter((v) => deHoy.has(v.id) && (salen.has(v.id) || salio(v))).length + decisiones.filter((x) => x.reservado && !deHoy.has(x.acuerdo)).length : 0, cierre, asunto, texto, texto_grupo,
    mandada, corregida: !!mandada && !proximas.some((y) => [mandada.dia ?? hoy, dia, hoy].some((x) => hoja(fin_(x, y)) === mandada.texto)), enlaces: enlaces(asunto, texto),
  };
}

/** El recordatorio de una persona, con solo lo suyo. Si no trae pendientes, `texto` es null y `aviso` lo dice. */
export function recordatorio(datos, idPersona, hoy, { serie = null, dias_por_vencer = DIAS_POR_VENCER } = {}) {
  const todos = acuerdosAl(datos, hoy, { serie }), esperan = loQueLeEsperan(todos, idPersona), suyos = todos.filter((v) => v.responsable?.id === idPersona && !v.reservado);
  const registro = (datos.personas ?? []).find((p) => p.id === idPersona);
  const persona = vePersona(idPersona, contexto(datos).personas);
  const atrasados = suyos.filter((v) => v.atrasado).sort(porAntiguedad);
  const enTiempo = suyos.filter((v) => v.estado === 'abierto' && !v.atrasado).sort(porVencer);
  const vencen = enTiempo.filter((v) => v.dias_para_vencer < dias_por_vencer), despues = enTiempo.filter((v) => v.dias_para_vencer >= dias_por_vencer);
  const incompletos = suyos.filter((v) => v.estado === 'por_completar');
  const total = cifra(parte('Atrasados', atrasados), parte('Vencen esta semana', vencen), parte('Vencen después', despues), parte('Sin fecha', incompletos));
  if (!total.valor && !esperan.length) return { persona, total, texto: null, asunto: null, ejemplo: null, numerados: [], esperan, enlaces: null, aviso: llena(PLANTILLAS.vacios.sin_pendientes_de_persona, { trato: persona.trato }) };

  const P = PLANTILLAS.recordatorio, f = (x) => fechaCorta(x, hoy);
  const numerados = [...atrasados, ...vencen, ...despues, ...incompletos], numero = new Map(numerados.map((v, i) => [v.id, i + 1]));
  const bloque = (titulo, v, uno) => v.length && [titulo, ...v.map((x) => `${numero.get(x.id)}. ${uno(x)}`)].join('\n');
  // lo que está parado por otra persona se le recuerda, pero no se le cobra como si dependiera de ella
  const espera = (v) => (v.detiene?.de ? ` ${conPunto(v.detiene.frase)}` : '');
  const tarde = (v) => llena(v.movido ? P.renglon_atrasado_movido : P.renglon_atrasado, { texto: conPunto(v.texto), fecha: f(v.fecha), original: f(v.fecha_original), veces: veces(v.movido) }) + espera(v);
  const aTiempo = (v) => llena(P.renglon, { texto: conPunto(v.texto), cuando: cuando(v, hoy) }) + espera(v);
  const deOtros = (titulo, l) => l.length && [titulo, ...l.map((v) => llena(v.responsable ? P.renglon_espera : P.renglon_espera_sin_nadie, { trato: v.responsable?.trato, texto: [v.texto, v.detiene.texto].filter(Boolean).map(conPunto).join(' ') }))].join('\n');
  const decide = esperan.filter((v) => v.detiene.que === 'decision'), otros = esperan.filter((v) => v.detiene.que !== 'decision');
  const ejemplo = P.ejemplos[Math.min(numerados.length, P.ejemplos.length) - 1] ?? null;
  const texto = [llena(numerados.length ? P.saludo : P.saludo_solo_espera, { trato: persona.trato }), bloque(atrasados.length === 1 ? P.titulo_atrasado : P.titulo_atrasados, atrasados, tarde), bloque(P.titulo_vencen, vencen, aTiempo),
    bloque(P.titulo_despues, despues, aTiempo), bloque(P.titulo_por_completar, incompletos, (v) => llena(P.renglon_sin_fecha, { texto: conPunto(v.texto) }) + espera(v)), deOtros(P.titulo_decide, decide), deOtros(P.titulo_espera, otros), llena(!numerados.length ? P.cierre_solo_espera : numerados.length === 1 ? P.cierre_de_uno : P.cierre, { ejemplo })].filter(Boolean).join('\n\n');
  return { persona, total, asunto: P.asunto, texto, ejemplo, numerados, esperan, enlaces: enlaces(P.asunto, texto, registro), aviso: null };
}

/** Un recordatorio por cada persona que trae pendientes, en el orden de «Por persona». */
export const recordatorios = (datos, hoy, opciones = {}) => { const p = porPersona(datos, hoy, opciones); return [...p.personas.map((r) => r.persona), ...p.sin_acuerdos].map((x) => recordatorio(datos, x.id, hoy, opciones)).filter((r) => r.texto); };

// ───────────── Qué cambió ─────────────
/** Compara cómo abrió el día `desde` con cómo está hoy. Sirve para decir qué cambió desde la junta anterior. */
export function queCambio(datos, desde, hoy, { serie = null } = {}) {
  exigeHoy(desde); exigeHoy(hoy);
  const antes = new Map(acuerdosAl(datos, desde, { serie, corte: sumaDias(desde, -1) }).map((v) => [v.id, v]));
  const ahora = acuerdosAl(datos, hoy, { serie }), ocultos = reservadosHoy(datos, hoy), seCuentan = (l) => l.filter((v) => !ocultos.has(v.id));      // los saldos son los del encabezado, que no cuenta lo reservado
  const era = (v, f) => { const a = antes.get(v.id); return !!a && f(a); };
  const abierto = (v) => v.estado === 'abierto', tarde = (v) => v.atrasado;
  const completos = ahora.filter((v) => !v.falta.length);
  const nuevos = ahora.filter((v) => !antes.has(v.id)), aMedias = seCuentan(nuevos).filter((v) => v.estado === 'por_completar').length;
  const entraron = completos.filter((v) => !antes.has(v.id));
  const completados = completos.filter((v) => era(v, (a) => a.estado === 'por_completar'));
  const vivia = (v) => entraron.includes(v) || completados.includes(v) || era(v, abierto);
  const cumplidos = ahora.filter((v) => v.estado === 'cumplido' && !era(v, (a) => a.estado === 'cumplido')).sort(recientes('cumplido'));
  const cancelados = ahora.filter((v) => v.estado === 'cancelado' && !era(v, (a) => a.estado === 'cancelado')).sort(recientes('cancelado'));
  const movidos = ahora.filter((v) => v.movimientos.some((m) => m.dia >= desde));
  const reabiertos = completos.filter((v) => abierto(v) && era(v, (a) => a.estado === 'cumplido' || a.estado === 'cancelado'));
  const seAtrasaron = ahora.filter((v) => tarde(v) && !era(v, tarde) && !reabiertos.includes(v)).sort(porAntiguedad);
  const dejaron = ahora.filter((v) => !tarde(v) && era(v, tarde));
  const paso = (que, signo, l) => { const v = seCuentan(l); return { que, signo, valor: v.length, acuerdos: ids(v) }; };
  const saldo = (inicial, pasos) => ({ antes: inicial, pasos, ahora: pasos.reduce((s, p) => s + p.signo * p.valor, inicial) });
  const cuantos = (f) => seCuentan([...antes.values()]).filter(f).length;
  const abiertos = saldo(cuantos(abierto), [paso('Acuerdos nuevos', 1, entraron), ...(completados.length ? [paso('Se completaron', 1, completados)] : []), ...(reabiertos.length ? [paso('Se volvieron a abrir', 1, reabiertos)] : []),
    paso('Se cumplieron', -1, cumplidos.filter(vivia)), paso('Ya no van', -1, cancelados.filter(vivia))]);
  const atrasados = saldo(cuantos(tarde), [paso('Pasaron de su fecha', 1, seAtrasaron), ...(reabiertos.some(tarde) ? [paso('Se volvieron a abrir', 1, reabiertos.filter(tarde))] : []), paso('Se cumplieron', -1, dejaron.filter((v) => v.estado === 'cumplido')),
    paso('Ya no van', -1, dejaron.filter((v) => v.estado === 'cancelado')), paso('Cambiaron de fecha', -1, dejaron.filter((v) => v.estado === 'abierto'))]);
  const seCumplieron = seCuentan(cumplidos).length, seTomaron = seCuentan(nuevos).length;
  const hubo = nuevos.length + completados.length + cumplidos.length + cancelados.length + movidos.length + seAtrasaron.length + reabiertos.length;
  const falta = !aMedias ? '' : seTomaron === 1 ? ' Le falta responsable o fecha.' : ` A ${aMedias === seTomaron ? 'los ' : ''}${aMedias} ${aMedias === 1 ? 'le' : 'les'} falta responsable o fecha.`;
  return {
    desde, hoy, abiertos, atrasados,
    frase: hubo ? `${mayuscula(seCumplieron === 1 ? 'se cumplió 1 acuerdo' : seCumplieron ? `se cumplieron ${seCumplieron} acuerdos` : 'no se cumplió ningún acuerdo')} y ${seTomaron === 1 ? 'se tomó 1 nuevo' : seTomaron ? `se tomaron ${seTomaron} nuevos` : 'no hubo nuevos'}.${falta} ${atrasados.antes + atrasados.ahora === 0 ? 'No hay atrasados' : `Los atrasados ${atrasados.ahora === atrasados.antes ? `siguen en ${atrasados.ahora}` : `pasaron de ${atrasados.antes} a ${atrasados.ahora}`}`}.` : 'No cambió nada.',
    ...Object.fromEntries(Object.entries({ nuevos, cumplidos, cancelados, movidos, reabiertos, se_atrasaron: seAtrasaron }).map(([k, l]) => [k, l.map(sinReservado)])),
  };
}

// ───────────── Pantalla 2: Junta nueva ─────────────
// propuesta { id, tipo: 'nuevo'|'cambio_de_fecha'|'cumplido'|'cancelacion'|'decision', texto, responsable|null, fecha|null,
//             acuerdo?: id del que ya existe (en una decisión, el que la esperaba), de?: quién decidió, motivo?: por qué se cancela, detiene?: { que, de, texto } qué lo ha detenido,
//             cita?: el renglón de las notas, fecha_dice?: cómo lo dicen las notas, pregunta?: cómo pedir lo que falta,
//             estado: 'por_revisar'|'confirmada'|'descartada' }

const VACIAS = new Set('para pero porque como cada todo todos toda todas esta este estos estas semana semanas junto sobre desde hasta entre donde cuanto cuando cuanta cual cuales quien traer hacer poner mandar revisar durante debe'.split(' '));
const palabrasClave = (t) => new Set(sinAcentos(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !VACIAS.has(p)));

/** Acuerdos abiertos que se parecen a un texto: comparten tres palabras o más y al menos la mitad del más corto, o todas si el más corto trae dos. */
export function parecidos(datos, texto, hoy, opciones = {}) {
  return seParecen(texto, acuerdosAl(datos, hoy, opciones).filter((v) => !v.reservado && (v.estado === 'abierto' || v.estado === 'por_completar')));      // lo reservado no se asoma aquí
}
function seParecen(texto, lista) {
  const mias = palabrasClave(texto);
  return lista.map((v) => {
    const suyas = palabrasClave(v.texto), comunes = [...mias].filter((p) => suyas.has(p)).length;
    return { v, comunes, parte: comunes / Math.max(1, Math.min(mias.size, suyas.size)) };
  }).filter((x) => (x.comunes >= 3 && x.parte >= 0.5) || (x.comunes === 2 && x.parte === 1)).sort((a, b) => b.parte - a.parte || b.comunes - a.comunes).map((x) => x.v);
}

/** Las cifras de un texto que no están en las notas. Vacío quiere decir que todas salieron de ahí. «655 mil» y «$655,000» son la misma. */
export const cifrasFueraDeLasNotas = (texto, notas) => {
  const numero = (t) => t.replace(/,(?=\d{3})/g, '').match(/\d+(?:\.\d+)?/)?.[0], sueltos = new Set((String(notas ?? '').match(/\d[\d,.]*/g) ?? []).map(numero));
  return revisaCifras(String(texto ?? ''), [{ texto: String(notas ?? '') }]).ajenas.filter((c) => !(/%|por ciento/.test(c) && sueltos.has(numero(c))));      // «60% y no 50»: el 50 también es porcentaje
};

const YA_EXISTE = new Set(['cambio_de_fecha', 'cumplido', 'cancelacion']);
const VAGO = /^(ver|checar|platicar|pensar|analizar|apoyar|dar seguimiento|echarle|estar al pendiente)\b/;

/** Una pregunta de las notas, con solo el dato que se le pide: de «¿Quién revisa las quejas y para cuándo?», al responsable le toca «¿Quién revisa las quejas?» y la fecha se pide aparte, para no preguntarla dos veces. Null si pregunta por otra cosa; entonces se usa la de siempre. */
function soloPide(pregunta, dato) {
  const t = String(pregunta).trim(), ultima = t.match(/¿[^¿?]*\?$/)?.[0] ?? t, quien = /(?<!\p{L})qui[eé]n(?:es)?(?!\p{L})/iu.test(ultima), cuando = /(?<!\p{L})(?:cu[aá]ndo|qu[eé] (?:d[ií]a|fecha))(?!\p{L})/iu.test(ultima);
  if (dato === 'fecha') return quien ? null : t;
  if (dato !== 'responsable' || !cuando) return t;
  const antes = quien && t.match(/^(.*?),?\s+y\s+(?:para\s+|en\s+)?(?:cu[aá]ndo|qu[eé] (?:d[ií]a|fecha))[^¿?]*\?$/iu)?.[1]; return antes ? `${antes}?` : null;
}
/** Revisa lo que se propuso al leer las notas y lo que anotó la persona. Lo que no se puede comprobar queda vacío y marcado. */
export function revisaPropuestas(datos, propuestas, hoy, { notas = null, serie = null, junta: deCual = null } = {}) {
  exigeHoy(hoy);
  const suya = deCual == null ? null : (datos.juntas ?? []).find((j) => j.id === deCual)?.fecha, desde = suya && suya < hoy ? suya : hoy;      // unas notas de otro día: su fecha se compara con el día de esa junta
  const ctx = contexto(datos), P = PLANTILLAS.junta_nueva, f = (x) => fechaCorta(x, hoy);
  const todos = new Map(acuerdosAl(datos, hoy, { serie }).map((v) => [v.id, v])), vivos = new Map([...todos].filter(([, v]) => v.estado === 'abierto' || v.estado === 'por_completar'));
  const crudos = new Map((datos.acuerdos ?? []).map((a) => [a.id, a])), vaCon = (id, fecha) => ve(cambiaFecha(crudos.get(id), hoy, fecha), ctx, hoy).movido;      // cuántos cambios llevaría: corregir la de hoy no suma
  // lo que ya se contestó en el repaso, o ya estaba cerrado, y dice lo mismo que las notas: no hay nada que confirmar
  const yaQuedo = (p, tipo) => { const v = todos.get(p.acuerdo); return !!v && (tipo === 'cambio_de_fecha' ? (v.estado === 'abierto' && v.fecha === p.fecha && p.otra == null && (p.toma == null || v.responsable?.id === p.toma)) || (v.cumplido ?? v.cancelado)?.dia === hoy : tipo === 'cumplido' ? v.estado === 'cumplido' : tipo === 'cancelacion' ? v.estado === 'cancelado' : tipo === 'decision' && (crudos.get(p.acuerdo).decisiones ?? []).some((x) => x.dia === hoy && !x.propuesta)); };
  // «ya quedó lo de la nómina», cuando eso se acaba de marcar como hecho en el repaso
  const hechosHoy = [...todos.values()].filter((v) => v.cumplido?.dia === hoy && !v.reservado), yaHecho = (p) => (p.suena_hecho && (p.tipo ?? 'nuevo') === 'nuevo' ? seParecen(String(p.texto).replace(/(?<!\p{L})(?:qued[oó]|quedaron|list[oa]s?|hech[oa]s?)(?!\p{L})/giu, ''), hechosHoy.filter((v) => p.responsable == null || v.responsable?.id === p.responsable))[0] : null);
  const llega = (Array.isArray(propuestas) ? propuestas : []).filter((p) => p && typeof p === 'object');
  // una cita que no está en las notas da confianza sin merecerla: esa propuesta no se enseña
  const enNotas = (cita) => notas == null || cita == null || junta(notas).includes(junta(cita));
  const lista = llega.filter((p) => enNotas(p.cita)).map((p) => { const v = yaHecho(p); return v ? { ...p, tipo: 'cumplido', acuerdo: v.id, texto: v.texto } : p; }).map((p) => {
    let freno = null; const avisos = [], tipo = p.tipo ?? 'nuevo', existe = YA_EXISTE.has(tipo), ya_quedo = (existe || tipo === 'decision') && yaQuedo(p, tipo), hallado = !existe ? null : (ya_quedo ? todos : vivos).get(p.acuerdo) ?? null;
    const existente = hallado, falta = [], toma = tipo === 'cambio_de_fecha' && p.toma != null && ctx.personas.has(p.toma) && p.toma !== existente?.responsable?.id ? p.toma : null;
    let fecha = esFecha(p.fecha) && (tipo === 'nuevo' || tipo === 'cambio_de_fecha') ? p.fecha : null, responsable = tipo === 'decision' ? null : p.responsable ?? null;
    if (fecha && fecha < desde) { fecha = null; avisos.push({ clase: 'fecha_pasada', texto: P.fecha_pasada }); } else if (fecha && fecha < hoy) avisos.push({ clase: 'ya_vencio', texto: llena(P.ya_vencio, { fecha: f(fecha) }) });
    if (existe) {
      responsable = toma ?? existente?.responsable?.id ?? null;
      if (!existente) avisos.push({ clase: 'cambio_perdido', texto: P.cambio_perdido });
      else if (fecha && existente.fecha && fecha !== existente.fecha) {
        const van = vaCon(existente.id, fecha);
        avisos.push(van > 1 ? { clase: 'cambio', texto: llena(P.cambio_repetido, { antes: f(existente.fecha), despues: f(fecha), veces: veces(van) }), acuerdo: existente.id }
          : { clase: 'cambio', texto: llena(P.cambio_primero, { antes: f(existente.fecha), despues: f(fecha) }), acuerdo: existente.id });
      }
      if (existente && !ya_quedo && tipo === 'cambio_de_fecha') {
        if (p.toma != null && !ctx.personas.has(p.toma)) avisos.push({ clase: 'toma_desconocida', texto: P.toma_desconocida });
        if (!fecha) falta.push({ dato: 'fecha', pregunta: P.pide_fecha });
        const van = fechasNuevas(crudos.get(existente.id), hoy); if (fecha && fecha > existente.fecha && van.decide) freno = { van: van.van, detiene: existente.detiene };      // a la tercera se decide, venga del repaso o de las notas
        if (fecha && fecha > existente.fecha && van.pide && !p.detiene) falta.push({ dato: 'detiene', pregunta: P.pide_que_detiene });
      }
      if (existente && !ya_quedo && tipo === 'cancelacion' && !String(p.motivo ?? '').trim()) falta.push({ dato: 'motivo', pregunta: P.pide_motivo });
    } else if (tipo === 'nuevo') {
      if (responsable != null && !ctx.personas.has(responsable)) { responsable = null; avisos.push({ clase: 'responsable_desconocido', texto: P.responsable_desconocido }); }
      const otro = p.es_otro ? null : parecidos(datos, p.texto, hoy, { serie })[0];
      if (otro) avisos.push({ clase: 'parecido', texto: llena(P.parecido, { responsable: otro.responsable?.nombre ?? 'nadie todavía', texto: conPunto(otro.texto), detalle: otro.detalle }), acuerdo: otro.id });
      if (VAGO.test(sinAcentos(p.texto).trim())) avisos.push({ clase: 'vago', texto: P.vago });
      if (fecha && diasEntre(hoy, fecha) > DIAS_LEJOS) avisos.push({ clase: 'lejana', texto: P.lejana });
      if (responsable == null) falta.push({ dato: 'responsable', pregunta: P.pide_responsable });
      if (!fecha) falta.push({ dato: 'fecha', pregunta: P.pide_fecha });
    }
    if (!existe && notas != null && !p.corregida && cifrasFueraDeLasNotas(p.texto, notas).length) avisos.push({ clase: 'cifra_ajena', texto: P.cifra_ajena });
    const pide = p.pregunta && (falta.length === 1 ? falta[0] : falta.find((x) => x.dato === p.pregunta_por)), suya = pide && soloPide(p.pregunta, pide.dato), lasDos = !!suya && suya !== String(p.pregunta).trim() && falta.length > 1; if (suya) pide.pregunta = suya;
    for (const x of falta) if (p.preguntas?.[x.dato]) x.pregunta = p.preguntas[x.dato];      // las notas sí decían algo, pero no alcanzó: se pregunta citándolas
    const texto = String(p.texto ?? '').trim() || (existente ?? todos.get(p.acuerdo))?.texto || '';      // aunque ya esté cerrado, se dice de cuál se habla
    return {
      id: p.id, tipo, estado: p.estado ?? 'por_revisar', texto, acuerdo: p.acuerdo ?? null, existente, toma,
      responsable: responsable == null ? null : vePersona(responsable, ctx.personas), fecha, fecha_texto: fecha && f(fecha), fecha_otra: esFecha(p.fecha_otra) ? p.fecha_otra : null, cita: p.cita ?? null, fecha_dice: p.fecha_dice ?? null,
      motivo: p.motivo ?? null, ...(tipo === 'cumplido' ? comoQuedo(p, desde) : {}), detiene: p.detiene ?? null, reservado: !!p.reservado, ya_quedo, como_quedo: ya_quedo && existe ? todos.get(p.acuerdo).estado : null, freno, falta, pregunta: lasDos ? p.pregunta : null, avisos,
      se_puede_confirmar: existe ? !!existente && !falta.length && !ya_quedo : !!texto && !ya_quedo,
    };
  });
  const vivas = lista.filter((p) => p.estado !== 'descartada'), son = (tipo) => vivas.filter((p) => p.tipo === tipo).length;
  const nuevos = son('nuevo'), cambios = son('cambio_de_fecha'), cumplidos = son('cumplido'), cancelaciones = son('cancelacion'), decisiones = son('decision');
  const conFalta = vivas.filter((p) => p.falta.length), datosQueFaltan = new Set(conFalta.flatMap((p) => p.falta.map((x) => x.dato)));
  const que = [...datosQueFaltan].every((x) => x === 'responsable' || x === 'fecha') ? 'responsable o fecha' : datosQueFaltan.size === 1 && datosQueFaltan.has('motivo') ? 'el motivo' : 'algún dato';
  const partes = [nuevos && plural(nuevos, 'acuerdo nuevo', 'acuerdos nuevos'), cambios && plural(cambios, 'cambio de fecha', 'cambios de fecha'), cumplidos && plural(cumplidos, 'cumplido', 'cumplidos'),
    cancelaciones && plural(cancelaciones, 'cancelación', 'cancelaciones'), decisiones && plural(decisiones, 'decisión', 'decisiones')].filter(Boolean);
  return {
    propuestas: lista, sin_cita: llega.length - lista.length,
    conteo: { nuevos, cambios, cumplidos, cancelaciones, decisiones, confirmadas: lista.filter((p) => p.estado === 'confirmada').length, por_revisar: lista.filter((p) => p.estado === 'por_revisar').length, descartadas: lista.length - vivas.length, con_falta: conFalta.length },
    frase: vivas.length ? `${mayuscula(enLista(partes))}.${conFalta.length ? ` A ${conFalta.length} le${conFalta.length === 1 ? '' : 's'} falta ${que}.` : ''}` : 'No hay acuerdos por revisar.',
    antes_de_cerrar: conFalta.map((p) => ({ id: p.id, texto: p.texto, falta: p.falta })),
    lista_para_cerrar: vivas.length > 0 && !conFalta.length && vivas.every((p) => p.estado === 'confirmada'),
  };
}
const junta = (t) => String(t).replace(/\s+/g, ' ').trim();

const enOrden = (a) => [...(a.cambios ?? [])].filter((c) => esFecha(c.fecha)).sort(compara((c) => c.dia));
// El cambio que se confirma al final es el que rige, aunque se guarde con el día de una junta que ya pasó
function conCambio(a, dia, fecha) {
  const ultimo = enOrden(a).pop();
  // corregir la fecha el mismo día no es otro cambio
  if (ultimo?.dia === dia) { const antes = (a.cambios ?? []).filter((c) => c.dia !== dia), regia = enOrden({ cambios: antes }).pop()?.fecha ?? a.fecha; return { ...a, cambios: regia === fecha ? antes : [...antes, { dia, fecha }] }; }
  return { ...a, cambios: [...(a.cambios ?? []), { dia: ultimo && ultimo.dia > dia ? ultimo.dia : dia, fecha }] };
}
// corregir la fecha de algo que se acaba de acordar no es cambiarla
const cambiaFecha = (a, dia, fecha) => (a.creado === dia && !(a.cambios ?? []).length ? { ...a, fecha } : conCambio(a, dia, fecha));
const dice = (x) => !!x && (!!x.que || !!String(x.texto ?? '').trim());
const conAvance = (a, dia, x) => ({ ...a, avances: [...(a.avances ?? []).filter((y) => y.dia !== dia), { dia, que: DETIENE[x.que] ? x.que : null, de: x.de ?? null, depende_de: x.depende_de ?? null, texto: String(x.texto ?? '').trim() }] });

/** Guarda solo lo confirmado, con el día de la junta. Devuelve todos los acuerdos ya con lo nuevo; no cambia los que recibió. Guardar dos veces lo mismo no duplica. */
export function guardaPropuestas(datos, propuestas, junta, hoy, opciones = {}) {
  const revisadas = revisaPropuestas(datos, propuestas, hoy, { junta, ...opciones }).propuestas;
  const buenas = revisadas.filter((p) => p.estado === 'confirmada' && p.se_puede_confirmar);
  const suJunta = (datos.juntas ?? []).find((j) => j.id === junta), dia = suJunta && suJunta.fecha <= hoy ? suJunta.fecha : hoy;
  const cambia = new Map(buenas.filter((p) => YA_EXISTE.has(p.tipo)).map((p) => [p.acuerdo, p]));
  // si las notas dicen quién lo toma, se le pasa a esa persona
  const ponFecha = (a, { fecha, toma }) => { const b = !esFecha(a.fecha) ? completa(a, dia, { responsable: a.responsable ?? toma, fecha }).acuerdo : (enOrden(a).pop()?.fecha ?? a.fecha) === fecha ? a : cambiaFecha(a, dia, fecha); return toma == null ? b : traspasa(b, dia, toma).acuerdo; };
  const aplica = (a, p) => (p.tipo === 'cumplido' ? { ...a, cumplido: { dia, nota: null, ...comoQuedo(p, dia) } } : p.tipo === 'cancelacion' ? { ...a, cancelado: { dia, motivo: p.motivo.trim() } } : dice(p.detiene) ? conAvance(ponFecha(a, p), dia, p.detiene) : ponFecha(a, p));
  const deTipo = (tipo) => buenas.filter((p) => p.tipo === tipo).map((p) => p.acuerdo);
  // una decisión sobre un acuerdo se guarda en él, y con eso deja de esperar; las demás van en la junta
  const viven = new Set((datos.acuerdos ?? []).filter((a) => !a.cancelado && !a.cumplido).map((a) => a.id)), sobre = new Map(buenas.filter((p) => p.tipo === 'decision' && viven.has(p.acuerdo)).map((p) => [p.acuerdo, p]));
  const conDecision = (a) => { const p = sobre.get(a.id); if (!p) return a; const quien = propuestas.find((x) => x.id === p.id)?.de ?? null, d = decide(a, dia, { texto: p.texto, de: quien, reservado: p.reservado, propuesta: p.id, trato: quien == null ? null : vePersona(quien, contexto(datos).personas).trato }); return d.acuerdo; };
  const actuales = datos.acuerdos ?? [], usados = new Set(actuales.map((a) => a.id));
  const libre = (id) => { let x = id ?? 'acuerdo-1', n = 2; while (usados.has(x)) { x = `${id ?? 'acuerdo'}-${n}`; n += 1; } usados.add(x); return x; };
  const yaEsta = (p) => p.id != null && actuales.find((a) => a.id === p.id && a.junta === junta && a.texto === p.texto);      // dos toques al mismo botón
  const nuevos = buenas.filter((p) => p.tipo === 'nuevo').map((p) => yaEsta(p) || ({ id: libre(p.id), texto: p.texto, responsable: p.responsable?.id ?? null, fecha: p.fecha, junta, creado: dia, cambios: [], cumplido: null, cancelado: null, ...(p.reservado ? { reservado: true } : {}) }));
  return {
    acuerdos: [...actuales.map((a) => (cambia.has(a.id) ? aplica(conDecision(a), cambia.get(a.id)) : conDecision(a))), ...nuevos.filter((a) => !actuales.includes(a))],
    decisiones: buenas.filter((p) => p.tipo === 'decision' && !sobre.has(p.acuerdo)).map((p) => ({ id: p.id, texto: p.texto, ...(p.reservado ? { reservado: true } : {}) })),
    guardados: nuevos.map((a) => a.id), movidos: deTipo('cambio_de_fecha'), cumplidos: deTipo('cumplido'), cancelados: deTipo('cancelacion'), decididos: [...sobre.keys()],
    por_completar: nuevos.filter((a) => a.responsable == null || !a.fecha).map((a) => a.id),
    sin_guardar: revisadas.filter((p) => !buenas.includes(p)).map((p) => p.id),
  };
}

/** Fechas a un toque. Primero la próxima junta, que es donde se va a revisar. Sin repetir. Lo más lejano se escoge en el calendario.
 * Ninguna cae en día de descanso ni en fin de semana, salvo la próxima junta de quien se junta en sábado; si esa cae en descanso, no se ofrece. La que se recorre se llama por su día: si el viernes es 25 de diciembre, dice «El lunes». Si antes hay otro lunes, lleva su número: «El lunes 4». */
export function fechasRapidas(datos, hoy, opciones = {}) {
  const { proxima } = calendario(datos, hoy, opciones), laQueYaTiene = opciones.acuerdo ? enOrden(opciones.acuerdo).pop()?.fecha ?? opciones.acuerdo.fecha : null;      // con el acuerdo, no ofrece la fecha que ya tiene
  const viernes = sumaDias(hoy, (5 - diaSemana(hoy) + 7) % 7), habil = (que, f) => { const x = diaHabil(f); return { que: x === f ? que : `El ${['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes'][diaSemana(x)]}${diasEntre(hoy, x) < 7 ? '' : ` ${+x.slice(8)}`}`, fecha: x }; };
  const lista = [...(!proxima ? [habil('La próxima junta', sumaDias(hoy, 7))] : esDescanso(proxima) ? [] : [{ que: 'La próxima junta', fecha: proxima }]), habil(viernes === hoy ? 'Hoy' : 'El viernes', viernes), { que: 'En dos semanas', fecha: diaHabil(sumaDias(hoy, 14)) }];
  return lista.filter((x, i) => x.fecha !== laQueYaTiene && lista.findIndex((y) => y.fecha === x.fecha) === i).map((x) => ({ ...x, texto: fechaCorta(x.fecha, hoy) }));
}

// ───────────── La respuesta a un recordatorio ─────────────

const YA_QUEDO = /\b(list[oa]s?|hech[oa]s?|quedo|quedaron|terminad[oa]s?|termine|cumplid[oa]s?|entregad[oa]s?|cerrad[oa]s?|ya est(?:a|uvo|an)|ya se hizo|ya lo hice|ok)\b|^ya$/;
/** «lo mandé», «se entregó»: con acento es pasado; sin acento, solo si antes dice «ya» o «se». */
const HIZO = /(?<!\p{L})(?:(?:mandé|envié|mandó|envió)(?!\s+(?!ayer(?!\p{L}))(?:a\s+)?\p{L}+[aei]r(?:l[oa]s?)?(?!\p{L}))|entregué|terminé|acabé|hice|pagué|firmé|subí|entregó|terminó|acabó|hizo|pagó|firmó|subió|(?:mand|envi|entreg|termin|acab|pag|firm)aron|hicieron|hicimos)(?!\p{L})/iu;
const YA_HIZO = /\b(?:ya\s+(?:(?:se|te|me|les?|l[oa]s?)\s+)*(?:mande|envie|entregue|termine|acabe|pague|firme)|se\s+(?:l[oa]s?\s+)?(?:mando|envio|entrego|termino|acabo|pago|firmo))\b/;
const TODAVIA_NO = /\b(no|falta|faltan|casi|todavia|aun|pendiente|necesito|espero|esperando|sigue)\b/;
const YA_NO_VA = /\b(cancelad[oa]s?|se cancel[oa]|ya no va|ya no aplica|no aplica|ya no (?:hace falta|se necesita|es necesari[oa]))\b/;
/** «Llevo 8/10 listas», «8 de 10 listas», «van 3 listas»: todavía no está. «10 de 10 listas», sí. */
const A_MEDIAS = (s) => { if (/\b\d{1,2}\s*(?:%|por ciento)|\b(?:la mitad|una parte|primera parte|un avance)\b/.test(s)) return true; const x = s.match(/\b(\d+)\s*(?:\/|de(?:\s+las|\s+los)?)\s*(\d+)\b/); return x ? +x[1] < +x[2] : /\b(?:llevo|llevamos|van|voy en|vamos en)\s+(?:como\s+)?\d/.test(s); };
const NO_SE_CANCELA = /\b(?:no|ni|tampoco|sin)\s+(?:se\s+|esta\s+|lo\s+|la\s+|ha\s+sido\s+|vamos\s+a\s+|van\s+a\s+)*cancel/;
/** «Fui el viernes», «los vi el lunes»: cuenta un día que ya pasó. «Que hable con ellos el viernes», no. */
const YA_FUE = /(?<!\bque )\b(?:fui|fuimos|vi|vimos|hable|llame|busque|visite|estuve|estuvimos|pase|pagaron|vinieron|vino)\b(?:\s+[a-z]+){0,3}\s+$/;
/** «El 31 de septiembre»: ese mes no tiene ese día. */
const noExiste = (s) => [...s.matchAll(new RegExp(`\\b(\\d{1,2})(?:\\s+de\\s+|\\s+|\\/)(${MES}|0?[1-9]\\b|1[0-2]\\b)`, 'g'))].some(([, d, m]) => +d > new Date(2024, /\d/.test(m) ? +m : cualMes(m), 0).getDate());
/** La fecha que ofrece una respuesta. «No puedo el viernes» no la ofrece; «no puedo el viernes, el lunes sí», sí: el lunes. «No lo tengo hasta el lunes» es el lunes. */
function fechaQueOfrece(d, hoy, opciones) {
  const niega = (x) => /\b(?:no|ni|nunca|tampoco|imposible|dificil|complicado)\b/.test(sinAcentos(x)) && !/\bhasta\b|\bno mas tarde\b|\ba no mas tardar\b/.test(sinAcentos(x)), en = (x) => fechaDicha(x, hoy, opciones);
  const frases = d.split(/[,;:\n]+|\.(?=\s|$)|(?<!\p{L})(?:pero|mejor|sino|aunque|porque|más bien|mas bien)(?!\p{L})/iu).filter((x) => x?.trim());
  const yaFue = (x) => { const y = en(x), z = sinAcentos(x); return !!y?.dice && YA_FUE.test(z.slice(0, z.indexOf(sinAcentos(y.dice)))); };
  if (!frases.some((x) => (niega(x) && en(x)) || yaFue(x))) return en(d);
  const otras = frases.filter((x) => !niega(x) && !yaFue(x)).map(en).filter((x) => x?.fecha);
  return new Set(otras.map((x) => x.fecha)).size === 1 ? otras[0] : null;
}
const DE_LA_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], CUANTOS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis'];
const UN_DIA = new RegExp(`(?<!\\b(?:para|hasta|entre|por)\\s)(?<![a-z])(?:el\\s+)(?:dia\\s+)?(pasado\\s+)?(?:(${DE_LA_SEMANA.join('|')})\\b)?(\\s+pasado\\b)?(?:\\s*\\b(\\d{1,2})\\b(?:(?:\\s+de)?\\s+(${MES})\\b|/(\\d{1,2})\\b)?)?(\\s+(?:de la semana pasada|de esta semana|(?:de|que|proximo|antepasado)\\b))?`, 'g');
/** El día en que quedó, si quien contesta lo dice: «desde el miércoles», «el viernes pasado», «ayer», «el 18 de marzo». Siempre hacia atrás. Null si no lo dice, si nombra dos días o si puede ser más de uno: «el lunes», dicho en lunes. */
export function cuandoDiceQueQuedo(d, hoy) {
  const dias_ = new Set(), pon = (f) => dias_.add(f && esFecha(f) && f <= hoy ? f : null);
  for (const x of d.split(/[,;:\n]+|\.(?=\s|$)|(?<!\p{L})(?:y|pero|aunque)(?!\p{L})/iu)) {
    const s = sinAcentos(x); if (!(YA_QUEDO.test(s.trim()) || HIZO.test(x) || YA_HIZO.test(s) || /^\s*desde\b|\bpasado\b(?! manana)|\bayer\b|\bantier\b/.test(s))) continue;
    let resto = s.replace(/\b(?:antier|anteayer|antes de ayer)\b/g, () => { pon(sumaDias(hoy, -2)); return ' '; }).replace(/\b(?:ayer|anoche)\b/g, () => { pon(sumaDias(hoy, -1)); return ' '; }).replace(/\bhoy\b/g, () => { pon(hoy); return ' '; });
    resto = resto.replace(/\bhace (\d{1,2}|un|dos|tres|cuatro|cinco|seis) dias?\b/g, (_, n) => { pon(sumaDias(hoy, -(+n || CUANTOS.indexOf(n)))); return ' '; });
    for (const [, antes, cual, luego, num, mes, enNumero, mas] of resto.matchAll(UN_DIA)) {
      if (!cual && !num) continue; if (mas && !/semana/.test(mas)) { pon(null); continue; }
      const de = DE_LA_SEMANA.indexOf(cual), hace = (diaSemana(hoy) - de + 7) % 7;
      if (num) { const m = mes ? cualMes(mes) : +enNumero || null, arma = (a, y) => `${a}-${String(y).padStart(2, '0')}-${num.padStart(2, '0')}`, [a, este] = [+hoy.slice(0, 4), +hoy.slice(5, 7)], f = m ? [arma(a, m), arma(a - 1, m)] : [arma(a, este), este > 1 ? arma(a, este - 1) : arma(a - 1, 12)], es = f.find((y) => esFecha(y) && y <= hoy); pon(es && diasEntre(es, hoy) < 180 && (de < 0 || diaSemana(es) === de) ? es : null); }
      else pon(/pasada/.test(mas ?? '') ? sumaDias(hoy, -((diaSemana(hoy) + 6) % 7) - 7 + ((de + 6) % 7)) : hace || antes || luego ? sumaDias(hoy, -(hace || 7)) : null);
    }
  }
  return dias_.size === 1 ? [...dias_][0] : null;
}
const POR_QUE = [['decision', /\b(autoric|autoriz|apruebe|aprob|decid|decision|visto bueno)/], ['persona', /\b(espero a|esperando|depende de|depende que|falta que|necesito que|no me han?\s+(?:pasado|mandado|entregado|contestado|dado respuesta))/],
  ['informacion', /\b(dato|informacion|cotizacion|numeros|archivo|reporte)/], ['tiempo', /\b(tiempo|no he podido|no alcance|no llegue)\b/], ['prioridad', /\b(prioridad|otra cosa|me pidieron)\b/]];
const SALUDO = /^(?:hola|buen[oa]s?|que tal|gracias|ok|va|listo|claro|si|perdon)\b[^\d]{0,40}$/;

/** Dónde empieza lo de cada número en un mensaje escrito a la carrera: «1 listo, 2 no», «1.- ya 2.- el jueves», «1, 2 y 3 listos», «1) ok 2) no». */
function numerosDe(t, cuantos) {
  const marcas = [];
  for (const m of t.matchAll(/\d+/g)) {
    const n = +m[0], antes = t.slice(0, m.index), despues = t.slice(m.index + m[0].length), ultima = marcas.at(-1);
    const recien = !!ultima && /^\s*[.):-]+\s*(?:para\s+)?(?:el|al|el d[ií]a)\s+$/i.test(t.slice(ultima.fin, m.index)), pega = /(?:^|\s)#$/.test(antes) && n >= 1 && n <= cuantos;
    if (recien) continue;      // «2. el 20»: es la fecha del 2, no otro número
    if (pega) { marcas.push({ n, inicio: m.index, fin: m.index + m[0].length }); continue; }
    if (m[0].length > 2 || /[$\d/#.,-]$/.test(antes.replace(/(?:^|\s)#$/, '')) && /\S$/.test(antes) && !/[,;.]$/.test(antes) || /\d[.,]$/.test(antes) || /^(?:[/%]|[.,:]\d)/.test(despues) || new RegExp(`^\\s*(?:de\\s(?!hoy\\b|ma[nñ]ana\\b)|d[ií]as?\\b|semanas?\\b|mil\\b|por ciento|horas?\\b|hrs\\b|cajas?\\b|piezas?\\b|tarimas?\\b|[ap]\\.?m\\b|(?:${MES})\\b)`, 'i').test(despues)) continue;
    const orilla = /(?:^|[\n,;.:!?])\s*(?:y\s+)?(?:el |la |lo del |del )?#?$/i.test(antes) || /\sy\s+(?:el |la |lo del |del )?#?$/i.test(antes), firme = /^\s*(?:\.-|[.):-])(?!\d)/.test(despues) && /(?:^|\s)$/.test(antes) && (orilla || !/(?:^|\s)(?:el|al|del|d[ií]a|para|p\/)\s+$/i.test(antes));
    const sigue = !!ultima && n === ultima.n + 1 && /\s$/.test(antes) && !/\b(?:el|al|los|las|a|en|de|son|como|d[ií]a|para|unos|unas|por|otros|otras|faltan?)\s+$/i.test(antes), enLista_ = !!ultima && /^\s*(?:,|y|e|,\s*y|\)|-|al)?\s*$/i.test(t.slice(ultima.fin, m.index));
    if (n >= 1 && (n <= cuantos ? orilla || firme || sigue || enLista_ : orilla && /^\s*(?:[.):-]|\s|$)/.test(despues) || firme) || (!ultima && n >= 1 && n <= cuantos && /^\s*(?:$|[,;.]|y\s)/.test(despues))) marcas.push({ n, inicio: m.index, fin: m.index + m[0].length });
  }
  return marcas;
}
// El encabezado de cada mensaje cuando se copian varios de WhatsApp: «[12/09/23, 10:15:22 a.m.] Martín Barajas: »
const ENCABEZADO = /^\[?\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?\]?\s*(?:-\s*)?[^:\n]{1,40}:\s*/gimu;
/** «Ya quedó todo menos el 3» y «1 listo, los demás el viernes», con sus números. */
function menosUno(t, n) {
  const de = (x) => new Set((x.match(/\d+/g) ?? []).map(Number)), otros = (ya) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => !ya.has(i)).join(', ');
  const m = t.match(/^(.*?\btod[oa]s?\b.*?)\b(?:menos|excepto|salvo)\s+((?:(?:el|la|los|y)\s+|[\d,]+\s*)+)\.?\s*$/i); if (m) { const no = de(m[2]), si = otros(no); return no.size && si ? { t: `${si} ${/\bno\b/i.test(m[1]) ? 'no' : 'listos'}\n${[...no].join(', ')} sigue pendiente`, cita: t.trim().replace(/\.$/, '') } : { t }; }
  return { t: t.replace(/[,;.\s]+(?:y\s+)?(?:los|las)\s+(?:demás|demas|otros|otras)\s+/i, (x, i) => { const si = otros(new Set(numerosDe(t.slice(0, i), n).map((y) => y.n))); return si ? `\n${si} ` : x; }) };
}
/**
 * Lee «1 listo, 2 para el viernes, 3 me falta la autorización» contra los pendientes numerados del recordatorio.
 * Devuelve { respuestas: [{ numero, acuerdo, que: 'cumplido'|'fecha'|'sigue'|'cancelado', fecha, quedo, misma_fecha, detiene, dice }], sin_leer: [textos], sin_respuesta: [números] }. Son propuestas: la persona confirma cada una.
 * `quedo` solo sale en lo cumplido, y solo si dijo qué día: «quedó desde el miércoles».
 */
export function leeRespuesta(texto, numerados, hoy, { proxima = null, personas = [] } = {}) {
  // «1,2 y 3 listos»: la coma pegada separa números, no es un decimal
  const junto = menosUno(String(texto ?? '').normalize('NFC').replace(ENCABEZADO, ''), numerados.length), t = junto.t.trim().replace(/(?<=^|[\n;.]\s*|(?<!\p{L})(?:el|los)\s+|\d,\s?)(\d{1,2}),(?=(\d{1,2})(?!\d))/gu, (x, a, b) => (+b === +a + 1 ? `${a}, ` : x)), limpia = (x) => x.replace(/^(?:\s|[,;:.)-])+/, '').replace(/(?:[\s,;.]|\sy)+$/i, ''), todos = numerados.map((_, i) => i + 1);
  if (!t) return { respuestas: [], sin_leer: [], sin_respuesta: todos };
  const marcas = numerados.length === 1 && !/^#?1(?:\s|[.):-])/.test(t) ? [] : numerosDe(t, numerados.length), respuestas = [], sin_leer = [];
  let trozos = marcas.map((m, i) => ({ numero: m.n, dice: limpia(t.slice(m.fin, (marcas[i + 1]?.inicio ?? t.length)).replace(/[\s,;.](?:y\s+)?(?:el|la|lo del|del)?\s*#?\s*$/i, marcas[i + 1] ? '' : '$&')) }));
  const inicio = marcas.length ? limpia(t.slice(0, marcas[0].inicio).replace(/#\s*$/, '')) : '';
  if (!trozos.length && numerados.length === 1) trozos = [{ numero: 1, dice: limpia(t) }];
  if (!trozos.length) return { respuestas: [], sin_leer: [t], sin_respuesta: todos };
  if (inicio && !trozos[0].dice && (YA_QUEDO.test(sinAcentos(inicio)) || TODAVIA_NO.test(sinAcentos(inicio)) || YA_NO_VA.test(sinAcentos(inicio)))) for (const x of trozos) { if (x.dice) break; x.dice = inicio; }      // «Ya quedaron 1 y 2»
  else if (inicio && !SALUDO.test(sinAcentos(inicio))) sin_leer.push(inicio);
  for (let i = trozos.length - 2; i >= 0; i -= 1) if (!trozos[i].dice) trozos[i].dice = trozos[i + 1].dice;      // «1 y 2 listos»
  for (const { numero, dice: d } of trozos) {
    const acuerdo = numerados[numero - 1];
    if (!acuerdo || !d) { sin_leer.push(`${numero} ${d}`.trim()); continue; }
    if (/^s[ií]$/i.test(d)) { sin_leer.push(numerados.length === 1 ? d : `${numero} ${d}`); continue; }      // «sí» no dice si ya se hizo o si lo va a hacer
    const s = sinAcentos(d), dicha = fechaQueOfrece(d, hoy, { proxima }), f = dicha?.fecha ?? null, hizo = HIZO.test(d) || YA_HIZO.test(s), quedo = (YA_QUEDO.test(s) || hizo || /[✅✔👍]/u.test(d)) && !TODAVIA_NO.test(s) && !A_MEDIAS(s);
    // «ya quedó para el jueves» da una fecha; «ya quedó el jueves» dice que está hecho
    const paraEse = !!f && /(?:\b(?:para|pal?|hasta|a mas tardar|antes de)|\bp\/)\s*(?:el |la )?$/.test(s.slice(0, s.indexOf(sinAcentos(dicha.dice)))) || /^(?:para|pal?|p\/)/.test(sinAcentos(dicha?.dice ?? ''));
    const quiso = YA_NO_VA.test(s) && !NO_SE_CANCELA.test(s) ? 'cancelado' : quedo && (!f || (f <= hoy && !paraEse) || ((hizo || /\b(?:ya|desde)\b/.test(s)) && !paraEse)) ? 'cumplido' : f ? 'fecha' : 'sigue';
    const misma = quiso === 'fecha' && f === acuerdo.fecha && !acuerdo.atrasado, que = misma ? 'sigue' : quiso;      // «2 para el viernes», y ya era para el viernes
    if (que === 'sigue' && !misma && noExiste(s)) { sin_leer.push(numerados.length === 1 ? d : `${numero} ${d}`); continue; }
    const antes = acuerdo.detiene, quien = nombrada(d, personas); let por = que === 'cumplido' || que === 'cancelado' ? null : POR_QUE.find(([, re]) => re.test(s))?.[0] ?? null, de = DETIENE[por]?.pide && quien !== acuerdo.responsable?.id ? quien : null;
    // si no dice qué lo detiene, o no dice de quién, se queda lo que ya se sabía. `heredado` avisa que la persona no lo dijo
    const heredado = que === 'sigue' && !por && !!antes?.que; if (que === 'sigue' && !por && antes) { por = antes.que; de = antes.de?.id ?? null; } else if (por && de == null && antes?.que === por) de = antes.de?.id ?? null;
    const quedoEl = que === 'cumplido' ? cuandoDiceQueQuedo(d, hoy) : null;
    respuestas.push({ numero, acuerdo, que, fecha: que === 'fecha' ? f : null, ...(quedoEl ? { quedo: quedoEl } : {}), ...(misma ? { misma_fecha: f } : {}), detiene: que === 'cumplido' || que === 'cancelado' ? null : { que: por, de, texto: conPunto(mayuscula(junto.cita ?? d)), ...(heredado ? { heredado } : {}) }, dice: junto.cita ?? d });
  }
  const dichos = new Set(trozos.map((x) => x.numero));
  return { respuestas, sin_leer, sin_respuesta: todos.filter((n) => !dichos.has(n)) };
}

// ───────────── Lo que la persona hace con un acuerdo ─────────────
// Todas devuelven { acuerdo, error }: el acuerdo ya cambiado, o el mismo y la razón en `error`. No cambian el que reciben.

const bien = (acuerdo) => ({ acuerdo, error: null });
const mal = (acuerdo, error) => ({ acuerdo, error });
const cerrado = (a) => (a.cancelado ? 'Este acuerdo ya no va.' : a.cumplido ? 'Este acuerdo ya se cumplió.' : null);

/** `como` dice cuándo quedó, si no fue hoy: { quedo: el día } o { a_tiempo: true|false }. */
export const cumple = (a, hoy, nota = '', como = {}) => (cerrado(a) ? mal(a, cerrado(a)) : bien({ ...a, cumplido: { dia: hoy, nota: String(nota ?? '').trim() || null, ...comoQuedo(como, hoy) } }));
export function cancela(a, hoy, motivo) {
  if (cerrado(a)) return mal(a, cerrado(a));
  const m = String(motivo ?? '').trim();
  return m ? bien({ ...a, cancelado: { dia: hoy, motivo: m } }) : mal(a, 'Escribe por qué ya no va. El motivo sale en la minuta.');
}
/** Otra fecha. A la tercera hay que decir qué lo detiene, si nadie lo ha dicho desde la última: regresa `pide: 'motivo'`. */
export function mueve(a, hoy, fecha, detiene = null) {
  if (cerrado(a)) return mal(a, cerrado(a));
  if (!esFecha(a.fecha)) return mal(a, 'Este acuerdo todavía no tiene fecha. Ponle la primera.');
  if (!esFecha(fecha)) return mal(a, 'Escoge una fecha.');
  if (fecha < hoy) return mal(a, 'Esa fecha ya pasó.');
  const rige = enOrden(a).pop()?.fecha ?? a.fecha;
  if (fecha === rige) return mal(a, 'Es la misma fecha que ya tiene.');
  if (a.creado === hoy && !(a.cambios ?? []).length) { const b = cambiaFecha(a, hoy, fecha); return bien(dice(detiene) ? conAvance(b, hoy, detiene) : b); }
  const van = fechasNuevas(a, hoy);
  if (fecha > rige && van.pide && !dice(detiene)) return { acuerdo: a, pide: 'motivo', error: `Con esta fecha van ${EN_LETRA[van.con_esta] ?? van.con_esta} cambios. Escoge qué lo ha detenido para poder guardarla.` };
  const b = conCambio(a, hoy, fecha);
  return bien(dice(detiene) ? conAvance(b, hoy, detiene) : b);
}
/** Cuántas veces se ha pospuesto antes de hoy, cuántas irían con otra, y si ya toca decidir en lugar de mover. */
export function fechasNuevas(a, hoy) {
  const antes = enOrden(a).filter((c) => c.dia !== hoy), ultimo = antes[antes.length - 1]?.dia ?? null;
  let rige = a.fecha, van = 0;
  for (const c of antes) { if (c.fecha > rige) van += 1; rige = c.fecha; }
  const dicho = (a.avances ?? []).some((x) => x.dia > ultimo && dice(x));
  const yaDecidieron = (a.decisiones ?? []).some((x) => x.dia === hoy);      // si hoy se decidió, lo que toca es justamente darle fecha
  return { van, con_esta: van + 1, decide: van >= FECHAS_SIN_MOTIVO && !yaDecidieron, pide: van >= FECHAS_SIN_MOTIVO && !dicho && !yaDecidieron };
}
/** Sigue pendiente: guarda lo que se dijo y qué lo detiene, sin tocar la fecha. En blanco también cuenta como contestado, y se conserva lo que ya se sabía. */
export function avanza(a, hoy, x = {}) {
  if (cerrado(a)) return mal(a, cerrado(a));
  return bien(conAvance(a, hoy, x));
}
/** Lo toma otra persona. La fecha y los cambios se quedan como están. */
export function traspasa(a, hoy, responsable, x = null) {
  if (cerrado(a)) return mal(a, cerrado(a));
  if (responsable == null || responsable === '') return mal(a, 'Escoge a la persona que lo toma.');
  if (a.responsable == null || a.responsable === '') return completa(a, hoy, { responsable });
  if (a.creado === hoy && !(a.traspasos ?? []).length) return a.responsable === responsable ? mal(a, 'Esa persona ya lo trae.') : bien({ ...a, responsable });      // se acaba de acordar: es corregir, no pasárselo a otro
  const antes = porDia(a.traspasos).filter((t) => t.dia !== hoy), lleva = porDia(a.traspasos).pop()?.responsable ?? a.responsable;
  if (lleva === responsable) return mal(a, 'Esa persona ya lo trae.');
  const regresa = (antes[antes.length - 1]?.responsable ?? a.responsable) === responsable, b = { ...a, traspasos: regresa ? antes : [...antes, { dia: hoy, responsable }] };
  return bien(dice(x) ? conAvance(b, hoy, x) : b);
}
/** Lo escribe de otro modo o lo recorta al primer paso. El texto anterior se queda en la historia, y en las minutas que ya pasaron. */
export function reescribe(a, hoy, texto) {
  if (cerrado(a)) return mal(a, cerrado(a));
  const t = String(texto ?? '').trim(), antes = (a.textos ?? []).filter((x) => x.dia !== hoy);
  if (!t) return mal(a, 'Escribe qué se va a hacer.');
  if (t === (porDia(a.textos).pop()?.texto ?? a.texto)) return bien(a);
  return bien(a.creado === hoy ? { ...a, texto: t } : { ...a, textos: [...antes, { dia: hoy, texto: t }] });
}
/** Lo reservado no sale en la junta. Guarda el día, para que las minutas que ya pasaron se queden como salieron. */
export const reserva = (a, hoy, si = true) => bien(a.creado === hoy ? { ...a, reservado: !!si, reservas: [] } : { ...a, reservas: [...(a.reservas ?? []).filter((x) => x.dia !== hoy), { dia: hoy, si: !!si }] });
/** Marca como reservada una decisión que ya estaba guardada, o le quita la marca. Recibe un acuerdo o una junta y devuelve el mismo, con esa decisión cambiada. */
export const reservaDecision = (x, texto, si = true) => ({ ...x, decisiones: (x.decisiones ?? []).map((y) => { if (y.texto !== texto) return y; const { reservado, ...z } = y; return si ? { ...z, reservado: true } : z; }) });
/** Lo que se decidió sobre un acuerdo. Va en la minuta como decisión de la junta y el acuerdo deja de esperar. `trato` es cómo se le dice a quien decidió. */
export function decide(a, hoy, { texto, de = null, trato: quien = null, reservado = false, propuesta = null } = {}) {
  if (cerrado(a)) return mal(a, cerrado(a));
  const t = String(texto ?? '').trim(); if (!t) return mal(a, 'Escribe qué se decidió.');
  // en una junta se puede decidir más de una cosa de lo mismo: se suman, sin repetir
  const b = { ...a, decisiones: [...(a.decisiones ?? []).filter((x) => x.dia !== hoy || x.texto !== t), { dia: hoy, texto: t, de, ...(reservado ? { reservado: true } : {}), ...(propuesta != null ? { propuesta } : {}) }] };
  return bien(conAvance(b, hoy, { texto: reservado ? YA_SE_DECIDIO : diceDecision(t, quien) }));      // lo que se dijo sale en la junta; una decisión reservada, no
}
/** Cambia la nota de algo que ya se cumplió, sin tocar el día en que se cumplió. */
export const anotaCierre = (a, hoy, nota) => (!a.cumplido ? mal(a, 'Este acuerdo todavía no se cumple.') : bien({ ...a, cumplido: { ...a.cumplido, nota: String(nota ?? '').trim() || null, nota_dia: hoy, notas: [...(a.cumplido.notas ?? (a.cumplido.nota ? [{ dia: a.cumplido.nota_dia ?? a.cumplido.dia, nota: a.cumplido.nota }] : [])).filter((x) => x.dia !== hoy), { dia: hoy, nota: String(nota ?? '').trim() || null }] } }));
export function completa(a, hoy, { responsable = null, fecha = null } = {}) {
  if (cerrado(a)) return mal(a, cerrado(a));
  const falta = [...(a.responsable == null || a.responsable === '' ? ['responsable'] : []), ...(esFecha(a.fecha) ? [] : ['fecha'])];
  if (!falta.length) return mal(a, 'A este acuerdo no le falta nada.');
  if (falta.includes('fecha') && fecha != null && (!esFecha(fecha) || fecha < hoy)) return mal(a, 'Escoge una fecha de hoy en adelante.');
  const b = { ...a, responsable: falta.includes('responsable') ? responsable : a.responsable, fecha: falta.includes('fecha') ? fecha : a.fecha };
  const listo = b.responsable != null && b.responsable !== '' && esFecha(b.fecha);
  const faltaba = a.nacio_sin ?? falta;      // si se completa en dos pasos, se acuerda de todo lo que le faltaba
  if (a.creado !== hoy) { const puso = falta.filter((dato) => (dato === 'fecha' ? esFecha(b.fecha) : b.responsable != null && b.responsable !== '')).map((dato) => ({ dia: hoy, dato })); if (puso.length && (!listo || a.a_medias)) b.a_medias = [...(a.a_medias ?? []), ...puso]; }
  if (!listo) return bien({ ...b, nacio_sin: faltaba });
  delete b.nacio_sin;
  return bien(a.creado !== hoy ? { ...b, completado: { dia: hoy, faltaba } } : b);
}
/** Lo vuelve a abrir. Si se cerró hoy, no deja rastro; si se cerró antes, las minutas de esos días lo siguen dando por cerrado. */
export function reabre(a, hoy) {
  const cierre = a.cancelado ?? a.cumplido; if (!cierre) return mal(a, 'Este acuerdo sigue pendiente.');
  const b = { ...a, cumplido: null, cancelado: null };
  return bien(cierre.dia === hoy ? b : { ...b, reaperturas: [...(a.reaperturas ?? []), { dia: hoy, cumplido: a.cancelado ? null : a.cumplido, cancelado: a.cancelado ?? null }] });
}
