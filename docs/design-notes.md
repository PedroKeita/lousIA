# LousIA: AI tutor + visual whiteboard — original design notes

> **This is the original plan, kept for history.** Several decisions changed while building it: the board uses **Excalidraw** (not tldraw), `board_step` replaced `board_diagram`/`board_write`, the server runs as an always-on service that clients connect to over HTTP, and Obsidian, flashcards, exam mode and languages mode are already done. For how things work today, see the [README](../README.md) and the [roadmap](ROADMAP.md).

> An AI teacher that explains any subject and, while explaining, **draws and writes on a whiteboard in real time**, like a real teacher.

- **Name:** LousIA ("lousa" is Portuguese for blackboard)
- **Use:** personal and portfolio (me as the first user: studying English, Spanish and other subjects)
- **Team:** me (technical side) + a designer friend (experience and visual identity)

---

## 1. Why build it

- I learn better visually, and today's voice AIs only talk, without showing anything.
- There are experimental prototypes, but no established product.
- It is a strong portfolio project, because it combines AI, MCP and real time.

## 2. Main decision: LousIA is an MCP server

**I do not use the Anthropic API.** A Claude subscription cannot be used inside your own app, and the API is billed separately. So LousIA becomes a **tool (MCP server)** that **Claude Desktop** or **Claude Code** call. They run on my subscription.

- I talk to Claude as usual, in its app.
- Claude decides what to explain and calls LousIA's tools to draw and write.
- The board shows up on a local browser page and updates in real time.

**Pros:** no API cost, no key to store, simpler architecture. The model, the conversation and the voice are the Claude app's job.

**Cons:** a bit slower (each drawing is a tool call), less control over the voice, and speech and drawing are less precisely in sync.

**Future plan B:** if it ever becomes a product for other people, swap the MCP client for direct API calls (a light model such as Haiku, with streaming). The rest of the architecture stays the same.

## 3. Architecture

```
┌──────────────────────┐   MCP (stdio)   ┌──────────────────────────────┐
│ Claude Desktop       │ ──────────────► │ LousIA server (Node + TS)    │
│ or Claude Code       │ ◄────────────── │ - MCP tools                  │
│ (model, conversation,│   results       │ - board state (source of     │
│  voice/dictation)    │                 │   truth)                     │
└──────────────────────┘                 │ - automatic layout (ELK)     │
                                         │ - HTTP + WebSocket server    │
                                         └──────────────┬───────────────┘
                                                        │ WebSocket
                                                        ▼
                                         ┌──────────────────────────────┐
                                         │ Local board page             │
                                         │ React + Vite + tldraw        │
                                         │ - draws what arrives         │
                                         │ - sends back what I mark     │
                                         │   on the board               │
                                         └──────────────────────────────┘
                                                        ▲
                                         ┌──────────────┴───────────────┐
                                         │ Obsidian vault (optional)    │
                                         │ .md notes as source and sink │
                                         └──────────────────────────────┘
```

1. **LousIA server:** a Node process that speaks MCP with Claude over stdio and, in the same process, runs a local HTTP and WebSocket server (e.g. `localhost:5175`).
2. **Board state on the server:** the server keeps the list of elements (nodes, edges, texts) and computes the layout. The page only renders. So if I reload the page, the board comes back the same.
3. **Board page:** React + tldraw, connected over WebSocket. I open it full screen (F11) or as a PWA.
4. **Claude:** the "teacher". The tool instructions tell it how to teach on the board.

## 4. MCP tools (first version)

The model **never picks coordinates**. The tools take only meaning; the server computes positions.

| Tool | What it does |
|---|---|
| `board_clear` | Clears the board and sets the lesson title |
| `board_diagram` | Takes nodes (id, label, kind) and edges (from, to, label) and draws them with automatic layout. Can be called several times to **add** parts |
| `board_write` | Writes keywords, lists or formulas in the notes area |
| `board_highlight` | Highlights an existing node or text by id |
| `board_delete` | Deletes elements by id (used in exam mode) |
| `board_read` | Returns the current board state **and what I marked or drew** (for "what is this?") |

