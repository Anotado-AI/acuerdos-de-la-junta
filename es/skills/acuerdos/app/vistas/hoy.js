// «Hoy» y el repaso: lo que se hace en la junta.
import * as v from '../piezas/componentes.js';
import * as L from '../../motor/acuerdos.js';
import { contesta, cumple, marcaFalta, quitaRespuesta, seContesto } from './contesta.js';
import { cambios, cara, deQuien, enTexto, f, grupo, listaYFicha, llegaVencido, motivoDe, porSemana, quedo, respuestaDe, sinPunto, tope } from './piezas.js';
import { laFicha } from './acuerdos.js';
import { hojaDeLaJunta, soloEnPapel } from './impresa.js';
import { apuntaUno, leNotas } from './junta.js';
const { crea } = v;

// ================================================================== Hoy

export const verLaMinuta = (c) => v.boton({ texto: 'Ver la minuta', icono: 'resumen', tipo: 'fuerte', href: c.liga('minuta', null, { ver: 'minuta' }) });
/** De quién es un renglón del repaso, y si esa persona no vino. */
const duenoDe = (r, x) => r.por_persona.find((g) => g.acuerdos.some((y) => y.id === x.acuerdo.id))?.responsable ?? null;
const noVinoSuDueno = (e, x) => e.faltaron.includes(duenoDe(e.repaso, x)?.id);
/** Quienes no vinieron, si lo único que falta por repasar es lo suyo. */
const soloDeAusentes = (e) => { const l = e.repaso.lista.filter((x) => !x.respuesta); return l.length > 0 && l.every((x) => noVinoSuDueno(e, x)) ? [...new Set(l.map((x) => duenoDe(e.repaso, x)))] : null; };
const noVinieron = (l) => `Falta lo de ${L.enLista(l.map((p) => p.trato))}, que no ${l.length === 1 ? 'vino' : 'vinieron'}.`;

