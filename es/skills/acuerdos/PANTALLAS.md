# Las pantallas: cómo cambiarlas, qué trae cada una y qué revisar después

Las pantallas ya vienen hechas, en `acuerdos/app/`. Esta guía sirve cuando la persona pide cambiar algo de ellas.

## Cómo cambiar algo sin romperlo

**No edites nada dentro de `acuerdos/`.** El servidor busca cada archivo primero en `app/`, en la carpeta de la persona, y si ahí no está usa el de `acuerdos/app/`. Copia solo el archivo que vas a cambiar, con la misma ruta, y cámbialo ahí:

```sh
mkdir -p app/vistas && cp -n acuerdos/app/vistas/hoy.js app/vistas/hoy.js
```

Si el archivo ya está en `app/`, trae lo que ella pidió antes: no lo copies otra vez y haz el cambio ahí. Con `-n`, la orden no escribe encima. En Windows, revisa primero que no esté.

Los demás siguen saliendo del paquete, y así una versión nueva no borra lo que ella pidió. Para ver el cambio basta con recargar la página. Apunta en su `AGENTS.md` qué archivo cambiaste y para qué.

**El nombre, el color y la letra van en `app/propio.css`,** que se copia igual. `--empresa` es el nombre de su empresa, que sale arriba y en lo que se imprime. `--app` es el nombre de la app, y `--app-corto`, el que se usa en el celular. `--azul` es el color: de ese salen el fondo, los botones y las gráficas. El rojo, el ámbar y el verde no se cambian, porque dicen atrasado, vence hoy y cumplido.

Para lo demás:

| Qué quiere cambiar | Archivo |
|---|---|
| El nombre o el orden de las pestañas, y las cifras de arriba | `vistas/index.js` |
| Hoy y el repaso | `vistas/hoy.js` |
| Junta nueva, las propuestas y el cierre | `vistas/junta.js` |
| Lo que se pregunta al contestar un acuerdo: nueva fecha, quién lo toma, qué lo detiene | `vistas/contesta.js` |
| La lista de acuerdos y la ficha de cada uno | `vistas/acuerdos.js` |
| La gente, su ficha, sus recordatorios y lo que contestan | `vistas/personas.js` |
| La minuta y cómo se manda | `vistas/minuta.js` |
| La hoja de la junta en papel | `vistas/impresa.js` |
| La app vacía, empezar una junta, los datos de una persona, el orden del día y la dirección para los celulares | `propias.js` |

`app.js`, `registro.js`, `anota.js` y `calcula.js` hablan con el servidor, guardan lo que se anota y reúnen lo que las pantallas enseñan. Casi nunca hace falta cambiarlos. `piezas/` trae los botones, las listas y los estilos que comparten todas.

## Cómo agregar una pantalla

Una pantalla es una función que recibe `e` y `c` y regresa lo que se ve. `e` trae todo ya contado, y `calcula.js` dice qué: los acuerdos vivos en `e.vivos`, los de cada persona en `e.personas`, el repaso en `e.repaso`. `c` trae lo que se puede hacer:

| | |
|---|---|
| `c.anota({ clase, datos, aviso })` | Guarda algo y enseña el aviso con «Deshacer». El botón no sale cuando no se puede: en un celular, lo que se acaba de marcar como reservado ya solo se ve en la computadora. Las clases están al principio de `registro.js` |
| `c.liga('acuerdo', id)`, `c.ve('personas')` | La dirección de otra pantalla, para ponerla en un renglón, o pasar a ella |
| `c.apunta()`, `c.editaPersona(id)` | Abren la hoja de un acuerdo nuevo y la de los datos de alguien |
| `c.hoy`, `c.compu`, `c.en_celular` | La fecha, si la pantalla es ancha y si se abrió desde un celular de la red |

Este ejemplo enseña los pendientes de cada área. Va en `app/vistas/areas.js`:

```js
import * as v from '../piezas/componentes.js';
import { deQuien, motivoDe } from './piezas.js';

export function areas(e, c) {
  const de = Object.groupBy(e.vivos, (x) => x.responsable?.area ?? 'Sin área');
  const fila = (x) => ({ id: x.id, nombre: x.texto, motivo: motivoDe(x), contexto: deQuien(x), punta: true, href: c.liga('acuerdo', x.id) });
  return [v.frase({ titulo: 'Los pendientes de cada área' }), v.rejilla('mitades', ...Object.entries(de).map(([area, l]) => v.lista({ titulo: area, filas: l.map(fila) })))];
}
```

Luego se copia `vistas/index.js` a `app/vistas/`, se importa ahí la función y se agrega en dos lugares: en `pantallas`, con el nombre que lleva su dirección, y en `pestanas`, con su nombre y su icono. Si no va a ser una pestaña, basta con `areas: { de: 'acuerdos', titulo: 'Por área', pinta: areas }` en `pantallas` y una liga desde otra pantalla.

## Las reglas que no se tocan

Son las que hacen que la gente la siga usando y que nada se pierda. Si ella pide quitar una, explícale primero para qué está.

