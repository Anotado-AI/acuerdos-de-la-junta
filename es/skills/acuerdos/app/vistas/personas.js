// Qué trae cada quien, cómo recordárselo y cómo leer lo que contesta.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { haz } from '../anota.js';
import { A_TIEMPO, QUEDO_A_TIEMPO, contesta, eraPara } from './contesta.js';
import { borrador, cara, conNombre, conPunto, deQuien, diaYMes, enTexto, escoge, f, guardaBorrador, listaYFicha, motivoDe, paraMandar, cambios, quien, seMovio, sinPunto, tope } from './piezas.js';
const { crea } = v;

const carga = (r) => crea('span.q-carga', { role: 'img', 'aria-label': `${r.abiertos.valor} ${r.abiertos.valor === 1 ? 'pendiente' : 'pendientes'}, ${r.atrasados} ${r.atrasados === 1 ? 'atrasado' : 'atrasados'}` }, r.acuerdos.map((x) => crea('i', { datos: { tono: x.atrasado ? 'mal' : null } })));
/** La cuenta de cómo cumple el comité, que sale en Hoy y en Personas. */
export const LA_DEL_COMITE = { titulo: 'Los que vencieron en ocho semanas', sub: 'Se mide contra la primera fecha que se acordó. Aunque después cambie, el acuerdo queda en la semana en que vencía.' };
const recordado = (e, id) => e.deHoy.findLast((x) => x.clase === 'recuerda' && x.datos.persona === id);
const motivoDePersona = (r) => (r.atrasados ? { texto: r.atrasados === r.abiertos.valor ? (r.atrasados === 1 ? '1 atrasado' : `${r.atrasados} atrasados`) : `${r.atrasados} de ${r.abiertos.valor} ${r.atrasados === 1 ? 'atrasado' : 'atrasados'}`, tono: 'mal', icono: 'reloj' } : r.abiertos.valor ? { texto: `${r.abiertos.valor} en tiempo`, tono: 'azul', icono: 'calendario' } : r.por_completar ? { texto: r.por_completar === 1 ? '1 sin fecha' : `${r.por_completar} sin fecha`, tono: 'cuidado', icono: 'aviso' } : { texto: 'Sin pendientes', tono: 'bien' });
/** Qué detiene lo que trae: la razón que más se repite. */
function detenidoPor(r) {
  const n = new Map(); for (const x of r.acuerdos) if (x.detiene) n.set(x.detiene.frase, [...(n.get(x.detiene.frase) ?? []), x.detiene]);
  const l = [...n.values()].sort((a, b) => b.length - a.length)[0]; return !l ? null : r.acuerdos.length === 1 ? l[0].frase : L.deSus(l.length, r.acuerdos.length, l[0]);
}

const conCara = (p) => crea('span.q-con-cara', null, cara(p), crea('span', null, p.nombre));
/** «Óscar y Nadia esperan su decisión», «Tomás espera algo de su parte». */
export function loQueEsperan(l) {
  const dice = (y, que) => { const q = [...new Set(y.map((x) => (x.responsable ? deQuien(x) : 'un acuerdo sin responsable')))], t = L.enLista(q); return q.length > 0 && `${t.charAt(0).toUpperCase()}${t.slice(1)} ${q.length === 1 ? 'espera' : 'esperan'} ${que}`; };
  return [dice(l.filter((x) => x.detiene.que === 'decision'), 'su decisión'), dice(l.filter((x) => x.detiene.que !== 'decision' && !x.necesita), 'algo de su parte'), ...l.filter((x) => x.detiene.que !== 'decision' && x.necesita).map((x) => dice([x], `lo de «${sinPunto(x.necesita.texto)}»`))].filter(Boolean).join('. ');
}

