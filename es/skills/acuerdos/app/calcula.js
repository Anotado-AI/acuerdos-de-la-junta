// Lo que reciben las pantallas: los datos de un día, ya contados.
// Las pantallas no cuentan nada: todas las cifras salen de aquí, y aquí salen de motor/acuerdos.js.
//
//   datos, hoy        los de motor/acuerdos.js, en la fecha que se está viendo
//   junta             el id de la junta de ese día, o null
//   deHoy             lo que se anotó en ella, como en registro.js
//   gente             a quién se puede escoger: { id, nombre, trato?, puesto, area, comite, nueva? }
//   empresa           su nombre, para lo que se imprime
//   apuntes, lee      las notas que ya vienen puestas, y cómo se leen las que se pegan: lee(texto, c) → { propuestas, no_tomados, propias }
//   idNuevo, numera   el id del próximo acuerdo escrito a mano, y [{ id, nombre }] para la gente que se agrega
//   minuta            la minuta de una junta por su id, si no basta con L.minuta
// Lo demás que se mande pasa igual: `desde`, si las fechas que se ofrecen empiezan otro día; `historia`, si las juntas de antes también se cierran y se mandan.

import * as L from '../motor/acuerdos.js';
import { losDelFinal, losQueFaltaron, momento } from './anota.js';

const sinAnio = { anio: false };
/** Una función que recuerda lo que ya calculó para cada clave. */
export const una = (fn) => { const ya = new Map(); return (k) => { if (!ya.has(k)) ya.set(k, fn(k)); return ya.get(k); }; };

/** Lo reservado, sin decir qué es, para las pantallas que enseñan todos los acuerdos. Los datos del paquete ya llegan tapados, con su lista en `tapados`; si llegan sin tapar, se tapan aquí. `aLaVista(id)` dice cuáles pidió ver la persona. */
export function tapaReservados(e, aLaVista) {
  if (e.tapados) return e;
  const tapados = new Set([...e.vistos.values()].filter((x) => x.reservado && !aLaVista(x.id)).map((x) => x.id)); if (!tapados.size) return e;
  const datos = { ...e.datos, acuerdos: e.datos.acuerdos.map((a) => (!tapados.has(a.id) ? a : { ...a, texto: 'Un acuerdo reservado.', tema: null, liga: null, textos: [], decisiones: [], avances: [], cumplido: a.cumplido && { ...a.cumplido, nota: null, notas: null }, cancelado: a.cancelado && { ...a.cancelado, motivo: 'Reservado.' }, reservado: true, reservas: [] })) };
  return Object.assign(Object.create(e), { datos, tapados, vistos: new Map(L.acuerdosAl(datos, e.hoy).map((x) => [x.id, x])), acuerdos: L.acuerdosPorEstado(datos, e.hoy) });
}

export function calcula(d) {
  const { datos, hoy, junta, deHoy } = d, vistos = L.acuerdosAl(datos, hoy), r = L.repaso(datos, hoy), estaJunta = datos.juntas.find((j) => j.id === junta) ?? null, larga = L.fechaLarga(hoy, sinAnio);
  const minuta = d.minuta ?? una((id) => L.minuta(datos, hoy, { junta: id, ...sinAnio }));
  return {
    larga, cuando: `${larga}${estaJunta ? '. Hoy hay junta' : ''}`, faltaron: losQueFaltaron(deHoy), alFinal: losDelFinal(deHoy), juntas: L.juntasConMinuta(datos, hoy, sinAnio), ...d,
    estaJunta, repaso: r, proxima: L.calendario(datos, hoy).proxima,
    vistos: new Map(vistos.map((x) => [x.id, x])), vivos: vistos.filter((x) => x.estado === 'abierto' || x.estado === 'por_completar'), crudos: d.crudos ?? new Map(datos.acuerdos.map((a) => [a.id, a])),
    junta: L.juntaDeHoy(datos, hoy), momento: momento({ repaso: r, junta: estaJunta, capturas: deHoy, corregida: !!estaJunta?.mandada && minuta(junta).corregida }), semanas: L.porSemana(datos, hoy), acuerdos: L.acuerdosPorEstado(datos, hoy), personas: L.porPersona(datos, hoy), porSemana: L.atrasadosPorSemana(datos, hoy),
    minuta, get minutaDeHoy() { return minuta(junta); }, recordatorio: una((id) => L.recordatorio(datos, id, hoy)), get recordatorios() { return [...this.personas.personas.map((x) => x.persona), ...this.personas.sin_acuerdos].map((x) => this.recordatorio(x.id)).filter((x) => x.texto); },
  };
}