The **tool descriptions** are the "teacher's manual": they tell Claude to draw a little at a time, in small parts, following the explanation, instead of sending one giant diagram at once.

## 5. Board rules

1. **Automatic layout:** ELK (elkjs) or Dagre computes the positions. No coordinates from the model.
2. **Fixed areas:** title at the top, diagram in the middle, notes and keywords in a side column.
3. **A limit of ~12 nodes per diagram.** Past that, the tool returns an error asking to summarise or split.
4. **Validation:** every call is validated with a schema (Zod). Errors go back to Claude with a clear message, so it can fix them by itself.
5. **Separate layers:** MCP tools, board state, layout and rendering in separate modules.

## 6. Voice

- Voice is the Claude app's job: Claude Desktop's voice mode, or dictation (`/voice`) in Claude Code.
- ⚠️ **Check first:** whether Claude Desktop's voice mode can call local MCP tools. If not, I use text or dictation and Claude answers in writing while it draws.
- Speech × drawing sync is approximate: Claude draws a piece, explains, and draws the next one.

## 7. Distinctive features

- **Writing on the board:** keywords, formulas and lists appearing a little at a time, with a handwriting animation.
- **"What is this?":** I circle or draw something on the board, ask, and Claude uses `board_read` to see what I marked and explains from there.
- **Automatic flashcards:** at the end of the lesson, generated with spaced repetition (Anki-style).
- **Exam mode:** Claude erases parts of the diagram and I have to fill them in.
- **Languages mode:** while I talk in English or Spanish, the sentences I got wrong show up corrected on the board.
- **Obsidian integration:**
  - **Input:** Claude reads the notes in my vault (`.md` files) and explains based on what I already studied.
  - **Output:** at the end of the lesson, it saves a summary, the flashcards and an export of the board as a new note in the vault.

## 8. Limitations and solutions

| Limitation | Solution |
|---|---|
| **Messy board:** overlap, drawing off screen | Automatic layout + fixed areas + a node limit per diagram + diagram templates |
| **Content errors:** the AI confidently explains something wrong | Ground it in sources (Obsidian notes, PDFs, documentation) and ask for citations; a "check this" command to review the explanation |
| **Speech × drawing sync** | Draw in small parts, one tool per idea |
| **Slowness:** each drawing is a tool call | Tools that take several elements at once; a front-end animation to hide the wait |
| **Voice depends on the Claude app** | Check support; text or dictation as the alternative |

## 9. Version 2: a 3D teacher

- A 3D avatar next to the board, talking and pointing at it.
- **Stack:** an avatar in **VRM** or **Ready Player Me** format, running on **Three.js**, with lip sync (e.g. the **TalkingHead** library).
- ⚠️ With the voice in the Claude app, lip sync is hard, because the audio does not go through LousIA. It probably only makes sense with plan B (API + its own TTS).

## 10. Roadmap

- **v0:** MCP server + tldraw page + `board_clear`, `board_diagram` and `board_write` working with Claude Desktop and Claude Code.
- **v1:** `board_highlight`, `board_delete`, `board_read` (what I marked), animated writing, well-designed fixed areas.
- **v1.5:** Obsidian (read notes and save the lesson), flashcards, exam mode, languages mode.
- **v2:** PWA/Tauri, 3D teacher (probably with plan B).

## 11. Roles

- **Me:** MCP server, board state and layout, WebSocket, Obsidian integration.
- **Designer friend:** experience and visual identity. The big challenge is how an AI "draws and writes" in a way that is pretty and easy to follow: the pace at which things appear, the handwriting and the visual organisation of the explanation.

## 12. References

- [whiteboard-tutor](https://github.com/harjothkhara/whiteboard-tutor): a voice tutor that draws on a tldraw board. Open source, small and new.
- **tldraw agent starter kit:** lets the model read and draw on the board.
- **ChalkTalk:** uses Excalidraw as the board.
- **ECC** ([ecc.tools](https://ecc.tools)): the `/orch-build-mvp` command can build the MVP from this file.
