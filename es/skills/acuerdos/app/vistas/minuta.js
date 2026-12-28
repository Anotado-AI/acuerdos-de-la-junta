// La minuta de cada junta, lista para mandar, y los recordatorios de cada quien.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { soloEnPapel } from './impresa.js';
import { leNotas } from './junta.js';
import { borrador, conPunto, diaYMes, f, loQueTrae, mayuscula, paraMandar, quedo, sobreQue } from './piezas.js';
import { leeSuRespuesta, loQueEsperan, recuerda } from './personas.js';
const { crea } = v;

/** La junta que se acaba de cerrar, mientras siga siendo el mismo día. Casi siempre es la de hoy, pero también se puede cerrar la de otro día. */
const recienCerrada = (e, c) => {
  if (c.mem.recienCerro === true) c.mem.recienCerro = { junta: c.datos?.anotado?.capturas.findLast((x) => x.clase === 'cierra')?.junta ?? e.estaJunta?.id, dia: e.hoy };
  const x = c.mem.recienCerro; return (x && x.dia === e.hoy && e.juntas.find((j) => j.id === x.junta)) || null;
};
/** De qué junta es la minuta que se ve: la que se pidió, la que se acaba de cerrar o la última cerrada. */
export const juntaDeLaMinuta = (e, c) => (c.ruta.id ? e.juntas.find((j) => j.id === c.ruta.id) : recienCerrada(e, c) ?? e.juntas.find((j) => j.cerrada) ?? e.juntas[0]);
const TONO = { nuevos: 'azul', decisiones: 'azul', traspasos: 'azul', completados: 'azul', movidos: 'cuidado', cumplidos: 'bien', atrasados: 'mal', incompletos: 'cuidado', pendientes: 'gris', cancelados: 'gris' };
/** «6 nuevos, 6 cumplidos y 5 atrasados», con el color de su parte. */
const enUnRenglon = (m) => { const l = [[m.nuevos.length, 'nuevo', 'nuevos', 'azul'], [m.cumplidos.length, 'cumplido', 'cumplidos', 'bien'], [m.atrasados.length, 'atrasado', 'atrasados', 'mal']].filter(([n]) => n); return l.length ? crea('p.q-renglon', null, l.map(([n, uno, varios, tono]) => crea('span', { datos: { tono } }, `${n} ${n === 1 ? uno : varios}`))) : null; };
/** Una que se mandó antes de marcar algo como reservado se queda como salió. Antes de enseñarla o de mandarla otra vez se avisa. */
const estaTapada = (c, m) => m.reservados_hoy > 0 && c.mem.destapada !== m.junta.id, AVISO_TAPADA = (m) => (m.reservados_hoy === 1 ? ['Esta minuta trae un acuerdo que ahora es reservado', 'Se marcó después de mandarla. Si estás proyectando, todos lo van a ver.'] : [`Esta minuta trae ${m.reservados_hoy} acuerdos que ahora son reservados`, 'Se marcaron después de mandarla. Si estás proyectando, todos los van a ver.']);
/** La hoja de la minuta, con las mismas partes y las mismas notas que el texto que se manda. `plegada` cierra lo que va en tiempo, que en el celular es lo más largo. */
export function hojaDe(e, m, { plegada = false } = {}) {
  const quien = (x) => x.responsable?.nombre ?? 'Sin responsable', desde = (x) => !m.anterior || x.dia > m.anterior, para = (x) => (x.falta.length === 2 ? 'Sin responsable ni fecha' : `${quien(x)}, ${x.fecha ? `${x.fecha < m.junta.fecha ? 'era ' : ''}para el ${f(x.fecha)}` : 'falta la fecha'}`), van = (x, desde_ = 0) => (x.movido > desde_ ? `Cambió de fecha ${L.veces(x.movido)}` : '');
  const uno = {
    nuevos: para, incompletos: para, pendientes: (x) => [para(x), van(x)], decisiones: (x) => sobreQue(x, 'nombre'),
    traspasos: (x) => [para(x), `Antes lo llevaba ${x.traspasos.find(desde).de.nombre}`], completados: (x) => `Lo lleva ${quien(x)}, para el ${f(x.fecha)}`,
    movidos: (x) => [`${quien(x)}, del ${f(x.movimientos.find(desde).de)} al ${f(x.fecha)}`, van(x, 1)],
    cumplidos: (x) => [`${quien(x)}, ${quedo(x)}`, x.cumplido.nota], cancelados: (x) => [quien(x), x.cancelado.motivo],
    atrasados: (x) => [`${quien(x)}, era para el ${f(x.fecha_original)}`, x.movido ? `${van(x)} y quedó para el ${f(x.fecha)}` : ''] };
  const cuerpo = (p) => (p.acuerdos.length ? crea('ul', null, p.acuerdos.map((x, i) => { const [quienYCuando, ...mas] = [uno[p.clave](x), p.notas[i]].flat().filter(Boolean); return crea('li', null, crea('span', null, p.clave === 'decisiones' ? conPunto(mayuscula(x.texto)) : x.texto), quienYCuando && crea('small', null, crea('span.q-quien', null, quienYCuando), mas.length > 0 && [crea('span.q-punto', null, '. '), crea('span', null, mas.join('. '))])); })) : p.nada), titulo = (p) => crea('span.q-seccion', { datos: { tono: TONO[p.clave] } }, p.titulo);
  const nodo = v.papel({ titulo: m.junta.serie, fecha: m.junta.titulo.toLowerCase(), empresa: e.empresa, ejemplo: e.ejemplo, entrada: m.faltaron.length ? `${m.faltaron.length === 1 ? 'Faltó' : 'Faltaron'} ${L.enLista(m.faltaron)}.` : null,
    secciones: [...m.partes.map((p) => (plegada && p.clave === 'pendientes' && p.acuerdos.length > 3 ? { cuerpo: crea('details.q-plegado', null, crea('summary', null, titulo(p)), cuerpo(p)) } : { titulo: titulo(p), cuerpo: cuerpo(p) })), (m.cierre || m.asistieron.length) && { cuerpo: [m.cierre, m.asistieron.length && crea('p.q-asistieron', null, `Asistieron ${L.enLista(m.asistieron)}.`)].filter(Boolean) }].filter(Boolean) });
  const renglon = enUnRenglon(m); if (renglon) nodo.querySelector('header').after(renglon);
  nodo.classList.add('q-minuta'); return nodo;
}