export function personas(e, c) {
  const p = e.personas, con = p.personas.filter((r) => r.abiertos.valor || r.por_completar), esperan = p.esperados.filter((y) => !con.some((r) => r.persona.id === y.persona.id)), sin = [...p.personas.filter((r) => !r.abiertos.valor && !r.por_completar).map((r) => r.persona), ...p.sin_acuerdos].filter((x) => !esperan.some((y) => y.persona.id === x.id)), mas = con[0];
  if (p.vacio) return v.panel({}, v.vacio({ icono: 'personas', titulo: 'Todavía no hay nadie', texto: p.vacio.texto }));
  const total = con.reduce((s, r) => s + r.abiertos.valor, 0), tarde = con.filter((r) => r.atrasados).length, van = con.reduce((x, r) => x + r.atrasados, 0), sinFecha = con.reduce((x, r) => x + r.por_completar, 0), traen = con.filter((r) => r.abiertos.valor).length;
  return [
    v.frase({ titulo: !traen ? 'Nadie trae pendientes.' : tarde ? `${tarde === 1 ? 'Una persona trae' : `${tarde} personas traen`} pendientes atrasados.` : `${traen === 1 ? 'Una persona trae' : `${traen} personas traen`} pendientes y nadie va atrasado.`, texto: total ? `${traen === 1 ? 'Tiene' : `En total, ${traen === 2 ? 'dos' : traen} personas suman`} ${total} ${total === 1 ? 'pendiente' : 'pendientes'}${L.yAtrasados(van, total)}.` : null,
      cuenta: total ? { titulo: 'Los pendientes de cada quien', renglones: enTexto(p.equipo.abiertos.de), total: { nombre: 'Pendientes', valor: String(total) }, nota: [sinFecha && `Aparte, ${sinFecha === 1 ? 'a 1 le falta' : `a ${sinFecha} les falta`} la fecha. Mientras no la ${sinFecha === 1 ? 'tenga' : 'tengan'}, no ${sinFecha === 1 ? 'cuenta' : 'cuentan'} aquí.`, L.aparteReservados(e.junta.reservados)].filter(Boolean).join(' ') || null } : null,
      acciones: c.editaPersona ? [v.boton({ texto: 'Agregar a alguien', icono: 'mas', tipo: 'claro', alTocar: () => c.editaPersona() })] : null }),
    con.length > 0 && listaYFicha(c, { clave: 'persona', primero: mas.persona.id, ficha: (id) => laPersona(e, c, id, 'lado'), lista: (abre, elegido) => v.lista({ titulo: 'Quién trae pendientes', columnas: { nombre: 'Persona', micro: 'Pendientes' }, filas: con.map((r) => { const ya = recordado(e, r.persona.id); return { id: r.persona.id, nombre: conCara(r.persona), busca: r.persona.nombre, elegido: elegido === r.persona.id, alTocar: () => abre('persona')(r.persona.id), motivo: motivoDePersona(r), contexto: [detenidoPor(r) ?? (r.lo_esperan.length ? null : r.persona.puesto), r.lo_esperan.length > 0 && loQueEsperan(r.lo_esperan), r.abiertos.valor > 0 && r.por_completar > 0 && (r.por_completar === 1 ? 'Trae otro sin fecha' : `Trae otros ${r.por_completar} sin fecha`)].filter(Boolean).join('. '), micro: r.abiertos.valor ? carga(r) : null, microNota: r.abiertos.valor ? String(r.abiertos.valor) : null, boton: { texto: ya ? 'Pegar su respuesta' : 'Recordarle', alTocar: () => (ya ? leeSuRespuesta(e, c, r.persona.id) : recuerda(e, c, r.persona.id)) } }; }) }) }),
    esperan.length > 0 && v.lista({ titulo: 'No traen pendientes, pero otros los esperan', filas: esperan.map((y) => { const ya = recordado(e, y.persona.id); return { id: `espera-${y.persona.id}`, nombre: conCara(y.persona), href: c.liga('persona', y.persona.id), motivo: { texto: loQueEsperan(y.acuerdos), tono: 'cuidado', icono: 'pausa' }, contexto: y.persona.puesto, boton: ya ? null : { texto: 'Recordarle', alTocar: () => recuerda(e, c, y.persona.id) } }; }) }),
    v.rejilla('mitades', cumplimientoDelComite(e), sin.length > 0 && v.panel({ titulo: 'Sin pendientes' }, crea('div.q-datos', null, sin.map((x) => crea(c.editaPersona ? 'a.q-dato' : 'span.q-dato', { href: c.editaPersona ? c.liga('persona', x.id) : null }, cara(x), x.trato ?? L.trato(x)))))),
  ];
}

