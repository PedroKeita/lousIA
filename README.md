# LousIA

**English** · [Português](docs/i18n/README.pt-BR.md) · [Español](docs/i18n/README.es.md) · [日本語](docs/i18n/README.ja.md) · [简体中文](docs/i18n/README.zh-CN.md) · [Русский](docs/i18n/README.ru.md)

An **MCP** server that gives Claude (Desktop or Code) a whiteboard. You talk to Claude, Claude calls LousIA's tools, and a local page (built on [Excalidraw](https://github.com/excalidraw/excalidraw)) shows the diagram being drawn live.

![LousIA drawing a lesson live](docs/demo.gif)

It runs on your Claude subscription: no Anthropic API key is needed. The original design notes are in [design-notes.md](docs/design-notes.md).

> The tool descriptions and the teaching instructions that Claude reads are in Brazilian Portuguese, so lessons come out in Portuguese by default. Ask Claude to teach in another language and it will.

## Quick start

Requirements: **Node.js 22 or newer** and Claude Desktop or Claude Code.

```bash
npm install -g lousia
lousia setup         # adds LousIA to Claude Desktop and Claude Code (--dry-run to only print what it would change)
```

Restart Claude Desktop, then ask: **"explain how a REST API works, drawing on the board"**, and open **http://localhost:5175**. The first chat starts the board in the background; it keeps running after the chat closes.