export function minuta(e, c) {
  // deshacer el cierre regresa a donde se cerró, no a la minuta de otra junta
  const cerro = recienCerrada(e, c); if (cerro && !cerro.cerrada) { c.mem.recienCerro = false; globalThis.setTimeout?.(() => c.ve('cierre', cerro.fecha === e.hoy ? null : cerro.id)); }
  const j = juntaDeLaMinuta(e, c); if (!j) return c.ruta.id ? null : v.panel({}, v.vacio({ icono: 'resumen', titulo: 'Todavía no hay minutas', texto: 'La primera se arma sola cuando cierres una junta.', boton: { texto: 'Empezar una junta', icono: 'nueva', tipo: 'fuerte', href: c.liga('nueva') } }));
  if (c.mem.verDe !== c.ruta) { c.mem.verDe = c.ruta; c.mem.ver = c.ruta.consulta?.ver ?? c.mem.ver; }
  const m = e.minuta(j.id), hoy = j.fecha === e.hoy, abierta = !j.cerrada, deCual = hoy ? 'de hoy' : `del ${diaYMes(j.fecha)}`, hoja = hojaDe(e, m, { plegada: !c.compu }), imprime = () => v.imprime(hojaDe(e, m)), manda = () => mandaMinuta(e, c, m);
  const comoEsta = (x) => (!x.cerrada ? 'Todavía no cierra' : [x.nuevos === 1 ? 'Un acuerdo nuevo' : x.nuevos ? `${x.nuevos} acuerdos nuevos` : 'Sin acuerdos nuevos', x.suya && (x.mandada ? 'Ya se mandó' : 'Falta mandarla')].filter(Boolean).join('. '));
  const elige = () => crea('ul.v-opciones.q-juntas', null, e.juntas.map((x) => crea('li', null, crea('a', { href: c.liga('minuta', x.id), 'aria-current': x.id === j.id ? 'page' : null, onclick: () => v.cierraHoja() }, crea('span', null, x.titulo, crea('small', null, comoEsta(x)))))));
  const otra = () => v.abreHoja({ titulo: 'Escoge una junta', cuerpo: elige() });
  const frase = abierta ? { titulo: `La junta ${deCual} todavía no cierra.`, texto: j.mandada ? 'Ya habías mandado la minuta. Al cerrar, conviene mandarla otra vez.' : 'Así va la minuta hasta ahora.', acciones: [v.boton({ texto: 'Seguir con la junta', icono: 'nueva', tipo: 'fuerte', href: c.liga(!hoy || !leNotas(e, c)?.faltan.length && (m.nuevos.length || m.movidos.length || m.traspasos.length || m.completados.length || m.decisiones.length) ? 'cierre' : 'nueva', hoy ? null : j.id) })] }
    : hoy || j.reciente ? { titulo: m.corregida ? 'La minuta cambió después de mandarla.' : m.mandada ? 'La minuta ya salió.' : `La minuta ${deCual} está lista para mandar.`, texto: m.corregida ? 'Conviene mandarla otra vez.' : null, acciones: [v.boton({ texto: m.mandada && !m.corregida ? 'Mandarla otra vez' : 'Mandar la minuta', icono: 'comparte', tipo: m.mandada && !m.corregida ? 'claro' : 'fuerte', alTocar: manda }), v.boton({ texto: 'Imprimir', icono: 'imprime', tipo: 'claro', alTocar: imprime })] }
      : { titulo: `La minuta del ${m.junta.titulo.toLowerCase()}.`, texto: 'Muestra cómo quedaron los acuerdos ese día.', acciones: [v.boton({ texto: `Mandar la del ${diaYMes(j.fecha)}`, icono: 'comparte', tipo: 'claro', alTocar: manda }), v.boton({ texto: 'Imprimir', icono: 'imprime', tipo: 'claro', alTocar: imprime })] };
  // lo que se corrigió a mano no está en la hoja: se puede ver tal como salió
  const salio = m.mandada?.a_mano && v.enlace({ texto: 'Ver el mensaje como lo mandaste', icono: 'mensaje', alTocar: () => comoSalio(m) });
  const cambio = e.momento === 'corregida' && !(hoy && c.mem.ver !== 'recordatorios') && v.consejo({ titulo: 'La minuta de hoy cambió después de mandarla', texto: 'Conviene mandarla otra vez.', tono: 'cuidado', lado: v.enlace({ texto: 'Mandar la minuta', punta: true, alTocar: () => mandaMinuta(e, c, e.minutaDeHoy) }) });
  // esta pantalla se proyecta: mientras no se destape, tampoco se manda ni se imprime
  const tapada = estaTapada(c, m) ? v.panel({ titulo: AVISO_TAPADA(m)[0] }, crea('p.q-nota', null, AVISO_TAPADA(m)[1]), crea('div.v-abajo', null, v.boton({ texto: 'Verla de todos modos', tipo: 'suave', alTocar: () => { c.mem.destapada = m.junta.id; c.pinta(); } }))) : null; if (tapada) frase.acciones = null;
  const cuerpo = [m.reservados > 0 && crea('p.q-candado', null, v.icono('aviso'), m.reservados === 1 ? 'Hay un punto reservado que no sale en la minuta.' : `Hay ${m.reservados} puntos reservados, entre acuerdos y decisiones, que no salen en la minuta.`), !tapada && salio, tapada ?? hoja];
  const ver = c.mem.ver === 'recordatorios' ? 'recordatorios' : 'minuta', partes = v.segmentos({ nombre: 'Qué ver', elegida: ver, opciones: [{ id: 'minuta', nombre: 'La minuta' }, { id: 'recordatorios', nombre: 'Recordatorios' }], alCambiar: (id) => { c.mem.ver = id; c.pinta(); } });
  partes.classList.add('q-partes');
  const traen = e.recordatorios.filter((x) => x.numerados.length).length;
  if (ver === 'recordatorios') return [v.frase({ titulo: traen ? `${traen === 1 ? 'Una persona trae' : `${traen} personas traen`} pendientes.` : 'Nadie trae pendientes.', texto: e.recordatorios.length ? 'A media semana conviene recordarle a cada quien solo lo suyo.' : 'No hace falta recordarle nada a nadie.' }), partes, cambio, losRecordatorios(e, c)];
  return [
    v.frase(frase), partes, cambio, c.compu ? crea('div.q-elige-junta', null, v.panel({ titulo: 'Las juntas' }, elige()), crea('div.v-pila', null, cuerpo)) : [e.juntas.length > 1 && crea('button.q-cual', { type: 'button', onclick: otra, datos: { foco: 'otra-junta' } }, v.icono('calendario'), crea('span', null, m.junta.titulo, crea('small', null, comoEsta(j))), crea('em', null, 'Cambiar')), cuerpo], !tapada && soloEnPapel(hojaDe(e, m)),
  ];
}