/** Por qué los rojos de la gráfica no son los mismos que los atrasados de arriba. Si son los mismos, no dice nada. */
export function rojosYAtrasados(p) {
  const s = L.siguenSinCumplirse(p), [atrasados, otra] = s.de.map((x) => x.valor), n = s.valor, fuera = s.fuera.valor;
  return [otra > 0 && (!atrasados ? (n === 1 ? 'El que todavía no se cumple ya tiene otra fecha.' : `Los ${n} que todavía no se cumplen ya tienen otra fecha.`) : `De los ${n} que todavía no se cumplen, ${atrasados === 1 ? '1 está atrasado' : `${atrasados} están atrasados`} y ${otra === 1 ? '1 ya tiene otra fecha' : `${otra} ya tienen otra fecha`}.`),
    fuera > 0 && `${fuera === 1 ? 'Otro atrasado no sale' : `Otros ${fuera} atrasados no salen`} aquí, porque su primera fecha no cae en estas semanas.`].filter(Boolean).join(' ') || null;
}
/** Los que vencieron cada semana: verde, los cumplidos a tiempo. */
function cumplimientoDelComite(e) {
  const q = e.personas.equipo, nota = rojosYAtrasados(e.personas), tope = Math.max(...q.por_semana.map((s) => s.vencieron)); if (!tope) return null;
  return v.panel({ titulo: 'Acuerdos que vencieron por semana', sub: `${q.frase}, según la primera fecha que se acordó.` }, crea('div.q-semanas.muchas', { role: 'img', 'aria-label': q.por_semana.map((s) => `Semana del ${f(s.desde)}: ${s.vencieron ? `${s.a_tiempo} de ${s.vencieron} a tiempo, ${s.tarde} tarde y ${s.sin_cumplir} que todavía no se ${s.sin_cumplir === 1 ? 'cumple' : 'cumplen'}` : 'no venció ninguno'}`).join('. ') }, q.por_semana.map((s) => crea('div.q-semana', { title: `${s.a_tiempo} de ${s.vencieron} a tiempo` }, crea('div', { estilo: { minHeight: `${tope * 13 + 26}px`, gap: '3px' } }, [...Array(s.a_tiempo).fill('bien'), ...Array(s.tarde).fill('cuidado'), ...Array(s.sin_cumplir).fill('mal')].map((tono) => crea('i.q-barra', { datos: { tono } })), s.vencieron > 0 && crea('b', null, `${s.a_tiempo}/${s.vencieron}`)), crea('span', null, diaYMes(s.desde))))),
    crea('p.q-leyenda.q-fuerte', { 'aria-hidden': 'true' }, crea('span', null, crea('i', { datos: { tono: 'verde' } }), 'A tiempo'), crea('span', null, crea('i', { datos: { tono: 'cuidado' } }), 'Tarde'), crea('span', null, crea('i', { datos: { tono: 'mal' } }), 'Todavía no se cumple')),
    nota && crea('p.q-nota.v-abajo', null, nota),
    q.vencieron > 0 && crea('p.v-abajo', null, v.verCuenta({ ...LA_DEL_COMITE, renglones: enTexto(q.de), total: { nombre: 'Vencieron', valor: String(q.vencieron) }, nota: yaNoVan(q) })));
}

/** Lo que se quitó ya vencido no entra en la cuenta, pero se dice. */
const yaNoVan = (q) => { const n = q.cancelados_vencidos.valor; return !n ? null : n === 1 ? 'Aparte, 1 quedó en «ya no va» cuando ya había vencido.' : `Aparte, ${n} quedaron en «ya no van» cuando ya habían vencido.`; };

