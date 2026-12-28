# Cambiar por un paquete nuevo sin perder sus datos

Los datos de la persona están en `datos/`, y lo que cambiaron de las pantallas, en `app/`. Las dos carpetas están en `Mi junta`, afuera de `acuerdos/`, así que cambiar el paquete no las toca. Aun así, el nuevo se abre aparte, se prueba y se compara antes de cambiar uno por otro.

Hazlo solo si ella dice que sí. Las órdenes de Mac van abajo y se corren desde su carpeta, `Mi junta`, que es la que tiene `acuerdos/` adentro. En Windows son los mismos pasos, con `Move-Item` y `Compare-Object`.

1. **Cierren la app.** Que ella cierre la ventana con texto, o detén tú la tarea si la abriste.

2. **Pídele que duplique la carpeta `Mi junta` completa** y guarde la copia en otro lugar de su computadora. Lo hace ella, porque tú no sales de esta carpeta. Espera a que te diga que ya quedó.

3. **Abre el paquete nuevo aparte.** Haz `nuevo/`. Si ya había una carpeta con ese nombre, es la que quedó de otra actualización: esta orden la aparta en `respaldos/acuerdos/`, con la fecha, y hace una vacía. Explícaselo antes y córrela sola:

   ```sh
   if [ -e nuevo ]; then mkdir -p respaldos/acuerdos && mv nuevo "respaldos/acuerdos/nuevo_anterior_$(date +%Y-%m-%d_%H%M%S)"; fi; mkdir nuevo
   ```

   Pídele que ponga ahí el `acuerdos.zip` que acaba de bajar, y no junto a `acuerdos/`. Si su navegador ya lo abrió, que pase a `nuevo/` la carpeta que salió. Ya que esté, ábrelo ahí con las órdenes del paso 1 de `CONSTRUYELA.md`, que también comprueban sus huellas:

   ```sh
   cd nuevo
   # aquí van las órdenes del paso 1
   cd ..
   ```

   **Lee lo que cambió.** Un archivo con la misma huella es el mismo que ya se revisó al armar la app. Esta orden primero comprueba que el paquete de antes siga como llegó, y luego dice qué archivos son otros. Antes de la lista no debe salir nada:

   ```sh
   (cd acuerdos && shasum -a 256 -c HUELLAS.txt 2>/dev/null | grep -v ': OK$'); diff acuerdos/HUELLAS.txt nuevo/acuerdos/HUELLAS.txt | grep '^[<>]' | awk '{print $3}' | sort -u
   ```

   De los que salgan, compara con el de antes los diez que el paso 2 de `CONSTRUYELA.md` pide leer completos, uno por uno, y lee lo distinto. Por ejemplo:

   ```sh
   diff acuerdos/motor/sirve.mjs nuevo/acuerdos/motor/sirve.mjs
   ```

   En los demás basta con la búsqueda de ese mismo paso, corrida desde `nuevo/`. Usa el `CONSTRUYELA.md` nuevo, por si su lista cambió. Si el paquete de antes no está como llegó, no te sirve para comparar: revisa el nuevo igual que la primera vez.

   Después corre sus pruebas:

   ```sh
   (cd nuevo/acuerdos && node --test)
   ```

   Si una falla, no cambies de paquete hasta saber por qué. Si la única que falla es la que empieza con «Velocidad:», solo es lentitud: haz lo que dice el paso 2 de `nuevo/acuerdos/CONSTRUYELA.md`, corriéndola desde `nuevo/`.

4. **Revisa que lo de ella siga funcionando con el nuevo.** Sus datos y las pantallas que cambiaron están afuera del paquete, y ahí se quedan. Esta orden abre el paquete nuevo con las pantallas de su carpeta `app/` y la empresa inventada, sin tocar sus datos:

   ```sh
   node nuevo/acuerdos/motor/orden.mjs abre --ejemplo --ventana
   ```

   Recorre las pantallas que cambiaron. El `AGENTS.md` de su carpeta dice cuáles son y para qué. Si tiene Chrome o Edge, `node nuevo/acuerdos/pruebas/recorrido.mjs` las prueba todas. De cada archivo de `app/` que no sea `propio.css`, mira también qué cambió en el original:

   ```sh
   diff acuerdos/app/vistas/hoy.js nuevo/acuerdos/app/vistas/hoy.js
   ```

   Si cambió, copia el nuevo a `app/` y haz ahí otra vez el cambio de ella. No dejes el archivo viejo completo, porque le quitaría lo que el paquete trae de nuevo.

5. **Compara la lista de acuerdos de la vieja y de la nueva.** No debe salir ninguna diferencia:

   ```sh
   diff <(node acuerdos/motor/orden.mjs estado --todo) <(node nuevo/acuerdos/motor/orden.mjs estado --todo)
   ```

   Si sale alguna, busca la razón en `REGLAS.md` del nuevo y enséñasela a ella con las dos versiones. Ella decide si se cambia. De lo reservado esa lista solo dice cuántos hay, así que lo revisa ella en la app, en el último paso.

6. **Cambia una por otra.** La vieja no se borra: pasa a `respaldos/acuerdos/`, con la fecha en el nombre. Esta orden mueve carpetas, así que explícasela antes y córrela sola:

   ```sh
   mkdir -p respaldos/acuerdos && mv acuerdos "respaldos/acuerdos/paquete_anterior_$(date +%Y-%m-%d_%H%M%S)" && mv nuevo/acuerdos acuerdos
   ```

7. **Ábranla juntos.** Corre otra vez `acceso`, con `--wifi` si también la abre en los celulares. Pídele que la abra con el doble clic y revisen que esté lo que ella había anotado.

   ```sh
   node acuerdos/motor/orden.mjs acceso
   ```

   Escribe en el `AGENTS.md` qué día se actualizó. La carpeta `Mi junta` no cambia de nombre ni de lugar, y en `nuevo/` queda nada más el `.zip`. La próxima vez, el paso 3 aparta esa carpeta.

Queda una copia con todos sus datos, la que ella guardó en otro lugar. Dile dónde está y que ella decida si la borra. Tú no la borres.
