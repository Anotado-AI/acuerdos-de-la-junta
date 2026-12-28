// La lista completa de acuerdos y la ficha de cada uno, con su historia.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import * as L from '../../motor/acuerdos.js';
import { tapaReservados } from '../calcula.js';
import { antesDeVerlo, contesta, cumple, loDeHoy, naceDe, quitaLoDeHoy, quitaNacido, reabre } from './contesta.js';
import { apuntaUno, destapa } from './junta.js';
import { aDia, aFecha, diaYMes, f, listaConMemoria, listaYFicha, mayuscula, motivoDe, cambios, seMovio, siglas, sinPunto } from './piezas.js';
const { crea } = v;

/** Lo reservado siempre llega tapado y se ve al pedirlo mientras no se cambie de pantalla. */
function conLoTapado(e, c) { c.destapa ??= (id) => destapa(c, `acuerdo/${id}`); return tapaReservados(e, (id) => !!c.mem.descubiertas?.[`acuerdo/${id}`]); }

/** El que lleva más tiempo sin cumplirse. Si ya cambió de fecha, lo dice: en la lista sale con la última. */
const elMasViejo = (x) => x && (x.pospuesto ? `El más viejo se acordó primero para el ${f(x.fecha_original)} y ya cambió de fecha ${L.veces(x.movido)}.` : `El más viejo era para el ${f(x.fecha_original)}.`);

export function acuerdos(e_, c) {
  const e = conLoTapado(e_, c);
  // lo reservado va en su propio filtro: así «Pendientes» trae los mismos que dice el encabezado
  const a = e.acuerdos, de = (k) => a.grupos.find((x) => x.clave === k).acuerdos.filter((x) => !x.reservado), reservados = a.grupos.flatMap((x) => x.acuerdos).filter((x) => x.reservado);
  if (a.vacio) return v.panel({}, v.vacio({ imagen: 'lista', titulo: a.vacio.titulo, texto: a.vacio.texto, boton: { texto: a.vacio.accion, icono: a.vacio.va, tipo: 'fuerte', href: c.liga(a.vacio.va) } }));
  const [atrasados, enTiempo, incompletos, cumplidos, cancelados] = ['atrasados', 'en_tiempo', 'por_completar', 'cumplidos', 'cancelados'].map(de), vivos = [...atrasados, ...incompletos, ...enTiempo];
  // de uno tapado no se dice de quién es ni para cuándo, y ninguna búsqueda lo encuentra: su nombre también delata que existe
  const tapado = (abre, elegido, x) => ({ id: x.id, nombre: 'Un acuerdo reservado', elegido: x.id === elegido, alTocar: () => abre('acuerdo')(x.id), contexto: `Se ${L.vieneDeAntes(x) ? 'anotó' : 'acordó'} el ${f(x.creado)}`, punta: true, busca: '\u0001', grupos: 'reservados' });
  const fila = (abre, elegido) => (x) => {
    if (e.tapados?.has(x.id)) return tapado(abre, elegido, x);
    const vive = x.estado === 'abierto' || x.estado === 'por_completar', decide = vive && x.detiene?.que === 'decision';
    return { id: x.id, nombre: x.texto, elegido: x.id === elegido, alTocar: () => abre('acuerdo')(x.id), motivo: motivoDe(x), contexto: [x.responsable?.trato, vive && x.detiene?.frase, x.reservado && 'Reservado'].filter(Boolean).join('. '), micro: cambios(x), punta: true, estado: decide ? 'detenido' : null,
      busca: `${x.texto} ${x.responsable?.nombre ?? ''} ${x.tema ?? ''}`, grupos: x.reservado ? 'reservados' : [x.estado === 'abierto' && 'pendientes', x.atrasado && 'atrasados', decide && 'decision', x.estado].filter(Boolean).join(' ') };
  };
  const filtros = [{ id: 'pendientes', nombre: 'Pendientes' }, atrasados.length && { id: 'atrasados', nombre: 'Atrasados' }, vivos.some((x) => x.detiene?.que === 'decision') && { id: 'decision', nombre: 'Por decidir' }, incompletos.length && { id: 'por_completar', nombre: 'Por completar' }, { id: 'cumplido', nombre: 'Cumplidos' }, cancelados.length && { id: 'cancelado', nombre: 'Ya no van' }, reservados.length && { id: 'reservados', nombre: 'Reservados' }, { id: 'todos', nombre: 'Todos' }].filter(Boolean);
  if (c.ruta.consulta?.ver && c.mem.vieneDe !== c.ruta) c.mem.lista = { filtro: filtros.some((x) => x.id === c.ruta.consulta.ver) ? c.ruta.consulta.ver : 'pendientes' };
  c.mem.vieneDe = c.ruta;
  return [
    v.frase({ titulo: e.junta.frase, texto: [elMasViejo(e.junta.mas_viejo?.acuerdo), L.aparteReservados(e.junta.reservados)].filter(Boolean).join(' ') || null, cuenta: { titulo: 'Los acuerdos registrados', renglones: e.junta.cifras.registrados.de.map((p) => ({ nombre: p.que, valor: String(p.valor) })), total: { nombre: 'En total', valor: String(e.junta.cifras.registrados.valor) } },
      acciones: [v.boton({ texto: 'Anotar un acuerdo', icono: 'mas', tipo: 'claro', alTocar: () => apuntaUno(e, c) })] }),
    listaYFicha(c, { clave: 'acuerdo', primero: vivos[0]?.id ?? cumplidos[0]?.id ?? reservados[0]?.id, ficha: (id) => laFicha(e, c, id, 'lado'),
      lista: (abre, elegido) => listaConMemoria(c, 'lista', { clase: 'q-lista', alVer: (id) => abre('acuerdo')(id), titulo: 'Todos los acuerdos', buscar: 'Persona, tema o palabra', filtros, filtro: atrasados.length + enTiempo.length ? 'pendientes' : 'todos', limite: 25, columnas: { nombre: 'Acuerdo', micro: 'Cambió de fecha' }, filas: [...vivos, ...cumplidos, ...cancelados, ...reservados].map(fila(abre, elegido)), vacio: { icono: 'si', titulo: 'No hay acuerdos en este filtro', texto: 'Prueba con otro filtro.' } }) }),
  ];
}