const chica = (nodo) => { nodo.classList.add('q-lado'); return nodo; };
const quienEs = (e, c) => e.gente.find((p) => String(p.id) === c.ruta.id);
export const persona = (e, c) => laPersona(e, c, quienEs(e, c)?.id, 'completa');
export const nombreDe = (e, c) => quienEs(e, c)?.nombre ?? 'Persona';
export function laPersona(e, c, id, modo) {
  const r = e.personas.personas.find((x) => x.persona.id === id), suelta = e.gente.find((p) => p.id === id); if (!r && !suelta) return null;
  const p = r?.persona ?? { ...suelta, trato: L.trato(suelta) }, lado = modo === 'lado', q = r?.cumplimiento, rec = e.recordatorio(id), ya = recordado(e, id), leEsperan = L.loQueLeEsperan(e.vivos, id), decide = leEsperan.filter((x) => x.detiene.que === 'decision');
  const primero = r?.acuerdos[0], consejo = decide.length && !lado && !r?.acuerdos.length ? null : decide.length ? { titulo: decide.length === 1 ? 'Alguien espera su decisión' : `Hay ${decide.length} acuerdos que esperan su decisión`, texto: null, tono: 'cuidado' }
    : r?.atrasados ? { titulo: r.atrasados === 1 ? 'Trae uno atrasado' : `Trae ${r.atrasados} atrasados`, texto: L.loQueLosDetiene(r.acuerdos.filter((x) => x.atrasado)) ?? `Pregúntale qué necesita para ${r.atrasados === 1 ? 'sacarlo' : 'sacarlos'}.`, tono: 'mal' } : r?.abiertos.valor ? { titulo: 'Va en tiempo', texto: `Lo siguiente vence el ${f(primero.fecha)}.`, tono: 'azul' } : r?.por_completar ? { titulo: r.por_completar === 1 ? 'Trae uno sin fecha' : `Trae ${r.por_completar} sin fecha`, texto: 'Pregúntale para cuándo queda.', tono: 'cuidado' } : leEsperan.length ? { titulo: 'No trae pendientes, pero otros esperan algo de su parte', texto: 'Abajo dice quién y para qué.', tono: 'cuidado' } : { titulo: 'No trae pendientes', texto: null, tono: 'bien' };
  const acciones = rec.texto && !rec.numerados.length && !ya?.datos.traia.length ? [v.boton({ texto: ya ? 'Recordarle otra vez' : 'Recordarle', icono: lado ? null : 'mensaje', tipo: lado || ya ? 'suave' : 'fuerte', alTocar: () => recuerda(e, c, id) })] : rec.texto || ya ? [v.boton({ texto: ya ? 'Pegar su respuesta' : 'Recordarle', icono: lado ? null : ya ? 'pegar' : 'mensaje', tipo: lado ? 'suave' : 'fuerte', alTocar: () => (ya ? leeSuRespuesta(e, c, id) : recuerda(e, c, id)) }), (rec.texto || !ya) && v.boton({ texto: ya ? 'Recordarle otra vez' : 'Pegar su respuesta', icono: lado ? null : ya ? 'mensaje' : 'pegar', tipo: 'claro', alTocar: () => (ya ? recuerda(e, c, id) : leeSuRespuesta(e, c, id)) })].filter(Boolean) : [];
  const suyos = [...(r?.acuerdos ?? []), ...(r?.incompletos ?? [])], recibio = (x) => { const de = x.atrasado && x.respondia && x.respondia.id !== id && x.traspasos.findLast((t) => t.a.id === id); return de ? `Lo recibió de ${de.de.trato} el ${f(de.dia)}, ya vencido` : null; }, lista = suyos.length > 0 && v.lista({ clase: 'q-lista', compacta: lado, suelta: lado, titulo: lado ? null : 'Lo que trae', columnas: !lado && suyos.some((x) => x.movido) ? { nombre: 'Acuerdo', micro: 'Cambió de fecha' } : undefined, filas: suyos.map((x) => ({ id: `suyo-${x.id}`, nombre: x.texto, href: c.liga('acuerdo', x.id), motivo: motivoDe(x), contexto: [recibio(x), x.detiene?.frase ?? (lado && seMovio(x))].filter(Boolean).join('. '), micro: lado ? null : cambios(x), boton: lado ? null : { texto: '¿Cómo va?', alTocar: () => contesta(e, c, x.id) } })) });
  const esperando = leEsperan.length > 0 && v.lista({ clase: 'q-lista', compacta: lado, suelta: lado, titulo: decide.length === leEsperan.length ? `${decide.length === 1 ? 'Espera' : 'Esperan'} una decisión de ${p.trato}` : `Esperan algo de ${p.trato} para avanzar`, filas: leEsperan.map((x) => ({ id: `espera-${x.id}`, nombre: x.texto, href: c.liga('acuerdo', x.id), motivo: { texto: deQuien(x), tono: 'gris', icono: 'personas' }, contexto: sinPunto(x.detiene.texto) || x.detiene.frase, boton: lado || x.detiene.que !== 'decision' ? null : { texto: 'Anotar la decisión', alTocar: () => contesta(e, c, x.id, 'decide') } })) });
  if (lado) return chica(v.ficha({ modo, titulo: p.nombre, texto: p.puesto, consejo, acciones, ligaFicha: { href: c.liga('persona', id) }, secciones: [lista].filter(Boolean) }));
  const cumplidos = e.acuerdos.grupos.find((g) => g.clave === 'cumplidos').acuerdos.filter((x) => !x.reservado && (x.respondia ?? x.responsable)?.id === id);
  return v.ficha({ modo, titulo: p.nombre, texto: p.puesto, siglas: cara(p).textContent, consejo, acciones, regresar: { texto: 'Personas', href: c.liga('personas') }, secciones: [v.rejilla('ancha-angosta',
    crea('div.v-pila', null, lista, esperando, cumplidos.length > 0 && v.lista({ clase: 'q-lista', titulo: 'Lo que ya cumplió', limite: tope(cumplidos, 5), filas: cumplidos.map((x) => ({ id: `c-${x.id}`, nombre: x.texto, estado: 'hecho', motivo: motivoDe(x), href: c.liga('acuerdo', x.id) })) })),
    (q || c.editaPersona) && crea('div.v-pila', null, c.editaPersona && susDatos(c, suelta), q && comoHaCumplido(e, q, p)))] });
}

