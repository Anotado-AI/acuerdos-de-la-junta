// Recorre la app en un navegador sin ventana, en un celular y en una computadora, el día de la junta y los demás.
// Cada caso abre la empresa de ejemplo en una carpeta temporal, con el servidor de verdad y con las pantallas que la persona haya cambiado en su app/.
// Pide Chrome o Edge, y se corre desde la carpeta de la persona, como las órdenes:
//   node acuerdos/pruebas/recorrido.mjs                   todos
//   node acuerdos/pruebas/recorrido.mjs --solo "minuta"   los que digan eso
//   node acuerdos/pruebas/recorrido.mjs --en celular      solo en ese ancho, o --en computadora
//   node acuerdos/pruebas/recorrido.mjs --fotos carpeta   y deja una foto de cada pantalla
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import * as L from '../motor/acuerdos.js';
import { abreCarpeta } from '../motor/guarda.mjs';
import { sirve } from '../motor/sirve.mjs';
import { HOY, PAQUETE, ejemplo, libre } from './ayudas.mjs';
import { abreNavegador } from './navegador.mjs';

const dicho = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, SOLO = dicho('--solo')?.toLowerCase(), FOTOS = dicho('--fotos'), PUERTO = Number(dicho('--puerto')) || null, casos = [];
/** `datos` cambia la empresa de ejemplo antes de abrirla. Con `suApp`, las pantallas cambiadas son las que el caso ponga en su carpeta. */
const caso = (nombre, fn, o = {}) => casos.push({ nombre, fn, ...o });
// si no se corre junto a la carpeta del paquete, se prueban las pantallas del paquete solas
const SUYAS = existsSync(basename(PAQUETE)) ? join(process.cwd(), 'app') : join(PAQUETE, 'app');
const el = (d, id) => d.acuerdos.find((a) => a.id === id), ultima = (d) => d.juntas.at(-1), limpio = ({ version, guardado, anotado, ...d }) => d, seGuardo = "JSON.stringify([localStorage, sessionStorage])", hayBoton = (t) => `[...document.querySelectorAll('.v-aviso button')].some((b) => b.innerText.trim() === '${t}')`, cierraTodas = (d) => { for (const j of d.juntas) j.cerrada = true; };
const TODAS = ['hoy', 'repaso', 'nueva', 'cierre', 'acuerdos', 'acuerdo/a1', 'personas', 'persona/tomas', 'minuta', 'minuta?ver=recordatorios'];

// ───────────── El día de la junta ─────────────

