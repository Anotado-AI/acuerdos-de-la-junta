// Cómo se aplica a los datos lo que la persona anota.
// Funciones puras, igual que motor/acuerdos.js. En registro.js está la lista de lo que se puede anotar.
import * as L from '../motor/acuerdos.js';

const HACE = {
  cumple: (a, hoy, p) => L.cumple(a, hoy, p.nota, p), cancela: (a, hoy, p) => L.cancela(a, hoy, p.motivo), mueve: (a, hoy, p) => L.mueve(a, hoy, p.fecha, p.detiene), avanza: (a, hoy, p) => L.avanza(a, hoy, p.detiene),
  traspasa: (a, hoy, p) => L.traspasa(a, hoy, p.responsable, p.detiene), reescribe: (a, hoy, p) => L.reescribe(a, hoy, p.texto), completa: (a, hoy, p) => L.completa(a, hoy, p), reserva: (a, hoy, p) => L.reserva(a, hoy, p.si), reabre: (a, hoy) => L.reabre(a, hoy),
  decide: (a, hoy, p) => L.decide(a, hoy, p), nota: (a, hoy, p) => L.anotaCierre(a, hoy, p.nota),
};
/** Hace los pasos uno tras otro. Si uno no se puede, no hace ninguno y dice por qué. */
export function haz(a, hoy, pasos) {
  let b = a;
  for (const p of pasos) { const r = HACE[p.que](b, hoy, p); if (r.error) return { ...r, acuerdo: a }; b = r.acuerdo; }
  return { acuerdo: b, error: null };
}

/** Los cambios de una captura: casi siempre uno; al leer la respuesta de alguien, varios. */
export const cambiosDe = (x) => (x.clase !== 'cambios' ? [] : x.datos.varios ?? [x.datos]);
/** Los pasos sin la marca de reservado, que se pone y se quita solo con su propio botón. */
export const sinLaMarca = (pasos) => pasos.filter((p) => p.que !== 'reserva');
/** Las capturas sin lo que después se quitó de un acuerdo. Lo que se anotó de otros en la misma captura se queda, y también la marca de reservado. */
export function sinLoQuitado(capturas) {
  return capturas.reduce((l, x) => {
    if (x.clase !== 'quita') return [...l, x];
    return l.flatMap((y) => {
      if (y.dia !== x.dia || y.clase !== 'cambios') return [y]; const son = cambiosDe(y), quedan = son.map((z) => (z.acuerdo !== x.datos.acuerdo || !sinLaMarca(z.pasos).length ? z : { ...z, pasos: z.pasos.filter((p) => p.que === 'reserva') })).filter((z) => z.pasos.length);
      return !quedan.length ? [] : quedan.every((z, i) => z === son[i]) && quedan.length === son.length ? [y] : [{ ...y, datos: y.datos.varios ? { varios: quedan } : quedan[0] }];
    });
  }, []);
}

/** Los datos con toda la gente que nombran sus acuerdos, aunque no vaya a la junta. */
export function conQuien(d, gente) {
  const estan = new Set(d.personas.map((p) => p.id)), faltan = new Set(d.acuerdos.flatMap((a) => [a.responsable, ...(a.traspasos ?? []).map((t) => t.responsable), ...(a.avances ?? []).map((y) => y.de)]).filter((id) => id != null && !estan.has(id)));
  return faltan.size ? { ...d, personas: [...d.personas, ...gente.filter((p) => faltan.has(p.id))] } : d;
}
/** Los datos con una captura más. `gente` es toda la empresa, por si el acuerdo quedó en manos de alguien que no va a la junta. */
export function aplica(datos, x, hoy, junta, gente = []) {
  const enJunta = (cambia) => ({ ...datos, juntas: datos.juntas.map((j) => (j.id === (x.datos.junta ?? junta) ? cambia(j) : j)) });
  if (x.clase === 'cambios') { const pasos = new Map(cambiosDe(x).map((y) => [y.acuerdo, y.pasos])); return conQuien({ ...datos, acuerdos: datos.acuerdos.map((a) => (pasos.has(a.id) ? haz(a, hoy, pasos.get(a.id)).acuerdo : a)) }, gente); }
  if (x.clase === 'propuesta') {
    const p = x.datos.propuesta, sabe = gente.length ? { ...datos, personas: gente } : datos, g = L.guardaPropuestas(sabe, [{ ...p, estado: 'confirmada' }], junta, hoy);
    return conQuien({ ...datos, acuerdos: g.acuerdos, juntas: g.decisiones.length ? datos.juntas.map((j) => (j.id === junta ? { ...j, decisiones: [...(j.decisiones ?? []).filter((y) => !g.decisiones.some((z) => z.id === y.id)), ...g.decisiones] } : j)) : datos.juntas }, gente);
  }
  if (x.clase === 'cierra') return enJunta((j) => ({ ...j, cerrada: true, faltaron: x.datos.faltaron, asistentes: [...j.asistentes, ...j.faltaron].filter((id) => !x.datos.faltaron.includes(id)) }));
  if (x.clase === 'manda') return enJunta((j) => ({ ...j, mandada: { dia: hoy, texto: x.datos.texto, enviado: x.datos.enviado ?? null, cual: x.datos.cual ?? null, a_mano: !!x.datos.a_mano } }));
  return datos;
}

/** Quiénes no vinieron hoy. Se guarda al marcarlo, para que no se pierda si a media junta se abre otra app. */
export const losQueFaltaron = (deHoy) => deHoy.filter((x) => x.clase === 'falta').reduce((l, { datos: { persona, no_vino } }) => [...l.filter((id) => id !== persona), ...(no_vino ? [persona] : [])], []);

/** En qué va la junta de hoy. La pantalla «Hoy» ofrece un solo botón, el que toca. Si se volvió a abrir después de mandar la minuta, sigue abierta. */
export function momento({ repaso: r, junta, capturas, corregida = false }) {
  if (junta?.cerrada) return junta.mandada ? (corregida ? 'corregida' : 'mandada') : 'cerrada';      // si algo cambió después de mandarla, conviene mandarla otra vez
  if (capturas.some((x) => ['propuesta', 'fuera', 'notas'].includes(x.clase))) return 'apuntando';
  return !r.total ? 'sin_repaso' : !r.vistos ? 'repaso' : r.faltan ? 'a_medias' : 'repasado';
}
/** Lo que se dejó para platicarlo al final del repaso. */
export const losDelFinal = (deHoy) => [...new Set(deHoy.filter((x) => x.clase === 'final').map((x) => x.datos.acuerdo))];

/** Lo que salió de leer unas notas, separado: lo que parece acuerdo y lo que no se tomó, con su porqué. */
/** Los acuerdos que siguen vivos, como los pide la lectura de notas para saber de cuál habla un cambio de fecha. */
export const losVivos = (datos, hoy) => L.acuerdosAl(datos, hoy).filter((x) => x.estado === 'abierto' || x.estado === 'por_completar').map((x) => ({ id: x.id, texto: x.texto, ...(x.reservado ? { reservado: true } : {}) }));
export const separa = (renglones) => ({
  propuestas: renglones.filter((p) => p.parece),
  no_tomados: renglones.filter((p) => !p.parece && !p.ruido).map((p) => ({ cita: p.cita, motivo: p.por_que, texto: p.texto, responsable: p.responsable, fecha: p.fecha, ...(p.reservado ? { reservado: true } : {}) })),
});