const elDeLaRuta = (e, c) => [...e.vistos.values()].find((x) => String(x.id) === c.ruta.id);
export const ficha = (e, c) => laFicha(e, c, elDeLaRuta(e, c)?.id, 'completa');
export const tituloDe = (e, c) => { const x = elDeLaRuta(e, c); return x?.reservado ? 'Acuerdo reservado' : sinPunto(x?.texto ?? 'Acuerdo'); };

const DE_LA_HISTORIA = { cumplido: 'bien', cancelado: 'mal', cambio: 'cuidado', avance: null, nace: null };
/** Lo primero de la ficha: qué conviene hacer con este acuerdo. */
function consejo(e, x) {
  const vive = x.estado === 'abierto', van = vive && L.fechasNuevas(e.crudos.get(x.id), e.hoy), decidido = x.decisiones.at(-1);
  if (x.estado === 'cumplido') return { titulo: x.detalle, texto: x.cumplido.nota ?? (decidido && !decidido.reservado ? `Se decidió: «${sinPunto(decidido.texto)}».` : null), tono: 'bien' };
  if (x.estado === 'cancelado') return { titulo: 'Ya no va', texto: x.detalle, tono: 'gris' };
  if (x.estado === 'por_completar') return { titulo: x.detalle, texto: 'Mientras no se complete, no cuenta como pendiente de nadie.', tono: 'cuidado' };
  if (x.detiene?.que === 'decision') return { titulo: x.detiene.frase, texto: x.detiene.texto, tono: 'cuidado' };
  if (decidido && x.atrasado && !x.detiene && !x.movimientos.some((m) => m.dia >= decidido.dia)) return { titulo: 'Ya se decidió. Falta la fecha nueva', texto: decidido.texto, tono: 'cuidado' };
  if (van.decide && x.atrasado) return { titulo: `Ya se pospuso ${L.veces(van.van)}`, texto: 'Antes de darle otra fecha, vean si conviene recortarlo al primer paso, pasárselo a otra persona o quitarlo porque ya no va.', tono: 'mal' };
  if (x.detiene) return { titulo: x.detiene.frase, texto: [x.detiene.texto, x.necesita?.choca].filter(Boolean).join(' '), tono: x.atrasado ? 'mal' : 'cuidado' };
  if (x.atrasado) return { titulo: 'Pregunta qué lo detiene', texto: x.ultimo_avance?.texto ?? 'Nadie ha dicho por qué se atrasó.', tono: 'mal' };
  return { titulo: x.dias_para_vencer === 0 ? 'Vence hoy' : x.dias_para_vencer === 1 ? 'Vence mañana' : `Va en tiempo: vence el ${f(x.fecha)}`, texto: x.ultimo_avance?.texto, tono: x.dias_para_vencer < 2 ? 'cuidado' : 'azul' };
}
/** El texto de un acuerdo es una oración, no un nombre: su título va más chico. */
const grande = (nodo) => { nodo.classList.add('q-completa'); return nodo; }, chica = (nodo) => { nodo.classList.add('q-lado'); return nodo; };
export function laFicha(e_, c, id, modo) {
  const e = conLoTapado(e_, c), x = L.fichaDeAcuerdo(e.datos, id, e.hoy), lado = modo === 'lado'; if (!x) return null;
  if (e.tapados?.has(id)) { const nodo = v.ficha({ modo, titulo: x.texto, texto: 'No sale en la junta ni en la minuta.', siglas: '?', regresar: lado ? null : { texto: 'Acuerdos', href: c.liga('acuerdos') }, acciones: [v.boton({ texto: 'Verlo', icono: 'pasa', alTocar: () => antesDeVerlo(c, id) })] }); return lado ? chica(nodo) : grande(nodo); }
  const vive = x.estado === 'abierto' || x.estado === 'por_completar', mia = loDeHoy(e, id), decide = vive && x.detiene?.que === 'decision';
  const nacio = naceDe(e, id), mas = () => v.abreHoja({ titulo: 'Qué más se puede hacer', sub: x.texto, cuerpo: v.opciones([
    { texto: 'Lo toma otra persona', icono: 'personas', alTocar: () => contesta(e, c, id, 'otra') }, { texto: 'Escribirlo mejor', nota: 'Para que quede claro cuándo ya está listo', icono: 'edita', alTocar: () => contesta(e, c, id, 'escribe') }, nacio ? { texto: 'Quitarlo', nota: 'Se anotó hoy por error', icono: 'no', alTocar: () => { v.cierraHoja(); quitaNacido(c, nacio, x); } } : { texto: 'Ya no va', nota: 'Pide el motivo', icono: 'no', alTocar: () => contesta(e, c, id, 'quita') },
    { texto: x.reservado ? 'Quitarle lo reservado' : 'Marcarlo como reservado', nota: x.reservado ? 'Regresa al repaso, a la minuta y a los recordatorios' : 'No sale en el repaso, la minuta ni los recordatorios', icono: 'aviso', alTocar: () => { v.cierraHoja(); c.anota({ clase: 'cambios', datos: { acuerdo: id, pasos: [{ que: 'reserva', si: !x.reservado }] }, dice: `${x.reservado ? 'Volvió a la junta' : 'Quedó reservado'}: ${sinPunto(x.texto)}`, aviso: x.reservado ? 'Vuelve a salir en la junta' : 'Ya no sale en la junta ni en la minuta' }); } },
  ]) });
  const acciones = !vive ? [v.boton({ texto: 'Volver a abrirlo', icono: 'reinicia', alTocar: () => reabre(c, x) }), x.cumplido && v.boton({ texto: x.cumplido.nota ? 'Cambiar la nota' : 'Agregar nota', icono: 'edita', tipo: 'claro', alTocar: () => contesta(e, c, id, 'nota') })].filter(Boolean) : [
    decide ? v.boton({ texto: 'Anotar la decisión', icono: 'promesa', tipo: lado ? 'suave' : 'fuerte', alTocar: () => contesta(e, c, id, 'decide') }) : v.boton({ texto: x.estado === 'abierto' ? 'Nueva fecha' : 'Completarlo', icono: 'calendario', alTocar: () => contesta(e, c, id, x.estado === 'abierto' ? 'fecha' : 'completa') }),
    v.boton({ texto: 'Ya se hizo', icono: 'si', tipo: lado || decide ? 'suave' : 'fuerte', foco: `hecho-${id}`, alTocar: () => cumple(c, x) })];
  const pasado = [...x.historia].reverse().slice(0, lado ? 4 : 30), historia = v.historial(pasado.map((h) => ({ cuando: mayuscula(h.fecha), texto: h.texto, tono: DE_LA_HISTORIA[h.clave] })));
  // la pausa es de lo que está detenido; un cambio de fecha lleva su calendario
  pasado.forEach((h, i) => { if (h.clave === 'cambio') historia.children[i].querySelector('i').replaceChildren(v.icono('calendario')); });
  // lo demás que se puede contestar, a un toque
  const ligas = vive && crea('div.q-ligas', null, decide && v.enlace({ texto: 'Nueva fecha', alTocar: () => contesta(e, c, id, 'fecha') }), v.enlace({ texto: 'Sigue pendiente', alTocar: () => contesta(e, c, id, 'sigue') }), v.enlace({ texto: lado ? 'Más' : 'Más opciones', punta: true, alTocar: mas }));
  const liga = (y) => ({ nombre: y.texto, texto: `${[y.responsable?.trato, y.detalle].filter(Boolean).join('. ')}`, icono: 'acuerdos', tono: y.estado === 'cumplido' ? 'bien' : 'azul', href: c.liga('acuerdo', y.id) });
  const otros = [x.depende_de && v.panel({ titulo: 'Depende de' }, v.cambios([liga(x.depende_de)])), x.dependen.length > 0 && v.panel({ titulo: x.dependen.length === 1 ? 'Otro acuerdo lo espera' : 'Otros acuerdos lo esperan' }, v.cambios(x.dependen.map(liga)))];
  const anotado = mia.length > 0 && v.boton({ texto: 'Quitar lo que anotaste hoy', icono: 'reinicia', tipo: 'plano', chico: true, alTocar: () => quitaLoDeHoy(e, c, x) });
  const deAntes = L.vieneDeAntes(x), acordo = `Se ${deAntes ? 'anotó' : 'acordó'} el ${f(x.creado)}`;
  const quienLleva = x.responsable ? `${vive ? 'Lo lleva' : 'Lo llevó'} ${lado ? x.responsable.trato : [x.responsable.nombre, x.responsable.puesto && L.minuscula(x.responsable.puesto)].filter(Boolean).join(', ')}. ${acordo}.` : `Todavía no tiene responsable. ${acordo}.`;
  // lo primero es de cuándo era: en el celular la fecha y el atraso quedaban abajo de la historia
  const vence = vive && x.fecha && (x.atrasado || x.detiene) ? motivoDe(x) : null, comun = { titulo: x.texto, texto: [vence && crea('b.q-vence', { datos: { tono: vence.tono } }, `${vence.texto}. `), quienLleva], consejo: consejo(e, x), acciones };
  if (lado) return chica(v.ficha({ modo, ...comun, acciones: [], ligaFicha: { href: c.liga('acuerdo', id) }, secciones: [crea('div.v-ficha-pie.q-arriba', null, acciones), ligas, lineaDe(c, x, true), historia, anotado].filter(Boolean) }));
  return grande(v.ficha({ modo, ...comun, siglas: x.responsable ? siglas(x.responsable) : '?', regresar: { texto: 'Acuerdos', href: c.liga('acuerdos') }, secciones: [v.rejilla('ancha-angosta',
    crea('div.v-pila', null, ligas, x.fecha && v.panel({}, lineaDe(c, x)), v.panel({ titulo: 'Su historia' }, historia), anotado),
    crea('div.v-pila', null,
      v.panel({}, v.datos([{ nombre: deAntes ? 'Era para el' : 'Se acordó para el', valor: x.fecha_original ? f(x.fecha_original) : 'Sin fecha' }, x.movido > 0 && { nombre: vive ? 'Ahora es para el' : 'Quedó para el', valor: f(x.fecha), nota: seMovio(x) }, x.atrasado && { nombre: 'Atraso', valor: x.dias_de_atraso === 1 ? '1 día' : `${x.dias_de_atraso} días`, tono: 'mal', nota: x.dias_desde_original > x.dias_de_atraso ? `${x.dias_desde_original} desde la primera fecha` : null }, x.tema && { nombre: 'Tema', valor: x.tema }].filter(Boolean)), x.reservado && crea('p.q-candado.v-abajo', null, v.icono('aviso'), 'No sale en la junta ni en la minuta.')),
      otros, e.tieneQueVer?.(x, c)))] }));
}
/** Del día en que se acordó a hoy: en claro lo que iba en tiempo; en naranja, lo que pasó después de la primera fecha. */
function lineaDe(c, x, chica) {
  if (!x.fecha || !x.creado) return null;
  const nace = aDia(c, x.creado), original = aDia(c, x.fecha_original), fin = x.cumplido ?? x.cancelado, hasta = fin ? aDia(c, fin.quedo ?? fin.dia) : c.dia, ultimo = Math.max(hasta, aDia(c, x.fecha), original), aire = Math.max(3, Math.round((ultimo - Math.min(nace, original)) * 0.06)), tarde = hasta > original && !x.a_tiempo;
  const tramos = [{ de: nace, a: Math.min(hasta, original) }, tarde && { de: original, a: hasta, tono: 'naranja' }].filter((t) => t && t.a > t.de);
  // abajo van sus propias fechas: la que rige y la primera mandan; las demás salen si caben
  const desde = Math.min(nace, original), largo = ultimo + aire - desde, escala = [aDia(c, x.fecha), original, nace, ...x.movimientos.map((m) => aDia(c, m.a))].reduce((l, d) => (l.every((y) => Math.abs(y - d) >= largo * 0.17) ? [...l, d] : l), []).map((d) => ({ en: d, texto: diaYMes(aFecha(c, d)) }));
  return g.lineaDeTiempo({ titulo: 'Sus fechas', sub: x.movido && tarde ? 'En naranja, lo que pasó después de la primera fecha.' : null, clase: chica ? 'chica' : '', desde, hasta: ultimo + aire, hoy: c.dia, escala, dice: `Sus fechas. ${x.detalle}`,
    filas: [{ nombre: !x.movido ? 'Una sola fecha' : x.movido === 1 ? 'Un cambio' : `${x.movido} cambios`, valor: fin || !x.atrasado ? null : x.dias_de_atraso === 1 ? '1 día de atraso' : `${x.dias_de_atraso} días de atraso`, tramos, marcas: [{ en: original, texto: `Primera fecha: ${f(x.fecha_original)}` }, ...x.movimientos.map((m) => ({ en: aDia(c, m.a), texto: `Cambió al ${f(m.a)}` }))] }] });
}
