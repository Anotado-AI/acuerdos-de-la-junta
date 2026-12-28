// Lo que esta app necesita y no viene de las demás pantallas: cómo se empieza, la gente y sus datos, el nombre y el ritmo de la junta, la que quedó abierta
// o no se registró, el orden del día y la dirección para los celulares. Cada función recibe `e`, lo ya contado, y `c`, lo que se puede hacer (app.js).
import * as v from './piezas/componentes.js';
import * as L from '../motor/acuerdos.js';
import { idDePersona, juntaNueva, losQueVan, porContestar, soloEnNotas, ultimaJunta } from './registro.js';
import { antesDeVerlo } from './vistas/contesta.js';
import { aDia, aFecha, avisaQueFalta, borrador, cara, conNombre, escoge, f, guardaBorrador, mayuscula, paraMandar, sinPunto } from './vistas/piezas.js';
const { crea } = v;

const cuantas = (n, una, varias) => (n === 1 ? una : `${n} ${varias}`);
const panel = (o) => v.panel({}, v.vacio(o));

// ───────────── La app vacía ─────────────

const PARA_QUE = { hoy: 'Aquí vas a ver qué se repasa en cada junta.', nueva: 'Aquí se anota lo que se acuerde en cada junta.', acuerdos: 'Aquí van a estar todos los acuerdos, con su responsable y su fecha.', personas: 'Aquí vas a ver qué trae cada quien.', minuta: 'Aquí va a estar la minuta de cada junta.' };
/** Lo primero es la gente: sin ella no hay a quién encargarle nada. */
export const sinGente = (c, pantalla) => panel({ imagen: 'lista', titulo: 'Empieza por agregar a quienes van a la junta', texto: `${PARA_QUE[pantalla] ?? PARA_QUE.hoy} Con el nombre de cada quien basta para empezar.`, boton: { texto: 'Agregar a alguien', icono: 'mas', tipo: 'fuerte', alTocar: () => c.editaPersona() } });
/** Ya hay gente y todavía no hay junta. */
export function sinJunta(e, c) {
  return [
    v.frase({ cuando: e.larga, titulo: e.gente.length === 1 ? 'Ya está la primera persona.' : `Ya son ${e.gente.length} personas.`, texto: 'Agrega a quien falte. Cuando estén todos, empieza la junta y ahí se anota lo que se acuerde.', acciones: [v.boton({ texto: 'Empezar la junta', icono: 'pasa', tipo: 'fuerte', alTocar: () => empiezaJunta(c) }), v.boton({ texto: 'Agregar a alguien', icono: 'mas', tipo: 'claro', alTocar: () => c.editaPersona() })] }),
    v.lista({ titulo: 'Quiénes van', filas: e.gente.map((p) => ({ id: p.id, nombre: crea('span.q-con-cara', null, cara(p), crea('span', null, p.nombre)), motivo: { texto: p.puesto || 'Falta su puesto', tono: 'gris', icono: 'personas' }, boton: { texto: 'Cambiar sus datos', alTocar: () => c.editaPersona(p.id) } })) }),
  ];
}
/** «Junta nueva» un día en que nadie la ha empezado. */
export function sinEmpezar(e, c) {
  const ultima = ultimaJunta(c.datos, e.hoy);
  return [v.frase({ cuando: e.larga, titulo: e.junta.toca_hoy ? 'Hoy toca junta.' : 'Hoy no hay junta.', texto: e.junta.toca_hoy ? 'Empiézala para anotar lo que se acuerde.' : `Puedes empezar una${e.proxima ? `. La próxima toca el ${f(e.proxima)}` : ''}.`, acciones: [v.boton({ texto: e.junta.toca_hoy ? 'Empezar la junta' : 'Empezar una junta', icono: 'pasa', tipo: 'fuerte', alTocar: () => empiezaJunta(c) })] }),
    v.panel({ titulo: 'También puedes' }, v.opciones([
      { texto: 'Anotar un acuerdo que faltó', nota: `Queda en la junta del ${f(ultima.fecha)}`, icono: 'mas', alTocar: () => c.apunta() },
      { texto: 'Registrar una junta que ya pasó', nota: 'Escoges el día y anotas lo que se acordó', icono: 'calendario', alTocar: () => empiezaJunta(c, { otroDia: true }) },
    ]))];
}

// ───────────── Hoy, cuando no hay junta o no hay nada que repasar ─────────────