const susDatos = (c, p) => v.panel({ titulo: 'Sus datos', lado: v.enlace({ texto: 'Cambiar', icono: 'edita', alTocar: () => c.editaPersona(p.id) }) }, v.datos([{ nombre: 'Correo', valor: p.correo || 'Falta' }, { nombre: 'Teléfono', valor: p.telefono || 'Falta' }, { nombre: 'Le dicen', valor: L.trato(p) }]));
/** El historial de una persona llega cerrado: la ficha se abre en plena junta y esto es para platicarlo con ella. */
function comoHaCumplido(e, q, p) {
  const cuerpo = crea('div', { hidden: true }, q.vencieron ? v.cuenta({ renglones: enTexto(q.de.filter((y, i) => !i || y.valor)), total: { nombre: q.vencieron === 1 ? 'Venció' : 'Vencieron', valor: String(q.vencieron) }, nota: yaNoVan(q) }) : crea('p', null, 'En estas semanas no se le venció ninguno.'));
  const boton = v.boton({ texto: 'Mostrar', tipo: 'claro', foco: 'historial', alTocar: () => { cuerpo.hidden = !cuerpo.hidden; boton.setAttribute('aria-expanded', String(!cuerpo.hidden)); boton.querySelector('span').textContent = cuerpo.hidden ? 'Mostrar' : 'Ocultar'; } }); boton.setAttribute('aria-expanded', 'false');
  return v.panel({ titulo: 'Cómo ha cumplido', sub: e.personas.ventana.texto }, crea('p.q-candado', null, v.icono('personas'), `Es para platicarlo con ${p.trato}. Si estás proyectando, todos lo van a ver.`), cuerpo, crea('div.v-abajo', null, boton));
}

// ================================================================== recordar y leer la respuesta

export function recuerda(e, c, id) {
  const r = e.recordatorio(id); if (!r.texto) return v.aviso(r.aviso);
  const n = r.numerados.length, trato = r.persona.trato, guarda = borrador(c, `recuerda/${id}`), hoja = v.abreHoja({ titulo: `Recordarle a ${trato}`, cuerpo: '' });
  if (guarda.base !== r.texto) { guarda.base = r.texto; delete guarda.texto; }
  // no se le cobra a nadie lo que está parado por una decisión: conviene tomarla antes
  const parado = r.numerados.map((x, i) => [x, i + 1]).filter(([x]) => x.detiene?.que === 'decision'), [frena, num] = parado[0] ?? [], antes = frena && v.consejo({ titulo: `${n === 1 ? 'Este' : `El ${num}`} espera una decisión${frena.detiene.de ? ` de ${frena.detiene.de.trato}` : ''}`, texto: 'Conviene tomar la decisión antes de recordárselo.', tono: 'cuidado', lado: v.enlace({ texto: 'Anotar la decisión', punta: true, alTocar: () => contesta(e, c, frena.id, 'decide') }) });
  const escribe = () => { const m = paraMandar({ guarda, texto: r.texto, asunto: r.asunto, ligas: c.ligas?.({ persona: id, asunto: r.asunto }), medios: ['whatsapp', 'correo', 'copiar'], alMandar: pregunta }); hoja.pon({ titulo: `Recordarle a ${trato}`, sub: 'Solo lleva lo suyo. Se puede corregir antes de mandarlo.', cuerpo: antes ? crea('div.v-pila', null, antes, m.cuerpo) : m.cuerpo, botones: m.botones }); };
  // abrir WhatsApp o copiar no quiere decir que se haya mandado: se pregunta
  const pregunta = () => hoja.pon({ titulo: `¿Ya se lo mandaste a ${trato}?`, sub: n ? 'Cuando conteste, pega su respuesta y se anota en cada pendiente.' : null, regresar: escribe, cuerpo: '', botones: [
    v.boton({ texto: 'Sí, ya se lo mandé', tipo: 'fuerte', icono: 'si', alTocar: () => { hoja.cierra(); c.mem.persona = id; c.anota({ clase: 'recuerda', datos: { persona: id, traia: r.numerados.map((x) => x.id), ejemplo: r.ejemplo }, dice: `Le recordaste a ${trato} ${!n ? 'lo que otros esperan' : n === 1 ? 'su pendiente' : `sus ${n} pendientes`}`, aviso: n ? 'Cuando conteste, pega su respuesta' : 'Quedó anotado que ya se lo mandaste' }); } }), v.boton({ texto: 'Todavía no', tipo: 'claro', alTocar: () => hoja.cierra() })] });
  escribe();
}

