// «Junta nueva»: de las notas a los acuerdos, y el cierre. Cada propuesta llega sin confirmar y ahí se queda hasta que la persona la toca.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { cambiosDe } from '../anota.js';
import { AYUDA, contesta, loDeHoy, marcaFalta, MOTIVOS, quitaRespuesta, seContesto, siQuedoATiempo } from './contesta.js';
import { avisaQueFalta, avance, borrador, cara, conNombre, conPunto, cuando, deQuien, escoge, f, guardaBorrador, mayuscula, quien, queLoDetiene, sinPunto, sobreQue, tiraBorrador } from './piezas.js';
const { crea } = v;

const TIPO = { nuevo: ['Acuerdo nuevo', 'nueva'], cambio_de_fecha: ['Cambio de fecha de un acuerdo', 'calendario'], cumplido: ['Ya se hizo', 'si'], cancelacion: ['Ya no va', 'no'], decision: ['Decisión', 'promesa'] };
const QUEDO = { nuevo: 'Quedó como acuerdo', cambio_de_fecha: 'Quedó la fecha nueva', cumplido: 'Quedó como cumplido', cancelacion: 'Quedó fuera de los pendientes', decision: 'Quedó como decisión' };
const NO_QUEDO = (tipo) => ({ nuevo: 'No quedó como acuerdo', decision: 'No quedó como decisión', cambio_de_fecha: 'Se queda con su fecha' }[tipo] ?? 'Se queda como estaba');
const seCierra = (tipo) => ['decision', 'cumplido', 'cancelacion'].includes(tipo);

// ================================================================== lo que se guardó de las notas

/** Lo que se guardó al confirmar una propuesta: el acuerdo nuevo, la decisión de la junta o la que se tomó sobre un acuerdo. */
const loGuardado = (e, p) => (!['nuevo', 'decision'].includes(p.tipo) ? null : e.vistos.get(p.id) ?? e.estaJunta?.decisiones?.find((x) => x.id === p.id) ?? e.crudos.get(p.acuerdo)?.decisiones?.find((x) => x.propuesta === p.id));
/** Si habla de un acuerdo que ya existía y es reservado. */
const deUnReservado = (e, p) => p.tipo !== 'nuevo' && !!e.vistos.get(p.acuerdo)?.reservado;
/** Si hoy es reservada, sin importar quién la marcó. La que falta de revisar, como la dejó la persona; la confirmada, como quedó guardada, que después se pudo marcar o destapar en su acuerdo. */
const esReservada = (e, { cruda, si, no }) => { const p = si?.datos.propuesta ?? cruda; return deUnReservado(e, p) || !!((si && loGuardado(e, p)) ?? p).reservado || !!no?.datos.reservado; };

