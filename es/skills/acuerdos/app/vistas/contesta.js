// La hoja para contestar cómo va un acuerdo. La abren el repaso, la lista y la ficha. Es una sola hoja de varios pasos: nada se guarda
// hasta el último botón, lo que se guarda se puede deshacer y lo que se dejó a medias sigue ahí al volver a abrirla.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { cambiosDe, haz, sinLaMarca } from '../anota.js';
import { avance, avisaQueFalta, borrador, conNombre, conPunto, cuando, escoge, f, guardaBorrador, llegaVencido, quien, queLoDetiene, sinPunto } from './piezas.js';
const { crea } = v;

/** «¿Quedó a tiempo?», con su respuesta a un toque. La fecha es la primera, que es contra la que se mide. */
export const QUEDO_A_TIEMPO = '¿Quedó a tiempo?', A_TIEMPO = [['Sí, a tiempo', true], ['No, quedó después', false]];
export const eraPara = (x) => `${x.movido ? 'Al principio era para' : 'Era para'} el ${f(x.fecha_original)}.`;
/**
 * Antes de dar algo por cumplido: el día en que se anota no siempre es el día en que quedó. Si ya pasó su primera fecha y nadie lo ha visto pendiente desde entonces, pregunta
 * si quedó a tiempo. `x` es el acuerdo como sale en e.vistos. `sigue(como)` recibe lo que se guarda junto con el cumplido: { a_tiempo: true|false } o, si no había nada que
 * preguntar, {}, y entonces se llama de inmediato. Si cierran la hoja sin contestar, no se llama. `en` es { hoja, regresar }, para preguntar en una hoja que ya está abierta.
 */
export function siQuedoATiempo(x, sigue, en = {}) {
  if (!x?.pudo_a_tiempo) { en.hoja?.cierra(); return sigue({}); }
  const hoja = en.hoja ?? v.abreHoja({ titulo: QUEDO_A_TIEMPO, cuerpo: '' });
  hoja.pon({ titulo: QUEDO_A_TIEMPO, sub: eraPara(x), cuerpo: '', regresar: en.regresar, botones: A_TIEMPO.map(([texto, a_tiempo]) => v.boton({ texto, tipo: 'suave', icono: a_tiempo ? 'si' : 'reloj', alTocar: () => { hoja.cierra(); sigue({ a_tiempo }); } })) });
}
/** Marca un acuerdo como cumplido con un toque. Solo si hace falta, antes pregunta si quedó a tiempo. */
export const cumple = (c, x, en) => siQuedoATiempo(x, (como) => c.anota({ clase: 'cambios', datos: { acuerdo: x.id, pasos: [{ que: 'cumple', ...como }] }, dice: `Se cumplió: ${sinPunto(x.texto)}`, aviso: `Quedó como cumplido${'a_tiempo' in como ? (como.a_tiempo ? ', a tiempo' : x.pospuesto ? ', después de cambiar de fecha' : ', después de su fecha') : ''}` }), en);
/** Vuelve a abrir uno que ya estaba cerrado. */
export const reabre = (c, x) => c.anota({ clase: 'cambios', datos: { acuerdo: x.id, pasos: [{ que: 'reabre' }] }, dice: `Volvió a los pendientes: ${sinPunto(x.texto)}`, aviso: 'Volvió a los pendientes' });
/** Lo que se anotó hoy de un acuerdo. Marcarlo como reservado no cuenta: esa marca no se va al quitar lo demás. */
export const loDeHoy = (e, id) => e.deHoy.filter((y) => cambiosDe(y).some((z) => z.acuerdo === id && sinLaMarca(z.pasos).length));
/** Quita lo de hoy de un solo acuerdo. Si se guardó junto con lo de otros, los otros se quedan. */
export function quitaLoDeHoy(e, c, x, aviso = 'Quedó como estaba') {
  const hoy = loDeHoy(e, x.id); if (hoy.length === 1 && cambiosDe(hoy[0]).length === 1 && !cambiosDe(hoy[0])[0].pasos.some((p) => p.que === 'reserva')) return c.quita(hoy[0].id, aviso);
  return c.anota({ clase: 'quita', datos: { acuerdo: x.id }, dice: `Quitaste lo que anotaste en «${sinPunto(x.texto)}»`, aviso });
}

