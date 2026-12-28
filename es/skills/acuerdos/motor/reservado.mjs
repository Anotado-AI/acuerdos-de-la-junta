// Lo reservado no sale de la app abierta en la computadora: aquí se decide qué viaja a un celular, qué puede cambiar desde ahí y qué puede imprimir una orden.
import { esReservado, sumaDias, tapaDecision, YA_SE_DECIDIO } from './acuerdos.js';
import { iguales } from './comun.js';
import { NoSeGuardo } from './guarda.mjs';

// Si un acuerdo que hoy es reservado pudo salir en la minuta de esa junta. Solo es seguro que no salió si ya era reservado desde antes de la junta y nunca se le quitó
const pudoSalir = (a, j) => esReservado(a) && a.creado <= j.fecha && !(a.creado < j.fecha && esReservado(a, sumaDias(j.fecha, -1)) && !(a.reservas ?? []).some((x) => x.dia >= j.fecha && !x.si));
const reservadas = (x) => (x?.decisiones ?? []).filter((y) => y.reservado), sinReservadas = (x) => (reservadas(x).length ? { ...x, decisiones: x.decisiones.filter((y) => !y.reservado), ...(x.avances ? { avances: x.avances.map((y) => ({ ...y, texto: tapaDecision(x, y.texto) })) } : {}) } : x);
const minutaDelicada = (d, j) => !!j.mandada && (reservadas(j).length > 0 || d.acuerdos.some((a) => pudoSalir(a, j) || reservadas(a).some((x) => x.dia <= j.fecha && !d.juntas.some((k) => k.serie === j.serie && k.fecha >= x.dia && k.fecha < j.fecha))));
// Lo que sí viaja de la raíz de los datos y de cada junta. Lo demás, como las notas o una clave que se agregue después, se queda en la computadora: así algo nuevo no enseña lo reservado sin que nadie lo haya revisado
const VIAJAN = new Set(['version', 'creado', 'guardado', 'serie', 'ritmo', 'sin_junta', 'personas', 'juntas', 'acuerdos', 'recordatorios']), DE_LA_JUNTA = new Set(['id', 'serie', 'fecha', 'asistentes', 'faltaron', 'cerrada', 'al_final', 'decisiones', 'mandada']);
const parte = (x, claves, viaja) => Object.fromEntries(Object.entries(x).filter(([k]) => claves.has(k) === viaja));
/** Lo que ve un celular: sin lo reservado, sin las notas y sin el texto de la minuta mandada que pudo llevar algo que hoy es reservado. Es también lo único que puede imprimir una orden. */
export const paraCelular = (d) => ({
  ...parte(d, VIAJAN, true), acuerdos: d.acuerdos.filter((a) => !esReservado(a)).map(sinReservadas), por_revisar: null, en_celular: true,
  juntas: d.juntas.map((j) => ({ ...sinReservadas(parte(j, DE_LA_JUNTA, true)), ...(minutaDelicada(d, j) ? { mandada: { dia: j.mandada.dia, texto: null, enviado: null, solo_en_computadora: true } } : {}) })),
});
/** Lo que no se le enseñó al celular se queda donde estaba y lo nuevo va al final. Si lo nuevo trae el id de algo oculto se le da otro, porque en el celular no se podía saber que ya existía. */
function conLoOculto(antes, llegan, oculto) {
  const quedan = [...llegan], usados = new Set([...antes, ...llegan].map((x) => x.id)), ocultos = new Set(antes.filter(oculto).map((x) => x.id));
  const sale = antes.flatMap((a) => { if (oculto(a)) return [a]; const i = quedan.findIndex((x) => x.id === a.id); return i < 0 ? [] : quedan.splice(i, 1); });
  const otro = (id) => { let n = 2; while (usados.has(`${id}-${n}`)) n += 1; usados.add(`${id}-${n}`); return `${id}-${n}`; };
  return [...sale, ...quedan.map((x) => (ocultos.has(x.id) ? { ...x, id: otro(x.id) } : x))];
}
/** Lo que guardó un celular, con lo que no se le enseñó otra vez en su lugar. */
export function desdeCelular(antes, d) {
  if (d.por_revisar) throw new NoSeGuardo('solo_en_computadora', 'Las notas de la junta se leen en la computadora, y desde el celular no se guardan. Aquí puedes anotar cada acuerdo a mano.');
  const eran = new Map(antes.juntas.map((j) => [j.id, j])), habia = new Map(antes.acuerdos.map((a) => [a.id, a]));
  const dicho = (era, y) => { const x = (era.avances ?? []).find((z) => z.dia === y.dia); return x && y.texto === YA_SE_DECIDIO ? { ...y, texto: x.texto } : y; };
  const acuerdo = (a) => { const era = habia.get(a.id), suyas = reservadas(era); return suyas.length && !esReservado(era) ? { ...a, decisiones: [...suyas, ...(a.decisiones ?? [])], ...(a.avances ? { avances: a.avances.map((y) => dicho(era, y)) } : {}) } : a; };
  const junta = (viene) => { const era = eran.get(viene.id); if (!era) return viene; const j = { ...parte(viene, DE_LA_JUNTA, true), ...parte(era, DE_LA_JUNTA, false) }, conDecisiones = era.decisiones || j.decisiones ? { ...j, decisiones: conLoOculto(era.decisiones ?? [], j.decisiones ?? [], (x) => x.reservado) } : j; return minutaDelicada(antes, era) && typeof j.mandada?.texto !== 'string' ? { ...conDecisiones, mandada: era.mandada } : conDecisiones; };
  return { ...parte(d, VIAJAN, true), por_revisar: null, ...parte(antes, VIAJAN, false), juntas: Array.isArray(d.juntas) ? d.juntas.map(junta) : d.juntas, acuerdos: conLoOculto(antes.acuerdos, (d.acuerdos ?? []).map(acuerdo), (a) => esReservado(a)) };
}
/**
 * Cómo estaba cada cosa antes del primer cambio que se le hizo hoy desde un celular. Un celular no recibe `anotado`, y sin esto el guardado le rechazaría «Deshacer».
 * Vive en la memoria del servidor: al cerrar la app se olvida, igual que al otro día.
 */