/** Lo que dice la pantalla según en qué va la junta, con un solo botón: el que toca. */
function enQueVa(e, c) {
  const r = e.repaso, tarde = r.cuenta.de[0].valor, propuestas = leNotas(e, c)?.faltan.length ?? 0, yaSalio = e.estaJunta?.mandada && !e.estaJunta.cerrada ? 'Ya habías mandado la minuta. Al cerrar, conviene mandarla otra vez.' : null, ya = e.junta.grupos.find((g) => g.clave === 'cumplidos').total, siguiente = e.junta.proxima_junta && f(e.junta.proxima_junta), ausentes = soloDeAusentes(e);
  const boton = (texto, icono, pantalla, tipo = 'fuerte') => v.boton({ texto, icono, tipo, href: c.liga(pantalla) }), cumplidos = ya ? (ya === 1 ? 'Se cumplió 1 desde la junta anterior.' : `Se cumplieron ${ya} desde la junta anterior.`) : e.junta.junta_anterior ? 'No se cumplió ninguno desde la junta anterior.' : null,
    aMedias = e.junta.grupos.find((g) => g.clave === 'por_completar')?.total ?? 0, conAMedias = [cumplidos, aMedias && `A ${aMedias === 1 ? 'un acuerdo' : `${aMedias} acuerdos`} le${aMedias === 1 ? '' : 's'} falta responsable o fecha. ${aMedias === 1 ? 'Complétalo' : 'Complétalos'} en el repaso.`].filter(Boolean).join(' ') || null;
  const dice = {
    repaso: () => ({ titulo: r.total === 1 ? `Hoy se repasa un acuerdo${L.yAtrasados(tarde, 1) || (aMedias ? '' : ' y va en tiempo')}.` : `${r.despues ? `Hoy se repasan ${r.total} de ${r.total + r.despues} acuerdos` : `Hay ${r.total} acuerdos por repasar`}${L.yAtrasados(tarde, r.total + r.despues) || ' y ninguno está atrasado'}.`, texto: conAMedias, acciones: [boton('Empezar el repaso', 'pasa', 'repaso')] }),
    a_medias: () => (ausentes ? { titulo: 'Ya se repasó lo de quienes vinieron.', texto: noVinieron(ausentes), acciones: [boton('Anotar lo nuevo', 'nueva', 'nueva'), boton('Ver lo que falta', 'pasa', 'repaso', 'claro')] } : { titulo: `${r.vistos === 1 ? 'Va' : 'Van'} ${r.vistos} de ${r.total}. ${r.faltan === 1 ? 'Falta uno' : `Faltan ${r.faltan}`} por repasar.`, texto: r.resumen.length ? r.frase.split('. ').slice(1).join('. ') : null, acciones: [boton('Seguir el repaso', 'pasa', 'repaso')] }),
    sin_repaso: () => ({ titulo: 'Hoy no hay nada que repasar.', texto: cumplidos, acciones: [boton('Anotar lo nuevo', 'nueva', 'nueva')] }),
    repasado: () => ({ titulo: 'Ya se repasó lo pendiente. Falta anotar lo nuevo.', texto: r.frase.split('. ').slice(1).join('. '), acciones: [boton('Anotar lo nuevo', 'nueva', 'nueva')] }),
    apuntando: () => {
      const porConfirmar = propuestas && (propuestas === 1 ? '1 propuesta por confirmar' : `${propuestas} propuestas por confirmar`), porRepasar = r.faltan && (r.faltan === 1 ? '1 acuerdo por repasar' : `${r.faltan} acuerdos por repasar`);
      return { titulo: porConfirmar || porRepasar ? `Hay ${[porConfirmar, porRepasar].filter(Boolean).join(' y ')}.` : 'La junta sigue abierta. Falta cerrarla.', texto: porConfirmar || porRepasar ? (ausentes ? noVinieron(ausentes) : 'La junta sigue abierta.') : 'Al cerrar la junta se arma la minuta.',
        acciones: porConfirmar ? [boton('Seguir con la junta', 'nueva', 'nueva'), porRepasar && boton(r.vistos ? 'Seguir el repaso' : 'Empezar el repaso', 'pasa', 'repaso', 'claro')].filter(Boolean) : ausentes ? [boton('Ir al cierre', 'nueva', 'cierre'), boton('Ver lo que falta', 'pasa', 'repaso', 'claro')] : porRepasar ? [boton(r.vistos ? 'Seguir el repaso' : 'Empezar el repaso', 'pasa', 'repaso'), boton('Ir al cierre', 'nueva', 'cierre', 'claro')] : [boton('Ir al cierre', 'nueva', 'cierre')] };
    },
    cerrada: () => ({ titulo: 'La junta ya cerró. Falta mandar la minuta.', texto: siguiente && `La próxima junta es el ${siguiente}.`, acciones: [verLaMinuta(c)] }),
    corregida: () => ({ titulo: 'La minuta cambió después de mandarla.', texto: 'Conviene mandarla otra vez.', acciones: [verLaMinuta(c)] }),
    mandada: () => ({ titulo: 'La junta cerró y la minuta ya salió.', texto: siguiente && `La próxima junta es el ${siguiente}. A media semana conviene recordarle a cada quien lo suyo.`, acciones: [v.boton({ texto: 'Mandar recordatorios', icono: 'mensaje', tipo: 'fuerte', href: c.liga('minuta', null, { ver: 'recordatorios' }) })] }),
  }[e.momento]();
  return yaSalio ? { ...dice, texto: yaSalio } : dice;
}

