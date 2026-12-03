# LousIA

[English](../../README.md) · [Português](README.pt-BR.md) · **Español** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Русский](README.ru.md)

Un servidor **MCP** que le da a Claude (Desktop o Code) una pizarra. Hablas con Claude, Claude llama a las herramientas de LousIA y una página local (hecha con [Excalidraw](https://github.com/excalidraw/excalidraw)) muestra el diagrama dibujándose en tiempo real.

![LousIA dibujando una clase en vivo](../demo.gif)

Funciona con tu suscripción de Claude: no necesitas una clave de la API de Anthropic. Las notas de diseño originales (en portugués) están en [tutor-lousa-ia.md](../tutor-lousa-ia.md).

> Las descripciones de las herramientas y las instrucciones de enseñanza que lee Claude están en portugués de Brasil, así que las clases salen en portugués por defecto. Pídele a Claude que enseñe en otro idioma y lo hará.

## Inicio rápido

Requisitos: **Node.js 22 o superior** y Claude Desktop o Claude Code.

```bash
git clone <este repositorio> lousia
cd lousia
npm install
npm run build        # genera web/dist (la página) y dist/server.js (el servidor MCP)
```

Añade el servidor a Claude (abajo), pide **"explícame cómo funciona una API REST dibujando en la pizarra"** y abre **http://localhost:5175**.

### Recomendado: el servidor como servicio

Un solo servidor, siempre activo, y todos los chats se conectan a él (sin pelear por el puerto, sin reiniciar Claude Desktop):

```bash
npm run service install   # Windows (WinSW, desde una terminal de administrador), Linux (servicio systemd de usuario) o macOS (launchd)
npm run mcp:config        # muestra qué pegar en Claude Desktop (vía mcp-remote) y el comando de Claude Code
```

Compruébalo en http://127.0.0.1:5175/health. PM2, MCP Inspector, Uptime Kuma y Tailscale se explican en [deploy/README.md](../../deploy/README.md).

### Alternativa: que Claude inicie el servidor

**Claude Code**

```bash
claude mcp add lousia -- node "/ruta/a/lousia/dist/server.js"
```

**Claude Desktop**: abre `claude_desktop_config.json` (Configuración → Desarrollador → Editar configuración) y añade:

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["/ruta/a/lousia/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

Reinicia Claude Desktop después de guardar.

## Configuración

Todas las variables son opcionales y están explicadas en [.env.example](../../.env.example). Defínelas en el bloque `env` de la configuración de Desktop, o copia `.env.example` a `.env` en la raíz del proyecto. El servidor lee `.env` al iniciar; los valores de Desktop tienen prioridad.

| Variable | Para qué | Por defecto |
|---|---|---|
| `LOUSA_PORT` | Puerto de la pizarra | `5175` |
| `LOUSA_MODOS` | Grupos de herramientas: `basic`, `languages`, `exam`, `flashcards`, `obsidian` o `all` | `basic` |
| `LOUSA_ARCHIVE` | `1` archiva la clase anterior al empezar otra y activa `board_archive` | desactivado |
| `LOUSA_OBSIDIAN` | Ruta de tu bóveda de Obsidian | — |
| `LOUSA_PASTAS_IMAGENS` | Carpetas permitidas para imágenes locales (separadas por `;`) | ninguna |
| `LOUSA_DADOS_DIR` / `LOUSA_CACHE_DIR` | Carpeta de datos y carpeta de caché de imágenes | `.lousa-cache` |
| `LOUSA_ORIGENS` | Orígenes https adicionales de la página (p. ej., la dirección de `tailscale serve`) | ninguno |

## Herramientas

| Herramienta | Entrada | Qué hace |
|---|---|---|
| `board_step` | `nodes?`, `edges?`, `notes?`, `tables?`, `highlight?`, `zoom?` | **La principal:** un paso entero de la clase (una idea) en una sola llamada, aplicado de una vez. Si una parte no es válida, no se aplica nada. `tables`: `{id, title?, columns (2–5; la 1.ª vacía = etiquetas de fila), rows (hasta 12)}`; el mismo `id` la reemplaza |
| `board_clear` | `title` | Empieza una clase nueva (con `LOUSA_ARCHIVE=1`, la anterior se archiva) |
| `board_image` | `id`, `source` (URL o archivo local) **o** `svg` (hasta 20 KB), `caption`, `size?: "small" \| "medium" \| "large"` | Coloca una imagen, o un SVG dibujado por Claude, con pie de foto, **como un nodo** del diagrama |
| `board_search_image` | `term` (en inglés) | Busca imágenes libres en Wikimedia Commons y devuelve candidatas con URL y licencia |
| `board_delete` | `ids: string[]` | Borra elementos (un nodo se lleva sus conexiones); los ids inexistentes generan avisos |
| `board_edit` | `id`, `text?`, `size?`, `adjust?: "increase" \| "decrease"`, `color?`, `place?` \| `next_to?` \| `below?` \| `auto?` | Cambia texto, tamaño y color, o mueve el elemento (`auto` lo devuelve al diseño automático) |
| `board_highlight` | `id`, `style?: "circle" \| "underline" \| "blink"`, o `place?` / `x`, `y` (0 a 1) y `radius?` | Resaltado temporal (~3 s). Con `place` o `x,y` rodea un punto **dentro** del elemento (p. ej., un estado en un mapa). No cambia el estado |
| `board_zoom` | `target: id \| "all"`, `level?` (1 = 100 %) | Acerca la cámara a un elemento, o vuelve a la pizarra entera |
| `board_view` | — | Captura la pizarra como imagen para que Claude revise el diseño |
| `board_read` | `detail?: "summary" \| "full"` | Resumen de la pizarra: elementos con ids, conexiones, notas, tablas y las **marcas del usuario** (la más reciente primero, con lo que cada una cubre, toca o tiene cerca) |
| `board_correction` | `wrong`, `right`, `explanation?`, `language: "en" \| "es"`, `id?` | Modo `languages`: escribe en la columna **Correcciones** |
| `board_vocabulary` | `word`, `translation`, `example`, `language`, `id?` | Modo `languages`: tarjeta de vocabulario |
| `board_hide` / `board_reveal` | `ids` (o `"all"` para revelar) | Modo `exam`: oculta elementos tras un "?" sin cambiar el diseño, y los revela |
| `board_flashcards` | `extras?: {front, back}[]` | Modo `flashcards`: convierte la clase en tarjetas de repaso espaciado |
| `board_archive` | `action: "list" \| "delete"`, `file?`, `all?` | Solo con `LOUSA_ARCHIVE=1`: lista o borra definitivamente clases archivadas |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | Modo `obsidian`: busca en tus notas y guarda la clase como nota |

Valores aceptados:
- `kind` del nodo: `actor`, `process`, `data`, `concept`, `external`.
- `style` de la nota: `keyword`, `list`, `formula`.
- `size` del texto: `small`, `medium`, `large`, `title`.
- `place`: `center`, `top`, `bottom`, `left`, `right`, `top_left`, `top_right`, `bottom_left`, `bottom_right`.
- Colores: una paleta cerrada de nombres (`black`, `grey`, `blue`, `red`, `green`…), sin hex.

Claude **nunca envía coordenadas**: el diseño es automático (ELK). Los errores vuelven con `isError` y dicen qué corregir.

### En la página

- **Encuadre:** la cámara encuadra la pizarra tras cada cambio. Si haces zoom o la desplazas, se pausa 15 s.
- **Marcas:** lo que **tú** dibujas se envía al servidor como "marcas", con los elementos que cada una cubre o toca. Así responde Claude a "¿qué es esto?" (`board_read`).
- **Cambios a mano:** borrar un elemento de la clase en la página también lo borra en el servidor; moverlo (o cambiar el tamaño de una imagen) se conserva.
- **Biblioteca:** el panel de biblioteca de Excalidraw (arriba a la derecha) acepta archivos `.excalidrawlib`.

### Obsidian

Indica la ruta de la bóveda en **`LOUSA_OBSIDIAN`** y activa el modo `obsidian`.

- **`obsidian_search`:** busca en tus notas `.md` por título (con más peso) y contenido, y devuelve las 5 mejores con fragmentos para que Claude cite `[[Nombre de la nota]]`. Ignora `.obsidian/` y `.trash/`.
- **`obsidian_save_lesson`:** crea `LousIA/AAAA-MM-DD - <título>.md` con resumen, conceptos, relaciones, notas, correcciones, vocabulario y tarjetas (formato `frente::reverso` del plugin *Spaced Repetition*), más un **PNG de la pizarra** en `LousIA/anexos/`.
- **Seguridad:** solo lee y escribe **dentro de la bóveda**; los enlaces hacia fuera se ignoran y ninguna nota se sobrescribe.

### Tarjetas (flashcards)

- El mazo está en `.lousa-cache/flashcards.json`, con la planificación SM-2 de cada tarjeta.
- **Repasar:** el botón **"Revisar (N)"** de la página abre las tarjetas que vencen hoy.
- **Anki:** `http://localhost:5175/api/flashcards.csv` descarga todas las tarjetas (`frente;reverso`).
- **Seguridad:** la API solo acepta respuestas de la propia página de LousIA (comprobación de `Origin`).

### Imágenes

- **Como nodos:** una imagen es un nodo del diagrama, cuenta para el límite de 12 y se puede conectar por su `id`.
- **Quién descarga:** el **servidor** descarga, valida y guarda en `.lousa-cache/imagens/<sha256>.<ext>`; la página la carga de `http://localhost:5175/images/...`.
- **Validación:** solo `http(s)` público (rechaza IPs privadas, también vía DNS, y revalida las redirecciones); tipo decidido por el contenido; límites de 5 MB y 10 s.
- **SVG:** saneado (sin `script`, `foreignObject`, eventos `on*`, `<style>` ni enlaces externos) y servido con una CSP que lo bloquea todo.
- **Archivos locales:** solo dentro de las carpetas de `LOUSA_PASTAS_IMAGENS` (usa la ruta completa).

### Guardar la pizarra

- El estado está en `.lousa-cache/lousa.json`, se escribe en cada cambio (con debounce y escritura atómica) y se carga al iniciar.
- Archivo dañado: la pizarra empieza vacía y el archivo malo se guarda como `lousa.json.bad`.
- Con `LOUSA_ARCHIVE=1`, `board_clear` archiva la clase anterior en `.lousa-cache/historico/`.
- Los archivos guardados por versiones antiguas (campos en portugués) se convierten al abrirlos.

### Ahorro de tokens

Las definiciones de las herramientas viajan con **cada** mensaje a Claude, así que LousIA las mantiene pequeñas:
- El "manual del profesor" se envía una sola vez, en las instrucciones del servidor ([instructions.ts](../../server/src/interfaces/mcp/instructions.ts)).
- `LOUSA_MODOS` activa solo los grupos que usas.
- `board_step` aplica una idea entera en una llamada.
- El archivo está desactivado por defecto, lo que también oculta `board_archive`.
- Un test falla si la lista de herramientas supera el presupuesto (2.600 tokens en modo básico).

## Skill de profesor (Claude Desktop)

[skills/professor-lousia/](../../skills/professor-lousia) enseña a Claude a dar clase en la pizarra: el ciclo de la clase, el tono de profesor, los comandos del alumno, guiones por tipo de tema y qué hacer con cada error.

1. `npm run skill` genera `dist/professor-lousia.zip`.
2. En Claude Desktop: Configuración → Capacidades → Skills → subir el zip.
3. ¿Cambiaste la carpeta? Ejecuta `npm run skill` de nuevo y vuelve a subirlo.

El test [skill.test.ts](../../tests/server/interfaces/mcp/skill.test.ts) falla si la skill menciona una herramienta que no existe.

## Desarrollo

```bash
npm run dev          # servidor (5175, recarga automática) + página con hot reload en http://localhost:5173
npm run demo         # en otra terminal: hace el papel de Claude y da una clase de API REST
npm run record:demo  # graba la demo en docs/demo.gif (necesita Chrome y ffmpeg)
npm run export:anki  # exporta las flashcards a Anki (.apkg; Python + pip install -r scripts/requirements.txt)
npm run stats        # lo que estudiaste: clases por mes, errores repetidos, flashcards (Python)
npm test             # Vitest (tests/)
npm run check        # typecheck + lint + formato + tests
npm run knip         # código y dependencias sin uso
```

Si el puerto 5175 ya lo usa otra LousIA (Desktop y Code abiertos a la vez, o `dev` + `demo`), la segunda instancia pasa a ser un **relay**: publica su pizarra en la primera. Queda una sola página, con la clase más reciente.

Lee [CONTRIBUTING.es.md](CONTRIBUTING.es.md) antes de abrir un pull request.

## Arquitectura

```
server/src/
  domain/          reglas puras de la clase, sin disco ni red (board/, layout/, flashcards/)
  application/     BoardStore: cola de operaciones, diseño, publicación
  infrastructure/  disco (storage/), imágenes, Obsidian, mazo, logs, .env
  interfaces/      mcp/ (herramientas e instrucciones), http/ (página, API, WebSocket, relay), bridge/
  main.ts          punto de entrada
web/src/
  app/             App.tsx (Excalidraw + conexiones)
  canvas/          constructores puros de la escena (nodos, flechas, notas, correcciones, tablas) y el aplicador de la escena
  interaction/     cámara, resaltados, cambios del usuario (borrados, movimientos, marcas), informe de diseño
  sync/            conexión WebSocket
  review/          repaso de tarjetas
shared/board.ts    contrato servidor ↔ página (zod)
tests/             refleja server/ y web/
```

**Regla de capas** (comprobada por oxlint): `domain` no importa nada de fuera, `application` solo usa `domain`, e `infrastructure` nunca usa `interfaces`.

**WebSocket:**
- El servidor envía siempre la pizarra entera (`{type: "snapshot", version, board}`), ya posicionada.
- Comandos que no forman parte del estado: `camera`, `highlight`, `circle`, `export_png`.
- La página envía las marcas (`{type: "markups"}`), los borrados (`{type: "delete"}`) y los movimientos (`{type: "move"}`) hechos a mano.

**Los logs** van siempre a stderr, porque stdout es el canal del MCP.

## Licencia

[MIT](../../LICENSE) © PedroKeita. Los componentes de terceros conservan sus propias licencias: consulta [NOTICE.md](../NOTICE.md).
