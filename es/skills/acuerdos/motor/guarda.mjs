// Guarda los acuerdos en un archivo de esta computadora, con una copia por cada cambio. No usa la red.
//
//   datos/acuerdos.json      { version, creado, guardado, serie, ritmo, sin_junta, personas, juntas, acuerdos, por_revisar }
//   datos/clave_wifi.txt     la clave para los celulares, si alguna vez se abrió con --wifi. Si ese archivo ya es de la persona, va en clave_wifi_2.txt
//   respaldos/acuerdos/      00000012.json, cómo estaba antes de cada cambio; deshecho_00000012.json, lo que había antes de deshacer.
//                            lista_de_la_app.json dice cuáles copias hizo la app y su huella. Lo que no está ahí es de la persona, se llame como se llame
//
// Cada guardado revisa los datos y que nadie más los haya cambiado mientras tanto. `deshaz` regresa la copia anterior completa, y por eso
// un movimiento por error no deja rastro en los datos. Lo único que no regresa es lo reservado: lo que hoy lo es, lo sigue siendo.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { DETIENE, esFecha, esReservado } from './acuerdos.js';

export class NoSeGuardo extends Error { constructor(clave, mensaje, errores = []) { super(mensaje); this.clave = clave; this.errores = errores; } }
const APP = 'acuerdos', LISTA = 'lista_de_la_app', CUANTOS = 300, DESHECHOS = 50;                             // copias que se conservan, además de la última de cada día, y de lo deshecho