const comoSalio = (m) => v.abreHoja({ titulo: 'Como la mandaste', sub: `${m.junta.titulo}. ${m.mandada.cual === 'todo' ? 'Versión completa' : 'Versión corta para el grupo'}`, cuerpo: v.panel({}, crea('p.q-notas', null, m.mandada.enviado)) });
function mandaMinuta(e, c, m) {
  const seAnota = m.junta.cerrada && (e.historia || m.junta.fecha === e.hoy), ligas = c.ligas?.({ junta: m.junta.id, asunto: m.asunto });
  const ya = m.mandada?.enviado ? m.mandada : null, titulo = 'Mandar la minuta'; let cual = ya?.cual ?? 'grupo', salio = null; const hoja = v.abreHoja({ titulo, sub: m.junta.titulo, cuerpo: '' });
  const pon = () => {
    if (estaTapada(c, m)) return hoja.pon({ titulo, sub: m.junta.titulo, cuerpo: v.consejo({ titulo: AVISO_TAPADA(m)[0], texto: AVISO_TAPADA(m)[1], tono: 'cuidado' }), botones: [v.boton({ texto: 'Verla de todos modos', tipo: 'fuerte', alTocar: () => { c.mem.destapada = m.junta.id; pon(); } })] });
    // lo que se corrige en la corta y en la completa se guarda por separado; si la minuta cambia, se vuelve a empezar de la nueva
    const nuevo = cual === 'grupo' ? m.texto_grupo : m.texto, texto = ya?.a_mano && ya.cual === cual && !m.corregida ? ya.enviado : nuevo, guarda = borrador(c, `minuta/${m.junta.id}/${cual}`); if (guarda.base !== nuevo) { guarda.base = nuevo; delete guarda.texto; }
    const x = paraMandar({ guarda, texto, ligas, asunto: m.asunto, medios: cual === 'grupo' ? ['whatsapp', 'correo', 'copiar'] : m.enlaces.correo_muy_largo && !ligas ? ['copiar'] : ['correo', 'copiar'], alMandar: (_, y) => { salio = { enviado: y, cual, a_mano: y !== nuevo }; if (seAnota) pregunta(); } });
    hoja.pon({ titulo, sub: `${m.junta.titulo}. Se puede corregir antes de mandarla.`, cuerpo: [v.segmentos({ nombre: 'Qué se manda', elegida: cual, opciones: [{ id: 'grupo', nombre: 'Corta para el grupo' }, { id: 'todo', nombre: 'Completa' }], alCambiar: (id) => { cual = id; pon(); } }),
      ya?.a_mano && m.corregida && v.consejo({ titulo: 'Esta versión es nueva', texto: 'No incluye los cambios a mano de la minuta que ya mandaste.', tono: 'cuidado', lado: v.enlace({ texto: 'Ver la que mandaste', punta: true, alTocar: () => comoSalio(m) }) }), cual === 'todo' && m.enlaces.correo_muy_largo && crea('p.q-nota', null, ligas ? `Es muy larga para llenarla sola en el correo: se copia automáticamente y se abre el mensaje con ${ligas('').correo.startsWith('mailto:?') ? 'el asunto' : 'asunto y destinatarios'} para que la pegues.` : 'Es muy larga para abrirla directo en el correo. Cópiala y pégala en un mensaje nuevo.'), x.cuerpo].filter(Boolean), botones: x.botones });
  };
  // copiar o abrir WhatsApp no quiere decir que se haya mandado: se pregunta
  const pregunta = () => hoja.pon({ titulo: '¿Ya la mandaste?', sub: 'Así sabes qué versión tiene cada quien, por si después algo cambia.', regresar: pon, cuerpo: '', botones: [v.boton({ texto: 'Sí, ya salió', tipo: 'fuerte', icono: 'si', alTocar: () => { hoja.cierra(); c.anota({ clase: 'manda', datos: { junta: m.junta.id, texto: m.texto, ...salio }, dice: 'Mandaste la minuta', aviso: 'La minuta ya salió' }); } }), v.boton({ texto: 'Todavía no', tipo: 'claro', alTocar: () => hoja.cierra() })] });
  pon();
}