export function hoy(e, c) {
  if (e.junta.vacio) return v.panel({}, v.vacio({ imagen: 'lista', titulo: e.junta.vacio.titulo, texto: e.junta.vacio.texto, boton: { texto: e.junta.vacio.accion, icono: e.junta.vacio.va, tipo: 'fuerte', href: c.liga(e.junta.vacio.va) } }));
  const r = e.repaso, dice = c.enQueVa?.(e, enQueVa) ?? enQueVa(e, c), cumplidos = e.junta.grupos.find((g) => g.clave === 'cumplidos'), esperan = e.junta.esperan_decision, cerrada = ['cerrada', 'mandada', 'corregida'].includes(e.momento), titulo = e.estaJunta || e.junta.toca_hoy ? 'Lo que se repasa hoy' : 'Lo que falta repasar';

  const filas = (abre, elegido) => { let n = 0; return r.por_persona.flatMap((g) => [grupo(g.responsable, faltanDe(r, g)), ...g.acuerdos.map((y) => {
    n += 1; const paso = r.lista[n - 1], x = paso.ahora, contesto = paso.respuesta && respuestaDe(paso);
    return { id: x.id, numero: n, nombre: x.texto, elegido: elegido === x.id, alTocar: () => abre('acuerdo')(x.id), estado: paso.respuesta ? 'hecho' : x.detiene?.que === 'decision' ? 'detenido' : null, motivo: contesto ?? motivoDe(x), contexto: contesto && paso.respuesta !== 'sigue' ? null : x.detiene?.frase, micro: cambios(x),
      boton: paso.respuesta ? null : { texto: x.detiene?.que === 'decision' ? 'Anotar la decisión' : '¿Cómo va?', alTocar: () => contesta(e, c, x.id, x.detiene?.que === 'decision' ? 'decide' : 'menu') } };
  })]); };
  const lista = (abre, elegido) => crea('div.v-pila', null,
    v.lista({ clase: 'q-lista', titulo, lado: r.total > 0 && v.avance(r.vistos, r.total), filas: filas(abre, elegido), columnas: { nombre: 'Acuerdo', micro: 'Cambió de fecha' }, vacio: { icono: 'si', titulo: 'No hay nada que repasar', texto: 'Nadie trae acuerdos atrasados y ninguno vence antes de la próxima junta.' } }),
    cumplidos.total > 0 && v.lista({ clase: 'q-lista', titulo: cumplidos.titulo, sub: cumplidos.nota, limite: tope(cumplidos.acuerdos, 5), filas: cumplidos.acuerdos.map((x) => ({ id: `ya-${x.id}`, nombre: x.texto, estado: 'hecho', motivo: { texto: `${deQuien(x)}, ${quedo(x)}`, tono: 'bien' }, contexto: x.cumplido.nota, alTocar: () => abre('acuerdo')(x.id), punta: true })) }));

  const decide = esperan.total > 0 && esperan.por_persona.map((g) => crea('button.q-aviso', { type: 'button', onclick: () => esperanA(e, c, g) }, v.icono('pausa'), crea('span', null, `${g.total === 1 ? 'Un acuerdo espera' : `${g.total} acuerdos esperan`} una decisión${g.de ? ` de ${g.de.trato}${suPuesto(g.de)}` : ''}`), v.icono('punta')));
  const semanas = e.vivos.length > 0 && v.panel({ titulo: 'Pendientes según la semana en que vencen' }, porSemana(e.semanas, { nombres: c.compu, alTocar: (id) => (c.compu ? elige(id) : c.ve('acuerdo', id)) }));
  const elige = (id) => { c.mem.elegido = id; c.pinta(); document.querySelector('.v-ficha-lado')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
  const papel = r.total > 0 && !cerrada && v.enlace({ texto: 'Imprimir la hoja de la junta', icono: 'imprime', alTocar: () => v.imprime(hojaDeLaJunta(e)) });
  const todo = listaYFicha(c, { lista, primero: r.siguiente ?? r.lista[0]?.acuerdo.id ?? cumplidos.acuerdos[0]?.id, ficha: (id) => laFicha(e, c, id, 'lado') });
  return [
    v.frase({
      cuando: e.cuando, ...dice,
      cuenta: r.total > 0 && !cerrada ? { titulo, renglones: enTexto(r.cuenta.de), total: { nombre: r.vistos ? 'Se repasan hoy' : 'Por repasar', valor: String(r.total) }, despues: r.vistos && r.faltan ? [{ nombre: 'Ya contestados', valor: String(r.vistos) }, { nombre: 'Faltan', valor: String(r.faltan) }] : null,
        nota: [r.despues && `${r.despues === 1 ? 'Hay otro que vence' : `Hay otros ${r.despues} que vencen`} el día de la próxima junta o después. Hoy no ${r.despues === 1 ? 'se repasa' : 'se repasan'}.`, L.aparteReservados(e.junta.reservados)].filter(Boolean).join(' ') || null } : null,
    }),
    e.junta.sin_registro && v.consejo({ titulo: `No se registró la junta del ${f(e.junta.sin_registro)}`, texto: 'Pega sus notas en «Junta nueva» para ponerte al corriente.', tono: 'cuidado' }),
    c.compu ? esperan.total > 0 && crea('div.v-pila', null, esperan.por_persona.map((g) => losQueEsperan(e, c, g))) : decide,
    c.compu && papel, todo, semanas, !c.compu && papel, soloEnPapel(hojaDeLaJunta(e)),
  ];
}
/** Lo que le falta por repasar a cada quien. */
const faltanDe = (r, g) => { const n = r.lista.filter((x) => !x.respuesta && g.acuerdos.some((y) => y.id === x.acuerdo.id)).length; return n ? `${n} por repasar` : 'Ya se repasó'; };
/** Quien abre la app por primera vez no sabe quién es quién: a quien decide se le nombra con su puesto. */
const suPuesto = (p) => (p.puesto ? `, ${L.minuscula(p.puesto)}` : '');
const loQueDecide = (g) => (g.de ? `Lo que ${g.de.trato} tiene que decidir` : 'Lo que falta decidir');
/** Lo que alguien tiene que decidir para que los demás sigan: qué se le pregunta, para qué acuerdo y dónde anotarlo. */
function losQueEsperan(e, c, g) {
  return crea('section.v-panel.q-decide', null, crea('h2', null, v.icono('pausa'), loQueDecide(g)), g.de?.puesto && crea('p.q-quien-es', null, `${g.de.nombre}${suPuesto(g.de)}`), crea('ul', null, g.acuerdos.map((x) => crea('li', null, crea('div', null, crea('b', null, x.detiene.texto || x.texto), crea('small', null, x.detiene.texto ? `${deQuien(x)}: ${L.minuscula(x.texto)}` : `${x.responsable ? `Lo lleva ${deQuien(x)}` : 'Todavía no tiene responsable'}. La decisión está pendiente desde el ${f(x.detiene.desde)}.`)), v.boton({ texto: 'Anotar la decisión', chico: true, foco: `decide-${x.id}`, alTocar: () => contesta(e, c, x.id, 'decide') })))));
}
function esperanA(e, c, g) {
  const cuerpo = losQueEsperan(e, c, g); cuerpo.querySelector('h2').remove(); v.abreHoja({ titulo: loQueDecide(g), sub: `Sin ${g.total === 1 ? 'esta decisión' : 'estas decisiones'}, lo pendiente no avanza.`, cuerpo });
}
// ================================================================== el repaso, uno por uno y para proyectarse

const EN_LA_TIRA = { cumplido: 'bien', decidido: 'azul', fecha: 'azul', traspaso: 'azul', completado: 'azul', a_medias: 'azul', sigue: 'gris', cancelado: 'gris' };
export function repaso(e, c) {
  const r = e.repaso, m = c.mem, { alFinal } = e; if (!r.total) return v.panel({}, v.vacio({ icono: 'si', titulo: 'No hay nada que repasar hoy', texto: 'Pueden pasar a lo nuevo.', boton: { texto: 'Anotar lo nuevo', icono: 'nueva', tipo: 'fuerte', href: c.liga('nueva') } }));
  const i = (id) => r.lista.findIndex((x) => x.acuerdo.id === id);
  if (!m.entro && c.ruta.id) m.en = r.lista.find((x) => String(x.acuerdo.id) === c.ruta.id)?.acuerdo.id;
  m.entro = true;
  // lo que se acaba de contestar deja pasar al siguiente; si se deshace, se regresa a ese
  if (m.espera != null && r.lista[i(m.espera)]?.respuesta) { m.recien = m.espera; m.tras = i(m.espera); m.espera = m.en = null; }
  if (m.recien != null && r.lista[i(m.recien)] && !r.lista[i(m.recien)].respuesta) { m.en = m.recien; m.recien = null; }
  if (m.sinEl && !e.faltaron.includes(m.sinEl.persona)) { m.en = m.sinEl.en; m.sinEl = null; }      // siempre sí vino: se regresa a lo suyo
  if (m.dejado != null && !alFinal.includes(m.dejado)) { m.en = m.dejado; m.dejado = null; }
  const paraElFinal = (x) => alFinal.includes(x.acuerdo.id) || noVinoSuDueno(e, x), faltan = r.lista.filter((x) => !x.respuesta), sinDejar = faltan.filter((x) => !paraElFinal(x)), ausentes = soloDeAusentes(e);
  const cual = r.lista[i(m.en)] ?? sinDejar.find((x) => i(x.acuerdo.id) > (m.tras ?? -1)) ?? sinDejar[0] ?? (ausentes ? null : faltan.find((x) => !noVinoSuDueno(e, x)) ?? faltan[0]) ?? null;
  const ir = (id) => { m.en = id; m.espera = null; c.pinta(); }, tira = laTira(r, cual, ir);
  if (!cual) { if (m.pintado !== 'fin') alPrincipio(m.pintado != null); m.pintado = 'fin'; return elFinal(e, c, tira, ausentes, () => ir(faltan[0].acuerdo.id)); }

  const x = cual.ahora, g = r.por_persona.find((y) => y.acuerdos.some((z) => z.id === x.id)), n = i(x.id), van = g.acuerdos.findIndex((y) => y.id === x.id) + 1, falto = !!g.responsable && e.faltaron.includes(g.responsable.id), espera = x.detiene?.que === 'decision', dicho = x.ultimo_avance, nuevo = m.pintado !== x.id; if (nuevo) alPrincipio(m.pintado != null); m.pintado = x.id;
  const contesto = () => { m.en = m.espera = x.id; }, abre = (paso) => { contesto(); contesta(e, c, x.id, paso); };
  const mia = seContesto(e, x.id), porque = x.movido > 0 && L.fichaDeAcuerdo(e.datos, x.id, e.hoy).historia.filter((h) => h.clave === 'cambio');
  // si alguien no vino, lo suyo se queda para el final y el cierre ya trae marcado que faltó
  const noVino = () => { if (falto) { m.en = x.id; m.sinEl = null; } else { m.en = null; m.tras = i(g.acuerdos.at(-1).id); m.sinEl = { persona: g.responsable.id, en: x.id }; } return marcaFalta(e, c, g.responsable, 'Lo suyo queda para el final'); };
  const carta = v.panel({ clase: `q-repaso${nuevo ? ' q-entra' : ''}`, etiqueta: 'article' },
    crea('header.q-repaso-quien', null, cara(g.responsable, 'grande'), crea('div', null, crea('b', null, g.responsable?.nombre ?? 'Sin responsable'), crea('span', null, falto ? 'No vino' : g.total === 1 ? 'Trae uno por repasar' : `Pendiente ${van} de ${g.total}`)), g.responsable && e.estaJunta && v.enlace({ texto: falto ? 'Sí vino' : 'No vino', alTocar: noVino })),
    crea('h2', { tabindex: '-1' }, x.texto),
    crea('div.q-repaso-datos', null, v.motivo(motivoDe(x)), comoViene(x) && crea('p', null, comoViene(x))),
    porque && crea('details.q-porque', null, crea('summary', null, `Cambió de fecha ${L.veces(porque.length)} desde el ${f(x.fecha_original)}`), crea('ul', null, porque.map((h) => crea('li', null, h.texto)))),
    x.detiene ? crea('p.q-dicho', { datos: { tono: 'cuidado' } }, crea('b', null, `${x.detiene.frase}, desde el ${f(x.detiene.desde)}`), [x.detiene.texto, x.necesita?.choca].filter(Boolean).join(' ')) : dicho?.texto && crea('p.q-dicho', null, crea('b', null, dicho.dia === e.hoy ? 'Hoy se dijo' : `Lo que se dijo el ${f(dicho.dia)}`), dicho.texto),
    cual.respuesta ? crea('p.q-dicho', { datos: { tono: 'bien' } }, crea('b', null, 'Ya se contestó'), v.motivo(respuestaDe(cual))) : null,
    cual.respuesta ? crea('div.v-dos.q-parejo', null, mia && v.boton({ texto: 'Quitar la respuesta', icono: 'reinicia', alTocar: () => { m.en = x.id; quitaRespuesta(e, c, x, 'Se quitó la respuesta'); } }), v.boton({ texto: 'Seguir', icono: 'pasa', tipo: 'fuerte', alTocar: () => { m.en = null; c.pinta(); } }))
      : crea('div.q-tres', null, x.estado === 'por_completar' ? v.boton({ texto: 'Completarlo', icono: 'edita', tipo: 'fuerte', alTocar: () => abre('completa') }) : espera ? v.boton({ texto: 'Anotar la decisión', icono: 'promesa', tipo: 'fuerte', alTocar: () => abre('decide') }) : null,
        v.boton({ texto: 'Ya se hizo', icono: 'si', tipo: x.estado === 'por_completar' || espera ? 'suave' : 'fuerte', foco: 'ya', alTocar: () => { contesto(); cumple(c, x); } }), !espera && x.estado !== 'por_completar' && v.boton({ texto: 'Nueva fecha', icono: 'calendario', alTocar: () => abre('fecha') }), v.boton({ texto: 'Sigue pendiente', icono: 'reloj', alTocar: () => abre('sigue') })),
    !cual.respuesta && crea('div.q-ligas', null, espera && v.enlace({ texto: 'Nueva fecha', alTocar: () => abre('fecha') }), v.enlace({ texto: 'Lo toma otra persona', alTocar: () => abre('otra') }), v.enlace({ texto: 'Ya no va', alTocar: () => abre('quita') }), !falto && !alFinal.includes(x.id) && faltan.length > 1 && v.enlace({ texto: 'Platicarlo al final', alTocar: () => { m.en = null; m.tras = n; m.dejado = x.id; c.anota({ clase: 'final', datos: { acuerdo: x.id }, dice: `Quedó para el final: ${sinPunto(x.texto)}`, aviso: 'Queda para el final' }); } })));
  // al proyectar, «Anterior» y «Siguiente» van arriba, a los lados de la tira, para que siempre se vean
  const atras = n > 0 ? v.enlace({ texto: 'Anterior', icono: 'atras', alTocar: () => ir(r.lista[n - 1].acuerdo.id) }) : crea('span'), sigue = n < r.total - 1 ? v.enlace({ texto: 'Siguiente', punta: true, alTocar: () => ir(r.lista[n + 1].acuerdo.id) }) : crea('span'), nuevo_ = v.enlace({ texto: 'Anotar un acuerdo', icono: 'mas', alTocar: () => { m.en = x.id; apuntaUno(e, c); } }), pasos = crea('div.q-pasos', null, c.compu ? nuevo_ : [atras, nuevo_, sigue]);
  return [
    v.frase({ regresar: { texto: 'Hoy', href: c.liga('hoy') }, titulo: `Repaso: ${n + 1} de ${r.total}`, texto: falto ? `${g.responsable.trato} no vino. Lo suyo se deja para el final.` : alFinal.includes(x.id) ? 'Este acuerdo quedó para el final.' : null }),
    c.compu ? crea('div.q-tira-fila', null, atras, tira, sigue) : tira, c.compu ? v.rejilla('ancha-angosta', crea('div.v-pila', null, carta, pasos), elOrden(r, x.id, ir, paraElFinal)) : [carta, pasos], soloEnPapel(hojaDeLaJunta(e)),
  ];
}
/** Lo que ya dice el motivo de arriba no se repite: solo se agrega de dónde viene. Si su fecha es de antes de la junta en que se anotó, no se sabe cuándo se acordó. */
function comoViene(x) {
  if (L.vieneDeAntes(x)) return x.estado === 'por_completar' ? `Era para el ${f(x.fecha)}.` : llegaVencido(x);
  if (x.estado === 'por_completar') return `Se acordó el ${f(x.creado)}${x.fecha ? `, para el ${f(x.fecha)}` : ''}.`;
  const van = llegaVencido(x);
  if (x.movido) return van;      // las fechas se despliegan abajo
  return `Se acordó el ${f(x.creado)}.${van ? ` ${van}` : ''}`;
}
/** Al pasar al siguiente, la carta queda arriba y su renglón a la vista en «En orden». */
const alPrincipio = (sube) => globalThis.requestAnimationFrame?.(() => {
  if (sube) globalThis.scrollTo({ top: 0 });
  const caja = document.querySelector('.q-orden-fijo'), li = caja?.querySelector('.v-renglon[aria-current]'); if (li) caja.scrollTop = li.offsetTop - caja.clientHeight / 2 + li.clientHeight;
});
const laTira = (r, cual, ir) => crea('div.q-tira', { role: 'group', 'aria-label': 'Pendientes en orden' }, r.lista.map((x, i) => crea('button', { type: 'button', 'aria-label': `${i + 1}: ${x.acuerdo.texto}`, 'aria-current': x === cual ? 'step' : null, datos: { tono: EN_LA_TIRA[x.respuesta], corte: i > 0 && r.lista[i - 1].acuerdo.responsable?.id !== x.acuerdo.responsable?.id }, onclick: () => ir(x.acuerdo.id) })));
const elOrden = (r, id, ir, paraElFinal) => { let n = 0; return v.lista({ clase: 'q-lista q-orden q-orden-fijo', titulo: 'En orden', filas: r.por_persona.flatMap((g) => [grupo(g.responsable), ...g.acuerdos.map((y) => { n += 1; const x = r.lista[n - 1]; return { id: `orden-${y.id}`, numero: n, nombre: y.texto, elegido: y.id === id, estado: x.respuesta ? 'hecho' : null, motivo: x.respuesta ? respuestaDe(x) : paraElFinal(x) ? { texto: 'Para el final', tono: 'azul', icono: 'reloj' } : null, alTocar: () => ir(y.id) }; })]) }); };
function elFinal(e, c, tira, ausentes, sigueCon) {
  const r = e.repaso, faltan = r.lista.filter((x) => !x.respuesta), de = (clave) => r.lista.filter((x) => x.respuesta === clave), TITULO = { cumplido: 'Ya se hicieron', decidido: 'Ya se decidieron', completado: 'Se completaron', a_medias: 'Todavía les falta un dato', fecha: 'Cambiaron de fecha', traspaso: 'Los lleva otra persona', sigue: 'Siguen pendientes', cancelado: 'Ya no van' };
  return [
    v.frase({ regresar: { texto: 'Hoy', href: c.liga('hoy') }, titulo: ausentes ? 'Ya se repasó lo de quienes vinieron.' : r.total === 1 ? 'Ya se repasó el único que había.' : `Ya se repasaron los ${r.total}.`, texto: ausentes ? noVinieron(ausentes) : r.frase.split('. ').slice(1).join('. '), acciones: [e.estaJunta?.cerrada ? verLaMinuta(c) : v.boton({ texto: 'Anotar lo nuevo', icono: 'nueva', tipo: 'fuerte', href: c.liga('nueva') }), ausentes && v.boton({ texto: ausentes.length === 1 ? `Repasar lo de ${ausentes[0].trato}` : 'Repasar lo que falta', icono: 'pasa', tipo: 'claro', alTocar: sigueCon }), e.estaJunta && !e.estaJunta.cerrada && (c.compu || !faltan.length) && v.boton({ texto: 'Ir al cierre', icono: 'si', tipo: 'claro', href: c.liga('cierre') })].filter(Boolean) }),
    tira, v.rejilla(r.resumen.length + (faltan.length ? 1 : 0) > 1 ? 'mitades' : 'una', ...r.resumen.map((s) => v.lista({ clase: 'q-lista q-final', titulo: TITULO[s.clave], lado: crea('span.v-avance', null, String(s.valor)), filas: de(s.clave).map(({ ahora: x }) => ({ id: `fin-${x.id}`, nombre: x.texto, href: c.liga('acuerdo', x.id), boton: s.clave === 'cumplido' ? { texto: x.cumplido.nota ? 'Cambiar la nota' : 'Agregar nota', alTocar: () => contesta(e, c, x.id, 'nota') } : null, motivo: s.clave === 'fecha' ? { texto: `Ahora es para el ${f(x.fecha)}`, tono: 'azul', icono: 'calendario' } : null, contexto: [deQuien(x), s.clave === 'cumplido' && x.cumplido.nota && sinPunto(x.cumplido.nota), s.clave === 'sigue' && sinPunto(x.detiene?.frase ?? x.ultimo_avance?.texto), s.clave === 'decidido' && sinPunto(x.decisiones.at(-1)?.texto)].filter(Boolean).join('. ') })) })), faltan.length > 0 && v.lista({ clase: 'q-lista', titulo: 'Falta repasar', lado: crea('span.v-avance', null, String(faltan.length)), filas: faltan.map(({ acuerdo: x }) => ({ id: `falta-${x.id}`, nombre: x.texto, href: c.liga('acuerdo', x.id), motivo: motivoDe(x), contexto: deQuien(x) })) })),
  ];
}