/** Lo que dice Hoy cuando nadie ha empezado la junta. Con la junta de hoy ya empezada, lo de siempre. */
export function enQueVa(e, c, deSiempre) {
  if (e.estaJunta) return deSiempre(e, c);
  const r = e.repaso, tarde = r.cuenta.de[0].valor, abierta = c.datos.juntas.findLast((j) => j.fecha < e.hoy && j.cerrada === false), ultima = ultimaJunta(c.datos, e.hoy), proxima = e.proxima && `La próxima junta es el ${f(e.proxima)}.`;
  const empieza = (tipo) => v.boton({ texto: e.junta.toca_hoy ? 'Empezar la junta' : 'Empezar una junta hoy', icono: 'pasa', tipo, alTocar: () => empiezaJunta(c) }), repasa = (tipo) => r.total > 0 && v.boton({ texto: r.faltan ? 'Revisar los pendientes' : 'Ver lo que se revisó', icono: 'acuerdos', tipo, href: c.liga('repaso') });
  const van = !r.total ? 'No hay nada por repasar.' : `Hay ${cuantas(r.total, 'un acuerdo', 'acuerdos')} por repasar${L.yAtrasados(tarde, r.total) || (r.total === 1 ? '' : ' y ninguno está atrasado')}.`;
  if (abierta) return { titulo: `La junta del ${f(abierta.fecha)} quedó abierta.`, texto: 'Ciérrala para que salga su minuta.', acciones: [v.boton({ texto: 'Cerrar esa junta', icono: 'si', tipo: 'fuerte', href: c.ligaDeJunta('cierre', abierta.id) }), e.junta.toca_hoy ? empieza('claro') : repasa('claro')].filter(Boolean) };
  if (e.junta.toca_hoy) return { titulo: `Hoy toca junta. ${van}`, texto: null, acciones: [empieza('fuerte'), repasa('claro')].filter(Boolean) };
  const falta = ultima && ultima.cerrada !== false && !ultima.mandada && L.diasEntre(ultima.fecha, e.hoy) < 5;
  if (falta) return { titulo: `Falta mandar la minuta del ${f(ultima.fecha)}.`, texto: proxima, acciones: [v.boton({ texto: 'Ver la minuta', icono: 'resumen', tipo: 'fuerte', href: c.liga('minuta', ultima.id, { ver: 'minuta' }) }), repasa('claro')].filter(Boolean) };
  return { titulo: tarde ? `${cuantas(tarde, 'Un pendiente está atrasado', 'pendientes están atrasados')}.` : e.vivos.length ? 'Nadie va atrasado.' : 'No hay nada pendiente.', texto: proxima, acciones: [repasa('fuerte'), empieza(r.total ? 'claro' : 'fuerte')].filter(Boolean) };
}
/** Lo que hay que atender antes: una junta que nadie registró y las propuestas que quedaron de otra. */
export function pendientesDeAntes(e, c) {
  const r = c.datos.por_revisar, son = porContestar(r), de = son > 0 && r.junta !== e.junta_id && c.datos.juntas.find((j) => j.id === r.junta);
  return [
    c.sin_registro && v.consejo({ titulo: `No se registró la junta del ${f(c.sin_registro)}`, texto: 'Si la hubo, regístrala y anota lo que se acordó, para no perderlo.', tono: 'cuidado', lado: crea('div.q-ligas', null, v.enlace({ texto: 'Registrarla', punta: true, alTocar: () => empiezaJunta(c, { fecha: c.sin_registro }) }), v.enlace({ texto: 'Ese día no hubo junta', alTocar: () => c.anota({ clase: 'sin_junta', datos: { fecha: c.sin_registro }, aviso: `El ${f(c.sin_registro)} no hubo junta` }) })) }),
    de && v.consejo({ titulo: `${son === 1 ? 'Queda una propuesta' : `Quedan ${son} propuestas`} por confirmar de la junta del ${f(de.fecha)}`, texto: 'Mientras no se confirmen, no son acuerdos.', tono: 'cuidado', lado: v.enlace({ texto: 'Revisarlas', punta: true, href: c.ligaDeJunta('nueva', de.id) }) }),
  ].filter(Boolean);
}
/** El orden del día, para mandarlo antes de la junta. */
export function mandaOrden(e, c) {
  const o = L.ordenDelDia(c.datos, e.hoy), asunto = `Orden del día: ${o.titulo}`, hoja = v.abreHoja({ titulo: 'Mandar el orden del día', sub: 'Lleva lo que se va a repasar. Se puede corregir antes de mandarlo.', cuerpo: '' });
  const m = paraMandar({ guarda: {}, texto: o.texto, asunto, ligas: c.ligas({ asunto }), medios: ['whatsapp', 'correo', 'copiar'], alMandar: () => hoja.cierra() }); hoja.pon({ titulo: 'Mandar el orden del día', sub: 'Lleva lo que se va a repasar. Se puede corregir antes de mandarlo.', cuerpo: m.cuerpo, botones: m.botones });
}

