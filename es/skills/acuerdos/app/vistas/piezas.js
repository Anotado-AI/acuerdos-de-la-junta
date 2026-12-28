// Las piezas que comparten las pantallas de Acuerdos. Aquí no se cuenta nada: todo llega ya calculado de motor/acuerdos.js.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
const { crea } = v;

export const siglas = (p) => { const n = String(p.nombre).split(/\s+/); return n.length >= 4 ? n[0][0] + n.at(-2)[0] : n.slice(0, 2).map((x) => x[0]).join(''); };
export const cara = (p, tam) => crea('span.q-cara', { datos: { tam }, 'aria-hidden': 'true' }, p ? siglas(p) : '?');
/** Le quita el punto final a una oración, para ponerla en un renglón o entre comillas. */
export const sinPunto = (t) => String(t ?? '').replace(/\.$/, '');
export const conPunto = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
export const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const f = (fecha) => L.fechaCorta(fecha).replaceAll(' ', '\u00a0');      // una fecha no se parte en dos renglones
export const diaYMes = (fecha) => L.fechaCorta(fecha).split(' ').slice(1).join('\u00a0');      // «19 sep», para el pie de una gráfica
/** Cómo se le dice a quien lo lleva. Un acuerdo puede no tener a nadie todavía. */
export const deQuien = (x) => x.responsable?.trato ?? 'Sin responsable';
/** El reloj del armazón cuenta los días con números; las cuentas usan fechas. */
export const aFecha = (c, dia) => L.sumaDias(c.martes, dia);
export const aDia = (c, fecha) => L.diasEntre(c.martes, fecha);

// ───────────── Cómo se dice un acuerdo en un renglón ─────────────

/** Cuándo quedó uno cumplido: el día o, si solo se sabe eso, «a tiempo» o «después de su fecha». */
export const quedo = (x, el = '') => L.cuandoQuedo(x, f, el);
export function motivoDe(x) {
  if (x.estado === 'cumplido') return { texto: `Se cumplió ${quedo(x, 'el ')}`, tono: 'bien' };
  if (x.estado === 'cancelado') return { texto: 'Ya no va', tono: 'gris', icono: 'no' };
  if (x.estado === 'por_completar') return { texto: x.falta.length === 2 ? 'Sin responsable ni fecha' : x.falta[0] === 'fecha' ? 'Falta la fecha' : 'Sin responsable', tono: 'cuidado', icono: 'aviso' };
  if (x.atrasado) return { texto: x.dias_de_atraso === 1 ? 'Era para ayer' : `Era para el ${f(x.fecha)}, hace ${x.dias_de_atraso} días`, tono: 'mal', icono: 'reloj' };
  if (x.dias_para_vencer === 0) return { texto: 'Vence hoy', tono: 'cuidado' };
  return { texto: x.dias_para_vencer === 1 ? 'Vence mañana' : `Vence el ${f(x.fecha)}`, tono: 'gris', icono: 'calendario' };
}
export const seMovio = (x) => (!x.movido ? null : `Ya cambió de fecha ${L.veces(x.movido)}`);
/** Lo que se contestó en el repaso. */
export function respuestaDe({ respuesta, ahora: x }) {
  const como = typeof x.cumplido?.a_tiempo === 'boolean' ? `, ${quedo(x)}` : x.cumplido?.quedo ? ` ${quedo(x, 'el ')}` : '';
  return { cumplido: { texto: `Ya se hizo${como}`, tono: 'bien' }, fecha: { texto: `Ahora es para el ${f(x.fecha)}`, tono: 'azul', icono: 'calendario' }, sigue: { texto: 'Sigue pendiente', tono: 'gris' }, cancelado: { texto: 'Ya no va', tono: 'gris', icono: 'no' },
    traspaso: { texto: `Ahora lo lleva ${deQuien(x)}${x.fecha ? `, para el ${f(x.fecha)}` : ''}`, tono: 'azul', icono: 'personas' }, completado: { texto: 'Se completó', tono: 'azul', icono: 'si' }, a_medias: { texto: 'Todavía le falta un dato', tono: 'cuidado', icono: 'aviso' }, decidido: { texto: 'Ya se decidió', tono: 'azul', icono: 'promesa' } }[respuesta] ?? null;
}
/** Cuántas veces ha cambiado de fecha, para la columna de una lista. */
export const cambios = (x) => (x.movido ? crea('span.q-cambios', { title: [x.fecha_original, ...x.movimientos.map((m) => m.a)].map(f).join(', ') }, x.movido === 1 ? '1 vez' : `${x.movido} veces`) : null);
export const grupo = (p, nota) => crea('li.q-grupo', null, cara(p), crea('b', null, p ? p.nombre : 'Sin responsable'), nota);