const LEIDO = { cumplido: (x, hoy) => (x.quedo ? `Ya se hizo ${x.quedo === hoy ? 'hoy' : `el ${f(x.quedo)}`}` : 'Ya se hizo'), cancelado: () => 'Ya no va', fecha: (x) => `Nueva fecha: ${f(x.fecha)}`, sigue: (x) => (x.misma_fecha ? `Sigue para el ${f(x.misma_fecha)}` : x.detiene?.que && !x.detiene.heredado ? L.DETIENE[x.detiene.que].nombre : 'Sigue pendiente') };
/** «1 listo, 2 para el viernes»: se lee contra la lista numerada que se le mandó, y cada una se confirma. */
export function leeSuRespuesta(e, c, id) {
  const r = e.recordatorio(id), trato = r.persona.trato, mandado = recordado(e, id), numerados = mandado ? mandado.datos.traia.map((x) => e.vistos.get(x)).filter(Boolean) : r.numerados; if (!numerados.length) return v.aviso(r.aviso);
  const b = borrador(c, `respuesta/${id}`), uno = numerados.length === 1, ejemplo = mandado?.datos.ejemplo ?? r.ejemplo ?? 'listo', titulo = `Lo que contestó ${trato}`; b.texto ??= '';
  const hoja = v.abreHoja({ titulo, cuerpo: '' });
  const pide = (mal) => hoja.pon({ titulo, sub: uno ? 'Pega aquí su mensaje.' : 'Pega aquí su mensaje. Los números son los de la lista de abajo.', cuerpo: [v.panel({}, v.campo({ nombre: 'Su mensaje', tipo: 'textarea', renglones: 3, valor: b.texto, ejemplo, error: mal, alCambiar: (t) => { b.texto = t; } }), !e.historia && crea('p.v-abajo', null, v.enlace({ texto: 'Usar un ejemplo', alTocar: () => { b.texto = ejemplo; pide(); } }))),
    v.panel({ titulo: uno ? 'Su pendiente' : 'Sus pendientes numerados' }, crea('ol.q-numerados', null, numerados.map((x) => crea('li', null, x.texto))))], botones: [v.boton({ texto: 'Leer la respuesta', tipo: 'fuerte', icono: 'pasa', alTocar: lee })] });
  const lee = () => {
    const { respuestas, sin_leer, sin_respuesta } = L.leeRespuesta(b.texto, numerados, e.hoy, { proxima: e.proxima, personas: e.gente }); if (!respuestas.length) return pide(!b.texto.trim() ? 'Pega primero su mensaje.' : uno ? 'No entendí su mensaje. Resúmelo como «listo» o «para el viernes».' : 'No encontré los números. Escríbelo como «1 listo, 2 para el viernes».');
    const pasosDe = (x) => ({ cumplido: () => [{ que: 'cumple', ...(x.quedo ? { quedo: x.quedo } : typeof x.a_tiempo === 'boolean' ? { a_tiempo: x.a_tiempo } : {}) }], cancelado: () => [{ que: 'cancela', motivo: `${trato} avisó: «${sinPunto(x.dice)}».` }], fecha: () => [x.acuerdo.fecha ? { que: 'mueve', fecha: x.fecha, detiene: x.detiene } : { que: 'completa', fecha: x.fecha, responsable: x.acuerdo.responsable?.id ?? null }], sigue: () => [{ que: 'avanza', detiene: x.detiene }] })[x.que](), si = new Set();
    const boton = v.boton({ texto: 'Guardar', tipo: 'fuerte', icono: 'si', apagado: true, alTocar: () => {
      const sin = respuestas.find((x) => si.has(x) && x.pregunta && x.a_tiempo == null); if (sin) { sin.pregunta.lastChild.textContent = 'Contesta si quedó a tiempo.'; sin.pregunta.scrollIntoView({ block: 'nearest' }); return; }
      const varios = respuestas.filter((x) => si.has(x)).map((x) => ({ acuerdo: x.acuerdo.id, pasos: pasosDe(x) })); hoja.cierra(); c.mem.persona = id; guardaBorrador(c, `respuesta/${id}`, { clase: 'cambios', datos: { varios }, dice: `Anotaste lo que contestó ${trato}`, aviso: varios.length === 1 ? 'Quedó anotada 1 respuesta' : `Quedaron anotadas ${varios.length} respuestas` });
    } });
    const pon = () => { boton.disabled = !si.size; boton.querySelector('span').textContent = si.size ? (si.size === 1 ? 'Guardar 1 respuesta' : `Guardar ${si.size} respuestas`) : 'Guardar'; };
    // si espera una decisión o a alguien y no dijo de quién, se pregunta
    const deQuienes = (x) => x.que === 'sigue' && x.detiene?.que && !x.detiene.heredado && L.DETIENE[x.detiene.que].pide && x.detiene.de == null && conNombre(`${L.DETIENE[x.detiene.que].pide} Si no sabes, déjalo así.`, quien(e, { nombre: L.DETIENE[x.detiene.que].pide, sin: x.detiene.que === 'persona' ? [id] : [], alCambiar: (de) => { x.detiene = { ...x.detiene, de }; } }));
    // si ya se hizo, no dijo cuándo y pudo quedar a tiempo, se pregunta igual que en el repaso. Sale al marcarlo
    const aTiempo = (x) => { if (x.que !== 'cumplido' || x.quedo || !x.acuerdo.pudo_a_tiempo) return null; x.pregunta = crea('div.v-pila', { hidden: !si.has(x) }, conNombre(`${QUEDO_A_TIEMPO} ${eraPara(x.acuerdo)}`, escoge({ nombre: QUEDO_A_TIEMPO, opciones: A_TIEMPO.map(([nombre, id]) => ({ id, nombre })), alCambiar: (id) => { x.a_tiempo = id; x.pregunta.lastChild.textContent = ''; } })), crea('p.q-error', { role: 'alert' })); return x.pregunta; };
    hoja.pon({ titulo: `Esto entendí de ${trato}`, sub: 'Marca lo que esté bien. Lo demás no se guarda.', regresar: () => pide(), cuerpo: [
      v.panel({}, crea('div.v-pila', null, respuestas.map((x) => { const crudo = e.crudos.get(x.acuerdo.id), mal = haz(crudo, e.hoy, pasosDe(x)).error, elige = v.interruptor({ texto: `${uno ? '' : `${x.numero}. `}${LEIDO[x.que](x, e.hoy)}`, nota: x.acuerdo.texto, alCambiar: (s) => { s && !mal ? si.add(x) : si.delete(x); if (x.pregunta) x.pregunta.hidden = !si.has(x); pon(); } }); if (mal) elige.querySelector('input, button')?.setAttribute('disabled', ''); return crea('div.q-leida', null, elige, crea('p.q-cita', null, `«${x.dice}»`), x.que === 'cumplido' && x.acuerdo.detiene?.que === 'decision' && crea('p.q-nota', null, `${x.acuerdo.detiene.frase} que no se ha anotado. Márcalo solo si ya se decidió.`), mal ? crea('p.q-error', null, mal) : deQuienes(x) || aTiempo(x)); }))),
      (sin_leer.length > 0 || sin_respuesta.length > 0) && v.consejo({ titulo: sin_leer.length ? 'Esto no lo pude leer' : 'Faltó su respuesta', texto: [sin_leer.length > 0 && conPunto(sin_leer.map((t) => `«${t}»`).join(', ')), sin_respuesta.length > 0 && `${sin_respuesta.length === 1 ? 'No contestó el' : 'No contestó estos:'} ${sin_respuesta.map((n) => `${n}, «${sinPunto(numerados[n - 1].texto)}»`).join('; ')}.`].filter(Boolean).join(' '), tono: 'cuidado' })].filter(Boolean), botones: [boton] });
  };
  pide();
}
