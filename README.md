# Acuerdos de la junta

Una app que guarda lo que se acordó en cada junta y te dice quién quedó de qué, para cuándo y qué ya va atrasado.

Es para quien lleva una junta que se repite y da seguimiento a los pendientes. Funciona en tu computadora, con tus datos, y Anotado no los recibe. Puedes probarla antes con una empresa inventada en [anotado.ai/app/acuerdos-de-la-junta/](https://anotado.ai/app/acuerdos-de-la-junta/).

## Cómo armarla con tus datos

Tu IA la arma por ti: acomoda tus archivos, comprueba contigo que no falte ningún acuerdo y te la deja lista. Necesitas dos cosas:

- **Una IA que abra carpetas de tu computadora:** Claude, ChatGPT (en su parte «Codex») o Antigravity, de Google. El chat del navegador no alcanza. En [anotado.ai/con-tu-ia](https://anotado.ai/con-tu-ia) están los pasos y los precios de cada una.
- **Tus archivos.** Tus notas de la última junta, la lista de quienes van y tus pendientes, si ya los llevas en Excel.

### Si ya usas una de esas IA

Crea una carpeta nueva llamada `Mi junta`, ábrela en tu IA y pégale este mensaje. Ella baja lo que falta.

```text
Quiero armar mi app «Acuerdos de la junta» con el paquete de Anotado. Usa el que ya esté en esta carpeta (`acuerdos.zip` o la carpeta `acuerdos`). Si no está, baja `https://github.com/Anotado-AI/acuerdos-de-la-junta/releases/download/v1.0.0/acuerdos.zip` a esta carpeta. No hace falta git; si necesitas permiso para usar internet, pídemelo y dime de qué dirección es. Si no puedes bajarlo, no busques otra vía: dime que lo baje yo de `anotado.ai/app/acuerdos-de-la-junta`.

Antes de abrir o mover nada, revisa la carpeta. Si hay otra app, detente y avísame. Si ya está armada mi app aquí, no encimes nada y sigue «Si aquí ya está esta misma app» en `acuerdos/CONSTRUYELA.md` para respaldar mis datos y cambios. Si no, descomprime el `.zip` si hace falta, comprueba con `HUELLAS.txt` que llegó completo; si algo no coincide, no corras nada y dime que baje otra vez el `.zip` de esa página. Si todo coincide, lee `acuerdos/CONSTRUYELA.md`. Antes de usar sus programas, lee el código, explícame en palabras sencillas qué hace y si viste algo raro, y sigue los pasos.

No programo: háblame en palabras de mi negocio. Trabaja solo en esta carpeta, no me pidas contraseñas y pregúntame antes de abrir cualquier archivo con nombres de clientes o empleados.
```

### Si prefieres bajar el archivo tú

1. Baja [acuerdos.zip](https://github.com/Anotado-AI/acuerdos-de-la-junta/releases/download/v1.0.0/acuerdos.zip). No necesitas cuenta de GitHub.
2. Ponlo en una carpeta nueva llamada `Mi junta` sin abrirlo (si tu navegador lo abrió solo, mueve la carpeta que salió).
3. Abre esa carpeta en tu IA y pégale el mensaje de arriba.

### Si usas plugins o skills

- **En Claude,** agrega `Anotado-AI/acuerdos-de-la-junta` desde la pantalla de plugins e instala `acuerdos`. En Claude Code también puedes escribir `/plugin install acuerdos --marketplace Anotado-AI/acuerdos-de-la-junta`.
- **En otra IA que use skills,** copia la carpeta `es/skills/acuerdos` a donde guardas tus skills.

Después pídele: «Ayúdame a armar mi app Acuerdos de la junta».

## Cuando ya esté armada

La abres con doble clic, sin IA. Puedes pegar tú las notas de cada junta; tu IA las entiende mejor.

## Qué hay en este repositorio

| Carpeta o archivo | Qué es |
|---|---|
| `es/skills/acuerdos/` | La app completa en español. Trae lo mismo que `acuerdos.zip` |
| `es/skills/acuerdos/CONSTRUYELA.md` | La guía que sigue tu IA. La primera parte es para ti |
| `es/skills/acuerdos/HUELLAS.txt` | La lista de archivos para comprobar que llegaron completos |

La app no manda tus datos a internet. Tu IA sí envía lo que lee de tus archivos a la empresa que la hace: la guía explica qué ve y qué no.

Ya la armamos completa con Claude, ChatGPT y Antigravity. La probamos en Mac y todavía no en Windows, así que ahí algo puede fallar.

## Qué puedes hacer con ella

Puedes usarla y cambiarla en tu empresa, y compartirla sin cobrar y sin fines comerciales. Un consultor puede cobrarte por instalarla o adaptarla a tu negocio.

Nadie puede venderla, ni sola ni como parte de otro producto. Las condiciones completas están en [LICENSE.txt](LICENSE.txt), en inglés (Sustainable Use License 1.0).

¿Encontraste un error? Repórtalo en [Issues](https://github.com/Anotado-AI/acuerdos-de-la-junta/issues), sin datos de tu negocio.