// ───────────── Empezar una junta ─────────────

const RITMOS = [{ id: 1, nombre: 'Cada semana' }, { id: 2, nombre: 'Cada dos semanas' }, { id: 4, nombre: 'Cada cuatro semanas' }], DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Varias fichas a la vez: quiénes vinieron. */
const asisten = (gente, van) => crea('div.q-fichas', { datos: { tono: 'van' }, role: 'group', 'aria-label': 'Quiénes van' }, gente.map((p) => crea('button', { type: 'button', 'aria-pressed': String(van.has(p.id)), datos: { foco: `va-${p.id}` }, onclick: (ev) => { van.has(p.id) ? van.delete(p.id) : van.add(p.id); ev.currentTarget.setAttribute('aria-pressed', String(van.has(p.id))); } }, cara(p), L.trato(p))));
/** `fecha` es la de una que no se registró; con `otroDia`, se escoge. La primera vez también pregunta cómo se llama y cada cuándo es. */
export function empiezaJunta(c, { fecha = null, otroDia = false } = {}) {
  const d = c.datos, serie = d.serie ?? ultimaJunta(d, c.hoy)?.serie ?? '', primera = !serie, b = borrador(c, 'empieza/'), van = new Set(losQueVan(d)), soloNotas = d.personas.filter((p) => soloEnNotas(d, p)).map((p) => L.trato(p)), hoy = c.hoy, mal = crea('p.q-error', { role: 'alert' });
  let dia = fecha ?? (otroDia ? b.dia ?? null : hoy); const deHoy = dia === hoy && !otroDia, titulo = deHoy ? 'Empezar la junta' : fecha ? `La junta del ${f(fecha)}` : 'Registrar una junta que ya pasó';
  const guarda = async () => {
    const nombre = (primera ? b.serie ?? '' : serie).trim(); avisaQueFalta(mal, !nombre ? 'Escribe cómo se llama la junta.' : !dia || !L.esFecha(dia) || dia > hoy ? 'Escoge qué día fue.' : d.juntas.some((j) => j.fecha === dia) ? 'Ese día ya tiene su junta registrada.' : !van.size ? 'Marca al menos a una persona.' : ''); if (mal.textContent) return;
    const junta = juntaNueva(d, dia, [...van], nombre); hoja.cierra();
    const id = await guardaBorrador(c, 'empieza/', { clase: 'empieza', datos: { junta, serie: nombre, ...(primera ? { ritmo: { semanas: b.semanas ?? 1, dia: new Date(`${dia}T12:00:00`).getDay() } } : {}) }, aviso: deHoy ? 'Empezó la junta' : `Quedó registrada la junta del ${f(dia)}` });
    if (id != null && !deHoy) c.irA(c.ligaDeJunta('nueva', junta.id)); else if (id != null) c.ve(L.repaso(c.datos, hoy).total ? 'repaso' : 'nueva');
  };
  const hoja = v.abreHoja({ titulo, sub: primera ? null : serie, cuerpo: [
    primera && v.panel({ clase: 'p-campos' }, v.campo({ nombre: 'Cómo se llama la junta', valor: b.serie ?? '', ejemplo: 'Por ejemplo: Comité de los lunes', alCambiar: (t) => { b.serie = t; } }), conNombre('¿Cada cuándo es?', escoge({ nombre: '¿Cada cuándo es?', elegida: b.semanas ?? 1, opciones: RITMOS, alCambiar: (x) => { b.semanas = x; } }))),
    otroDia && !fecha && v.panel({}, v.calendario({ nombre: '¿Qué día fue?', reloj: c.reloj, desde: aDia(c, L.sumaDias(hoy, -28)), hasta: aDia(c, hoy) - 1, semanas: 5, elegido: dia && aDia(c, dia), alCambiar: (x) => { b.dia = dia = aFecha(c, x); } })),
    v.panel({ clase: 'p-campos' }, conNombre(deHoy ? '¿Quiénes están?' : '¿Quiénes fueron?', asisten(d.personas, van)), crea('p.q-nota', null, 'Quita a quien no haya venido. Lo suyo queda para el final.'), soloNotas.length > 0 && crea('p.q-nota', null, `Agregaste a ${L.enLista(soloNotas)} desde las notas de otra junta. Toca su nombre si ${soloNotas.length === 1 ? 'vino' : 'vinieron'} a esta.`)), mal,
  ].filter(Boolean), botones: [v.boton({ texto: deHoy ? 'Empezar' : 'Registrarla', tipo: 'fuerte', icono: 'si', alTocar: guarda })] });
}
/** El nombre de la junta y cada cuándo es. De ahí sale la próxima. */
export function laJunta(e, c) {
  // si no se ha dicho, se propone el de las últimas dos juntas
  const d = c.datos, ultima = ultimaJunta(d, c.hoy), van = d.juntas.length > 1 && L.calendario(d, c.hoy).ritmo_en_dias / 7, de = d.ritmo ?? (RITMOS.some((y) => y.id === van) ? { semanas: van, dia: new Date(`${ultima.fecha}T12:00:00`).getDay() } : null);
  const x = { serie: d.serie ?? ultima?.serie ?? '', semanas: de?.semanas ?? null, dia: de?.dia ?? null }, mal = crea('p.q-error', { role: 'alert' });
  const hoja = v.abreHoja({ titulo: 'La junta', sub: 'De aquí sale cuándo toca la próxima.', cuerpo: [
    v.panel({}, v.campo({ nombre: 'Cómo se llama', valor: x.serie, alCambiar: (t) => { x.serie = t; } })),
    v.panel({ clase: 'p-campos' }, conNombre('¿Cada cuándo es?', escoge({ nombre: '¿Cada cuándo es?', elegida: x.semanas, opciones: RITMOS, alCambiar: (n) => { x.semanas = n; } })), conNombre('¿Qué día?', escoge({ nombre: '¿Qué día?', elegida: x.dia, opciones: [1, 2, 3, 4, 5, 6, 0].map((i) => ({ id: i, nombre: DIAS[i] })), alCambiar: (n) => { x.dia = n; } }))), mal,
  ], botones: [v.boton({ texto: 'Guardar', tipo: 'fuerte', icono: 'si', alTocar: () => {
    if (!x.serie.trim()) return avisaQueFalta(mal, 'Escribe cómo se llama la junta.'); if (x.semanas == null !== (x.dia == null)) return avisaQueFalta(mal, x.dia == null ? 'Falta qué día es.' : 'Falta cada cuándo es.');
    hoja.cierra(); c.anota({ clase: 'junta_datos', datos: { serie: x.serie.trim(), ritmo: x.semanas == null ? d.ritmo ?? null : { ...d.ritmo, semanas: x.semanas, dia: x.dia } }, aviso: 'Quedaron los datos de la junta' });
  } })] });
}

