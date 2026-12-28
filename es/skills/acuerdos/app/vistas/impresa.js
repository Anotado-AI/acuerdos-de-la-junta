// Lo que sale en papel. La hoja de la junta es para quien repasa con la lista impresa y anota a mano; la minuta es la misma que se manda.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { f, motivoDe } from './piezas.js';
const { crea } = v;

/** Una hoja que no se ve en la pantalla y es lo único que sale al imprimir desde el navegador. */
export const soloEnPapel = (hoja) => { hoja.classList.add('q-papel'); hoja.setAttribute('aria-hidden', 'true'); return hoja; };

const encabezados = (...l) => crea('thead', null, crea('tr', null, l.map((t) => crea('th', { scope: 'col' }, t))));
/** Lo que se repasa hoy, persona por persona, con lugar para anotar cómo quedó y para los acuerdos nuevos. */
export function hojaDeLaJunta(e) {
  const r = e.repaso, tarde = r.cuenta.de[0].valor; let n = 0;
  const dice = (x) => { const m = motivoDe(x); return [crea('b', { datos: { tono: m.tono } }, m.texto), x.movido > 0 && crea('small', null, `Cambió de fecha ${L.veces(x.movido)}${x.fecha_original ? `. Al principio era para el ${f(x.fecha_original)}` : ''}`)]; };
  const fila = (x, paso) => crea('tr', null, crea('td', null, String(n += 1)), crea('td', null, x.texto, (x.detiene?.frase || x.detiene?.texto) && crea('small', null, [x.detiene.frase, x.detiene.texto].filter(Boolean).join('. '))), crea('td', null, dice(x)), crea('td', null, paso?.respuesta ? 'Ya se contestó' : null));
  const repaso = r.por_persona.map((g) => crea('tbody', null, crea('tr.q-de', null, crea('th', { colspan: '4', scope: 'rowgroup' }, g.responsable?.nombre ?? 'Sin responsable')), g.acuerdos.map((x) => fila(r.lista[n].ahora, r.lista[n]))));
  const enBlanco = crea('table.q-tabla.q-nuevos', null, encabezados('Qué se va a hacer', 'Quién', 'Para cuándo'), crea('tbody', null, Array.from({ length: 6 }, () => crea('tr', null, crea('td'), crea('td'), crea('td')))));
  const hoja = v.papel({ titulo: 'Hoja de la junta', fecha: e.larga.toLowerCase(), empresa: e.empresa, ejemplo: e.ejemplo, entrada: r.total ? `${r.total === 1 ? 'Hoy se repasa un acuerdo' : r.despues ? `Hoy se repasan ${r.total} de ${r.total + r.despues} acuerdos` : `Hay ${r.total} acuerdos por repasar`}${L.yAtrasados(tarde, r.total === 1 ? 1 : r.total + r.despues)}.` : 'Hoy no hay nada que repasar.',
    secciones: [r.total > 0 && { cuerpo: crea('table.q-tabla', null, encabezados('', 'Pendiente', 'Cómo va', 'Cómo quedó'), repaso) }, { titulo: 'Acuerdos nuevos', cuerpo: enBlanco }].filter(Boolean) });
  hoja.classList.add('q-hoja'); return hoja;
}
