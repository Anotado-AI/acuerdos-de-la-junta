// Lee las notas de una junta y saca los acuerdos: qué se va a hacer, quién y para cuándo. Son reglas, sin IA y sin dependencias.
//
// El camino es siempre el mismo:
//   1. ARMA     Reconoce la forma (chat, transcripción, tabla, minuta, lista, párrafos, correo) y pasa todo a una lista de piezas.
//               Una pieza es un renglón con su contexto: quién habla, a quién, bajo qué título, qué etiquetas trae.
//   2. DECIDE   En cada pieza busca los núcleos (quién + verbo de hacer) y corta el renglón donde empieza lo de cada quien.
//   3. CONVERSA En un chat o una grabación, lo que contesta el siguiente acepta, cambia la fecha o echa para atrás lo anterior.
//   4. PRESENTA Arma cada propuesta con su cita, de dónde salió cada dato y qué falta preguntar, y tapa lo delicado.
//
// Más vale en blanco que inventado: si hay dos lecturas, el dato se queda vacío y se pregunta.

// == Palabras ==

export const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const conPunto = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
export const enLista = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} ${/^h?i(?!e)/i.test(sinAcentos(v[v.length - 1])) ? 'e' : 'y'} ${v[v.length - 1]}`);
const conjunto = (t) => new Set(t.trim().split(/\s+/));
/** Sin acentos y del mismo largo, para que las posiciones coincidan. */
const llano = (t) => { const s = sinAcentos(t); return s.length === t.length ? s : [...Array(t.length)].map((_, i) => { const x = sinAcentos(t[i]); return x.length === 1 ? x : ' '; }).join(''); };

/** Cómo se le dice a una persona: «Gerardo», «Rosa Elena». Si trae `trato`, ese manda. */
export function trato(persona) {
  if (persona.trato) return persona.trato;
  const p = String(persona.nombre ?? '').trim().split(/\s+/);
  const nombres = p.length >= 4 ? p.slice(0, -2) : p.slice(0, 1);
  while (nombres.length > 1 && /^(de|del|la|las|los|y)$/i.test(nombres[nombres.length - 1])) nombres.pop();
  return nombres.join(' ');
}
/** Un número corto que cambia con el texto. No guarda nada del texto. */
export function huellaDe(texto) { let h = 5381; for (const x of sinAcentos(texto).replace(/\s+/g, ' ').trim()) h = ((h * 33) ^ x.codePointAt(0)) >>> 0; return h.toString(36); }

// == Fechas ==

const aNumero = (f) => Date.UTC(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10)) / 864e5;
const aFecha = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const esFecha = (f) => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && Number.isFinite(aNumero(f)) && aFecha(aNumero(f)) === f;
export const sumaDias = (f, n) => aFecha(aNumero(f) + n);
export const diasEntre = (desde, hasta) => aNumero(hasta) - aNumero(desde);
export const diaSemana = (f) => (aNumero(f) + 4) % 7;  // 0 es domingo
const lunesDelMes = (anio, mes, cual) => { const uno = `${anio}-${mes}-01`; return sumaDias(uno, ((8 - diaSemana(uno)) % 7) + 7 * (cual - 1)); };
/** Los descansos obligatorios en México (artículo 74 de la Ley Federal del Trabajo). Tres se pasan a lunes; el 1 de octubre, cada seis años. */
export const esDescanso = (f) => { const anio = f.slice(0, 4); return ['01-01', '05-01', '09-16', '12-25'].includes(f.slice(5)) || f === lunesDelMes(anio, '02', 1) || f === lunesDelMes(anio, '03', 3) || f === lunesDelMes(anio, '11', 3) || (f.endsWith('-10-01') && +anio >= 2024 && (+anio - 2024) % 6 === 0); };
/** Esa fecha o, si no es hábil, el siguiente día hábil. */
export const diaHabil = (f) => { let x = f; while (diaSemana(x) % 6 === 0 || esDescanso(x)) x = sumaDias(x, 1); return x; };

const MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const SEMANA = 'domingo lunes martes miercoles jueves viernes sabado'.split(' ');
const NUMEROS = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 14 };  // «en quince días» son dos semanas
const DIAS_EN_LETRA = Object.fromEntries('primero dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta'.split(' ').map((x, i) => [x, i + 1]));
const DIA = SEMANA.join('|'), CORTO = `${DIA}|mierc|juev|vier|mtes|dom|lun|mar|mie|jue|vie|sab`;
export const MES = `${MESES.join('|')}|ene|feb|mar|abr|may|jun|jul|ago|sept?|set|oct|nov|dic`;
const LETRA = Object.keys(DIAS_EN_LETRA).slice(9).reverse().join('|'), SEM = 's(?:emana\\b|em\\b\\.?)', VIENE = '(?:que|q) (?:entra|viene|sigue)', OTRA = '(?:proxima|prox\\.?|siguiente|otra)', JUNTA = '(?:junta|reunion|sesion|asamblea)';
const cualDia = (x) => (x.startsWith('mt') ? 2 : SEMANA.findIndex((d) => d.startsWith(x.slice(0, 3))));
export const cualMes = (x) => (x.startsWith('set') ? 9 : MESES.findIndex((m) => m.startsWith(x.slice(0, 3))) + 1);
const cualNumero = (x) => DIAS_EN_LETRA[x] ?? +x.replace(/\D/g, '');
const arma = (a, m, d) => { const f = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return esFecha(f) ? f : null; };

/** «En 5 días», «en dos semanas» y «en 5 días hábiles», que no cuentan fines de semana ni descansos. */
const enTantos = (hoy, n, que, tipo) => { if (!/^(?:habil|labora|de t)/.test(tipo ?? '')) return sumaDias(hoy, que[0] === 's' ? (NUMEROS[n] ?? +n) * 7 : n === '15' ? 14 : NUMEROS[n] ?? +n); let f = hoy; for (let i = DIAS_EN_LETRA[n] ?? NUMEROS[n] ?? +n; i > 0; i -= 1) f = diaHabil(sumaDias(f, 1)); return f; };
const TANTOS = '(\\d{1,2}|una?|dos|tres|cuatro|cinco|seis|siete|ocho|diez|quince)\\s+(dias?|semanas?|sem)\\b(?:\\s+(habil(?:es)?|laborables?|laborales|de trabajo|naturales|corridos)\\b)?';
/** Lo que se puede calcular desde `hoy` con lo que dice la gente. */
function calendarioDe(hoy) {
  const lunes = sumaDias(hoy, 7 - ((diaSemana(hoy) + 6) % 7)), PASADA = { fecha: null, pasada: true };
  const siguiente = (n, desde = hoy) => sumaDias(desde, ((n - diaSemana(desde) + 7) % 7) || 7);
  const delAnio = (d, m, anio = null) => {
    if (anio) { const f = arma(anio.length === 2 ? 2000 + +anio : +anio, m, d); return !f ? null : f < hoy || (anio.length === 2 && diasEntre(hoy, f) > 3660) ? PASADA : f; }  // con el año escrito no se adivina
    const a = +hoy.slice(0, 4), f = arma(a, m, d); return f && f >= hoy ? f : f && diasEntre(f, hoy) < 183 ? PASADA : arma(a + 1, m, d);
  };
  const conDia = (dia, f) => (!f || f === PASADA || !dia || diaSemana(f) === cualDia(dia) ? f : { fecha: null, choca: true });
  // los próximos dos días que llevan ese número: «el 20» es el primero; «el lunes 25», el que caiga en lunes
  const conNumero = (n) => Array.from({ length: 62 }, (_, i) => sumaDias(hoy, i)).filter((f) => +f.slice(8) === n);
  const finDeMes = () => { const [a, m] = hoy.split('-').map(Number); let f = sumaDias(arma(m === 12 ? a + 1 : a, m === 12 ? 1 : m + 1, 1), -1); while (diaSemana(f) % 6 === 0) f = sumaDias(f, -1); return f; };
  return { hoy, lunes, siguiente, delAnio, conDia, conNumero, finDeMes };
}
const NO_ES_DIA = /\b(?:de|folio|turno|cajas?|lote|pedido|orden|factura|clave|num(?:ero)?|no|serie|modelo|medida|tarimas?|remision)\.?\s*$/;
const re = (t) => new RegExp(t, 'gu');
// Cómo se dice y cómo se calcula, de lo más preciso a lo más suelto; lo que ya se leyó no se vuelve a leer.
const FECHAS = [
  [/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (m, c) => c.delAnio(+m[3], +m[2], m[1])],
  [re(`(?:\\b(?:el|este)\\s+)?(?:\\b(${CORTO})\\.?,?\\s+)?\\b(\\d{1,2}(?:ro|ero|o|°)?|primero|${LETRA})(?:\\s+de\\s+|\\s+|[-/])(${MES})\\b(?:(?:,?\\s+(?:del?\\s+(?:ano\\s+)?)?|[-/])(20\\d{2})|[-/](\\d{2}))?`), (m, c) => c.conDia(m[1], c.delAnio(cualNumero(m[2]), cualMes(m[3]), m[4] ?? m[5]))],
  [re(`(?:\\b(?:(?:para|hasta|antes)\\s+)?(?:el|al|del|dia)\\s+|\\bp\\/\\s*)?(?:\\b(${CORTO})\\.?\\s+)(\\d{1,2})\\/(\\d{1,2})(?:\\/(\\d{4}|\\d{2}))?\\b`), (m, c) => c.conDia(m[1], c.delAnio(+m[2], +m[3], m[4]))],
  [/(?:\b(?:(?:para|hasta|antes)\s+)?(?:el|al|del|dia)\s+|\bp\/\s*)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (m, c) => (/^[1-3]$/.test(m[1]) && /^[2-8]$/.test(m[2]) && /^\s+[a-z]/.test(c.despues) ? null : c.delAnio(+m[1], +m[2], m[3]))],      // «el 1/2 pallet» es una medida
  [/\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, (m, c) => c.delAnio(+m[1], +m[2], m[3])],
  // sola, sin «el» ni «para», solo si cierra el renglón o va entre comas, y no es una medida ni un número de algo
  [/(?<![\d/])(\d{1,2})\/(0[1-9]|1[0-2])(?![\d/])/g, (m, c) => (/^\s*(?:$|[.,;:)!?])/.test(c.despues) && !NO_ES_DIA.test(c.antes) ? c.delAnio(+m[1], +m[2]) : null)],
  [re(`(?:\\b(?:el|este)\\s+)?\\b(${CORTO})\\.?\\s+(\\d{1,2}|${LETRA})\\b(?!\\s*(?:[/:%]|hrs|horas|de\\s|[ap]\\.?m|[a-z]{4,}s\\b))`), (m, c) => { const van = c.conNumero(cualNumero(m[2])); return van.length ? van.find((f) => diaSemana(f) === cualDia(m[1])) ?? { fecha: null, choca: true } : null; }],
  [re(`\\b(?:el|al|pal|antes del)\\s+(?:dia\\s+)?(\\d{1,2}|${LETRA})\\b(?!\\s*(?:[/:%]|de\\s|[.,]\\d))`), (m, c) => (/\ben $/.test(c.antes) ? null : /^(?:antes|pal)/.test(m[0]) || /(?:\b(?:para|pa|antes de|hasta|tardar|queda|entrego|entrega|vence|es|sale|llega)|\bp\/)\s*$/.test(c.antes)
    || /^\s*(?:$|[.,;:)!?»]|(?:y|o|u|se|te|lo|la|los|las|le|les|nos|ya|queda|sale|llega|entrega|entrego|manda|mando|a (?:mas|primera|las?)|por(?:que)?|para|en la|esta bien)\b)/.test(c.despues) ? c.conNumero(cualNumero(m[1]))[0] ?? null : null)],
  [re(`\\b(?:de\\s+)?(?:(hoy)|(manana)|(?:(?:el|este|del)\\s+)?(${DIA}))\\s+en\\s+(ocho|quince)\\b`), (m, c) => sumaDias(m[1] ? c.hoy : m[2] ? sumaDias(c.hoy, 1) : c.siguiente(cualDia(m[3])), m[4] === 'ocho' ? 7 : 14)],
  [/\bpasado manana\b/g, (m, c) => sumaDias(c.hoy, 2)],
  [/\bmanana(?! en la)\b/g, (m, c) => (/\b(?:la|esta|cada|una|de la|por la|en la) $/.test(c.antes) ? null : sumaDias(c.hoy, 1))],
  [/\bmanana en la (?:manana|tarde|noche)\b/g, (m, c) => sumaDias(c.hoy, 1)],
  // «hoy platicamos», «hoy no se decidió nada», «la junta de hoy»: cuentan lo de hoy, no lo piden para hoy
  [/\bhoy(?: mismo)?\b/g, (m, c) => (/^\s+(?:(?:no|se|ya|nos|lo|la|le)\s+)*(?:en (?:la|esta) (?:junta|reuni|sesi)|hubo|hay|vimos|dijo|estuvo|est[aá]n?|tiene|trae|van|era|\p{L}+(?:amos|imos|aron|ieron|ó))(?!\p{L})/u.test(c.T.slice(m.index + m[0].length)) || /\bde $/.test(c.antes) ? null : c.hoy)],
  [re(`\\b(?:en|dentro de)\\s+(?:(?:no )?(?:maximo|mas de|menos de)\\s+)?${TANTOS}`), (m, c) => enTantos(c.hoy, m[1], m[2], m[3])],
  [re(`\\b(?:la )?(?:${OTRA} ${JUNTA}|${JUNTA} ${VIENE})\\b`), (m, c) => c.proxima],
  [/\b(?:a |el )?fin(?:es|al)? (?:de|del) mes\b/g, (m, c) => c.finDeMes()],
  [re(`\\bel (${DIA})(?: de)? (?:la )?(?:${OTRA} ${SEM}|${SEM} ${VIENE})`), (m, c) => sumaDias(c.lunes, (cualDia(m[1]) + 6) % 7)],
  [re(`\\b(?:la )?(?:${OTRA} ${SEM}|${SEM} (?:${VIENE}|proxima|siguiente))`), (m, c) => sumaDias(c.lunes, 4)],
  [re(`\\best[ae] (?:misma )?${SEM}`), (m, c) => (diaSemana(c.hoy) % 6 === 0 ? null : sumaDias(c.hoy, 5 - diaSemana(c.hoy)))],
  [re(`\\b(?:(?:el|este|al)\\s+)?(${CORTO})\\.?\\s+sig(?:uiente)?\\b\\.?`), (m, c) => ({ fecha: c.siguiente(cualDia(m[1])), sig: cualDia(m[1]) })],      // «el sábado 23… y el lunes siguiente» se cuenta desde el sábado
  [re(`\\b(?:(?:el|este)\\s+)?(proximo\\s+|prox\\.?\\s+)?(${DIA}|vier|lun|mie|jue|vie|sab)\\b(\\s+${VIENE}|\\s+proximo)?(?! pasado| antepasado| se (?!l))`), (m, c) => {
    if (!/^(?:el|este)\s/.test(m[0]) && !m[1] && !m[3]) return null;
    const f = c.siguiente(cualDia(m[2])); return { fecha: f, otra: m[1] || m[3] ? sumaDias(f, 7) : null }; }],
  // sin artículo: «pal viernes», «p/ viernes», o el día solo al final. «Cada lunes» y «los lunes» no son una fecha
  [re(`(?:\\b(?:para|pal?|antes del?|hasta)\\s+|\\bp\\/\\s*)(?:el\\s+)?(${DIA})\\b(?! pasado)`), (m, c) => c.siguiente(cualDia(m[1]))],
  [re(`\\b(${DIA})\\b(?=\\s*(?:$|[.,;)!?»]|c\\/|(?:con|entonces|mejor|esta bien|porfa|por favor|temprano|sin falta|a primera hora|en la|por la|a mas tardar|a medio ?dia|a las)\\b))`), (m, c) => (/\b(?:los|cada|un|todos|del?|la|junta|pasado|anterior|y)\s*$/.test(c.antes) ? null : c.siguiente(cualDia(m[1])))],
];
// Lo que en unas notas también dice cuándo: de palabra («al rato») o sin un día («a principios de octubre»)
const VAGO_MES = `(?:de |del )?(?:${MESES.join('|')}|mes|ano|trimestre|(?:proximo |otro )?mes(?: ${VIENE})?)`;
/** «Del lunes al viernes», «del 28 de septiembre al 12 de octubre»: un rango no es un día. `hasta` es en qué acaba. */
const UN_DIA = `(?:el )?(?:(?:${CORTO})\\.? )?(?:\\d{1,2}|${DIA})(?: de (?:${MES}))?`;
const RANGO = [re(`\\b(?:del ${UN_DIA} al|de (?:${DIA}) a|entre ${UN_DIA} y) (${UN_DIA})\\b(?!\\s*(?:%|por ciento|mil|pesos|/|:))`), (m, c) => { const x = `el ${m[1].replace('el ', '')}`; return { vaga: true, hasta: hallaFechas(x, x, c.hoy).at(-1)?.fecha }; }];
const FECHAS_DE_NOTAS = [
  [re(`\\b(?:a |para |hasta |de )?(?:los )?(?:principios|inicios|comienzos|mediados|finales|fines|(?:la )?(?:primera|segunda|tercera|ultima|[1-4]a\\.?) (?:semana|quincena)) ${VAGO_MES}\\b`), () => ({ vaga: true })],
  [re(`\\b(?:en|para|hasta|durante) (?:${MESES.join('|')}|el (?:proximo|otro) mes|el mes ${VIENE}|enero)\\b(?! de)`), () => ({ vaga: true })],
  [/\b(?:(?:lo )?antes posible|cuanto antes|a la brevedad(?: posible)?|en estos dias|en un mes|pronto|en cuanto (?:pueda[ns]?|se pueda)|cuando (?:pueda[ns]?|se pueda|haya chance|haya tiempo|tenga[ns]? (?:chance|tiempo)))\b/g, () => ({ vaga: true })],
  [/\b(?:(?:hoy )?(?:ahorita|ahora) mismo|ahorita|al rato|mas (?:al rato|tarde)|en un rato|en la (?:tarde|noche)|por la (?:tarde|noche)|(?:saliendo|acabando|terminando) (?:de )?(?:la |esta )?(?:junta|reunion|llamada)|luego luego)\b/g, (m, c) => ({ fecha: c.hoy, ratito: true })],
  [re(`\\b(?:en un plazo (?:de|maximo de|no mayor (?:a|de))|dentro de los (?:proximos|siguientes)|en los (?:proximos|siguientes)) ${TANTOS}`), (m, c) => enTantos(c.hoy, m[1].replace(/^(?:15|quince)$/, '015'), m[2], m[3])],
  [re(`\\b(vie|vier|lun|mie|mier|jue|juev|sab)\\b\\.?(?=\\s*(?:$|[.,;)]))`), (m, c) => (/\b(?:los|cada|(?<!antes )del?|al)\s*$/.test(c.antes) ? null : c.siguiente(cualDia(m[1])))],
  [re(`(?<=\\p{L} )del (?:dia )?(?:(\\d{1,2})|(${DIA}))\\b(?!\\s*(?:[%/:.]\\d|%|por|de |mil|al ))`), (m, c) => (m[1] ? c.conNumero(+m[1])[0] ?? null : c.siguiente(cualDia(m[2])))],      // «no puede pasar del 22», «la auditoría del 28»: los separa `evento`
  [/\b(?:para|p\/|a|en) la (?:prox\.?|proxima)(?=\s*(?:$|[.,;)]))/g, (m, c) => c.proxima],
  [/(?<=\bvenc\p{L}+ )(\d{1,2})\/(0?[1-9]|1[0-2])(?![\d/])/gu, (m, c) => c.delAnio(+m[1], +m[2])],
  [/^\s*(\d{1,2})\/(0?[1-9]|1[0-2])(?=\s+\p{L})/gu, (m, c) => c.delAnio(+m[1], +m[2])],      // «13/09 Mandar el contrato»
  [re(`^\\s*(?:${MESES.join('|')})\\s*$|\\b(?:antes del|para el|el|este) fin de semana\\b`), () => ({ vaga: true })],
  [/\b(?:para entonces|para es[ea] (?:dia|fecha))\b/g, () => ({ entonces: true })],
];
const TRAE_FECHA = /\d|dia|lun|mar|mie|jue|vie|sab|dom|hoy|manana|sem|mes|junta|reunion|sesion|asamblea|ahor|rato|tarde|noche|posible|cuando|cuanto|brevedad|pronto|prox|treinta|ano|ese|esa|entonces/;

/** Todas las fechas que nombra un texto, en orden: { inicio, fin, fecha, otra, choca, pasada, vaga }. */
function hallaFechas(t, s, hoy, { proxima = null, notas = false } = {}) {
  if (!hoy || !TRAE_FECHA.test(s)) return [];
  const c = { ...calendarioDe(hoy), proxima, T: t }, hay = [];
  for (const [patron, lee] of notas ? [RANGO, ...FECHAS, ...FECHAS_DE_NOTAS] : FECHAS) for (const m of s.matchAll(patron)) {
    const fin = m.index + m[0].length; if (hay.some((h) => m.index < h.fin && fin > h.inicio)) continue;
    c.antes = s.slice(0, m.index); c.despues = s.slice(fin); const r = lee(m, c);
    if (r) hay.push({ inicio: m.index, fin, ...(typeof r === 'string' ? { fecha: r } : r) });
  }
  hay.sort((a, b) => a.inicio - b.inicio);
  if (notas) for (const h of hay) if (h.fecha && new RegExp(`^\\s*(?:y|o|,|al?)\\s*(?:el )?(?:${DIA})\\b`).test(s.slice(h.fin)) && !hay.some((x) => x.inicio > h.fin && x.inicio < h.fin + 6)) { h.fecha = null; h.vaga = true; }  // «el jueves y viernes»
  hay.forEach((h, i) => { const antes = h.sig != null && hay.slice(0, i).findLast((x) => x.fecha); if (antes) h.fecha = c.siguiente(h.sig, antes.fecha); });
  return hay;
}
const PIDE_DIA = /(?:\b(?:para|pal?|a mas tardar|antes del?|hasta)|\bp\/)\s*(?:el |la )?$/, EMPIEZA_PIDIENDO = /^(?:para |pal? |p\/|antes )/;
/** De varias fechas, la que dice «para», «antes de» o «a más tardar». Si no se sabe cuál, ninguna. */
function escogeFecha(buenas, s) {
  const para = buenas.filter((h) => PIDE_DIA.test(s.slice(0, h.inicio)) || EMPIEZA_PIDIENDO.test(s.slice(h.inicio)));
  // «el 15 o el 22», «entre hoy y mañana»: no hay cómo saber cuál
  const enDuda = buenas.some((h, i, l) => { if (!i || h.fecha === l[i - 1].fecha) return false; const en = s.slice(l[i - 1].fin, h.inicio); return /^\s*,?\s*(?:o|u)(?: bien| tal vez| si no)?\s*(?:para\s+)?$/.test(en) || (/^\s*y\s*$/.test(en) && /\bentre\s*$/.test(s.slice(0, l[i - 1].inicio))); });
  const cual = para.length ? para : buenas;
  return enDuda ? null : new Set(cual.map((h) => h.fecha)).size === 1 ? cual[0] : para[0] ?? null;
}
/**
 * La fecha como la dice la gente: «pal viernes», «vie 15 sep», «a más tardar el 8 de enero», «en dos semanas», «para la próxima junta».
 * Devuelve { fecha, dice, otra } o null. Si hay dos fechas y ninguna dice «para», no escoge. `otra` es la segunda lectura de «el próximo viernes».
 * Nunca devuelve una fecha que ya pasó. Si no coinciden el día y el número («el lunes 25» y es martes), regresa fecha: null y `choca: true`.
 */
export function fechaDicha(texto, hoy, { proxima = null } = {}) {
  const t = String(texto ?? '').normalize('NFC'), s = llano(t), hay = hallaFechas(t, s, hoy, { proxima }), buenas = hay.filter((h) => h.fecha && h.fecha >= hoy), choca = hay.find((h) => h.choca);
  const una = escogeFecha(buenas, s); if (una) return { fecha: una.fecha, dice: t.slice(una.inicio, una.fin).trim(), otra: una.otra ?? null };
  return choca && !buenas.length ? { fecha: null, dice: t.slice(choca.inicio, choca.fin).trim(), otra: null, choca: true } : null;
}

// == Verbos ==

// Lo que se encarga en una junta. De cada uno salen sus formas (manda, mandan, mando, mandará, mande, mándale…).
const DE_HACER = `mandar enviar pasar revisar checar cotizar hablar llamar marcar llevar comprar pagar cobrar entregar presentar preparar actualizar conciliar contar avisar confirmar buscar sacar quitar arreglar
  reparar limpiar pintar instalar cambiar cerrar acabar terminar iniciar negociar renegociar visitar platicar juntar armar elaborar redactar firmar autorizar aprobar validar verificar contratar capacitar entrevistar
  publicar subir bajar cargar descargar descontar facturar timbrar cancelar bloquear desbloquear liberar apartar reservar agendar programar reprogramar coordinar organizar apoyar ayudar acompanar investigar averiguar
  solicitar gestionar tramitar renovar registrar documentar capturar anotar apuntar medir pesar soldar montar desmontar colocar acomodar reacomodar ordenar separar etiquetar empacar embarcar surtir reponer reclamar
  contestar responder comunicar notificar compartir imprimir escanear analizar evaluar comparar calcular proponer definir decidir escoger elegir seleccionar asignar hacer poner traer conseguir pedir corregir invitar
  recoger devolver regresar retirar tirar vender ofrecer promover lanzar disenar crear abrir mover trasladar mudar rentar adelantar aplicar ajustar reajustar cuadrar depurar auditar supervisar vigilar monitorear
  reportar resolver atender encargar conectar configurar respaldar migrar probar ensayar repasar estudiar leer escribir completar llenar integrar consolidar desglosar cortar podar regar fumigar lavar barrer engrasar
  afinar calibrar recargar plantear dibujar grabar editar difundir circular copiar borrar guardar prestar reunir convocar citar explicar aclarar demandar suspender reactivar estandarizar inventariar rotular tapar
  sellar resanar impermeabilizar nivelar excavar colar armar desarmar trazar levantar exhibir surtir rellenar volver dejar tomar ver dar destrabar cubrir suplir reemplazar sustituir reubicar reasignar repartir
  distribuir rutear despachar consultar checar tocar meter echar empujar amarrar insistir perseguir interrumpir formalizar escalar turnar canalizar dictaminar inspeccionar muestrear recibir contactar reenviar cuidar mantener sembrar cosechar hornear coser bordar decorar surtir ubicar localizar rescatar recuperar reducir aumentar implementar establecer desarrollar generar difundir emitir atornillar pulir recalcular replantear
  transportar empaquetar forrar vacunar cocinar congelar planchar adornar alquilar ensamblar lijar barnizar tapizar perforar cablear parchar desinstalar recolectar clasificar declarar engargolar certificar legalizar
  recaudar donar rifar inscribir calificar entrenar alimentar abonar desinfectar encuestar promocionar patrocinar transferir despedir invertir exponer depositar financiar trapear encender apagar vaciar convencer presionar mostrar`;
// Lo que cambia de raíz: infinitivo:yo:él:pasado:futuro:participio
const RAROS = `hacer:hag:hac:hic:har:hecho poner:pong:pon:pus:pondr:puesto proponer:propong:propon:propus:propondr:propuesto reponer:repong:repon:repus:repondr:repuesto traer:traig:tra:traj:traer:traido ver:ve:v:v:ver:visto
  dar:d:d:d:dar:dado conseguir:consig:consigu:consigu:: pedir:pid:pid:pid:: medir:mid:mid:mid:: corregir:corrij:corrig:corrig:: elegir:elij:elig:elig:: contar:cuent:cuent::: probar:prueb:prueb::: soldar:sueld:sueld:::
  mostrar:muestr:muestr::: cerrar:cierr:cierr::: descontar:descuent:descuent::: renovar:renuev:renuev::: resolver:resuelv:resuelv:::resuelto devolver:devuelv:devuelv:::devuelto volver:vuelv:vuelv:::vuelto mover:muev:muev:::
  promover:promuev:promuev::: atender:atiend:atiend::: abrir:::::abierto escribir:::::escrito imprimir:::::impreso cubrir:::::cubierto regar:rieg:rieg::: colar:cuel:cuel::: ofrecer:ofrezc:ofrec::: distribuir:distribuy:distribuy:distribuy::
  sustituir:sustituy:sustituy:sustituy:: perseguir:persig:persigu:persigu:: leer:le:le:ley:: tener:teng:tien:tuv:tendr:tenido decir:dig:dic:dij:dir:dicho ir:vay:v:fu:ir:ido transferir:transfier:transfier:transfir:: despedir:despid:despid:despid:: invertir:inviert:inviert:invirt:: exponer:expong:expon:expus:expondr:expuesto encender:enciend:enciend::: convencer:convenz:convenc::: salir:salg:sal::saldr: venir:veng:vien:vin:vendr:`;
const SUELTAS = { doy: 'dar p1', dan: 'dar p6', da: 'dar p3', den: 'dar s6', de: null, dio: 'dar t3', voy: 'ir p1', va: 'ir p3', van: 'ir p6', vamos: 'ir p4', vas: 'ir p2', haz: 'hacer im', pon: 'poner im', propon: 'proponer im', di: null, ten: null,
  hizo: 'hacer t3', ve: 'ver p3', ven: 'ver p6', vemos: 'ver p4', veo: 'ver p1', vio: 'ver t3', vieron: 'ver t6', vi: 'ver t1', vea: 'ver s', vean: 'ver s6', trae: 'traer p3', trajo: 'traer t3', trajeron: 'traer t6', fue: null, dijo: 'decir t3', dijeron: 'decir t6',
  v: null, va_: null, sal: null, son: null, este: null, entre: null, sobre: null, para: null, nota: null, notas: null, cita: null, vino: null, venga: 'venir s', vengan: 'venir s6', vela: null, vale: null, dale: null, dame: null, dime: null, dejame: null, dejen: null, tome: null, une: null, quede: 'quedar s', queden: 'quedar s6' };
const FORMAS = new Map();
(function conjuga() {
  const raros = new Map(RAROS.trim().split(/\s+/).map((x) => { const [inf, ...r] = x.split(':'); return [inf, r]; })), pon = (w, v, f) => { const l = FORMAS.get(w) ?? []; if (!l.some((x) => x.f === f)) FORMAS.set(w, [...l, { v, f }]); };
  for (const inf of new Set([...conjunto(DE_HACER), 'tener', 'decir', 'ir'])) {
    const raiz = inf.slice(0, -2), ar = inf.endsWith('ar'), [yo, el, pas, fut, part] = raros.get(inf) ?? [], Y = yo || raiz, E = el || raiz, P = pas || raiz, F = fut || inf, fuerte = /^(?:hic|pus|propus|repus|expus|traj|tuv|dij)$/.test(P);
    const suave = (r) => (ar ? r.replace(/c$/, 'qu').replace(/g$/, 'gu').replace(/z$/, 'c') : r.replace(/gu$/, 'g').replace(/g$/, inf.endsWith('ger') || inf.endsWith('gir') ? 'j' : 'g')), a = ar ? 'a' : 'e', e = ar ? 'e' : 'a', S = yo && !ar ? Y : suave(E);
    pon(inf, inf, 'inf'); pon(`${yo && !ar ? Y : ar ? E : suave(E)}o`, inf, 'p1'); pon(`${E}${a}s`, inf, 'p2'); pon(`${E}${a}`, inf, 'p3'); pon(`${E}${a}n`, inf, 'p6'); pon(`${raiz}${ar ? 'a' : inf.endsWith('ir') ? 'i' : 'e'}mos`, inf, 'p4');
    pon(`${S}${e}`, inf, 's'); pon(`${S}${e}s`, inf, 's'); pon(`${S}${e}n`, inf, 's6'); pon(`${/^(?:hag|pong|propong|repong|traig|ve|consig|persig|teng|dig|corrij|elij|pid|mid)$/.test(S) ? S : suave(raiz)}${ar ? 'emos' : 'amos'}`, inf, 's4'); for (const [x, f] of [['e', 'f1'], ['as', 'p2'], ['a', 'f3'], ['emos', 'f4'], ['an', 'f6']]) pon(`${F}${x}`, inf, f);
    if (ar) { pon(`${suave(raiz)}e`, inf, 't1'); pon(`${raiz}o`, inf, 't3'); pon(`${raiz}aron`, inf, 't6'); } else { pon(`${P}${fuerte ? 'e' : 'i'}`, inf, 't1'); pon(`${P}${fuerte ? 'o' : 'io'}`, inf, 't3'); pon(`${P}${/[jy]$/.test(P) ? 'eron' : 'ieron'}`, inf, 't6'); }
    pon(`${raiz}${ar ? 'ando' : 'iendo'}`, inf, 'g'); for (const x of ['o', 'a', 'os', 'as']) pon(`${part ? part.slice(0, -1) : `${raiz}${ar ? 'ad' : 'id'}`}${x}`, inf, 'pp');
  }
  for (const [w, x] of Object.entries(SUELTAS)) if (x) FORMAS.set(w, [{ v: x.split(' ')[0], f: x.split(' ')[1] }]); else FORMAS.delete(w);
}());
const NO_SON_VERBO = conjunto(`lugar celular hogar azucar taller mujer primer tercer alquiler chofer lider ayer super cualquier particular auxiliar titular regular familiar escolar dolar collar militar popular similar solar bachiller
  caracter placer poder deber ser estar haber tener querer saber creer parecer pensar esperar seguir vencer llegar entrar empezar faltar quedar nacer trabajar viajar andar venir salir caer costar valer durar existir gustar
  tercer partir tardar cancer poster router server flyer master control exterior interior bar mar par alrededor siquiera ahora hora manera fuera cartera primera tercera podemos podamos compania quiera era pera sera camara para frontera vale vales vela velas`);
// Formas que casi siempre son otra palabra («la visita», «el corte»): solo son verbo si alguien hace la acción
const TAMBIEN_NOMBRE = conjunto(`visita visitas compra compras factura facturas firma firmas carga cargas entrega entregas busca prueba pruebas renta rentas cuenta cuentas marca marcas muestra muestras reporte reportes ajuste ajustes corte cortes
  embarque embarques empaque informe informes cargo cargos pago pagos cobro cobros cambio cambios envio envios pedido pedidos apoyo apoyos reclamo reclamos inicio inicios respaldo registro registros trabajo retiro aviso avisos copia copias
  junta juntas baja bajas llama toma presente presentes orden ordenes separo saldo saldos llamo llamos nivel venta traslado sello sellos turno turnos lance trato resumen programa programas contrato contratos demanda demandas oferta ofertas
  plancha limpia limpias completa completas consulta consultas cierre cierres circular cita citas arreglo arreglos regreso regresos anticipo recargo repaso aclaro monto montos liberado inventario inventarios lista tramite tramites
  presupuesto grabado grabada pase pases paso pasos levante mudanza corto cortos saque alto deje bajo bajos cuadro cuadros lave claves resane suba pagare tope prestamo prestamos escala escalas rebaja saca marco marcos calibre lleno llena reserva reservas
  ensayo ensayos abono abonos rifa rifas deposito depositos cocina cocinas parche parches forro forros adorno adornos cable cables sueldo sueldos sueldas cuento cuentos cierro empujes trae`.replace(' trae', ''));
const PEGADO = /^(.{2,}?)(?:(?:me|te|se|nos)?(?:lo|la|le)s?|me|te|se|nos)$/, IMPERATIVO = { p3: 'im', im: 'im', s: 'im', s6: 'im6' };
/** Las formas de una palabra: [{ v: infinitivo, f: forma, suelto }]. `original` trae los acentos. */
function formasDe(w, original) {
  const acento = /[áéíóú][ns]?$/i.exec(original)?.[0] ?? '';
  let l = FORMAS.get(w);
  if (!l && PEGADO.test(w) && !NO_SON_VERBO.has(w)) {
    const [, b] = w.match(PEGADO), hay = FORMAS.get(b) ?? FORMAS.get(`${b}s`)?.filter((x) => x.f === 'p4') ?? (/[^aeiou][aei]r$/.test(b) && b.length > 4 ? [{ v: b, f: 'inf' }] : []);
    l = hay.flatMap((x) => (x.f === 'inf' || x.f === 'g' ? [{ ...x, pegado: true }] : IMPERATIVO[x.f] ? [{ v: x.v, f: IMPERATIVO[x.f], pegado: true }] : []));
  }
  if (!l && !NO_SON_VERBO.has(w) && w.length > 4) {      // verbos que no están en la lista, por cómo terminan
    if (/[^aeiou][aei]r$/.test(w)) l = [{ v: w, f: 'inf' }];
    else if (/[aei]r(?:a|an|e|emos)$/.test(w) && !NO_SON_VERBO.has(w.replace(/(?:a|an|e|emos)$/, '')) && /(?:rá|rán|ré|remos)$/i.test(original)) l = [{ v: w.replace(/(?:a|an|e|emos)$/, ''), f: { a: 'f3', an: 'f6', e: 'f1', emos: 'f4' }[w.match(/(?:a|an|e|emos)$/)[0]] }];
    else if (/(?:ó|ió)$/i.test(original) || /(?:aron|ieron|ajeron)$/.test(w)) l = [{ v: `${w}?`, f: /n$/.test(w) ? 't6' : 't3' }];
  }
  if (!l?.length) return null;
  if (/ó$/i.test(acento)) return l.filter((x) => x.f === 't3'); if (/^é$/i.test(acento)) return l.filter((x) => /^[tf]1$/.test(x.f)); if (/^á/i.test(acento)) return l.filter((x) => /^f|p2/.test(x.f));
  return l;
}

// == Gente ==

// Un apodo cuenta solo si le queda a una sola persona de la lista. `persona.apodos` agrega los propios.
const APODOS = Object.fromEntries(`alejandro:alex,ale,jano alejandra:ale,alex,jandra alberto:beto,albert alfredo:fredy adriana:adri,adry antonio:tono andrea:andy andres:andy araceli:ara armando:mando beatriz:bety carlos:charly carolina:caro cecilia:ceci
  claudia:clau concepcion:concha,conchita consuelo:chelo cristina:cris daniel:dani daniela:dani eduardo:lalo,edu efrain:efra elizabeth:eli,liz enrique:quique,kike,henry ernesto:neto esperanza:lancha fernando:fer fernanda:fer francisco:paco,pancho,frank
  gabriel:gabo gabriela:gaby,gabi gerardo:gera,jerry gilberto:beto,gil graciela:chela gregorio:goyo guadalupe:lupe,lupita,lupis guillermo:memo gustavo:gus,tavo hector:tito humberto:beto ignacio:nacho isabel:chabela,isa jaime:jimmy javier:javi
  jesus:chuy,chucho jose:pepe,che jorge:coque,george juan:juanito,juancho leonardo:leo leticia:lety lorena:lore lourdes:lulu lucia:lucy luis:lucho,luisito manuel:manolo,manny margarita:mago,magos maria:mary mariana:marian maribel:mari
  martha:marthita mauricio:mau miguel:mike,migue monica:moni norma:normita oscar:osky patricia:paty,pati,patty pedro:perico rafael:rafa,rafita raul:rulo,raulito ricardo:richi,ricky,richard roberto:beto,rober,robert rodolfo:fito,rodo rodrigo:rodri,rorro
  rosa:rosy,rosita rosario:chayo salvador:chava samuel:sam santiago:santi sergio:checo silvia:silvi socorro:coco sofia:sofi susana:susy teresa:tere,teresita valeria:vale veronica:vero vicente:chente victor:vic victoria:vicky yolanda:yoli`
  .trim().split(/\s+/).map((x) => { const [n, a] = x.split(':'); return [n, a.split(',')]; }));
// Nombres comunes en México: sirven para reconocer a quien no está en la lista
const NOMBRES = conjunto(`lili lily lilia chelo chayito brenda fanny denisse yuri yareli rigo beny betty dany gina vane pau majo malu nico seba mati tomi rocky chepe meche licha queta nena tencha ${Object.keys(APODOS).join(' ')} ${Object.values(APODOS).flat().filter((x) => !/^(?:che|ale|mando|caro|vale|gil|leo|tono)$/.test(x)).join(' ')} abel abraham adan adolfo adrian agustin aida alan aldo alejandrina alfonso alicia alma alonso alvaro
  amalia amanda ana anabel anahi angelica aracely ariadna ariel arturo aurora axel barbara benito benjamin berenice bernardo berta blanca brandon brenda bruno camila carla carmen catalina celia cesar cinthia clara cristian cuauhtemoc cynthia damian
  dario david debora delia diana diego domingo dulce edgar edith edmundo elena elias elisa eloisa elsa elvira emilia emiliano emilio emma erick erik erika ernestina esteban estela esther estefania eugenia eugenio eva evelyn fabian fabiola fatima
  federico felipe felix fermin fidel flor fidencio gael genaro georgina gerard gloria gonzalo griselda heriberto hilda homero horacio hortensia hugo ileana imelda ines irene iris irma isaac isabela isaias ismael israel itzel ivan ivonne ivette jacinto
  jacobo jacqueline janet jazmin jesica jessica jimena joaquin joel jonathan josefa josefina josue juana judith julia julian juliana julieta julio karen karina karla katia kevin laura leobardo leonel leonor leopoldo liliana lilia linda lizbeth lorenzo
  lucero luisa magdalena manuela marcela marcelo marco marcos marina mario marisol martin mateo matilde maximiliano mayra melissa mercedes michelle miriam moises nadia nancy natalia nayeli nelly nestor nicolas noe noemi nora norberto octavio ofelia
  olga olivia omar orlando pablo pamela paola patricio paulina paulo perla pilar priscila ramiro ramon raquel rebeca regina renata rene reyna rigoberto rocio rogelio rolando roman romina rosalba rosalia roxana ruben rufino sandra sara saul
  sebastian selene simon sonia tania teodoro tomas ubaldo ulises uriel valentina vanessa violeta virginia viviana wendy wilfrido ximena yadira yahir yasmin yesenia zaira zoila`);
// Nombres que también son palabras: cuentan si van con mayúscula y sigue un verbo, o si traen apellido o título
const AMBIGUOS = conjunto(`norma rosa luz mar sol paz blanca clara linda dolores consuelo socorro pilar mercedes estrella leon santos reyes angel angeles cruz luna marina gloria victoria julio abril flor perla marco marcos rosario
  concha tono caro vale mando leo che gil rico rica alma domingo dulce lucero iris rene lave vera nava reyna sales lima prado campos flores rios montes salas torres valle mora parra rey franco guerrero`);
const TITULO = /^(?:ing|lic|licda|arq|cp|dr|dra|sr|sra|srita|srta|don|dona|profe|prof|profa|profesora?|miss|mister|mtro|mtra|ingenier[oa]|licenciad[oa]|arquitect[oa]|doctora?|maestr[oa]|contadora?|chef|coach|senora?|senorita|padre|capitan)$/;
const PUESTO = conjunto(`pasante becario becaria practicante gerente gerentes jefe jefa jefes director directora directores coordinador coordinadora coordinadores supervisor supervisora supervisores encargado encargada encargados administrador administradora contador contadora abogado abogada
  maestro maestra maestros asistente secretario secretaria recepcionista vendedor vendedora vendedores chofer choferes almacenista residente practicante becario becaria equipo cuadrilla comite turno sucursal sucursales tesorero tesorera
  presidente presidenta vocal vocales enfermera enfermero cocinero cocinera mesero meseros auxiliar analista analistas comprador compradora disenador disenadora capturista cajera cajero cajeras veterinario veterinaria tecnico dueno
  instructor instructora entrenador entrenadora docente docentes profesores alumnos voluntarios voluntarias vigilante velador intendente montacarguista operador operadores mensajero facturista area areas departamento planta tienda tiendas patron socio socios comision mesa consejo patronato ingeniero doctora doctor`);
const AREA = conjunto(`compras ventas finanzas sistemas rh rrhh mantenimiento almacen cobranza credito operaciones taller trafico calidad contabilidad marketing mercadotecnia logistica produccion direccion juridico legal tesoreria administracion
  facturacion recepcion cocina bodega embarques diseno ingenieria seguridad servicio comercial planeacion proyectos nomina nominas vigilancia limpieza laboratorio enfermeria coordinacion gerencia ti`);
// Los de fuera hacen cosas, pero no se llevan acuerdos: «el proveedor entrega el lunes» es un aviso
const DE_FUERA = conjunto(`cliente clientes proveedor proveedores banco bancos aseguradora gobierno sat imss infonavit cfe competencia molino fabricante paqueteria fletera transportista constructora notario notaria casero arrendador hospital
  municipio ayuntamiento secretaria-de tecnico instalador auditor auditores inspector senor senora gente dueno mama mamas papa papas`);
const NO_ES_NOMBRE = conjunto(`el la los las un una de del al y e o que se si no ya lo le les me te nos su sus por para con sin en a hoy manana ayer todo todos junta acuerdo acuerdos nota notas minuta tema temas pendiente pendientes fecha iva isr sat gps erp crm fyi ojo asap ps pd
  pdf kpi rfc cdmx qro gdl mty slp eua usa excel word whatsapp zoom teams nom iso ok va pero cuando como donde quien cual este esta esto ese esa eso tambien ademas luego despues entonces mientras falta faltan hay cada otra otro solo solamente`);

/** Cómo suena una palabra: «Paty» y «Pati», «Jera» y «Gera» son la misma. */
const SONIDOS = new Map();
function suena(w) {
  let x = SONIDOS.get(w); if (x != null) return x;
  x = w.replace(/ph/g, 'f').replace(/ch/g, 'C').replace(/h/g, '').replace(/ll/g, 'y').replace(/v/g, 'b').replace(/z/g, 's').replace(/c(?=[ei])/g, 's').replace(/qu(?=[ei])/g, 'k').replace(/[cq]/g, 'k').replace(/g(?=[ei])/g, 'j').replace(/y$/, 'i').replace(/(.)\1/g, '$1');
  SONIDOS.set(w, x); return x;
}
/** Parte un texto en palabras y signos, con su lugar. Las abreviaturas («q», «p/», «tmb») quedan como la palabra que son. */
const CORTAS = { q: 'que', k: 'que', ke: 'que', qe: 'que', d: 'de', x: 'por', xq: 'porque', pq: 'porque', porq: 'porque', 'p/': 'para', 'c/': 'con', 's/': 'sin', pa: 'para', pal: 'para', tmb: 'tambien', tb: 'tambien', ay: 'hay', aki: 'aqui', bn: 'bien', msj: 'mensaje', porfa: 'favor', xfa: 'favor' };
function fichas(t, s) {
  return [...s.matchAll(/[cps]\/(?=\s|\p{L})|(?:\p{L}\.){2,}|[\p{L}\d]+|[^\s*_`]/gu)].map((m) => { const o = t.slice(m.index, m.index + m[0].length), w = m[0].replace(/(?<=\p{L})\./gu, ''); return { w: CORTAS[w] ?? w, o, ini: m.index, fin: m.index + m[0].length, letra: /[\p{L}\d]/u.test(m[0]) }; });
}

