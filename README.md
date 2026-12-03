# Agents Wrapped

Tu año con agentes de código, al estilo *Wrapped*. Lee el historial que **Claude Code**, **Codex** y **Antigravity (agy)** guardan en tu computadora. Con eso genera una página tipo stories con un fondo animado (shader WebGL): horas, tokens, modelos, proyectos, herramientas, tu prompt más absurdo, tu personalidad de dev y más.

**Todo es local.** No hay cuentas, APIs ni servidores externos, y ningún dato sale de tu máquina.

<p align="center">
  <img src="docs/models-v2.jpg" alt="Slide de modelos más usados" width="260">
  &nbsp;
  <img src="docs/age.jpg" alt="Slide de edad de prompting" width="260">
  &nbsp;
  <img src="docs/summary-v2.jpg" alt="Slide final con el resumen del año" width="260">
</p>
<p align="center"><sub>Capturas generadas con los datos de ejemplo (<code>--sample</code>).</sub></p>

## Requisitos

- **Node.js 23.8 o superior.** Compruébalo con `node -v`. Si tienes una versión anterior, instala la actual desde [nodejs.org](https://nodejs.org) o con `brew install node`.
- **Al menos uno de los agentes** usado en esta computadora: Claude Code, Codex CLI o Antigravity CLI.
- No hay que instalar dependencias: no hace falta `npm install`.

## Uso rápido

```bash
git clone https://github.com/alex-lenin/agents-wrapped.git
cd agents-wrapped
node bin/cli.js
```

Si usas SSH: `git clone git@github.com:alex-lenin/agents-wrapped.git`.

Esto lee tus agentes, crea `wrapped-<año>/index.html` y lo abre en el navegador. Si quieres verlo de nuevo, abre ese mismo archivo: no necesita servidor.

¿Solo quieres ver cómo se ve? Prueba la demo con datos ficticios:

```bash
node bin/cli.js --sample
```

## Opciones

| Opción | Qué hace |
|---|---|
| `--year 2026` | Año a resumir (por defecto, el año actual) |
| `--agents claude,codex,agy` | Qué agentes incluir (por defecto, todos los que encuentre) |
| `--redact` | Oculta el texto de tus prompts; recomendable antes de compartir |
| `--serve` | Sirve la página en tu red local para abrirla desde el teléfono |
| `--port 8080` | Puerto para `--serve`; si está ocupado, usa el siguiente |
| `--out ./carpeta` | Carpeta de salida (por defecto, `./wrapped-<año>`) |
| `--no-open` | No abrir el navegador al terminar |
| `--sample` | Usa los datos de ejemplo (`web/sample.json`) en lugar de los tuyos |
| `--json` | Imprime los datos agregados en la terminal y no genera la página |
| `--help` | Muestra la ayuda |

Ejemplos:

```bash
node bin/cli.js --agents claude          # solo Claude Code
node bin/cli.js --redact --serve         # para enseñarlo en el teléfono sin mostrar tus prompts
node bin/cli.js --year 2026 --out ~/Desktop/mi-wrapped
```

Para usarlo como comando desde cualquier carpeta: `npm link` (una vez, dentro del proyecto). Después basta con `agents-wrapped`.

## Verlo en el teléfono

```bash
node bin/cli.js --serve
```

La terminal muestra dos direcciones:

```
En esta compu:   http://localhost:8080
En tu teléfono:  http://192.168.x.x:8080  (misma red Wi‑Fi)
```

Abre la segunda en el navegador del teléfono. Debe estar conectado a la misma Wi‑Fi que la computadora. Detén el servidor con `Ctrl+C`.

- Es una dirección de tu red local: no se puede abrir desde internet.
- Cualquiera conectado a tu misma red sí puede abrirla. En redes compartidas (oficina, café, hotel) usa `--redact`.
- Si la red bloquea la conexión entre dispositivos, envíate el archivo `wrapped-<año>/index.html` (por AirDrop, por ejemplo) y ábrelo directamente.

## Controles

- **Avanzar:** toca la parte derecha, pulsa `→` o desliza hacia la izquierda.
- **Retroceder:** toca la parte izquierda, pulsa `←` o desliza hacia la derecha.
- **Pausar:** mantén presionado, pulsa `espacio` o usa el botón de pausa.
- **Al final:** puedes descargar la tarjeta resumen como PNG (1080×1920) o volver a empezar.

## Qué muestra

Intro · tu primer prompt del año · horas con agentes · tokens · modelos más usados · proyectos más trabajados · herramientas y comandos · sesión más larga · tu ritmo (hora pico y calendario) · palabras más usadas · premio al prompt sin sentido · tu prompt en repeat · tu edad de prompting · recibo del año · personalidad de dev · tu año como libro · mes a mes · resumen descargable.

## Privacidad

- **Solo lectura.** No modifica nada: las bases de datos se abren en modo de solo lectura.
- **Un único archivo.** La página generada lleva tus datos dentro y no hace ninguna petición a internet.
- **Incluye texto de tus prompts.** El primero del año, el más repetido, el "sin sentido", el más largo y la nube de palabras. Revísala antes de compartirla, o genera la versión con `--redact`. Aun así, la nube de palabras y los nombres de tus proyectos seguirán apareciendo.

## De dónde salen los datos

| Agente | Archivos |
|---|---|
| Claude Code | `~/.claude/projects/*/*.jsonl` y `~/.claude/history.jsonl` |
| Codex | `~/.codex/state_*.sqlite`, `~/.codex/thread_history_*.sqlite` y `~/.codex/history.jsonl` |
| Antigravity | `~/.gemini/antigravity-cli/` (`history.jsonl`, `conversation_summaries.db` y `conversations/*.db`) |

Limitaciones:

- **Antigravity no guarda tokens.** Aparece sin tokens, y su tiempo activo se estima a partir del ritmo de tus prompts.
- **Claude Code borra los historiales antiguos.** Por defecto los elimina tras unos 30 días, así que es posible que tu Wrapped de Claude Code solo cubra las últimas semanas. Para conservar más historial, sube `cleanupPeriodDays` en `~/.claude/settings.json`.
- **"Horas" es tiempo activo.** Suma los turnos en que un agente estuvo trabajando, no el tiempo que tuviste la sesión abierta.
- **El costo es una estimación.** Solo se calcula para Claude Code, con los datos que guarda la propia herramienta.

## Problemas comunes

| Problema | Solución |
|---|---|
| `No encontré actividad de agentes en 2026` | No hay historial de ese año. Prueba otro con `--year`, o confirma que usaste los agentes en esta computadora y con este usuario. |
| Un agente aparece como `no encontrado` | Es normal si no lo usas: se omite y el resto funciona igual. |
| Error con `node:sqlite` o `zstd` | Tu Node es anterior a la 23.8. Actualízalo. |
| El fondo no se anima | Tu navegador no tiene WebGL2. Se usa un degradado en su lugar y todo lo demás funciona. |
| ¿Dónde quedó el PNG en el iPhone? | En la app Archivos → Descargas. Desde ahí puedes guardarlo en Fotos. |

Solo está probado en **macOS**. Las rutas de los agentes son las mismas en Linux, así que debería funcionar, pero no está verificado. En Windows no se ha probado.

## Para desarrolladores

```
bin/cli.js               CLI: lee las opciones y orquesta todo
src/collectors/*.js      un lector por agente -> sesiones y prompts en un formato común
src/stats.js             agrega todo en el objeto de datos que usa la página
src/text.js              palabras, prompt sin sentido, personalidad, título del libro
src/render.js            empaqueta web/ + los datos en un solo HTML
src/serve.js             servidor local para --serve
web/shader.js            fondo WebGL2 (paletas y modos por slide)
web/slides.js            contenido de cada slide
web/app.js               navegación, animaciones y exportación a PNG
web/sample.json          datos ficticios para --sample
```

- **Inspeccionar los datos:** `node bin/cli.js --json`.
- **Ver una slide concreta, en pausa y sin animaciones:** abre la página generada con `?still#<id>`, por ejemplo `wrapped-2026/index.html?still#tokens`. Útil para capturas.
- **Ids de las slides:** `intro`, `first`, `time`, `tokens`, `models`, `projects`, `tools`, `longest`, `calendar`, `words`, `nonsense`, `repeat`, `age`, `receipt`, `persona`, `book`, `months`, `summary`.

## Licencia

[MIT](LICENSE)