/** La propuesta de las notas con la que hoy se contestó un acuerdo que ya existía: se cumplió, ya no va o tiene otra fecha. */
const deLasNotas = (e, id) => e.deHoy.findLast((y) => y.clase === 'propuesta' && ['cumplido', 'cancelacion', 'cambio_de_fecha'].includes(y.datos.propuesta.tipo) && y.datos.propuesta.acuerdo === id) ?? null;
export const seContesto = (e, id) => loDeHoy(e, id).length > 0 || !!deLasNotas(e, id);
/** Quita la respuesta de hoy, venga del repaso o de las notas. */
export function quitaRespuesta(e, c, x, aviso = 'Quedó como estaba') { const y = deLasNotas(e, x.id); return y && (y.datos.propuesta.tipo !== 'cambio_de_fecha' || !loDeHoy(e, x.id).length) ? c.quita(y.id, aviso) : quitaLoDeHoy(e, c, x, aviso); }
/** Marca que alguien no vino, o que siempre sí. */
export const marcaFalta = (e, c, p, aviso) => { const no_vino = !e.faltaron.includes(p.id), dice = `${L.trato(p)} ${no_vino ? 'no vino' : 'sí vino'}`; return c.anota({ clase: 'falta', datos: { persona: p.id, no_vino }, dice, aviso: no_vino && aviso ? `${dice}. ${aviso}` : dice }); };

/** La propuesta con la que hoy nació un acuerdo, por si se anotó mal. Null si ya existía. */
export const naceDe = (e, id) => e.deHoy.findLast((y) => y.clase === 'propuesta' && y.datos.propuesta.tipo === 'nuevo' && y.datos.propuesta.id === id) ?? null;
/** Quita uno que nació hoy. Si venía de las notas, su propuesta vuelve a quedar por revisar; si ya era reservado, vuelve tapada. */
export function quitaNacido(c, nacio, x) { const { de } = nacio.datos; if (x.reservado && de != null) (c.mem.ediciones ??= {})[de] = { ...c.mem.ediciones[de], reservado: true }; c.quita(nacio.id, 'Ya no está'); }

export const MOTIVOS = ['Ya no hace falta', 'Cambió la prioridad', 'Lo cubre otro acuerdo'];
export const AYUDA = 'Escríbelo de modo que en la próxima junta quede claro si ya se hizo.';

/** Lo reservado se enseña solo cuando alguien lo pide, porque la pantalla se proyecta. */
export const antesDeVerlo = (c, id) => v.abreHoja({ titulo: 'Es un acuerdo reservado', sub: 'Si estás proyectando, todos lo van a ver.', cuerpo: '', botones: [v.boton({ texto: 'Verlo', tipo: 'fuerte', icono: 'pasa', alTocar: () => { v.cierraHoja(); c.destapa(id); } })] });

