// Las pestañas, las cifras del encabezado y cada pantalla.
import * as g from '../piezas/graficas.js';
import { acuerdos, ficha, tituloDe } from './acuerdos.js';
import { hoy, repaso } from './hoy.js';
import { cierre, nueva } from './junta.js';
import { minuta } from './minuta.js';
import { nombreDe, persona, personas } from './personas.js';

export const pestanas = (e, { reloj, dia }) => [
  { id: 'hoy', nombre: 'Hoy', icono: `dia:${reloj.corta(dia).split(' ')[1]}`, aviso: e.estaJunta?.cerrada ? null : e.repaso.faltan || null }, { id: 'nueva', nombre: 'Junta nueva', icono: 'nueva' }, { id: 'acuerdos', nombre: 'Acuerdos', icono: 'acuerdos' }, { id: 'personas', nombre: 'Personas', icono: 'personas' }, { id: 'minuta', nombre: 'Minuta', icono: 'resumen' },
];
// el repaso y el cierre se proyectan, y la minuta es de otro día: ahí las cifras de hoy distraen o contradicen
export function encabezado(e, c) {
  if (['repaso', 'cierre', 'minuta'].includes(c?.ruta?.pantalla)) return null;
  const x = e.junta.cifras, q = e.personas.equipo, porCompletar = e.junta.grupos.find((g) => g.clave === 'por_completar')?.total ?? 0;      // a estos les falta responsable o fecha: van aparte, como en los filtros de Acuerdos
  return [{ nombre: 'Sin cumplir', valor: String(x.sin_cumplir.valor) }, porCompletar > 0 && { nombre: 'Por completar', valor: String(porCompletar) }, { nombre: 'Atrasados', valor: String(x.atrasados.valor), extra: g.chispa(e.porSemana.map((s) => s.atrasados), { tono: 'naranja' }) }, q.vencieron > 0 && { nombre: 'Cumplidos a tiempo', valor: `${q.a_tiempo} de ${q.vencieron}` }].filter(Boolean);
}
export const pantallas = {
  hoy, nueva, acuerdos, personas, minuta,
  repaso: { de: 'hoy', titulo: 'Repaso', pinta: repaso },
  cierre: { de: 'nueva', titulo: 'Cerrar la junta', pinta: cierre },
  acuerdo: { de: 'acuerdos', titulo: tituloDe, pinta: ficha },
  persona: { de: 'personas', titulo: nombreDe, pinta: persona },
};