- **Toda cifra sale del motor.** Las pantallas no suman ni comparan fechas: usan `e` o las funciones de `DATOS.md`.
- **Nada entra sin que la persona lo confirme.** Lo que sale de las notas es una propuesta, con el renglón de donde salió. No hay «Aceptar todos».
- **Todo se puede deshacer.** Guarda siempre con `c.anota`, que lo permite, y no le hables al servidor desde una pantalla.
- **El repaso no exhibe a nadie,** porque se proyecta. Cuánto ha cumplido cada quien sale solo en su ficha y tapado hasta tocar «Mostrar», sin porcentaje y sin lugares.
- **Lo reservado no se lee por accidente.** Es lo que explica el apartado que sigue.

### Lo reservado

Puede ser un acuerdo, una decisión o una propuesta que sale de las notas. No sale en el repaso, ni en la minuta, ni en los recordatorios, ni en el orden del día. En las demás pantallas sale tapado, porque también se proyectan, y se vuelve a tapar al cambiar de pantalla.

- **Toma los textos de `e`,** que ya llegan tapados: «Un acuerdo reservado.» No los tomes de `c.datos`, de `e.crudos` ni de `e.datos.juntas`, donde vienen completos.
- **Para enseñar uno se usa «Verlo»,** que antes avisa que, si se está proyectando, todos lo van a ver. «Ocultarlo» lo vuelve a tapar ahí mismo. En las notas, «No es reservado» avisa igual, porque también enseña el texto.
- **La búsqueda no lo encuentra,** ni dice en qué filtro está. Los avisos y el botón «Deshacer» no repiten su texto.
- **La marca solo se quita a propósito,** con «Quitarle lo reservado». «Quitar lo que anotaste hoy» y la orden `deshaz` no la tocan.
- **En las notas se tapa su renglón,** que dice «Un renglón reservado».
- **Una minuta ya mandada puede traer algo que se reservó después.** La pantalla lo dice y no la enseña hasta tocar «Verla». Mientras tanto tampoco se copia, se imprime ni se manda.
- **A un celular no llega nada de esto,** tampoco las notas. Si agregas una lista nueva a los datos, tampoco llega. Así se queda, porque puede traer algo delicado.

## Qué hay en cada pantalla

`REGLAS.md` dice qué se repasa, en qué orden, qué lleva la minuta y por qué. Aquí va lo que se ve.

**Hoy.** La frase de arriba dice en qué va la junta, y debajo hay un solo botón fuerte, que es lo que toca hacer: empezar la junta, repasar, anotar lo nuevo, cerrar, mandar la minuta o recordar. Si algo espera una decisión, sale antes que la lista, con el nombre de quien la tiene que tomar. Sigue lo que se repasa, por persona, y al final lo que se cumplió desde la junta anterior. Si la última junta quedó abierta o nadie la registró, lo dice y trae el botón para arreglarlo. Si ese día no hubo junta, ahí mismo se dice, y el aviso ya no sale. Desde aquí se imprime la hoja de la junta. Al pie están «Nombre y ritmo de la junta», «Mandar el orden del día» y, si la app se abrió para los celulares, «Abrirla en un celular».

**El repaso.** Un acuerdo a la vez, en letra grande. Dice de quién es, para cuándo era, cómo se ha movido la fecha y lo último que se dijo. Tiene tres botones, «Ya se hizo», «Nueva fecha» y «Sigue pendiente», y en chico «Lo toma otra persona», «Ya no va» y «Platicarlo al final». Al contestar pasa al siguiente. Si al tocar «Ya se hizo» la primera fecha ya pasó y ninguna junta lo vio pendiente después, pregunta «¿Quedó a tiempo?», con «Sí, a tiempo» y «No, quedó después». «No vino» deja lo de esa persona para el final. Si el acuerdo espera una decisión, el botón fuerte es «Anotar la decisión». Ahí se escribe qué se decidió y, si no queda nada más por hacer, se deja prendido «Con esto ya se cumplió», que cierra el acuerdo y esconde la fecha. Ya viene prendido si el acuerdo empieza con «Decidir», «Definir» o «Escoger». Si le falta responsable o fecha, el botón fuerte es «Completarlo».

**Junta nueva.** Se pegan las notas y la app saca propuestas, o llegan las que dejaste con `propone`. En la computadora, las notas completas llegan ocultas y se leen con «Ver las notas», porque la app no reconoce todo lo delicado. La lista «Lo que no tomé como acuerdo» también llega cerrada y dice cuántas cosas conviene revisar. Al salir se vuelven a ocultar. Cada una enseña su renglón de las notas y los botones que le tocan: «Es acuerdo» y «No es acuerdo», «Sí, se decidió» y «No se decidió», o «Sí, así quedó» y «No, déjalo igual». Lo que falta se pregunta ahí mismo, y si se parece a uno que ya existe, pregunta si es el mismo. Si las notas nombran a otra persona para uno que ya existe, también pregunta si ahora lo lleva ella. Si dice que algo ya se hizo y su primera fecha ya pasó, pregunta «¿Quedó a tiempo?», igual que en el repaso. Lo que se comentó sin acuerdo sale aparte, con el botón «Sí es acuerdo». Siempre se puede anotar uno a mano. En un celular de la red solo se anota a mano.