function losRecordatorios(e, c) {
  const l = e.recordatorios; if (!l.length) return null;
  return v.lista({ titulo: 'Un recordatorio para cada quien', filas: l.map((r) => {
    const ya = e.deHoy.some((x) => x.clase === 'recuerda' && x.datos.persona === r.persona.id), tarde = r.total.de[0].valor, sinFecha = r.total.de[3].valor, abiertos = r.total.valor - sinFecha, esperan = !r.numerados.length && r.esperan.length;
    return { id: `rec-${r.persona.id}`, nombre: r.persona.nombre, href: c.liga('persona', r.persona.id), estado: ya ? 'hecho' : null, motivo: ya ? { texto: 'Ya se le recordó', tono: 'bien' } : esperan ? { texto: loQueEsperan(r.esperan), tono: 'cuidado', icono: 'pausa' } : tarde ? { texto: tarde === 1 ? '1 atrasado' : `${tarde} atrasados`, tono: 'mal', icono: 'reloj' } : abiertos ? { texto: 'En tiempo', tono: 'azul', icono: 'calendario' } : { texto: 'Falta la fecha', tono: 'cuidado', icono: 'aviso' }, contexto: loQueTrae(abiertos, sinFecha), boton: { texto: !ya ? 'Recordarle' : esperan ? 'Recordarle otra vez' : 'Pegar su respuesta', alTocar: () => (ya && !esperan ? leeSuRespuesta(e, c, r.persona.id) : recuerda(e, c, r.persona.id)) } };
  }) });
}