// ───────────── La gente ─────────────

/** Agregar a alguien o cambiar sus datos. Solo el nombre hace falta. */
export function editaPersona(c, id = null) {
  const p = id == null ? {} : c.datos.personas.find((x) => String(x.id) === String(id)), b = borrador(c, `persona/${id ?? ''}`), mal = crea('p.q-error', { role: 'alert' }), primeros = id == null && !c.datos.juntas.length;
  const campo = (k, nombre, o = {}) => v.campo({ nombre, valor: b[k] ?? (k === 'apodos' ? (p.apodos ?? []).join(', ') : p[k] ?? ''), ...o, alCambiar: (t) => { b[k] = t; } });
  const guarda = async (otra) => {
    const x = Object.fromEntries(['nombre', 'trato', 'puesto', 'area', 'correo', 'telefono', 'apodos'].filter((k) => b[k] !== undefined).map((k) => [k, b[k].trim()])), nombre = x.nombre ?? p.nombre ?? '';
    avisaQueFalta(mal, !nombre ? 'Escribe su nombre.' : x.correo && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x.correo) ? 'Ese correo no está completo.' : x.telefono && x.telefono.replace(/\D/g, '').length < 10 ? 'El teléfono lleva diez números.' : ''); if (mal.textContent) return;
    if (x.apodos !== undefined) x.apodos = x.apodos.split(',').map((t) => t.trim()).filter(Boolean);
    hoja.cierra(); const hecho = await guardaBorrador(c, `persona/${id ?? ''}`, { clase: 'persona', datos: { id: id ?? idDePersona(c.datos, nombre), campos: x }, aviso: id == null ? `${x.trato || L.trato({ nombre })} ya está en la lista` : 'Quedaron sus datos' }); if (otra && hecho != null) editaPersona(c);
  };
  const hoja = v.abreHoja({ titulo: id == null ? 'Agregar a alguien' : p.nombre, sub: id == null ? 'Con el nombre basta. Lo demás se puede poner después.' : null, cuerpo: [
    v.panel({ clase: 'p-campos' }, campo('nombre', 'Nombre completo'), campo('trato', 'Cómo le dicen', { ejemplo: p.nombre ? L.trato({ ...p, trato: null }) : 'Si le dicen de otro modo', ayuda: 'Así sale en los pendientes y en la minuta.' }), campo('puesto', 'Puesto'), campo('area', 'Área')),
    v.panel({ clase: 'p-campos' }, campo('correo', 'Correo', { tipo: 'email' }), campo('telefono', 'Celular', { tipo: 'tel', ayuda: 'Con ellos, el recordatorio y la minuta salen ya dirigidos.' })),
    id != null && v.panel({}, campo('apodos', 'Otros nombres con que sale en las notas', { ejemplo: 'Separados con comas' })), mal,
  ].filter(Boolean), botones: [v.boton({ texto: 'Guardar', tipo: 'fuerte', icono: 'si', alTocar: () => guarda(false) }), primeros && v.boton({ texto: 'Guardar y agregar a otra persona', tipo: 'claro', alTocar: () => guarda(true) })].filter(Boolean) });
}