// ───────────── Escoger: personas, fechas, motivos ─────────────

/** Fichas para escoger una. Tocar otra vez la escogida la quita, si se puede dejar en blanco. */
export function escoge({ nombre, opciones, elegida = null, alCambiar, blanco, clase }) {
  const caja = crea('div.q-fichas', { role: 'group', 'aria-label': nombre, clase: clase ?? '' }, opciones.map((o) => crea('button', { type: 'button', 'aria-pressed': String(o.id === elegida), datos: { foco: `ficha-${nombre}-${o.id}` }, onclick: (ev) => {
    elegida = blanco && elegida === o.id ? null : o.id;
    for (const b of caja.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget && elegida != null)); alCambiar(elegida);
  } }, o.persona && cara(o.persona), o.icono && v.icono(o.icono), o.nota ? crea('span', null, o.nombre, crea('small', null, o.nota)) : o.nombre)));
  return caja;
}
/** Dice qué falta en una hoja, junto a su botón de guardar. Se quita en cuanto la persona escribe o escoge algo: si sigue ahí, parece que la app no la está leyendo. */
export function avisaQueFalta(mal, texto) {
  mal.textContent = texto ?? ''; if (!texto) return;
  const cuerpo = mal.parentElement, quita = (ev) => { if (ev.type === 'click' && !ev.target.closest('button')) return; mal.textContent = ''; for (const t of ['input', 'click']) cuerpo.removeEventListener(t, quita); };
  for (const t of ['input', 'click']) cuerpo.addEventListener(t, quita);
  mal.scrollIntoView({ block: 'nearest' });
}
export const conNombre = (nombre, ...hijos) => crea('div.q-escoge', null, crea('span', null, nombre), hijos);
/** A quién le toca: el comité a un toque, y «Alguien más» enseña a los demás de la empresa. */
export function quien(e, { nombre = '¿Quién se encarga?', elegida = null, alCambiar, sin = [] }) {
  const deAqui = (p) => p.comite || p.nueva, comite = e.gente.filter((p) => deAqui(p) && !sin.includes(p.id)).sort((a, b) => !!b.nueva - !!a.nueva), otros = e.gente.filter((p) => !deAqui(p) && !sin.includes(p.id)), aLaVista = (l) => l.map((p) => ({ id: p.id, nombre: L.trato(p), persona: p })), caja = crea('div');
  const pon = (todos) => caja.replaceChildren(escoge({ nombre, opciones: [...aLaVista(todos ? [...comite, ...otros] : comite), ...(todos || !otros.length ? [] : [{ id: 'mas', nombre: 'Alguien más', icono: 'mas' }])], elegida, alCambiar: (id) => { if (id === 'mas') return pon(true); elegida = id; alCambiar(id); } }));
  pon(otros.some((p) => p.id === elegida)); return caja;
}
/** Para cuándo: las tres fechas de siempre a un toque y el calendario para las demás. Regresa la fecha como texto. */
export function cuando(e, c, { nombre = '¿Para cuándo?', elegida = null, alCambiar, sin = null, otra = null, despues = null }) {
  const desde = e.desde ?? e.hoy, rapidas = [...(despues ? [{ ...despues, texto: f(despues.fecha) }] : []), ...(otra ? [{ que: 'O bien', fecha: otra, texto: f(otra) }] : []), ...L.fechasRapidas(e.datos, desde)].filter((x, i, l) => x.fecha !== sin && l.findIndex((y) => y.fecha === x.fecha) === i), caja = crea('div.q-escoge');
  const pon = (abierto) => caja.replaceChildren(
    escoge({ nombre, clase: 'fechas', elegida: abierto ? 'otra' : elegida, opciones: [...rapidas.map((x) => ({ id: x.fecha, nombre: x.que, nota: x.texto })), { id: 'otra', nombre: 'Otra fecha', icono: 'calendario' }], alCambiar: (id) => { if (id === 'otra') return pon(true); const estaba = !!caja.querySelector('.v-cal'); elegida = id; if (estaba) pon(false); alCambiar(id); } }),
    abierto ? v.calendario({ nombre: 'Otra fecha', reloj: c.reloj, desde: aDia(c, desde), semanas: 6, elegido: elegida && aDia(c, elegida), alCambiar: (dia) => { elegida = aFecha(c, dia); alCambiar(elegida); } }) : '');
  pon(elegida != null && !rapidas.some((x) => x.fecha === elegida)); return caja;
}
/** Qué lo detiene y, si hace falta, quién lo destraba. Regresa { que, de }. */
export function queLoDetiene(e, { nombre = '¿Qué lo detiene?', elegido = null, sin = [], alCambiar }) {
  let que = elegido?.que ?? null, de = elegido?.de ?? null; const abajo = crea('div');
  const pon = () => abajo.replaceChildren(que && L.DETIENE[que].pide ? conNombre(L.DETIENE[que].pide, quien(e, { nombre: L.DETIENE[que].pide, elegida: de, sin: que === 'persona' ? sin : [], alCambiar: (id) => { de = id; alCambiar({ que, de }); } })) : '');
  const arriba = escoge({ nombre, blanco: true, elegida: que, opciones: Object.entries(L.DETIENE).map(([id, x]) => ({ id, nombre: x.nombre })), alCambiar: (id) => { que = id; if (!id || !L.DETIENE[id].pide) de = null; pon(); alCambiar(que ? { que, de } : null); } });
  pon(); return crea('div.v-pila', null, conNombre(nombre, arriba), abajo);
}
/** Lo que se guarda de un motivo. Si no se escribió nada, va en blanco: así se conserva lo último que se dijo. */
export function avance(e, x, texto = '', relleno = false) {
  const t = String(texto ?? '').trim(), p = x?.de != null && e.gente.find((y) => y.id === x.de), con = x?.que && L.DETIENE[x.que];
  return { que: x?.que ?? null, de: x?.de ?? null, texto: t ? conPunto(t) : relleno && con ? conPunto(p ? con.con.replace('{trato}', L.trato(p)) : con.nombre) : '' };
}