/** Los acuerdos que se cumplen con solo decidir: «Decidir si se quitan los descuentos». */
const ES_DECIDIR = /^(?:decidir|definir|escoger)\b/i;
/** paso: menu, fecha, sigue, otra, quita, chico, completa, decide, escribe o nota. */
export function contesta(e, c, id, paso = 'menu') {
  const x = e.vistos.get(id), crudo = e.crudos.get(id); if (!x) return;
  if (e.tapados?.has(id)) return antesDeVerlo(c, id);
  const trato = x.responsable?.trato, regreso = paso === 'menu' ? menu : null, deja = (que) => borrador(c, `${id}/${que}`);
  // al cerrar, quien usa el teclado sigue en el acuerdo que toca y no al principio de la página
  const hoja = v.abreHoja({ titulo: '¿Cómo va?', sub: x.texto, cuerpo: '', alCerrar: () => { if (document.activeElement === document.body) document.querySelector('.q-repaso h2')?.focus({ preventScroll: true }); } });
  const guarda = (pasos, aviso) => {
    const r = haz(crudo, e.hoy, pasos); if (r.error) return r.error;
    hoja.cierra(); guardaBorrador(c, `${id}/`, { clase: 'cambios', datos: { acuerdo: id, pasos }, dice: `${aviso}: ${sinPunto(x.texto)}`, aviso }); return null;
  };
  /** Un paso con su botón de guardar. `pasos()` dice qué se va a hacer; si algo falta, el error sale junto al botón. */
  const forma = ({ titulo, sub = x.texto, cuerpo, boton = 'Guardar', tipo = 'fuerte', pasos, aviso, regresar = regreso }) => {
    const mal = crea('p.q-error', { role: 'alert' });
    hoja.pon({ titulo, sub, regresar, cuerpo: [...[].concat(cuerpo), mal], botones: [v.boton({ texto: boton, tipo, icono: 'si', alTocar: () => { const p = pasos(); avisaQueFalta(mal, typeof p === 'string' ? p : guarda(p, typeof aviso === 'function' ? aviso() : aviso)); } })] });
  };
  /** Poner una fecha: si no tenía, es la primera y no cuenta como cambio. */
  const pasoFecha = (fecha, texto) => (x.fecha ? { que: 'mueve', fecha, detiene: typeof texto === 'string' ? { que: null, de: null, texto } : texto ?? null } : { que: 'completa', fecha, responsable: x.responsable?.id ?? null });

  function menu() {
    const falta = x.estado === 'por_completar', nacio = naceDe(e, id);
    hoja.pon({ titulo: trato ? `¿Cómo va lo de ${trato}?` : '¿Cómo va?', sub: x.texto, cuerpo: v.opciones([
      falta && { texto: 'Completarlo', nota: 'Ponle responsable y fecha', icono: 'edita', alTocar: completa },
      x.detiene?.que === 'decision' && { texto: 'Anotar la decisión', nota: 'Escribe qué se decidió', icono: 'promesa', alTocar: () => decide() },
      { texto: 'Ya se hizo', icono: 'si', alTocar: () => cumple(c, x, { hoja, regresar: menu }) },
      !falta && { texto: 'Nueva fecha', nota: x.atrasado ? `La última fue el ${f(x.fecha)}` : `Ahora está para el ${f(x.fecha)}`, icono: 'calendario', alTocar: () => fecha() },
      { texto: 'Sigue pendiente', nota: 'Anota qué lo detiene', icono: 'reloj', alTocar: sigue },
      !falta && { texto: 'Lo toma otra persona', icono: 'personas', alTocar: () => otra() },
      { texto: 'Escribirlo mejor', nota: 'Para que quede claro cuándo ya está listo', icono: 'edita', alTocar: escribe },
      nacio ? { texto: 'Quitarlo', nota: 'Se anotó hoy por error', icono: 'no', alTocar: () => { hoja.cierra(); quitaNacido(c, nacio, x); } } : { texto: 'Ya no va', nota: 'Sale de los pendientes, con su motivo', icono: 'no', alTocar: () => quita() },
    ].filter(Boolean)) });
  }

  const preguntaQue = (b) => v.panel({}, queLoDetiene(e, { nombre: '¿Qué lo ha detenido?', elegido: b.que, sin: [x.responsable?.id], alCambiar: (d) => { b.que = d; } }));
  /** Lo que ya se contestó en la tarjeta de las notas se enseña, sin preguntarlo otra vez. */
  const yaSeDijo = (b) => { const caja = v.panel({}, crea('div.q-ya', null, v.icono('si'), crea('div', null, crea('b', null, 'Qué lo ha detenido'), crea('small', null, sinPunto(avance(e, b.dicho, b.dicho.texto, true).texto))), v.enlace({ texto: 'Cambiar', alTocar: () => { b.dicho = null; caja.replaceWith(preguntaQue(b)); } }))); return caja; };
  function fecha(deTodosModos) {
    const van = L.fechasNuevas(crudo, e.hoy), b = deja('fecha'), n = x.necesita?.fecha >= e.hoy ? x.necesita : null;
    if (van.decide && !deTodosModos) return tercera(van);
    forma({ titulo: '¿Para cuándo queda?', boton: 'Guardar la fecha', regresar: deTodosModos ? () => fecha() : regreso, cuerpo: [
      v.panel({}, n && crea('p.q-nota.q-antes', null, `Necesita lo ${n.responsable ? `de ${n.responsable.trato}` : 'que sigue'}: «${sinPunto(n.texto)}». Es para el ${f(n.fecha)}.`), cuando(e, c, { elegida: b.para, sin: x.fecha, despues: n && { que: n.responsable ? `Después de lo de ${n.responsable.trato}` : 'Después de eso', fecha: L.diaHabil(L.sumaDias(n.fecha, 1)) }, alCambiar: (d) => { b.para = d; } })),
      van.pide && (b.dicho ? yaSeDijo(b) : preguntaQue(b)),
    ].filter(Boolean), pasos: () => (!b.para ? 'Escoge una fecha.' : [pasoFecha(b.para, b.que && avance(e, b.que, b.dicho?.texto, true))]), aviso: () => `Ahora es para el ${f(b.para)}` });
  }
  function tercera(van) {
    hoja.pon({ titulo: 'Antes de darle otra fecha', sub: x.texto, regresar: regreso, cuerpo: [
      v.consejo({ titulo: `Ya se pospuso ${L.veces(van.van)}`, texto: x.detiene ? `${x.detiene.frase}. Vean si alguna de estas opciones funciona mejor.` : 'Vean si alguna de estas opciones funciona mejor.', tono: 'cuidado' }),
      v.opciones([
        x.detiene?.que === 'decision' && { texto: 'Anotar la decisión', nota: x.detiene.de ? `Escribe qué decidió ${x.detiene.de.trato}` : 'Escribe qué se decidió', icono: 'promesa', alTocar: () => decide(tercera.bind(null, van)) },
        { texto: 'Recortarlo al primer paso', nota: 'Dejar solo lo que se puede entregar pronto', icono: 'edita', alTocar: () => chico() },
        { texto: 'Lo toma otra persona', icono: 'personas', alTocar: () => otra(tercera.bind(null, van)) },
        { texto: 'Ya no va', nota: 'Sale de los pendientes, con su motivo', icono: 'no', alTocar: () => quita(tercera.bind(null, van)) },
        { texto: 'Dar otra fecha de todos modos', icono: 'calendario', alTocar: () => fecha(true) }].filter(Boolean)),
    ] });
  }
  function chico(regresar = paso === 'chico' ? null : () => fecha()) {
    const b = deja('chico'); b.texto ??= x.texto;
    forma({ titulo: '¿Qué sí se puede entregar?', regresar, cuerpo: [
      v.panel({}, v.campo({ nombre: 'Queda así', tipo: 'textarea', renglones: 3, valor: b.texto, ayuda: 'El texto de antes se queda en su historia.', alCambiar: (y) => { b.texto = y; } })), v.panel({}, conNombre('¿Para cuándo?', cuando(e, c, { elegida: b.para, sin: x.fecha, alCambiar: (d) => { b.para = d; } })))],
    pasos: () => (sinPunto(b.texto.trim()) === sinPunto(x.texto) ? 'Recórtalo al primer paso: escribe qué parte se entrega primero.' : !b.para ? 'Escoge para cuándo queda.' : [{ que: 'reescribe', texto: b.texto }, pasoFecha(b.para, 'Se recortó al primer paso para poder terminarlo.')]), aviso: () => `Quedó recortado al primer paso, para el ${f(b.para)}` });
  }
  function sigue() {
    const b = deja('sigue'); if (b.que === undefined) b.que = x.detiene && { que: x.detiene.que, de: x.detiene.de?.id ?? null };
    const van = llegaVencido(x), otraCosa = (texto, icono, alTocar) => ({ texto, icono, alTocar });
    forma({ titulo: '¿Qué lo detiene?', cuerpo: [
      van && v.consejo({ titulo: sinPunto(van), texto: 'Antes de dejarlo igual, vean si conviene darle otra fecha, recortarlo al primer paso o pasárselo a otra persona.', tono: 'cuidado' }),
      v.panel({}, queLoDetiene(e, { nombre: 'Si nadie lo sabe, déjalo en blanco', elegido: b.que, sin: [x.responsable?.id], alCambiar: (d) => { b.que = d; } })),
      v.panel({}, v.campo({ nombre: 'Qué se dijo', valor: b.texto, ejemplo: 'Por ejemplo: falta la cotización del segundo fabricante', alCambiar: (t) => { b.texto = t; } })),
      van && v.opciones([otraCosa('Darle otra fecha', 'calendario', () => fecha()), otraCosa('Recortarlo al primer paso', 'edita', () => chico(sigue)), otraCosa('Lo toma otra persona', 'personas', () => otra(sigue))])].filter(Boolean),
    pasos: () => [{ que: 'avanza', detiene: avance(e, b.que, b.texto) }], aviso: 'Sigue pendiente' });
  }
  function otra(regresar = regreso) {
    const b = deja('otra'), recibe = () => L.trato(e.gente.find((p) => p.id === b.a));
    forma({ titulo: '¿Quién lo toma?', regresar, cuerpo: [
      v.panel({}, quien(e, { nombre: '¿Quién lo toma?', elegida: b.a, sin: [x.responsable?.id], alCambiar: (d) => { b.a = d; } })),
      v.panel({}, conNombre(x.atrasado ? '¿Para cuándo?' : x.fecha ? 'Fecha, si cambia' : 'Fecha, si ya la saben', cuando(e, c, { elegida: b.para, sin: x.fecha, alCambiar: (d) => { b.para = d; } })), x.fecha && crea('p.q-nota.v-abajo', null, x.atrasado ? `La fecha del ${f(x.fecha)} ya pasó. Quien lo toma necesita una nueva.` : `Si no escoges, se queda la fecha del ${f(x.fecha)}.`))],
    pasos: () => (b.a == null ? 'Escoge quién lo toma.' : x.atrasado && !b.para ? 'Escoge la fecha nueva.' : [{ que: 'traspasa', responsable: b.a }, b.para && pasoFecha(b.para, `Lo tomó ${recibe()}.`)].filter(Boolean)), aviso: () => `Ahora lo lleva ${recibe()}` });
  }
  function quita(regresar = regreso) {
    const b = deja('quita'), campo = v.campo({ nombre: '¿Por qué ya no va?', tipo: 'textarea', renglones: 2, valor: b.texto, ayuda: 'El motivo sale en la minuta.', alCambiar: (t) => { b.texto = t; } }), area = campo.querySelector('textarea');
    forma({ titulo: 'Ya no va', regresar, boton: 'Confirmar que ya no va', cuerpo: v.panel({}, crea('div.v-pila', null, escoge({ nombre: 'Motivo', opciones: MOTIVOS.map((t) => ({ id: t, nombre: t })), alCambiar: (t) => { b.texto = area.value = `${t}.`; } }), campo)),
      pasos: () => (area.value.trim() ? [{ que: 'cancela', motivo: area.value }] : 'Escribe por qué ya no va.'), aviso: 'Quedó fuera de los pendientes' });
  }
  function escribe() {
    const b = deja('escribe'); b.texto ??= x.texto;
    forma({ titulo: 'Escribirlo mejor', sub: AYUDA, cuerpo: v.panel({}, v.campo({ nombre: 'Qué se va a hacer', tipo: 'textarea', renglones: 3, valor: b.texto, ayuda: 'El texto de antes se queda en su historia.', alCambiar: (y) => { b.texto = y; } })),
      pasos: () => (sinPunto(b.texto.trim()) === sinPunto(x.texto) ? 'Todavía dice lo mismo.' : [{ que: 'reescribe', texto: b.texto }]), aviso: 'Se actualizó el texto' });
  }
  function completa() {
    const b = deja('completa'), paso_ = !!x.fecha && x.fecha < e.hoy; b.a ??= x.responsable?.id ?? null; b.para ??= paso_ ? null : x.fecha;
    forma({ titulo: 'Lo que le falta', cuerpo: [x.falta.includes('responsable') && v.panel({}, conNombre('¿Quién se encarga?', quien(e, { elegida: b.a, alCambiar: (d) => { b.a = d; } }))), (x.falta.includes('fecha') || paso_) && v.panel({}, conNombre('¿Para cuándo?', cuando(e, c, { elegida: b.para, alCambiar: (d) => { b.para = d; } })), paso_ && crea('p.q-nota.v-abajo', null, `La fecha del ${f(x.fecha)} ya pasó. Quien lo toma necesita una nueva.`))].filter(Boolean),
      pasos: () => (paso_ ? (b.a == null || !b.para ? 'Escoge quién y para cuándo.' : [{ que: 'completa', responsable: b.a }, { que: 'mueve', fecha: b.para }]) : (x.falta.includes('responsable') && b.a != null) || (x.falta.includes('fecha') && b.para) ? [{ que: 'completa', responsable: b.a, fecha: b.para }] : 'Escoge lo que falta.'), aviso: () => (b.a != null && b.para ? 'Ya tiene responsable y fecha' : 'Quedó anotado') });
  }
  function decide(regresar = regreso) {
    const b = deja('decide'), de = x.detiene?.de; b.para ??= deja('fecha').para; b.listo ??= ES_DECIDIR.test(x.texto);
    // si con la decisión ya no queda nada por hacer, no se pide otra fecha: el acuerdo se cumple con esa decisión
    const suFecha = v.panel({}, conNombre(`Fecha nueva para ${trato ?? 'terminarlo'}${x.atrasado ? '' : ', si cambia'}`, cuando(e, c, { elegida: b.para, sin: x.fecha, alCambiar: (d) => { b.para = d; } })), x.atrasado && crea('p.q-nota.v-abajo', null, `La fecha del ${f(x.fecha)} ya pasó. ${trato ?? 'Quien lo tome'} necesita una nueva.`)); suFecha.hidden = b.listo;
    forma({ titulo: de ? `¿Qué decidió ${de.trato}?` : '¿Qué se decidió?', regresar, cuerpo: [
      x.ultimo_avance?.texto && v.consejo({ titulo: 'Lo que estaba por decidir', texto: x.ultimo_avance.texto, tono: 'cuidado' }),
      v.panel({}, v.campo({ nombre: 'La decisión', tipo: 'textarea', renglones: 2, valor: b.texto, ejemplo: 'Por ejemplo: sí, a partir de octubre', ayuda: 'Sale en la minuta de esta junta.', alCambiar: (y) => { b.texto = y; } })),
      v.panel({}, v.interruptor({ texto: 'Con esto ya se cumplió', nota: 'Si no queda nada más por hacer', prendido: b.listo, alCambiar: (y) => { b.listo = y; suFecha.hidden = y; } })), suFecha].filter(Boolean),
    pasos: () => (!String(b.texto ?? '').trim() ? 'Escribe qué se decidió.' : [{ que: 'decide', texto: b.texto, de: de?.id ?? null, trato: de?.trato ?? null }, b.listo ? { que: 'cumple' } : b.para && pasoFecha(b.para)].filter(Boolean)), aviso: () => (b.listo ? 'Quedó la decisión y el acuerdo se cumplió' : 'Quedó anotada la decisión') });
  }
  function nota() {
    const b = deja('nota'); b.texto ??= x.cumplido?.nota ?? '';
    forma({ titulo: 'Cómo quedó', cuerpo: v.panel({}, v.campo({ nombre: 'En una frase', tipo: 'textarea', renglones: 2, valor: b.texto, ejemplo: 'Por ejemplo: quedaron en pagar el viernes', ayuda: 'Sale en la minuta junto al acuerdo.', alCambiar: (y) => { b.texto = y; } })), pasos: () => (b.texto.trim() ? [{ que: 'nota', nota: conPunto(b.texto.trim()) }] : 'Escribe cómo quedó.'), aviso: 'Quedó anotado' });
  }
  ({ menu, fecha, sigue, otra, quita, chico, completa, decide, escribe, nota })[paso]();
}