Data (saved boards, flashcards, logs, image cache) lives in `~/.lousia`, and settings go in `~/.lousia/.env` (see [Configuration](#configuration)).

To keep the board always on, even before any chat, install it as a service:

```bash
lousia service install   # Windows: from an administrator terminal. Also: status | restart | uninstall
```

### From source

```bash
git clone https://github.com/PedroKeita/lousIA.git lousia
cd lousia
npm install
npm run build        # builds web/dist (the page) and dist/server.js (the MCP server)
```

#### Run it as a service

One server, always up, and every chat connects to it (no fighting over the port, no restarting Claude Desktop):

```bash
npm run service install   # Windows (WinSW, run from an administrator terminal), Linux (systemd user service) or macOS (launchd)
npm run mcp:config        # prints what to paste into Claude Desktop (via mcp-remote) and the Claude Code command
```

Check it at http://127.0.0.1:5175/health. PM2, MCP Inspector, Uptime Kuma and Tailscale are covered in [deploy/README.md](deploy/README.md).

#### Or let Claude start the server

**Claude Code**

```bash
claude mcp add lousia -- node "/path/to/lousia/dist/server.js"
```

**Claude Desktop**: open `claude_desktop_config.json` (Settings → Developer → Edit config) and add:

```json
{
  "mcpServers": {
    "lousia": {
      "command": "node",
      "args": ["/path/to/lousia/dist/server.js"],
      "env": { "LOUSA_PORT": "5175" }
    }
  }
}
```

Restart Claude Desktop after saving.

## Configuration

Every variable is optional and explained in [.env.example](.env.example). Set them in the `env` block of the Desktop config, or put them in `~/.lousia/.env` (installed with npm) or `.env` at the project root (from source). The server reads `.env` on start; values from the Desktop config win. Older Portuguese names (`LOUSA_MODOS`, `LOUSA_PASTAS_IMAGENS`, `LOUSA_DADOS_DIR`, `LOUSA_ORIGENS`) still work.

| Variable | Purpose | Default |
|---|---|---|
| `LOUSA_PORT` | Board port | `5175` |
| `LOUSA_MODES` | Tool groups: `basic`, `languages`, `exam`, `flashcards`, `obsidian` or `all` | `basic` |
| `LOUSA_LANG` | Language of Obsidian notes and generated flashcards: `en` or `pt-BR` | `en` |
| `LOUSA_ARCHIVE` | `1` archives the previous lesson when a new one starts, and enables `board_archive` | off |
| `LOUSA_OBSIDIAN` | Path to your Obsidian vault | — |
| `LOUSA_IMAGE_DIRS` | Folders allowed for local images (separated by `;`) | none |
| `LOUSA_DATA_DIR` / `LOUSA_CACHE_DIR` | Data folder and image cache folder | `~/.lousia` (npm install) or `.lousa-cache` (from source) |
| `LOUSA_ORIGINS` | Extra https origins for the page (e.g. a `tailscale serve` address) | none |

## Tools

| Tool | Input | What it does |
|---|---|---|
| `board_step` | `nodes?`, `edges?`, `notes?`, `tables?`, `highlight?`, `zoom?` | **The main one:** a whole lesson step (one idea) in a single call, applied at once. If any part is invalid, nothing is applied. `tables`: `{id, title?, columns (2–5; empty first = row labels), rows (up to 12)}`; the same `id` replaces the table |
| `board_clear` | `title` | Starts a new lesson (with `LOUSA_ARCHIVE=1` the previous one is archived) |
| `board_image` | `id`, `source` (URL or local file) **or** `svg` (up to 20 KB), `caption`, `size?: "small" \| "medium" \| "large"` | Places an image, or an SVG drawn by Claude, with a caption, **as a node** of the diagram |
| `board_search_image` | `term` (in English) | Searches free images on Wikimedia Commons and returns candidates with URL and license |
| `board_delete` | `ids: string[]` | Deletes elements (a node takes its edges with it); unknown ids become warnings |
| `board_edit` | `id`, `text?`, `size?`, `adjust?: "increase" \| "decrease"`, `color?`, `place?` \| `next_to?` \| `below?` \| `auto?` | Changes text, size and colour, or moves the element (`auto` returns it to the automatic layout) |
| `board_highlight` | `id`, `style?: "circle" \| "underline" \| "blink"`, or `place?` / `x`, `y` (0 to 1) and `radius?` | Temporary highlight (~3 s). With `place` or `x,y` it circles a point **inside** the element (e.g. a state on a map). Does not change the state |
| `board_zoom` | `target: id \| "all"`, `level?` (1 = 100%) | Zooms the camera into an element, or back to the whole board |
| `board_view` | — | Captures the board as an image so Claude can check the layout |
| `board_read` | `detail?: "summary" \| "full"` | Board summary: elements with ids, edges, notes, tables and the **user's markups** (newest first, with what each one covers, touches or is near) |
| `board_correction` | `wrong`, `right`, `explanation?`, `language: "en" \| "es"`, `id?` | `languages` mode: writes in the **Corrections** column |
| `board_vocabulary` | `word`, `translation`, `example`, `language`, `id?` | `languages` mode: vocabulary card |
| `board_hide` / `board_reveal` | `ids` (or `"all"` to reveal) | `exam` mode: hides elements behind a "?" without changing the layout, and reveals them |
| `board_flashcards` | `extras?: {front, back}[]` | `flashcards` mode: turns the lesson into spaced-repetition cards |
| `board_archive` | `action: "list" \| "delete"`, `file?`, `all?` | Only with `LOUSA_ARCHIVE=1`: lists or permanently deletes archived lessons |
| `obsidian_search` / `obsidian_save_lesson` | `query` / `summary?` | `obsidian` mode: searches your notes, and saves the lesson as a note |

Accepted values:
- Node `kind`: `actor`, `process`, `data`, `concept`, `external`.
- Note `style`: `keyword`, `list`, `formula`.
- Text `size`: `small`, `medium`, `large`, `title`.
- `place`: `center`, `top`, `bottom`, `left`, `right`, `top_left`, `top_right`, `bottom_left`, `bottom_right`.
- Colours: a closed palette of names (`black`, `grey`, `blue`, `red`, `green`…), no hex.

Claude **never sends coordinates**: the layout is automatic (ELK). Errors come back with `isError` and say what to fix.

### On the page

- **Framing:** the camera frames the board after every change. If you zoom or pan, it pauses for 15 s.
- **Markups:** whatever **you** draw is sent to the server as "markups", with the elements each one covers or touches. That is how Claude answers "what is this?" (`board_read`).
- **Edits by hand:** deleting a lesson element on the page removes it on the server too; moving it (or resizing an image) is kept.
- **Library:** Excalidraw's library panel ("Library", top right) accepts `.excalidrawlib` files.

### Obsidian

Set the vault path in **`LOUSA_OBSIDIAN`** and enable the `obsidian` mode.

- **`obsidian_search`:** searches your `.md` notes by title (weighted higher) and content, and returns the best 5 with excerpts so Claude can cite `[[Note name]]`. Skips `.obsidian/` and `.trash/`.
- **`obsidian_save_lesson`:** creates `LousIA/YYYY-MM-DD - <title>.md` with a summary, concepts, relations, notes, corrections, vocabulary and flashcards (the `front::back` format of the *Spaced Repetition* plugin), plus a **PNG of the board** in `LousIA/anexos/`.
- **Safety:** it only reads and writes **inside the vault**; links pointing outside are ignored and no note is overwritten.

### Flashcards

- The deck lives in `.lousa-cache/flashcards.json`, with SM-2 scheduling for each card.
- **Review:** the **"Revisar (N)"** button on the page opens the cards due today.
- **Anki:** `http://localhost:5175/api/flashcards.csv` downloads every card (`front;back`).
- **Safety:** the API only accepts answers from LousIA's own page (`Origin` check).

### Images

- **As nodes:** an image is a diagram node, counts towards the 12-node limit and can be linked by its `id`.
- **Who downloads:** the **server** downloads, validates and stores it in `.lousa-cache/imagens/<sha256>.<ext>`; the page loads it from `http://localhost:5175/images/...`.
- **Validation:** public `http(s)` only (private IPs are refused, DNS included, and redirects are re-checked); type decided by content; 5 MB and 10 s limits.
- **SVG:** sanitized (no `script`, `foreignObject`, `on*` events, `<style>` or external links) and served with a CSP that blocks everything.
- **Local files:** only inside the folders listed in `LOUSA_IMAGE_DIRS` (use full paths).

### Saving the board

- The state lives in `.lousa-cache/lousa.json`, written on every change (debounced, atomic) and loaded on start.
- A corrupted file: the board starts empty and the bad file is kept as `lousa.json.bad`.
- With `LOUSA_ARCHIVE=1`, `board_clear` archives the previous lesson in `.lousa-cache/historico/`.
- Files saved by older versions (Portuguese field names) are converted on open.

### Token budget

Tool definitions travel with **every** message to Claude, so LousIA keeps them small:
- The "teacher's manual" is sent once, in the server instructions ([instructions.ts](server/src/interfaces/mcp/instructions.ts)).
- `LOUSA_MODES` enables only the groups you use.
- `board_step` applies a whole idea in one call.
- The archive is off by default, which also hides `board_archive`.
- A test fails if the tool list goes over budget (2,600 tokens in basic mode).

## Several boards and diagram mode

Apps that run several agents at once (Keita Enterprise, for example) can give each job its own board:

- `http://127.0.0.1:5175/mcp?board=<id>` opens an MCP session on the board `<id>` (letters, digits, `_` and `-`, up to 64). Each board has its own state, saved under `boards/<id>/`. Without `board`, it is the classic board.
- `&mode=diagram` sends short, neutral instructions for work diagrams instead of the teacher's manual, and lists only `board_step`, `board_read`, `board_edit`, `board_delete` and `board_view`.
- `http://localhost:5175/board/<id>` is the page of that board, ready to embed.
- `GET /api/boards/<id>/export.excalidraw` returns the board as an `.excalidraw` file. A page of that board must be open, because the page builds the Excalidraw elements; without one the answer is 504.

## Teacher skill (Claude Desktop)

[skills/professor-lousia/](skills/professor-lousia) teaches Claude how to teach on the board: the lesson cycle, the teacher's tone, the student's commands, scripts per kind of subject and what to do with each error.

1. `npm run skill` builds `dist/professor-lousia.zip`.
2. In Claude Desktop: Settings → Capabilities → Skills → upload the zip.
3. Changed the folder? Run `npm run skill` again and re-upload.

The test [skill.test.ts](tests/server/interfaces/mcp/skill.test.ts) fails if the skill mentions a tool that does not exist.

## Development

```bash
npm run dev          # server (5175, auto-reload) + page with hot reload at http://localhost:5173
npm run demo         # in another terminal: plays Claude's part and teaches a REST API lesson
npm run record:demo  # records the demo into docs/demo.gif (needs Chrome and ffmpeg)
npm run export:anki  # export your flashcards to Anki (.apkg; Python + pip install -r scripts/requirements.txt)
npm run stats        # what you studied: lessons per month, repeated mistakes, flashcards (Python)
npm test             # Vitest (tests/)
npm run check        # typecheck + lint + format + tests
npm run knip         # unused code and dependencies
```

There is one board server per port. If port 5175 is taken, a second server stops with a clear message; Claude Desktop's bridge and `npm run demo` connect to the board that is already up instead of starting another one.

See [CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a pull request.

## Architecture

```
server/src/
  domain/          pure lesson rules, no disk or network (board/, layout/, flashcards/)
  application/     BoardStore: operation queue, layout, publishing
  infrastructure/  disk (storage/), images, Obsidian, deck, logs, .env
  interfaces/      mcp/ (tools and instructions), http/ (page, API, WebSocket, /mcp), bridge/ (stdio → /mcp)
  main.ts          entry point
web/src/
  app/             App.tsx (Excalidraw + wiring)
  canvas/          pure scene builders (nodes, arrows, notes, corrections, tables) and the scene applier
  interaction/     camera, highlights, user changes (deletions, moves, markups), layout report
  sync/            WebSocket connection
  review/          flashcard review
shared/board.ts    server ↔ page contract (zod)
tests/             mirrors server/ and web/
```

**Layer rule** (checked by oxlint): `domain` imports nothing from outside, `application` only uses `domain`, and `infrastructure` never uses `interfaces`.

**WebSocket:**
- The server always sends the whole board (`{type: "snapshot", version, board}`), already positioned.
- Commands that are not part of the state: `camera`, `highlight`, `circle`, `export_png`.
- The page sends markups (`{type: "markups"}`), deletions (`{type: "delete"}`) and moves (`{type: "move"}`) made by hand.

**Logs** always go to stderr, because stdout is the MCP channel.

## License

[MIT](LICENSE) © PedroKeita. Third-party components keep their own licenses: see [NOTICE.md](docs/NOTICE.md).