caso('Hoy dice cuántos se repasan, cuántos van tarde y qué falta decidir', async ({ dice }) => { await dice(/Hoy se repasan 5 de 6 acuerdos y 2 están atrasados/, /Un acuerdo espera una decisión de Elena|Lo que Elena tiene que decidir/, /0 de 5/); });
caso('a lo que ya se pospuso dos veces se le ofrecen primero otras salidas', async ({ p, ve, dice }) => { await ve('acuerdo/a1'); await p.toca('Nueva fecha'); await dice(/Antes de darle otra fecha[\s\S]*Ya se pospuso dos veces[\s\S]*Anotar la decisión[\s\S]*Recortarlo al primer paso[\s\S]*Dar otra fecha de todos modos/); });
caso('mover una fecha y deshacer deja la ficha idéntica', async ({ p, ve, datos }) => {
  await ve('acuerdo/a6'); const antes = await p.evalua("document.querySelector('main').innerText"), d = datos();
  await p.toca('Nueva fecha'); await p.toca('En dos semanas'); await p.toca('Guardar la fecha'); assert.equal(el(datos(), 'a6').cambios.length, 1); assert.notEqual(await p.evalua("document.querySelector('main').innerText"), antes);
  await p.toca('Deshacer'); assert.equal(await p.evalua("document.querySelector('main').innerText"), antes); assert.deepEqual(limpio(datos()), limpio(d)); assert.equal(datos().anotado, undefined);
});
caso('lo que está por completar no cuenta hasta que tiene responsable', async ({ p, ve, dice, datos }) => {
  await ve('acuerdos'); await dice(/Quedan 5 acuerdos sin cumplir y 2 están atrasados\. A otro le falta responsable o fecha/); await ve('acuerdo/a9'); await p.toca('Completar'); await p.toca('Irene'); await p.toca('Guardar'); assert.equal(el(datos(), 'a9').responsable, 'irene'); await ve('acuerdos'); await dice(/Quedan 6 acuerdos sin cumplir/);
});
caso('lo que dejó la IA con «propone» se confirma de uno en uno', async ({ p, ve, dice, datos, propone }) => {
  await propone(); await ve('acuerdos'); assert.doesNotMatch(await p.texto(), /40 sillas/); await ve('nueva'); await dice(/salieron 5 propuestas/, /Se comentó sin acuerdo \(1\)/, /¿Es el mismo que ya existe\?[\s\S]*Visitar a Hotel Mirador Azul/);
  await p.toca('Es otro'); await p.toca('Es acuerdo'); await dice(/Va 1 de 5/); assert.equal(datos().acuerdos.at(-1).id, 'j-0323-p1'); await ve('acuerdos'); await dice(/40 sillas/);
});
caso('sin saber quién ni para cuándo, se pregunta y se puede guardar así', async ({ ve, dice, en, datos, propone }) => {
  await propone(); await ve('nueva'); await dice(/Las notas dicen «alguien»\. ¿Quién revisa las quejas y para cuándo\?/); await en('Revisar las quejas', 'Es acuerdo'); await dice(/Sin responsable ni fecha/); const a = datos().acuerdos.at(-1); assert.deepEqual([a.responsable, a.fecha], [null, null]); await ve('acuerdos'); await dice(/A otros 2 les falta responsable o fecha/);
});
caso('al confirmar las cinco hay tres acuerdos nuevos, una decisión y un cambio de fecha', async ({ ve, dice, datos, propone, confirmaTodas }) => {
  await propone(); await confirmaTodas(); await dice(/Ya revisaste todo/); const m = L.minuta(datos(), HOY, { junta: 'j-0323' }); assert.deepEqual([m.nuevos.length, m.decisiones.length, m.movidos.length], [3, 1, 1]); await ve('acuerdo/a7'); await dice(/Se acordó para el\s+lun 20 abr/, /Ahora es para el\s+lun 11 may/);
});
caso('recargar no pierde lo confirmado, ni en qué iba el repaso, ni lo que estaba a medias', async ({ p, ve, dice, en, propone }) => {
  await propone(); await ve('nueva'); await en('Cerrar la compra', 'Es acuerdo'); await ve('repaso'); await p.toca('Ya se hizo'); await p.toca('Sí, a tiempo'); await dice(/2 de 5/); await p.abre(await p.evalua('location.href')); await dice(/2 de 5/, /Contar la madera/); await ve('nueva'); await dice(/Va 1 de 5/);
  await ve('persona/tomas'); await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 listo'); await p.evalua('location.reload()'); await p.reposa(); await p.toca('Pegar su respuesta'); assert.equal(await p.evalua("document.querySelector('dialog textarea').value"), '1 listo');
});
caso('la minuta trae las cinco cosas, la corta cabe y lo reservado no sale', async ({ p, ve, dice, datos, propone, confirmaTodas }) => {
  await propone(); await confirmaTodas(); await ve('acuerdo/j-0323-p1'); await p.toca('Más opciones'); await p.toca('Marcarlo como reservado'); await ve('cierre'); assert.doesNotMatch(await p.texto(), /40 sillas/); await p.toca('Marcar la decisión como reservada'); await p.toca('La sierra se compra reconstruida'); assert.doesNotMatch(await p.evalua("document.querySelector('main').innerText"), /180 mil/);
  await p.toca('Cerrar así'); assert.equal(ultima(datos()).cerrada, true); await ve('minuta'); const t = await p.evalua("document.querySelector('main').textContent"); assert.match(t, /Cerrar la compra de la sierra[\s\S]*Revisar las quejas[\s\S]*Abrir la tienda/); assert.doesNotMatch(t, /40 sillas|180 mil/);
  const m = L.minuta(datos(), HOY, { junta: 'j-0323' }); assert.ok(m.texto_grupo.length <= 1500); assert.doesNotMatch(m.texto_grupo + m.texto, /40 sillas|180 mil/); await dice(/Hay 2 puntos reservados/);
});
caso('el recordatorio de Tomás trae solo lo suyo, sale dirigido y su respuesta se confirma', async ({ p, ve, dice, datos }) => {
  await ve('persona/tomas'); await p.toca('Recordarle'); const t = await p.evalua("document.querySelector('dialog textarea').value"); assert.match(t, /1\. Bajar a tres días[\s\S]*2\. Contar la madera/); assert.doesNotMatch(t, /Mirador|sierra/); await p.toca('Copiar'); await p.toca('Sí, ya se lo mandé'); assert.equal(datos().recordatorios.length, 1);
  await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 listo, 2 para el viernes'); await p.toca('Leer la respuesta'); await dice(/1\. Ya se hizo/, /2\. Sigue para el vie 27 mar/); assert.equal(el(datos(), 'a2').cumplido, null); await p.toca('1. Ya se hizo'); await p.toca('2. Sigue para'); await p.toca('Guardar 2 respuestas'); await dice(/¿Quedó a tiempo\? Era para el lun 16 mar\./, /Contesta si quedó a tiempo/); assert.equal(el(datos(), 'a2').cumplido, null); await p.toca('No, quedó después'); await p.toca('Guardar 2 respuestas'); assert.deepEqual(el(datos(), 'a2').cumplido, { dia: HOY, nota: null, a_tiempo: false }); assert.equal(el(datos(), 'a6').fecha, '2026-03-27');
});
caso('si algo venció antes de la junta y hoy se da por cumplido, se pregunta una vez si quedó a tiempo', async ({ p, ve, dice, datos, foto }) => {
  const hoja = () => p.evalua("!!document.querySelector('dialog[open]')"), antes = limpio(datos());
  await ve('repaso'); await dice(/Repaso: 1 de 5/); await p.toca('Ya se hizo'); await dice(/¿Quedó a tiempo\?/, /Era para el lun 16 mar\./); await foto('quedo_a_tiempo'); await p.tecla('Escape'); await p.reposa(); assert.deepEqual(limpio(datos()), antes); await dice(/Repaso: 1 de 5/);      // sin contestar no se guarda nada
  await p.toca('Ya se hizo'); await p.toca('Sí, a tiempo'); await dice(/Repaso: 2 de 5/, /Quedó como cumplido, a tiempo/); assert.deepEqual(el(datos(), 'a2').cumplido, { dia: HOY, nota: null, a_tiempo: true });
  await ve('acuerdo/a2'); assert.doesNotMatch(await p.texto(), /después de su fecha/); await ve('minuta/j-0323?ver=minuta'); await dice(/Bajar a tres días[\s\S]*Tomás Ibarra Luna, a tiempo/); await ve('hoy'); await dice(/Tomás, a tiempo/);
  // los que no habían vencido, o ya habían llegado vencidos a otra junta, siguen de un toque
  for (const x of ['a5', 'a6', 'a1']) { await ve(`acuerdo/${x}`); await p.toca('Ya se hizo'); assert.equal(await hoja(), false, x); assert.deepEqual(el(datos(), x).cumplido, { dia: HOY, nota: null }, x); }
});
caso('si en su respuesta dice qué día quedó, se toma ese día', async ({ p, ve, dice, datos }) => {
  await ve('persona/tomas'); await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 quedó desde el viernes'); await p.toca('Leer la respuesta'); await dice(/1\. Ya se hizo el vie 20 mar/); await p.toca('1. Ya se hizo'); assert.doesNotMatch(await p.texto(), /¿Quedó a tiempo\?/); await p.toca('Guardar 1 respuesta'); assert.deepEqual(el(datos(), 'a2').cumplido, { dia: HOY, nota: null, quedo: '2026-03-20' });
  await ve('acuerdo/a2'); await dice(/vie 20 mar/);
});
caso('lo que ya venía pendiente de antes no dice cuándo se acordó', async ({ p, ve, dice }) => {
  await ve('acuerdo/a2'); await ve('repaso'); await dice(/Bajar a tres días/, /Era para el jue 12 feb, hace 39 días/); assert.doesNotMatch(await p.texto(), /Se acordó el|juntas vencido/); 
}, { datos: (d) => { const a = el(d, 'a2'); a.fecha = '2026-02-12'; a.creado = d.juntas.at(-2).fecha; a.junta = d.juntas.at(-2).id; a.cambios = []; a.traspasos = []; a.avances = []; } });
caso('una semana después, lo que vencía el 27 sale atrasado', async ({ p, ve, dice }) => { await ve('acuerdo/a6'); await dice(/Era para el vie 27 mar, hace 3 días/); }, { hoy: '2026-03-30' });
caso('dos ventanas: se repite encima de lo ajeno, y si es el mismo acuerdo lo dice y no guarda', async ({ p, ve, dice, datos, cambia }) => {
  await ve('acuerdo/a6'); await cambia((d) => { d.acuerdos[4] = L.cumple(d.acuerdos[4], HOY).acuerdo; }); await p.toca('Ya se hizo'); await p.toca('Guardar').catch(() => {}); assert.equal(el(datos(), 'a5').cumplido.dia, HOY); assert.equal(el(datos(), 'a6').cumplido.dia, HOY);
  await ve('acuerdo/a7'); await cambia((d) => { const i = d.acuerdos.findIndex((a) => a.id === 'a7'); d.acuerdos[i] = L.mueve(d.acuerdos[i], HOY, '2026-04-27').acuerdo; }); const v = datos().version; await p.toca('Ya se hizo'); await dice(/Alguien más lo cambió desde otra ventana, y no guardé lo tuyo\. Así quedó: Abrir la tienda en línea/); assert.equal(datos().version, v); assert.equal(el(datos(), 'a7').cumplido, null);
}, { conflicto: true });
caso('vacía, cada pantalla dice cómo empezar, y de ahí se llega a la primera junta', async ({ p, ve, dice, datos, foto }) => {
  for (const x of ['hoy', 'nueva', 'acuerdos', 'personas', 'minuta', 'repaso', 'cierre']) { await ve(x); await dice(/Empieza por agregar a quienes van a la junta/); } await foto('vacia');
  await p.toca('Agregar a alguien'); await p.toca('Guardar'); await dice(/Escribe su nombre/); await p.escribe('input', 'Elena Robledo Paz'); await p.toca('Guardar y agregar a otra persona'); await p.escribe('input', 'Tomás Ibarra Luna'); await p.toca('Guardar'); await ve('hoy'); await dice(/Ya son 2 personas/); await foto('dos_personas');
  await p.toca('Empezar la junta'); await p.escribe('input', 'Comité de los lunes'); await foto('empezar'); await p.toca('Empezar'); await dice(/Pega las notas de la junta/); if (await p.evalua('innerWidth >= 700')) await dice(/Comité de los lunes/); assert.equal(datos().serie, 'Comité de los lunes'); assert.deepEqual(datos().ritmo, { semanas: 1, dia: 1 }); assert.deepEqual(datos().personas.map((x) => x.id), ['elena', 'tomas']);
  await p.toca('Anotar un acuerdo a mano'); await p.escribe('textarea', 'traer tres cotizaciones de tarimas'); await p.toca('Tomás'); await p.toca('La próxima junta'); await p.toca('Guardar'); const a = datos().acuerdos[0]; assert.deepEqual([a.texto, a.responsable, a.fecha], ['Traer tres cotizaciones de tarimas.', 'tomas', '2026-03-30']);
  for (const x of ['hoy', 'nueva', 'acuerdos', 'personas', 'minuta', 'cierre']) { await ve(x); assert.doesNotMatch(await p.texto(), /No pude armar/); }
}, { datos: (d) => Object.assign(d, { serie: null, ritmo: undefined, personas: [], juntas: [], acuerdos: [] }) });
caso('nada se corta ni se sale, y se puede usar con el teclado', async ({ p, ve, dice, foto, datos }) => {
  for (const x of TODAS) { await ve(x); assert.deepEqual(await p.seSale(), [], x); assert.doesNotMatch(await p.texto(), /undefined|NaN|\[object|No pude armar/); await foto(x.replace(/\W+/g, '_')); }
  await ve('acuerdo/a6'); let vio = false; for (let i = 0; i < 40 && !vio; i += 1) { await p.tecla('Tab'); vio = await p.evalua("document.activeElement.innerText?.trim() === 'Nueva fecha'"); } assert.ok(vio, 'no llegué con Tab a «Nueva fecha»'); await p.tecla('Enter'); await dice(/¿Para cuándo queda\?/); await p.tecla('Escape'); assert.equal(await p.evalua("!!document.querySelector('dialog[open]')"), false); assert.equal(el(datos(), 'a6').cambios.length, 0);
});
caso('lo que ya se contestó en el repaso no se vuelve a pedir en las notas', async ({ p, ve, dice, propone, cambia }) => { await cambia((d) => { const i = d.acuerdos.findIndex((a) => a.id === 'a7'); d.acuerdos[i] = L.mueve(d.acuerdos[i], HOY, '2026-05-11').acuerdo; }); await propone(); await ve('nueva'); await dice(/Va 1 de 5/); assert.doesNotMatch(await p.texto(), /Sí, así quedó/); });
caso('«Sigue pendiente» en blanco no borra lo último que se dijo', async ({ p, ve, dice, datos }) => { await ve('acuerdo/a2'); await p.toca('Sigue pendiente'); await p.toca('Guardar'); await dice(/Depende de Óscar/, /Falta que llegue el herraje/); assert.equal(L.acuerdosAl(datos(), HOY).find((x) => x.id === 'a2').detiene.texto, 'Falta que llegue el herraje.'); });
caso('el que pasa a otra persona y el que se completa salen en el cierre y en la minuta', async ({ p, ve, dice, datos }) => {
  await ve('acuerdo/a6'); await p.toca('Más opciones'); await p.toca('Lo toma otra persona'); await p.toca('Irene'); await p.toca('Guardar'); assert.equal(el(datos(), 'a6').traspasos.length, 1); await ve('acuerdo/a9'); await p.toca('Completar'); await p.toca('Nadia'); await p.toca('Guardar'); await ve('cierre'); await dice(/Contar la madera/, /Poner al día los precios/);
  await p.toca('Cerrar la junta'); await ve('minuta'); const m = L.minuta(datos(), HOY, { junta: 'j-0323' }); assert.deepEqual([m.traspasos.length, m.completados.length], [1, 1]); await dice(/Contar la madera[\s\S]*Irene/, /Poner al día los precios[\s\S]*Nadia/);
});
caso('«1 y 2 listos» y «2 para el viernes 27» se entienden', async ({ p, ve, dice }) => { await ve('persona/tomas'); await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 y 2 listos'); await p.toca('Leer la respuesta'); await dice(/1\. Ya se hizo[\s\S]*2\. Ya se hizo/); await p.toca('Cerrar'); await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 listo, 2 para el viernes 27'); await p.toca('Leer la respuesta'); await dice(/1\. Ya se hizo[\s\S]*2\. Sigue para el vie 27 mar/); });
caso('lo reservado no sale proyectado, y la minuta que ya lo traía se tapa', async ({ p, ve, dice, datos, foto }) => {
  await ve('minuta/j-0316'); await p.toca('Mandar la del 16 mar'); await p.toca('Copiar'); await p.toca('Sí, ya salió'); assert.ok(datos().juntas.find((j) => j.id === 'j-0316').mandada); await ve('acuerdo/a5'); await p.toca('Más opciones'); await p.toca('Marcarlo como reservado');
  for (const x of TODAS) { await ve(x); assert.doesNotMatch(await p.evalua('document.body.textContent'), /Mirador/, x); } await ve('minuta/j-0316?ver=minuta'); await dice(/Esta minuta trae un acuerdo que ahora es reservado/); await foto('minuta_tapada'); await p.toca('Verla'); assert.match(await p.evalua('document.body.textContent'), /Mirador/);
  await ve('acuerdos'); await ve('acuerdo/a5'); assert.doesNotMatch(await p.texto(), /Mirador/); await p.toca('Verlo'); if (await p.evalua("!!document.querySelector('dialog[open]')")) await p.toca('Verlo'); assert.match(await p.texto(), /Mirador/); await p.toca('Ya se hizo'); assert.equal(el(datos(), 'a5').cumplido.dia, HOY); await ve('hoy'); assert.doesNotMatch(await p.evalua('document.body.textContent'), /Mirador/);
});
caso('quitar lo de hoy no destapa un acuerdo reservado, tampoco si vuelve a quedar por revisar', async ({ p, ve, en, datos, propone }) => {
  const hay = (t) => p.evalua(`[...document.querySelectorAll('main button')].some((b) => b.innerText.trim() === '${t}')`), marca = async (id) => { await ve(`acuerdo/${id}`); await p.toca('Más opciones'); await p.toca('Marcarlo como reservado'); await ve('hoy'); await ve(`acuerdo/${id}`); if (!(await hay('Más opciones'))) { await p.toca('Verlo'); if (await p.evalua("!!document.querySelector('dialog[open]')")) await p.toca('Verlo'); } };
  await marca('a5'); assert.equal(await hay('Quitar lo que anotaste hoy'), false); await p.toca('Ya se hizo'); assert.ok(el(datos(), 'a5').cumplido); await p.toca('Quitar lo que anotaste hoy'); assert.equal(el(datos(), 'a5').cumplido ?? null, null); assert.ok(L.esReservado(el(datos(), 'a5')));
  await propone(); await ve('nueva'); await en('Confirmar si alcanza', 'Es acuerdo'); await marca('j-0323-p1'); await p.toca('Más opciones'); await p.toca('Quitarlo'); assert.equal(el(datos(), 'j-0323-p1'), undefined); await ve('nueva'); assert.doesNotMatch(await p.evalua("document.querySelector('main').textContent"), /40 sillas/);
});
caso('en un celular no llega lo reservado ni las notas, y lo que se anota se guarda', async ({ p, dice, datos, servidor, foto, ve }) => {
  await ve('hoy'); await p.toca('Abrirla en un celular'); await foto('direccion'); if (!servidor.enWifi) return dice(/no está en una red/); await dice(/clave=/, /misma red/);
  await p.abre(servidor.enWifi.replace(/clave=\w+/, 'clave=otra')); assert.doesNotMatch(await p.texto(), /pendientes/); p.errores.length = 0; await p.abre(servidor.enWifi); await dice(/Hoy se repasan/, /Lo reservado y las notas de la junta se ven en la computadora/); assert.doesNotMatch(await p.evalua('fetch("/datos").then((r) => r.text())'), /Mirador|anotado/);
  await p.evalua("location.hash = '#/acuerdos/nueva'"); await p.reposa(); assert.equal(await p.evalua("!!document.querySelector('textarea')"), false); await foto('celular_nueva'); await p.toca('Anotar un acuerdo'); await p.escribe('textarea', 'pintar la bodega'); await p.toca('Irene'); await p.toca('En dos semanas'); await p.toca('Guardar'); assert.equal(datos().acuerdos.at(-1).texto, 'Pintar la bodega.'); assert.match(el(datos(), 'a5').texto, /Mirador/); await p.toca('Deshacer'); assert.notEqual(datos().acuerdos.at(-1).texto, 'Pintar la bodega.');
}, { wifi: true, datos: (d) => { el(d, 'a5').reservado = true; } });
caso('en un celular se deshace lo que toca otra junta; lo que ahí se reserva ya no se ve, y la app lo dice en vez de ofrecer «Deshacer»', async ({ p, dice, datos, servidor, ve, foto }) => {
  if (!servidor.enWifi) return; const antes = limpio(datos()); await p.abre(servidor.enWifi);
  await ve('acuerdo/a9'); await p.toca('Completar'); await p.toca('Nadia'); await p.toca('Guardar'); assert.equal(el(datos(), 'a9').responsable, 'nadia'); await p.toca('Deshacer'); assert.deepEqual(limpio(datos()), antes); assert.doesNotMatch(await p.texto(), /No se guardó|no se pudo|traspasos/i);
  // la computadora ya usó ese id en uno reservado: el del celular queda con otro, y también se quita
  await ve('acuerdos'); await p.toca('Anotar un acuerdo'); await p.escribe('textarea', 'pintar la bodega'); await p.toca('Irene'); await p.toca('En dos semanas'); await p.toca('Guardar'); assert.deepEqual([datos().acuerdos.at(-1).id, datos().acuerdos.at(-1).texto], ['j-0323-m1-2', 'Pintar la bodega.']); await p.toca('Deshacer'); assert.deepEqual(limpio(datos()), antes);
  await ve('acuerdo/a5'); await p.toca('Más opciones'); await p.toca('Marcarlo como reservado'); await dice(/Quedó reservado\. Ya solo se ve en la computadora, y ahí se le quita la marca/); await foto('celular_reservado'); assert.equal(await p.evalua(hayBoton('Deshacer')), false); assert.ok(L.esReservado(el(datos(), 'a5'))); assert.equal(await p.evalua('location.hash'), '#/acuerdos/acuerdos'); assert.doesNotMatch(await p.texto(), /No encontré/); assert.doesNotMatch(await p.evalua(seGuardo), /Mirador/);
}, { wifi: true, datos: (d) => { cierraTodas(d); d.acuerdos.push({ id: 'j-0323-m1', texto: 'Ver a un abogado.', responsable: 'oscar', fecha: '2026-03-30', junta: 'j-0323', creado: HOY, reservado: true }); } });
caso('lo que ya se guardó no vuelve a salir escrito al recargar, y si era reservado su texto no se queda en el navegador', async ({ p, ve, dice, datos, propone, en, cambia, carpeta }) => {
  await ve('acuerdos'); await p.toca('Anotar un acuerdo'); await p.escribe('textarea', 'revisar el contrato del almacén'); await p.toca('Irene'); await p.toca('La próxima junta'); await p.toca('Marcarlo como reservado'); await p.toca('Guardar'); assert.equal(datos().acuerdos.at(-1).reservado, true); assert.doesNotMatch(await p.evalua(seGuardo), /contrato del almac/);
  await p.evalua('location.reload()'); await p.reposa(); await p.toca('Anotar un acuerdo'); assert.equal(await p.evalua("document.querySelector('dialog textarea').value"), ''); await p.escribe('textarea', 'a medias'); await p.evalua('location.reload()'); await p.reposa(); await p.toca('Anotar un acuerdo'); assert.equal(await p.evalua("document.querySelector('dialog textarea').value"), 'a medias'); await p.tecla('Escape');
  // las notas que ya se leyeron tampoco se quedan
  await ve('nueva'); await p.escribe('textarea', 'Irene revisa el contrato secreto para el 30 de marzo'); await p.toca('Sacar los acuerdos'); assert.equal(datos().por_revisar.propuestas.length, 1); assert.doesNotMatch(await p.evalua(seGuardo), /contrato secreto/); await p.toca('Cambiar las notas'); assert.match(await p.evalua("document.querySelector('textarea').value"), /contrato secreto/);
  // otros datos no heredan lo que se había contestado
  await propone(); await ve('nueva'); await en('Confirmar si alcanza', 'Es otro'); assert.doesNotMatch(await p.texto(), /¿Es el mismo que ya existe\?/); const nuevos = abreCarpeta(carpeta, { hoy: HOY }); rmSync(nuevos.archivo); nuevos.guarda({ ...ejemplo(), por_revisar: null }); await propone(); await p.evalua('location.reload()'); await p.reposa(); await ve('nueva'); await dice(/¿Es el mismo que ya existe\?/); await ve('acuerdos'); await p.toca('Anotar un acuerdo'); assert.equal(await p.evalua("document.querySelector('dialog textarea').value"), '');
});
caso('el título de la ventana no dice qué trae un acuerdo reservado, ni después de verlo', async ({ p, ve }) => {
  await ve('acuerdo/a5'); assert.match(await p.evalua('document.title'), /^Acuerdo reservado \|/); await p.toca('Verlo'); if (await p.evalua("!!document.querySelector('dialog[open]')")) await p.toca('Verlo'); assert.match(await p.texto(), /Mirador/); assert.match(await p.evalua('document.title'), /^Acuerdo reservado \|/); await ve('acuerdo/a6'); assert.match(await p.evalua('document.title'), /^Contar la madera/);
}, { datos: (d) => { el(d, 'a5').reservado = true; } });
caso('con solo lo que DATOS.md pide, todas las pantallas abren y se puede anotar', async ({ p, ve, dice, datos }) => {
  for (const x of ['hoy', 'repaso', 'nueva', 'cierre', 'acuerdos', 'acuerdo/x1', 'acuerdo/x2', 'personas', 'persona/ana', 'minuta', 'minuta/j1', 'minuta?ver=recordatorios']) { await ve(x); assert.doesNotMatch(await p.texto(), /No pude armar|No encontré|undefined|NaN|\[object/, x); }
  await ve('acuerdo/x1'); await p.toca('Completar'); await p.toca('Beto'); await p.toca('Guardar'); assert.equal(el(datos(), 'x1').responsable, 'beto'); await ve('cierre'); await p.toca('Cerrar'); assert.equal(ultima(datos()).cerrada, true); await ve('minuta'); await dice(/Pintar la bodega/);
}, { datos: (d) => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, { personas: [{ id: 'ana', nombre: 'Ana Peña' }, { id: 'beto', nombre: 'Beto Luna' }], juntas: [{ id: 'j1', serie: 'Comité', fecha: '2026-03-16' }, { id: 'j2', serie: 'Comité', fecha: HOY, cerrada: false }], acuerdos: [{ id: 'x1', texto: 'Pintar la bodega.', junta: 'j1', creado: '2026-03-16' }, { id: 'x2', texto: 'Cambiar el portón.', junta: 'j1', creado: '2026-03-16', responsable: 'ana', fecha: '2026-03-20' }] }); } });
caso('la lista de «Qué revisar» de PANTALLAS.md sale completa, en su orden', async ({ p, ve, dice, datos, propone, en, carpeta }) => {
  const c = abreCarpeta(carpeta, { hoy: HOY }), deNuevo = async () => { rmSync(c.archivo); c.guarda({ ...ejemplo(), por_revisar: null }); await p.evalua("dispatchEvent(new Event('focus'))"); await p.reposa(); }, main = () => p.evalua("document.querySelector('main').textContent");
  await deNuevo(); await ve('hoy'); await dice(/Hoy se repasan 5 de 6 acuerdos y 2 están atrasados/, /Un acuerdo espera una decisión de Elena|Lo que Elena tiene que decidir/); const antes = limpio(datos());
  await ve('repaso'); await dice(/0 de 5|1 de 5/); await p.toca('Ya se hizo'); await dice(/¿Quedó a tiempo\?/); await p.toca('Sí, a tiempo'); await dice(/1 de 5|2 de 5/); await p.toca('Deshacer'); assert.deepEqual(limpio(datos()), antes); await ve('acuerdo/a1'); await p.toca('Nueva fecha'); await dice(/Antes de darle otra fecha/); await p.tecla('Escape'); assert.deepEqual(limpio(datos()), antes);
  await propone(); await ve('nueva'); await dice(/salieron 5 propuestas/, /¿Es el mismo que ya existe\?[\s\S]*Visitar a Hotel Mirador Azul/, /¿Quién revisa las quejas y para cuándo\?/); await en('Confirmar si alcanza', 'Es otro');
  for (const [t, b] of [['Confirmar si alcanza', 'Es acuerdo'], ['La sierra se compra', 'Sí, se decidió'], ['Cerrar la compra', 'Es acuerdo'], ['Revisar las quejas', 'Es acuerdo'], ['Abrir la tienda', 'Sí, así quedó']]) await en(t, b); await p.evalua('location.reload()'); await p.reposa(); await dice(/Ya revisaste todo/); assert.equal(datos().acuerdos.length, 12);
  await ve('minuta/j-0323?ver=minuta'); const m = await main(); for (const x of [/40 sillas/, /compra reconstruida/, /Cerrar la compra/, /quejas de barniz/, /tienda en línea/]) assert.match(m, x);
  await deNuevo(); await ve('acuerdo/a5'); await p.toca('Más opciones'); await p.toca('Marcarlo como reservado'); for (const x of ['repaso', 'minuta', 'minuta/j-0323?ver=minuta', 'acuerdos']) { await ve(x); assert.doesNotMatch(await p.evalua('document.body.textContent'), /Mirador/, x); } await p.escribe('input', 'Mirador'); assert.doesNotMatch(await main(), /Visitar a Hotel/);
  await ve('persona/tomas'); await p.toca('Recordarle'); const t = await p.evalua("document.querySelector('dialog textarea').value"); assert.match(t, /\n2\. /); assert.doesNotMatch(t, /\n3\. |Mirador|sierra/); await p.tecla('Escape'); await p.toca('Pegar su respuesta'); await p.escribe('textarea', '1 listo, 2 para el viernes'); await p.toca('Leer la respuesta'); await dice(/1\. Ya se hizo/, /2\. Sigue para el vie 27 mar/);
});
caso('la junta que quedó abierta se cierra otro día, y lo que se completa sale en su minuta', async ({ p, ve, dice, datos, en, foto }) => {
  await dice(/La junta del lun 23 mar quedó abierta/); await p.toca('Cerrar esa junta'); await dice(/Junta del lun 23 mar\. Quedó abierta/, /No hubo nada nuevo/); await foto('cierre_otro_dia'); await en('Poner al día los precios', 'Completar'); await p.toca('Nadia'); await p.toca('Guardar'); await p.toca('Cerrar la junta'); const m = L.minuta(datos(), '2026-03-24', { junta: 'j-0323' }); assert.deepEqual(m.completados.map((x) => [x.id, x.responsable.id, x.fecha]), [['a9', 'nadia', '2026-03-30']]); assert.equal(ultima(datos()).cerrada, true);
  await ve('hoy'); await dice(/Falta mandar la minuta del lun 23 mar/); await foto('hoy_sin_junta');
}, { hoy: '2026-03-24' });
caso('al cerrar la junta de otro día se queda en su minuta, y deshacer regresa a su cierre', async ({ p, dice, datos }) => {
  await p.toca('Cerrar esa junta'); await p.toca('Cerrar así'); await p.reposa(); await new Promise((r) => setTimeout(r, 400)); assert.match(await p.evalua('location.hash'), /^#\/acuerdos\/minuta/); await dice(/La minuta del 23 mar está lista para mandar/); assert.doesNotMatch(await p.texto(), /Hoy no hay junta/);
  await p.toca('Deshacer'); await p.reposa(); await new Promise((r) => setTimeout(r, 400)); assert.equal(ultima(datos()).cerrada, false); assert.equal(await p.evalua('location.hash'), '#/acuerdos/cierre?junta=j-0323'); await dice(/Junta del lun 23 mar\. Quedó abierta/);
}, { hoy: '2026-03-24' });
caso('a quien solo se nombra en las notas no se le cuenta como que fue ni como que faltó', async ({ p, ve, dice, datos }) => {
  await ve('nueva'); await p.escribe('textarea', 'Doña Cuca trae las cotizaciones de tarimas el jueves'); await p.toca('Sacar los acuerdos'); await p.toca('Agregar'); const cuca = datos().personas.at(-1); assert.match(cuca.nombre, /Cuca/); const en = (j) => [j.asistentes.includes(cuca.id), j.faltaron.includes(cuca.id)]; assert.deepEqual(en(ultima(datos())), [false, false]);
  await ve('cierre'); await p.toca('Cerrar así'); assert.deepEqual(en(ultima(datos())), [false, false]); assert.doesNotMatch(L.minuta(datos(), HOY, { junta: 'j-0323' }).texto, /Asistieron.*Cuca|Falt.*Cuca/);
});
caso('en la junta que sigue, quien solo salió en las notas no viene marcado, y se puede marcar', async ({ p, dice, datos }) => {
  await p.toca('Empezar la junta'); assert.equal(await p.evalua("document.querySelector('[data-foco=va-cuca]').getAttribute('aria-pressed')"), 'false'); await dice(/Agregaste a Doña Cuca desde las notas de otra junta\. Toca su nombre si vino a esta\./); await p.toca('Empezar'); const j = ultima(datos()); assert.deepEqual([j.fecha, j.asistentes.includes('cuca'), j.faltaron.includes('cuca'), j.asistentes.length], ['2026-03-30', false, false, 5]);
  await p.toca('Deshacer'); await p.evalua("location.hash = '#/acuerdos/hoy'"); await p.reposa(); await p.toca('Empezar la junta'); await p.toca('Doña Cuca'); await p.toca('Empezar'); assert.ok(ultima(datos()).asistentes.includes('cuca'));
}, { hoy: '2026-03-30', datos: (d) => { d.personas.push({ id: 'cuca', nombre: 'Doña Cuca', trato: 'Doña Cuca', de_notas: true }); cierraTodas(d); } });
caso('Hoy no habla de cifras de arriba, que en un celular no se ven', async ({ p, dice }) => { await dice(/A un acuerdo le falta responsable o fecha\. Complétalo en el repaso\./); assert.doesNotMatch(await p.texto(), /arriba no cuenta|no se cuenta entre los pendientes/); const arriba = (await p.evalua('document.body.innerText')).replace(/\s+/g, ' '); if (/Sin cumplir \d/.test(arriba)) assert.match(arriba, /Sin cumplir 5 Por completar 1 Atrasados 2/); });
caso('una propuesta reservada no se lee hasta pedirla, y en las notas su renglón está tapado', async ({ p, ve, dice, propone, foto }) => {
  await propone((x) => { x.propuestas[2].reservado = true; }); await ve('nueva'); const lee = () => p.evalua("document.querySelector('main').textContent"); assert.doesNotMatch(await lee(), /Cerrar la compra|Óscar cierra/); await foto('propuesta_reservada'); if (await p.evalua("[...document.querySelectorAll('button')].some((b) => b.innerText.includes('Ver las notas'))")) { await p.toca('Ver las notas'); assert.doesNotMatch(await p.texto(), /Óscar cierra/); await dice(/Un renglón reservado/); await p.tecla('Escape'); } else await dice(/Un renglón reservado/);
  await p.toca('Verlo'); if (await p.evalua("!!document.querySelector('dialog[open]')")) await p.toca('Verlo'); assert.match(await lee(), /Cerrar la compra/);
});
caso('la hoja de la junta y la minuta se imprimen sin menú ni botones', async ({ p, ve, foto }) => {
  await p.evalua('window.print = () => {}'); for (const [x, boton, dice] of [['hoy', 'Imprimir la hoja de la junta', /Hoja de la junta[\s\S]*Bajar a tres días[\s\S]*Acuerdos nuevos/], ['minuta', 'Imprimir', /Comité de los lunes[\s\S]*Acuerdos nuevos \(3\)/]]) {
    await ve(x); await p.toca(boton); await p.enPapel(); const t = await p.texto(); assert.match(t, dice); assert.doesNotMatch(t, /Junta nueva|Recordatorios|Empezar el repaso/); await foto(`papel_${x}`); await p.enPapel(false); await p.evalua("dispatchEvent(new Event('afterprint'))"); await new Promise((r) => setTimeout(r, 1100));
  }
});

// ───────────── Los días que no son el de la junta ─────────────

caso('el día que no hay junta, la app sigue sirviendo', async ({ p, ve, dice, datos, foto }) => {
  await dice(/2 pendientes están atrasados|3 pendientes están atrasados/, /La próxima junta es el lun 30 mar/, /Lo que falta repasar/); await ve('nueva'); await dice(/Hoy no hay junta/); await foto('nueva_sin_junta'); await p.toca('Anotar un acuerdo que faltó'); await dice(/Hoy no hay junta: queda en la del lun 23 mar/); await p.escribe('textarea', 'avisar a paquetería'); await p.toca('Óscar'); await p.toca('La próxima junta'); await p.toca('Guardar'); const a = datos().acuerdos.at(-1); assert.deepEqual([a.junta, a.fecha], ['j-0323', '2026-03-30']);
  await p.toca('Deshacer'); assert.equal(datos().acuerdos.length, ejemplo().acuerdos.length); await ve('nueva'); await p.toca('Nombre y ritmo de la junta'); assert.equal(await p.evalua("[...document.querySelectorAll('dialog [aria-pressed=true]')].map((x) => x.innerText).join()"), 'Cada semana,Lunes'); await foto('ritmo'); await p.toca('Cada dos semanas'); await p.toca('Jueves'); await p.toca('Guardar'); assert.deepEqual(datos().ritmo, { semanas: 2, dia: 4 }); await ve('hoy'); await dice(/La próxima junta es el jue 9 abr/);
}, { hoy: '2026-03-27', datos: (d) => { cierraTodas(d); ultima(d).mandada = { dia: HOY, texto: 'x', enviado: 'x', cual: 'grupo' }; d.ritmo = undefined; } });
caso('el día que toca se empieza con quienes van, y se registra la que nadie registró', async ({ p, ve, dice, datos, foto }) => {
  await dice(/Hoy toca junta\. Hay 5 acuerdos por repasar/, /No se registró la junta del lun 23 mar/); await foto('toca_junta'); await p.toca('Registrarla'); await p.toca('Óscar'); await foto('registrar'); await p.toca('Registrarla'); assert.deepEqual([ultima(datos()).fecha, ultima(datos()).asistentes.includes('oscar')], ['2026-03-23', false]); await dice(/Junta del lun 23 mar/, /Pega las notas/);
  await p.toca('Anotar un acuerdo a mano'); await p.escribe('textarea', 'revisar el techo'); await p.toca('Irene'); await p.toca('En dos semanas'); await p.toca('Guardar'); assert.equal(datos().acuerdos.at(-1).creado, '2026-03-23'); await p.toca('Leer lo que quedó').catch(() => ve('cierre?junta=j-2026-03-23')); await dice(/Revisar el techo/); await p.toca('Cerrar así'); assert.equal(ultima(datos()).cerrada, true);
  await ve('hoy'); await p.toca('Empezar la junta'); await p.toca('Tomás'); await p.toca('Empezar'); assert.deepEqual([ultima(datos()).fecha, ultima(datos()).asistentes.length, ultima(datos()).cerrada], ['2026-03-30', 4, false]); await dice(/Repaso: 3 de 5[\s\S]*Óscar Medina Vela/); await ve('hoy'); await dice(/Hoy hay junta/);
}, { hoy: '2026-03-30', datos: (d) => { d.juntas.pop(); } });
caso('«Deshacer» quita la junta que se empezó o se registró por error', async ({ p, ve, dice, datos }) => {
  const antes = limpio(datos()); await ve('hoy'); await p.toca('Empezar la junta'); await p.toca('Empezar'); assert.equal(ultima(datos()).fecha, '2026-03-30'); await p.toca('Deshacer'); assert.deepEqual(limpio(datos()), antes); assert.doesNotMatch(await p.texto(), /No se guardó|Se perdió|No pude armar/); await ve('hoy'); await dice(/Hoy toca junta/);
  await p.toca('Registrarla'); await p.toca('Registrarla'); assert.equal(ultima(datos()).fecha, '2026-03-23'); await p.toca('Deshacer'); assert.deepEqual(limpio(datos()), antes); await ve('hoy'); await dice(/No se registró la junta del lun 23 mar/);
}, { hoy: '2026-03-30', datos: (d) => { d.juntas.pop(); } });
caso('si un día no hubo junta se dice con un toque, el aviso ya no sale y se puede deshacer', async ({ p, ve, dice, datos }) => {
  await ve('hoy'); await dice(/No se registró la junta del lun 23 mar/); const antes = limpio(datos()); await p.toca('Ese día no hubo junta'); await dice(/El lun 23 mar no hubo junta/); await p.toca('Deshacer'); await dice(/No se registró la junta del lun 23 mar/); assert.deepEqual(limpio(datos()), antes); await p.toca('Ese día no hubo junta'); assert.deepEqual(datos().sin_junta, ['2026-03-23']); await p.evalua('location.reload()'); await p.reposa(); await dice(/Hoy toca junta/); assert.doesNotMatch(await p.texto(), /No se registró/);
}, { hoy: '2026-03-30', datos: (d) => { d.juntas.pop(); } });
caso('si otra ventana ya empezó la junta, la segunda lo dice y se pone al día', async ({ p, ve, dice, datos, cambia }) => {
  await ve('hoy'); await p.toca('Empezar la junta'); await cambia((d) => { d.juntas.push({ id: 'j-2026-03-30', serie: d.serie, fecha: '2026-03-30', asistentes: ['elena', 'nadia'], faltaron: ['tomas', 'oscar', 'irene'], cerrada: false }); }); await p.toca('Empezar');
  await dice(/Esa junta ya se empezó en otra ventana\. Aquí ya se ve como va/, /Hoy hay junta/); assert.equal(datos().juntas.filter((j) => j.fecha === '2026-03-30').length, 1); assert.deepEqual(ultima(datos()).asistentes, ['elena', 'nadia']);
}, { hoy: '2026-03-30', conflicto: true });
caso('los datos de una persona se cambian y sus mensajes salen dirigidos', async ({ p, ve, dice, datos, foto }) => {
  await ve('persona/tomas'); await p.toca('Cambiar'); await p.escribe('input[type=email]', 'tomas@'); await p.toca('Guardar'); await dice(/Ese correo no está completo/); await p.escribe('input[type=email]', 'tomas@ejemplo.mx'); await p.escribe('input[type=tel]', '33 1234 5678'); await foto('datos_persona'); await p.toca('Guardar'); assert.deepEqual([datos().personas[1].correo, datos().personas[1].telefono], ['tomas@ejemplo.mx', '33 1234 5678']);
  await p.evalua("window.abiertos = []; window.open = (x) => { abiertos.push(x); return {}; }; addEventListener('click', (ev) => { const a = ev.target.closest?.('a[href^=mailto], a[href*=\"wa.me\"], a[href^=whatsapp]'); if (a) { abiertos.push(a.href); ev.preventDefault(); } }, true); 0"); await p.toca('Recordarle'); await p.toca('WhatsApp'); await p.toca('Todavía no'); await p.toca('Recordarle'); await p.toca('Correo'); await p.toca('Todavía no'); const todo = await p.evalua("abiertos.join(' ')"); assert.match(todo, /523312345678|5213312345678/); assert.match(todo, /mailto:tomas(@|%40)ejemplo\.mx/);
  await ve('personas'); await p.toca('Agregar a alguien'); await p.escribe('input', 'Raúl Pineda'); await p.toca('Guardar'); assert.equal(datos().personas.at(-1).id, 'raul'); await p.toca('Deshacer'); assert.equal(datos().personas.length, 5);
});
caso('si algo cambia después de mandar la minuta, se nota', async ({ p, ve, dice, datos, foto }) => {
  await ve('cierre'); await p.toca('Cerrar así'); await ve('minuta'); await p.toca('Mandar'); await p.toca('Copiar'); await p.toca('Sí, ya salió'); await dice(/Ya la mandaste|Ya se mandó|ya salió/i); await ve('acuerdo/a6'); await p.toca('Nueva fecha'); await p.toca('En dos semanas'); await p.toca('Guardar la fecha'); await ve('minuta'); await dice(/cambió|corregida/i); await foto('minuta_corregida'); assert.ok(ultima(datos()).mandada.enviado);
});
caso('si la app se cierra, lo dice y lo escrito no se pierde', async ({ p, ve, dice, datos, apaga, prende, foto }) => {
  await ve('nueva'); await p.toca('Anotar un acuerdo a mano'); await p.escribe('textarea', 'comprar extintores'); await p.toca('Irene'); await p.toca('La próxima junta'); await apaga(); await p.toca('Guardar'); await dice(/La app se cerró y esto no se guardó\. Ábrela otra vez con «Abrir la junta»/); await foto('se_cerro'); assert.equal(datos().acuerdos.length, 9);
  await prende(); p.errores.length = 0; await p.evalua("dispatchEvent(new Event('focus'))"); await p.reposa(); assert.doesNotMatch(await p.texto(), /La app se cerró\./); await p.toca('Anotar un acuerdo a mano'); assert.equal(await p.evalua("document.querySelector('dialog textarea').value"), 'comprar extintores'); await p.toca('Guardar'); assert.equal(datos().acuerdos.at(-1).texto, 'Comprar extintores.');
}, { conflicto: true });
caso('el nombre, el color y la app se cambian en un solo archivo', async ({ p, dice, carpeta, foto, ve }) => {
  mkdirSync(join(carpeta, 'app')); copyFileSync(join(PAQUETE, 'app', 'propio.css'), join(carpeta, 'app', 'propio.css')); writeFileSync(join(carpeta, 'app', 'propio.css'), `${readFileSync(join(PAQUETE, 'app', 'propio.css'), 'utf8')}\n:root { --empresa: "Muebles Robledo"; --app: "Compromisos del comité"; --app-corto: "Compromisos"; --azul: #7A2E8E; }\n`);
  await p.evalua('location.reload()'); await p.reposa(); await dice(/Compromisos/); assert.match(await p.evalua('document.title'), /Compromisos del comité/); assert.equal(await p.evalua("getComputedStyle(document.querySelector('.v-pestanas-lista a[aria-current]')).color"), 'rgb(122, 46, 142)'); assert.equal(await p.evalua("getComputedStyle(document.querySelector('.v-motivo[data-tono=mal]')).color"), 'rgb(185, 44, 37)'); await foto('propio'); await ve('minuta'); await dice(/Muebles Robledo/);
}, { suApp: true });
caso('con la empresa de ejemplo, una franja dice que es inventada', async ({ dice }) => { await dice(/Empresa inventada\. Lo que anotes no toca tus datos/); }, { esEjemplo: true });

// ───────────── Correrlos ─────────────

const n = await abreNavegador(), malas = []; let bien = 0; if (FOTOS) mkdirSync(FOTOS, { recursive: true });
for (const [tam, ancho, alto] of [['celular', 390, 844], ['computadora', 1280, 900]].filter(([x]) => !dicho('--en') || x === dicho('--en'))) {
  console.log(`\nEn ${tam}, de ${ancho} de ancho`);
  for (const x of casos.filter((y) => !SOLO || y.nombre.toLowerCase().includes(SOLO))) {
    const carpeta = mkdtempSync(join(tmpdir(), 'acuerdos-recorrido-')), hoy = x.hoy ?? HOY, c = abreCarpeta(carpeta, { hoy }), d = { por_revisar: null, ...ejemplo() }; x.datos?.(d); c.guarda(d);
    const puerto = PUERTO ?? await libre(), p = await n.pagina({ ancho, alto }); let s; const prende = async () => { s = await sirve(c, { puerto, hoy, wifi: !!x.wifi, ejemplo: !!x.esEjemplo, ...(x.suApp ? {} : { app: SUYAS }) }); }, apaga = async () => { await s?.cierra(); s = null; }; await prende();
    const y = {
      p, carpeta, prende, apaga, servidor: s, datos: () => c.lee(), cambia: async (fn) => { const z = c.lee(); fn(z); c.guarda(z); }, ve: async (r) => { await p.evalua(`location.hash = '#/acuerdos/${r}'`); await p.reposa(); }, dice: async (...l) => { const t = (await p.texto()).replaceAll('\u00a0', ' '); for (const r of l) assert.match(t, r); },
      foto: async (nombre) => { if (FOTOS) writeFileSync(join(FOTOS, `${nombre}_${tam}.png`), await p.foto()); },
      /** Toca un botón de la tarjeta o del renglón que trae ese texto. */
      en: async (texto, boton) => { const mal = await p.evalua(`(() => { const dice = (b) => b.innerText?.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(boton)}) && b.checkVisibility(), l = [...document.querySelectorAll('article, li, .v-panel, div')].filter((x) => x.innerText?.includes(${JSON.stringify(texto)}) && [...x.querySelectorAll('button, a')].some(dice)).sort((a, b) => a.innerText.length - b.innerText.length); if (!l[0]) return 'No encontré «${boton}» junto a «${texto}»'; [...l[0].querySelectorAll('button, a')].find(dice).click(); })()`); if (mal) throw new Error(mal); await p.reposa(); },
      /** Lo que hace la IA: la orden «propone», con las propuestas del ejemplo. */
      propone: async (fn) => { const z = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo', 'propuestas.json'), 'utf8')); fn?.(z); mkdirSync(join(carpeta, 'entrada'), { recursive: true }); writeFileSync(join(carpeta, 'entrada', 'notas.json'), JSON.stringify(z)); await new Promise((si, no) => { execFile(process.execPath, [join(PAQUETE, 'motor', 'orden.mjs'), 'propone', 'entrada/notas.json', '--hoy', hoy], { cwd: carpeta }, (e, sale, mal) => (e ? no(new Error(sale + mal)) : si())); }); await p.evalua("dispatchEvent(new Event('focus'))"); await p.reposa(); },
      confirmaTodas: async () => { await y.ve('nueva'); await y.en('Confirmar si alcanza', 'Es otro'); for (const [t, b] of [['Confirmar si alcanza', 'Es acuerdo'], ['La sierra se compra', 'Sí, se decidió'], ['Cerrar la compra', 'Es acuerdo'], ['Revisar las quejas', 'Es acuerdo'], ['Abrir la tienda', 'Sí, así quedó']]) await y.en(t, b); },
    };
    try {
      await p.abre(`http://127.0.0.1:${puerto}/propio.css`); await p.evalua('localStorage.clear(); sessionStorage.clear()'); await p.abre(`http://127.0.0.1:${puerto}/?hoy=${hoy}`); await p.evalua("document.execCommand = () => true; 0"); await x.fn(y);
      // un 409 o un servidor apagado se ven en la consola del navegador aunque la app los resuelva
      const err = p.errores.filter((t) => !(x.conflicto && /409|ERR_CONNECTION|Failed to load/.test(t))); assert.deepEqual(err, [], 'la consola trae errores'); bien += 1; console.log(`  bien   ${x.nombre}`);
    } catch (e) { malas.push(`${tam}: ${x.nombre}`); console.log(`  FALLA  ${x.nombre}\n         ${e.message.replace(/\n/g, '\n         ').slice(0, 1400)}`); if (FOTOS) writeFileSync(join(FOTOS, `FALLA_${casos.indexOf(x) + 1}_${tam}.png`), await p.foto()); }
    await apaga(); if (existsSync(carpeta)) rmSync(carpeta, { recursive: true, force: true });
  }
}
await n.cierra(); console.log(`\n${bien} bien, ${malas.length} con falla.${malas.length ? `\n${malas.join('\n')}` : ''}`); process.exit(malas.length ? 1 : 0);