/** Las notas de hoy con sus propuestas: las que faltan de revisar, las que ya se confirmaron, las que ya habían quedado en el repaso y las que no eran acuerdo. */
export function leNotas(e, c) {
  const n = e.deHoy.findLast((x) => x.clase === 'notas'); if (!n) return null;
  const ed = (c.mem.ediciones ??= {}), si = new Map(e.deHoy.filter((x) => x.clase === 'propuesta' && x.datos.de).map((x) => [x.datos.de, x])), no = new Map(e.deHoy.filter((x) => x.clase === 'fuera').map((x) => [x.datos.de, x]));
  // a quien no estaba en la lista se le reconoce en todas sus propuestas: en cuanto se agrega, o en cuanto se dice quién es en una de ellas
  const completo = completaNombres(n.datos.propuestas.filter((p) => p.persona_nueva && !esReservada(e, { cruda: { ...p, ...ed[p.id] }, si: si.get(p.id), no: no.get(p.id) })).map((p) => p.persona_nueva.nombre)), suNombre = (p) => p.persona_nueva && completo(p.persona_nueva.nombre);
  const es = new Map(e.gente.filter((p) => p.nueva).map((p) => [llano(p.nombre), p.id])), dijo = (p) => ed[p.id]?.responsable ?? si.get(p.id)?.datos.propuesta.responsable;
  for (const p of n.datos.propuestas) if (p.persona_nueva && dijo(p) != null) es.set(llano(suNombre(p)), dijo(p));
  // si la persona entró a la lista después de leer las notas, su nombre sale del texto: «Octavio cobra las facturas» queda «Cobrar las facturas»
  const suyo = (p) => p.responsable ?? es.get(llano(suNombre(p))) ?? null, comoTarea = (p) => { const x = p.persona_nueva && p.tipo === 'nuevo' && e.gente.find((y) => y.id === (ed[p.id]?.responsable ?? suyo(p))); return x ? { texto: L.textoDeTarea(p, x, e.hoy, { proxima: e.proxima }) } : {}; };
  // «es el mismo», y las notas dicen quién lo toma: si nadie lo llevaba, queda a su nombre; si lo lleva otra persona, se pregunta
  const quienLoToma = (p) => { const x = p.mismo && p.tipo === 'cambio_de_fecha' && !p.decidio && p.responsable != null ? e.vistos.get(p.acuerdo) : null; return !x || x.responsable?.id === p.responsable ? {} : { fecha: p.fecha ?? x.fecha, [x.responsable ? 'otra' : 'toma']: p.responsable }; };
  const crudas = n.datos.propuestas.map((p) => ({ ...p, ...(p.persona_nueva ? { persona_nueva: { ...p.persona_nueva, nombre: suNombre(p) } } : {}), ...comoTarea(p), responsable: suyo(p), delicada: !!p.reservado, ...ed[p.id] })).map((p) => ({ ...p, ...quienLoToma(p) })), faltan = crudas.filter((p) => !si.has(p.id) && !no.has(p.id));
  const vistas = new Map(L.revisaPropuestas({ ...e.datos, personas: e.gente }, faltan, e.hoy, { notas: n.datos.texto }).propuestas.map((p) => [p.id, p]));
  // la que pide otra fecha para uno que ya se movió varias veces se contesta en la hoja del acuerdo: con eso queda contestada
  const despues = e.deHoy.slice(e.deHoy.indexOf(n) + 1), contestada = (p) => p.tipo === 'cambio_de_fecha' && despues.some((x) => cambiosDe(x).some((y) => y.acuerdo === p.acuerdo && y.pasos.some((z) => ['mueve', 'completa', 'cumple', 'cancela'].includes(z.que))));
  const lista = crudas.map((p) => { const suya = si.get(p.id) ?? null, fuera = no.get(p.id) ?? null, reservada = esReservada(e, { cruda: p, si: suya, no: fuera }), v_ = vistas.get(p.id); return { id: p.id, cita: p.cita, cruda: p, reservada, vista: v_ ? { ...v_, reservado: reservada } : null, ya: !!v_ && (p.ya_quedo || v_.ya_quedo || contestada(p)), si: suya, no: fuera }; }).filter((p) => p.vista || p.si || p.no);
  const sueltos = n.datos.no_tomados.map((x) => { const de = `suelto-${L.huellaDe(x.cita)}`; return { ...x, de, si: si.get(de) ?? null }; });
  return { captura: n, texto: n.datos.texto, propias: n.datos.propias, deVerdad: !!n.datos.propias || !!e.historia, lista, faltan: lista.filter((p) => p.vista && !p.ya), quedaron: lista.filter((p) => p.si), sueltos };
}
// Lo reservado va tapado, porque esta pantalla se proyecta. La lectura sin IA no reconoce todo lo delicado: por eso las notas completas y lo que no se tomó como
// acuerdo también llegan ocultas.
const NOTAS = 'todo/notas', SUELTOS = 'todo/sueltos', aLaVista = (c, id) => !!c.mem.descubiertas?.[id], tapaDeNuevo = (c, id) => { delete c.mem.descubiertas?.[id]; c.pinta(); };
/** Enseña algo tapado mientras se esté en esta pantalla. Al salir se tapa solo, antes de que se pinte la que sigue; se vuelve a pintar por si se sale de la app, que al regresar enseña lo mismo que tenía. */
export function destapa(c, id) {
  const { mem } = c; (mem.descubiertas ??= {})[id] = true;
  if (!mem.alSalir) { mem.alSalir = true; addEventListener('hashchange', () => { mem.alSalir = false; mem.descubiertas = {}; mem.todosLosSueltos = false; c.pinta(); }, { once: true, capture: true }); }
  c.pinta();
}
/** El mismo aviso de la ficha de un acuerdo reservado, antes de cualquier botón que lo enseñe. */
const avisaAntes = (que, enseña, texto = 'Verlo') => v.abreHoja({ titulo: `Es ${que.toLowerCase()}`, sub: `Si estás proyectando, todos ${que.startsWith('Una') ? 'la' : 'lo'} van a ver.`, cuerpo: '', botones: [v.boton({ texto, tipo: 'fuerte', icono: 'pasa', alTocar: () => { v.cierraHoja(); enseña(); } })] });
/** Lo que se destapó para revisarlo se vuelve a tapar en cuanto se contesta. */
const tapada = (c, p) => p.reservada && !(p.vista && !p.ya && aLaVista(c, p.id));
const tapa = (c, p) => { delete c.mem.descubiertas?.[p.id]; };
/** De un mismo renglón pueden salir dos propuestas: si una está tapada, la otra no enseña ese renglón. */
const citaTapada = (c, n, p, cita = p.cita) => tapada(c, p) || n.lista.some((y) => y !== p && y.cita && cita && tapada(c, y) && (y.cita.includes(cita) || cita.includes(y.cita)));
const sueltoTapado = (c, x) => x.reservado && !aLaVista(c, x.de);
/** Dónde sale una cita en las notas, aunque ahí tenga otros espacios o esté partida en dos renglones. */
const dondeSale = (texto, cita) => { const palabras = String(cita ?? '').trim().split(/\s+/).filter(Boolean); return !palabras.length ? [] : [...texto.matchAll(new RegExp(palabras.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g'))].map((x) => ({ i: x.index, fin: x.index + x[0].length })); };
const seLlama = (x) => (!x.reservado ? x.texto : x.tipo === 'decision' ? 'Una decisión reservada' : 'Un acuerdo reservado');
const llano = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
/** «Memo» y «Memo Tinajero» en las mismas notas son la misma persona. Si hay dos Memos con apellido, no se sabe cuál es: se queda como está y su tarjeta lo pregunta. */
function completaNombres(nombres) { const l = [...new Map(nombres.map((x) => [llano(x), x])).values()]; return (nombre) => { const son = l.filter((x) => llano(x).startsWith(`${llano(nombre)} `)); return son.length === 1 ? son[0] : nombre; }; }
/** A quiénes nombran las notas que no están en la lista, una vez cada quien. A quien solo sale en algo reservado no se le nombra aquí. */
const losNuevos = (n) => { const l = new Map(n.faltan.filter((p) => p.cruda.persona_nueva && p.cruda.responsable == null && !p.reservada).map((p) => [llano(p.cruda.persona_nueva.nombre), p.cruda.persona_nueva.nombre])); return [...l].filter(([x]) => ![...l.keys()].some((y) => y.startsWith(`${x} `))).map(([, nombre]) => nombre); };
const agrega = (e, c, nombres) => c.anota({ clase: 'personas', datos: { nuevas: e.numera(nombres) }, dice: `Agregaste a ${L.enLista(nombres)}`, aviso: `${L.enLista(nombres)} ya ${nombres.length === 1 ? 'está' : 'están'} en la lista` });
/** Lo confirmado que ya no sale en las notas de la pantalla: lo anotado a mano y lo que salió de unas notas que después se cambiaron. */
const aMano = (e, n) => { const estan = new Set(n ? [...n.lista.map((p) => p.id), ...n.sueltos.map((x) => x.de)] : []); return e.deHoy.filter((x) => x.clase === 'propuesta' && !estan.has(x.datos.de)); };

// ================================================================== la pantalla

/** Una junta que se cierra otro día no dice «hoy». */
const deEse = (e, hoy, otroDia) => ((e.desde ?? e.hoy) === e.hoy ? hoy : otroDia);

export function nueva(e, c) {
  const n = leNotas(e, c), mano = aMano(e, n);
  if (e.estaJunta?.cerrada && !(e.historia && n?.faltan.length)) return yaCerro(e, c);
  return n ? propuestas(e, c, n, mano) : notas(e, c, mano);
}

function yaCerro(e, c) {
  const cierre = e.deHoy.findLast((x) => x.clase === 'cierra'), m = e.minutaDeHoy;
  return [
    v.frase({ cuando: e.larga, titulo: deEse(e, 'La junta de hoy ya cerró.', `La junta del ${f(e.hoy)} ya cerró.`), texto: m.nuevos.length === 1 ? 'Quedó un acuerdo nuevo.' : m.nuevos.length ? `Quedaron ${m.nuevos.length} acuerdos nuevos.` : 'No se tomaron acuerdos nuevos.', acciones: [v.boton({ texto: 'Ver la minuta', icono: 'resumen', tipo: 'fuerte', href: c.liga('minuta', null, { ver: 'minuta' }) }), v.boton({ texto: 'Anotar uno que faltó', icono: 'mas', tipo: 'claro', alTocar: () => apuntaUno(e, c) })] }),
    v.panel({ titulo: 'Lo que quedó' }, enVozAlta(e, c, m)),
    cierre && v.enlace({ texto: 'Volver a abrir la junta', icono: 'reinicia', alTocar: () => { c.mem.recienCerro = false; c.quita(cierre.id, 'La junta volvió a abrirse'); } }),
  ];
}

// ───────────── Primero, las notas ─────────────

function notas(e, c, mano) {
  const textos = e.apuntes, m = (c.mem.notas ??= { cual: textos[0]?.id ?? 'propias', escrito: {} }), delQueVa = () => m.escrito[m.cual] ?? textos.find((t) => t.id === m.cual)?.texto ?? '';
  const area = crea('textarea', { rows: 11, 'aria-label': 'Las notas de la junta', placeholder: 'Pega aquí tus notas, la minuta o la transcripción', oninput: (ev) => { m.escrito[m.cual] = ev.target.value; } }, delQueVa());
  const saca = async () => {
    const texto = delQueVa().trim(); if (!texto) return v.aviso('Pega primero las notas de la junta.', { tono: 'cuidado' });
    v.pinta(caja, v.espera(4, 'Leyendo las notas'));
    try {
      const leyo = await e.lee(texto, c), son = leyo.propuestas.length;
      c.mem.ediciones = {}; c.mem.descubiertas = {}; c.mem.todosLosSueltos = false; tiraBorrador(c, 'corrige/');
      await c.anota({ clase: 'notas', datos: { texto, ...leyo }, dice: 'Leíste las notas de la junta', aviso: !son ? 'No encontré acuerdos en esas notas' : son === 1 ? 'Encontré una propuesta. Revísala' : `Encontré ${son} propuestas. Revisa cada una` });
      globalThis.scrollTo?.({ top: 0 });
    } catch { c.pinta(); v.aviso('No pude leer las notas. Vuelve a intentarlo o anota los acuerdos a mano.', { tono: 'mal' }); }
  };
  const caja = v.panel({ clase: 'q-pega' }, crea('div.v-pila', null, textos.length > 1 && v.segmentos({ nombre: 'Qué notas', elegida: m.cual, opciones: textos.map((t) => ({ id: t.id, nombre: t.nombre })), alCambiar: (id) => { m.cual = id; area.value = delQueVa(); } }), crea('label.v-campo', null, area), crea('p.q-nota', null, 'Si estás proyectando, revisa tus notas antes de pegarlas. La app oculta lo delicado que reconoce, pero algo se le puede pasar.'), v.boton({ texto: 'Sacar los acuerdos', icono: 'pasa', tipo: 'fuerte', foco: 'saca', alTocar: saca })));
  return [
    v.frase({ cuando: e.cuando, ...(c.sinNotas ? { titulo: 'Anota aquí lo que se acuerde.', texto: 'Las notas de la junta se leen en la computadora.' } : { titulo: 'Pega las notas de la junta.', texto: 'Pueden ser tus apuntes o la transcripción de la grabación. De ahí salen los acuerdos y tú confirmas cada uno.' }) }),
    faltaRepasar(e, c), !c.sinNotas && caja, v.boton({ texto: c.sinNotas ? 'Anotar un acuerdo' : 'Anotar un acuerdo a mano', icono: 'edita', tipo: c.sinNotas ? 'fuerte' : 'claro', alTocar: () => apuntaUno(e, c) }), mano.length > 0 && losQueYaEstan(e, c, mano), mano.length > 0 && v.boton({ texto: 'Leer lo que quedó', icono: 'pasa', href: c.liga('cierre') }),
  ];
}
const faltaRepasar = (e, c) => e.repaso.faltan > 0 && avisa(e.repaso.vistos ? `${e.repaso.faltan === 1 ? 'Falta un acuerdo' : `Faltan ${e.repaso.faltan} acuerdos`} por repasar` : `Antes de anotar lo nuevo, hay ${e.repaso.total === 1 ? 'un acuerdo' : `${e.repaso.total} acuerdos`} por repasar`, 'Lo que se decida ahí puede cambiar una fecha.', c.liga('repaso'));

// ───────────── Después, cada propuesta ─────────────

function propuestas(e, c, n, mano) {
  const faltan = n.faltan.length, listos = n.lista.length - faltan, primera = n.faltan[0]?.id, sueltos = n.sueltos.filter((x) => !x.si), cerradas = n.deVerdad && !aLaVista(c, NOTAS);
  const titulo = !n.lista.length ? 'No encontré ningún acuerdo en estas notas.' : !faltan ? 'Ya revisaste todo. Falta cerrar la junta.' : listos ? `${listos === 1 ? 'Va' : 'Van'} ${listos} de ${n.lista.length}. Revisa ${faltan === 1 ? 'la que falta' : `las otras ${faltan}`}.` : n.lista.length === 1 ? `${n.propias ? 'Encontré' : 'De las notas salió'} una propuesta. Revísala.` : `${n.propias ? 'Encontré' : 'De las notas salieron'} ${n.lista.length} propuestas. Confirma cada una.`;
  const abre = () => v.abreHoja({ titulo: n.propias ? 'Tus notas' : 'Las notas', cuerpo: v.panel({}, conCitas(e, c, n, primera)) });
  const cerrar = () => v.boton({ texto: 'Leer lo que quedó', icono: 'pasa', tipo: 'fuerte', href: c.liga('cierre') }), hay = n.lista.length > 0 || mano.length > 0 || n.sueltos.some((x) => x.si), aMano_ = () => v.boton({ texto: 'Anotar a mano', icono: 'mas', tipo: 'claro', foco: 'a-mano', alTocar: () => apuntaUno(e, c) });
  const nuevos = losNuevos(n), conocelos = nuevos.length > 1 && v.consejo({ titulo: `Las notas nombran a ${nuevos.length} personas que no están en la lista`, texto: `${L.enLista(nuevos)}.`, tono: 'azul', lado: v.boton({ texto: 'Agregarlas', icono: 'mas', tipo: 'suave', chico: true, foco: 'agrega-todas', alTocar: () => agrega(e, c, nuevos) }) });
  // si cambió una decisión de antes, lo que esta junta acordó por ella se revisa aquí, junto a sus propuestas
  const revisa = n.propias ? [] : (e.porRevisar?.(n.faltan.map((p) => p.id)) ?? []).map(({ titulo, texto }) => v.consejo({ titulo, texto, tono: 'cuidado', dentro: true }));
  const lista = crea('div.v-pila', null, revisa, conocelos, n.lista.map((p) => (p.vista && !p.ya ? tarjeta(e, c, n, p, p.id === primera) : yaVista(e, c, p))),
    sueltos.length > 0 && losSueltos(e, c, n, sueltos),
    [...mano, ...n.sueltos.filter((x) => x.si).map((x) => x.si)].length > 0 && losQueYaEstan(e, c, [...mano, ...n.sueltos.filter((x) => x.si).map((x) => x.si)]),
    !c.compu && !faltan && hay && cerrar());
  return [
    v.frase({ cuando: e.larga, titulo, texto: !n.lista.length ? (sueltos.length ? `${n.deVerdad ? 'Revisa lo que quedó fuera: si algo sí es acuerdo, tócalo.' : 'Si algo de lo de abajo sí es acuerdo, tócalo.'} También puedes anotar acuerdos a mano.` : 'Puedes anotar acuerdos a mano o pegar otras notas.') : n.propias && faltan ? 'Lo que no quedó claro en tus notas viene en blanco para que lo completes.' : null,
      acciones: c.compu && !faltan && hay ? [cerrar(), aMano_()] : c.compu ? [aMano_()] : [v.boton({ texto: 'Ver las notas', icono: 'pegar', tipo: 'claro', alTocar: abre }), aMano_()] }),
    c.compu ? crea('div.q-rejilla-nueva', { datos: { notas: cerradas ? 'cerradas' : null } }, v.panel({ clase: 'q-fijo', titulo: n.propias ? 'Tus notas' : 'Las notas', lado: crea('div.q-lado-a-lado', null, n.deVerdad && !cerradas && v.enlace({ texto: 'Ocultarlas', alTocar: () => tapaDeNuevo(c, NOTAS) }), v.enlace({ texto: 'Cambiar las notas', alTocar: () => otrasNotas(e, c, n) })) }, cerradas ? sinLeerse(c, n) : conCitas(e, c, n, primera)), lista) : lista,
    !c.compu && v.enlace({ texto: 'Cambiar las notas', icono: 'reinicia', alTocar: () => otrasNotas(e, c, n) }), faltan > 0 && listos > 0 && !e.estaJunta?.cerrada && v.enlace({ texto: 'Cerrar la junta sin revisar lo que falta', punta: true, href: c.liga('cierre') }),
  ];
}
const esRegla = (x) => /regla|decisi[oó]n/i.test(x.motivo ?? '');
/** Lo que las notas dicen y no quedó como propuesta. Con las notas de la persona pueden ser muchos renglones: salen los primeros y los demás, si los pide. */
function losSueltos(e, c, n, l) {
  const TOPE = 6, todos = c.mem.todosLosSueltos || l.length <= TOPE + 1, cubre = (x) => sueltoTapado(c, x), titulo = `${n.propias ? 'Lo que no tomé como acuerdo' : 'Se comentó sin acuerdo'} (${l.length})`, abierta = aLaVista(c, SUELTOS), una = l.length === 1;
  const abre = n.deVerdad && crea('button.q-abre', { type: 'button', 'aria-expanded': String(abierta), datos: { foco: 'sueltos' }, onclick: () => (abierta ? tapaDeNuevo(c, SUELTOS) : destapa(c, SUELTOS)) }, crea('b', null, titulo), !abierta && crea('small', null, una ? 'Conviene revisarlo por si sí es acuerdo. Si estás proyectando, al abrirlo todos lo van a ver.' : `Conviene revisar estos ${l.length} comentarios por si alguno es acuerdo. Si estás proyectando, al abrirlos todos los van a ver.`));
  if (abre && !abierta) return v.panel({ clase: 'q-plegable' }, abre);
  return v.panel(abre ? { clase: 'q-plegable' } : { titulo }, abre,
    crea('ul.q-lista-ya', null, (todos ? l : l.slice(0, TOPE)).map((x) => crea('li.q-ya', { datos: { tono: 'gris' } }, v.icono(cubre(x) ? 'aviso' : 'mensaje'), crea('div', null, cubre(x) ? 'Un comentario reservado' : `«${sinPunto(x.cita)}»`, crea('small', null, cubre(x) ? 'Las notas piden no comentarlo o tocan algo delicado' : x.motivo)),
      cubre(x) ? v.enlace({ texto: 'Verlo', alTocar: () => avisaAntes('Un comentario reservado', () => destapa(c, x.de)) }) : crea('div.q-apiladas', null, v.enlace({ texto: esRegla(x) ? 'Es una decisión' : 'Sí es acuerdo', alTocar: () => apuntaUno(e, c, { ...x, texto: x.texto ?? x.cita, decision: esRegla(x) }) }), x.reservado && v.enlace({ texto: 'Ocultarlo', alTocar: () => tapaDeNuevo(c, x.de) }))))),
    !todos && v.enlace({ texto: `Ver los otros ${l.length - TOPE}`, icono: 'mas', alTocar: () => { c.mem.todosLosSueltos = true; c.pinta(); } }));
}
function otrasNotas(e, c, n) {
  const quedan = n.quedaron.length; if (!quedan) return c.quita(n.captura.id, 'Pega otras notas');
  v.abreHoja({ titulo: 'Cambiar las notas', sub: `Lo que ya confirmaste se queda: ${quedan === 1 ? 'una propuesta' : `${quedan} propuestas`}. Lo que falta por revisar se pierde.`, cuerpo: '', botones: [v.boton({ texto: 'Pegar otras notas', tipo: 'fuerte', alTocar: () => { v.cierraHoja(); c.quita(n.captura.id, 'Pega otras notas'); } })] });
}
/** Las notas cerradas: su silueta, sin una sola palabra, con lo que ya se revisó y lo que falta. Se leen al pedirlas. */
function sinLeerse(c, n) {
  const t = n.texto, LARGO = 60, partes = []; let en = 0;
  for (const x of t.split('\n')) { for (let i = 0; i === 0 || i < x.length; i += LARGO) partes.push({ i: en + i, fin: en + Math.min(x.length, i + LARGO) }); en += x.length + 1; }
  const marcas = n.lista.flatMap((p) => dondeSale(t, p.cita).slice(0, 1).map((x) => ({ ...x, estado: p.vista && !p.ya ? 'falta' : p.no ? 'no' : 'si' }))), de = Math.ceil(partes.length / 34), rayas = [];
  for (let i = 0; i < partes.length; i += de) { const l = partes.slice(i, i + de), toca = marcas.filter((m) => l.some((x) => m.i < x.fin && m.fin > x.i)); rayas.push(crea('i', { estilo: { width: `${Math.round((Math.max(...l.map((x) => x.fin - x.i)) / LARGO) * 100)}%` }, datos: { estado: ['falta', 'si', 'no'].find((y) => toca.some((m) => m.estado === y)) } })); }
  const hay = (estado) => marcas.some((m) => m.estado === estado);
  return [crea('div.q-silueta', { 'aria-hidden': 'true', estilo: { '--n': rayas.length } }, rayas),
    crea('p.q-leyenda.q-de-notas', { 'aria-hidden': 'true' }, hay('falta') && crea('span', null, crea('i', { datos: { tono: 'falta' } }), 'Falta revisar'), hay('si') && crea('span', null, crea('i', { datos: { tono: 'si' } }), 'Ya quedó'), crea('span', null, crea('i', { datos: { tono: 'resto' } }), 'Lo demás')),
    crea('p.q-nota', null, 'Están ocultas, por si estás proyectando. Cada propuesta enseña su renglón.'),
    crea('div.q-ver-notas', null, v.boton({ texto: 'Ver las notas', icono: 'pegar', tipo: 'claro', foco: 've-notas', alTocar: () => destapa(c, NOTAS) }), crea('small', null, 'Se van a leer completas en la pantalla.'))];
}
/** Las notas completas, con lo que se citó marcado. Tocar una marca lleva a su propuesta. Lo reservado tapa su renglón entero, en todas las partes donde salga. */
function conCitas(e, c, n, viva) {
  const t = n.texto, renglon = ({ i, fin }) => { const hasta = t.indexOf('\n', fin); return { i: t.lastIndexOf('\n', i - 1) + 1, fin: hasta < 0 ? t.length : hasta }; };
  const tapados = [...n.lista.filter((p) => tapada(c, p)), ...n.sueltos.filter((x) => (x.si ? esReservada(e, x) : sueltoTapado(c, x)))].flatMap((p) => dondeSale(t, p.cita).map(renglon));
  const marcas = n.lista.flatMap((p) => dondeSale(t, p.cita).slice(0, 1).map((x) => ({ p, ...x }))).filter((x) => !tapados.some((y) => x.i < y.fin && x.fin > y.i)), caja = crea('div.q-notas'); let en = 0;
  for (const { p, i, fin } of [...tapados, ...marcas].sort((a, b) => a.i - b.i || b.fin - a.fin)) {
    if (p ? i < en : fin <= en) continue;
    if (i >= en) caja.append(t.slice(en, i), !p ? crea('mark', { datos: { estado: 'tapada' } }, 'Un renglón reservado') : crea('mark', { datos: { estado: p.si ? 'si' : p.no ? 'no' : null, viva: p.id === viva ? '' : null }, onclick: () => { v.cierraHoja(); document.getElementById(`propuesta-${p.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, t.slice(i, fin)));
    en = fin;
  }
  caja.append(t.slice(en)); return caja;
}

/** Una que ya se contestó, en un renglón. */
function yaVista(e, c, p) {
  if (p.ya) { const y = p.vista, x = e.vistos.get(y.existente?.id ?? p.cruda.acuerdo), hoyMismo = !x || loDeHoy(e, x.id).length > 0, como = x?.estado ?? y.como_quedo; return v.panel({ id: `propuesta-${p.id}`, clase: 'q-ya-panel' }, crea('div.q-ya', { datos: { tono: 'bien' } }, v.icono('si'), crea('div', null, crea('b', null, seLlama(y)), crea('small', null, y.reservado ? 'Ya quedó anotado' : como === 'cumplido' ? 'Ya quedó como cumplido' : como === 'cancelado' ? 'Ya quedó fuera de los pendientes' : y.tipo !== 'cambio_de_fecha' ? 'Ya quedó anotado' : `${hoyMismo ? 'Ya quedó' : 'Ya estaba'} para el ${f(x?.fecha ?? y.fecha)}`)), c.mem.ediciones?.[p.id]?.acuerdo != null && !hoyMismo && v.enlace({ texto: 'Cambiar', alTocar: () => { delete c.mem.ediciones[p.id]; c.pinta(); } }))); }
  const x = { ...comoVa(e, p.si?.datos.propuesta ?? p.cruda), reservado: p.reservada }, persona = e.gente.find((y) => y.id === x.responsable), captura = p.si ?? p.no;
  return v.panel({ id: `propuesta-${p.id}`, clase: 'q-ya-panel' }, crea('div.q-ya', { datos: { tono: p.si ? 'bien' : 'gris' } }, v.icono(p.si ? 'si' : 'no'), crea('div', null, crea('b', null, seLlama(x)), comoQuedo(e, x, p.no ? NO_QUEDO(x.tipo) : seCierra(x.tipo) ? QUEDO[x.tipo] : resumenDe(x, persona), p.no)), v.enlace({ texto: 'Cambiar', alTocar: () => { if (p.si || p.reservada) (c.mem.ediciones ??= {})[p.id] = { ...c.mem.ediciones[p.id], ...(p.si ? sinId(x) : { reservado: true }) }; c.quita(captura.id, 'Vuelve a revisarlo'); } })));
}
/** Lo confirmado, como está ahora: en el cierre se pudo completar o corregir. */
const comoVa = (e, p) => { const x = loGuardado(e, p); return !x ? p : x.estado ? { ...p, tipo: 'nuevo', texto: x.texto, responsable: x.responsable?.id ?? null, fecha: x.fecha } : { ...p, tipo: 'decision', texto: x.texto }; };
const sinId = ({ id, estado, propia, ...x }) => x;
const resumenDe = (x, persona) => (x.tipo === 'cambio_de_fecha' ? (x.toma != null && persona ? `Ahora lo lleva ${L.trato(persona)}, para el ${f(x.fecha)}` : `Ahora es para el ${f(x.fecha)}`) : !persona && !x.fecha ? 'Sin responsable ni fecha' : [persona ? L.trato(persona) : 'Sin responsable', x.fecha ? `para el ${f(x.fecha)}` : 'falta la fecha'].join(', '));
/** Debajo de lo que ya se contestó: cómo quedó y, si las notas lo dicen con otras palabras, de cuál pendiente se habla. De lo reservado no se dice ni de quién es ni para cuándo. */
const comoQuedo = (e, x, dice, no) => { const y = delPendiente(e, x); return x.reservado && !no ? null : crea('small', null, dice, y && `${x.tipo === 'decision' ? ', sobre' : ':'} «${sinPunto(y.texto)}»`); };
/** El pendiente que ya existe, si la propuesta no lo nombra igual. Si es reservado, solo se nombra en la tarjeta que la persona destapó. */
const delPendiente = (e, x, destapada) => { const y = x.tipo === 'nuevo' || x.acuerdo == null ? null : e.vistos.get(x.acuerdo), a = y?.reservado && e.crudos.get(y.id); if (!y || (a && !destapada)) return null; const texto = a ? a.textos?.at(-1)?.texto ?? a.texto : y.texto; return llano(sinPunto(texto)) !== llano(sinPunto(x.texto)) ? { ...y, texto } : null; };
const losQueYaEstan = (e, c, l) => v.panel({ titulo: l.every((x) => x.datos.propuesta.propia) ? 'Los que anotaste tú' : 'Lo que ya quedó' }, crea('ul.q-lista-ya', null, l.map((x) => { const p = { ...comoVa(e, x.datos.propuesta), reservado: esReservada(e, { si: x }) }; return crea('li.q-ya', null, v.icono('si'), crea('div', null, crea('b', null, seLlama(p)), comoQuedo(e, p, seCierra(p.tipo) ? QUEDO[p.tipo] : resumenDe(p, e.gente.find((y) => y.id === p.responsable)))), v.enlace({ texto: 'Quitar', alTocar: () => c.quita(x.id, 'Ya no está') })); })));

const comoReservado = (decision) => (decision ? { texto: 'Marcarla como reservada', nota: 'No sale en la minuta' } : { texto: 'Marcarlo como reservado', nota: 'No sale en el repaso, la minuta ni los recordatorios' });
/** Una propuesta por revisar: lo que dice, de dónde salió, lo que le falta y las dos respuestas. */
function tarjeta(e, c, n, p, viva) {
  const x = p.vista, pon = (cambio) => { (c.mem.ediciones ??= {})[p.id] = { ...c.mem.ediciones[p.id], ...cambio }; c.pinta(); }, existe = !['nuevo', 'decision'].includes(x.tipo), decision = x.tipo === 'decision';
  const falta = (dato) => x.falta.find((y) => y.dato === dato), parecido = x.avisos.find((y) => y.clase === 'parecido');
  // «ya quedó lo del inventario»: se pregunta cuál de sus pendientes era antes de darlo por nuevo
  const suyos = x.responsable ? e.vivos.filter((y) => y.responsable?.id === x.responsable.id && !y.reservado) : [], cuales = p.cruda.suena_hecho && x.tipo === 'nuevo' ? (suyos.length ? suyos : L.parecidos(e.datos, x.texto, e.hoy).map((y) => e.vistos.get(y.id)).filter(Boolean)).slice(0, 6) : [], pregunta = cuales.length > 0, hecho = !!p.cruda.suena_hecho && x.tipo === 'nuevo' && !pregunta, otra = p.cruda.otra != null && x.existente?.responsable ? e.gente.find((y) => y.id === p.cruda.otra) : null, espera = pregunta || hecho || !!parecido || !!otra, abierta = viva || c.mem.abierta === p.id, sinContestar = espera ? (pregunta ? 'Primero elige cuál era' : otra ? 'Primero elige quién lo lleva' : 'Primero indica si es el mismo o es otro') : !x.se_puede_confirmar ? 'Primero contesta lo de arriba' : null;
  // a la tercera fecha se decide aquí igual que en el repaso: se abre la misma hoja, con la fecha de las notas ya puesta
  // lo que ya se contestó en la tarjeta sobre qué lo ha detenido no se pregunta otra vez ahí
  const frena = () => { const b = borrador(c, `${x.existente.id}/fecha`); b.para = x.fecha; if (x.detiene?.que) b.que = b.dicho = x.detiene; contesta(e, c, x.existente.id, 'fecha'); };
  const guarda = () => {
    const { delicada, parece, por_que, suena_hecho, corregida, pregunta: _, pregunta_por, preguntas, fuente, persona_nueva, ruido, fecha_otra, es_otro, mismo, otra, decidio, ...limpia } = p.cruda, propuesta = { ...limpia, texto: x.texto, fecha: x.fecha, responsable: existe || decision ? limpia.responsable ?? null : x.responsable?.id ?? null, estado: 'confirmada', ...(es_otro ? { es_otro } : {}) };
    const quedoEn = x.toma == null ? QUEDO[x.tipo] : `Ahora lo lleva ${x.responsable.trato}`, queda = (como) => { tapa(c, p); c.anota({ clase: 'propuesta', datos: { de: p.id, propuesta: { ...propuesta, ...como, ...(n.propias ? { id: e.idNuevo(), propia: true } : {}) } }, dice: `${quedoEn}: ${sinPunto(seLlama(x))}`, aviso: quedoEn }); };
    if (x.tipo !== 'cumplido') return queda({});
    // si las notas dicen qué día quedó, se toma ese; si no, se pregunta igual que en el repaso
    const quedo = L.cuandoDiceQueQuedo(p.cruda.cita ?? '', e.hoy); return quedo ? queda({ quedo }) : siQuedoATiempo(e.vistos.get(p.cruda.acuerdo), queda);
  };
  const hoja = (titulo, campo, nuevo, alGuardar) => { const h = v.abreHoja({ titulo, sub: x.texto, cuerpo: v.panel({}, campo((y) => { nuevo = y; })), botones: [v.boton({ texto: 'Guardar', tipo: 'fuerte', icono: 'si', alTocar: () => { h.cierra(); if (nuevo === undefined) return; alGuardar?.(nuevo); pon(nuevo); } })] }); };
  const corrige = () => {
    const b = borrador(c, `corrige/${p.id}`), queda = () => ({ texto: b.texto.trim() ? conPunto(mayuscula(b.texto.trim())) : x.texto, reservado: b.reservado, corregida: true }); b.texto ??= x.texto; b.reservado ??= x.reservado;
    hoja('Corregirlo', (al) => crea('div.v-pila', null, v.campo({ nombre: decision ? 'La decisión' : 'Qué se va a hacer', tipo: 'textarea', renglones: 3, valor: b.texto, ayuda: decision ? null : AYUDA, alCambiar: (y) => { b.texto = y; al(queda()); } }),
      !deUnReservado(e, p.cruda) && v.interruptor({ ...comoReservado(decision), prendido: b.reservado, alCambiar: (y) => { b.reservado = y; al(queda()); } })), b.texto !== x.texto || b.reservado !== x.reservado ? queda() : undefined,
    // lo que se marca se tapa de una vez, aunque antes se hubiera destapado para leerlo
    (y) => { tiraBorrador(c, `corrige/${p.id}`); if (y.reservado) tapa(c, p); });
  };
  const quitaMarca = () => { tiraBorrador(c, `corrige/${p.id}`); pon({ reservado: false }); }, noEsReservado = x.reservado && !deUnReservado(e, p.cruda) && v.enlace({ texto: 'No es reservado', alTocar: () => (tapada(c, p) ? avisaAntes(seLlama(x), quitaMarca, 'No es reservado') : quitaMarca()) });
  const si = (tipo) => v.boton({ texto: decision ? 'Sí, se decidió' : x.tipo === 'nuevo' ? 'Es acuerdo' : 'Sí, así quedó', icono: 'si', tipo, foco: `si-${p.id}`, alTocar: guarda });
  if (tapada(c, p)) {
    // si la marcó la persona, ya sabe qué dice: la confirma sin destaparla
    const suya = (!p.cruda.delicada || p.cruda.corregida) && !deUnReservado(e, p.cruda), directo = suya && !sinContestar && !x.freno, noSale = existe ? '' : decision ? ' No sale en la minuta.' : ' No sale en el repaso, la minuta ni los recordatorios.';
    return v.panel({ id: `propuesta-${p.id}`, clase: 'q-propuesta', etiqueta: 'article' }, crea('header.q-tipo', null, v.icono('aviso'), crea('span', null, 'Reservado'), noEsReservado), crea('h3', null, seLlama(x)),
      crea('p.q-nota', null, `${deUnReservado(e, p.cruda) ? 'Habla de un acuerdo que ya es reservado.' : suya ? `Está ${decision ? 'marcada como reservada' : 'marcado como reservado'}.` : 'Las notas piden no comentarlo o tocan algo delicado.'}${noSale}`),
      crea('div.q-si-no', null, directo && si(viva ? 'fuerte' : 'suave'), v.boton({ texto: 'Verlo', tipo: 'claro', foco: `ve-${p.id}`, alTocar: () => avisaAntes(seLlama(x), () => destapa(c, p.id)) })));
  }
  const noQueda = (o) => v.boton({ tipo: 'claro', foco: `no-${p.id}`, alTocar: () => { tapa(c, p); c.anota({ clase: 'fuera', datos: { de: p.id, ...(x.reservado ? { reservado: true } : {}) }, dice: `${NO_QUEDO(x.tipo)}: ${sinPunto(seLlama(x))}`, aviso: NO_QUEDO(x.tipo) }); }, ...o });
  const deReservado = p.reservada && crea('div.q-lado-a-lado', null, noEsReservado, v.enlace({ texto: 'Ocultarlo', alTocar: () => tapaDeNuevo(c, p.id) })), suCita = x.cita && !(n.propias && sinPunto(x.cita) === sinPunto(x.texto)) && !citaTapada(c, n, p) && crea('p.q-cita', null, `«${sinPunto(x.cita)}»`), pendiente = delPendiente(e, { ...x, acuerdo: x.existente?.id ?? p.cruda.acuerdo }, true);
  // «ya quedó lo del permiso», y no se parece a ningún pendiente: lo más probable es que no haya nada que anotar
  if (hecho) return v.panel({ id: `propuesta-${p.id}`, clase: 'q-propuesta', etiqueta: 'article' }, crea('header.q-tipo', null, v.icono('si'), crea('span', null, 'Parece que ya se hizo')), crea('h3', null, x.texto), suCita,
    x.reservado && crea('div.q-datos', null, crea('span.q-dato', null, 'No sale en la junta'), deReservado), crea('p.q-nota', null, 'No se parece a ninguno de los pendientes, así que no hay nada que dar por cumplido.'),
    crea('div.q-si-no', null, noQueda({ texto: 'Dejarlo fuera', icono: 'no', tipo: viva ? 'fuerte' : 'suave' }), v.boton({ texto: 'Sí es un acuerdo', tipo: 'claro', foco: `si-${p.id}`, alTocar: () => pon({ suena_hecho: false }) })));
  const fecha = !decision && x.tipo !== 'cumplido' && x.tipo !== 'cancelacion';
  return v.panel({ id: `propuesta-${p.id}`, clase: 'q-propuesta', etiqueta: 'article' },
    crea('header.q-tipo', null, v.icono(TIPO[x.tipo][1]), crea('span', null, x.tipo === 'cambio_de_fecha' && x.existente && !x.existente.fecha ? 'Fecha para un acuerdo que ya existe' : TIPO[x.tipo][0]), !existe && v.enlace({ texto: 'Corregir', icono: 'edita', alTocar: corrige })), crea('h3', null, x.texto), suCita,
    // de dónde salió quién o cuándo, si no está en el mismo renglón: un encabezado, la respuesta de alguien, una etiqueta
    [...new Set([x.responsable && p.cruda.responsable != null && p.cruda.fuente?.responsable, x.fecha && p.cruda.fuente?.fecha].filter((t) => t && !citaTapada(c, n, p, t)))].map((t) => crea('p.q-cita', null, `«${sinPunto(t)}»`)),
    pendiente && crea('p.q-dicho', null, crea('b', null, decision ? 'Es sobre este acuerdo' : 'El pendiente'), pendiente.texto, crea('small', null, [decision && pendiente.responsable?.trato, pendiente.detalle].filter(Boolean).join('. '))),
    (!decision || x.reservado) && crea('div.q-datos', null,
      x.responsable && crea(existe ? 'span.q-dato' : 'button.q-dato', { type: existe ? null : 'button', 'aria-label': existe ? null : `Lo lleva ${x.responsable.trato}. Cambiar`, onclick: existe ? null : () => hoja('¿Quién se encarga?', (al) => quien(e, { elegida: x.responsable.id, alCambiar: (id) => al({ responsable: id }) })) }, cara(x.responsable), x.responsable.trato, !existe && v.icono('edita')),
      fecha && x.fecha && crea('button.q-dato', { type: 'button', 'aria-label': `Para el ${x.fecha_texto}. Cambiar`, onclick: () => hoja('¿Para cuándo?', (al) => cuando(e, c, { elegida: x.fecha, otra: x.fecha_otra, alCambiar: (d) => al({ fecha: d, fecha_otra: null }) })) }, v.icono('calendario'), x.existente?.fecha && x.existente.fecha !== x.fecha && crea('s', null, f(x.existente.fecha)), x.fecha_texto, v.icono('edita')),
      x.reservado && crea('span.q-dato', null, 'No sale en la junta'), deReservado),
    pregunta && crea('div.q-pregunta', null, crea('b', null, 'Parece que ya se hizo. ¿Cuál era?'), v.opciones([...cuales.map((y) => ({ texto: sinPunto(y.texto), nota: y.detalle, icono: 'si', alTocar: () => pon({ tipo: 'cumplido', acuerdo: y.id, texto: y.texto, suena_hecho: false }) })), { texto: 'Ninguno de estos', nota: 'Dejarlo como acuerdo nuevo', icono: 'mas', alTocar: () => pon({ suena_hecho: false }) }])),
    otra && crea('div.q-pregunta', null, crea('b', null, `¿Ahora lo lleva ${L.trato(otra)}?`), crea('p', null, `Las notas nombran a ${L.trato(otra)} y este acuerdo lo lleva ${x.existente.responsable.trato}.`), crea('div.q-fichas', null,
      crea('button', { type: 'button', onclick: () => pon({ decidio: true, toma: otra.id, fecha: x.fecha }) }, `Sí, ahora ${L.trato(otra)}`), crea('button', { type: 'button', onclick: () => pon({ decidio: true, fecha: x.fecha }) }, `Sigue con ${x.existente.responsable.trato}`))),
    !pregunta && parecido && crea('div.q-pregunta', null, crea('b', null, '¿Es el mismo que ya existe?'), crea('p', null, parecido.texto), crea('div.q-fichas', null,
      crea('button', { type: 'button', onclick: () => pon({ tipo: 'cambio_de_fecha', acuerdo: parecido.acuerdo, texto: e.vistos.get(parecido.acuerdo).texto, pregunta: null, fecha: x.fecha, mismo: true }) }, x.fecha ? 'Es el mismo, con otra fecha' : 'Es el mismo'), crea('button', { type: 'button', onclick: () => pon({ es_otro: true }) }, 'Es otro'))),
    x.fecha_otra && x.fecha_otra !== x.fecha && fecha && crea('div.q-pregunta', null, crea('b', null, `Las notas dicen «${x.fecha_dice}». ¿Cuál es?`), escoge({ nombre: 'Qué fecha', opciones: [x.fecha, x.fecha_otra].map((d) => ({ id: d, nombre: f(d) })), alCambiar: (d) => pon({ fecha: d, fecha_otra: null }) })),
    // solo la que toca enseña a quién escoger y qué fecha: con veinte propuestas, la pantalla se haría interminable
    !espera && !abierta && x.falta.length > 0 && crea('div.q-pregunta', { datos: { corta: '' } }, crea('div', null, (x.pregunta ? [x.pregunta] : x.falta.map((y) => y.pregunta)).map((t) => crea('b', null, t))), v.boton({ texto: 'Contestar', tipo: 'suave', chico: true, foco: `contesta-${p.id}`, alTocar: () => { c.mem.abierta = p.id; c.pinta(); } })),
    !espera && abierta && falta('responsable') && crea('div.q-pregunta', null, crea('b', null, falta('responsable').pregunta), p.cruda.persona_nueva && v.boton({ texto: `Agregar a ${p.cruda.persona_nueva.nombre}`, icono: 'mas', tipo: 'suave', chico: true, foco: `agrega-${p.id}`, alTocar: () => agrega(e, c, [p.cruda.persona_nueva.nombre]) }), quien(e, { nombre: '¿Quién se encarga?', alCambiar: (id) => pon({ responsable: id }) })),
    !espera && abierta && falta('fecha') && crea('div.q-pregunta', null, crea('b', null, falta('fecha').pregunta), cuando(e, c, { nombre: '¿Para cuándo?', alCambiar: (d) => pon({ fecha: d }) })),
    abierta && falta('motivo') && crea('div.q-pregunta', null, crea('b', null, falta('motivo').pregunta), escoge({ nombre: 'Motivo', opciones: MOTIVOS.map((t) => ({ id: t, nombre: t })), alCambiar: (t) => pon({ motivo: `${t}.` }) })),
    abierta && falta('detiene') && crea('div.q-pregunta', null, crea('b', null, falta('detiene').pregunta), queLoDetiene(e, { nombre: 'Escoge lo que más se parezca', sin: [x.responsable?.id], alCambiar: (d) => { if (d && (!L.DETIENE[d.que].pide || d.de != null)) pon({ detiene: avance(e, d) }); } })),
    x.freno && !espera && crea('p.q-dicho', { datos: { tono: 'cuidado' } }, crea('b', null, `Ya se pospuso ${L.veces(x.freno.van)}`), x.freno.detiene ? conPunto(x.freno.detiene.frase) : 'Antes de darle otra fecha, vean si conviene tomar otra opción.'),
    x.avisos.filter((y) => y.clase !== 'parecido').map((y) => crea('p.q-nota', null, y.texto)),
    crea('div.q-si-no', null, sinContestar ? crea('p.q-espera', null, sinContestar) : x.freno ? v.boton({ texto: 'Ver opciones', icono: 'pasa', tipo: viva ? 'fuerte' : 'suave', foco: `si-${p.id}`, alTocar: frena }) : si(viva ? 'fuerte' : 'suave'),
      noQueda({ texto: decision ? 'No se decidió' : x.tipo === 'nuevo' ? 'No es acuerdo' : 'No, déjalo igual' }),
      // las notas no siempre dicen si algo es un encargo o ya se decidió: la persona lo cambia aquí, y si se arrepiente regresa con quién y para cuándo
      !existe && !espera && v.enlace({ texto: decision ? 'Es un acuerdo' : 'Es una decisión', alTocar: () => pon({ tipo: decision ? 'nuevo' : 'decision', reservado: x.reservado }) })));
}

// ================================================================== anotar uno a mano

/** Desde las notas llega con lo que se le entendió a ese renglón: qué, quién y para cuándo. Ese renglón también puede ser una decisión, que no lleva quién ni cuándo. */
export function apuntaUno(e, c, { texto = '', de = null, responsable = null, fecha = null, reservado = false, decision = false } = {}) {
  const clave = `apunta/${de ?? ''}`, b = borrador(c, clave); if (b.texto === undefined) Object.assign(b, { texto, a: responsable, para: fecha, reservado, decision });
  const hoja = v.abreHoja({ titulo: b.decision ? 'Una decisión' : 'Un acuerdo nuevo', cuerpo: '' });
  const guarda = () => {
    const t = b.texto.trim(), dice = /[.!?…]$/.test(t) ? t : `${t}.`; hoja.cierra();
    if (b.decision) return guardaBorrador(c, clave, { clase: 'propuesta', datos: { de, propuesta: { id: e.idNuevo(), propia: true, tipo: 'decision', texto: mayuscula(dice), reservado: !!b.reservado, estado: 'confirmada' } }, dice: `${QUEDO.decision}: ${b.reservado ? 'una reservada' : sinPunto(t)}`, aviso: QUEDO.decision });
    guardaBorrador(c, clave, { clase: 'propuesta', datos: { de, propuesta: { id: e.idNuevo(), propia: true, tipo: 'nuevo', texto: dice.charAt(0).toUpperCase() + dice.slice(1), responsable: b.a, fecha: b.para ?? null, reservado: !!b.reservado, es_otro: true, estado: 'confirmada' } }, dice: `Quedó como acuerdo: ${b.reservado ? 'uno reservado' : sinPunto(t)}`, aviso: b.a == null || !b.para ? 'Se guardó, pero le falta responsable o fecha' : 'Quedó como acuerdo' });
  };
  // el mismo acuerdo escrito dos veces divide el seguimiento: si se parece a uno que ya existe, se pregunta
  const esElMismo = (x) => hoja.pon({ titulo: '¿Es el mismo que ya existe?', sub: `«${sinPunto(x.texto)}», de ${x.responsable?.trato ?? 'nadie todavía'}. ${x.detalle}`, regresar: forma, cuerpo: v.opciones([
    { texto: 'Es el mismo', nota: x.estado === 'por_completar' ? 'Completar el que ya está' : 'Darle otra fecha al que ya está', icono: 'calendario', alTocar: () => { const paso = x.estado === 'por_completar' ? 'completa' : 'fecha', y = borrador(c, `${x.id}/${paso}`); if (b.para && b.para !== x.fecha) y.para = b.para; if (paso === 'completa' && b.a != null) y.a = b.a; tiraBorrador(c, clave); contesta(e, c, x.id, paso); } },
    { texto: 'Es otro', nota: 'Guardarlo como acuerdo nuevo', icono: 'mas', alTocar: guarda }]) });
  const forma = () => {
    const mal = crea('p.q-error', { role: 'alert' });
    hoja.pon({ titulo: b.decision ? 'Una decisión' : 'Un acuerdo nuevo', cuerpo: [
      de != null && v.segmentos({ nombre: 'Qué es', elegida: b.decision ? 'decision' : 'nuevo', opciones: [{ id: 'nuevo', nombre: 'Es un acuerdo' }, { id: 'decision', nombre: 'Es una decisión' }], alCambiar: (id) => { b.decision = id === 'decision'; forma(); } }),
      v.panel({}, v.campo({ nombre: b.decision ? 'Qué se decidió' : 'Qué se va a hacer', tipo: 'textarea', renglones: 3, valor: b.texto, ejemplo: b.decision ? null : 'Por ejemplo: Traer tres cotizaciones de tarimas', ayuda: b.decision ? null : AYUDA, alCambiar: (y) => { b.texto = y; } })),
      !b.decision && v.panel({}, conNombre('¿Quién se encarga?', quien(e, { elegida: b.a, alCambiar: (d) => { b.a = d; } }))), !b.decision && v.panel({}, conNombre('¿Para cuándo?', cuando(e, c, { elegida: b.para, alCambiar: (d) => { b.para = d; } }))),
      v.panel({}, v.interruptor({ ...comoReservado(b.decision), prendido: !!b.reservado, alCambiar: (y) => { b.reservado = y; } })), e.dondeQueda && crea('p.q-nota', null, e.dondeQueda), mal,
    ].filter(Boolean), botones: [v.boton({ texto: 'Guardar', tipo: 'fuerte', icono: 'si', alTocar: () => {
      if (!b.texto.trim()) return avisaQueFalta(mal, b.decision ? 'Escribe qué se decidió.' : 'Escribe qué se va a hacer.');
      if (b.decision) return guarda();
      const igual = L.parecidos(e.datos, b.texto, e.hoy)[0], x = igual && e.vistos.get(igual.id); return x ? esElMismo(x) : guarda();
    } })] });
  };
  forma();
}

// ================================================================== el cierre

/** Lo que se hizo hoy, además de lo nuevo: sale en el cierre y es lo que se lee. */
const deHoyMismo = (e, l, que) => l.filter((x) => x[que].dia === e.hoy);
/** La captura de una decisión, para poder quitarla. La de un acuerdo se guardó junto con sus cambios. */
const deLaDecision = (e, x) => e.deHoy.find((y) => (x.acuerdo ? y.clase === 'cambios' && y.datos.acuerdo === x.acuerdo && y.datos.pasos.some((p) => p.que === 'decide' && sinPunto(p.texto) === sinPunto(x.texto)) : y.clase === 'propuesta' && y.datos.propuesta.tipo === 'decision' && [y.datos.de, y.datos.propuesta.id].includes(x.id)));
/** Lo de hoy, persona por persona, con letra para leerse en voz alta. Mientras no cierre, cada cosa se puede corregir ahí mismo. */
function enVozAlta(e, c, m) {
  const grupos = L.agrupaPorResponsable([...m.nuevos, ...m.traspasos, ...m.completados, ...m.a_medias, ...m.movidos]), nuevo = new Set(m.nuevos.map((x) => x.id)), paso = new Set(m.traspasos.map((x) => x.id)), listo = new Set([...m.completados, ...m.a_medias].map((x) => x.id)), desde = (x) => !m.anterior || x.dia > m.anterior, hechos = deHoyMismo(e, m.cumplidos, 'cumplido'), abierta = !e.estaJunta?.cerrada;
  if (!grupos.length && !m.decisiones.length && !m.cancelados.length && !hechos.length) return crea('p.q-nota', null, deEse(e, 'Hoy no hubo acuerdos nuevos ni cambios.', 'No hubo acuerdos nuevos ni cambios.'));
  const dice = (x) => (x.falta.length ? [x.fecha && `Para el ${f(x.fecha)}`, x.falta.includes('responsable') ? 'Falta responsable' : null, x.falta.includes('fecha') ? 'Falta la fecha' : null].filter(Boolean).join('. ') : paso.has(x.id) ? `Antes lo llevaba ${x.traspasos.find(desde).de.trato}. ${x.fecha ? `${x.atrasado ? 'Era' : 'Es'} para el ${f(x.fecha)}` : 'Falta la fecha'}` : nuevo.has(x.id) || listo.has(x.id) ? `Para el ${f(x.fecha)}` : `Pasó del ${f(x.movimientos.find(desde).de)} al ${f(x.fecha)}`);
  const renglon = (texto, abajo, tono, liga) => crea('li', null, crea('div', null, texto, abajo && crea('small', { datos: { tono } }, abajo)), abierta && liga && v.enlace(liga));
  const aparte = (icono, titulo, l, uno, quita, dice_ = (x) => x.texto) => l.length > 0 && crea('li', null, crea('span.q-cara', { datos: { tam: 'media' }, 'aria-hidden': 'true' }, v.icono(icono)), crea('b', null, titulo), crea('ul', null, l.map((x) => renglon(dice_(x), uno(x), null, quita(x)))));
  const quitaDecision = (x) => { const y = deLaDecision(e, x); return y && { texto: 'Quitar', alTocar: () => c.quita(y.id, y.datos.pasos?.some((p) => p.que === 'mueve') ? 'Se quitó la decisión, y con ella la fecha nueva' : 'Se quitó la decisión') }; }, quitaCierre = (x) => seContesto(e, x.id) && { texto: 'Quitar', alTocar: () => quitaRespuesta(e, c, x) };
  return crea('ul.q-lee', null, grupos.map((g) => crea('li', null, cara(g.responsable, 'media'), crea('b', null, g.responsable?.trato ?? 'Sin responsable'), crea('ul', null, g.acuerdos.map((x) => renglon(x.texto, dice(x), x.falta.length ? 'cuidado' : null, { texto: 'Corregir', alTocar: () => contesta(e, c, x.id) }))))),
    aparte('promesa', 'Se decidió', m.decisiones, (x) => sobreQue(x), quitaDecision, (x) => conPunto(mayuscula(x.texto))), aparte('no', 'Ya no van', m.cancelados, (x) => [deQuien(x), sinPunto(x.cancelado.motivo)].filter(Boolean).join('. '), quitaCierre), aparte('si', `${deEse(e, 'Hoy se', 'Se')} ${hechos.length === 1 ? 'dio por cumplido' : 'dieron por cumplidos'}`, hechos, (x) => [deQuien(x), x.cumplido.nota && sinPunto(x.cumplido.nota)].filter(Boolean).join('. '), quitaCierre));
}
/** Lo que conviene preguntar antes de levantarse: a quién le toca, para cuándo, o la fecha nueva de lo que hoy se decidió. */
function faltaCompletar(e, c, m) {
  const l = [...m.nuevos, ...m.incompletos].filter((x) => x.falta.length).map((x) => ({ x, paso: 'completa', pregunta: x.falta.length === 2 ? '¿Quién se encarga y para cuándo?' : x.falta[0] === 'responsable' ? (x.fecha < e.hoy ? `¿Quién se encarga y para cuándo? Era para el ${f(x.fecha)}` : `¿Quién se encarga? Es para el ${f(x.fecha)}`) : `¿Para cuándo lo tiene ${deQuien(x)}?` }));
  for (const x of e.vistos.values()) if (x.estado === 'abierto' && x.atrasado && !x.reservado && x.decisiones.some((y) => y.dia === e.hoy) && !x.movimientos.some((y) => y.dia === e.hoy)) l.push({ x, paso: 'fecha', pregunta: `Ya se decidió, pero su fecha del ${f(x.fecha)} ya pasó. ¿Para cuándo queda?` });
  return l;
}
/** Un pendiente de la propia junta, en un renglón que lleva a resolverlo. */
const avisa = (titulo, texto, href) => crea('a.q-aviso', { href }, v.icono('aviso'), crea('span', null, titulo, crea('small', null, texto)), v.icono('punta'));
export function cierre(e, c) {
  if (e.estaJunta?.cerrada) return yaCerro(e, c);
  const m = e.minutaDeHoy, n = leNotas(e, c), { faltaron } = e, sinRevisar = n?.faltan.length ?? 0, huecos = faltaCompletar(e, c, m), hay = m.nuevos.length + m.movidos.length + m.traspasos.length + m.completados.length + m.a_medias.length + m.decisiones.length + m.cancelados.length + deHoyMismo(e, m.cumplidos, 'cumplido').length, yaSalio = e.estaJunta?.mandada ? ' Ya habías mandado la minuta. Al cerrar, conviene mandarla otra vez.' : '';
  const llena = (y, seguidos) => { c.mem.seguidos = seguidos ? huecos.length : null; contesta(e, c, y.x.id, y.paso); };
  // «Completar los 2»: al guardar uno se abre el siguiente
  if (c.mem.seguidos && huecos.length && huecos.length < c.mem.seguidos) globalThis.setTimeout(() => { if (c.ruta.pantalla === 'cierre' && !document.querySelector('dialog[open]')) llena(huecos[0], true); }, 260); else if (!huecos.length) c.mem.seguidos = null;
  const cierra = () => v.boton({ texto: huecos.length ? 'Cerrar así' : 'Cerrar la junta', icono: 'si', tipo: huecos.length ? (c.compu ? 'claro' : 'suave') : 'fuerte', foco: 'cierra', alTocar: async () => { await c.anota({ clase: 'cierra', datos: { faltaron: [...faltaron] }, dice: 'Cerraste la junta', aviso: 'La junta cerró. Ya está la minuta' }); c.mem.recienCerro = true; c.ve('minuta', null, { ver: 'minuta' }); } });
  const lista = crea('div.q-fichas', { datos: { tono: 'falta' }, role: 'group', 'aria-label': '¿Faltó alguien?' }, e.gente.filter((p) => p.comite).map((p) => crea('button', { type: 'button', 'aria-pressed': String(faltaron.includes(p.id)), datos: { foco: `falto-${p.id}` }, onclick: () => marcaFalta(e, c, p) }, cara(p), L.trato(p))));
  return [
    v.frase({ regresar: { texto: 'Junta nueva', href: c.liga('nueva') }, cuando: deEse(e, null, e.cuando), titulo: hay ? 'Léanlo en voz alta antes de cerrar.' : deEse(e, 'Hoy no hubo nada nuevo.', 'No hubo nada nuevo.'), texto: `${hay ? 'Si alguien entendió otra cosa, todavía se puede corregir.' : 'Se puede cerrar así. La minuta va a decir cómo va lo pendiente.'}${yaSalio}`, acciones: c.compu ? [cierra()] : null }),
    sinRevisar > 0 && avisa(sinRevisar === 1 ? 'Queda una propuesta por confirmar' : `Quedan ${sinRevisar} propuestas por confirmar`, `No ${sinRevisar === 1 ? 'va' : 'van'} a salir en la minuta.`, c.liga('nueva')),
    e.repaso.faltan > 0 && avisa(e.repaso.faltan === 1 ? 'Falta uno por repasar' : `Faltan ${e.repaso.faltan} por repasar`, `En la minuta ${e.repaso.faltan === 1 ? 'va' : 'van'} a salir con la fecha que ya ${e.repaso.faltan === 1 ? 'tenía' : 'tenían'}.`, c.liga('repaso')),
    huecos.length > 0 && crea('section.v-panel.q-decide', null, crea('h2', null, v.icono('aviso'), 'Falta completar'), crea('ul', null, huecos.map((y) => crea('li', null, crea('div', null, crea('b', null, y.pregunta), crea('small', null, y.x.texto)), huecos.length === 1 && v.boton({ texto: y.paso === 'fecha' ? 'Darle fecha' : 'Completar', chico: true, tipo: 'fuerte', foco: `falta-${y.x.id}`, alTocar: () => llena(y) })))), huecos.length > 1 && v.boton({ texto: `Completar los ${huecos.length}`, icono: 'edita', tipo: 'fuerte', foco: 'completa-todos', alTocar: () => llena(huecos[0], true) })),
    v.rejilla('ancha-angosta', crea('div.v-pila', null, v.panel({ titulo: deEse(e, 'Lo que quedó hoy', 'Lo que quedó ese día') }, enVozAlta(e, c, m)), v.boton({ texto: 'Anotar uno que faltó', icono: 'mas', tipo: 'claro', alTocar: () => apuntaUno(e, c) })), crea('div.v-pila', null, v.panel({ titulo: '¿Faltó alguien?', sub: 'Marca a quien no vino. Va a salir en la minuta.' }, lista),
      huecos.length > 0 && crea('p.q-nota', null, `Si cierras así, ${huecos.length === 1 ? 'ese acuerdo vuelve' : 'esos acuerdos vuelven'} a salir en la próxima junta.`),
      !c.compu && cierra())),
  ];
}