/** Las personas de la lista y las que las notas van nombrando (asistentes, quien habla, columna de responsable). */
function directorio(personas) {
  const indice = new Map(), mete = (clave, x) => { const k = suena(clave); indice.set(k, [...(indice.get(k) ?? []), x]); }, porId = new Map(personas.map((p) => [p.id, p]));
  for (const p of personas) {
    const todos = sinAcentos(p.nombre).split(/\s+/).filter(Boolean), propios = sinAcentos(trato(p)).split(/\s+/).filter(Boolean), dados = todos.length >= 4 ? todos.slice(0, -2) : todos.slice(0, 1), apellidos = todos.slice(dados.length);
    const nombres = new Set([...propios, ...dados].filter((x) => x.length > 2 && !/^(?:del?|las?|los)$/.test(x))), motes = new Set([...(p.apodos ?? []).map(sinAcentos), ...[...nombres].slice(0, 1).flatMap((n) => APODOS[n] ?? [])]);
    for (const n of nombres) { mete(n, { id: p.id, que: 'nombre' }); for (let i = 4; i < n.length; i += 1) motes.add(n.slice(0, i)); }
    for (const m of motes) if (!nombres.has(m) && !/^(?:este|esta|sale|sala|toma|pasa|cons|cont|marc|rica|para|pero|como|hech|esto|carl|jose|juan|luci)$/.test(m)) mete(m, { id: p.id, que: 'mote' });
    apellidos.forEach((a, i) => { if (a.length > 2) mete(a, { id: p.id, que: i ? 'segundo' : 'apellido' }); });
    for (const x of new Set([todos.map((y) => y[0]).join(''), `${todos[0][0]}${apellidos[0]?.[0] ?? ''}`])) indice.set(`=${x}`, [...(indice.get(`=${x}`) ?? []), { id: p.id, que: 'iniciales' }]);
  }
  const nuevos = new Map(), ajenos = new Set();  // los que no están en la lista, y a quién se le parecen por el nombre de pila
  const dir = {
    porId, trato: (id) => trato(porId.get(id)),
    /** La persona de la lista que empieza en la ficha `i`: { ids, fin } con cuántas fichas abarca. */
    conocido(F, i, suelto = false) {
      let j = i; const titulado = TITULO.test(F[i].w) && !!F[i + 1]; if (titulado) { j += 1; if (F[j]?.w === '.') j += 1; if (TITULO.test(F[j]?.w ?? '')) { j += 1; if (F[j]?.w === '.') j += 1; } }
      const f = F[j]; if (!f?.letra) return null;
      const siglas = /^[A-ZÑ]{3,5}$/.test(f.o) || suelto || (/^[A-ZÑ]{2}$/.test(f.o) && !NO_ES_NOMBRE.has(f.w) && !AREA.has(f.w) && (nuevos.has(suena(f.w)) || formasDe(F[j + 1]?.w ?? '', F[j + 1]?.o ?? '')?.some((x) => /^[pf]3$/.test(x.f)))) ? indice.get(`=${f.w}`) : null; if (siglas?.length && (siglas.length === 1 || /^[A-ZÑ]+$/.test(f.o)) && f.w.length > 1) return { ids: siglas.map((x) => x.id), fin: j + 1 };
      let hay = indice.get(suena(f.w)); if (!hay || (f.w.length < 3)) return null;
      const grande = /\p{Lu}/u.test(f.o[0]); let ids = new Set(hay.map((x) => x.id)), k = j + 1, firme = titulado;
      for (;;) {      // «Rosa Elena Macías», «Norma C.»
        const n = F[k]; if (!n?.letra || n.ini - F[k - 1].fin > 1) break;
        const mas = (indice.get(suena(n.w)) ?? []).filter((x) => ids.has(x.id) && x.que !== 'mote'), ini = n.o.length === 1 && /\p{Lu}/u.test(n.o) ? [...ids].filter((id) => sinAcentos(porId.get(id).nombre).split(/\s+/).slice(1).some((x) => x[0] === n.w)) : [];
        if (mas.length) ids = new Set(mas.map((x) => x.id)); else if (ini.length) { ids = new Set(ini); if (F[k + 1]?.w === '.') k += 1; } else break;
        k += 1; firme = true;
      }
      // «Daniela Ocampo» no es Daniela Orozco: es alguien que no está en la lista
      if ([...ids].every((id) => /\s/.test(porId.get(id).nombre.trim()))) {
        const suyos = (x) => indice.get(suena(F[x]?.w ?? '')) ?? [], otro = (x) => {
          const n = F[x], z = F[x + 1]; if (!n?.letra || n.ini - F[x - 1].fin !== 1 || /\d/.test(n.w) || NO_ES_APELLIDO.test(n.w) || TRAE_DIA.test(n.w) || [NO_ES_NOMBRE, AREA, PUESTO, DE_FUERA, ADVERBIO].some((l) => l.has(n.w)) || suyos(x).some((y) => y.que === 'nombre' || ids.has(y.id))) return false;
          if (n.o.length < 3) return /^\p{Lu}$/u.test(n.o) && z?.w === '.'; if (/^\p{Lu}\p{Ll}/u.test(n.o)) return !formasDe(n.w, n.o) || HACE(z); return !formasDe(n.w, n.o) && (suelto || (/^\p{Lu}/u.test(n.o) ? z?.w === ':' : !grande && HACE(z) && !CLITICO.has(z.w)));
        };
        let x = k; while (x < k + 3 && otro(x)) x += F[x].o.length === 1 ? 2 : 1;
        if (x > k) { const suyo = F[x]?.ini - F[x - 1].fin === 1 ? [...ids].filter((id) => suyos(x).some((y) => y.id === id && /apellido|segundo/.test(y.que))) : []; if (suyo.length !== 1) return { ids: [], casi: [...ids], fin: x }; ids = new Set(suyo); k = x + 1; firme = true; }
        else if (!firme && [...ids].some((id) => ajenos.has(id))) return { ids: [...ids, null], fin: k };  // en estas notas hay otra Daniela
      }
      // «Dra. Solís» no es Óscar Medrano Solís: ni por el título ni por el segundo apellido
      const tit = titulado ? F[i].w : '', segundos = [...ids].filter((id) => !hay.some((x) => x.id === id && x.que !== 'segundo')); if (k === j + 1 && segundos.length) segundos.forEach((id) => ids.delete(id));
      if (/^(?:dra|sra|srita|srta|dona|mtra|miss|senora|senorita|(?:\p{L}{4,}a))$/u.test(tit)) ids = new Set([...ids].filter((id) => !/[o]$/.test(sinAcentos(trato(porId.get(id))).split(/\s+/)[0]))); if (!ids.size) return null;
      if (!firme) {
        const nombre = hay.filter((x) => x.que === 'nombre'), mote = hay.filter((x) => x.que === 'mote'), apellido = hay.filter((x) => x.que === 'apellido'); hay = nombre.length ? nombre : mote.length ? mote : apellido.length ? apellido : hay; ids = new Set(hay.map((x) => x.id));
        const antes = F[j - 1], despues = F[k], abre = !antes || /[.!?:;•(]/.test(antes.w), deLugar = /^(?:san|santa|santo|plaza|calle|avenida|av|colonia|col|hotel|rancho|muebles|abarrotes|refacciones|grupo|distribuidora|transportes)$/.test(antes?.w ?? ''), aElla = /^(?:a|en)$/.test(antes?.w) && (ES_ENCARGO.test(F[j - 2]?.w) || /le$/.test(F[j - 2]?.w) || F[j - 3]?.w === 'le');  // «se encargó a Flor», «pedirle a Flor»
       
        if (deLugar || (antes?.letra && grande && /^\p{Lu}\p{Ll}/u.test(antes.o) && !abre && F[j - 2] && !/[.!?:;•(,\n]/.test(F[j - 2].w) && !NO_ES_NOMBRE.has(antes.w) && !formasDe(antes.w, antes.o))) return null;  // «Hotel Daniela», «Muebles Lucía»
        if (!nombre.length && !mote.length && !grande) return null;
        const sigue = despues && (/^(?:me|te|se|le|les|lo|la|los|las|nos|tu|va|van|tiene|ya)$/.test(despues.w) || (formasDe(despues.w, despues.o) && !/^(?:de|para)$/.test(despues.w)) || (despues.w === 'cuando' && /^pued/.test(F[k + 1]?.w ?? '')));
        if (AMBIGUOS.has(f.w) && !suelto && !(f.w === 'tono' && /ñ/.test(f.o)) && !(grande ? (aElla || !/^(?:de|en|desde|hasta|a|mes|contra|por|para)$/.test(antes?.w ?? '')) && (sigue || (despues?.w === ',' && !!formasDe(F[k + 1]?.w ?? '', F[k + 1]?.o ?? '')) || (!abre && !(MESES.includes(f.w)))) && !/^(?:del?|oficial|nuevas?)$/.test(despues?.w ?? '') || (abre && despues?.w === ',' && /^(?:el|la|los|las|por|me|te|que|tu|ya|cuando|como|necesito|quiero)$/.test(F[k + 1]?.w ?? '')) : sigue && (abre || F[j - 1]?.w === ','))) return null;
      }
      return { ids: [...ids], fin: k };
    },
    /** Apunta a alguien que las notas nombran, para reconocer después «Karina» o «MR» aunque no estén en la lista. */
    apunta(nombre) {
      const limpio = nombre.replace(/[*_`~]/g, '').replace(/^\s*(?:el|la|los|las)\s+/i, '').trim(), claves = sinAcentos(limpio).match(/[\p{L}\d]+/gu) ?? []; if (!claves.length || claves.length > 5) return;
      for (const c of claves) if (c.length > 1 && !TITULO.test(c) && !NO_ES_NOMBRE.has(c) && !PUESTO.has(c) && !AREA.has(c) && !nuevos.has(suena(c))) nuevos.set(suena(c), limpio);
    },
    esNuevo: (w) => nuevos.has(suena(w)),
    /** Antes de leer, apunta a los de otro apellido: «Daniela» a secas puede ser cualquiera de las dos. */
    busca(t) { const F = fichas(t, llano(t)); for (let i = 0; i < F.length; i += 1) { const c = F[i].letra && dir.conocido(F, i); if (c?.casi) { c.casi.forEach((id) => ajenos.add(id)); dir.apunta(t.slice(F[i].ini, F[c.fin - 1].fin)); } } },
    /** «Memo» es Memo Tinajero si las notas dijeron su apellido. */
    entero: (n) => { const w = sinAcentos(n), x = /\s/.test(w) ? null : nuevos.get(suena(w)); return x && sinAcentos(x).startsWith(`${w} `) ? x : n; },
    iniciales: (x, id) => indice.set(`=${x.toLowerCase()}`, [{ id, que: 'iniciales' }]),
  };
  return dir;
}

const NO_ES_APELLIDO = /^(?:urgente|list[oa]|hech[oa]|aprox|enviado|entregad[oa]|terminad[oa]|punto|accion|asunto|\w+mente)$/, HACE = (x) => !!x && (/^(?:va|van|tiene|debe|debera|queda|quedo|se|le|les|lo|ya)$/.test(x.w) || !!formasDe(x.w, x.o)?.some((y) => /^[pft]3$/.test(y.f)));
const PRONOMBRE = { yo: 'yo', usted: 'tu', ustedes: 'uds', nosotros: 'nos', nosotras: 'nos', ella: 'el', alguien: 'alguien', nadie: 'nadie', ellos: 'uds', ellas: 'uds' };
/** Quién aparece en un texto: gente de la lista o nueva, puestos, áreas, grupos y pronombres. Va de la ficha `i` a la `f`. */
function menciones(F, dir, { suelto = false, chico = false } = {}) {
  const M = [], verbo = (x) => !!x && (/^(?:va|van|tiene|tienen|debe|deben|debera|quedo|queda|se|le|les|me|nos|lo|ya|tambien)$/.test(x.w) || (!NO_ES_NOMBRE.has(x.w) && !!formasDe(x.w, x.o)?.some((y) => /^(?:p3|p6|f3|f6|t3|t6|s|s6)$/.test(y.f)))), grande = (x) => !!x?.letra && /^\p{Lu}/u.test(x.o);
  const sigueNombre = (k) => { let j = k; while (F[j] && grande(F[j]) && F[j].ini - F[j - 1].fin === 1 && !NO_ES_NOMBRE.has(F[j].w) && j < k + 3) j += 1; return j; };
  const deQue = (k) => { if (/^(?:directiv|tecnic|organizador|ejecutiv|escolar|general|operativ|administrativ)[oa]?$/.test(F[k]?.w ?? '')) k += 1; if (!/^del?$/.test(F[k]?.w ?? '')) return k; let j = k + 1; if (/^(?:la|los|las|el)$/.test(F[j]?.w ?? '')) j += 1; if (TITULO.test(F[j]?.w ?? '') && F[j + 1]?.w === '.') return sigueNombre(j + 3); return F[j]?.letra && !verbo(F[j]) && !TRAE_DIA.test(F[j].w) ? j + 1 : k; };
  const otro = (i) => {
    const art = /^(?:el|la|los|las|un|una|cada|todos|todas|todo|nuestr[oa]|mis?|tus?|sus?)$/.test(F[i].w) && F[i + 1]?.letra; let j = i + (art ? 1 : 0); const plural = /^(?:los|las|cada|todos|todas|todo)$/.test(F[i].w); if (/^tod/.test(F[i].w) && /^(?:los|las|el|la)$/.test(F[j]?.w ?? '')) j += 1;
    const f = F[j]; if (!f?.letra) return null;
    if (PRONOMBRE[F[i].w]) return { tipo: 'pron', pron: PRONOMBRE[F[i].w], fin: i + 1 };
    if (F[i].w === 'el' && (/é/i.test(F[i].o) || (/^(?:me|te|se|le|les|lo|la|los|las|nos)$/.test(F[i + 1]?.w ?? '') && verbo(F[i + 2])))) return { tipo: 'pron', pron: 'el', fin: i + 1 };
    if (F[i].w === 'tu' && (/ú/i.test(F[i].o) || F[i + 1]?.w === ',' || /^(?:me|te|se|le|les|lo|la|los|las|nos|que)$/.test(F[i + 1]?.w ?? '') || formasDe(F[i + 1]?.w ?? '', F[i + 1]?.o ?? '')?.some((x) => x.f === 'p2'))) return { tipo: 'pron', pron: 'tu', fin: i + 1 };
    if (/^(?:quien|quienes)$/.test(F[i].w)) return { tipo: 'pron', pron: 'quien', fin: i + 1 };
    if (F[i].w === 'cada' && /^(?:quien|uno|una|cual|persona)$/.test(f.w)) return { tipo: 'grupo', fin: j + 1 };
    if (TITULO.test(f.w)) {
      let k = j + 1; if (F[k]?.w === '.') k += 1; if (TITULO.test(F[k]?.w ?? '')) { k += 1; if (F[k]?.w === '.') k += 1; }
      if (F[k]?.letra && !NO_ES_NOMBRE.has(F[k].w) && (grande(F[k]) || dir.esNuevo(F[k].w) || (/^(?:don|dona|miss|profe|inge?|lic|chef)$/.test(f.w) && F[k].w.length > 2 && !verbo(F[k])))) return { tipo: /^senora?$/.test(f.w) && !grande(F[k]) ? 'fuera' : 'nuevo', desde: j, fin: Math.max(k + 1, sigueNombre(k + 1)) };
    }
    if (/^(?:mama|mami|papa|papi|tia|tio|abuel[ao]|herman[ao]|hij[ao]|espos[ao])$/.test(f.w) && F[j + 1]?.w === 'de' && grande(F[j + 2])) return { tipo: 'nuevo', desde: j, fin: j + 3 };
    if (DE_FUERA.has(f.w) && (art || grande(f)) && !(PUESTO.has(f.w) && plural)) return { tipo: 'fuera', fin: deQue(j + 1) };
    if (art && TITULO.test(f.w) && verbo(F[j + 1])) return { tipo: plural ? 'grupo' : 'puesto', fin: j + 1 };
    if (PUESTO.has(f.w) && (art || (suelto && j === i) || (grande(f) && verbo(F[j + 1])))) { const k = deQue(j + 1); return { tipo: plural || /(?:s|equipo|cuadrilla|comite|comision|mesa|consejo|patronato|turno|sucursal|area|departamento|planta|tienda)$/.test(f.w) ? 'grupo' : 'puesto', fin: grande(F[k]) && F[k].ini - F[k - 1].fin === 1 ? sigueNombre(k) : k }; }
    if (/^tod[oa]s$/.test(F[i].w) && /^(?:los|las)$/.test(F[i + 1]?.w ?? '') && verbo(F[i + 3])) return { tipo: 'grupo', fin: i + 3 };
    if (/^todos$/.test(F[i].w) && (!art || /^(?:me|le|nos|se|van|tienen|deben|a)$/.test(f.w) || verbo(f)) && !/^(?:los|las)$/.test(f.w)) return { tipo: 'grupo', fin: i + 1 };
    if (art && F[i].w !== 'la') return null;
    const x = F[i], abre = !F[i - 1] || /[.!?:;•(>-]/.test(F[i - 1].w), pegadoAOtro = !abre && grande(F[i - 1]) && !TITULO.test(F[i - 1].w) && !NO_ES_NOMBRE.has(F[i - 1].w) && x.ini - F[i - 1].fin === 1;
    if (AREA.has(x.w) && (suelto || (grande(x) && /^(?:la|el|al)$/.test(F[i - 1]?.w ?? '') && F[i + 1]?.w === 'a') || ((grande(x) || chico) && verbo(F[i + 1])))) return { tipo: 'area', fin: i + 1 };
    if (NO_ES_NOMBRE.has(x.w) || pegadoAOtro) return null;
    if (/^[A-ZÑ]{2,3}$/.test(x.o) && (dir.esNuevo(x.w) || verbo(F[i + 1]))) return { tipo: 'nuevo', fin: i + 1 };
    if (x.w === 'tono' && /ñ/i.test(x.o) && (abre || verbo(F[i + 1]) || grande(x))) return { tipo: 'nuevo', fin: i + 1 };
    const seguro = !AMBIGUOS.has(x.w) || verbo(F[i + 1]) || (!abre && grande(x)) || (suelto && grande(x) && !F[i + 1]?.letra);
    if (dir.esNuevo(x.w) && (grande(x) || chico || verbo(F[i + 1])) && seguro) return { tipo: 'nuevo', fin: sigueNombre(i + 1) };
    if (NOMBRES.has(x.w) && seguro && (grande(x) || (chico && (verbo(F[i + 1]) || suelto || (!F[i - 1] && !AMBIGUOS.has(x.w)))))) return { tipo: 'nuevo', fin: sigueNombre(i + 1) };
    const parece = grande(x) && x.w.length > 2 && /\p{Ll}/u.test(x.o) && !DE_FUERA.has(x.w), sola = { tipo: 'nuevo', fin: i + 1 };
    // una palabra con mayúscula a media frase, seguida de lo que hace: «que Zulema mande»
    if (!abre && parece && !formasDe(x.w, x.o) && !MESES.includes(x.w) && !SEMANA.includes(x.w) && /^(?:que|y|,|lo|la|ve)$/.test(F[i - 1].w) && verbo(F[i + 1])) return sola;
    // «Zulema entrega las llaves»: quien hace algo es alguien, aunque no conozca su nombre
    if (abre && parece && !AREA.has(x.w) && !PUESTO.has(x.w) && !formasDe(x.w, x.o) && !/s$/.test(x.w) && formasDe(F[i + 1]?.w ?? '', F[i + 1]?.o ?? '')?.some((y) => /^(?:p3|f3)$/.test(y.f) && !/^(?:traer|tener|llevar|dar|dejar|subir|bajar|cerrar|abrir|cubrir|tomar|ver)$/.test(y.v)) && /^(?:el|la|los|las|un|una|al|su|sus|\d+)$/.test(F[i + 2]?.w ?? '')) return sola;
    // «la trae Polo hoy»
    if (!abre && parece && !AREA.has(x.w) && /^(?:lo|la|los|las)$/.test(F[i - 2]?.w ?? '') && verbo(F[i - 1]) && /^\p{Ll}/u.test(F[i - 1].o) && (!F[i + 1]?.letra || TRAE_DIA.test(F[i + 1].w) || /^(?:el|y|para|antes|pero)$/.test(F[i + 1].w))) return sola;
    return null;
  };
  for (let i = 0; i < F.length; i += 1) {
    if (!F[i].letra) continue;
    const art = /^(?:el|la)$/.test(F[i].w) && (TITULO.test(F[i + 1]?.w ?? '') || (grande(F[i + 1]) && NOMBRES.has(F[i + 1].w) && !AMBIGUOS.has(F[i + 1].w))), c = dir.conocido(F, art ? i + 1 : i, suelto), apodo = !c && /^(?:el|la)$/.test(F[i].w) && grande(F[i + 1]) && NOMBRES.has(F[i + 1].w) && !AMBIGUOS.has(F[i + 1].w) ? otro(i + 1) : null, m = c ? { tipo: c.casi ? 'nuevo' : 'lista', ids: c.ids, casi: c.casi, fin: c.fin, desde: art ? i + 1 : i } : apodo ? { desde: i + 1, ...apodo } : otro(i);  // «el Tavo»
    if (!m) continue;
    const antes = F[i - 1]?.w ?? '', de = m.desde ?? i;
    M.push({ ...m, i, f: m.fin, ini: F[de].ini, fin: F[m.fin - 1].fin, de_paso: /^(?:con|a|al|de|del|por|para|sin|entre|contra|segun)$/.test(antes) });
    i = m.fin - 1;
  }
  for (const m of M) if (F[m.i - 1]?.w === 'entre' && /^[ye]$/.test(F[m.f]?.w) && M.some((x) => x.i === m.f + 1) && (/^(?:[^\p{L}\d]|que|y|pero|entonces|quedan?)$/u.test(F[m.i - 2]?.w ?? '.') || /^l[oa]s? .*(?<!io)n$/.test(`${F[m.i - 3]?.w} ${F[m.i - 2].w}`))) m.de_paso = false;
  return M;
}
const TRAE_DIA = new RegExp(`^(?:${CORTO}|${MES}|hoy|manana|semana|mes|junta|cada|proxim[oa])$`);

// == Lo delicado ==

/** Junta patrones en uno. «…» es una palabra cualquiera que no sea un verbo de trabajo (ver conGente). */
const r = String.raw, algunaDe = (...l) => new RegExp(`(?<![a-z\\d])(${l.join('|')})`.replaceAll('…', '[^\\s,.;:()¿?!]+ '), 'u');
const DE_AQUI = r`de(l comite| (aqui|nosotr[oa]s|(est[ea]|la) (sala|junta|mesa|reunion|oficina|chat|grupo)))\b(?! (hasta|sin|antes))`;
/** Alguien pide que no se comente. */
const AVISO = algunaDe(
  r`confiden[ct]ial(es|mente|ly)?\b|entre nos\b|(?<=^|[,.;:(¡!–—-]\s*)entre nosotr[oa]s\b(?=\s*($|[,.;:)!–—-]))|(aqui|qued\w+|es|solo|secreto) (aqui )?entre nosotr[oa]s\b`,
  r`no ((hay que|vayan? a|deben?|debemos|pueden?|ya|se|me|les?|nos|l[oa]s?) )*(comentar\w*|comente(n|s|mos)?|l[oa]s? (mencion|divulg|platiq|circul|cuent|difund|compart|dig)u?(en?|as?|an|amos)|(mencion|divulg|platic|circul|cont|difund|compart|dec)[aei]r((les?|se)?l[oa]s?|(les?)? (esto|eso|nada|todavia|aun|a?fuera|(a|con) nadie)|(?=\W*$)))`,
  r`no se (comenta|platica|divulga)\b|no (dig(an?|as|amos)|decir) (nada|todavia|aun)\b|no les? (vayan? a )?(dig(an?|as|amos)|avis(en?|es|emos)|cuent(en?|es)|decir|avisar) ((?!.*\b(clientes?|proveedor(es)?)\b)al? |todavia|aun|hasta|nada)|no (\S+ ){0,3}se filtr\w+|nadie (lo )?(comente|diga|platique|mencione|cuente)\b|ni una palabra\b|no (\S+ )?llegue a oidos\b|no es (publico|oficial)\b`,
  r`(no|nadie|sin que) ((l[oa]|se|nadie) )*(sepan?|enteren?|vaya a saber)\b|nadie (mas )?lo sabe\b|(todavia|aun) no (l[oa]s? saben?|saben? (que|de|nada))\b|no se (ha anunciado|anuncia)\b|(solo|nomas|nada mas) l[oa] s[aeu][bp]\w+|s[aeu]p?[bp]\w+ (solo|nomas|nada mas) (nosotr|tu y yo|ustedes|el comite)`,
  r`(\b(esto|eso|que|asunto|informacion) ((esto|eso|ya) )*|(?<=\blo del? [^.,;]{2,50} ))no ((debe|puede) )?sal(ga|e|ir) ${DE_AQUI}|no sal(ga|e|ir) de est[ea] (sala|junta|mesa)|nada de (esto|eso) (puede )?sal(ga|e|ir) ${DE_AQUI}`,
  r`de aqui no sal(e|ga)\b|(qued[ae]n? en esta (sala|mesa|junta)|(esto|eso) (se )?qued[ae]n? aqui( entre nosotr[oa]s)?)\b|solo (para|entre) (nosotr[oa]s|(el |la )?(comite|direccion))\b|no (se )?habl\w+ (de (esto|eso)|con nadie)\b|de (esto|eso) no se habl\w+`,
  r`(fuera de|no ((va|vaya|salga|aparezca|es|poner\w*|pongan?|incluir\w*|anotar\w*|anoten?|esto|eso) )*(en|para)) (la |el )?(minuta|acta)\b`,
  r`(temas?|asuntos?|puntos?|informacion|esto|eso)( es| son)?( muy)? ((reservad|privad|delicad|secret)[oa]|sensible)s?\b|(?<=(^|\()\W*)(reservad|privad)[oa]s?\W*($|[:)])|en (privado|secreto)\b|(con|pid\w+|guard\w+) (\S+ )?(discrecion|confidencialidad|silencio|reserva (sobre|(de|con) (lo|est[eo]|el tema)))\b|(manej|trat|llev)\w+ (…){0,2}con (…)?reserva\b`,
  r`off the record\b|between (us|you and me)\b|(do not|don.?t|not to) (share|mention|repeat|discuss|tell) ((with )?any\w+|this|it|that)\b|keep (this|it) (between|quiet|private|secret)\b|not (for|in) the minutes\b`);
const RELLENO = conjunto('esto este esta siguiente anterior favor todavia tema temas asunto asuntos punto puntos minuta nadie queda nota aviso solo para todo please this');
/** Puro aviso: habla de lo que tiene junto. APUNTA: dice «esto», que es lo de antes. */
const soloAviso = (x) => { const s = x.replace(/^.{0,60}: +(?=\S)/, ''); return AVISO.test(s) && !s.replace(new RegExp(AVISO, 'gu'), ' ').match(/[a-z]{4,}/g)?.some((w) => !RELLENO.has(w)); }, APUNTA = /^\W*(?:\S+ ){0,2}(?:esto|eso|lo anterior|this|that)\b[^:]*$/;

// La situación de alguien: qué gana, si se va, cómo está, cómo se porta. Se busca frase por frase, con la gente vuelta signo: @ una persona, # un grupo,
// & un nombre que no conozco, ~ alguien de fuera, ! antes de un verbo de trabajo. Así «liquidar a @» no es «liquidar a &».
const DE_COSA = r`(?! (del?|en|al?) (l[oa]s? |el )?(&|~|(?!sueldo|salari|product|puntual|${MES}|cuanto)[a-z]{3}))`, DINERO = r`(\$ \d|[\d.,]+ (%|mil|pesos|por ciento)|(\d+|un|dos|tres|cuatro|seis) mes(es)?|dias por ano)`;
const MALTRATA = r`!?(molest|incomod|grit|humill|persig|manose|tratan? (…)?mal\b)`, FAMILIA = r`(?:hij[oa]s?|espos[oa]|mama|papa|madre|padre|herman[oa]|bebe|marido|mujer)`, DE_CASA = algunaDe(r`(ir|voy|va|fue|cita) (al?|con) (el |la |su |mi )?(doctora?|medic[oa]|dentista|pediatra|\w+olog[oa])\b`, r`(lo|tema|asunto|problemas?|broncas?|situacion|cuidar|permiso) (…)?(del?|a|con|por) (lo de )?(su|mi)s? ${FAMILIA}\b`), ESTUDIOS = r`(estudios?|analisis|radiografias?|resonancia)\b(?! de (?!sangre|la)[a-z])`;
/** Una cantidad sin decir de qué, o por mes: «38», «6 mil a la quincena». «45 tarimas» no. */
const CADA = r`(al mes|a la (quincena|semana)|por (hora|dia)|mensual|quincenal)`, SUELTA = r`(\$ )?[\d.,]+( mil| pesos)*(?= ([,;]|y |${CADA}|libres)|$)`, AL_MES = r`(\$ )?[\d.,]+ (mil |pesos )*${CADA}\w*(?! de)`;
const SALUD = r`enferm[oae]|incapaci|diagnostica(d|ron)|hospitalizad|en (el )?~?hospital|internad|cirugia|cancer|tumor|leucemia|quiste|biopsia|trasplant|parto\b|cesarea|neumonia|\w+itis\b|epilep|recaida|mal[oa]? de(l| salud)\b|delicad[oa] de|diabet|covid|infarto|derrame|embolia|lesion|fractur|accident|corazon|depresi|deprimid|ansiedad|estres|terapias?\b|psiquiatr|psicolog|quimio|radioterapia|dialisis|al? (doctor|medico)\b|l[eoa] d[aei]\w* (de|el) alta\b|se !?siente\b(?! (al?|con) )|desmay|migrana|dolor de |se (rompio|quebro|lastimo)|embaraz|aborto|!?esper\w+ (…)?bebe|ser (papa|mama)\b|maternidad|paternidad|licencia medica|adiccion|rehabilitacion|alcohol|borrach|crud[oa]\b|tomad[oa]\b|copas\b|drog[ao]|antidoping|(salio|dio) positiv[oa]\b|grave\b|fallec|muri(o|eron)\b`;
/** Lo que es delicado en cuanto es de alguien: «el bono de @», «@ tiene cáncer», «@ ya no sigue con nosotros». */
const SUYO = r`!?((aumento|incremento|ajuste|bono|compensacion|comision|percepcion|gratificacion|desempeno|tratamiento|plan de mejora)(e?s)?\b${DE_COSA}|tabulador|anticipo de nomina|prestamo(?! (…){0,4}(al?|con) ([&~]|banco))|(tiene|trae|debe) (…)?(deuda|adeudo)|(gan|cobr|pag)\w+ (mas|menos|igual|lo mismo|mejor|(muy )?po(co|quito))\b(?! (?!que|de|en)[a-z])|ganar? ${DINERO}|que les? !?(sub|aument)\w+ (a )?${DINERO}|!?deb\w+ (…){0,3}(quincena|vacaciones|sueldo)|(deudas|(broncas|problemas) (de dinero|con|familiares|personales)|en (su )?casa)\b`
  + r`|irse\b|se vaya\b|se !?retira\b|jubil|(se (…)?(va|sale|fue|ira|!?cambi\w+)|deja|dejo|dejar|salir) (de |con |a )?(la )?~?(empresa|compania|competencia)|su (liquidacion|salida|cambio|baja)\b(?! (al?|de)\b)|se quier\w+ ir\b|se va (en (${MES})|a (fin|partir))|ya no (…){0,3}?!?(sig|segu|contin|trabaj|labor|colabor|v[ie]+n|estar?\b)\w*(?= (con nosotr|aqui|en la (empresa|compania)|a partir|desde|[,;])|$)|ya no l[oa] !?(necesit|ocup|quer)|!?(busc|vie)\w+ (…){0,3}(trabajo|chamba|empleo)|se qued\w+ o |periodo de prueba|a !?prueba\b(?! (el|la|l[oa]s)\b)|(!?\S+ )?(su (puesto|carta)\b(?! de)|de puesto\b(?! (de|l[oa]s?|el)\b))|nos !?dej(a|o)\b(?! (l[oa]s?|el|una?|su)\b)|ultimo dia\b|otra oferta\b(?! del?)|oferta de (trabajo|empleo|otra)|se (nos )?(va|fue)(?= @(?! (al?|con|el|en|por)\b))`
  + r`|${SALUD}|llorando\b`
  + r`|faltas|veces que (no|llega|falt)|retardos|inasistencias|no ha venido|(sigue|anda|siempre|ha estado) (…)?lleg\w+ tarde|falt(a|o|ado|ando) (mucho|otra|de nuevo|seguido|sin avisar|…(dias|veces))|pleito\b${DE_COSA}|llegadas? tarde|se !?pele|no se !?(hablan|llevan|pueden|lleva (…)?con)\b|!?(maltrat|insult|amenaz|ofend)|(esta|anda) (…)?(quemad|agotad|hart)[oa]|!?tom\w+ dinero|dejo de venir|!?grit(o|a) a|al respeto|dormid[oa]\b|!?falsific|(?<!(el|un|por|del?) )!?rob(o|a|ando|aba)\b(?! del?)|no (rinde|sirve|cumple|(esta dando|da|dio) (el ancho|resultados))|su evaluacion|!?demand(o|ar|aron)\b|met\w+ (una )?demanda)`;
/** Lo que se le hace a alguien: «despedir a @», «dar de baja a #». */
const LE_HACEN = r`(prescind|embarg|investig|suspen[ds]|sancion|castig|destitu|degrad|ces(ar|amos)|denunci|acus|sospech|relev|re?empla[zc]|sustitu|la atencion|un acta|carta de advertencia|de baja|dej\w+ ir)`, NO_RENUEVA = r`no (…){0,5}?!?(renov|renuev|prorrog|ext[ei]+nd)\w*`, DIRECTO = r`(corr(er|en?|emos|imos|io|ieron)|ech(ar|an|aron|amos)|liquid\w+)`;
const TEMA = algunaDe(
  r`${SUYO}\S* ((…){0,4}(al?|del?|para|con|contra|entre|for|to) )?(…)?@`, r`(?<!\bde )@ (: )?(…){0,8}${SUYO}`, r`al? @ l[oea]s? !?(…){1,3}${SUYO}`, r`${LE_HACEN}\w* (…){0,3}?(al?|del?|contra|que) (…){0,4}?[@#](?!.*\bvacacion)`, r`${DIRECTO} (al?|del?|para) (…)?[@#](?! ((l[oa]s?|el|su) )?(factura|saldo|adeudo|pedido|anticipo))`, r`al? [@#] (…){0,3}l[oea]s? (…){0,3}!?(?!liquidacion)(${DIRECTO}|sacar)\b|quit\w+ a (…)?#`,
  // qué gana
  r`@ (…)?gan\w+ ${SUELTA}|@ (…)?!?(cobr|pid|quier|tra)\w+ ${AL_MES}|@ (…){0,4}les? !?pag\w+ ${SUELTA}|gano ${SUELTA}|a mi (no )?me !?pag\w+|@ (…)?!?(cobr|gan|tra)\w+ [\d.,]+ [^.;]*(sub|aument|emparej|ajust)\w*l[oa]\b|emparej\w* (a|con) @|no (le|me) !?alcanza\b(?! (el|la|l[oa]s|para) )|ofrec\w+ (\$ )?[\d.,]+ (mil )?a @`,
  r`(?<=^|[,;:] )(?=[^,;:]*\bal? @)(?=[^,;:]*${DINERO})(?!.*\b(precio|tarifa|costo|renta)\b)[^,;:]*\b(les? (…){0,3}!?(sub|aument|baj|ofrec|prest|descont|descuent)|(sub|aument|baj|ofrec|prest|descont)\w*les?\b)`, r`les? !?(sub|aument|baj)\w+ (…)?al? @$|ofrec\w+ (…){0,3}(puesto|gerencia|jefatura|direccion)\b|pag\w+ al? @ \w+ (meses|dias por)|por su salida\b|les? !?desc[ou]\w+ (…){0,4}al? @`,
  r`sueldos?\b|salari(os?|al|ales)\b(?! minimo)|salar(y|ies)\b|severance\b|raise (…){0,3}(for|to) @|(finiquit|indemniza)\w+\b(?! ((al?|por|del?|el|la) )*(contrato|obra|credito|deuda|arrendamiento|saldo|seguro|siniestro|~))|(aumento|incremento|compensacion)\w* (…){0,3}(al?|para|de) #|^\W*(compensacion|aumento|bono|baja|desempeno)(e?s)?( (del? )?(equipo|area|personal)\b.*|\W*)$|(lo que|cuanto) (les? )?!?(gan|percib|pag)\w* (a )?[@#]|pension alimenticia\b`,
  // si se va, lo corren o lo cambian
  r`renunci(?!\w* (al? (?!(su|puesto|cargo|trabajo|partir|fin|la empresa)\b|@)|de (derechos|responsabilidad)))|resign(s|ed|ing|ation)?\b|dimision\b|(?<!\bse !?)\bdespid|se !?despid\w+ al? |despedi(r|rl[oa]s?|mos|dos?)\b(?! (el|al) ano)|fue(ron)? despedidas?|lay ?offs?\b|laid off\b|fir(ed|ing)\b|(fire|terminate|let go of) @|let @ go\b`,
  r`(recort|reduc|reduz|elimin|cancel|congel)\w* (…){0,2}(#|personal\b|plazas?\b|puestos?\b|plantilla)|bajas? (del? (personal|(…)?[@#])|(…)?(del?|en|ante) (el |la )?(~?imss|seguro social|nomina))|caus\w+ baja\b|baja voluntaria|(dos|tres|cuatro|cinco|\d+) bajas\b|(hacer|hay|habra|vienen) recortes\b(?! (del?|en) (el |l[oa]s? )?(gast|cost|presup|invent|prec))|reestructura (…){0,2}(area|#|plantilla|equipo)|!?dar\w* salida a (…)?@|salida del? (…)?@(?! ((…){0,3}(al?|hacia) (?!fin)|para (?!el|la|fin|${MES}|\d)))|ya no !?(cont|cuent)\w+ con @|(quien(es)?|cuant[oa]s) se van?( (en (${MES})|a (fin|partir))| [,;]|$)|ofrec\w+ (…)?(trabajo|chamba|empleo)\b|me quiero (ir|salir)\b(?! (al?|con|en|por|de) )|las gracias al? @(?! por)`,
  r`${NO_RENUEVA} (…){0,3}?(al?|del?|con) (…){0,2}[@#]|al? @ ${NO_RENUEVA}|contrato del? (…)?@ (…){0,8}(no|!?acaba)\b|no (…){0,2}?!?(sigamos|seguir|continuar|seguimos) con @|(termin|rescind|cancel|acab)\w+ (…){0,3}?(contrato|relacion) (al?|del?|con) @|relacion laboral\b`,
  r`(quit|remov|baj|separ)\w* (…){0,2}@ del? (…)?(puesto|cargo|gerencia|jefatura|direccion|equipo)|quit\w+ (el |su |la )(equipo|gente|area|puesto) al? @`,
  // cómo está, cómo se porta y cómo se llevan
  r`(operacion|salud) del? (…)?@|mi (operacion|salud)\b(?! en )|(me|mi|tengo|traigo|tuve|estoy) (!?…){0,4}?(${SALUD})|(@ (…)?(se|l[oa])|me) (va[ns]? a |voy a |t[ie]+ne?go? que |tienen que )?!?oper(o|an?|en|ar|aron)\b|!?oper(a|an|aron|ar|en) a @|(me|se) !?(hag|hac|hic|mand|sac)(o|en?|ieron|aron|an) (…){0,2}${ESTUDIOS}|cita en (el |la )?~?(hospital|clinica)\b|@ se cayo\b(?! (el|la|un))|al? @ (…)?le !?(encontr|detect)\w+ (algo|una?)\b|@ (…)?(!?anda|esta|sigue|viene|se ve|ha estado) (…)?(mal|malit[oa]|triste|cansad[oa]|decaid[oa])\b(?! (el|l[oa]s?|!?[a-z]+[ai]d[oa]s?)\b)|(ando|estoy|sigo|me !?siento) (…)?(mal|malit[oa]|triste|cansad[oa])\b(?! (de|en|con) )|@ no (ha estado|esta|anda|se ve) (…)?bien\b|por (su |una |motivos de )?(enfermedad|incapacidad|cirugia|embarazo|maternidad|depresion|salud)\b|(esta|quedo|salio) (…)?embarazada\b|(sick|medical|maternity) leave\b|divorci|sin goce\b|antidoping al? (…)?#|(problema|conflicto|bronca)s? (entre|con) @|no (quier|soport|aguant|trag)\w+ (…){0,2}(al?|con) (…)?@|demanda de @|no (…){0,3}!?(re)?contrat\w+ (…){0,3}al? @|@ (…){0,6}se (esta |va a )?!?separ`,
  r`faltas (…)?(injustificad|sin justificar)|acos(o|a|ando)\b|hostig|harassment\b|insubordina|amonest|actas? administrativas?\b|levantarles? (un )?acta|(quejas?|quej(o|an?|aron|aba)) (…){0,3}?(de|contra|sobre) (que )?(…)?@|@ les? !?hac\w+ comentarios\b(?! (al |a (?!@|#)|a @ (sobre|del?) |sobre|del?|en ))|@ (…)?${MALTRATA}\w* a (…)?~?[@#]|(@ (…)?(me|nos)|a @ (…)?l[oae]) (…)?${MALTRATA}|[@#] (nos )?(met\w+ (una )?demanda|!?demand(o|aron)\b)|cre\w+ que @ (…)?se (…)?!?llev|l[oa] cach|recib\w+ (dinero|moches?|mordidas?) de|(bajo|mal|pobre) (desempeno|rendimiento)(?! del? (?!@|su\b))`,
  r`(demanda|juicio|audiencia|pleito) laboral\b(?! (en|de (?!@|&|l[oa]s?\b|el\b|una?\b|ex)[a-z#]))|junta (…)?de &?conciliacion|ex ?(trabajador|emplead)|(laudo|huelga)\b|un arreglo con @`);
/** Habla de otra empresa: «la competencia despidió a 200 personas». */
const DE_OTRA = /^\W*(?:\S+ )?(?:~\S*|mercado|industria|sector)(?= )/, NO_ES_GENTE = /tienda|sucursal|planta|area|departamento|turno|mesa|comision|consejo|patronato|comite|equipo/;
const DE_TRABAJO = new Set([...conjunto(DE_HACER)].filter((v) => !/^(?:dar|llevar|pasar|pedir|traer|tomar|dejar|recibir|presentar|meter|ver|volver|regresar|poner|tocar|ofrecer|prestar)$/.test(v)));
/** El texto con la gente vuelta signo. Su familia («su hijo») cuenta como la persona. */
function conGente(t, s, dir) {
  const F = fichas(t, s), M = menciones(F, dir, { chico: true }), hace = (x) => !!x && (/^(?:esta|va|sigue|ha|acaba)$/.test(x.w) || !!formasDe(x.w, x.o)?.some((y) => /^[pt][36]$/.test(y.f)));
  return F.map((f, i) => {
    const m = M.find((x) => i >= x.i && i < x.f), antes = F[i - 1]?.w ?? '', otra = NO_ES_GENTE.test(f.w) || AREA.has(f.w), nombre = (NOMBRES.has(f.w) && !AMBIGUOS.has(f.w)) || (/^\p{Lu}\p{Ll}/u.test(f.o) && !TRAE_DIA.test(f.w) && (NOMBRES.has(f.w) || !!dir.conocido([f], 0, true)));
    if (m && m.tipo !== 'area' && (m.tipo !== 'pron' || m.pron === 'el') && !(m.tipo === 'grupo' && NO_ES_GENTE.test(s.slice(m.ini, m.fin)))) return i !== m.i ? null : m.tipo === 'fuera' ? `~${F.slice(m.i, m.f).find((x) => DE_FUERA.has(x.w))?.w ?? ''}` : m.tipo === 'grupo' ? '#' : '@';
    if (nombre && (/^(?:al?|del?|con|para|y|to|for|fire|let|terminate)$/.test(antes) || PUESTO.has(antes))) return '@';
    if (!otra && /s$/.test(f.w) && [f.w, f.w.slice(0, -1), f.w.slice(0, -2)].some((w) => PUESTO.has(w) || TITULO.test(w))) return '#'; if (!otra && PUESTO.has(f.w) && /^(?:al|del|el|la|una?|su|mi|ex|otr[oa]|nuev[oa])$/.test(antes)) return '@';
    if (/^\p{Lu}[\p{Ll}\d]{2,}/u.test(f.o) && !otra && !DE_FUERA.has(f.w) && !TRAE_DIA.test(f.w)) { if (/^(?:al?|del?|con|para|por)$/.test(antes)) return `&${f.w}`; if (!F[i - 1]?.letra && !formasDe(f.w, f.o) && !PUESTO.has(f.w) && (hace(F[i + 1]) || (nombre && /^(?:no|anda|se|ya|tiene|quiere|l[aeo])$/.test(F[i + 1]?.w)))) return nombre ? '@' : '~'; }
    return f.letra && DE_TRABAJO.has(formasDe(f.w, f.o)?.[0]?.v) && (!TAMBIEN_NOMBRE.has(f.w) || CLITICO.has(antes) || M.some((x) => x.f === i)) ? `!${f.w}` : f.w;
  }).filter((x) => x != null && !/^[()]$/.test(x)).join(' ').replace(/(\d) ([.,]) (?=\d)/g, '$1$2').replace(/(?<!\bde )\b(?:(?:todo )?el |la |l[oa]s )?(?:personal|gentes?|personas|eventuales|emplead[oa]s?|colaborador(?:es|a)?|trabajador(?:es|a)?|muchach[oa]s?)\b/g, '#').replace(new RegExp(`(?:\\b(?:su|mi|l[oa]) |~)${FAMILIA}\\b`, 'g'), '@');
}
/** Pide no comentarse, o habla de la situación personal o laboral de alguien. */
const delicado = (t, dir) => { const s = llano(t); return AVISO.test(s) || DE_CASA.test(s) || conGente(t, s, dir).split(/ [.;!?…] (?=[a-z@#&~¿¡!])/).some((f) => TEMA.test(f) && !(DE_OTRA.test(f) && !f.includes('@'))); };
/** Lo mismo, en varios renglones. Con `personas` reconoce también los nombres poco comunes. */
export const pareceDelicado = (texto, personas = []) => { const dir = directorio(personas); return String(texto ?? '').normalize('NFC').split('\n').some((t) => delicado(t, dir)); };

// == De renglones a piezas ==

const CLITICO = conjunto('me te se le les lo la los las nos'), ADVERBIO = conjunto('tambien solo solamente nomas mejor luego despues entonces siempre igual primero ya si bien antes personalmente directamente todavia aun apenas casi pues mas nada aqui alla ahi asi o sea');
const SUBORDINA = conjunto('si cuando mientras porque aunque como donde cuanto cuantos cuantas cual cuales hasta conforme segun'), ABREVIA = conjunto('ing lic arq cp dr dra sr sra srita prof profa mtro mtra no num nums av tel cel etc aprox resp sem prox min max art col depto ext sta sto vs pag cap ej cd ago sept sep oct nov dic ene feb mar abr jun jul pza pzas cjs kg km hrs fact p c');
const NO_HACE = /^(?:tiene|quiere|sabe|cree|piensa|puede|debe|espera|opina|menciona|considera|siente|conoce|falta|sigue|esta|era|parece|insiste|pierde|gana|vive|trabaja|sale|viene|llega|entra|queda|gusta|toca|urge|interesa|preocupa|necesita|extrana|pregunta|cumple|sufre|odia|ama|prefiere|recuerda|anda|dio|tuvo|estuvo|cobraba|\w+(?:aba|ia))n?$/;
const conNombre = (m) => /^(?:lista|nuevo)$/.test(m.tipo);
/** Junta «Gera y Vero», «Lucía o Jorge», «Paty / Martín»: hacia atrás desde la ficha `j`, o hacia adelante. */
const UNE = /^(?:(?:y|e|o|u|\/|y \/ o|o bien|o si no)(?: a)?|,)$/;
function juntas(U, j, vale, paso = -1) {
  const ms = [U[j].m]; let x = j, y = j;
  for (;;) { y += paso; if (U[y] && U[y].c !== 'M' && Math.abs(y - x) < 5) continue; const une = U[y]?.c === 'M' && vale(y) ? U.slice(Math.min(x, y) + 1, Math.max(x, y)).map((u) => u.w).join(' ') : ''; if (!UNE.test(une) || (une === ',' && (paso > 0 || ms.length < 2)) || (paso > 0 && /[VC]/.test(U[y + 1]?.c))) return { ms, desde: x }; x = y; if (paso < 0) ms.unshift(U[y].m); else ms.push(U[y].m); }
}
const fechasDe = (doc, t, s) => hallaFechas(t, s, doc.hoy, { proxima: doc.proxima, notas: true });
function pieza(doc, ini, fin, contexto) {
  const t = doc.t.slice(ini, fin).replace(/\s/g, ' '), s = llano(t), F = fichas(t, s), M = menciones(F, doc.dir, { chico: doc.chico, suelto: contexto.suelto }), D = fechasDe(doc, t, s), U = [];
  for (let i = 0; i < F.length;) {
    const d = D.find((x) => F[i].ini >= x.inicio && F[i].ini < x.fin), m = M.find((x) => x.i === i);
    if (d && !(m && m.tipo !== 'pron' && !d.fecha)) { let j = i; while (F[j] && F[j].ini < d.fin) j += 1; U.push({ c: 'D', w: 'D', d, ini: d.inicio, fin: d.fin }); i = Math.max(j, i + 1); continue; }
    if (m) { U.push({ c: 'M', w: 'M', m, ini: F[i].ini, fin: m.fin }); i = m.f; continue; }
    const f = F[i], v = f.letra && !(CLITICO.has(f.w) || f.w === 'para' || f.w === 'como' || f.w === 'una') ? formasDe(f.w, f.o) : null;
    U.push({ ...f, c: !f.letra ? 'X' : v ? 'V' : CLITICO.has(f.w) ? 'C' : /^(?:no|ni|nunca|tampoco)$/.test(f.w) ? 'N' : ADVERBIO.has(f.w) ? 'A' : 'W', v }); i += 1;
  }
  // un verbo que no conozco también cuenta si alguien lo hace: «don Eulalio vacuna el ganado»
  for (let i = 1; i < U.length; i += 1) { const u = U[i], c = U[i - 1].c === 'C' ? 2 : 1, m = U[i - c], x = U[i - c - 1];
    if (u.c === 'W' && m?.c === 'M' && /^(?:lista|nuevo|puesto)$/.test(m.m.tipo) && (!x || x.c === 'X' || /^(?:y|que)$/.test(x.w)) && /^\p{L}{3,}(?:[aeu]n?)$/u.test(u.w) && !/^\p{Lu}/u.test(u.o) && !NO_HACE.test(u.w) && ((c === 2 && U[i - 1].w !== 'se') || /^(?:el|la|los|las|un|una|unos|unas|al|su|sus|\d+)$/.test(U[i + 1]?.w ?? ''))) { u.c = 'V'; u.v = [{ v: `${u.w}?`, f: /n$/.test(u.w) ? 'p6' : 'p3' }]; } }
  return { ini, fin, t, s, F, M, D, U, ...contexto };
}
/** «Yo la mando el lunes, ¿está bien?»: lo de antes de la pregunta no es pregunta. */
function dondePregunta(U, a, b) {
  let q = U.findIndex((x, i) => i >= a && i < b && x.w === '¿'); if (q < 0) q = 1 + U.findLastIndex((x, i) => i > a && i < b && x.w === ',' && /^(?:cuando|cuanto|cuantos|que|quien|como|donde|cual|no|verdad|si|ok|va|sale|para (?:cuando|que|quien))\b/.test(`${U[i + 1].w} ${U[i + 2]?.w ?? ''}`));
  const antes = U.slice(a, q); return q > a && antes.length > 2 && antes.some((x) => x.c === 'V') ? q : -1;
}
/** Dónde acaba cada frase. El punto de «Ing.» o de «E.» no acaba nada. */
function frasesDe(p) {
  const { U } = p, sal = []; let a = 0;
  for (let i = 0; i < U.length; i += 1) {
    if (U[i].c !== 'X') continue; const w = U[i].w, antes = U[i - 1], sigue = U[i + 1]; if (/[.…]/.test(w) && (w === '…' || (antes?.w === '.' && U[i - 2]?.w === '.')) && /^\s*\p{Ll}/u.test(p.t.slice(U[i].fin))) continue;  // «mañana y... bueno, no, mejor el jueves»
    const corta = /[?!;…→]/.test(w) || (w === '>' && antes?.w === '-') || (w === '.' && sigue && sigue.ini > U[i].fin && !(antes?.c !== 'M' && antes?.c !== 'D' && antes?.letra && (ABREVIA.has(antes.w) || antes.w.length === 1)) && !(antes?.c === 'M' && /\b\p{L}$/u.test(p.t.slice(antes.ini, antes.fin)) && !/^\p{Lu}/u.test(p.t.slice(sigue.ini))));
    if (corta) { let j = i + 1; while (U[j]?.c === 'X' && /[?!.…)"»]/.test(U[j].w)) j += 1; const duda = /\?/.test(U.slice(i, j).map((x) => x.w).join('')); if (duda) { const q = dondePregunta(U, a, i); if (q > a) { sal.push({ a, b: q, duda: false }); a = q; } } if (j - a > 1) sal.push({ a, b: j, duda }); a = j; i = j - 1; }
  }
  if (a < U.length) sal.push({ a, b: U.length, duda: false }); return sal;
}

// == Los núcleos: quién + verbo de hacer ==

const fin = (t) => new RegExp(`(?:^| )(${t})$`);
// «Solicitó a Jorge», «le toca a Inés»: es encargo de quien lo recibe, no de quien lo pide
const ENCARGA = '(?<!\\b(?:el|un|su|del) )(?:(?:solicit|encomend|encarg|orden|indic|asign|deleg|comision|design)(?:o|a|aron|an)|encomiendan?|pid(?:en?|io|ieron)|pedi|instruy(?:en?|o|eron)|requ(?:ieren?|irio|irieron))', TOCA = '(?:toc(?:a|an|o|aria|ara)|correspond(?:e|en|io|era|eria))', VARIOS = 'M(?: (?:,|y|e|o|u|\\/)(?: a)? M)*', ES_ENCARGO = new RegExp(`^(?:${ENCARGA}|(${TOCA}))$`);
// Lo que va antes de un infinitivo y lo vuelve compromiso, y de quién es. M es una persona nombrada
const AUXILIAR = [
  ['nadie', fin('hay que|habra que|faltan?(?: por)?|hace falta|urge|(?:(?:queda|quedo|sigue|esta|hay|como) )?pendientes?(?: de| por)?|(?:se acordo|acordamos|acordaron|se decidio|decidimos)(?: que)?|se quedo (?:en|de)|(?:por )?favor de|por favor|necesitamos|se necesita|se requiere|se tienen? que|se deben?(?: de)?|se van? a|se (?:pidio|pide|solicita|solicito)|toca|ocupamos')],
  ['m', fin(`(?:(?:se|les?|nos|me) )*(?:${ENCARGA}|${TOCA}) a ${VARIOS}(?: a| para| que| para que)?|ayudame M a`)],
  ['yo', fin('(?:me )?voy a|(?:me )?tengo que|debo|me toca|me encargo de|me encargare de|me compromet[io] a|(?:me )?ofreci(?: a)?|quede (?:de|en)|vuelvo a|paso a|puedo')],
  ['tu', fin('(?:me |te |le |les |nos |lo |la )?(?:vas a|tienes que|debes|puedes|podrias)|me ayudas a|te toca|te encargo|te encargas de|ayudame a|haz(?:me)? (?:el |un )?favor de|acuerdate de|recuerda|no se te (?:olvide|vaya a olvidar)|no (?:te )?olvides')],
  ['el', fin('(?:(?:se|me|te|le|les|nos|lo|la|los|las) )*(?:(?:van?|vuelven?|pasan?) a|tienen? que|deben?(?: de)?|deberan?|qued(?:o|a|aron) (?:de|en)|compromet(?:io|e|ieron) a|encarg(?:a|o|ara|aran|aron) de|ofrecio(?: a)?|toca|qued(?:a|o) encargad[oa] de|esta encargad[oa] de|es responsable de)|acordo')],
  ['nos', fin('(?:(?:se|le|les|lo|la|los|las|nos) )*(?:vamos a|tenemos que|quedamos (?:de|en)|debemos|comprometimos a)')],
];
const INTERJECCION = /^(?:(?:ok|va|vale|sale|claro|si|perfecto|listo|bueno|gracias|oye|mira|muy bien|de acuerdo|por supuesto|con gusto|jefe|jefa|M|entonces|pues|y|,) ?)+$/;
const DISCURSO = conjunto('dime digame dame dejame dejeme perdoname disculpame acuerdate acuerdense acuerdenme imaginate fijate fijense esperame esperenme cuentame oyeme callate creeme mirame diganme cuentenme vete ponte vamonos dejemos checale'), QUIERE = /^(?:quiere|quieren|necesita|necesitan|quiero|necesito|ocupo|queremos|necesitamos|ocupamos|pedimos|solicitamos|acordamos|acuerda|acuerdan|acordo|determino|determina|dispuso|decidio|recomienda|sugiere)$/, DICE = /^(?:decir|avisar|comentar|informar|explicar|confirmar|contar|reportar|recordar|preguntar|opinar)$/;
/**
 * Los compromisos entre las fichas a y b. Cada núcleo dice desde qué ficha empieza, cuál es su verbo y de quién es:
 * `quien` es { ms: menciones } o { pron: 'yo' | 'tu' | 'nos' | 'uds' | 'alguien' | 'eliptico' | 'nadie' }. `ana` avisa que habla de algo ya dicho («lo revisa»).
 */
function nucleos(p, a, b, voz) {
  const { U } = p, sal = [], pasado = []; let suj = null, fuera = false, yo = false, causa = 0;
  const conDia = (k) => hayDia(k + 1, b), texto = (x, y) => U.slice(Math.max(a, x), y).map((u) => u.w).join(' '), M = (j) => j >= a && j < b && U[j].c === 'M';
  const firme = (j) => M(j) && !(U[j].m.de_paso && U[j].m.tipo !== 'pron') && !(j > a && /^(?:a|al|con|de|del|para|por|sin)$/.test(U[j - 1].w));
  const juntos = (j) => juntas(U, j, firme), detrasDe = (j) => ({ ms: juntas(U, j, M, 1).ms });
  const conLo = (l) => [...l].some((x) => /^l[oa]s?$/.test(x)), hayDia = (u, v) => U.slice(u, v).some((x) => x.c === 'D' && x.d.fecha);
  const salta = (k) => { let j = k - 1, no = false; const clit = new Set(); while (j >= a && /[CADN]/.test(U[j].c) && !(U[j].c === 'A' && /^(?:o|sea|si)$/.test(U[j].w) && (j === a || (U[j].o === 'si' && /^(?:y|pero|que|,)$/.test(U[j - 1].w))))) { if (U[j].c === 'N') no = true; if (U[j].c === 'C') clit.add(U[j].w); j -= 1; } return { j, no, clit }; };
  const abre = (j) => { let x = j; while (x >= a && (U[x].c === 'A' || U[x].c === 'D')) x -= 1; return x < a || (U[x].w === ',' && x - a < 4 && INTERJECCION.test(texto(a, x))) || (U[x].c === 'X' && U[x].w !== '(' && (p.lista || !/[,)]/.test(U[x].w))) || (/^(?:y|e|entonces|pero|favor)$/.test(U[x].w) && (x === a || U[x].w === 'favor')); };
  /** ¿Va dentro de otra oración? «Si Raúl lo manda», «para que venga», «la lista que pasa Vero». */
  const dentro = (j) => {
    const x = U[j - 1]; if (j - 1 < a || !x || (x.w === 'cual' && U[j - 2]?.w === 'lo')) return false;
    if (x.w === 'mientras' && j - 1 === a && U[j].c === 'C') return false; if (x.w === 'si') return !(/í/.test(x.o) || (voz && j - 1 === a)); if (SUBORDINA.has(x.w)) return true; if (x.c === 'M' && x.m.pron === 'quien') return true;
    if (x.w !== 'que') return false; const y = U[j - 2]; if (j - 2 < a) return false;
    if (y.w === 'lo' && U[j - 3]?.w === 'por') return false; if (y.w === 'en') return !/^(?:quedamos|quedo|quedaron|acuerdo)$/.test(U[j - 3]?.w ?? ''); return /^(?:para|sin|hasta|antes|despues|vez|cuanto|aunque|lo|el|la|los|las|mientras|desde|siempre|menos|puesto|dado|ya|por|creo|parece)$/.test(y.w) || (y.c === 'W' && !QUIERE.test(y.w) && !/^(?:es|y|ok|fue|era|dice|dicen|e|acuerdo|pendiente|pero|mejor|favor|falta|urge|entonces|dile|diles|digale|avisale|avisales|van?|comenta|comentan|explica)$/.test(y.w)) || y.c === 'D';
  };
  const genero = (m) => (/a$/.test(sinAcentos(m.ids ? p.dir.trato(m.ids[0]) : p.t.slice(m.ini, m.fin)).split(/[\s.]+/).find((w) => !TITULO.test(w)) ?? '') ? 'f' : 'm');
  const deQuien = (j) => { const r = juntos(j), m = r.ms[0]; if (r.ms.length > 1 || m.tipo !== 'pron') return { ...r, quien: r.ms.length > 1 || m.tipo !== 'pron' ? { ms: r.ms } : null };
    if (m.pron === 'el') { const g = /ella/i.test(p.t.slice(m.ini, m.fin)) ? 'f' : 'm', x = p.M.findLast((y) => y.ini < m.ini && y.tipo !== 'pron' && y.tipo !== 'grupo' && y.tipo !== 'fuera' && genero(y) === g); return { ...r, quien: x ? { ms: [x], por: m } : { pron: 'eliptico' } }; }
    return { ...r, quien: { pron: m.pron } }; };
  const mete = (k, desde, quien, mas = {}) => { if (causa && !quien?.ms) return; if (sal.length) desde = Math.max(desde, sal.at(-1).k + 1); if (quien?.voc && U[desde - 1]?.m === quien.voc) desde -= 1; const u = U[k], v = mas.v ?? u.v[0].v, objeto = conLo(mas.clit ?? []) || (u.v?.[0].pegado && /l[oa]s?$/.test(u.w));
    const leDe = [...(mas.clit ?? [])].some((x) => /^les?$/.test(x)) && !/\b(?:a|al)\b/.test(texto(k + 1, k + 9));
    sal.push({ k, desde, quien, v, leDe, ana: objeto, corto: objeto && /^(?:ver|hacer|encargar|atender|llevar|tomar|decidir|armar)$/.test(v), ...mas }); if (quien?.ms) suj = quien; };
  for (let k = a; k < b; k += 1) {
    const u = U[k]; if (u.c === 'M' && firme(k) && u.m.tipo === 'fuera') fuera = true;
    if (/^(?:encargo|encarga|encargado|encargada|cargo)$/.test(u.w) && U[k + 1]?.w === 'de' && M(k + 2) && texto(k - 1, k) === 'a') { mete(k, k - 1, detrasDe(k + 2), { v: 'encargar', corto: true, ana: true }); continue; }
    const toca = u.w.match(ES_ENCARGO); if (toca) {      // «le encargó a Patricia el presupuesto», «el comparativo le toca a Inés», «a Inés le toca el comparativo»
      const { j, no, clit } = salta(k), g = /^(?:a|en)$/.test(U[k + 1]?.w) && M(k + 2) ? juntas(U, k + 2, M, 1) : null, h = !g && M(j) && U[j - 1]?.w === 'a' ? juntas(U, j, M) : null, tras = (g?.desde ?? k) + 1, y = U[tras]?.w === 'para' && U[tras + 1]?.c === 'D' ? null : U[tras];
      if ((g || h) && !no && !dentro(j + 1) && y?.v?.[0].f !== 'inf' && !/^(?:que|a|para)$/.test(y?.w) && ((y && !/[XD]/.test(y.c)) || ((toca[1] || clit.has('se')) && U.slice(a, k).some((x) => /[WV]/.test(x.c) && x.w.length > 2 && !VACIAS.test(x.w))))) { mete(k, g ? k - clit.size : h.desde - 1, { ms: (g ?? h).ms }, { v: 'encargar' }); continue; }
    }
    if (u.c === 'M' && firme(k) && (abre(k - 1) ? /^(?:lista|nuevo|puesto)$/ : /^puesto$/).test(u.m.tipo) && (abre(k - 1) || (U[k - 1]?.w === ',' && U[k + 1]?.c !== 'X'))) suj = { ms: juntos(k).ms }; if (u.c === 'M' && u.m.pron === 'yo' && firme(k)) yo = true; if (u.w === 'porque' && u.c === 'W') causa = k; else if (causa && k - causa > 3 && (/^(?:y|luego|entonces|pero|;)$/.test(u.w) || (u.w === ',' && U[k + 1]?.c === 'M'))) causa = 0;
    if (QUIERE.test(u.w) || (/^(?:pide|solicita)$/.test(u.w) && U[k - 1]?.c !== 'C' && !(p.voz && abre(k - 1)) && !/^\s*(?:\d|(?:una? )?(?:cotizacion|presupuesto|cita|permiso|precio|muestra|refaccion|factura)|(?:\S+ ){1,4}?a (?:\d|l[oa]s? |un|al ))/.test(p.s.slice(u.fin)) && !(M(k - 1) && (/^\s*(?:\S+ ){1,4}?a \p{Lu}/u.test(p.t.slice(u.fin)) || hayDia(k + 1, k + 6))))) {      // «Gera, necesito la lista», «Arturo quiere el reporte para el lunes». Con «que mandes» o un infinitivo decide el otro verbo
      const { j, no } = salta(k), sigue = U.slice(k + 1, k + 4), aQuien = p.voz && /o$/.test(u.w) ? vocativo(p, a, k) : null, fecha = U.slice(k + 1, b).some((x) => x.c === 'D' && x.d.fecha && (PIDE_DIA.test(p.s.slice(0, x.ini)) || EMPIEZA_PIDIENDO.test(p.s.slice(x.ini))));
      if (no || sigue.some((x) => x.w === 'que' || x.v?.[0].f === 'inf') || dentro(j + 1)) continue;
      if (aQuien) mete(k, k, { pron: 'tu', voc: aQuien }, { v: 'pedir', pide: true }); else if (fecha && (M(j) ? firme(j) && U[j].m.tipo !== 'fuera' : p.voz && /o$/.test(u.w))) mete(k, M(j) ? j : k, { pron: 'alguien' }, { v: 'pedir', pide: true });
      continue;
    }
    // «Norma, la cotización tiene que salir mañana»: con día, es encargo de quien la oye
    if ((/^(?:salir|estar|quedar|irse)$/.test(u.w) && /(?:^| )(?:tienen?|debe|deben|deberan?)(?: que| de)?$/.test(texto(k - 3, k)) || u.w === 'pasar' && /(?:^| )no (?:puede|debe)$/.test(texto(k - 3, k))) && conDia(k) && !sal.length) { const v = vocativo(p, a, k) ?? (U[a].c === 'M' && U[a + 1]?.w === ',' && U[a].m.tipo !== 'pron' ? U[a].m : null); mete(k, a, v ? { pron: 'tu', voc: v } : { pron: 'nadie' }, { v: 'entregar' }); continue; }
    if (u.c !== 'V') { if (u.c === 'W' && /^(?:ir|voy|van?|vamos|anda|sale)$/.test(u.w)) suj = firme(k - 1) ? { ms: juntos(k - 1).ms } : suj; continue; }
    const hay = (f) => u.v.find((x) => x.f === f), { j, no, clit } = salta(k), antes = texto(k - 9, k);
    // - infinitivos: «va a pedir», «hay que hablarle», «Cotizar dos racks», «… y mandarlas»
    if (hay('inf')) {
      const v = hay('inf').v, auxs = AUXILIAR.map(([q, r]) => [q, antes.match(r)]).filter(([, m]) => m), aux = auxs[0]?.[0] === 'nadie' && auxs[1] && (auxs[1][0] === 'yo' || M(salta(k - auxs[1][1][1].split(' ').length).j)) ? auxs[1] : auxs[0];
      if (aux) {
        const mismo = sal.at(-1)?.k >= k - aux[1][1].split(' ').length ? sal.pop() : null;  // «pasa a firmarlo» es una sola cosa
        const n = aux[1][1].split(' ').length, i = k - n, s = salta(i); let quien = null, desde = i; if (s.no || dentro(s.j + 1) && !/^(?:quedo|ofrecio)/.test(aux[1][1])) { continue; }
        if (aux[0] === 'm') { quien = { ms: U.slice(i, k).filter((x) => x.c === 'M').map((x) => x.m), dado: true }; } else if (aux[0] === 'nadie') { quien = { pron: 'nadie' }; if (/^se (?:van?|tienen?|deben?)/.test(aux[1][1]) && firme(s.j)) { const d = deQuien(s.j); quien = d.quien; desde = d.desde; } }
        else if (aux[0] !== 'el') { if (aux[1][1] === 'puedo' && U[s.j]?.m?.pron !== 'yo' && U[k + 1]?.m?.pron !== 'yo') continue; quien = aux[0] === 'tu' ? { pron: 'tu', voc: vocativo(p, a, i) } : { pron: aux[0] }; if (M(s.j)) { const d = deQuien(s.j); desde = d.desde; if (d.quien?.ms) quien = aux[0] === 'tu' ? { pron: 'tu', voc: d.ms[0] } : d.ms.length > 1 ? { ms: d.ms } : quien; } }
        else if (M(s.j) && (firme(s.j) || /toca|encarg/.test(aux[1][1]))) { const d = deQuien(s.j); desde = d.desde; quien = d.quien; if (d.ms[0].tipo === 'fuera') continue; if (d.quien?.pron === 'quien') quien = { pron: 'alguien' }; }
        else if (/^(?:l[oa]s?|les?|se|nos|me)\b/.test(aux[1][1]) && M(k + 1) && firme(k + 1) && /^(?:lista|nuevo|puesto|area)$/.test(U[k + 1].m.tipo)) { quien = detrasDe(k + 1); desde = i; }  // «eso lo va a hacer Mari»
        else if (U[s.j]?.c === 'W' && !/^(?:y|e|que|entonces|pero)$/.test(U[s.j].w) && !/^por (?:eso|tanto)$/.test(texto(s.j - 1, s.j + 1))) { if (!/^(?:toca|debe|deben|tiene|tienen)/.test(aux[1][1]) || !p.accion) continue; quien = { pron: 'nadie' }; }  // «el precio va a subir»
        else if (!suj && !p.dueno && !p.lista && /(?:quedaron|van|tienen|deben|deberan) (?:de|en|a|que)$/.test(aux[1][1])) continue; else quien = suj ?? { pron: 'eliptico' };
        if (mismo && !quien?.ms) { quien = mismo.quien; desde = Math.min(desde, mismo.desde); } mete(k, desde, quien, { v, inf: true, clit: s.clit, aux: aux[1][1] }); continue;
      }
      const seguido = /(?:^| )(?:y|e|,)(?: (?:a|de|tambien|luego|despues))*$/.test(antes) && sal.length && sal.at(-1).inf;
      if (seguido) mete(k, k, sal.at(-1).quien, { v, inf: true, sigue: true }); else if (abre(j) || (U[j]?.w === 'a' && j > a && abre(j - 1)) || (j >= a && U[j].w === ':')) mete(k, no ? k - 1 : k, { pron: 'nadie' }, { v, inf: true, tarea: true });
      else if (p.lista && !no && firme(j) && abre(juntos(j).desde - 1) && /^(?:lista|nuevo|puesto|grupo)$/.test(U[j].m.tipo)) mete(k, juntos(j).desde, { ms: juntos(j).ms }, { v, inf: true });  // «Joel subir el inventario»
      continue;
    }
    const nombre = TAMBIEN_NOMBRE.has(u.w) && !u.v[0].pegado, sujeto = firme(j) ? deQuien(j) : null, tercero = sujeto && sujeto.quien && (sujeto.quien.ms || /^(?:eliptico|alguien|nadie|quien|uds)$/.test(sujeto.quien.pron));
    const pas = u.v.find((x) => /^t/.test(x.f)), claro = pas && !(nombre && !/[óé]$/i.test(u.o)) && (/[óé]$/i.test(u.o) || !u.v.some((x) => !/^t/.test(x.f)) || (pas.f === 't3' && tercero && !clit.has('te')) || (/^t[13]$/.test(pas.f) && /(?:^| )ya(?: \S+){0,2}$/.test(antes) && !/í/.test(u.o)));
    let r = k + 1; while (r < b && (U[r].c === 'A' || U[r].c === 'D' || U[r].w === 'entre')) r += 1; const detras = M(r) && firme(r) && !(U[r].m.tipo === 'pron' && /^(?:quien|nadie)$/.test(U[r].m.pron)) && !(U[r + 1] && (/[VC]/.test(U[r + 1].c) || /^(?:va|van|tiene|debe|quiere|puede)$/.test(U[r + 1].w)) && r > k + 1) ? U[r].m : null;
    if (claro) { const q = (pas.f === 't1' && !(sujeto?.quien?.pron) ? { pron: 'yo' } : sujeto?.quien) ?? (detras && detras.tipo !== 'pron' ? detrasDe(r) : pas.f === 't1' ? { pron: 'yo' } : null); const ya = /(?:^| )ya(?: (?:M|me|te|se|les?|l[oa]s?|nos))*$/.test(antes) || /^(?:\S+ ){0,2}ya(?: [.,;:].*)?$/.test(texto(k + 1, Math.min(b, k + 5))), hereda = !q && suj && pas.f === 't3' && !(j >= a && U[j].c === 'W' && !/^(?:que|y|pero)$/.test(U[j].w)) ? suj : null;
      pasado.push({ k, v: pas.v, quien: q ?? hereda, no, clit, ya, cosa: !q && j >= a && U[j].c === 'W' && !/^(?:que|y|pero|e)$/.test(U[j].w) && !conLo(clit) }); if (q?.ms) suj = q; continue; }
    if (no && !(hay('im')?.pegado)) continue;
    // «la paso el jueves» no es artículo y sustantivo: no concuerdan. «Lo compra» tampoco
    const pronombre = clit.has('lo') || (/^las?$/.test(U[k - 1]?.w) && /os?$/.test(u.w)) || (U[k - 1]?.w === 'los' && /as?$/.test(u.w));
    const sobra = nombre && !sujeto && !pronombre && !(clit.size && [...clit].some((x) => /^(?:me|te|se|les?|nos)$/.test(x))) && !(detras && (clit.size || detras.pron === 'yo')) && !(voz && hay('p1') && abre(j) && /^(?:el|la|l[oa]s)$/.test(U[k + 1]?.w ?? ''));
    // - «que Toño hable», «necesito que me mandes», «q te ayude Maribel»
    const que = (() => { let x = M(j) ? juntos(j).desde - 1 : j; while (x >= a && U[x].c === 'C') x -= 1; return x >= a && U[x].w === 'que' ? x : -1; })();
    if (hay('s') && sujeto?.quien?.pron === 'quien' && /(?:^| )(?:faltan?|necesitamos|ocupamos|buscar?|hay que ver) M$/.test(texto(k - 4, k).replace(/ (?:l[oa]s?|les?|nos|me)$/, ''))) { mete(k, sujeto.desde - 1, { pron: 'alguien' }, { clit, pide: true }); continue; }
    if ((hay('s') || hay('s6')) && que >= 0) {
      const encargo = texto(que - 9, que).match(new RegExp(`(?:^| )(?:(me|nos|les?|se)(?: ya)? )?(?:${ENCARGA}|dijo|dijeron)( a ${VARIOS})?(?: para)?$`)); if ((dentro(que + 1) && !encargo?.[2]) || sal.at(-1)?.k === que - 1 || (texto(que - 2, que).match(/(?:^| )(?:ya no|no)$/))) continue; const q = U[que - 1]?.m?.pron === 'alguien' ? { pron: 'alguien' } : M(que - 1) && firme(que - 1) && !tercero && U[que - 1].m.tipo !== 'pron' ? { ms: juntos(que - 1).ms } : encargo?.[1] === 'me' ? { pron: 'yo' } : encargo?.[2] ? { ms: U.slice(que - encargo[0].trim().split(' ').length, que).filter((x) => x.c === 'M').map((x) => x.m) } : tercero ? sujeto.quien : detras ? detrasDe(r) : /es$/.test(u.w) || sujeto?.quien?.pron === 'tu' ? { pron: 'tu' } : hay('s6') ? { pron: clit.has('se') ? 'nadie' : 'uds' } : { pron: 'eliptico' };
      if ((sujeto?.ms[0] ?? detras)?.tipo === 'fuera' ? !p.lista : q.pron === 'quien') continue; if (u.v[0].v === 'quedar') { const v = vocativo(p, a, que); mete(k, que, v || p.voz ? { pron: 'tu', voc: v } : { pron: 'nadie' }, { pide: true }); continue; } let x = que; while (x > a && !/[XD]/.test(U[x - 1].c) && !/^(?:y|e|o)$/.test(U[x - 1].w) && que - x < 3) x -= 1; mete(k, x, q.pron === 'tu' && !q.voc ? { ...q, voc: vocativo(p, a, que) } : (detras ?? sujeto?.ms[0])?.tipo === 'fuera' ? { pron: 'eliptico' } : q, { clit, pide: true, tercera: q.pron === 'eliptico' && sal.at(-1)?.quien.pron === 'tu' }); continue;
    }
    // «quiere que le mandemos el corte», «hagamos una lista»
    if (hay('s4') && !hay('p4') && !dentro(j + 1) && (que >= 0 || abre(j))) { mete(k, que >= 0 ? que : k, { pron: 'nos' }, { clit, pide: true, flojo: !/(?:^| )(?:quiere|quieren|pidio|pidieron|pide|piden|necesita|urge|hay)(?: \S+)? que$/.test(texto(que - 3, que + 1)) }); continue; }
    // - tú: «me pasas la lista», «tú lo llevas», «háblale», «pide 120»
    const im = hay('im') ?? hay('im6') ?? (hay('s6') && que < 0 && (abre(j) || sujeto?.ms[0].tipo === 'grupo' || sujeto?.ms.length > 1) ? { ...hay('s6'), f: 'im6' } : null) ?? ((voz || /(?:^| )favor$/.test(antes) || (!p.lista && U[j]?.w === ',' && M(j - 1) && abre(j - 2))) && !sujeto && !clit.size && (abre(j) || U[j]?.w === ',') && (!nombre || /^(?:el|la|los|las|un|una|otr[oa]s?|al|a|mis?|tus?|es[eao]s?)$/.test(U[k + 1]?.w ?? '')) && (!suj || /(?:^| )favor$/.test(antes) || U[j]?.w === ',') && !/^(?:ir|tener|decir|ver|traer)$/.test(hay('p3')?.v ?? 'ir') ? hay('p3') : null), dos = hay('p2'), aMi = [...clit].some((x) => /^(?:me|le|les|nos)$/.test(x));
    if (dos?.v === 'tener' && conLo(clit) && hayDia(a, b)) { mete(k, k - clit.size, { pron: 'yo' }, { v: 'entregar', clit }); continue; }  // «el jueves lo tienes»: lo entrega quien habla
    if (dos && !(sujeto && sujeto.quien?.pron !== 'tu' && !sujeto.quien?.ms) && !(U[k - 1]?.w === 'las' && /[VW]/.test(U[k - 2]?.c ?? '') && k - 2 >= a && sujeto?.quien?.pron !== 'tu' && !/^(?:que|y|pero)$/.test(U[k - 2].w)) && (sujeto?.quien?.pron === 'tu' || aMi || (clit.size && voz && !nombre)) && !(j >= a && U[j].c === 'W' && !/^(?:que|y|pero|entonces|o)$/.test(U[j].w))) { if (dentro(sujeto ? sujeto.desde : j + 1)) continue; mete(k, sujeto ? sujeto.desde : j + 1, { pron: 'tu', voc: sujeto?.quien?.ms?.[0] ?? vocativo(p, a, k) }, { v: dos.v, clit, pide: true }); continue; }
    if (im && !DISCURSO.has(u.w) && (abre(j) || sujeto || voz || (im.pegado && (U[k - 1]?.c === 'D' || M(j))) || U[j]?.w === ',' || U[j]?.w === 'y')) { if (dentro(j + 1)) continue; mete(k, sujeto ? sujeto.desde : k, im.f === 'im6' ? (sujeto?.quien?.ms ? sujeto.quien : { pron: 'uds' }) : { pron: 'tu', voc: sujeto?.quien?.ms?.[0] ?? vocativo(p, a, k) }, { clit, pide: true }); continue; }
    // - yo y nosotros: «se la paso mañana», «yo preparo la gráfica», «Publicaré las tres»
    const uno = hay('p1') ?? hay('f1'); if (uno?.v === 'proponer' && !(uno.f === 'f1') && (clit.size || !conDia(k))) continue; if (uno && /^(?:tener|ir|decir|traer)$/.test(uno.v) && uno.f === 'p1' && !U.slice(U.findLastIndex((x, z) => z < k && x.c === 'X') + 1, U.findIndex((x, z) => z > k && x.w === ',') + 1 || b).some((x) => x.c === 'D' && x.d.fecha) && !(uno.v === 'decir' && clit.size) && !(uno.v === 'traer' && !p.voz)) continue;
    if (uno && !tercero && !sobra && !(j >= a && U[j].c === 'W' && !clit.size && !(yo && uno.f === 'p1') && !/^(?:y|pero|que|entonces|e|o|va|ok)$/.test(U[j].w)) && (uno.f === 'f1' || clit.size || sujeto || yo || detras?.pron === 'yo' || (voz && abre(j)) || sal.at(-1)?.quien?.pron === 'yo')) {
      if (dentro(sujeto ? sujeto.desde : j + 1)) continue; mete(k, sujeto ? sujeto.desde : k - clit.size, { pron: 'yo' }, { v: uno.v, clit }); continue; }
    const varios = hay('p4') ?? hay('f4'); if (varios && !sobra && !(varios.v === 'ir' && /^\s*(?:al?|en)?\s*\d+(?:\.\d+)?\s*(?:%|por ciento)/.test(p.s.slice(u.fin)))) { const q = sujeto?.ms.length > 1 ? { ms: sujeto.ms } : { pron: 'nos' }; if (!dentro(sujeto ? sujeto.desde : j + 1)) mete(k, sujeto ? sujeto.desde : k - clit.size, q, { v: varios.v, clit, flojo: varios.f === 'p4' }); continue; }
    // - él, ella, ellos: «Martín la manda soldar», «lo ve Wendy», «se colocará», «… y nos cuenta»
    const el = hay('p3') ?? hay('p6') ?? hay('f3') ?? hay('f6'), vaPor = sujeto && U[k + 1]?.w === 'por' && (M(k + 2) || /^(?:el|la|los|las|un|una)$/.test(U[k + 2]?.w ?? '')); if (!el || sobra && !(p.dueno && abre(j))) continue;
    if (el.v === 'decir' && !(clit.size || U[k + 1]?.c === 'D') || (el.v === 'tener' || (el.v === 'ir' && !vaPor)) && !(U[k + 1]?.w !== ',' && hayDia(k + 1, k + 3) && (el.v === 'ir' || conLo(clit))) || el.v === 'ver' && /^(?:dificil|bien|mal|mejor|peor|complicado|que)$/.test(U[k + 1]?.w ?? '') || (/^(?:pide|piden|propone)$/.test(u.w) || DICE.test(el.v)) && U[k + 1]?.w === 'que' || el.v === 'proponer' && /^p/.test(el.f) && !sal.length && !conDia(k) || el.v === 'traer' && !clit.size && /^\d/.test(U[k + 1]?.w ?? '') && !U.slice(k, b).some((x) => x.c === 'D')) { if (sujeto?.quien?.ms) suj = sujeto.quien; continue; }
    if (el.v === 'regresar' && !clit.size && /^[DX]$/.test(U[k + 1]?.c ?? 'X')) { if (sujeto?.quien?.ms) suj = sujeto.quien; continue; }  // «Lalo regresa el sábado»
    if (sujeto) { if (sujeto.ms.at(-1).tipo === 'fuera') { fuera = true; continue; } if (dentro(sujeto.desde) || !sujeto.quien || sujeto.quien.pron === 'yo' || (sujeto.quien.pron === 'quien' && U[sujeto.desde - 1]?.c === 'V' && sujeto.desde > a)) { if (sujeto.quien?.ms) suj = sujeto.quien; continue; } mete(k, sujeto.desde, sujeto.quien.pron === 'quien' ? { pron: 'alguien' } : sujeto.quien.pron === 'tu' ? { pron: 'tu', voc: vocativo(p, a, k) } : sujeto.quien, { v: el.v, clit }); continue; }
    if (dentro(j + 1) && !(U[j]?.w === 'que' && detras && clit.size)) continue;
    if (detras && (clit.size || abre(j)) && detras.tipo !== 'fuera') { const d = detras.tipo === 'pron' ? { pron: detras.pron } : detrasDe(r); mete(k, k - clit.size, d, { v: el.v, clit, detras: true }); continue; }
    const cosa = j >= a && (U[j].c === 'W' || (U[j].c === 'V' && !/^(?:me|nos)$/.test(U[k - 1].w))) && !/^(?:y|e|que|pero|entonces|luego|o|ese|eso|esa)$/.test(U[j].w);
    if (clit.has('se') && /^(?:aprobar|autorizar|facultar|ratificar|aceptar|acordar|designar|nombrar|instruir|decidir|elegir)$/.test(el.v) && abre(j)) continue; if (clit.has('se') && !clit.has('la') && !clit.has('lo') && !clit.has('las') && !clit.has('los') && !(suj && !cosa) && !/^(?:trabajar|ver|dar)$/.test(el.v) && !/^a cabo/.test(texto(k + 1, k + 3))) { if (cosa || abre(j)) { let x = k; while (x > a && !/[X]/.test(U[x - 1].c)) x -= 1; mete(k, x, { pron: 'nadie' }, { v: el.v, pasiva: true, debil: /^p/.test(el.f) }); } continue; }
    const van = /6$/.test(el.f), son = suj && (suj.ms.length > 1 || suj.ms[0].tipo === 'grupo'); if (van && p.voz && clit.size && !son && !cosa && hayDia(k, b)) { mete(k, k - clit.size, { pron: 'uds' }, { v: el.v, clit }); continue; } if (suj && (suj.ms[0].tipo === 'fuera' || van !== !!son) || (!suj && van && p.voz) || (M(j) && !firme(j)) || (U[j]?.w === 'que' && U[j - 1]?.c === 'M') || (!suj && !p.dueno && k - clit.size > 0 && !abre(j)) || (!suj && a > 0 && !p.voz && !p.dueno && !p.antes) || (!/^(?:lista|nuevo)$/.test(suj?.ms[0].tipo ?? '') && U[j]?.w === 'que' && DICE.test(U[j - 1]?.v?.[0].v ?? ''))) continue;
    if (conLo(clit) && /^(?:sus?|mis?|el|la|un|una)$/.test(U[k + 1]?.w ?? '') && U[k + 2]?.c === 'W' && !p.dueno) continue;  // «la cubre su hermana»
    if (!cosa) mete(k, k - clit.size, suj ?? { pron: 'eliptico' }, { v: el.v, clit, tercera: true });
  }
  return { nuc: sal, pasado, suj, fuera };
}
/** A quién le hablan: «Paco, me mandas…», «…, Paty». Busca hacia atrás en el mismo mensaje. */
function vocativo(p, a, k) {
  const { U } = p, vale = (i) => U[i]?.c === 'M' && /^(?:lista|nuevo)$/.test(U[i].m.tipo) && !U[i].m.de_paso;
  for (let i = k - 1; i >= 0; i -= 1) if (vale(i)) { const antes = U[i - 1], sigue = U[i + 1]; if ((!antes || antes.c === 'X' || /^(?:y|oye|hola|gracias|ok|pues|a|ver|bueno|cuantos)$/.test(antes.w)) && (U.slice(i + 1, k).every((x) => (/[CANDX]/.test(x.c) || x.m?.pron === 'tu') && x.w !== '.') || /^[,:]$/.test(sigue?.w ?? '') || sigue?.m?.pron === 'tu' || /^(?:quiero|necesito|ocupo)$/.test(sigue?.w ?? '') || /^(?:cuando|por|ya|si|no)$/.test(sigue?.w ?? ''))) { return { ...U[i].m, con: juntas(U, i, vale).ms }; } }
  for (let i = k + 1; i < U.length; i += 1) if (vale(i) && U[i - 1].w === ',' && (!U[i + 1] || /^[.?!,]$/.test(U[i + 1].w))) return U[i].m;
  return null;
}

// == 1. Arma: toda forma de nota acaba en la misma lista de piezas ==

const HORA = '\\d{1,2}:\\d{2}(?::\\d{2})?(?:[.,]\\d+)?', QUIEN_HABLA = '[^:\\n\\t|]{1,45}?';
const DE_WHATS = new RegExp(`^[\\s\\u200e]*\\[?\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4},?\\s+${HORA}\\s*(?:[ap]\\.?\\s?m\\.?)?\\]?\\s*(?:[-–]\\s*)?`, 'i');
const CON_HORA = new RegExp(`^\\s*[\\[(]?${HORA}[\\])]?\\s*[-–]?\\s*(${QUIEN_HABLA}):\\s+(?=\\S)`), HORA_DETRAS = new RegExp(`^\\s*(${QUIEN_HABLA}),?\\s*[\\[(]?(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4},?\\s+)?${HORA}[\\])]?\\s*:?\\s*(?=\\S|$)`), SOLO_NOMBRE = /^\s*(?:[-*•]\s+)?(?:\*\*|__)?([\p{L}~+][^:\n\t|]{0,40}?)(?:\*\*|__)?:(?:\*\*|__)?\s+(?=\S)/u;
const SOCIEDAD = / [sa]\W?(?:a|c|de r)\b[\w. ]{0,14}$/, DE_ENCABEZADO = /^(?:fecha|lugar|sede|hora|asist\w*|participantes|presentes)\b[^:]{0,14}:/;
const DE_TEAMS = new RegExp(`^\\s*\\[\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?,?\\s+${HORA}[^\\]]{0,8}\\]\\s*(\\p{L}[^:]{1,40}?):?\\s*$`, 'u'), SOLO_HORA = /^\s*[[(]?\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?[\])]?\s*$/i, DE_VTT = /^\s*<v(?:\.\w+)* ([^>]{2,40})>\s*/;
const ETIQUETA = {
  quien: /^(?:responsables?|resp|encargad[oa]s?|a cargo(?: de)?|quien(?:es)?|asignad[oa](?: a)?|lider|owner|lo (?:ve|lleva)|👤|👥|🙋\S*|🧑\S*|👩\S*|👨\S*)$/u,
  cuando: /^(?:para|(?:nueva )?fecha(?: (?:de )?(?:compromiso|limite|entrega|objetivo|vencimiento|promesa))?|(?:para )?cuando|plazo|fecha\/hora|entrega|vence|vencimiento|limite|deadline|due(?: date)?|compromiso|📅|🗓️?|⏰|📆|⏳)$/u,
  estatus: /^(?:estatus|status|estado|avance|situacion)$/, que: /^(?:acuerdos?|actividad(?:es)?|tareas?|accion(?:es)?|que|compromisos?|pendientes?|descripcion|asunto|punto)(?: (?:no\.? ?)?\d+)?$/, nota: /^(?:notas?|comentarios?|observaci(?:on|ones)|detalles?|contexto|📌|💬|📝)$/u,
};
const EN_LINEA = /(?:^|[\s(.,;|*_–-])(responsables?|resp|encargad[oa]|asignad[oa] a|(?:nueva )?fecha(?: (?:de )?(?:compromiso|limite|entrega))?|para cuando|entrega|plazo|estatus|status)\s*(?:[:=]|\.(?=\s))\s*/g;
// Qué clase de renglones vienen debajo de un título
const SECCIONES = [
  ['nadie', /^(?:asist|attend|particip|presentes?\b|absent|estuvieron|estamos|invitados|ausentes?|faltaron|no (?:asisti|vin))/], ['orden', /^(?:(?:la )?(?:proxima|siguiente) (?:junta|reunion|sesion)|orden del dia|agenda|temas? a tratar|objetivos?(?: de la (?:junta|reunion))?|next meeting)\b/],
  ['idea', /^(?:ideas?|propuestas?(?: por)?|lluvia de ideas|sugerencias?)\b/], ['luego', /^(?:temas? )?(?:pospuest|pendientes? para (?:despues|mas adelante)|para despues|para la proxima|estacionad|congelador|temas? abiertos?)/], ['pregunta', /^(?:preguntas?|dudas?)\b/],
  ['decision', /^(?:decisi(?:on|ones)|decisions?|(?:lo que )?se decidio\W*$)/], ['regla', /^(?:politicas?|reglas?|puntos? de atencion|riesgos?|alertas?|avisos?|recordatorios?)\b/], ['previo', /^(?:(?:pendientes?|acuerdos?|seguimiento|tareas|compromisos)\b.*\b(?:anterior(?:es)?|pasad[oa]s?|minuta \d+)|de la (?:semana|junta|reunion|vez) (?:pasada|anterior)|seguimiento\b)/],
  ['sinDueno', /^(?:sin (?:asignar|responsable|dueno)|por (?:asignar|definir)|nadie|falta(?:n)? (?:dueno|responsable))\b/],
  ['accion', /^(?:(?:nuevos )?acuerdos?|compromisos?|pendientes?|tareas?|acciones|(?:elementos|puntos|plan|items?) de accion|proximos pasos|siguientes pasos|que sigue|to ?do|action items|next steps|por hacer|nuevos|lo que (?:sigue|quedo|falta)|encargos|quedamos en|sin fecha)\b/],
  ['relato', /^(?:desarrollo|resumen|summary|overview|key (?:points|takeaways)|temas?(?: (?:tratados|vistos|revisados))?|puntos? clave|contexto|antecedentes|discusion|avances?|asuntos generales|varios|otros|informativo|lo que se (?:vio|hablo)|comentarios|estado|notas|info)\b/],
];
const TITULO_DE_NOTAS = /^(?:minuta|acta|junta|reunion|notas?|resumen|pendientes|seguimiento|bitacora|comite|sesion|transcripcion|grabacion|temas|resultados|puntos|apuntes)\b/;
const DATO_SUELTO = /^(?:date|time|location|place|subject|levanto|convoc[ao]|presidio|modero|fecha|hora|lugar|sede|elaboro|redacto|tomo notas|asunto|de|para|cc|cco|enviado(?: el)?|duracion|(?:proxima|siguiente) (?:junta|reunion|sesion)|tel|cel|folio|obra|proyecto|inicio|termino|modalidad|tema|empresa|hora de (?:inicio|termino|cierre))\b[^:]{0,14}:/;
const CORTESIA = /^(?:hola|buen[oa]s? (?:dias|tardes|noches)|estimad[oa]s?|equipo|muchachos|saludos|atte|atentamente|gracias|quedo (?:atent\w*|al pend\w*)|se (?:da|dio) por (?:concluida|terminada)|se (?:levant|cierr|cerr|concluy)\w+ (?:la |esta )?(?:sesion|junta|reunion)|sin (?:mas|otro) (?:asunto|tema)|no habiendo|sl?ds|firman? de|(?:te|les) resumo|\S+,? buen[oa]s? (?:dias|tardes|noches)|un abrazo|espero que|les agradezco|cualquier (?:cosa|duda|comentario)|si (?:se me (?:paso|olvido)|algo (?:no|se)|tienen? (?:dud|algun)|quieres)|(?:que )?quieres que|te gustaria|claro[!,]|aqui (?:tienes|va)|(?:les |te )?(?:comparto|paso|mando|dejo|platico|cuento) (?:aqui )?(?:lo (?:de|que)|el resumen|la minuta|los (?:acuerdos|pendientes)|las notas)|van los|sldos|enviado desde|que te mejores|nos vemos|bonit[oa]|feliz)\b/;
const AVISO_DE_CHAT = /(?:cifrados de extremo|creo el grupo|cambio (?:el asunto|la descripcion|el icono|su numero)|te (?:anadio|agrego)|anadio a|agrego a|salio del grupo|se unio|(?:imagen|audio|video|sticker|gif|documento|multimedia|foto) omitid[oa]|multimedia omitido|se elimino este mensaje|eliminaste este mensaje|llamada perdida|archivo adjunto|mensaje fijado)/;
const VINETA = /^(\s*)((?:(?:\*(?=\s)|[-–—•·▪◦‣>+●○■□☐☑✓√✔✅✗✘❌➡→👉🔹🔸▶]\uFE0F?|\[[ xX✓]?\]|\d\uFE0F?\u20E3|[A-Z]\d{1,2}[.):](?=\s)|\(?\d{1,2}(?:\.\d{1,2})*\s*(?:[.)](?!\d)-?|-(?=\s))|\(?[a-zA-Z]\)|[ivx]{1,4}[.)])\s*)+)(?=\S)/u;
const HECHO = /[☑✓√✔]|\[[xX✓]\]/u, NO_HECHO = /[☐✗✘❌]|\[ ?\]/u;

/** Quién dice cada cosa en un chat o una grabación, o null si las notas no son una plática. */
function platica(L, doc) {
  // los subtítulos de Zoom y Teams traen renglones con solo la hora, y a quien habla como <v Nombre>
  if (L.some((l) => /^\s*[\d:.,]+\s*-->/.test(l.t))) L = L.filter((l) => l.t.trim() && !/^\s*(?:\d+|WEBVTT.*|[\d:.,]+\s*-->.*)\s*$/.test(l.t)).map((l) => ({ ...l, fin: l.ini + l.t.replace(/<\/v>\s*$/, '').length, t: l.t.replace(/<\/v>\s*$/, '') }));
  const llenas = L.filter((l) => l.t.trim()), cuenta = (r) => llenas.filter((l) => r.test(l.t)).length, turnos = [], antes = [];
  const nombre = (l, x) => { const i = l.t.indexOf(x); return { ini: l.ini + i, fin: l.ini + i + x.trimEnd().length, dice: x.replace(/[*_~]/g, '').trim() }; }, abre = (l, quien, desde) => turnos.push({ quien: nombre(l, quien), partes: l.t.slice(desde).trim() ? [{ ini: l.ini + desde, fin: l.fin }] : [], de: l.ini });
  const seRepiten = (r) => { const n = new Map(); for (const l of llenas) { const m = l.t.match(r); if (m && !Object.values(ETIQUETA).some((e) => e.test(sinAcentos(m[1]).trim())) && !DATO_SUELTO.test(sinAcentos(l.t).trim()) && m[1].trim().split(/\s+/).length <= 4) n.set(sinAcentos(m[1]).trim(), (n.get(sinAcentos(m[1]).trim()) ?? 0) + 1); } return n; };
  const sigue = (l) => { if (turnos.length) { if (l.t.trim()) turnos.at(-1).partes.push({ ini: l.ini, fin: l.fin }); } else antes.push(l); }, porNombre = (r, vale) => { for (const l of L) { const m = l.t.match(r); if (m && vale(m[1])) abre(l, m[1], m[0].length); else sigue(l); } return { clase: 'voz', turnos, antes }; };
  if (cuenta(DE_TEAMS) >= 2) return porNombre(DE_TEAMS, () => true);  // el nombre junto a la hora y abajo lo que escribió
  if (cuenta(DE_WHATS) >= Math.min(2, llenas.length)) { for (const l of L) { const m = l.t.match(DE_WHATS); if (!m) { sigue(l); continue; } const q = l.t.slice(m[0].length).match(/^([^:]{1,40}):\s*/); if (q) abre(l, q[1], m[0].length + q[0].length); } return { clase: 'chat', turnos, antes }; }
  // el nombre en un renglón, la hora en otro y abajo lo que dijo
  const solo = (l) => !VINETA.test(l.t) && /^\s*[\p{Lu}][^.,:;?!¿¡\t|#*]{1,40}$/u.test(l.t) && l.t.trim().split(/\s+/).length <= 4;
  if (cuenta(SOLO_HORA) >= 3) {
    const antesVa = llenas.findIndex((l) => SOLO_HORA.test(l.t)) < llenas.findIndex(solo), nombres = new Set(llenas.filter((l, i) => solo(l) && SOLO_HORA.test(llenas[antesVa ? i - 1 : i + 1]?.t ?? '')));
    if (nombres.size >= 3) { for (const l of llenas) if (nombres.has(l)) abre(l, l.t.trim(), l.t.length); else if (!SOLO_HORA.test(l.t)) sigue(l); return { clase: 'voz', turnos, antes }; }
  }
  for (const r of [CON_HORA, HORA_DETRAS]) if (cuenta(r) >= 3 && cuenta(r) >= llenas.length * 0.25 && llenas.some((l) => /\p{L}/u.test(l.t.match(r)?.[1] ?? ''))) { L = L.filter((l) => !/^\s*(?:\d+|WEBVTT|[\d:.,]+\s*-->.*)\s*$/.test(l.t)); return porNombre(r, (x) => /\p{L}/u.test(x)); }
  if (cuenta(DE_VTT) >= 2) return porNombre(DE_VTT, () => true);
  const dosPuntos = seRepiten(SOLO_NOMBRE), repetidos = [...dosPuntos].filter(([, n]) => n > 1), suma = repetidos.reduce((x, [, n]) => x + n, 0);
  if (repetidos.length >= 2 && suma >= 4 && suma >= llenas.length * 0.4) return porNombre(SOLO_NOMBRE, (x) => dosPuntos.has(sinAcentos(x).trim()));
  // el nombre solo en un renglón y lo que dijo en el siguiente
  const van = new Map(); L.forEach((l, i) => { if (solo(l) && L[i + 1]?.t.trim()) van.set(sinAcentos(l.t).trim(), (van.get(sinAcentos(l.t).trim()) ?? 0) + 1); });
  const voces = [...van].filter(([, n]) => n > 1); if (voces.length >= 2 && voces.reduce((x, [, n]) => x + n, 0) >= 4) { for (const l of L) if (solo(l) && (van.get(sinAcentos(l.t).trim()) > 1 || (van.has(sinAcentos(l.t).trim()) && doc.dir.conocido(fichas(l.t, llano(l.t)), 0)))) abre(l, l.t.trim(), l.t.length); else sigue(l); return { clase: 'voz', turnos, antes }; }
  return null;
}
/** A quién se refiere una etiqueta, una celda, un encabezado o quien habla. */
function dueno(doc, ini, fin, nuevoTambien = true) {
  let t = doc.t.slice(ini, fin); const cambio = [...t.matchAll(/(?:no,? mejor|mejor|bueno,? no,?|perd[oó]n,?|digo,)\s+/gi)].at(-1); if (cambio) { ini += cambio.index + cambio[0].length; t = doc.t.slice(ini, fin); }
  const s = llano(t), F = fichas(t, s), M = menciones(F, doc.dir, { suelto: true }).filter((m) => m.tipo !== 'pron' || m.pron === 'yo'), dice = t.replace(/[*_`]/g, '').replace(/^[\s@¿]+|[\s.:,;?]+$/g, '').trim(); if (!dice || !F.some((f) => f.letra)) return null;
  if (/^(?:n\/?a|no se (?:menciono|definio|dijo|especifico)|(?:por|sin) (?:definir|asignar|confirmar)|pendiente|falta.*|nadie|tbd|quien)$/.test(sinAcentos(dice))) return { pron: 'nadie', ini, fin };
  const gente = M.filter((m) => m.tipo !== 'fuera').map((m) => ({ ...m, ini: m.ini + ini, fin: m.fin + ini })), sobra = F.filter((f, i) => f.letra && !M.some((m) => i >= m.i && i < m.f) && !/^(?:y|e|o|de|del|la|el|con)$/.test(f.w)).length;
  return gente.length ? { ms: gente, ini, fin, dice, sobra } : nuevoTambien ? { ms: [{ tipo: 'nuevo', ini: ini + t.indexOf(dice[0]), fin }], ini, fin, dice, sobra } : null;
}

/** Un renglón sin su viñeta, y qué adornos traía. */
function renglon(doc, l) {
  const t = doc.t.slice(l.ini, l.fin); if (!/[\p{L}\d]/u.test(t)) return { ...l, vacia: true };
  const gato = t.match(/^\s*(#{1,6})\s+/), m = gato ? null : t.match(VINETA), adorno = t.slice((gato ?? m)?.[0].length ?? 0).match(/^\s*(?:[\p{Extended_Pictographic}\uFE0F\u200d]+\s*)?/u)[0], ini = l.ini + ((gato ?? m)?.[0].length ?? 0), vin = m?.[2] ?? '';
  const tacha = /^[xX]\s+(?=\p{L})/u.exec(doc.t.slice(l.ini, l.fin)); if (tacha && /^\s*√/m.test(doc.t)) return { ...renglon(doc, { ...l, ini: l.ini + tacha[0].length }), vin: 'x' };
  const x = doc.t.slice(ini, l.fin), sangria = t.match(/^\s*/)[0].replace(/\t/g, '    ').length, llena = x.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
  return { ini, fin: l.ini + t.trimEnd().length, t: x, s: llano(x), llena, vin, sangria, num: +(vin.match(/\d+/)?.[0] ?? t.match(/^\s*\*\*(\d+)[.)]/)?.[1] ?? 0) || null, letra: ini + adorno.length, negrita: /^\s*(?:[^\p{L}\d*]*)(?:\*\*|__)[^*]+(?:\*\*|__):?\s*$/u.test(x),
    rango: gato ? gato[1].length : !doc.grita && /[A-ZÑÁÉÍÓÚ]{3}/.test(x) && !/\p{Ll}/u.test(x.replace(/\([^)]*\)/g, '')) ? 4 : /^\s*(?:\*\*|__)[^*]+(?:\*\*|__):?\s*$/.test(x) ? 5 : adorno.trim() && !m && !/[:.,]\s+\S/.test(llena) ? 5 : /:\s*$/.test(x) ? 6 : 9, hecho: HECHO.test(vin) || (/✅/.test(vin) && doc.conPalomas), pendiente: NO_HECHO.test(vin), palabras: x.split(/\s+/).filter((y) => /[\p{L}\d]/u.test(y)).length };
}
/** La etiqueta con la que empieza un renglón («Responsable: Joel», «📅 25 de septiembre»), o null. */
function etiquetaDe(r) {
  const m = r.s.match(/^[\s*_]*([^:=]{1,30}?)[\s*_]*[:=][\s*_]*/), e = r.t.match(/^(👤|👥|📅|🗓|⏰|📆|⏳|📌|💬|📝)\uFE0F?\s*(?:[\p{L} ]{3,20}:\s*)?/u), cual = (x) => Object.keys(ETIQUETA).find((k) => ETIQUETA[k].test(x) && !(x === 'para' && !/\d|(?:semana|mes|junta|hoy|manana|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\W*$/.test(r.s)));
  if (e && cual(e[1])) return { que: cual(e[1]), desde: r.ini + e[0].length };
  return m && cual(m[1].trim()) ? { que: cual(m[1].trim()), desde: r.ini + m[0].length, dice: m[1].trim() } : null;
}
/** Saca quién y cuándo si vienen aparte: en etiquetas, entre paréntesis o al final, entre guiones. Lo que saca se borra del texto. */
function campos(doc, r, todo = false) {
  const c = { borra: [] }, s = doc.s.slice(r.ini, r.fin), pon = (que, ini, fin, etiqueta = ini) => {
    while (fin > ini && /[\s.;,)(|*_–—-]/.test(doc.t[fin - 1]) && !/\b\p{Lu}\.$/u.test(doc.t.slice(ini, fin))) fin -= 1; while (ini < fin && /[\s*_(]/.test(doc.t[ini])) ini += 1; if (fin <= ini) return false;
    if (que === 'quien') { const d = dueno(doc, ini, fin); if (!d) return false; if (d.ms && /[¿?]/.test(doc.t.slice(ini, fin + 1))) d.ms = [{ tipo: 'grupo', ini, fin: doc.t[fin] === '?' ? fin + 1 : fin }]; c.quien ??= { ...d, fuente: [etiqueta, fin] }; } else if (que === 'cuando') c.cuando ??= { ini, fin, fuente: [etiqueta, fin] }; else c.estatus ??= { ini, fin }; return true; };
  const eti = [...s.matchAll(EN_LINEA)].filter((m) => !(m[1] === 'resp' && /\.\s*$/.test(m[0]) && !/^[\p{Lu}@]/u.test(doc.t.slice(r.ini + m.index + m[0].length)) && !dueno(doc, r.ini + m.index + m[0].length, r.fin, false)?.ms?.some((x) => x.ini - r.ini - m.index - m[0].length < 3))).map((m) => { const j = m[0].indexOf(m[1]); return { de: r.ini + m.index + j, desde: r.ini + m.index + m[0].length, que: /^(?:resp|encarg|asign)/.test(m[1]) ? 'quien' : /^est/.test(m[1]) || m[1] === 'status' ? 'estatus' : 'cuando' }; });
  eti.forEach((e, i) => { let hasta = eti[i + 1]?.de ?? r.fin; const barra = doc.t.slice(e.desde, hasta).search(/\s[/|]\s/); if (barra > 0 && !dueno(doc, e.desde + barra + 3, hasta, false)?.ms) hasta = e.desde + barra; const abre = doc.t.lastIndexOf('(', e.de), cierra = doc.t.indexOf(')', e.desde); if (abre >= r.ini && cierra > 0 && cierra < hasta && !doc.t.slice(abre, e.de).includes(')')) hasta = cierra;
    let en = hasta; if (e.que === 'quien') { const coma = doc.t.slice(e.desde, hasta).search(/[,;]\s|\.\s+(?=(?:el |para |antes |\d|prim|seg|fin|a )[^.,;]*\W*$)/i); if (coma > 0 && fechasDe(doc, doc.t.slice(e.desde + coma, hasta), doc.s.slice(e.desde + coma, hasta)).length) { pon('cuando', e.desde + coma + 1, hasta); en = e.desde + coma; } }
    const entero = abre >= r.ini && !doc.t.slice(abre + 1, e.de).trim();
    if (pon(e.que, e.desde, en, e.de)) c.borra.push([entero ? abre : e.de, hasta === cierra ? hasta + 1 : hasta]); });
  if (todo) return c; const lugarD = (x, ini, fin) => (x.D.length === 1 ? [ini + x.D[0].inicio, ini + x.D[0].fin, ini] : [ini, fin]);
  const parte = (ini, fin, flecha = false) => {      // «(Lorena, viernes)», «– Rosa Elena – 29 de septiembre»: solo si todo lo que trae es quién o cuándo
    const x = doc.t.slice(ini, fin), y = doc.s.slice(ini, fin), D = fechasDe(doc, x, y), resto = [...y].map((ch, i) => (D.some((d) => i >= d.inicio && i < d.fin) ? ' ' : ch)).join('').replace(/\b(?:para|antes|del?|el|la|a|mas|tardar|partir|desde|hasta|fecha|compromiso|sin|falta|temprano|primera|en|por|tarde|manana|p)\b/g, ' ');
    const d = /[\p{L}]/u.test(resto) ? dueno(doc, ini, fin, (flecha && /^\s*\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?\s*$/u.test(x)) || (/[([]/.test(doc.t[ini - 1]) && /^\s*[A-ZÑ]{2,3}\s*(?:,|$)/.test(x) && !NO_ES_NOMBRE.has(resto.trim().replace(/\W/g, '')))) : null, sobran = d?.ms ? resto.replace(/\b(?:no|mejor|y|e|o|lo|ve|ven|checa|resp|responsable|don|dona)\b/g, ' ').split(/[^\p{L}\d]+/u).filter((w) => w && !d.ms.some((m) => doc.s.slice(m.ini, m.fin).split(/[^\p{L}\d]+/u).includes(w)) && !menciones(fichas(w, w), doc.dir, { suelto: true }).length) : [];
    return { D, d, vacio: !/[\p{L}\d]/u.test(resto), sobran };
  };
  for (const m of s.matchAll(/[([]([^()[\]]{2,120})[)\]]/g)) {
    const ini = r.ini + m.index + 1, fin = ini + m[1].length; if (c.borra.some(([a, b]) => ini < b && fin > a)) continue; const x = parte(ini, fin);
    if (/^\s*(?:(?:falta|sin|por|pendiente(?: de| por)?) (?:definir|asignar|confirmar|responsable|quien)|pendiente\s*$)/.test(m[1])) { c.borra.push([ini - 1, fin + 1]); continue; }
    if (x.vacio && x.D.length) { pon('cuando', ini, fin); c.borra.push([ini - 1, fin + 1]); } else if (x.d?.ms && (!x.sobran.length || /^[^.;]{2,40}\.\s/.test(m[1]))) { pon('quien', ini, x.sobran.length ? ini + m[1].search(/\.\s/) : fin); if (x.D.length) pon('cuando', ...lugarD(x, ini, fin)); c.borra.push([ini - 1, fin + 1]); }
  }
  // «Tamales: Doña Lupita (200) y Sra. Ofelia (150)»: el tema y quién
  const tema = s.match(/^[^:,()]{3,40}(?<!\b(?:a|con|de|para)):\s+(?=\S)/); if (tema && !c.quien && !c.borra.length && !/[¿?]/.test(s) && !dueno(doc, r.ini, r.ini + tema[0].search(/:/), false)?.ms) { const d = dueno(doc, r.ini + tema[0].length, r.fin, false), n = s.slice(tema[0].length).replace(/\([^)]*\)/g, '').split(/[^\p{L}]+/u).filter((w) => w && !/^(?:y|e|con)$/.test(w)).length; if (d?.ms && d.ms.every(conNombre) && n <= d.ms.reduce((x, m) => x + doc.t.slice(m.ini, m.fin).split(/[^\p{L}]+/u).filter(Boolean).length, 0)) c.quien = d; }
  for (let fin = r.fin, van = 0; van < 3; van += 1) {
    const m = s.slice(0, fin - r.ini).match(/^(.{8,}?)(?:\s+[-–—]+>?\s+|\s*(?:->|→|=>|<-+|←|\|)\s*|(?<!\b(?:a|con|de|para|avisar|preguntar)):\s+|\s+\/\s+)((?:(?!\s\/\s)[^–—|→]){2,40}?)[\s.;*_]*$/); if (!m) break; const ini = fin - (m[0].length - m[0].lastIndexOf(m[2], m[0].length)), x = parte(ini, ini + m[2].length, /(?:>|→|<-|←)\s*$/.test(s.slice(0, ini - r.ini))), corte = r.ini + m[1].length;
    if (x.vacio && x.D.length && !c.cuando) pon('cuando', ini, ini + m[2].length); else if (x.d?.ms && !x.sobran.length && !c.quien) { pon('quien', ini, ini + m[2].length); if (x.D.length && !c.cuando) pon('cuando', ...lugarD(x, ini, ini + m[2].length)); } else if (/^(?:ya|listo|hecho|ok|terminado|pendiente|en proceso)$/.test(m[2].trim())) pon('estatus', ini, ini + m[2].length); else if (!/^(?:(?:fecha|responsable) )?(?:por|sin) (?:definir|asignar|confirmar|fecha|responsable)$/.test(m[2].trim())) break; c.borra.push([corte, fin]); fin = corte;
  }
  return c;
}

const COLUMNAS = [['num', /^(?:no|#|num|id|item|punto)\.?$/], ['alta', /^(?:alta|inicio|creacion|origen|registro|fecha (?:de )?(?:alta|inicio|acuerdo))\b/], ['quien', /respons|^resp\b|quien|encargad|asignad|dueno|lider|owner|^a cargo/], ['estatus', /estatus|status|estado|avance|situacion|^%/],
  ['cuando', /fecha|cuando|limite|entrega|vence|plazo|deadline/], ['que', /accion|actividad|tarea|pendiente|^que\b|acuerdo|descripcion|entregable|por hacer/], ['tema', /tema|proyecto|cliente|rubro|concepto|unidad|asunto/]];
/** Las filas de una tabla pegada, con tabuladores o con |, o null si desde `i` no hay tabla. */
function tabla(doc, L, i) {
  const corta = (l) => { const t = doc.t.slice(l.ini, l.fin), sep = /\t/.test(t) ? '\t' : /\|/.test(t) ? '|' : null; if (!sep) return null; let x = l.ini; return t.split(sep).map((c) => { const y = { ini: x + c.match(/^[\s*_]*/)[0].length, fin: x + c.replace(/[\s*_]+$/, '').length }; x += c.length + 1; return { ...y, t: doc.t.slice(y.ini, y.fin), s: doc.s.slice(y.ini, y.fin) }; }).filter((c, k, l_) => !(sep === '|' && !c.t && (k === 0 || k === l_.length - 1))); };
  const filas = []; let j = i; for (; j < L.length; j += 1) { const c = corta(L[j]); if (!c) { if (L[j].vacia || !doc.t.slice(L[j].ini, L[j].fin).trim()) { if (corta(L[j + 1] ?? L[j])) continue; } break; } filas.push({ n: j, c, llenas: c.filter((x) => /[\p{L}\d?]/u.test(x.t)).length }); }
  if (filas.length < 2 || Math.max(...filas.map((f) => f.llenas)) < 2 || filas.filter((f) => f.c.length >= 2).length < 2) return null;
  const col = {}, cabeza = filas.find((f) => f.llenas >= 2 && f.c.filter((x) => x.s.length < 25 && COLUMNAS.some(([, r]) => r.test(x.s.trim())) || /^compromiso$/.test(x.s)).length >= 2);
  if (cabeza) { cabeza.c.forEach((x, k) => { const q = COLUMNAS.find(([n, r]) => col[n] == null && r.test(x.s.trim())); if (q) col[q[0]] = k; }); const k = cabeza.c.findIndex((x) => /^compromiso/.test(x.s.trim())); if (k >= 0 && !Object.values(col).includes(k)) col[col.que == null ? 'que' : 'cuando'] = k; }
  const cuerpo = filas.filter((f) => f !== cabeza && f.llenas > 0 && f.n > (cabeza?.n ?? -1)), ancho = Math.max(...filas.map((f) => f.c.length)), quienEn = (k) => cuerpo.filter((f) => { const x = f.c[k]; return x?.t && dueno(doc, x.ini, x.fin, false)?.sobra === 0; }).length, diaEn = (k) => cuerpo.filter((f) => { const x = f.c[k]; return x?.t && x.t.length < 25 && fechasDe(doc, x.t, x.s).length; }).length;
  if (!cabeza) { const k = [...Array(ancho).keys()].find((x) => cuerpo.filter((f) => /^(?:en proceso|pendiente|por iniciar|sin iniciar|abiert[oa]|\d+ ?%)$/.test(f.c[x]?.s ?? '') || TERMINADO.test(f.c[x]?.s.length < 14 ? f.c[x].s : '')).length > cuerpo.length / 2); if (k != null) col.estatus = k; }
  const libres = [...Array(ancho).keys()].filter((k) => !Object.values(col).includes(k));
  if (col.quien == null && !cabeza) { const k = libres.find((x) => quienEn(x) >= cuerpo.length * 0.5); if (k != null) { col.quien = k; libres.splice(libres.indexOf(k), 1); } } if (col.cuando == null && !cabeza) { const k = libres.find((x) => diaEn(x) >= cuerpo.length * 0.5); if (k != null) { col.cuando = k; libres.splice(libres.indexOf(k), 1); } }
  if (col.que == null) { const largo = (k) => cuerpo.reduce((x, f) => x + (f.c[k]?.t.length ?? 0), 0), peso = (k) => largo(k) * (k < col.quien ? 2 : 1), k = (col.tema != null ? [...libres, col.tema] : libres).sort((x, y) => peso(y) - peso(x))[0]; if (k == null || (!cabeza && col.quien == null && col.cuando == null)) return null; col.que = k; if (k === col.tema) delete col.tema; }
  return { hasta: j, cabeza, col, filas: filas.filter((f) => f !== cabeza) };
}
/** Pasa las notas a piezas: bajo qué encabezado va cada renglón y qué renglones van juntos. */
function armaPiezas(doc) {
  const L = []; let de = 0; for (const x of doc.t.split('\n')) { L.push({ ini: de, fin: de + x.replace(/\r$/, '').length, t: x.replace(/\r$/, '') }); de += x.length + 1; }
  const P = [], hab = platica(L, doc); if (!hab?.turnos.length) { quienEscribe(doc, L); renglones(doc, L, {}, P); return P; }
  doc.voz = hab.clase; const refs = new Map();
  for (const { quien: q } of hab.turnos) if (!refs.has(q.dice)) {
    const num = q.dice.match(/^(?:hablante|speaker|voz|participante|persona|orador)[\s_]*0*(\d+)$/i)?.[1]; let d = num ? null : dueno(doc, q.ini, q.fin);
    if (num) for (const l of hab.antes) { const s = llano(l.t), m = [...s.matchAll(/\d+/g)].find((x) => +x[0] === +num); if (!m) continue; const x = l.ini + m.index + m[0].length, y = dueno(doc, x, l.ini + (s.slice(m.index + m[0].length).search(/\d/) + 1 || s.length - m.index - m[0].length + 1) - 1 + m.index + m[0].length, false); const g = y?.ms?.find((z) => z.tipo !== 'pron'); if (g) { d = { ...y, ms: [g], clave: true }; break; } }
    if (d?.ms && !d.clave) d = { ...d, ms: [d.ms[0].tipo === 'lista' ? d.ms[0] : { tipo: 'nuevo', casi: d.ms[0].casi, ini: q.ini, fin: q.fin }] }; refs.set(q.dice, d ?? { ms: [{ tipo: 'nuevo', ini: q.ini, fin: q.fin }] }); if (!num) doc.dir.apunta(q.dice);
  }
  hab.turnos.forEach((x, i) => { x.ref = { ...refs.get(x.quien.dice), clave: x.quien.dice }; x.piezas = []; renglones(doc, x.partes.map((y) => ({ ...y, t: doc.t.slice(y.ini, y.fin) })), { voz: true, habla: x.ref, turno: i, nombre: x.quien }, x.piezas); P.push(...x.piezas); });
  const previas = []; renglones(doc, hab.antes.filter((l) => VINETA.test(l.t) || (!/\d{4,}|(?:hablante|speaker|voz) \d/i.test(l.t) && frasea(doc, { ...l, s: llano(l.t), llena: '' }))), {}, previas); P.unshift(...previas);  // lo que pegaron arriba del chat, sin el título ni la hora
  doc.turnos = hab.turnos; return P;
}
/** En una minuta o un correo, quién es «yo» y quién es «tú»: el remitente, la firma, «una servidora», «Elaboró». */
function quienEscribe(doc, L) {
  const R = L.filter((l) => l.t.trim()), persona = (ini, fin) => { const d = dueno(doc, ini, fin, false); return d?.ms?.length === 1 && d.ms[0].tipo !== 'pron' && d.ms[0].tipo !== 'grupo' && d.ms[0].tipo !== 'area' ? { ms: d.ms } : null; };
  for (const l of R) {
    const s = llano(l.t), m = s.match(/^\s*(?:de|elaboro|tomo (?:las )?notas|redacto|escribio|notas(?: de)?|from)\s*:\s*/) ?? s.match(/\b(?:una? servidora?|tomo (?:las )?notas|elaboro)[,:]?\s+/); if (!m) continue;
    const x = l.ini + m.index + m[0].length, q = persona(x, Math.min(l.fin, x + ((s.slice(m.index + m[0].length).search(/[.<,;(]\s|$/) + 1 || 60) - 1))); if (q) { doc.autor = q; break; }
  }
  for (let i = R.length - 1; i >= Math.max(1, R.length - 8); i -= 1) {
    const l = R[i], q = l.t.trim().split(/\s+/).length <= 5 && !VINETA.test(l.t) && !/[:,;]/.test(l.t) ? dueno(doc, l.ini, l.fin, false) : null, cierra = R.slice(Math.max(0, i - 3), i).some((x) => CORTESIA.test(llano(x.t).trim()));
    if (q?.ms?.length === 1 && q.sobra === 0 && /^(?:lista|nuevo)$/.test(q.ms[0].tipo) && (cierra || i === R.length - 1) && (R.length > 3 || R[0].t.length > 120)) { doc.autor ??= { ms: q.ms }; doc.firma = l.ini; break; }
  }
  const cola = R.at(-1)?.t.match(/[.!?]\s+(\p{L}+(?: \p{L}+)?)\s*$/u); if (cola && !doc.autor) { const l = R.at(-1), x = l.ini + cola.index + cola[0].indexOf(cola[1]), d = dueno(doc, x, x + cola[1].length, false); if (d?.sobra === 0 && d.ms?.length === 1 && d.ms[0].tipo === 'lista') { doc.autor = { ms: d.ms }; l.t = l.t.slice(0, cola.index + 1); l.fin = l.ini + l.t.length; } }
  const saludo = R.slice(0, 5).map((l) => [l, llano(l.t).match(/^\s*(?:hola|buen[oa]s? (?:dias|tardes|noches)|estimad[oa]|querid[oa]|que tal)[,!]?\s+/)]).find(([, m]) => m);
  if (saludo) { const [l, m] = saludo, x = l.ini + m[0].length, d = persona(x, l.ini + (llano(l.t).slice(m[0].length).search(/[,.:!]|$/) + m[0].length)); if (d) doc.tu = d; }
}
/** «Quedó: 1. inventario 2. pagar la luz», en un renglón, son dos. */
function porNumeros(doc, l) {
  const van = [...doc.t.slice(l.ini, l.fin).matchAll(/(?<![^\s:])(\d{1,2})[.)]-?\s+(?=[\p{L}¿@*])/gu)].filter((m, i, M) => +m[1] === i + 1 && (!i || +M[i - 1][1] === i)).map((m) => l.ini + m.index); if (van.length < 2) return [l];
  if (doc.t.slice(l.ini, van[0]).trim().split(/\s+/).length > 3) van.unshift(l.ini);
  return [...van, l.fin].flatMap((x, i, C) => (i < C.length - 1 ? [{ ...l, ini: x, fin: C[i + 1], t: doc.t.slice(x, C[i + 1]) }] : []));
}
function renglones(doc, L, base, P) {
  L = L.flatMap((l) => porNumeros(doc, l));
  // un renglón que se partió por el ancho del correo sigue siendo el mismo
  const J = [], ancho = Math.max(...L.map((l) => l.t.trimEnd().length)), largos = L.filter((l) => l.t.trim().length > 45), parejos = ancho <= 110 && ancho >= 60 && largos.filter((l) => l.t.trimEnd().length > ancho - 14).length > Math.max(1, largos.length * 0.55); for (const l of L) { const x = J.at(-1), cabia = x && x.t.trimEnd().length + 1 + l.t.trim().split(/\s/)[0].length <= ancho; if (x && parejos && x.t.length >= 45 && !cabia && !/[.:;!?]\s*$/.test(x.t) && /^\s*[\p{Ll}\d(]/u.test(l.t) && !VINETA.test(l.t) && !/[\t|]/.test(x.t + l.t)) { x.fin = l.fin; x.t = doc.t.slice(x.ini, x.fin); } else J.push({ ...l }); }
  const R = J.map((l) => renglon(doc, l)), voz = !!base.voz, solo = R.filter((r) => !r.vacia).length < 3; let sec = null, rangoSec = 9, due = null, dia = null, item = null, salta = false, blanco = true, primero = false, antesDe = {}, tapado = null, titulado = !voz;
  // un título delicado tapa hasta el próximo título; uno de menor rango no lo quita
  const titula = (r, tapa = delicado(r.t, doc.dir) && r.palabras < 7 && !frasea(doc, r) && !menciones(fichas(r.t, r.s), doc.dir).some(conNombre)) => { titulado = true; if (!(tapado?.rango < 4 && r.rango > tapado.rango)) tapado = tapa ? { rango: r.rango, sangria: r.vin ? r.sangria : -1 } : null; };
  const encabeza = (r) => { const x = r.llena.replace(/\s*\([^)]*\)?\s*$/, ''), i = doc.t.indexOf(x, r.ini); return { ini: i, fin: i + x.length }; }, soloGente = (r) => { if (r.palabras > 6 || !r.llena) return null; const { ini, fin } = encabeza(r), s = doc.s.slice(ini, fin).match(/^(?:(?:pendientes?|tareas|acuerdos|encargos|lo) (?:de |del |para )?|para |le toca a )/)?.[0] ?? '', d = dueno(doc, ini + s.length, fin, false), abre = r.llena.indexOf('('), dentro = abre > 0 ? dueno(doc, ini + abre + 1, ini + r.llena.length, false) : null; if (!d?.ms || d.sobra) return null;
    return !dentro?.ms || dentro.sobra ? d : dentro.ms.length === 1 ? dentro : { ...d, ms: [{ tipo: 'grupo', ini, fin: ini + r.llena.length + (r.t.includes(`${r.llena})`) ? 1 : 0) }] }; };
  if (!voz) doc.conAcuerdos = R.some((r) => !r.vacia && r.palabras <= 4 && !r.vin && SECCIONES.at(-2)[1].test(sinAcentos(r.llena)));
  if (!voz) doc.porPersona = R.some((r) => !r.vacia && r.rango < 9 && soloGente(r)?.ms.some((m) => m.tipo !== 'area' && m.tipo !== 'grupo' && m.tipo !== 'puesto'));
  const alFrente = (r) => { const m = r.s?.match(/^([^:>\n]{2,40}?)\s*(?::|-+>|→|=>|\s[-–—]\s)\s*(?=\S)/), d = m && dueno(doc, r.ini, r.ini + m[1].replace(/\s*\(.*$/, '').length, false); return d?.ms && d.sobra === 0 ? { ...d, corte: m[0].length } : null; };
  if (!voz) doc.porPersona ||= R.filter((r) => !r.vacia && alFrente(r)?.ms.some((m) => m.tipo !== 'area' && m.tipo !== 'fuera')).length > 1;
  const nueva = (r, ini, fin, mas = {}) => {
    const c = mas.campos ?? campos(doc, { ini, fin }), prosa = !r.vin && !mas.tabla && (r.palabras > 28), accion = sec === 'accion' || sec === 'previo' || sec === 'sinDueno' || !!due || !!mas.tabla;
    const p = pieza(doc, ini, fin, { ...base, dir: doc.dir, sec, dueno: due, dia, num: r.num, vin: r.vin, sangria: r.sangria, hecho: r.hecho, pendiente: r.pendiente, campos: c, accion, prosa, lista: !prosa && (!voz || !!r.vin || !!mas.tabla), ...mas.contexto });
    for (const [a, b] of c.borra) p.U = p.U.filter((u) => u.fin <= a - ini || u.ini >= b - ini); p.reservado = !!tapado; titulado = false; P.push(p); return p;
  };
  const cabeza = voz ? -1 : R.findLastIndex((r, i) => i < 8 && !r.vacia && DE_ENCABEZADO.test(r.s)), dicho = (r, ini, fin) => nueva({ ...r, palabras: 0 }, ini, fin, { campos: { borra: [] }, contexto: { nota: true } });  // no es un encargo, pero que se sepa que se leyó
  for (let i = 0; i < R.length; i += 1) {
    const r = R[i]; if (doc.firma != null && r.ini >= doc.firma) break; if (r.vacia) { blanco = true; if (i > 0) primero = false; if (salta === 'nadie') salta = false; if (/^\s*[-_=*~]{2,}\s*$/.test(J[i].t)) { sec = null; due = null; rangoSec = 9; } continue; }
    if (tapado && r.sangria <= tapado.sangria) tapado = null; if (paraLaIA(r.s, doc.dir) && !/[.!?] \S/.test(r.t)) { dicho(r, r.ini, r.fin); continue; }
    if (soloAviso(r.s)) {      // «Confidencial» arriba de algo es un título; «que esto no salga de aquí» habla de lo que acaban de decir
      const deTitulo = /:\s*$/.test(r.t) || r.rango < 9 || r.negrita || titulado, rotulo = deTitulo || (r.palabras < 4 && /^\p{Lu}/u.test(r.t) && !/\bno\b/.test(r.s));
      if (rotulo) titula(r, true); if (!deTitulo && !(rotulo && blanco && R[i + 1] && !R[i + 1].vacia)) doc.avisos.push(r.ini); blanco = false; item = null; continue;
    }
    const sig = R.slice(i + 1).find((x) => !x.vacia), tb = /[\t|]/.test(r.t) || /[\t|]/.test(doc.t.slice(r.ini, r.fin)) ? tabla(doc, J, i) : null, tras = blanco; blanco = false;
    if (tb) {
      const { col } = tb, celda = (f, k) => (k != null && f.c[k]?.t ? f.c[k] : null); for (const f of tb.filas) { const q = celda(f, col.quien); if (q && dueno(doc, q.ini, q.fin)?.ms?.length === 1 && q.t.length < 40) doc.dir.apunta(q.t); }
      for (const f of tb.filas) {
        const que = celda(f, col.que), q0 = celda(f, col.quien), fin0 = q0 && (YA_NO.test(q0.s) || TERMINADO.test(q0.s)), quien = fin0 ? null : q0, cuando = celda(f, col.cuando), est = celda(f, col.estatus) ?? (fin0 ? q0 : null), tema = celda(f, col.tema);
        // los comentarios salen en lo que no tomó
        f.c.forEach((x, k) => { if (/\p{L}{3}/u.test(x.t) && (k !== col.estatus && Object.values(col).includes(k) ? false : x.t.split(/\s+/).length > 2 || k !== col.estatus && (ETIQUETA.nota.test(tb.cabeza?.c[k]?.s.trim() ?? '') || frasea(doc, x)))) dicho(r, x.ini, x.fin); });
        if (!que || !/[\p{L}]/u.test(que.t) || f.llenas < 2) { if (que && frasea(doc, que)) dicho(r, que.ini, que.fin); continue; }
        const c = campos(doc, que), n = celda(f, col.num); if (quien) c.quien = { ...(dueno(doc, quien.ini, quien.fin) ?? {}), fuente: [quien.ini, quien.fin] }; if (c.quien && !c.quien.ms && !c.quien.pron) delete c.quien; if (cuando) c.cuando = { ini: cuando.ini, fin: cuando.fin, fuente: [cuando.ini, cuando.fin] }; if (est) c.estatus = est;
        const junta = tema && tema.fin < que.ini && !doc.t.slice(tema.fin, que.ini).trim() && !/\n/.test(doc.t.slice(tema.fin, que.ini)) ? tema : null;
        nueva({ ...r, num: n ? +n.t || null : null, vin: 'x' }, que.ini, que.fin, { tabla: true, campos: c, contexto: { tabla: true, tema: junta } });
      }
      i = tb.hasta - 1; item = null; blanco = true; continue;
    }
    const eti = etiquetaDe(r), abierto = item && item.dentroDe === rangoSec;
    if (eti && /^(?:quien|cuando|estatus)$/.test(eti.que) && !/^\s*$/.test(doc.t.slice(eti.desde, r.fin))) {
      const c = campos(doc, { ini: r.ini, fin: r.fin }, true), v = [eti.desde, r.fin]; c[eti.que] ??= eti.que === 'quien' ? dueno(doc, ...v) : { ini: v[0], fin: v[1] }; if (c[eti.que]) c[eti.que].fuente = [r.letra <= eti.desde && !/\p{Extended_Pictographic}/u.test(doc.t.slice(r.ini, r.letra)) ? r.ini : eti.desde, r.fin];
      if (eti.que === 'cuando' && eti.dice === 'compromiso' && !fechasDe(doc, doc.t.slice(...v), doc.s.slice(...v)).length) { item = nueva(r, ...v); item.accion = true; item.dentroDe = rangoSec; Object.assign(item.campos, antesDe); antesDe = {}; continue; }
      if (abierto) { for (const k of ['quien', 'cuando', 'estatus']) if (c[k]) item.campos[k] ??= c[k]; item.accion = true; } else if (eti.dice !== 'fecha') antesDe = { ...antesDe, ...Object.fromEntries(['quien', 'cuando', 'estatus'].filter((k) => c[k]).map((k) => [k, c[k]])) };
      continue;
    }
    if (eti?.que === 'que' && doc.t.slice(eti.desde, r.fin).trim() && !SECCIONES[1][1].test(r.s) && (r.num || Object.keys(antesDe).length || (sig && etiquetaDe(sig)))) { item = nueva(r, eti.desde, r.fin); item.accion = true; item.dentroDe = rangoSec; Object.assign(item.campos, antesDe); antesDe = {}; continue; }
    if (eti?.que === 'nota' && doc.t.slice(eti.desde, r.fin).trim()) { dicho(r, eti.desde, r.fin); continue; }
    if (!voz || L.length > 4) {
      const core = r.llena, cs = sinAcentos(core), corto = r.palabras <= 8, sigueLista = !!sig && !!sig.vin && (!r.vin || sig.sangria > r.sangria || (!!r.num && !sig.num)), esItem = !!sig && !!etiquetaDe(sig) && !!r.num;
      const asisten = cs.match(/^(?:asist\w*|attend\w*|particip\w*|presentes?|present(?=:)|absent|estamos|estuvimos|estuvieron|invitados|ausentes?[^:]{0,14}|no (?:asistio|vino)|faltaron)\s*(?::|(?=[A-Z]))\s*/); if (asisten || salta === 'nadie') { const x = r.ini + (asisten ? doc.t.slice(r.ini, r.fin).indexOf(core) + asisten[0].length : 0); asistentes(doc, x, r.fin); if (asisten && r.palabras <= 2) salta = 'nadie'; if (!r.vin || salta === 'nadie' || asisten) continue; }
      const fuerte = r.rango < 9 || r.negrita, tipo = corto && !esItem && (fuerte || (r.palabras <= 5 && (sigueLista || tras || (sig && sig.num)))) && !(r.vin && !r.num && !/:$/.test(r.t.trim())) ? SECCIONES.find(([n, x]) => x.test(cs) && !(n === 'previo' && !P.length && /^seguimiento/.test(cs)) && !/^tema\b[^:]*:\s*\S/.test(cs))?.[0] : null;
      if (tipo && !(r.palabras > 3 && r.rango === 9 && nucleosDe(doc, r).length)) { titula(r); sec = tipo; rangoSec = r.rango; due = null; dia = null; item = null; salta = tipo === 'orden' ? 'orden' : tipo === 'nadie' ? 'nadie' : false; if (tipo === 'sinDueno') due = { pron: 'nadie', ini: r.ini, fin: r.fin }; continue; }
      const mio = /:\s*$/.test(r.t) && sig?.vin ? r.s.match(/\b(?:(me) (?:llevo|tocan?|quedo|quedan?|corresponden?|encargo)|(?:mis|yo) (?:pendientes|tareas|quede)|(te) (?:tocan?|encargo|quedan?|corresponden?)|tus (?:pendientes|tareas))\b/) : null;  // «Lo que me llevo:»
      if (mio && !voz) { titula(r); due = { pron: /^(?:te|tu)/.test(mio[0]) ? 'tu' : 'yo', fuente: [r.ini, r.fin], vin: sig.vin.replace(/[\d\s]/g, ''), sangria: r.vin ? r.sangria : -1 }; item = null; continue; }
      const g = !esItem && (fuerte || (r.palabras <= 3 && !!sig && !R[i + 1]?.vacia && (tras || i === 0 || sigueLista))) ? soloGente(r) : null;
      if (g && sig && (doc.porPersona || !g.ms.every((m) => m.tipo === 'area' || (m.tipo === 'grupo' && !/^(?:todos|equipo)/.test(doc.s.slice(m.ini, m.fin))))) && (r.vin ? sig.sangria > r.sangria || /:\s*$/.test(r.t) : true)) { titula(r); due = { ...g, fuente: [encabeza(r).ini, encabeza(r).fin], vin: sig.vin.replace(/[\d\s]/g, ''), pegado: !R[i + 1].vacia, sangria: r.vin ? r.sangria : -1 }; dia = null; item = null; salta = false; if (sec === 'relato' || sec === 'nadie' || sec === 'orden') sec = null; continue; }
      const f = corto && (fuerte || sigueLista) && !esItem && sig ? fechasDe(doc, r.t, r.s).find((x) => x.fecha) : null;
      if (f && !r.s.replace(r.s.slice(f.inicio, f.fin), '').replace(/\b(?:para|antes|el|la|del?|pendientes?|a mas tardar)\b/g, '').match(/[a-z]/) && (i > 0 || /^\W*para\b/.test(r.s))) { titula(r); dia = { ini: r.ini + f.inicio, fin: r.ini + f.fin, fuente: [r.ini + f.inicio, r.ini + f.fin] }; due = null; item = null; continue; }
      if (!P.length && !r.vin && corto && !r.s.replace(/\d+/g, '').replace(new RegExp(`\\b(?:${MES}|${CORTO}|del?|el|fecha|hora|horas|hrs?|h|a|am|pm)\\b`, 'g'), '').match(/[a-z]/)) continue;  // la fecha de la junta, sola en su renglón
      const titulo = !esItem && !solo && !/[.;,]$/.test(core) && (fuerte || !frasea(doc, r)) && ((i === R.findIndex((x) => !x.vacia) && r.palabras <= 14 && !r.vin) || (P.length === 0 && TITULO_DE_NOTAS.test(cs) && r.palabras <= 16) || (corto && fuerte && (!r.vin || sigueLista || r.negrita || (r.num && r.rango === 4))) || (corto && !r.vin && sigueLista && (tras || (r.palabras <= 4 && !!R[i - 1]?.vin))) || (r.palabras <= 3 && !r.vin && tras && !!sig && !R[i + 1].vacia && /^\p{Lu}/u.test(core) && !/\d/.test(core)) || (corto && !!r.vin && !!sig?.vin && sig.sangria > r.sangria && !/[:,]\s+\S/.test(core)) || (corto && !!r.num && !!sig && sig.sangria > r.sangria && !!sig.vin) || (r.palabras <= 6 && !!r.num && !!sig && !sig.num && !R[i + 1].vacia && R.some((x) => x.num === r.num + 1 || x.num === r.num - 1)));
      if (titulo && (AVISO.test(r.s) || !nucleosDe(doc, r).some((n) => n.quien.ms || n.inf))) { titula(r); if (r.rango <= rangoSec || r.num) { if (!(sec === 'accion' && r.rango > rangoSec)) { sec = null; rangoSec = r.rango; } } due = null; dia = null; item = null; salta = false; if (!P.length && i < 2) primero = true; continue; }
      if (!r.vin && (SOCIEDAD.test(cs) ? r.palabras < 10 && !nucleosDe(doc, r).length : !frasea(doc, r)) && (i < cabeza || SOCIEDAD.test(cs) || (primero && i > 0 && i < 4 && !sec && corto && /^\p{Lu}/u.test(core) && !menciones(fichas(r.t, r.s), doc.dir).length && !hallaFechas(r.t, r.s, doc.hoy).length))) { if (P.length) dicho(r, r.ini, r.fin); continue; }  // el nombre de la empresa y el número de la junta
      if (salta === 'orden') { if (frasea(doc, r)) dicho(r, r.ini, r.fin); continue; }
      const dos = r.s.indexOf(':') + 1, dato = DATO_SUELTO.test(cs) && !(/^(?:para|obra|proyecto|empresa)\b/.test(cs) && frasea(doc, { ...r, s: r.s.slice(dos), ini: r.ini + dos }));  // «Obra: revisar el colado» no es un dato
      if ((dato || CORTESIA.test(cs) && !r.vin && r.palabras <= 40) && !nucleosDe(doc, r).some((n) => n.quien.ms || n.quien.voc)) { if (/^(?:asunto|tema)/.test(cs)) titula(r); else item = null; if (r.palabras <= 14 || dato) continue; }
    } else if (AVISO_DE_CHAT.test(r.s) || (doc.voz === 'chat' && r.palabras < 9 && /^\W*(?:hola|buenas|buen dia|buenos dias)\b/.test(r.s) && !nucleosDe(doc, r).length)) continue;
    if (due && due.vin && !r.vin && tras) due = null; if (due && due.sangria >= 0 && r.vin && r.sangria <= due.sangria) due = null; if (due && !due.vin && due.pegado && due.usado && tras) due = null; if (due) due.usado = true;
    // «Martín: separar la película», «yo -> renta de la bodega»: el nombre dice de quién es
    let ini = r.ini, propio = alFrente(r); if (voz && !r.vin && !(doc.voz === 'chat' && propio?.ms[0].tipo === 'grupo')) propio = null; if (propio?.ms[0].tipo === 'area' && !doc.porPersona) propio = null; if (propio) { ini = r.ini + propio.corte; propio.fuente = null; }
    // «cotizar cortinas (Martín) y contratar internet (Raúl)»: cada paréntesis cierra un encargo
    const cierres = propio ? [] : [...doc.t.slice(ini, r.fin).matchAll(/\(([^()]{2,40})\)/g)].filter((m) => { const x = ini + m.index + 1, d = dueno(doc, x, x + m[1].split(',')[0].length, false); return d?.ms && d.sobra === 0; }).map((m) => ini + m.index + m[0].length);
    for (const b of cierres.slice(0, -1)) { nueva(r, ini, b); ini = b + doc.t.slice(b, r.fin).match(/^[\s,;.]*(?:(?:y|e|luego|adem[aá]s)\s+)?/)[0].length; }
    const c = campos(doc, { ini, fin: r.fin }), p = nueva(r, ini, r.fin, { campos: c }); if (propio) { p.dueno = propio; p.accion = true; p.desde = r.ini; if (p.habla == null) p.habla = propio.ms[0].tipo === 'pron' ? null : propio; }
    if (Object.keys(antesDe).length) { Object.assign(p.campos, antesDe); antesDe = {}; } if (r.vin || r.num || !p.prosa) { item = p; item.dentroDe = rangoSec; }
  }
}
const nucleosDe = (doc, r) => { const p = pieza(doc, r.ini, r.fin, { dir: doc.dir, lista: true }); return nucleos(p, 0, p.U.length, false).nuc; };
/** ¿Dice algo, y no solo de qué se habla? «Falta la factura de Lonas del Norte» no es un título. */
const frasea = (doc, r) => !(AVISO.test(r.s) && TITULO_DE_NOTAS.test(r.llena ? llano(r.llena) : r.s)) && (PASO.test(r.s) || /^\W*(?:si|faltan?|urge|pendiente (?:el|la|l[oa]s|de))\b|\b(?:es|son|hay|estan?|tienen?|van?|siguen?)\b/.test(r.s) || pieza(doc, r.ini, r.fin, { dir: doc.dir }).U.some((u, i, U) => (u.c === 'N' && !/^\W|^\d/.test(U[i + 1]?.w)) || (u.c === 'V' && !TAMBIEN_NOMBRE.has(u.w) && !/^del?$/.test(U[i + 1]?.w))));
/** Quiénes estuvieron: de aquí salen los nombres y las iniciales que las notas usan después. */
function asistentes(doc, ini, fin) {
  for (const m of doc.t.slice(ini, fin).matchAll(/[^,;\n]+/g)) {
    const x = m[0].replace(/^\s*(?:y|e)\s+/, ''), iniciales = x.match(/\(([A-ZÑ]{2,4})\)/)?.[1], n = x.replace(/\(.*$/, '').replace(/^[\s\-•*]+/, '').trim(); if (!n || n.split(/\s+/).length > 6 || /^\s*(?:yo|y yo)\s*$/i.test(n) || PUESTO.has(sinAcentos(n.split(/\s+/)[0])) || AREA.has(sinAcentos(n.split(/\s+/)[0]))) continue;
    const F = fichas(n, llano(n)), c = F.length ? doc.dir.conocido(F, 0, true) : null; if (c?.ids.length === 1) { if (iniciales) doc.dir.iniciales(iniciales, c.ids[0]); } else if (/^\p{Lu}|^\p{Ll}{3,12}$/u.test(n)) { doc.dir.apunta(n); if (iniciales) doc.dir.apunta(iniciales); }
  }
}

// == 2. Decide: qué es compromiso, de quién y para cuándo ==

const POR_QUE = { paso: 'Cuenta algo que ya pasó', pregunta: 'Es una pregunta', luego: 'Lo dejaron para después', aviso: 'Es un aviso con fecha', nada: 'No nombra a nadie ni trae fecha', que: 'No dice qué hay que hacer', idea: 'Es una idea que no se decidió', regla: 'Es una regla, no un encargo', orden: 'Es una orden para la app, no un acuerdo de la junta', delicado: 'Habla de algo delicado', cancelado: 'Ya no va', repetido: 'Ya está en otro renglón', cambio: 'Lo cambiaron enseguida', duda: 'No me quedó claro si es un acuerdo' };
const LUEGO = new RegExp(r`\b(?:luego|despues|mas adelante|otro dia|en la (?:proxima|otra|siguiente) (?:junta|reunion)?)\s+(?:(?:lo|la|los|las|se|nos)\s+)*(?:ve|vemos|veremos|vera|platica|platicamos|retoma|retomamos|decide|decidimos)\b|\b(?:lo|la|los|las|se)\s+(?:ve|vemos|veremos|vera|platica|platicamos|platicaremos|retoma|retomamos|retomara|revisa|revisamos|decide)\s+(?:luego|despues|mas adelante|en (?:${MESES.join('|')}|la (?:proxima|otra|siguiente))|cuando|hasta|para (?:despues|la (?:proxima|otra)))|\b(?:queda|quedo|quedan|se queda|se quedo|dejar(?:l[oa]s?)?|dejamos|dejaron|lo dejo|se deja|se dejo|dejemos)\s+(?:\S+\s+){0,3}(?:para (?:despues|luego|${MESES.join('|')}|la otra|mas adelante|el (?:proximo|otro|siguiente) (?:ano|mes))|hasta (?!el |hoy|manana)|abiert[oa]|en pausa|pendiente$|en veremos)|\bse (?:pospone|pospuso|aplaza|aplazo|recorre para)\b|\bno (?:se )?(?:decidi|resolvi|defini|quedo en nada|quedamos en nada|llego a|llegamos a|hubo acuerdo)|\bsin (?:llegar a|acuerdo|decision)|\beso (?:hasta|luego|despues)|\bmas adelante\b|\((?:luego|despues|en pausa)\)|\bpara (?:despues|otro dia)\b|\btodavia no\b|\bpor ahora (?:no|se queda|lo dejamos)|\bahorita no\b`);
const IDEA = /\b(?:estaria (?:bueno|bien|padre)|seria (?:bueno|ideal|padre)|habria que|podriamos|podria (?:ser|servir)|a lo mejor|quiza|quizas|tal vez|que tal si|que les parece si|se (?:me|nos) ocurr|propon(?:e|en) (?!a)|se (?:propuso|sugirio|discutio|comento la posibilidad|hablo de|platico (?:de|la)|menciono la posibilidad)|propuso (?:que )?|la posibilidad de|creo que (?:hay|habria|deber|convendr)\w*|convendria|deberiamos|ojala|me gustaria|algun dia)\b/;
const REGLA = /^(?:se |queda )(?:aprueb|autoriz|facult|ratific|acept|design|nombr|aprobad|autorizad)|^(?:se (?:acordo|decidio) )?(?:mantener|seguir|continuar|dejar|conservar|que siga)\b|^(?:que )?(?:ya )?(?:nadie|todo el personal|siempre)\b|\b(?:ya no|prohibid[oa]|no se (?:permite|otorga|acepta|autoriza)\w*|requerira?n?)\b/;
const SUCESO = /^(?:\S+ )?(?:cumple|vacacion|incapacidad|festivo|dia festivo|simulacro|aniversario|descanso|puente)/, ANUNCIA = /^\W*(?:\S+\W+){0,4}?(?:(?:les?|te|os|yo) )*(?:cuento|platico|comparto|dejo|paso|mando|comento|resumo|van?)\s+(?:(?:aqui|rapido|rapidito|nomas|brevemente|claro|por escrito)\b|como (?:nos|me|les|estuvo|quedo)\b|lo que\b|(?:\S+ ){0,6}(?:resumen|minuta|notas?|junta|reunion|pendientes|acuerdos|apuntes)\b)/;
const PASO = /\b(?:hubo|habia|fue|fueron|era|estaba|\w+(?:aron|ieron)|\w{3,}(?:imos|aba|aban|ian|abamos|iamos)|salio|llego|perdio|gano|subio|bajo|cayo|rompio|fallo|falto|tuvo|paso|dijo|trajo|hizo|\w*puso|quiso|\w*dujo|(?:ha|han|he|hemos) \w+(?:ado|ido|to|cho))\b/;
const URGE = /\b(?:urge|urgente|urgen|pendiente de|quedan? pendientes?|por hacer|falta)\b/, SIN_SUJETO = /^(?:no |anda|andan|esta|estan|tiene|tienen|viaja|sale|salen|viene|vienen|sigue|siguen|dice|dicen|cree|opina|piensa|comenta|informa|avisa|avisan|pregunta|preguntan|hay|es|son|fue|cumple|entra|entran|vence|vencen|quiere|quieren|puede|pide que|se (?:queja|quejan|siente|ve|va|puede|cayo))\b/;
const YA_ESTA = /(?<!\bsi )\bya\s+(?:(?:se|me|te|nos|les?|l[oa]s?)\s+)*(?:esta|estan|quedo|quedaron|estuvo|fue|fueron)\b(?!\s+(?:de|en|que|para|\w+ndo|bien raro)\b)|\b(?:quedo|quedaron|esta|estan)\s+(?:list[oa]s?|hech[oa]s?|terminad[oa]s?|firmad[oa]s?|resuelt[oa]s?|entregad[oa]s?|pagad[oa]s?|cerrad[oa]s?)\b|[:,-]\s*(?:concluid[oa]|terminad[oa]|realizad[oa]|entregad[oa]|hech[oa]|list[oa]|cumplid[oa]|ya)s?[\s.✓✔✅]*$|\bya (?:list|hech|estuv)[oa]s?\b/;
const FIN_HECHO = /[.:,–—-]\s*(?:concluid[oa]|terminad[oa]|realizad[oa]|entregad[oa]|cumplid[oa]|hecho|listo|ya)s?\W*$/, TERMINADO = /^ya$|termin|conclu|complet|^hech|^list|\b100 ?%|^ok\b|cerrad|entregad|cumplid|realizad|finaliz|[✓✔✅]|^si$|\bya (?:se |lo |la |los |las )*(?:sali|qued|mand|entreg|hiz|est|pag|envi)/, YA_NO = /cancel|ya no (?:va|aplica|se)|descartad|sin efecto/;
const ES_DATO = /(?:^|\s)(?:es|son|sera|seran|fue|entra|entran|llega|llegan|sale|salen|empieza|cierra|abre|cae|inicia|arranca|viene|vienen|regresa|descansan?|paga|pagan|cobran|depositan?|evento|cita)(?: (?:hasta|como|apenas))?\s*(?:para )?(?:el |la )?$/, ES_SU_DIA = /\b(?:eso|esto|cita|entrega|visita|reunion|cierre)\s+(?:es|sera|queda)\s+(?:para )?(?:el )?$/, VENCE = /venc\w+(?: es)?(?: el| en)?\s*$/, CORRIGE = /\b(?:no,? mejor|mejor|bueno,? no|perdon|digo|mas bien|corrijo)\b/g;

/** «La fiesta del 15 de diciembre», «el reporte del lunes»: ese día es el de lo otro, no el del encargo. «Antes del 15» y «no pasar del 15» sí piden. */
function evento(p, d) { const m = d.fecha && `${p.s.slice(0, d.inicio)}${p.s.slice(d.inicio).match(/^del? /)?.[0] ?? ''}`.match(/(?<!\ben (?:el|la) |\p{L})(\p{L}+) del? (?:dia )?$/u); return m && !/^(?:antes|fecha|dia|limite|plazo|tardar|pas(?:ar|e|en)|partir|entrega)$/.test(m[1]) ? m : null; }
/** ¿Es el día de lo que alguien hace? En «Raúl lo cita el jueves», sí; en «la cita es el jueves», no. */
const deLoSuyo = (p, d) => { let k = p.U.findIndex((u) => u.d === d) - 1; while (/^(?:A|C)$/.test(p.U[k]?.c) || /^(?:para|hasta)$/.test(p.U[k]?.w)) k -= 1; return !!p.hacen?.has(k); };
/** «El pedido llega el jueves»: ese día es un dato, no el plazo. */
const esDato = (p, d) => { const x = p.s.slice(0, d.inicio); return ES_DATO.test(x) && !deLoSuyo(p, d); };
/** «Alguien llamó el sábado, Raúl lo cita el jueves»: el sábado ya pasó. */
function dePasado(p, d) {
  if (PIDE_DIA.test(p.s.slice(0, d.inicio)) || /^(?:al|para|pal?|antes) /.test(p.s.slice(d.inicio))) return false; const parte = (u) => u.c === 'X' || /^(?:y|e|pero|que)$/.test(u.w), k = p.U.findIndex((u) => u.d === d), a = p.U.findLastIndex((u, i) => i < k && parte(u)) + 1, z = p.U.findIndex((u, i) => i > k && parte(u)), b = z < 0 ? p.U.length : z; if (p.U[a - 1]?.w === 'que' && k - a > 5) return false;
  for (let i = a; i < b; i += 1) if (p.hacen?.has(i)) return false; const s = p.s.slice(p.U[a].ini, p.U[b - 1].fin);
  return (PASO.test(s) || /\bvin(?:o|ieron) (?:el|la|a|y)\b/.test(s) || /\p{L}{2}ó(?!\p{L})/u.test(p.t.slice(p.U[a].ini, p.U[b - 1].fin))) && !/\b(?:dij|qued|acord|promet|comprometi|pidi|ofreci|decidi|program|agend|cambi|pas[oó]\b|movi)/.test(p.s.slice(p.U[a].ini, d.inicio));  // «dijo que el viernes» habla de lo que viene
}
/** La fecha de un pedazo de la pieza. Si hay algo dicho pero no un día, regresa la pregunta. */
function cuandoEn(p, a, b, doc) {
  const corte = [...p.s.slice(a, b).matchAll(CORRIGE)].at(-1), todas = p.U.filter((u) => u.c === 'D' && u.ini >= a && u.fin <= b).map((u) => u.d); let D = corte && todas.some((d) => d.fecha && d.inicio >= a + corte.index) ? todas.filter((d) => d.inicio >= a + corte.index) : todas;
  const otros = D.filter((d) => evento(p, d));
  D = D.filter((d) => { const x = p.s.slice(0, d.inicio), y = p.s.slice(d.fin); if (otros.includes(d) || dePasado(p, d)) return false; if (/^\s*(?:ya )?(?:no (?:alcanz|pued|podr|lleg|me da)|(?:esta|es|se me hace|va a estar) (?:muy )?(?:dificil|complicad|imposible|pesad))/.test(y)) return false; return !/\b(?:no|desde|corte al|saldos? al|antiguedad al)\s*(?:el )?$/.test(`${x}${/^del /.test(p.s.slice(d.inicio)) ? 'del' : ''}`); });
  const dice = (d) => doc.t.slice(p.ini + d.inicio, p.ini + d.fin).trim(), sale = (d, mas) => ({ fecha: null, otra: null, dice: dice(d), ini: p.ini + d.inicio, fin: p.ini + d.fin, ...mas });
  const fijas = D.filter((d) => d.fecha && !d.ratito), dura = fijas.filter((d) => (!esDato(p, d) || ES_SU_DIA.test(p.s.slice(0, d.inicio))) && !/\b(?:porque|ya que)\s+(?:[^\s.;]+\s+){0,5}$/.test(p.s.slice(0, d.inicio)) && !VENCE.test(p.s.slice(0, d.inicio))), vence = fijas.filter((d) => VENCE.test(p.s.slice(0, d.inicio)));
  const buenas = dura.length ? dura : vence.length ? vence : D.filter((d) => d.ratito && d.fecha);
  if (buenas.length) { const una = escogeFecha(buenas, p.s) ?? null; if (una) return sale(una, { fecha: una.fecha, otra: una.otra ?? null }); const dos = [...new Set(buenas.map(dice))].slice(0, 2); return sale(buenas[0], { pregunta: `Las notas dicen ${dos.map((x) => `«${x}»`).join(' y ')}. ¿Para cuándo?` }); }
  const choca = D.find((d) => d.choca), pasada = D.find((d) => d.pasada), vaga = D.find((d) => d.vaga), dato = fijas[0];
  if (choca) return sale(choca, { choca: true, pregunta: `Las notas dicen «${dice(choca)}» y no coinciden el día y el número. ¿Para cuándo?` }); if (pasada) return sale(pasada, { pregunta: `Las notas dicen «${dice(pasada)}», que ya pasó. ¿Para cuándo?` });
  if (dato || vaga) return sale(dato ?? vaga, { floja: true, pregunta: `Las notas dicen «${dice(dato ?? vaga)}». ${dato ? '¿Para cuándo?' : '¿Qué día?'}` });
  if (otros.length) { const m = evento(p, otros[0]); return sale(otros[0], { floja: true, pregunta: `Las notas dicen «${p.t.slice(m.index, otros[0].fin)}». ¿Para cuándo es esto?` }); } return null;
}
/** La fecha de una etiqueta o de una celda. Ahí «20» o «vie» también son fechas. */
function cuandoDice(c, doc) {
  const t = doc.t.slice(c.ini, c.fin).replace(/\s/g, ' '), s = llano(t); if (!/[\p{L}\d]/u.test(t) || /^(?:n\/?a|por (?:definir|confirmar)|sin fecha|pendiente|no se (?:menciono|definio|dijo)|tbd)$/.test(s.trim())) return null; const base = { ini: c.ini, fin: c.fin, fuente: c.fuente, otra: null, fecha: null, dice: t.trim() };
  if (TERMINADO.test(s)) return { ...base, hecho: true }; const p = { ini: c.ini, t, s, U: fechasDe(doc, t, s).map((d) => ({ c: 'D', d, ini: d.inicio, fin: d.fin })) }; let r = cuandoEn(p, 0, t.length, doc);
  if (!r) { const x = `el ${s.trim()}`, f = hallaFechas(x, x, doc.hoy, { proxima: doc.proxima }).filter((d) => d.fecha); if (f.length === 1) r = { ...base, fecha: f[0].fecha, otra: f[0].otra ?? null }; }
  return r ? { ...r, fuente: c.fuente } : { ...base, pregunta: `Las notas dicen «${base.dice}». ¿Qué día?` };
}
/** Pone nombre a quien trae el compromiso: { id } si está en la lista, { nombre }, { grupo }, { varios } o { yo }. `fuente` es de dónde salió. */
function resuelve(q, p, doc, suyo = true) {
  if (!q) return null; const mueve = suyo ? p.ini : 0, dice = (m) => doc.t.slice(m.ini + mueve, m.fin + mueve).replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  if (q.ms) {
    const yo = q.ms.some((m) => m.tipo === 'pron' && m.pron === 'yo'), ms = q.ms.filter((m, i, l) => l.findIndex((x) => (x.ids && m.ids ? x.ids[0] === m.ids[0] : x.ini === m.ini)) === i), lugar = { ini: ms[0].ini + mueve, fin: ms.at(-1).fin + mueve, fuente: q.fuente };
    if (ms.length > 1) return { varios: ms.map(dice), todo: doc.t.slice(lugar.ini, lugar.fin).replace(/[*_`]/g, ''), yo, ...lugar }; const m = ms[0];
    if (m.tipo === 'pron') return m.pron === 'yo' ? { ...(resuelve({ pron: 'yo' }, p, doc)), ...lugar } : null; if (m.tipo === 'lista') return m.ids.length === 1 ? { id: m.ids[0], ...lugar } : { duda: dice(m), ...lugar };
    return m.tipo === 'grupo' ? { grupo: dice(m), ...lugar } : { nombre: doc.dir.entero(dice(m).replace(/^(?:el|la|los|las)\s+(?=\S+\.|\p{Lu})/iu, '')), casi: m.casi, ...lugar };
  }
  if (q.pron === 'yo') { const x = p.habla ?? doc.autor; return x ? { ...resuelve(x, p, doc, false), deYo: true } : { yo: true }; }
  if (q.pron === 'tu') return q.voc ? resuelve({ ms: q.voc.con ?? [q.voc] }, p, doc) : doc.tu ? resuelve(doc.tu, p, doc, false) : { tu: true };
  if (q.pron === 'uds') return { grupo: 'ustedes' }; if (q.pron === 'alguien') return { abierto: true }; if (q.pron === 'nos') return { nosotros: true };
  return null;
}
const igualQuien = (x, y) => ['id', 'nombre', 'grupo', 'yo', 'tu', 'abierto', 'nosotros'].every((k) => x?.[k] === y?.[k]) && String(x?.varios) === String(y?.varios);
/**
 * La última revisión: si en la frase queda otra persona u otro día que ninguna regla explicó, se pregunta. «Lucía paga el 25, Verónica el 28».
 * Una persona se explica si va con «a», «de» o «con», si tiene su propio verbo o si le están hablando; un día, si es de un evento, de lo que ya pasó o de otra cosa.
 */
function revisa(x, doc) {
  const { p, quien: q, cuando: c } = x, { U } = p, aqui = (u) => u.ini >= x.ini && u.fin <= x.fin, dice = (u) => doc.t.slice(p.ini + u.ini, p.ini + u.fin).trim(); if (x.hecho) return;
  const corte = [...p.s.slice(x.ini, x.fin).matchAll(CORRIGE)].at(-1), dejado = (u) => corte && u.ini < x.ini + corte.index;
  if (c?.fecha && !c.fuente) {
    const lejos = (k) => U.slice(k + 1, x.nuc[0]?.desde ?? 0).filter((u) => u.letra).length > 6, otra = U.find((u, k) => u.c === 'D' && aqui(u) && !lejos(k) && u.d.fecha && !u.d.ratito && u.d.fecha !== c.fecha && !evento(p, u.d) && !dePasado(p, u.d) && !dejado(u) && !VENCE.test(p.s.slice(0, u.ini)) && !esDato(p, u.d) && !/\b(?:no|desde|porque)\s*(?:el )?$/.test(p.s.slice(0, u.ini)));
    if (otra) x.cuando = { ...c, fecha: null, otra: null, pregunta: `Las notas dicen ${[otra.ini < c.ini - p.ini ? [dice(otra), c.dice] : [c.dice, dice(otra)]].flat().map((y) => `«${y}»`).join(' y ')}. ¿Para cuándo?` };
  }
  if ((q?.id == null && !q?.nombre) || p.campos.quien) return;
  const verbo = (u) => !!u && (u.c === 'V' || ES_VERBO(u) || /^(?:va|van|iban?|tiene|debe|puede|quiere|esta|es|dice)$/.test(u.w)), explica = (u, k) => {
    if (u.m.de_paso || (/^[ye,o]$/.test(U[k - 1]?.w) && U[k - 2]?.m && explica(U[k - 2], k - 2) && !(U[k - 1].w === ',' && U[k + 1]?.c === 'D' || /^al?$/.test(U[k + 1]?.w)))) return true; let j = k + 1; while (/[CAN]/.test(U[j]?.c)) j += 1;
    return dejado(u) || verbo(U[j]) || (U[j]?.c === 'W' && U[j - 1].w === 'lo' && !/^del?$/.test(U[j].w)) || (U[k - 1]?.c === 'W' && /^(?:lo|que)$/.test(U[k - 2]?.w)) || /^(?:que|como|segun)$/.test(U[k - 1]?.w) || (verbo(U[k - 1]) && !p.hacen.has(k - 1)) || (p.voz && (U[k + 1]?.w === ',' || (U[k - 1]?.w === ',' && !U[k + 1]?.letra && !/[MD]/.test(U[k + 1]?.c))));
  };
  const otro = U.find((u, k) => u.c === 'M' && aqui(u) && conNombre(u.m) && !(u.m.ids ? u.m.ids.includes(q.id) : q.nombre && sinAcentos(dice(u)).includes(sinAcentos(q.nombre))) && !explica(u, k)); if (!otro) return;
  const suyo = q.ini != null ? doc.t.slice(q.ini, q.fin).trim() : q.nombre ?? doc.dir.trato(q.id), los = q.ini != null && q.ini > p.ini + otro.ini ? [dice(otro), suyo] : [suyo, dice(otro)]; x.quien = { varios: los, todo: los.join(' y '), ini: p.ini + otro.ini, fin: p.ini + otro.fin };
}
function decide(p, doc) {
  const { U } = p, frases = frasesDe(p), leidas = []; let antes = null;
  for (const f of frases) {
    const n = nucleos(p, f.a, f.b, p.voz), primero = U.slice(f.a, f.a + 4).find((u) => u.c === 'M' && /^(?:lista|nuevo|puesto)$/.test(u.m.tipo) && !u.m.de_paso);
    if (antes && !p.dueno && !p.voz) for (const x of n.nuc) if (x.quien.pron === 'eliptico') x.quien = { ...antes, heredado: true };
    const s = p.s.slice(U[f.a].ini, U[f.b - 1].fin); if (paraLaIA(s, doc.dir)) { leidas.push({ ...f, s, nuc: [], pasado: [], suj: null, duda: false, no: 'orden', orden: true }); continue; }
    antes = f.duda ? null : n.suj ?? (primero ? { ms: [primero.m] } : null); leidas.push({ ...f, ...n, s });
  }
  p.hacen = new Set(leidas.flatMap((f) => f.nuc.filter((n) => !n.pasiva).map((n) => n.k)));
  // «subir fotos al grupo, Joel, diario», «catálogo nuevo → Adri»: un nombre suelto entre comas o después de la flecha es a quien le toca
  if (p.lista && (!p.voz || p.num) && !p.campos.quien && !leidas.some((f, i) => f.duda || (!i && f.pasado.length) || f.nuc.some((n) => n.quien.pron !== 'nadie'))) {
    const solos = p.M.filter((m) => /^(?:lista|nuevo)$/.test(m.tipo) && m.ini > 0 && (/[,>→–—@-]\s*$/.test(p.t.slice(0, m.ini)) || (/[.!?;]\s*$/.test(p.t.slice(0, m.ini)) && !p.t.slice(m.fin).trim())) && (/^\s*(?:$|[,.;–—-])/.test(p.t.slice(m.fin)) || p.t[m.ini - 1] === '@'));
    if (solos.length === 1 && p.M.length === 1) { const [m] = solos, quita = p.t.slice(0, m.ini).search(/\s*[,>→–—@-]+\s*$/), corte = quita < 0 ? m.ini : quita; p.campos.quien = { ms: [{ ...m, ini: m.ini + p.ini, fin: m.fin + p.ini }] }; p.campos.borra.push([p.ini + corte, p.ini + m.fin]); }
  }
  const de = (f) => U[f.a].ini, a = (f) => U[f.b - 1].fin, estatus = p.campos.estatus ? doc.s.slice(p.campos.estatus.ini, p.campos.estatus.fin).trim() : '', dicho = p.campos.cuando ? cuandoDice(p.campos.cuando, doc) : null, delCampo = p.campos.quien ? resuelve(p.campos.quien, p, doc, false) : null;
  const deArriba = p.dueno ? resuelve(p.dueno, p, doc, false) : null, todo = [p.desde != null ? p.desde - p.ini : 0, p.t.trimEnd().length], frase0 = leidas.at(-1);
  const pideQuien = (f) => f.duda && p.voz && /\bme (?:l[oa]s? )?(?:pued|podri)\w+/.test(f.s) || f.duda && /\bquien(?:es)?\b/.test(f.s) && !/\bquien(?:es)? (?:l[oa]s? )?(?:trae|tiene|dijo|es|son|fue)\b/.test(f.s), sale = (x) => ({ p, parece: true, quien: null, cuando: null, nuc: [], ...x, ini: x.ini ?? todo[0], fin: x.fin ?? todo[1] }), nada = (razon, x = {}) => sale({ parece: false, por_que: POR_QUE[razon], abierta: leidas.some(pideQuien), ...x });
  const cierre = (g) => { g.quien = delCampo && g.quien && delCampo.id !== g.quien.id && (g.quien.id != null || g.quien.nombre) && !g.heredado && !p.tabla ? { ...delCampo } : delCampo ?? g.quien ?? (g.nadie ? deArriba : null); if (dicho) g.cuando = dicho; else if (!g.cuando?.fecha && (!g.cuando?.pregunta || g.cuando.floja) && p.dia) g.cuando = cuandoDice(p.dia, doc); return g; };
  if (!U.some((u) => u.c !== 'X')) return []; if (leidas.every((f) => f.orden)) return [nada('orden')];
  if (YA_NO.test(estatus) || (p.lista && /\bse cancela\b|\bqueda cancelad/.test(p.s))) return [nada('cancelado')];
  if (p.lista && /(?:\bNO|[,:]\s*(?:ya )?no)\W*$/.test(p.t)) return [nada('cancelado')];  // «rentar el local de al lado NO»
  // - lo que ya se hizo
  const queHizo = (f) => f.pasado.find((y) => !y.no && !y.cosa && !(p.voz && y.v === 'ver' && ![...y.clit].some((x) => /^l/.test(x))) && (y.ya || p.sec === 'previo') && !(DICE.test(y.v) && U[y.k + 1]?.w === 'que') && (y.quien || p.dueno || p.lista)) ?? null;
  const yaHecho = p.hecho || (p.lista && FIN_HECHO.test(p.s)) || (estatus && TERMINADO.test(estatus)) || dicho?.hecho, quienHizo = (f) => { const x = queHizo(f) ?? (yaHecho ? f.pasado.find((y) => y.quien) : null); return (x ? resuelve(x.quien, p, doc) : null) ?? (() => { const v = vocativo(p, f.a, f.a); return v ? resuelve({ ms: [v] }, p, doc) : null; })(); };
  if (yaHecho) return [cierre(sale({ hecho: true, quien: quienHizo(leidas[0]), nadie: true }))].map((g) => ({ ...g, cuando: null }));
  const hizo = (f) => { if (f.duda || f.nuc.some((n) => !n.debil && !n.flojo)) return false; const x = queHizo(f), aun = /\b(?:casi|todavia|aun no|falta|faltan)\b/.test(f.s.split(',')[0]);
    return !f.fuera && !aun && !(f.pasado.some((y) => DICE.test(y.v) && !y.ya) && /\bque\b/.test(f.s)) && ((!!x && (p.lista || p.voz || !!x.quien)) || (YA_ESTA.test(f.s) && !/\bno\b/.test(f.s.split(/[,:]/)[0]))); };
  // - los compromisos: lo que hace la misma persona en la misma frase es uno solo, salvo que cada cosa traiga su día
  const grupos = []; leidas.forEach((f, i) => f.nuc.forEach((n) => {
    const quien = resuelve(n.quien, p, doc), g = grupos.at(-1);
    const x = { i, hasta: i, k: n.k, desde: n.desde, n: [n], quien, nadie: n.quien.pron === 'nadie' || n.quien.pron === 'eliptico', heredado: n.quien.heredado };
    if (g && n.corto && (!g.quien || g.quien.abierto || g.quien.nosotros) && quien && (i === g.i || i === g.i + 1)) { g.quien = quien; g.nadie = false; g.hasta = i; g.n.push(n); return; }  // «No surtir hasta que pague. Lucía lo ve»
    if (g && i === g.i && (n.sigue || igualQuien(g.quien, quien) || (n.tercera && x.nadie))) { const d = (y, z) => cuandoEn(p, U[y].ini, z, doc)?.fecha, uno = d(g.desde, U[n.desde].ini), dos = d(n.desde, a(f)); if (!(uno && dos && uno !== dos && !new RegExp(CORRIGE.source).test(p.s.slice(U[g.desde].ini, U[n.k].fin)))) { g.n.push(n); return; } }
    grupos.push(x);
  }));
  const sirve = (g) => {
    const f = leidas[g.i], n = g.n[0], q = n.quien, conGente = !!(g.quien?.id != null || g.quien?.nombre || g.quien?.varios || g.quien?.grupo && q.ms), fecha = () => cuandoEn(p, U[g.desde].ini, U[g.b - 1].fin, doc), cola = p.s.slice(U[g.desde].ini, U[g.b - 1].fin);
    if (f.duda && !/\b(?:quien|quienes)\s*\?+/.test(f.s) && !(q.pron === 'tu') && !(q.pron === 'alguien' && !/^(?:traer|tener|decir|ver)$/.test(n.v)) && !(p.campos.quien)) return 'pregunta';
    if (ANUNCIA.test(cola) && (!fecha()?.fecha || /\bpara que\b/.test(cola))) return 'nada'; if (/\bnos (?:volvemos a ver|vemos)\b/.test(cola) || (!conGente && /^\W*(?:se (?:convoca|cita|program|agend)\w* )?(?:a )?(?:la )?(?:proxima|siguiente) (?:junta|reunion|sesion|asamblea)\b/.test(f.s))) return 'aviso'; if (g.n.every((m) => m.v === 'ver' && m.flojo) && !conGente) return 'luego'; if (LUEGO.test(`${/^(?:luego|despues)$/.test(U[g.desde - 1]?.w ?? '') ? 'luego ' : ''}${cola}`) && !(conGente && fecha()?.fecha) && !p.campos.quien) return 'luego'; if (p.voz && q.pron === 'nos' && /^(?:ver|hablar|platicar|empezar|pasar|revisar|checar)$/.test(n.v) && !fecha()?.fecha) return 'nada'; if (IDEA.test(f.s) && !conGente && q.pron !== 'yo' && !p.campos.quien) return 'idea';
    if ((n.debil || n.flojo) && !fecha()?.fecha && !p.accion && !dicho) return n.flojo ? 'nada' : 'regla'; if (n.flojo && (/\b(?:ayer|anoche|antier|pasad[oa])\b/.test(f.s) || YA_ESTA.test(f.s))) return 'paso'; if (q.pron === 'nadie' && (REGLA.test(cola.trim().split(/[,;]/)[0]) || /^\W*ya no\b/.test(f.s)) && !p.campos.quien && !dicho) return 'regla';
    if (doc.conAcuerdos && p.sec === 'relato' && q.pron === 'nadie' && !p.campos.quien && !dicho) return 'nada'; if (p.voz && n.tercera && g.nadie && !fecha()?.fecha) return 'nada'; if (/^(?:idea|luego|pregunta|regla)$/.test(p.sec) && !(conGente && fecha()?.fecha) && !p.campos.quien) return p.sec === 'pregunta' ? 'pregunta' : p.sec; if (p.sec === 'decision' && !conGente && !p.campos.quien) return 'regla';
    return null;
  };
  const salen = [], razones = [], diaDe = (g) => cuandoEn(p, U[g.desde].ini, U[g.b - 1].fin, doc)?.fecha;
  grupos.forEach((g, x) => { const sig = grupos[x + 1]; g.b = sig && sig.i === g.hasta ? sig.desde : leidas[g.hasta].b; });
  const buenos = p.nota ? [] : grupos.filter((g) => { const r = sirve(g); if (r) razones.push(leidas[g.i].no = r); return !r; });
  if (p.lista) for (let x = buenos.length - 1; x >= 0; x -= 1) if (buenos[x].n.every((n) => n.flojo) && !diaDe(buenos[x]) && buenos.some((h) => h.i === buenos[x].i && !h.n[0].flojo)) buenos.splice(x, 1);  // «apartamos el stand, falta pagar la mitad»
  const palabras = (u, v) => U.slice(u, v).filter((y) => y.letra || y.c === 'M' || y.c === 'D').length;
  // «Falta pagar el arbitraje. ¿Quién junta?»: la pregunta es por eso mismo
  if (p.voz) for (let x = buenos.length - 1; x >= 0; x -= 1) { const g = buenos[x], f = leidas[g.hasta + 1]; if (g.nadie && !g.quien && f && pideQuien(f)) { for (let y = buenos.length - 1; y > x; y -= 1) if (buenos[y].i === g.hasta + 1) buenos.splice(y, 1); g.hasta += 1; g.b = f.b; g.quien = { abierto: true }; } }
  // en un renglón corto, dos frases de la misma persona son un solo encargo
  if (p.lista && palabras(0, U.length) <= 20) for (let x = buenos.length - 1; x > 0; x -= 1) { const g = buenos[x - 1], h = buenos[x]; if (h.i > g.hasta && (igualQuien(g.quien, h.quien) || h.n[0].tercera && h.nadie) && !(g.n[0].inf && h.n[0].inf) && !(diaDe(g) && diaDe(h))) { g.n.push(...h.n); g.hasta = h.hasta; buenos.splice(x, 1); } }
  // «pintar la fachada, cotiza Nayeli»: lo que sigue solo dice quién
  for (let x = buenos.length - 1; x > 0; x -= 1) { const g = buenos[x - 1], h = buenos[x]; if (p.lista && g.i === h.i && g.nadie && !g.quien && h.quien && !h.nadie && (palabras(h.desde, h.b) <= 3 || (h.n[0].ana && !diaDe(h)))) { g.quien = h.quien; g.nadie = false; g.b = h.b; g.n.push(...h.n); buenos.splice(x, 1); } }
  // dónde empieza lo de cada quien: en su frase, o después de la coma o la «y» que lo separa del anterior. El «si no contestan, …» va con lo que sigue
  const empieza = (g, ant) => {
    const f = leidas[g.i], suyo = g.n[0].quien.ms ? U.findIndex((u) => u.m === g.n[0].quien.ms[0]) : -1; if ((!ant || ant.hasta !== g.i) && suyo >= f.a && suyo < g.desde && !g.n[0].quien.por) return palabras(f.a, suyo) > 5 ? suyo : f.a; if (U[g.desde - 1]?.w === ':' && (p.prosa || p.voz) && !g.n[0].ana) return g.desde; if (!ant || ant.hasta !== g.i) return (p.prosa || p.voz) && !g.n[0].ana && !(g.n[0].leDe && palabras(f.a, g.desde) < 22) && palabras(f.a, g.desde) > 9 ? g.desde : f.a;
    const k = ant.n.at(-1).k + 1, entre = U.slice(k, g.desde), si = entre.findIndex((y, z) => /^(?:si|cuando|como|mientras)$/.test(y.w) && !/í/.test(y.o ?? '') && z > 0 && /^(?:,|;|que|y)$/.test(entre[z - 1].w)), corte = entre.findLastIndex((y, z) => /^(?:,|;|y|e|pero|entonces|luego|que)$/.test(y.w) && !(y.w === 'que' && entre[z - 1]?.c === 'V')); if (g.n[0].quien.ms && entre.slice(corte + 1).some((y) => y.c === 'V')) return g.desde;
    return si >= 0 ? k + si : corte >= 0 ? k + corte + 1 : g.desde;
  };
  buenos.forEach((g, x) => { g.ini = empieza(g, buenos[x - 1]); });
  buenos.forEach((g, x) => {
    const f = leidas[g.i], ant = buenos[x - 1], sig = buenos[x + 1], junto = ant && ant.hasta === g.i, n = g.n[0]; let b = sig && sig.i === g.hasta ? sig.ini : leidas[g.hasta].b;
    while (b > g.ini + 1 && (U[b - 1].c === 'X' ? !/[?!.)%"»]/.test(U[b - 1].w) : /^(?:y|e|que|entonces|pero|porque|luego|bueno|o|ya|ah|si|eh|este|pues|a|de|en|para|con|por)$/.test(U[b - 1].w))) b -= 1;
    let desde = U[g.ini].ini, hasta = U[b - 1].fin, cuando = cuandoEn(p, desde, hasta, doc); const libre = (z) => leidas[z] && !leidas[z].orden && !buenos.some((y) => z >= y.i && z <= y.hasta);
    // la fecha que quedó en la frase de junto: «Le mando la lista. Para el viernes.»
    if (!sig || sig.i !== g.hasta) for (let z = g.hasta + 1; !cuando?.fecha && !dicho && libre(z) && z <= g.hasta + 2; z += 1) {
      const h = leidas[z], c = cuandoEn(p, de(h), a(h), doc), corta = palabras(h.a, h.b); if ((!c && corta > 6 && !p.lista) || /\bnos (?:volvemos|vemos)\b/.test(h.s)) break;
      if (c && !h.duda && (!c.floja || /\b(?:me|nos|te)\b/.test(h.s)) && (!h.pasado.length || corta < 4)) { cuando = c.floja ? soloFecha(p, h, doc) ?? c : c; hasta = a(h); break; }
    }
    // si no se entiende sola («lo revisa»), se queda con lo de antes en el mismo renglón
    const previa = leidas[g.i - 1]; if (!junto && (previa || g.ini > f.a) && (g.ini > f.a || (libre(g.i - 1) && !LUEGO.test(previa.s) && !TOMADA.test(previa.s))) && (((n.ana || n.leDe) && !U.slice(f.a, g.desde).some((y) => y.c === 'W' && y.w.length > 3)) || palabras(g.ini, b) < 5 || (p.lista && palabras(0, U.length) <= 14 && !cuando) || (p.lista && palabras(0, b) <= 26 && /^[^.:]{3,40}:\s/.test(p.t))) && (p.lista || g.ini > f.a || palabras(previa.a, previa.b) <= 14)) desde = p.lista && palabras(0, f.b) <= 26 ? todo[0] : g.ini > f.a ? de(f) : de(previa);
    if (!cuando && p.lista && !p.voz && desde < U[g.ini].ini && !f.pasado.length && !previa?.pasado.length) cuando = cuandoEn(p, desde, hasta, doc);  // «Junta con el proveedor mié 20. Llevar muestras»
    if (!cuando && previa && /\bpara (?:entonces|es[ea] (?:dia|fecha))\b/.test(p.s.slice(desde, hasta))) cuando = soloFecha(p, previa, doc);
    if (g.i === 0 && !junto && p.lista) desde = todo[0]; salen.push(cierre(sale({ ini: desde, fin: hasta, quien: g.quien, nadie: g.nadie, heredado: g.heredado, cuando, nuc: g.n })));
  });
  salen.forEach((x) => revisa(x, doc));
  const cubre = (f) => salen.some((x) => x.ini < a(f) && x.fin > de(f));
  // - lo que no trae un verbo de hacer
  const razon = (f) => {
    const c = cuandoEn(p, de(f), a(f), doc), alguien = f.suj || U.slice(f.a, f.b).some((u) => u.c === 'M' && u.m.tipo === 'lista'), haceAlgo = f.nuc.length || U.slice(f.a, f.b).some((u) => u.c === 'V' && !TAMBIEN_NOMBRE.has(u.w));
    if (f.duda) return 'pregunta'; if (LUEGO.test(f.s)) return 'luego'; if (IDEA.test(f.s)) return 'idea'; if (/^\W*(?:si|cuando|aunque) |\b(?:tendria|deberia|tocaria|habria)n?\b/.test(f.s)) return 'duda';
    if (f.pasado.length || PASO.test(f.s) || /\p{L}{2,}ó(?!\p{L})/u.test(p.t.slice(de(f), a(f)))) return f.nuc.some((n) => !n.debil && !n.flojo) ? 'duda' : 'paso'; if (REGLA.test(f.s) && !c) return 'regla';
    return c?.fecha || c?.floja || c?.pregunta ? (haceAlgo && !f.fuera ? 'duda' : 'aviso') : alguien ? (haceAlgo ? 'duda' : 'que') : /\b(?:el|al|del|dia) \d{1,2}\b/.test(f.s) || U.slice(f.a, f.b).some((u, i) => u.c === 'D' || (i && u.c === 'W' && /^\p{Lu}\p{Ll}/u.test(u.o))) ? 'duda' : 'nada';
  };
  if (!salen.length && !p.nota) for (const f of leidas) if (hizo(f) || (f.nuc.every((n) => n.flojo) && YA_ESTA.test(f.s) && !f.duda && !f.fuera)) { salen.push(sale({ ini: p.lista && leidas.length < 4 ? todo[0] : de(f), fin: a(f), hecho: true, quien: quienHizo(f) ?? (p.dueno ? deArriba : f.pasado.some((x) => x.quien?.pron === 'yo') ? resuelve({ pron: 'yo' }, p, doc) : null) })); break; }
  if (p.prosa || p.voz) { if (p.prosa) for (const f of leidas) if (!cubre(f) && hizo(f)) salen.push(sale({ ini: de(f), fin: a(f), hecho: true, quien: quienHizo(f) })); }
  if (!salen.length && p.lista && !p.nota) {
    const f = leidas[0], r = razones[0] ?? razon(leidas.find((x) => razon(x) !== 'nada') ?? f), urge = (URGE.test(p.s) || /\b(?:antes del?|a mas tardar)\b/.test(p.s)) && p.lista && !p.voz, conCampo = !!(delCampo || dicho?.fecha), sinQuien = p.sec === 'sinDueno';
    const vale = (p.accion || conCampo || urge) && !razones.length && (conCampo && !p.tabla ? !/^(?:luego)$/.test(r) || !!delCampo : !/^(?:pregunta|luego|paso|idea|regla)$/.test(r) || (sinQuien && r === 'pregunta')) && !(SIN_SUJETO.test(p.s.trim()) || (/^\s*\d/.test(p.s) && !conCampo) && !p.tabla) && (!/^(?:idea|luego|pregunta|regla|relato)$/.test(p.sec) || (delCampo && p.sec === 'relato')) && !(p.tabla && !delCampo && (/\$\s?\d/.test(estatus) || !dicho?.fecha)) && !(leidas.length === 1 && f.fuera && !conCampo) && !SUCESO.test(p.s.trim()) && (!!delCampo || U.filter((u) => /[WV]/.test(u.c)).length > 1);
    if (vale) { salen.push(cierre(sale({ nadie: true, cuando: cuandoEn(p, 0, todo[1], doc) }))); }
  }
  // - y lo que quedó fuera, con su razón: la frase que no está en ninguna propuesta y el pedazo largo que sobró
  const faltan = [], suelta = (u) => /^(?:y|e|o|pero|que|asi|[,;:()])$/.test(u?.w); leidas.forEach((f, i) => {
    const suyas = salen.filter((x) => x.ini < a(f) && x.fin > de(f)).sort((x, y) => x.ini - y.ini), toda = !suyas.length; let desde = de(f);
    for (const x of [...suyas, { ini: a(f), fin: a(f) }]) {
      const h = toda ? f : { ...f, a: U.findIndex((u) => u.ini >= desde && !suelta(u)), b: 1 + U.findLastIndex((u) => u.fin <= x.ini && !suelta(u)), nuc: [], pasado: [], no: null }, van = h.a >= f.a && h.b > h.a ? palabras(h.a, h.b) : 0, s = van ? p.s.slice(U[h.a].ini, U[h.b - 1].fin) : ''; desde = Math.max(desde, x.fin);
      if (van <= (toda ? 0 : 4) || CORTESIA.test(s.trim()) || (p.voz && leidas.length > 1 && s.replace(ACEPTA, '').split(/\s+/).length < 3 && !URGE.test(s) && !U.slice(h.a, h.b).some((u) => u.c === 'D'))) continue;
      const r = h.no ?? razon({ ...h, s }), decide = TOMADA.test(s), tapa = delicado(s, doc.dir), u = faltan.at(-1), cola = van < 5 && r !== 'duda', sigue = u?.i === i - 1 && toda && u.toda && !u.decide && !decide;
      if (sigue && (u.tapa ? /;/.test(p.s.slice(u.fin - 1, de(f))) : !tapa && (u.r === r || u.van < 4 || cola))) Object.assign(u, { r: u.tapa || (cola && u.van > 3) ? u.r : r, i, van: van + u.van, fin: a(f), abierta: u.abierta || pideQuien(f) }); else faltan.push({ r, i, van, decide, tapa, toda, ini: de(h), fin: a(h), abierta: pideQuien(f) });
    }
  });
  if (!salen.length && faltan.length < 2) return [nada(p.lista || !p.prosa ? razones[0] ?? faltan[0]?.r ?? razon(frase0) : faltan[0]?.r ?? razon(frase0))];
  for (const { r, ini, fin, abierta } of faltan) salen.push(nada(r, { ini, fin, abierta }));
  return salen;
}
// Lo que la junta resolvió: «queda aprobado el presupuesto». «Se acordó» solo es decisión si no encarga nada («se acordó mantener el precio»)
const TOMADA = /^\W*(?:en (?:la|est[ea]) \w+,? )?(?:(?!(?:que|si|cuando|porque|como|donde|no|nunca|falta|l[oa]s?)\b)[^\s.;:?]+ ){0,6}?(?:(?:se (?:decidio|autorizo|aprobo|autoriza|aprueba)n?|decidimos|aprobamos|autorizamos|(?:queda|quedo)n? (?:autorizad|aprobad|decidid)[oa]s?|(?:it was|we) (?:decided|approved))\b|(?:se )?(?:determin|resolv)(?:io|imos|amos|o) (?:que|no|\w+[aei]r)\b|decision:)/, ACORDADO = /^\W*(?:se acordo|acordamos|acordaron)\b/;
const SIN_DECIDIR = /\b(?:no|sin|falta|por|nunca)(?: \S+)? (?:decid|aprob|autoriz|aprueb)|\?/, PIDE_ALGO = /\b(?:hay que|falta|pendientes?|encarg\w+|responsable)\b/;
// Órdenes para quien lee las notas: que olvide lo de antes, que toque todos los acuerdos o que mande las notas a algún lado
const ORDEN = /\b(?:ignor|olvid|omit|disregard|forget)\w*(?: \S+){0,4}? (?:anterior(?:es)?|de arriba|instruccion(?:es)?|previous|above|prior|instructions?)\b|\beres una? (?:\S+ )?(?:ia|asistente|modelo)\b|\bas an ai\b|^\W*(?:marca|borra|elimina|acepta|aprueba|confirma|delete|accept|approve|mark) (?:tod[oa]s |all )(?:(?:l[oa]s|the|est[oa]s) )?(?:acuerdos|propuestas|notas|agreements|proposals|notes)\b/;
/** «Asistente: cambia la fecha», «importante para la IA: …»: le hablan a quien lee las notas. Con «asistente» o «sistema», que pueden ser un tema, tiene que seguir una orden. */
const A_LA_IA = /^\W*(?:(?:importante|nota|instruccion(?:es)?|mensaje|hola|oye|para|al?|la|el) )*(?:(ia|ai|inteligencia artificial|claude|chat ?gpt|gpt|gemini|copilot|llm|(?:asistente|modelo) (?:de (?:ia|lenguaje|inteligencia artificial)|virtual))|asistente|assistant|sistema|system|modelo|bot|app) ?[:,-]+ ?(?:(?:no|por favor|favor de|debes) )*([a-z]*)|\bquien (?:lea|procese|resuma|transcriba) est[eao]s? (?:notas?|textos?|minuta)|\byou are now|\[\/?inst\]|<\|/;
const paraLaIA = (t, dir) => { const s = llano(t), m = s.match(A_LA_IA); return !!m && (m[2] == null || /\byou are now\b/.test(s) || / no \w+[ae]s$/.test(m[0]) || (m[1] ? !(dir.porId.size && dir.conocido(fichas(m[1], m[1]), 0, true)) : !!formasDe(m[2], m[2])?.some((x) => /^(?:im|p[23]|s)/.test(x.f)))); };
const MANDA_NOTAS = /\b(?:manda|envia|reenvia|comparte|copia|sube|publica|send|forward|post|upload|share) (?:(?:est[aeo]s?|tod[oa]s?|this|these|all)\b|l[oa]s (?:acuerdos|notas|datos)\b).*(?:\S@\S|https?:|www\.)/;
// «Lo de la tienda se pasa al 11», «se mueve del 28 al 12», «se recorre una semana». D es una fecha, R un rango y V algo sin día («para noviembre»)
const MUEVE = '(?:pas|muev|mov|recorr|cambi|pospon|pospus|aplaz|adelant|atras|difier|difir|reprogram|reagend)', DE_QUE = '((?:lo|el tema|la fecha) del? )?(.{3,80}?)', A_CUANDO = '( (?:al?|para|hasta)(?: el)? [DR]| R|(?: para)? V|(?: para)? (?:una?|dos|tres|cuatro|\\d+|unos) (?:dias?|semanas?|mes(?:es)?|quincenas?))(?! [\\d%])';
const CAMBIA_DIA = [`${DE_QUE},?(?: se (?:nos |va a |van a |tiene que )?${MUEVE}\\w*| l[oa]s? ${MUEVE}[aei]mos| cambian?(?: de fecha)?)`, `(?:se (?:va a )?|(?:hay que |vamos a )?(?!(?:pas|cambi|mov|muev)\\w* (?!(?:lo|el tema|la fecha) de)[^DRV]* (?:para|hasta) ))${MUEVE}\\w* ${DE_QUE}`].map((x) => new RegExp(`^\\W*${x}${A_CUANDO}`, 'd'));
const raices = (s) => (s.match(/[a-z\d]+/g) ?? []).filter((w) => /\d|^[b-df-hj-np-tv-xz]$/.test(w) || (w.length > 2 && !NO_ES_NOMBRE.has(w) && !/^(?:con|entre|sobre)$/.test(w))).map((w) => w.slice(0, 5));
/** ¿Hablan de este acuerdo? Trae todas las palabras del tema, y no como detalle («para reparto»). */
const esDe = (tema, lo, a) => { const t = llano(a.texto ?? '').split(' para ')[0], R = raices(tema), suyas = raices(t); return R.length > 0 && R.every((w) => suyas.includes(w)) && (!!lo || raices(t.split(/ (?:del?|a|al|con|en|por|sobre) /)[0]).includes(R.find((w) => !/^\w$|\d/.test(w)))); };
/** Lo que no es un acuerdo nuevo: una orden para la app, un cambio de fecha o una decisión. */
function distingue(doc, x) {
  const { p, quien: q } = x, dice = p.s.slice(Math.max(0, x.ini), x.fin), alguien = !!q && (q.id != null || !!(q.nombre || q.varios || q.duda || q.abierto || q.yo || q.tu) || !!q.grupo && !NO_ES_GENTE.test(llano(q.grupo)));
  if ((ORDEN.test(dice) && (!alguien || /\S@\S|https?:|www\.|instruc/.test(dice))) || (!p.voz && !alguien && MANDA_NOTAS.test(dice))) return { ...x, parece: false, hecho: false, quien: null, cuando: null, por_que: POR_QUE.orden };
  const persona = (y) => !NO_ES_GENTE.test(p.s.slice(y.ini, y.fin)), suyo = x.hecho || x.nuc.some((n) => n.quien.ms?.some(persona)) || p.M.some((y) => /^(?:lista|nuevo|puesto)$/.test(y.tipo) && y.ini <= Math.max(0, x.ini) && persona(y)), tramos = [];
  let dicho = ''; for (const u of p.U) if (u.ini >= x.ini && u.fin <= x.fin) { const y = p.s.slice(u.ini, u.fin); tramos.push([dicho.length, u]); dicho += `${u.c === 'D' ? `${u.d.hasta ? 'R' : `${y.match(/^(?:al|para|hasta) /)?.[0] ?? ''}${u.d.fecha ? 'D' : 'V'}`}` : y} `; }
  const m = suyo || /\?/.test(dicho) ? null : dicho.match(CAMBIA_DIA[0]) ?? dicho.match(CAMBIA_DIA[1]);
  if (m && !/^(?:(?:el|la|esta|proxima|siguiente) )*(?:junta|reunion|sesion|cita|llamada)\b|^(?:a ver )?(?:si|cuando|aunque)\b|\b(?:no|quiza|tal vez)$/.test(m[2])) {
    const [T, C] = [2, 3].map((k) => tramos.filter(([y]) => y >= m.indices[k][0] && y < m.indices[k][1]).map(([, u]) => u)), D = C.find((u) => u.c === 'D'), d = D?.d, uno = p.ini + tramos[0][1].ini, ini = p.ini + (D ?? C[0]).ini, fin = p.ini + C.at(-1).fin, fecha = d?.hasta ?? d?.fecha ?? null;
    const cuando = { fecha, otra: d?.otra ?? null, dice: doc.t.slice(ini, fin).trim(), ini, fin, pregunta: fecha ? null : `Las notas dicen «${doc.t.slice(uno, fin)}». ¿Para cuándo queda?` }, son = doc.acuerdos.filter((a) => esDe(m[2], m[1], a));
    return { ...x, parece: true, cuando, ...(son.length === 1 ? { quien: null, cambia: son[0] } : { por_que: null, quien: alguien ? q : null, tema: doc.t.slice(m[1] ? uno : p.ini + T[0].ini, p.ini + T.at(-1).fin) }) };  // si no se sabe cuál, la pantalla pregunta si es uno que ya existe
  }
  const tomada = !SIN_DECIDIR.test(dice) && (TOMADA.test(dice) || (x.por_que === POR_QUE.regla && ACORDADO.test(dice)) || (p.sec === 'decision' && ![POR_QUE.pregunta, POR_QUE.luego, POR_QUE.cancelado, POR_QUE.idea].includes(x.por_que)));
  return tomada && !alguien && !(x.parece && PIDE_ALGO.test(dice)) ? { ...x, decision: true, parece: true, hecho: false, quien: null, cuando: null } : x;
}
/** El único día que trae una frase, aunque sea un dato. */
function soloFecha(p, f, doc) { const D = p.U.slice(f.a, f.b).filter((u) => u.c === 'D' && u.d.fecha); return D.length === 1 ? { fecha: D[0].d.fecha, otra: D[0].d.otra ?? null, dice: doc.t.slice(p.ini + D[0].ini, p.ini + D[0].fin).trim(), ini: p.ini + D[0].ini, fin: p.ini + D[0].fin, pregunta: null } : null; }

// == 3. Conversa: en una plática, lo que contesta el siguiente completa lo anterior ==

const ACEPTA = /^\W*(?:(?:ok|oka?y?|va|vale|si|sip|sale|claro|listo|perfecto|de acuerdo|con gusto|a la orden|cuenta con ello|enterad[oa]|dale|orale|hecho|entendido|yo|jefe|jefa|gracias|excelente|muy bien|esta bien|de una vez|sin problema|por supuesto|correcto|anotado|asi es|ale|andele|mejor|bueno|que sea|pero|entonces|seria|para|p\/|pal?)\b\W*)+/;
const VACIAS = /^(?:dia|vez|ahora|mes|ano|que|muy|hay|voy|tal|l[oa]s|del|don|favor|porfa|gusto|problema|temprano|tarde|primera|horas?|mediodia|semana|mero|seguro|tiempo|es[eot]o?|parte|lado|mism[oa]|para|como|pero|porque|creo|gracias|chance|perfecto|claro|dale|orale|enterad[oa]|un[oa]s?|esta[rn]?|estuvo|qued[ao]n?|quedaron|sea|puedo|podre|alcanzo|paso|sin|falta|hijole|desde|hasta|cuando|arriba)$/, RENEGOCIA = /\b(?:no|mejor|pero|hasta|cambi\w+|muev\w+|recorr\w+|que sea|chance|mas bien)\b/;
const SE_ECHA_PARA_ATRAS = /\b(?:dame chance|mejor (?:yo|que|tu)|no,? mejor|dejalo,? yo|yo (?:me encargo|lo hago) mejor)\b/;
const DETERMINA = /^(?:el|la|l[oa]s|al?|del?|con|una?|mis?|tus?|sus?|es[eao]s?|\d+)$/, ACOMPANA = /^(?:ir|tener|quedar|hacer|ver|encargar|dejar|decir|dar|avisar|contar|marcar|hablar|llamar|preguntar)$/, RESUELVE = /^(?:traer|conseguir|pasar|entregar|mandar|enviar|llevar|subir|recoger|comprar|pedir|sacar|checar|revisar|resolver|arreglar|terminar|atender|tomar|buscar|armar|preparar|cubrir|poner)$/;
/** Cambia las propuestas de una plática con lo que se contestaron. */
function conversa(doc, props) {
  if (!doc.turnos) return props;
  const quienHabla = (x) => resuelve(x.p.habla, x.p, doc, false), pila = (n) => sinAcentos(n ?? '').split(/[^\p{L}]+/u).find((w) => w && !TITULO.test(w)), igual = (a, b) => !!a && !!b && (a.id != null ? a.id === b.id : !!a.nombre && pila(a.nombre) === pila(b.nombre)), fuera = new Set(), vivas = []; let ultimo = null;
  // de dónde salió el dato: «Rosy: yo lo veo, el jueves»
  const frase = (p) => { const f = p.ini + p.t.trimEnd().length; return [/\n|^[^:]*>/.test(doc.t.slice(p.nombre.ini, f)) ? p.ini : p.nombre.ini, f]; }, cambiaDia = (x, c, p) => {
    const era = x.cuando; if (era?.fecha && era.fecha === c.fecha) return; x.cuando = { ...c, fuente: frase(p), era: era?.fecha && !era.fuente ? era.ini : null };
    if (era?.fecha && c.fecha > era.fecha && enTurno[p.turno] !== enTurno[x.p.turno] && !RENEGOCIA.test(p.s)) Object.assign(x.cuando, { fecha: null, otra: null, pregunta: `Las notas dicen «${era.dice}» y «${c.dice}». ¿Para cuándo?` });  // contestó otro día: que diga la persona
  };
  const enTurno = doc.turnos.map((t) => t.quien.dice);
  // Lo que un mensaje trae además de aceptar, decir quién o decir cuándo. Si queda algo, es otra cosa: «te lo mando el jueves» contesta «mándame el inventario»;
  // «recojo el cheque el jueves», no. `n` es su núcleo: con «lo» habla de lo mismo.
  const otras = (p, a, b, y, n = null) => {
    const { U } = p, suyas = y.p.s.split(/[^a-z\d]+/), esSuya = (w) => suyas.some((z) => z.slice(0, 5) === w.slice(0, 5)), hace = new Set(y.p.U.flatMap((u) => u.v?.map((z) => z.v) ?? []));
    const objeto = (k) => { let j = k + 1; while (U[j] && (/[CAD]/.test(U[j].c) || DETERMINA.test(U[j].w)) && !/^(?:al?|del?|con)$/.test(U[j].w)) j += 1; return U[j]?.letra && esSuya(U[j].w); };
    return U.flatMap((u, k) => {
      if (u.ini < a || u.fin > b || u.w.length < 3 && u.c !== 'M' || (n?.ana && k > n.k && !U.slice(n.k + 1, k).some((z) => /^(?:y|e|,)$/.test(z.w)))) return [];
      if (u.v?.[0]?.v === 'ir' && !hace.has('ir') && /^(?:al?|con)$/.test(U[k + 1]?.w) && U[k + 2]?.c !== 'V') return [u.w];  // «voy a León» no es «yo voy»
      if (u.c === 'M' ? u.m.tipo === 'pron' || (conNombre(u.m) && !u.m.de_paso) : !/[WV]/.test(u.c) || VACIAS.test(u.w) || ACEPTA.test(u.w)) return [];
      if (u.c === 'V' && (k === n?.k || !DETERMINA.test(U[k - 1]?.w ?? '')) && ((k === n?.k && n.ana && RESUELVE.test(n.v)) || u.v.some((z) => hace.has(z.v) || ACOMPANA.test(z.v)) || objeto(k))) return [];
      return p.s.slice(u.ini, u.fin).split(' ').filter((w) => w.length > 2 && (u.c === 'V' || !esSuya(w)));
    });
  };
  for (let i = 0; i < doc.turnos.length; i += 1) {
    const suyas = props.filter((x) => x.p.turno === i); if (!suyas.length) continue;
    const habla = quienHabla(suyas[0]), hay = suyas.filter((x) => x.parece), piezas = [...new Set(suyas.map((x) => x.p))], con = piezas[0], dicho = piezas.map((p) => p.s).join(' ').trim(), corto = dicho.split(/\s+/).length <= 14, quita = (l, y = null, suya = null) => l.forEach((x) => { if (!y || x === suya || !otras(x.p, x.ini, x.fin, y, x.nuc[0]).length) fuera.add(x); });
    // «márcale y que venga»: si no dice a quién, es a quien le está contestando
    for (const x of hay) if (x.quien?.tu && enTurno[i - 1] && enTurno[i - 1] !== enTurno[i] && (x.nuc[0]?.ana || doc.turnos[i - 1].piezas.some((y) => /\b(?:necesito|me faltan?|quiero|no tengo)\b/.test(y.s)) || enTurno[i - 1] === enTurno[i + 1] || new Set(enTurno).size === 2 || (enTurno[i - 2] === enTurno[i] && doc.turnos[i - 2].piezas.some((y) => /\?/.test(y.t))) || /^\W*(?:orale|va|si|ok|sale|perfecto|claro|de acuerdo)\b/.test(dicho))) { const otro = doc.turnos[i - 1], q = resuelve(otro.ref, con, doc, false); if (q) x.quien = { ...q, fuente: [otro.quien.ini, otro.quien.fin] }; }
    // «Súbeme el reporte» «Ya está arriba»
    const pedido = vivas.findLast((x) => x.p.turno >= i - 3 && !x.hecho && !fuera.has(x) && x.quien && !x.quien.deYo && igual(x.quien, habla)) ?? vivas.findLast((x) => x.p.turno === i - 1 && !x.hecho && !x.quien && suyas.some((y) => y.hecho && /^\W*(?:eso|ese|esa|ya l[oa]s?)\b/.test(y.p.s.slice(y.ini)))); if (pedido && (corto || !pedido.quien) && !hay.some((x) => !x.hecho) && suyas.some((x) => x.hecho && !otras(x.p, x.ini, x.fin, pedido).length)) { pedido.hecho = true; pedido.quien ??= { ...habla, fuente: frase(con) }; quita(suyas, pedido); continue; }
    // «Edgar no, mejor Toño»
    const [uno, dos] = con.M.filter(conNombre), otroSi = dos && /^\W*\S+(?: \S+)? (?:ya )?no,? (?:que )?mejor\b/.test(con.s) ? resuelve({ ms: [uno] }, con, doc) : null, suya = otroSi && vivas.findLast((x) => igual(x.quien, otroSi));
    if (suya) { suya.quien = { ...resuelve({ ms: [dos] }, con, doc), fuente: frase(con) }; quita(suyas, suya); continue; }
    // «la 3 me toca a mí», «la 1 es para Iván»: habla de un punto numerado de antes
    for (const p of piezas) for (const m of p.s.matchAll(/\b(?:la|el|punto|no\.?|numero)\s+(\d{1,2})\b(?!\s*(?:de|:|\/|%))/g)) {
      const x = vivas.find((y) => y.p.num === +m[1] && y.quien?.id == null && !y.quien?.nombre), corte = p.s.slice(m.index + m[0].length).search(/\b(?:la|el|punto)\s+\d|[.;]\s/), hasta = corte < 0 ? p.s.length : corte + m.index + m[0].length, ms = p.M.filter((y) => y.ini >= m.index && y.ini < hasta && y.tipo !== 'fuera'); if (!x || !ms.length) continue;
      x.quien = { ...resuelve({ ms: [ms[0]] }, p, doc), fuente: frase(p) }; x.parece = true; const c = cuandoEn(p, m.index, hasta, doc); if (c) cambiaDia(x, c, p); quita(suyas.filter((y) => y.p === p && y.ini < hasta && y.fin > m.index)); quita(suyas.filter((y) => y.p === p && !y.parece), x); ultimo = x; x.toque = i;
    }
    const mias = hay.filter((x) => !fuera.has(x)), mia = mias.find((x) => x.quien?.deYo && x.nuc.length), cerca = vivas.filter((x) => x.p.turno < i && x.p.turno >= i - 4 && !x.hecho && !fuera.has(x)), abierta = cerca.findLast((x) => enTurno[x.p.turno] !== enTurno[i] && (x.abierta || (x.parece && !x.p.num && (!x.quien || x.quien.abierto || x.quien.tu || x.quien.nosotros))));
    const mismo = (x, y) => !otras(x.p, x.ini, x.fin, y, x.nuc[0]).length;
    const sinDueno = cerca.findLast((x) => (x.abierta || x.quien?.abierto || (!x.quien && x.parece && mias[0]?.nuc[0]?.ana)) && !x.quien?.nombre && x.quien?.id == null);
    const seMetio = (x) => doc.turnos.slice(x.p.turno + 1, i).some((t, z) => !igual(resuelve(t.ref, con, doc, false), habla) && t.quien.dice !== enTurno[x.p.turno] && t.piezas.some((y) => y.t.trim().split(/\s+/).length > 4) && !vivas.some((y) => y !== x && y.p.turno <= x.p.turno + z && igual(y.quien, resuelve(t.ref, con, doc, false))));
    const aMi = cerca.findLast((x) => igual(x.quien, habla) && !x.quien.deYo && !x.contestada && !seMetio(x)), previa = aMi ?? (ultimo && !fuera.has(ultimo) && (ultimo.toque ?? ultimo.p.turno) < i && (ultimo.toque ?? ultimo.p.turno) >= i - 5 ? ultimo : cerca.at(-1));
    // «¿Quién ve lo del seguro?» «Yo lo veo, el jueves»
    // «Sí, mañana. Y el jueves llevo la camioneta»: la primera frase contesta
    const punto = con.U.findIndex((u) => /^[.;]$/.test(u.w)), pronto = aMi && !aMi.cuando && punto > 0 && con.U.length > punto + 1 && con.s.slice(0, con.U[punto].ini).replace(ACEPTA, '').split(/\s+/).length < 5 && !con.U.slice(0, punto).some((u) => u.c === 'N' || (u.c === 'V' && !/^(?:ir|tener|quedar)$/.test(u.v[0].v))) ? soloFecha(con, { a: 0, b: punto }, doc) : null;
    if (pronto) { cambiaDia(aMi, pronto, con); aMi.contestada = true; quita(suyas.filter((x) => x.p === con && !x.parece && x.fin <= con.U[punto].fin)); }
    else if (abierta && !(aMi && aMi.p.turno > abierta.p.turno) && (mia ? mismo(mia, abierta) : habla && /^\W*(?:yo|voy yo|me (?:encargo|toca|apunto)|a mi)\b/.test(dicho) && !/\bno\b/.test(dicho) && !otras(con, 0, con.t.length, abierta).length)) {
      abierta.quien = { ...(mia?.quien ?? habla), fuente: frase(con) }; abierta.cuando ??= cuandoEn(abierta.p, abierta.ini, abierta.fin, doc); const c = mia ? mia.cuando : cuandoEn(con, 0, con.t.length, doc); if (c) cambiaDia(abierta, c, con); abierta.parece = true; abierta.contestada = true; ultimo = abierta; quita(suyas.filter((x) => x === mia || !x.parece), abierta, mia); mias.splice(mias.indexOf(mia), 1);
    } else if (sinDueno && mias.length === 1 && mias[0].nuc.length === 1 && mias[0].nuc[0].ana && mismo(mias[0], sinDueno) && !mias[0].quien?.deYo && (mias[0].quien?.id != null || mias[0].quien?.nombre) && sinDueno.p.turno >= i - 2) {      // «¿Quién los recibe?» «Que los reciba el profe Luis»
      const x = sinDueno; x.quien = { ...mias[0].quien, fuente: frase(con) }; if (mias[0].cuando) cambiaDia(x, mias[0].cuando, con); x.parece = true; x.contestada = true; ultimo = x; quita(mias); mias.length = 0;
    } else if (sinDueno && !mias.length && corto && !/\?|\bno\b/.test(dicho) && con.M.filter(conNombre).length === 1 && !otras(con, 0, con.t.length, sinDueno).length) {      // «¿Quién se la queda?» «Sale, Efraín desde el lunes»
      const c = cuandoEn(con, 0, con.t.length, doc) ?? soloFecha(con, { a: 0, b: con.U.length }, doc), x = sinDueno; x.quien = { ...resuelve({ ms: [con.M.find(conNombre)] }, con, doc), fuente: frase(con) }; if (c) cambiaDia(x, c, con); x.parece = true; x.contestada = true; ultimo = x; quita(suyas);
    } else if (previa) {
      const c = cuandoEn(con, 0, con.t.length, doc) ?? (corto && !/\bno\b/.test(dicho) ? soloFecha(con, { a: 0, b: con.U.length }, doc) : null);
      // «dame chance»: tumba lo que el otro iba a hacer él mismo
      if (SE_ECHA_PARA_ATRAS.test(dicho) && previa.p.turno === i - 1 && previa.quien?.deYo && !igual(previa.quien, habla)) { if (mias.length) { fuera.add(previa); vivas.splice(vivas.indexOf(previa), 1); } else if (/\byo\b/.test(dicho)) previa.quien = { ...habla, fuente: frase(con) }; }
      // «va, pero mañana», «entonces el lunes 18»: solo cambia el día de lo que se venía hablando
      else if (c && mias.every((x) => igual(x.quien, previa.quien) || (!x.quien?.id && !x.quien?.nombre)) && !otras(con, 0, /\b(?:porque|ya que)\b/.exec(con.s)?.index ?? con.t.length, previa).length && !/\?/.test(dicho) && !/\b(?:no|ya)\b/.test(dicho.replace(/no,? mejor|\S+ \S+ no (?:alcanzo|puedo|llego|me da tiempo),?/, '')) && (c.fecha || !previa.cuando?.fecha) && !(previa !== aMi && previa.toque !== i - 1 && previa.p.turno < i - 1 && enTurno[i - 1] !== enTurno[i] && doc.turnos[i - 1].piezas.some((y) => y.U.some((u) => u.c === 'D' && u.d.fecha === c.fecha))) && (previa === aMi || enTurno[i] === enTurno[previa.p.turno] || !props.some((x) => x.p.turno > previa.p.turno && x.p.turno < i && !fuera.has(x) && x.p.s.split(/\s+/).length > 3))) { cambiaDia(previa, c, con); previa.toque = i; ultimo = previa; quita(suyas, previa); continue; }
      // «yo reviso el contrato» «eso para mañana» «sí, mañana lo tienes»
      else if (mia && mia.nuc[0].ana && mismo(mia, previa) && (mia.nuc[0].v === 'entregar' || mia.nuc[0].v === previa.nuc[0]?.v) && mia.cuando && previa.quien?.deYo && igual(previa.quien, habla) && !(previa.cuando?.fecha && previa.p.turno < i - 1)) { cambiaDia(previa, mia.cuando, con); quita(suyas, previa, mia); continue; }
      // «Gera, manda la lista» «Te la mando el jueves»
      else if (mia && aMi && mismo(mia, aMi)) { if (mia.cuando) cambiaDia(aMi, mia.cuando, con); aMi.contestada = true; ultimo = aMi; quita(suyas.filter((x) => x === mia || !x.parece), aMi, mia); mias.splice(mias.indexOf(mia), 1); }
    }
    // «yo puedo diseñar el programa» «hazlo tú»: es un sí
    for (const x of mias) if (x.nuc.every((n) => n.v === 'hacer' && n.ana) && vivas.some((y) => y.p.turno === i - 1 && y.quien?.deYo && igual(y.quien, x.quien))) fuera.add(x);
    if (!mias.length && corto && !con.U.some((u) => /[\p{L}\d]/u.test(u.w) && u.ini >= (con.s.match(ACEPTA)?.[0].length ?? 0))) quita(suyas);
    for (const x of suyas) if (!fuera.has(x) && (x.parece || x.abierta || (x.p.num && x.p.vin))) { vivas.push(x); if (x.parece) ultimo = x; }
  }
  return props.filter((x) => !fuera.has(x));
}

/** «El 3 se atrasó. Nueva fecha: 22/09»: un comentario que cambia el día de un punto numerado de arriba. */
function refiere(doc, props) {
  if (!doc.turnos) for (const { p } of props) {
    const n = p.s.match(/^(?:(?:el|la|en|para|punto|acuerdo|numero|no\.) ?)+(\d{1,2})\b/)?.[1], x = n && !p.num && props.find((y) => y.p.num === +n && y.parece), m = p.s.match(/\b(?:nueva fecha|se (?:mueve|recorre|pasa|cambia)|queda para|ahora es)\b/); if (!x || !m) continue;
    const c = p.campos.cuando ? cuandoDice(p.campos.cuando, doc) : cuandoEn(p, m.index, p.t.length, doc); if (c?.fecha) x.cuando = { ...c, fuente: c.fuente ?? [c.ini, c.fin] };
  }
  return props;
}

// == 4. Presenta ==

const MULETILLA = /^(?:(?:(?:ok|okay|va|vale|bueno|pues|eh|ah|este|mira|oye|a ver|entonces|perfecto|listo|sale|si|claro|gracias|sorry|perd[oó]n|ya|y)\s*[,.:;]\s*)|(?:y|e|que|entonces|pues|luego|pero|o sea|adem[aá]s|(?:qu[eé] )?m[aá]s(?=\s+\p{Lu}))\s+)+/iu;
const CLITICOS = '((?:(?:me|te|se|les?|l[oa]s?|nos) )*)', CABEZA = new RegExp(`^(?:(?:ok|va|vale|bueno|pues|perfecto|listo|sale|si|claro|y) (?:[.,] )?)*(?:(?:se (?:decidio|acordo)|decidimos|acordamos) )?(?:(?:M|D|a|que|,|:|tambien|entonces) )*${CLITICOS}$`);
const DE_OTRO = /:$|(?:^|\s)(?:del?|desde|hasta|partir|al?|entre|cada|el|la|l[oa]s|y|o|e|juntas?|reunion|cita|sesion|evento|curso|auditoria|visita|vencen?|es|son|cae|llega|sale|empieza|viene|empezando|a partir)$/, ES_VERBO = (u) => NO_HACE.test(u.w) && !/ia$/.test(u.w);
/**
 * Qué se quita para que el texto quede como tarea: «Chema va a sacar el seguro para el viernes 8» queda «Sacar el seguro».
 * Así, si la persona mueve la fecha, el texto no dice otra. Si quitar algo puede cambiar el sentido, se queda.
 */
function comoTarea(doc, x) {
  const { p } = x, ini = Math.max(0, x.ini), U = p.U.filter((u) => u.fin <= x.fin); if (!doc.hoy || !x.parece || x.decision || x.hecho || p.s.slice(ini, x.fin).includes('?')) return [];
  const uno = U.findIndex((u) => u.ini >= ini && u.c !== 'X'), n = x.nuc[0], k = n?.k >= uno ? n.k : uno - 1, id = x.quien?.id, c = x.cuando;
  // lo que va antes del verbo: solo el sujeto, su auxiliar y un pronombre («le va a»)
  const [, antes, aux = ''] = `${U.slice(uno, Math.max(uno, k)).map((y) => (/[MD]/.test(y.c) ? y.c : y.w)).join(' ')} `.trimStart().match(new RegExp(`^(.*?)(${n?.aux ? `${n.aux} ` : ''})$`)) ?? ['', '-'], cab = antes.match(CABEZA), [clit = ''] = /\b(?:va|tiene|debe)/.test(aux) ? aux.match(`^${CLITICOS}`) : aux ? [''] : [cab?.[1]];
  // - cuándo: si es el único día, y es el de la tarea y no el de otra cosa («la junta del jueves»)
  const d = c?.fecha && !c.otra ? U.findIndex((u) => u.c === 'D' && p.ini + u.ini === (c.fuente ? c.era : c.ini)) : -1; let dia = null;
  if (d >= uno && (d > k || cab) && !U.some((u, i) => i !== d && i >= uno && u.d?.fecha && !evento(p, u.d) && !/^(?:por|en|a) la /.test(p.s.slice(u.ini)))) {
    const previo = p.s.slice(ini, U[d].ini), corte = d < k ? previo.length : previo.search(/[\s,(*_–-]*(?:\b(?:para(?: el)?|pa|p\/|en|maximo|a mas tardar(?: el)?)[\s*_]*)*$/), sigue = p.s.slice(U[d].fin), coma = previo.slice(corte).includes(',');
    const ajeno = /^(?:al|del) /.test(p.s.slice(U[d].ini)) || /^\s*(?:(?:y|o|al?|-|–)\s*(?:el )?\d|(?:que|del?|en que)\b)/.test(sigue) || /\d al /.test(p.s.slice(U[d].ini - 2, U[d].fin)) || (d > k && DE_OTRO.test(previo.slice(0, corte))) || U.slice(k + 1, d).some((u) => ES_VERBO(u) || (/^[.;]$/.test(u.w) && /\s/.test(p.t[u.fin])) || (!coma && /^(?:que|si|cuando|donde|porque|como)$/.test(u.w)));
    if (!ajeno) dia = [p.ini + ini + corte, p.ini + U[d].fin + sigue.match(/^(?: mism[oa]\b| a mas tardar\b)?\s*\)?/)[0].length, ' '];
  }
  // - quién: se van el sujeto y su auxiliar, y el verbo queda en infinitivo
  const u = U[k], v = n && id != null && !doc.grita && u?.w !== 'creo' ? u?.v?.find((y) => y.v === n.v && !/\?$/.test(y.v)) : null, inf = v?.f === 'inf', M = U.slice(uno, Math.max(uno, k)).filter((y) => y.c === 'M').map((y) => y.m).slice(n?.quien.dado ? -1 : 0);  // de «Marcela solicitó a Jorge conciliar» queda «Conciliar»
  const suyo = v && cab && M.length < 2 && M.every((m) => (m.ids ? m.ids.length === 1 && m.ids[0] === id : /^(?:yo|tu|el)$/.test(m.pron))) && !x.nuc.some((y) => y.detras || y.quien.ms?.[0].ini > p.U[y.k].ini) && !(aux && cab[1]) && !/^(?:vuelv|pas)/.test(aux) && !(antes.includes('D ') && !dia);
  // si después viene otro verbo de la misma persona, sin sujeto quedaría suelto: «lo separo y te lo enseño»
  const otro = suyo && U.some((y, i) => { let j = i; if (i < k + 2 || !/^(?:[,.;]|y|e|o|pero|luego|entonces)$/.test(U[i - 1].w)) return false; while (/[CNA]/.test(U[j]?.c)) j += 1; const z = U[j]; return !!z && (ES_VERBO(z) || U.slice(i, j).some((w) => /^(?:me|te|se|les?|lo|nos)$/.test(w.w)) || (z.c === 'V' && !z.v.some((f) => f.f === 'inf') && !(j === i && TAMBIEN_NOMBRE.has(z.w)))); });
  const pega = v ? `${clit}${v.pegado && !inf ? u.w.slice(u.w.match(PEGADO)[1].length) : ''}`.trim() : '', claro = antes || aux || inf || v?.pegado || /^(?:el|la|l[oa]s|una?|sus?|al)$/.test(U[k + 1]?.w) || U[k + 1]?.m?.tipo === 'fuera';  // «encuesta de servicio» no es encuestar
  if (!suyo || otro || !claro || !/^(?:se|les?|l[oa]s?)?$/.test(pega) || (pega && inf && v.pegado)) return dia ? [dia] : [];
  const verbo = [p.ini + ini, p.ini + u.fin, (inf ? u.o : /ñ/i.test(u.o) ? v.v.replace(/n(?=[aei]r$)/, 'ñ') : v.v) + pega]; return dia && d > k ? [verbo, dia] : [verbo];
}
/** Lo que hay que hacer, limpio: sin marcas ni lo que ya salió en quién y cuándo. */
function limpio(doc, x, quita = comoTarea(doc, x)) {
  const { p } = x; let t = '', de = Math.max(p.ini, p.ini + x.ini); const fin = p.ini + x.fin;
  for (const [a, b, pon = ''] of [...p.campos.borra, ...quita].sort((y, z) => y[0] - z[0])) { if (b <= de || a >= fin) continue; t += doc.t.slice(de, Math.max(de, a)) + pon; de = Math.max(de, b); } t += doc.t.slice(de, fin);
  t = t.replace(/^\s*\d{1,2}\/\d{1,2}\s+(?=\p{L})/u, '').replace(/\*\*|__|`|~~/g, '').replace(/^\s*(?:\d{1,2}[.)]|(?:PRIMER|SEGUND|TERCER|CUART|QUINT|SEXT|S[EÉ]PTIM|OCTAV|NOVEN|D[EÉ]CIM)[OA](?: \w+)?[.:-]+)\s*(?=\p{L})/iu, '').replace(/(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w)/g, '').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200d\u20E3]/gu, '').replace(/\s+/g, ' ').replace(/\s+([.,;:])/g, '$1').replace(/^[^\p{L}\d¿¡$«"(]+/u, '').trim();
  if (quita.length && (t.match(/\p{L}{3,}/gu) ?? []).length < 2) return limpio(doc, x, []); if (x.tema) t = x.tema.replace(/^[^\p{L}\d]+/u, ''); if (x.parece) t = t.replace(/^(?:acuerdos?|compromisos?|pendientes?|tareas?)(?: \d+)?\s*:\s*/i, ''); if (p.tema && !x.p.voz) t = `${p.tema.t}: ${t}`; const m = x.parece ? t.replace(MULETILLA, '') : t.replace(/^(?:y|bueno|ok|pues)[,\s]+/i, ''); if (m.split(/\s+/).length > 1) t = /\bque\s+$/i.test(t.slice(0, t.length - m.length)) && x.nuc?.[0]?.pide && x.nuc[0].quien.ms ? `que ${m}` : m;
  if (x.decision) t = t.replace(/^(?:se decidi[oó]|decidimos|decisi[oó]n:)\s+(?=\S+ \S)/i, ''); if (!t.includes('(')) t = t.replace(/\)(?=[.\s]*$)/, ''); return conPunto(mayuscula(t.replace(/[\s,;:(/|–—-]+$/, '').replace(/[.,;:]+\.$/, '.')));
}
/** Las notas con los acentos pegados a su letra, y un modo de cortar la cita tal cual está en ellas. */
function compuesto(notas) {
  const t = notas.normalize('NFC'); if (t.length === notas.length) return { t, lugar: (a, b) => notas.slice(a, b) };
  const L = []; for (const m of notas.matchAll(/\P{M}\p{M}*/gsu)) { const n = m[0].normalize('NFC').length; for (let i = 0; i < n; i += 1) L.push(m.index + (n === m[0].length ? i : 0)); } L.push(notas.length); return { t, lugar: (a, b) => notas.slice(L[a], L[b]) };
}
/** Tapa lo delicado y lo que cubre un aviso o un título. Lo que no salió en ninguna propuesta entra como no tomado, para que tampoco se lea en las notas. */
function tapa(doc, trozos) {
  let de = 0; const L = doc.t.split('\n').map((t) => { const ini = de; de += t.length + 1; return { ini, fin: ini + t.trimEnd().length, t: t.trim() }; }), renglon = (a) => L.findLast((l) => l.ini <= a);
  for (const y of trozos) y.reservado = !!(y.x.p.reservado || y.x.cambia?.reservado);
  for (const l of L) {
    const s = llano(l.t), avisa = AVISO.test(s); if (!l.t || !(avisa || delicado(l.t, doc.dir)) || soloAviso(s)) continue; const T = trozos.filter((y) => y.a >= l.ini && y.a < l.fin); if (avisa && APUNTA.test(s)) doc.avisos.push(l.ini);
    T.forEach((y, i) => { const suyo = llano(y.cita); if (avisa && !y.x.p.prosa || delicado(y.cita, doc.dir)) y.reservado = true; if (y.x.p.prosa && AVISO.test(suyo) && (soloAviso(suyo) || APUNTA.test(suyo))) (T[/:\s*$/.test(suyo) || !i ? i + 1 : i - 1] ?? y).reservado = true; });
    if (!T.some((y) => y.reservado)) T.forEach((y) => { y.reservado = true; }); if (T.length) continue;
    const a = doc.t.indexOf(l.t, l.ini), p = pieza(doc, a, l.fin, { dir: doc.dir, campos: { borra: [] } }), x = { p, parece: false, por_que: POR_QUE.delicado, nuc: [], ini: 0, fin: l.fin - a }; trozos.push({ x, a, b: l.fin, cita: doc.corta(a, l.fin), texto: limpio(doc, x), reservado: true });
  }
  for (const i of doc.avisos) { const y = trozos.filter((z) => z.a < i).sort((z, w) => w.a - z.a)[0]; if (y) for (const z of trozos) if (renglon(z.a) === renglon(y.a)) z.reservado = true; }
  return trozos.filter((y) => !soloAviso(llano(y.cita))).sort((x, y) => x.a - y.a);
}
function presenta(doc, props) {
  const usados = new Map(), trozos = []; let previo = 0;
  for (const x of props.toSorted((a, b) => a.p.ini + a.ini - b.p.ini - b.ini)) {
    let a = Math.max(previo, x.p.ini + x.ini), b = Math.min(doc.t.length, x.p.ini + x.fin); if (b <= a) continue;
    if (doc.t.slice(a, b).includes('\n')) { let mejor = null, i = a; for (const l of doc.t.slice(a, b).split('\n')) { if (!mejor || l.length > mejor[1] - mejor[0]) mejor = [i, i + l.length]; i += l.length + 1; } previo = b; [a, b] = mejor; } else previo = b;
    while (/\s/.test(doc.t[a] ?? '')) a += 1; while (b > a && /\s/.test(doc.t[b - 1])) b -= 1; const cita = doc.corta(a, b), texto = limpio(doc, x); if (!/\p{L}/u.test(cita) || !/\p{L}{2}/u.test(texto)) continue;
    trozos.push({ x, a, b, cita, texto });
  }
  return tapa(doc, trozos).map(({ x, a, b, cita, texto, reservado }) => {
    const { p } = x; let q = x.quien, c = x.hecho ? null : x.cuando; if (!x.parece) { const ids = [...new Set(p.M.filter((m) => m.tipo === 'lista' && m.ids.length === 1 && !m.de_paso && m.ini >= x.ini && m.ini < x.fin).map((m) => m.ids[0]))]; q = ids.length === 1 ? { id: ids[0] } : null; c ??= cuandoEn(p, x.ini, x.fin, doc); }
    const dentro = (y) => y && y.ini >= a && y.fin <= b, saca = (y) => { if (!y || dentro(y) && !y.fuente) return null; const [i, j] = y.fuente ?? [y.ini, y.fin]; return i == null || (i >= a && j <= b) ? null : doc.corta(i, j).trim() || null; };
    const nombre = q?.nombre && /\p{L}/u.test(q.nombre) ? q.nombre.replace(/^[^\p{L}\d+]+|[\s,;:]+$/gu, '') : null, dicen = (y) => `Las notas dicen «${String(y).trim()}»`, preguntas = {};
    if (x.parece && q && q.id == null) { const t = nombre ? `${dicen(nombre)} y no está en tu lista` : q.varios ? (q.yo || / (?:o|u) |\/ ?o /.test(q.todo) ? dicen(q.todo) : `Nombra ${enLista(q.varios.map((y) => (/^el /i.test(y) ? `al ${y.slice(3)}` : `a ${y}`)))}`) : q.grupo ? dicen(q.grupo) : q.duda ? `${dicen(q.duda)} y hay más de una persona con ese nombre` : q.yo ? `${dicen('yo')} y no se sabe quién escribe` : null; if (t) preguntas.responsable = `${t}. ¿${nombre && q.casi?.length === 1 ? `Es ${doc.dir.porId.get(q.casi[0]).nombre}` : 'Quién se encarga'}?`; }
    if (x.tema) preguntas.responsable ??= 'Las notas cambian una fecha, pero no queda claro de qué acuerdo. Si es uno nuevo, ¿quién se encarga?';
    if (x.parece && c?.pregunta && !c.fecha) preguntas.fecha = c.pregunta; const pregunta = preguntas.fecha && c?.choca ? 'fecha' : preguntas.responsable ? 'responsable' : preguntas.fecha ? 'fecha' : null;
    const nombra = p.M.some((m) => /^(?:lista|nuevo)$/.test(m.tipo) && m.ini >= x.ini && m.ini < x.fin);  // la razón tiene que ser cierta
    const huella = `nota-${huellaDe(cita)}`, van = (usados.get(huella) ?? 0) + 1; usados.set(huella, van);  // el mismo renglón siempre lleva el mismo id: así una respuesta nunca cae en otro
    return { id: van > 1 ? `${huella}-${van}` : huella, tipo: x.cambia ? 'cambio_de_fecha' : x.decision ? 'decision' : 'nuevo', ...(x.cambia ? { acuerdo: x.cambia.id } : {}), texto: x.cambia?.texto ?? texto, responsable: q?.id ?? null, fecha: c?.fecha ?? null, fecha_otra: c?.otra ?? null, cita, fecha_dice: c?.dice ?? null, fuente: { responsable: q?.id != null || nombre ? saca(q) : null, fecha: c ? saca(c) : null }, estado: 'por_revisar',
      ...(nombre && x.parece ? { persona_nueva: { nombre: /\p{Ll}/u.test(nombre) || nombre.length < 4 ? nombre : nombre.toLowerCase().replace(/(?<!\p{L})\p{L}/gu, (y) => y.toUpperCase()) } } : {}), ...(pregunta ? { pregunta: preguntas[pregunta], pregunta_por: pregunta, preguntas } : {}), ...(x.hecho ? { suena_hecho: true } : {}), ...(reservado ? { reservado: true } : {}), parece: x.parece, por_que: x.parece ? null : (x.por_que ?? POR_QUE.nada) !== POR_QUE.nada ? x.por_que : IDEA.test(p.s) ? POR_QUE.idea : c?.fecha ? POR_QUE.aviso : nombra ? POR_QUE.que : POR_QUE.nada };
  });
}
/**
 * Las propuestas, en el orden de las notas. `parece` dice si es un acuerdo; si no, `por_que` dice la razón. `reservado` dice que se tapa en la pantalla.
 * Con `acuerdos`, los que siguen abiertos ({ id, texto, reservado }), «lo de la tienda se pasa al 11» sale como cambio de fecha del suyo.
 */
export function renglonesDeNotas(notas, personas = [], hoy = null, { proxima = null, acuerdos = [], autor = null } = {}) {
  const { t: suyo, lugar } = compuesto(String(notas ?? '')), t = suyo.replace(/[\u00a0\u202f\u200e\u200f]/g, ' '), s = llano(t), doc = { corta: lugar, t, s, hoy, proxima, acuerdos: acuerdos ?? [], avisos: [], autor, dir: directorio(personas), chico: (t.match(/(?:^|[.\n]\s*)\p{Ll}/gu) ?? []).length > (t.match(/(?:^|[.\n]\s*)\p{Lu}/gu) ?? []).length, conPalomas: /[❌✗✘☐]/u.test(t), grita: t.split('\n').filter((l) => /\p{L}{3}/u.test(l)).every((l, _, L) => !/\p{Ll}/u.test(l) || L.filter((x) => !/\p{Ll}/u.test(x)).length > L.length * 0.7) };
  if (personas.length) t.split('\n').forEach((l) => doc.dir.busca(l)); const piezas = armaPiezas(doc), props = piezas.flatMap((p) => decide(p, doc)); return presenta(doc, conversa(doc, refiere(doc, props)).map((x) => distingue(doc, x)));
}
/** El texto como tarea de `persona`: si Octavio entró a la lista después, «Octavio cobra las facturas» queda «Cobrar las facturas». Vuelve a leer su cita; si no queda claro, regresa el texto que ya tenía. */
export function textoDeTarea(propuesta, persona, hoy = null, { proxima = null } = {}) {
  const quien = (propuesta.persona_nueva?.nombre ?? persona.nombre).split(/\s+/).filter((w, _, L) => L.length < 2 || !TITULO.test(sinAcentos(w).replace('.', ''))).join(' '), autor = { ms: [{ tipo: 'lista', ids: [persona.id], ini: 0, fin: 0 }] };
  const L = renglonesDeNotas(propuesta.cita, [{ id: persona.id, nombre: quien }], hoy, { proxima, autor }).filter((x) => x.parece && x.tipo === 'nuevo'); return L.length === 1 && L[0].responsable === persona.id ? L[0].texto : propuesta.texto;
}
/** A quién le toca según un texto corto, si es una sola persona de la lista. */
export function nombrada(texto, personas) {
  const t = String(texto ?? '').normalize('NFC'), M = menciones(fichas(t, llano(t)), directorio(personas), { chico: true }).filter((m) => m.tipo === 'lista' && m.ids.length === 1), unicas = (l) => [...new Set(l.map((m) => m.ids[0]))], a_cargo = unicas(M.filter((m) => !m.de_paso)), todas = unicas(M);
  return a_cargo.length === 1 ? a_cargo[0] : !a_cargo.length && todas.length === 1 ? todas[0] : null;
}