const deHoy = () => { const x = new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const escribeJSON = (archivo, x) => { const nuevo = `${archivo}.nuevo`; writeFileSync(nuevo, `${JSON.stringify(x, null, 1)}\n`); renameSync(nuevo, archivo); };      // completo o nada, aunque se apague a la mitad
/** Lee un archivo JSON. Si está mal escrito lo dice sin repetir un pedazo, como hace Node: ahí puede ir algo reservado. */
export function leeJSON(archivo) {
  let t; try { t = readFileSync(archivo, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { throw new NoSeGuardo('sin_archivo', e.code === 'ENOENT' ? `No encontré el archivo ${archivo}.` : `No pude leer el archivo ${archivo}.`); }
  let x = null; try { x = JSON.parse(t); } catch (e) { const donde = /position (\d+)/.exec(e.message)?.[1]; throw new NoSeGuardo('mal_escrito', `El archivo ${archivo} no está bien escrito como JSON${donde ? `, cerca del renglón ${t.slice(0, donde).split('\n').length}` : ''}.`); }
  if (!x || typeof x !== 'object' || Array.isArray(x)) throw new NoSeGuardo('mal_escrito', `El archivo ${archivo} no trae los datos con la forma de DATOS.md.`); return x;
}
const conListas = (x, ...claves) => (x && typeof x === 'object' && claves.some((k) => x[k] == null) ? { ...x, ...Object.fromEntries(claves.map((k) => [k, x[k] ?? []])) } : x);
/** Un archivo hecho a mano puede no traer lo opcional: sin versión es la 0, y una junta sin `asistentes` o sin `faltaron` los tiene vacíos. Así las pantallas siempre encuentran las listas. */
const completa = (d) => ({ ...d, version: Number.isInteger(d.version) && d.version >= 0 ? d.version : 0, ...(Array.isArray(d.juntas) ? { juntas: d.juntas.map((j) => conListas(j, 'asistentes', 'faltaron')) } : {}), ...(d.por_revisar ? { por_revisar: conListas(d.por_revisar, 'propuestas', 'no_tomados') } : {}) });

/**
 * La copia que se va a regresar, con lo que hoy es reservado todavía reservado. Deshacer no destapa nada: esa marca solo la quita la persona, en la app de la computadora.
 * Vale para los acuerdos, para las decisiones y para las notas por revisar, que se proyectan.
 */
export function sigueReservado(antes, ahora) {
  const porId = (l) => new Map((l ?? []).map((x) => [x.id, x])), marca = (x) => ({ ...x, reservado: true }), acuerdos = porId(ahora.acuerdos), juntas = porId(ahora.juntas), suya = (a) => JSON.stringify([!!a.reservado, a.reservas ?? []]);
  const decisiones = (b, a) => { const van = (a?.decisiones ?? []).filter((x) => x.reservado).map((x) => x.texto); return (b.decisiones ?? []).some((x) => !x.reservado && van.includes(x.texto)) ? { ...b, decisiones: b.decisiones.map((x) => (van.includes(x.texto) ? marca(x) : x)) } : b; };
  // con la marca va el día en que se puso: de eso depende si una minuta ya mandada lo traía
  const acuerdo = (x) => { const a = acuerdos.get(x.id), b = decisiones(x, a); return !a || !esReservado(a) || suya(a) === suya(b) ? b : a.creado === b.creado ? { ...b, reservado: !!a.reservado, reservas: a.reservas ?? [] } : { ...b, reservado: true, reservas: [] }; };
  const r = antes.por_revisar, notas = ahora.por_revisar, salio = new Set([...ahora.acuerdos.filter((a) => esReservado(a)).map((a) => a.id), ...[...ahora.acuerdos, ...ahora.juntas].flatMap((x) => x.decisiones ?? []).filter((x) => x.reservado).map((x) => x.propuesta ?? x.id)].filter((id) => id != null));
  const era = (l, que) => new Set((l ?? []).filter((x) => x.reservado || salio.has(x.quedo)).map((x) => x[que])), ids = era(notas?.propuestas, 'id'), citas = era(notas?.no_tomados, 'cita');
  return {
    ...antes, acuerdos: antes.acuerdos.map(acuerdo), juntas: antes.juntas.map((j) => decisiones(j, juntas.get(j.id))),
    ...(r ? { por_revisar: { ...r, propuestas: (r.propuestas ?? []).map((p) => (salio.has(p.id) || ids.has(p.id) ? marca(p) : p)), no_tomados: (r.no_tomados ?? []).map((x) => (citas.has(x.cita) ? marca(x) : x)) } } : {}),
  };
}

/** `hoy` solo se pone para probar con otra fecha. */
export function abreCarpeta(carpeta = process.cwd(), { hoy = deHoy } = {}) {
  const base = resolve(carpeta), archivo = join(base, 'datos', 'acuerdos.json'), respaldos = join(base, 'respaldos', APP), en = (x) => join(respaldos, x), lista = en(`${LISTA}.json`);
  const existe = () => existsSync(archivo), sinMarca = ({ app, ...datos }) => datos, lee = () => { if (!existe()) throw new NoSeGuardo('sin_datos', 'Todavía no hay datos/acuerdos.json. Tu IA lo crea con la orden «empieza».'); return completa(sinMarca(leeJSON(archivo))); };
  const elDia = () => (typeof hoy === 'function' ? hoy() : hoy);
  /** Las copias que hizo la app, de la más vieja a la más nueva: { archivo, huella, dia, creado }. `creado` es el de los datos que se guardaron, para no regresar lo de una carga anterior. Null, si la lista no se puede leer. */
  const lasSuyas = () => { if (!existsSync(lista)) return { copias: [], deshechos: [] }; try { const { app, copias, deshechos } = leeJSON(lista); if (app === APP && [copias, deshechos].every((l) => Array.isArray(l) && l.every((x) => /^(deshecho_)?\d{8}\.json$/.test(x?.archivo)))) return { copias, deshechos }; } catch { /* se dice abajo */ } return null; };
  const apunta = (l) => escribeJSON(lista, { app: APP, que_es: 'Las copias que hizo la app. Solo estas regresa y solo estas borra.', ...l }), huella = (x) => createHash('sha256').update(readFileSync(en(x))).digest('hex');
  const sigueIgual = (x) => existsSync(en(x.archivo)) && huella(x.archivo) === x.huella, borra = (l) => { for (const x of l) if (sigueIgual(x)) rmSync(en(x.archivo)); };      // si la persona la cambió, ya es suya
  const libre = (n, como) => { let x = n; while (existsSync(en(como(x)))) x += 1; return x; }, nombre = (n) => `${String(n).padStart(8, '0')}.json`, deshecho = (n) => `deshecho_${nombre(n)}`;
  const copia = (como, datos, creado) => { mkdirSync(respaldos, { recursive: true }); escribeJSON(en(como), { app: APP, ...sinMarca(datos) }); return { archivo: como, huella: huella(como), dia: String(datos.guardado ?? '').slice(0, 10), creado }; };
  const escribe = (datos) => { mkdirSync(join(base, 'datos'), { recursive: true }); escribeJSON(archivo, datos); return datos; };
  // dos archivos distintos pueden llevar el mismo número: `creado` dice si es el mismo
  const misma = (version, ahora, creado = null) => { if ((version != null && version !== ahora.version) || (creado && ahora.creado && creado !== ahora.creado)) throw new NoSeGuardo('otra_version', 'Los datos cambiaron mientras tanto. Vuelve a leerlos antes de guardar.'); };
  /** Dónde está la clave de los celulares y cuál es. Un archivo solo es de la app si trae una clave de las suyas: con otra cosa, o vacío, no se usa ni se le escribe encima. */
  const suClave = () => { for (let n = 1; ; n += 1) { const u = join(base, 'datos', `clave_wifi${n > 1 ? `_${n}` : ''}.txt`); if (!existsSync(u)) return { u, clave: null }; const clave = readFileSync(u, 'utf8').trim(); if (/^[\da-f]{24}$/.test(clave)) return { u, clave }; } };
  /** De las que pasan de CUANTOS, las que sobran: todas menos la última de cada día. */
  const sobran = (l) => l.slice(0, -CUANTOS).filter((x, i) => x.dia === l[i + 1].dia);
  return {
    base, archivo, existe, lee, hoy: elDia,
    /** La clave de los celulares. Es la misma cada vez, para no repartir la liga en cada junta; con `otra` se cambia y las ligas viejas dejan de servir. */
    clave({ otra = false } = {}) {
      const { u, clave } = suClave(); if (clave && !otra) return clave;
      // se escribe aparte y luego toma su nombre: la app abierta la lee en cada petición, y nunca la encuentra a medias
      const nueva = randomBytes(12).toString('hex'), aparte = `${u}.${nueva.slice(0, 8)}.nuevo`; mkdirSync(join(base, 'datos'), { recursive: true }); writeFileSync(aparte, `${nueva}\n`, { mode: 0o600 }); renameSync(aparte, u); return nueva;
    },
    /** La clave que vale en este momento, sin escribir nada. Null si no hay: entonces no entra ningún celular. */
    claveDeAhora: () => suClave().clave,
    cuantosRespaldos: () => lasSuyas()?.copias.length ?? 0,
    /** Guarda todo el archivo. `version` es la que se leyó; si ya es otra, no guarda. `estaba` es cómo estaba antes lo que se cambió hoy desde un celular: también a eso se puede regresar. */
    guarda(datos, { version = datos?.version, estaba = {} } = {}) {
      const antes = existe() ? lee() : null; if (antes) misma(version, antes, datos?.creado);
      const errores = [...revisa(datos), ...(antes ? loQueNoSeBorra(antes, datos, elDia(), estaba) : [])]; if (errores.length) throw new NoSeGuardo('no_pasa', `No se guardó: ${errores[0]}`, errores);
      // una lista que no se puede leer se aparta con otro nombre: no se borra ni impide guardar
      let l = lasSuyas(); if (!l) { const aparte = (x) => `${LISTA}_anterior_${x}.json`; renameSync(lista, en(aparte(libre(1, aparte)))); l = lasSuyas(); }
      // el número sigue al de la última copia aunque alguien haya regresado datos viejos a mano, y se salta los que ya estén ocupados: así nada se encima
      const ya = new Date().toISOString(), creado = antes?.creado ?? datos.creado ?? ya, ultima = parseInt(l.copias.at(-1)?.archivo ?? 0, 10), n = antes ? libre(Math.max(antes.version, ultima + 1), nombre) : ultima;
      if (antes) { const todas = [...l.copias, copia(nombre(n), antes, creado)], fuera = sobran(todas); apunta({ ...l, copias: todas.filter((x) => !fuera.includes(x)) }); borra(fuera); }
      // si alguien empieza otro archivo, una página que se quedó abierta no le encima lo del anterior ni le pasa lo que tenía a medio escribir
      return escribe({ ...completa(sinMarca(datos)), version: n + 1, creado, guardado: ya });
    },
    /** Regresa la copia anterior, completa, y deja aparte lo que había. Lo que hoy es reservado sigue reservado. Se puede repetir para regresar más atrás. `revisa(ahora, antes)` puede impedirlo con un error. */
    deshaz({ version = null, revisa: antesDeDeshacer = null } = {}) {
      const ahora = lee(); misma(version, ahora); const l = lasSuyas(), no = (porque) => { throw new NoSeGuardo('respaldo_ajeno', `No deshice nada, porque ${porque}.`); }; if (!l) no(`no pude leer respaldos/acuerdos/${LISTA}.json, donde está cuáles copias hizo la app`);
      const ultima = l.copias.at(-1); if (!ultima || ultima.creado !== ahora.creado) throw new NoSeGuardo('sin_respaldo', 'No hay nada que deshacer.');
      if (!sigueIgual(ultima)) no(`${existsSync(en(ultima.archivo)) ? 'alguien cambió' : 'ya no está'} la última copia, respaldos/acuerdos/${ultima.archivo}`);
      const copiada = { ...sinMarca(leeJSON(en(ultima.archivo))), creado: ahora.creado }; antesDeDeshacer?.(ahora, copiada); const antes = sigueReservado(copiada, ahora);
      const todos = [...l.deshechos, copia(deshecho(libre(ahora.version, deshecho)), ahora, ahora.creado)], fuera = todos.slice(0, -DESHECHOS); escribe({ ...antes, version: ahora.version + 1 });
      apunta({ copias: l.copias.slice(0, -1), deshechos: todos.slice(-DESHECHOS) }); borra([ultima, ...fuera]); return lee();
    },
  };
}

/** Lo que impide guardar, en frases. Vacío quiere decir que los datos están bien. De algo reservado dice qué está mal, no lo que trae escrito. */
export function revisa(datos) {
  const mal = []; if (!datos || typeof datos !== 'object') return ['Los datos no son un objeto.'];
  for (const k of ['personas', 'juntas', 'acuerdos']) if (!Array.isArray(datos[k])) mal.push(`Falta la lista «${k}».`); if (mal.length) return mal;
  const repetidos = (l, que) => { const ya = new Set(); for (const x of l) { if (x.id == null || x.id === '') mal.push(`Hay ${que} sin id.`); else if (ya.has(x.id)) mal.push(`El id ${x.id} está repetido en ${que}.`); ya.add(x.id); } return ya; };
  const personas = repetidos(datos.personas, 'personas'), juntas = repetidos(datos.juntas, 'juntas'); repetidos(datos.acuerdos, 'acuerdos');
  const quien = (id, donde) => { if (id != null && id !== '' && !personas.has(id)) mal.push(`${donde}: no existe la persona ${id}.`); }, dia = (f, donde, { puede = false, calla = false } = {}) => { if (f == null && puede) return; if (!esFecha(f)) mal.push(`${donde}: ${calla ? 'lo que trae' : `«${f}»`} no es una fecha AAAA-MM-DD.`); };
  if (datos.sin_junta != null) { if (!Array.isArray(datos.sin_junta)) mal.push('Los días sin junta van en una lista de fechas: "sin_junta": ["2026-12-24"].'); else { datos.sin_junta.forEach((x) => dia(x, 'Días sin junta')); if (new Set(datos.sin_junta).size !== datos.sin_junta.length) mal.push('Días sin junta: hay una fecha repetida.'); } }
  if (datos.ritmo != null && !(Number.isInteger(datos.ritmo.semanas) && datos.ritmo.semanas >= 1 && (datos.ritmo.dia == null || (Number.isInteger(datos.ritmo.dia) && datos.ritmo.dia >= 0 && datos.ritmo.dia <= 6)))) mal.push('El ritmo de la junta va así: { semanas: 1, dia: 4 }, donde 0 es domingo.');
  for (const p of datos.personas) if (!String(p.nombre ?? '').trim()) mal.push(`La persona ${p.id} no tiene nombre.`);
  for (const j of datos.juntas) { dia(j.fecha, `Junta ${j.id}`); if (!String(j.serie ?? '').trim()) mal.push(`Junta ${j.id}: falta el nombre de la serie.`); if ([j.asistentes, j.faltaron].some((l) => l != null && !Array.isArray(l))) { mal.push(`Junta ${j.id}: «asistentes» y «faltaron» son listas con el id de cada persona.`); continue; } for (const id of [...(j.asistentes ?? []), ...(j.faltaron ?? [])]) quien(id, `Junta ${j.id}`); }
  for (const a of datos.acuerdos) {
    const d = `Acuerdo ${a.id}`, calla = esReservado(a); if (!String(a.texto ?? '').trim()) mal.push(`${d}: falta el texto.`); quien(a.responsable, d); dia(a.fecha, `${d}, su fecha`, { puede: true, calla }); dia(a.creado, `${d}, el día en que nació`, { calla }); if (!juntas.has(a.junta)) mal.push(`${d}: no existe la junta ${a.junta}.`);
    for (const [k, campos] of [['cambios', ['fecha']], ['traspasos', []], ['textos', []], ['avances', []], ['decisiones', []], ['reservas', []], ['reaperturas', []]]) for (const x of a[k] ?? []) { const o = { calla: calla || !!x.reservado }; dia(x.dia, `${d}, ${k}`, o); campos.forEach((c) => dia(x[c], `${d}, ${k}`, o)); if (esFecha(x.dia) && esFecha(a.creado) && x.dia < a.creado) mal.push(`${d}: tiene ${k} de antes de que naciera.`); }
    for (const t of a.traspasos ?? []) quien(t.responsable, `${d}, traspasos`); for (const y of a.avances ?? []) { quien(y.de, `${d}, avances`); if (y.que != null && !DETIENE[y.que]) mal.push(`${d}: ${calla ? 'lo que lo detiene' : `«${y.que}»`} no es una razón de las que hay.`); }
    if (a.cumplido) { const { dia: el, quedo, a_tiempo } = a.cumplido; dia(el, `${d}, cumplido`, { calla }); dia(quedo, `${d}, el día en que quedó`, { puede: true, calla }); if (esFecha(quedo) && esFecha(el) && quedo > el) mal.push(`${d}: quedó después del día en que se anotó como cumplido.`); if (a_tiempo != null && typeof a_tiempo !== 'boolean') mal.push(`${d}: «a_tiempo» solo puede ser true o false.`); }
    if (a.cancelado) { dia(a.cancelado.dia, `${d}, cancelado`, { calla }); if (!String(a.cancelado.motivo ?? '').trim()) mal.push(`${d}: se canceló sin motivo.`); } if (a.cumplido && a.cancelado) mal.push(`${d}: está cumplido y cancelado a la vez.`);
  }
  return mal;
}
/** Lo que nunca se pierde: un acuerdo se cancela, no se borra (salvo el que se anotó por error en una junta que sigue abierta), y su primera fecha y su primer responsable no cambian. Solo se corrigen el mismo día en que se acordó, o mientras no se cierre la junta de ese día. Lo que se anotó hoy en la app sí se puede quitar, y también la junta que se empezó hoy: `anotado.antes` dice cómo estaba, y a eso se puede regresar. `celulares` dice lo mismo de lo que se cambió hoy desde un celular. */
export function loQueNoSeBorra(antes, datos, hoy = null, celulares = {}) {
  const mal = [], son = new Map((datos.acuerdos ?? []).map((a) => [a.id, a])), juntas = new Set((datos.juntas ?? []).map((j) => j.id)), abiertas = new Map((antes.juntas ?? []).filter((j) => j.cerrada === false).map((j) => [j.id, j.fecha])), recien = (a, k) => (a.creado === hoy || a.creado === abiertas.get(a.junta)) && !(a[k] ?? []).length;
  const estaba = [antes.anotado?.dia === hoy ? antes.anotado.antes ?? {} : {}, celulares], era = (k) => estaba.map((l) => l[k]).filter(Boolean), nacioHoy = (k) => era(k).some((x) => !('era' in x));
  for (const a of antes.acuerdos ?? []) { const b = son.get(a.id), suyo = `acuerdos/${a.id}`, regresa = (k) => era(suyo).some((x) => x.era && (b[k] ?? null) === (x.era[k] ?? null)); if (!b && nacioHoy(suyo)) continue; if (!b) { if (a.creado !== abiertas.get(a.junta) || a.cumplido) mal.push(`Se perdió el acuerdo ${a.id}. Un acuerdo se cancela con su motivo; no se borra.`); continue; }
    if (esFecha(a.fecha) && b.fecha !== a.fecha && !recien(a, 'cambios') && !regresa('fecha')) mal.push(`Acuerdo ${a.id}: cambió su fecha original. Una fecha nueva va en «cambios».`); if (a.creado !== b.creado) mal.push(`Acuerdo ${a.id}: cambió el día en que nació.`); if (a.responsable != null && a.responsable !== '' && b.responsable !== a.responsable && !recien(a, 'traspasos') && !regresa('responsable')) mal.push(`Acuerdo ${a.id}: cambió su primer responsable. El nuevo va en «traspasos».`); }
  for (const j of antes.juntas ?? []) if (!juntas.has(j.id) && !nacioHoy(`juntas/${j.id}`)) mal.push(`Se perdió la junta ${j.id}.`);
  return mal;
}