// ───────────── Pendientes por semana: una ficha por acuerdo ─────────────

const tonoDe = (x) => (x.atrasado ? 'mal' : x.detiene?.que === 'decision' || x.dias_para_vencer === 0 ? 'cuidado' : null);
/** Cada ficha es un acuerdo, en la columna de la semana en que vence, con el nombre de quien lo lleva o, si no cabe, sus iniciales. */
export function porSemana(columnas, { alTocar, nombres = false }) {
  const con = columnas.filter((s) => s.acuerdos.length || !['antes', 'despues'].includes(s.clave)), hay = (p) => con.some((s) => s.acuerdos.some(p));
  const nombre = (s) => (s.clave === 'antes' ? 'Antes' : s.clave === 'despues' ? 'Después' : s.clave === 's0' ? 'Hoy' : diaYMes(s.desde));
  return crea('div', null, crea('div.q-semanas', null, con.map((s) => crea('div.q-semana', { datos: { hoy: s.clave === 's0' } }, crea('div', null, s.acuerdos.map((x) => crea('button.q-ficha', { type: 'button', title: `${deQuien(x)}: ${x.texto}`, 'aria-label': `${deQuien(x)}: ${x.texto} ${x.detalle}`, datos: { tono: tonoDe(x) }, onclick: () => alTocar(x.id) }, x.responsable ? (nombres ? x.responsable.trato : siglas(x.responsable)) : nombres && 'Sin responsable', x.movido > 0 && crea('u', { 'aria-hidden': 'true' }, Array.from({ length: Math.min(5, x.movido) }, () => crea('i')))))), crea('span', null, nombre(s))))),
    crea('p.q-leyenda', { 'aria-hidden': 'true' }, hay((x) => x.atrasado) && crea('span', null, crea('i', { datos: { tono: 'mal' } }), 'Atrasado'), hay((x) => tonoDe(x) === 'cuidado') && crea('span', null, crea('i', { datos: { tono: 'cuidado' } }), !hay((x) => tonoDe(x) === 'cuidado' && x.dias_para_vencer !== 0) ? 'Vence hoy' : !hay((x) => tonoDe(x) === 'cuidado' && x.dias_para_vencer === 0) ? 'Espera una decisión' : 'Vence hoy o espera una decisión'), hay((x) => !tonoDe(x)) && crea('span', null, crea('i'), 'En tiempo'), hay((x) => x.movido) && crea('span', null, crea('i', { datos: { tono: 'punto' } }), 'Un punto por cada cambio de fecha')));
}

