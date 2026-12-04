# Roadmap

Things to improve in LousIA, with the state of each one.

## Problems that hurt the project

| # | Problem | State |
|---|---|---|
| 1 | **Claude works blind.** The server estimates heights and widths, the page measures them for real, and Claude got no overlap warning. | Solved: the page measures each element after drawing and sends it to the server; `board_step`, `board_edit` and `board_image` say in text which elements overlap, and so does `board_read`. Still missing: clipped text and elements off screen |
| 2 | **Every complaint became a new tool.** There were almost 20, several alike, which made it harder for Claude to choose. | Solved: basic mode has 10 tools (it had 13, and almost 20 in total). Tables moved into `board_step`, circling inside an image into `board_highlight` and SVG into `board_image`; `board_diagram` and `board_write` (which only repeated `board_step`) were removed. The fixed cost fell from ~2,600 to ~2,000 tokens per message |
| 3 | **The board is not really shared.** The server sends everything and the page just obeys, so what the user does by hand fights with the server. | Solved: deleting, moving and resizing by hand stick. The page notices what the user changed (nodes, images and captions, notes, tables), waits for the gesture to end and sends the new positions; the server pins the position (and the size, for images) in the state, so Claude's next step does not undo it. Corrections and vocabulary stay automatic |
| 4 | **Fragile infrastructure.** Bridge, primary server, relay, port 5175, restarting the Desktop app. | Mostly solved: the server runs as a service (WinSW on Windows, systemd on Linux, launchd on macOS) and the clients just connect to it (Claude Desktop through mcp-remote, Claude Code over HTTP). There is /health, rotating file logs (pino), PM2 for development, MCP Inspector, monitoring with Uptime Kuma and tablet access with Tailscale (MCP stays local only). The relay mode is gone (one server per port); the bridge stays as the zero-setup path for Claude Desktop. Still to do: tell the client when the tool list changes. Guide: [deploy/README.md](../deploy/README.md) |
| 5 | **No way to measure whether a lesson was good.** Tests check code, not teaching quality. | Not solved |

## What to do, in order

1. ~~**Give Claude cheap eyes.**~~ Done (overlap warnings). The page sends the server the real boxes of each element, and the tool answers warn in text ("note_3 is on top of the table"). It costs few tokens, unlike an image.
2. **A single source of layout.** The page measures and positions; the server keeps only the intent (what exists and where it was asked to go). No more diverging estimates.
3. ~~**Trim the tools.**~~ Done: 10 in basic mode (see problem 2).
4. ~~**Respect what the user does by hand.**~~ Done (see problem 3).
5. **Real evaluation.** A set of 10 to 15 real requests, run periodically, with the board capture judged against criteria ("is there a table when one was asked for?", "anything overlapping?", "did it answer like a teacher?"). Using the API for this costs money, so it is a decision to make.
6. ~~**Stable infrastructure.**~~ Done: the server starts with the system as an always-on service and the clients just connect.

## Requested features not done yet

- **PDF on the board.** Add a PDF (for example a geography book) and have Claude cut pages or parts of it, like a map, onto the board. Claude Desktop already reads attached PDFs, and the board already takes images. What is missing is a new tool (something like `board_pdf`) that opens the PDF on the server, renders a page or a crop as an image and puts it on the board as a node. Circling, zoom and captions already work with that image.
- **Excalidraw shapes.** Rectangle, ellipse, diamond, lines and arrows (the shapes on the Excalidraw toolbar). Proposal: a tool that places a shape with a type, an optional label, a colour and a position (the same `place` and `next_to`), which can be linked with arrows like a node.
- **Asset library (icons and shapes).** Like the Excalidraw library: a curated set of icons (people, computer, cloud, house, sun, plant…) under a permissive licence (MIT or CC0), kept in the project and used offline, plus a personal library for what the user reuses (maps, diagrams, crops). A search-by-name tool (something like `board_asset`) returns names and ids, and the item goes on the board as a node or shape, with `place` and `next_to`. Claude then uses an existing asset instead of drawing SVG from scratch, which saves tokens. It overlaps with the shapes item: the placement tool is the same, so shapes come first. Excalidraw `.excalidrawlib` libraries can be loaded straight into its "Library" panel.

## Other AIs (besides Claude)

LousIA is an MCP server, and MCP is an open protocol: other clients that speak MCP (ChatGPT with MCP, Cursor, Continue, Zed, etc.) can use the same tools. Paths, from cheapest to most work:

1. **MCP only:** the same server, no change. Start here.
2. **Own API:** an HTTP endpoint that takes the conversation from any model and calls the tools. Full control, but it needs a key and pays each provider.
3. **Separate teaching agent:** a program that uses the chosen model (e.g. Gemini for images, a local model to avoid paying) and talks to the board through the same tools.

Avoid: a separate manual for each model. Better one short manual that each model adapts.

## Supporting agents

**During a lesson:**
- **Board check** (priority): checks overlap, legibility and clipped text, and warns without interrupting. Tackles problem 1 without relying on Claude remembering to look.
- **Lesson prep:** builds the plan, images and tables before the lesson, from what the user wants to study.
- **Exam questions:** generates questions from what is on the board.
- What **not** to do: an agent that answers the student alongside the tutor. Two agents talking to the same person tend to get in each other's way.

**In development:**
- Automatic review of each change (done by hand today).
- Regression tests with real requests (item 5 above).
- An agent that keeps the docs current when tool names change.

## Smaller debts

- Lint style warnings (e.g. preferring `toSorted` over `sort`).
- [design-notes.md](design-notes.md) is the original plan; several decisions changed since (see the note at its top).