**El cierre.** Junta lo de cada persona para leerlo en voz alta, pregunta quién faltó y pide lo que quedó sin responsable o sin fecha. Lo que se acaba de acordar se corrige o se quita ahí. También se puede cerrar así, y lo incompleto vuelve a salir en la próxima junta. Si quedan propuestas por confirmar, lo dice.

**Acuerdos.** Todos, con búsqueda y filtros. Los atrasados van del más atrasado al menos atrasado, según su última fecha. La ficha de cada uno trae qué lo detiene, sus fechas, su historia y de quién depende. En «Más opciones» se escribe mejor, pasa a otra persona o se marca como reservado.

**Personas.** Qué trae cada quien y a quién esperan los demás. En la ficha de cada persona están su recordatorio, que se corrige antes de mandarlo, y «Pegar su respuesta», que lee lo que contestó y pide confirmar cada cosa. Si dice qué día quedó, toma ese día. También sus datos: correo, celular y cómo le dicen.

**Minuta.** Una por junta, como estaba ese día. Se manda la corta para el grupo o la completa, y las dos se corrigen antes. Si la completa no cabe en el correo, la app la copia y abre el correo para pegarla. La pantalla dice cuántos puntos reservados no salen, sin decir cuáles.

## Cómo se ve y cómo habla

- Cada pantalla abre con una frase que dice qué pasa o qué hacer, y tiene un solo botón fuerte.
- En el celular, el texto principal mide al menos 15 puntos. Las notas y los letreros son más chicos. Lo que se toca mide al menos 44 de alto.
- El color nunca va solo: lleva su palabra.
- Se escribe como se le habla a un compañero: «pendiente», «ya se hizo», «¿para cuándo queda?». No se usa «incumplimiento» ni «responsable en falta».
- Las fechas van cortas y sin año, como «mar 5 sep». Los montos llevan signo de pesos.
- Lo que se imprime sale sin menú, sin botones y sin avisos.

## Qué revisar después de un cambio

**Si la computadora tiene Chrome o Edge,** corre el recorrido desde la carpeta de la persona:

```sh
node acuerdos/pruebas/recorrido.mjs
```

Abre un navegador que no se ve y usa la app como la usaría alguien, con las pantallas que cambiaste en `app/`: repasa, confirma notas, cierra la junta, manda la minuta y deshace, en ancho de celular y de computadora. Trabaja con la empresa inventada en una carpeta temporal, así que no toca los datos de la persona. Tarda unos minutos. Con `--solo "minuta"` corre solo lo que diga eso, con `--en celular` un solo ancho y con `--fotos carpeta` deja una foto de cada pantalla.

Si un caso falla porque buscaba la palabra que cambiaste, es lo esperado. Lee el mensaje y comprueba que sea solo eso.

**Después míralo tú,** con `abre --ejemplo --ventana`, en 390 y en 1280 de ancho. Si no hay Chrome ni Edge, esta lista es toda la prueba. Sigue el orden: cada parte empieza con unas órdenes, y lo que se ve depende de ellas. La página se pone al día sola al volver a ella.

Corre `empieza --ejemplo`, que deja la empresa inventada como nueva, y abre la app. Todavía no corras `propone`:

1. Hoy dice «Hoy se repasan 5 de 6 acuerdos y 2 están atrasados» y avisa que Elena tiene algo que decidir. En la computadora, arriba dice 5 sin cumplir y 1 por completar, que son los 6.
2. En el repaso, el primero es de Tomás y era para el 16 de marzo. «Ya se hizo» pregunta si quedó a tiempo. Al contestar pasa al siguiente, y «Deshacer» deja todo como estaba.
3. En «Cotizar la sierra nueva», «Nueva fecha» ofrece primero otras salidas, porque ya cambió dos veces. Cierra la hoja sin guardar.

Corre `propone acuerdos/ejemplo/propuestas.json --ejemplo`:

4. En Junta nueva hay cinco propuestas. La de las 40 sillas pregunta si es la misma que la visita al hotel: contesta «Es otro». La de las quejas de barniz pregunta quién y para cuándo.
5. Al confirmar las cinco quedan tres acuerdos nuevos, una decisión y un cambio de fecha. Si se recarga la página, siguen ahí.
6. La minuta de esa junta trae las cinco cosas.

Corre otra vez `empieza --ejemplo`, porque lo que acabas de confirmar también nombra al hotel y le deja más pendientes a Tomás:

7. Si se marca como reservado «Visitar a Hotel Mirador Azul», la palabra «Mirador» no sale en el repaso, ni en la minuta, ni al buscarla.
8. El recordatorio de Tomás trae solo sus dos pendientes. Si se pega «1 listo, 2 para el viernes», lo entiende y pide confirmarlo.
9. Nada se corta ni se sale, se puede usar con el teclado y la consola del navegador no trae errores.
10. La hoja de la junta y la minuta se imprimen sin menú ni botones.

Al final, ábranla con los datos de ella y que diga si quedó como lo quería.