// ───────────── Listas que no pierden lo que se está buscando ─────────────

/** Una lista del armazón que recuerda la búsqueda y el filtro cuando la pantalla se vuelve a pintar. Si lo que se busca está en otro filtro, dice en cuál. */
export function listaConMemoria(c, clave, o) {
  const m = (c.mem[clave] ??= {}), nodo = v.lista({ ...o, filtro: m.filtro ?? o.filtro, alFiltrar: (id) => { m.filtro = id; revisa(); } }), caja = nodo.querySelector('input[type=search]'), ul = nodo.querySelector('.v-filas'), nada = ul.nextElementSibling;
  const quita = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function revisa() {
    const q = caja?.value.trim(); if (!q || nada.hidden) return;
    const hay = o.filas.filter((x) => quita(x.busca).includes(quita(q))), son = hay.length, en = o.filtros.find((y) => y.id !== 'todos' && y.id !== m.filtro && hay.length && hay.every((x) => x.grupos.split(' ').includes(y.id))) ?? o.filtros.find((y) => y.id === 'todos'), este = o.filtros.find((y) => y.id === (m.filtro ?? o.filtro));
    nada.replaceChildren(v.vacio(son ? { icono: 'lupa', titulo: `No está en «${este.nombre}»`, texto: `Hay ${son === 1 ? 'un acuerdo' : `${son} acuerdos`} en «${en.nombre}» con «${q}».`, boton: { texto: son === 1 ? 'Verlo' : 'Verlos', alTocar: () => { nodo.querySelectorAll('.v-filtros button')[o.filtros.indexOf(en)].click(); if (son === 1) o.alVer?.(hay[0].id); } } }
      : { icono: 'lupa', titulo: 'Ningún acuerdo coincide', texto: `Busqué «${q}» y no lo encontré. Prueba con otra palabra.` }));
  }
  if (caja) { if (m.busca) { caja.value = m.busca; caja.dispatchEvent(new Event('input')); revisa(); } caja.addEventListener('input', () => { m.busca = caja.value; revisa(); }); }
  return nodo;
}
/** En computadora, tocar un renglón cambia la ficha de al lado sin volver a pintar la lista. */
export function listaYFicha(c, { clave = 'elegido', lista, ficha, primero, rejilla = 'lista-ficha' }) {
  const hueco = crea('div.v-solo-compu'), pon = (id) => { c.mem[clave] = id; hueco.replaceChildren(ficha(id) ?? ''); };
  const abre = (pantalla) => (id) => {
    if (!c.compu) return c.ve(pantalla, id);
    pon(id);
    for (const li of nodo.querySelectorAll('.v-renglon')) { const es = li.dataset.mueve === `renglon-${id}`; es ? li.setAttribute('aria-current', 'true') : li.removeAttribute('aria-current'); }
  };
  const nodo = lista(abre, c.compu ? c.mem[clave] ?? primero : null);
  if (c.compu && (c.mem[clave] ?? primero) != null) hueco.replaceChildren(ficha(c.mem[clave] ?? primero) ?? ficha(primero) ?? '');
  return c.compu && !hueco.childElementCount ? nodo : v.rejilla(rejilla, nodo, c.compu ? hueco : null);
}
/** Cuántos renglones se ven de entrada: nunca se esconde uno solo. */
export const tope = (l, max) => (l.length > max + 1 ? max : undefined);
/** Lo que se va llenando en una hoja se guarda aquí hasta que se confirma: si se cierra sin querer, al volver a abrirla sigue escrito. */
export const borrador = (c, clave) => ((c.mem.borradores ??= {})[clave] ??= {});
export const tiraBorrador = (c, empieza) => { for (const k of Object.keys(c.mem.borradores ?? {})) if (k.startsWith(empieza)) delete c.mem.borradores[k]; };
/** Guarda lo que se llenó en una hoja y tira su borrador. Si no se pudo guardar, lo escrito se queda para la próxima vez que se abra. */
export const guardaBorrador = async (c, empieza, captura) => { const id = await c.anota(captura); if (id != null) tiraBorrador(c, empieza); return id; };
/** Un mensaje para mandar, con sus botones fijos al pie de la hoja y uno solo fuerte. `alMandar` avisa que se abrió o se copió, no que haya salido. */
export function paraMandar({ guarda, ...o }) {
  const cuerpo = v.mensaje({ ...o, texto: guarda.texto ?? o.texto }), dos = cuerpo.querySelector('.v-dos'), botones = [...dos.children]; dos.remove(); botones.forEach((b) => b.classList.add('q-mandar'));
  if (o.medios?.[0] === 'whatsapp') cuerpo.querySelector('.v-asunto')?.remove();      // el asunto es del correo: en un mensaje de WhatsApp confunde
  cuerpo.querySelector('textarea').addEventListener('input', (ev) => { guarda.texto = ev.target.value; });
  if (botones.length > 1) botones.filter((b) => b.classList.contains('fuerte')).forEach((b) => b.classList.replace('fuerte', 'suave'));
  return { cuerpo, botones };
}
/** «Lleva 3 juntas vencido»: se dice desde la segunda. De lo que ya venía de antes solo se saben las juntas desde que se anotó. */
export const llegaVencido = (x) => (!(x.juntas_vencido > 1) ? null : L.vieneDeAntes(x) ? `Ha llegado vencido a ${x.juntas_vencido} juntas desde que se anotó.` : `Lleva ${x.juntas_vencido} juntas vencido.`);
/** De quién fue una decisión y sobre qué acuerdo. */
export const sobreQue = (x, nombre = 'trato') => [x.de && `Lo decidió ${x.de[nombre]}`, x.sobre && `${x.de ? 'sobre' : 'Sobre'} «${sinPunto(x.sobre)}»`].filter(Boolean).join(', ');
/** «Trae 2 pendientes y otro sin fecha». */
export const loQueTrae = (abiertos, sinFecha) => { const a = abiertos && (abiertos === 1 ? '1 pendiente' : `${abiertos} pendientes`), b = sinFecha && (sinFecha === 1 ? `${a ? 'otro' : '1'} sin fecha` : `${a ? 'otros ' : ''}${sinFecha} sin fecha`); return a || b ? `Trae ${[a, b].filter(Boolean).join(' y ')}` : 'No trae pendientes'; };
export const enTexto = (partes) => partes.map((p) => ({ nombre: p.que, valor: String(p.valor) }));