export function memoriaDeCelulares() {
  let dia = null, antes = {}; const deHoy = (hoy) => { if (hoy !== dia) { dia = hoy; antes = {}; } return antes; }, piezas = (d) => new Map(['acuerdos', 'juntas'].flatMap((k) => d[k].map((x) => [`${k}/${x.id}`, x])));
  return { deHoy, apunta(hoy, d, n) { const l = deHoy(hoy), era = piezas(d), es = piezas(n); for (const k of new Set([...era.keys(), ...es.keys()])) if (!(k in l) && !iguales(era.get(k), es.get(k))) l[k] = era.has(k) ? { era: era.get(k) } : {}; } };
}
const loOculto = (d) => JSON.stringify([d.acuerdos.filter((a) => esReservado(a)), d.acuerdos.flatMap(reservadas), d.juntas.flatMap((j) => [...reservadas(j), ...(minutaDelicada(d, j) ? [j.mandada] : []), ...Object.values(parte(j, DE_LA_JUNTA, false))]), { por_revisar: null, ...parte(d, VIAJAN, false) }]);
/** Cuántos hay, para decirlo sin enseñar qué dicen: los acuerdos, y las decisiones de lo que sí se ve. */
export const cuentaReservados = (d) => ({ acuerdos: d.acuerdos.filter((a) => esReservado(a)).length, decisiones: [...d.juntas, ...d.acuerdos.filter((a) => !esReservado(a))].flatMap(reservadas).length });
/** Desde un celular solo se deshace lo que ahí se ve. Si no, deshacer podría quitarle a un acuerdo la marca de reservado y enseñarlo. */
export const deshaceCelular = (ahora, antes) => { if (loOculto(ahora) !== loOculto(antes)) throw new NoSeGuardo('solo_en_computadora', 'Ese cambio se deshace en la computadora.'); };