// ───────────── Lo reservado y los celulares ─────────────

/** En la minuta y en el cierre: escoger qué decisión no debe salir. La de un acuerdo se reserva en él; la suelta, en la junta. */
export function reservaDecisiones(e, c, m) {
  const l = m.decisiones ?? []; if (!l.length || c.en_celular) return null;
  const reserva = (x) => { v.cierraHoja(); c.anota({ clase: 'reserva_decision', datos: { ...(x.acuerdo != null ? { acuerdo: x.acuerdo } : { junta: m.junta.id }), texto: x.texto, si: true }, aviso: 'Esa decisión ya no sale en la minuta' }); };
  return v.enlace({ texto: l.length === 1 ? 'Marcar la decisión como reservada' : 'Marcar una decisión como reservada', icono: 'aviso', alTocar: () => v.abreHoja({ titulo: '¿Cuál es reservada?', sub: 'No sale en la minuta ni en los celulares.', cuerpo: v.opciones(l.map((x) => ({ texto: mayuscula(sinPunto(x.texto)), nota: x.sobre && `Sobre «${sinPunto(x.sobre)}»`, icono: 'aviso', alTocar: () => reserva(x) }))) }) });
}
/** Un acuerdo a la vista que trae una decisión reservada: se enseña si alguien lo pide. */
export const conDecisionReservada = (c, a) => ((a?.decisiones ?? []).some((x) => x.reservado) && !L.esReservado(a) && !c.destapados.has(a.id) ? v.consejo({ titulo: 'Trae una decisión reservada', tono: 'gris', lado: v.enlace({ texto: 'Verla', alTocar: () => antesDeVerlo(c, a.id) }) }) : null);
/** La dirección para entrar desde un celular de la misma red. */
export function direccion(c, liga) {
  const cuerpo = !liga ? v.consejo({ titulo: 'Esta computadora no está en una red', texto: 'Por ahora no se puede abrir en los celulares. Conéctala a la red de la oficina y vuelve a tocar el botón.', tono: 'cuidado' })
    : v.panel({ clase: 'p-campos' }, crea('p.p-direccion', null, liga), crea('p.q-nota', null, 'Su celular tiene que estar en la misma red que esta computadora. Quien la tenga puede ver y cambiar los acuerdos, menos los reservados. No la uses en un café ni en un hotel.'));
  v.abreHoja({ titulo: 'Abrirla en un celular', sub: liga ? 'Mándale esta dirección a quien vaya a entrar.' : null, cuerpo, botones: liga ? [v.boton({ texto: 'Copiar la dirección', icono: 'copia', tipo: 'fuerte', alTocar: async () => { const ok = await v.copia(liga); v.aviso(ok ? 'Dirección copiada' : 'No se pudo copiar. Selecciónala y cópiala.', { tono: ok ? 'bien' : 'mal' }); } })] : [] });
}
