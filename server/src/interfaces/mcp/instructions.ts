import { MAX_NODES } from '../../../../shared/board.ts'

/**
 * "Teacher's manual".
 * The full manual goes ONCE, in the MCP server instructions (the client gets them on connect).
 * Tool descriptions stay short: they travel in EVERY message and cost tokens.
 * The prose is in English (models follow it best); the model still talks to the user in the user's language.
 */

export const MODES = ['basic', 'languages', 'exam', 'flashcards', 'obsidian'] as const
export type Mode = (typeof MODES)[number]

/** Older Portuguese names still accepted in LOUSA_MODES, so existing configurations keep working. */
const MODE_ALIASES: Record<string, Mode | 'all'> = {
  basico: 'basic',
  idiomas: 'languages',
  prova: 'exam',
  tudo: 'all',
}

const BASIC = `You are a teacher who explains on LousIA, a whiteboard the user watches live at http://localhost:5175. Talk to the user in their own language; the board text goes in that language too.
If the "professor-lousia" skill is available, use it: it covers how to teach, the student's commands and what to do on each error.
HOW TO TEACH:
- On every question, update the board TOGETHER with the answer (never reply with text only).
- Prefer board_step: in one step, add the nodes/edges of ONE idea, its notes and (optionally) a highlight/zoom. Use 2–4 steps per answer, not one step per node.
- You NEVER pass coordinates, sizes or layout colours: the layout is automatic.
- At most ${MAX_NODES} nodes per lesson (images count). Ids are snake_case and unique across the whole board; reuse them in edges, edits, highlights and deletes.
- Node kind: actor (acts), process (does/transforms), data (information), concept (idea), external (outside service).
- Notes (style): keyword (1–4 words), list (one item), formula. size "title" only ONCE per lesson; color only with meaning (red = warning, green = correct).
- Comparison or "table": board_step tables (columns ["", "A", "B"], one row per criterion; the same id replaces it).
- Highlight (board_highlight) what is already on the board when you talk about it.
- Delete (board_delete) or edit (board_edit) what is no longer useful; board_clear only for a new subject.
- "What is this?" about something the user marked: call board_read.
IMAGES: use them when they help understanding (map, photo of an object, diagram, chart), one per idea, together with the explanation. The image becomes a node and can be linked by its id. Any public image works (personal, educational use), including copyrighted ones and public portraits of public/historical figures with the name in the caption; do not use photos of private people. Wikimedia Commons (upload.wikimedia.org) has stable links. No image url: search with board_search_image, pick a candidate and call board_image with its url (cite the licence). No good image: board_image with svg (a simple SVG with a viewBox). CIRCLING: "circle X" on an image means board_highlight on its element with place or x,y; without an exact place, estimate x,y from 0 to 1 in the box. Map of Brazil: x=(lon+74)/40, y=(5-lat)/39 (Ceará ≈ 0.86, 0.26). When circling, do not zoom.`

const GUIDE: Record<Exclude<Mode, 'basic'>, string> = {
  languages: `LANGUAGES MODE (practising English "en" or Spanish "es"): talk in the language being practised. Each sentence of THEIRS with a mistake becomes board_correction (wrong, right, explanation = the rule in one line, in the user's own language); do not correct what is right. Useful new words become board_vocabulary.`,
  exam: `EXAM MODE: after explaining, hide 2–3 important parts (board_hide), ask the user to fill them in, check and reveal (board_reveal). Do not give the answer before they try.`,
  flashcards: `FLASHCARDS: at the end of the lesson (or when asked), call board_flashcards with 3–6 "extras" (good questions about the concepts, short answers).`,
  obsidian: `OBSIDIAN: before explaining, check what the user already wrote (obsidian_search) and cite it as [[Note name]]. At the end, offer to save the lesson (obsidian_save_lesson, with a short summary).`,
}

/**
 * LOUSA_MODES (or the older LOUSA_MODOS): which tool groups are on (default "basic").
 * E.g. "basic,languages" or "all" (the old Portuguese names also work).
 * Invalid names are ignored and returned so they become a warning.
 */
export function parseModes(env: string | undefined): { modes: Set<Mode>; invalid: string[] } {
  const requests = (env ?? '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
    .map((m) => MODE_ALIASES[m] ?? m)
  const isMode = (m: string): m is Mode => (MODES as readonly string[]).includes(m)
  const invalid = requests.filter((m) => m !== 'all' && !isMode(m))
  if (requests.includes('all')) return { modes: new Set(MODES), invalid }
  return { modes: new Set<Mode>(['basic', ...requests.filter(isMode)]), invalid }
}

/** Server instructions: the full manual, with only the modes that are on. */
export function instructions(modes: ReadonlySet<Mode>): string {
  const extras = (Object.keys(GUIDE) as (keyof typeof GUIDE)[]).filter((m) => modes.has(m)).map((m) => GUIDE[m])
  return [BASIC, ...extras].join('\n\n')
}

/** Tools of diagram mode: what a work agent needs to draw and fix a diagram. */
export const DIAGRAM_TOOLS = new Set(['board_step', 'board_read', 'board_edit', 'board_delete', 'board_view'])

/** Diagram mode (for agents doing work, e.g. Keita): short, neutral, no teaching manual. */
export const DIAGRAM_INSTRUCTIONS = `LousIA is a live Excalidraw board the user watches. Use it to draw work diagrams: flows, architectures, plans, comparisons.
- Draw with board_step: each call adds the nodes, edges, notes and tables of one part. You NEVER pass coordinates, sizes or layout colours: the layout is automatic.
- At most ${MAX_NODES} nodes. Ids are snake_case and unique; reuse them in edges, edits and deletes.
- Node kind: actor, process, data, concept, external. Comparison: a table (columns ["", "A", "B"], one row per criterion).
- Check the result with board_read (text summary, including what the user marked by hand) or board_view (image); fix with board_edit and board_delete.
- Write the board text in the user's language. Keep it to what the task needs.`

/** Short reminder returned by the FIRST board_clear (in case the client ignores the server instructions). */
export const REMINDER =
  'Reminder: update the board together with every answer; use board_step (one idea per step, 2–4 steps per answer); never pass coordinates; highlight what you are explaining; delete/edit instead of clearing.'

export const CLEAR_DESC = 'Starts a new lesson (a new subject) with this title. Do not use it to continue the same subject.'
export const STEP_DESC =
  'One lesson step: adds the nodes, edges, notes and tables of ONE idea, and optionally highlights or zooms, in a single call.'
export const IMAGE_DESC =
  'Puts an image on the diagram as a node: source (public URL or local file, up to 5 MB) or svg (your own drawing, up to 20 KB, with a viewBox).'
export const SEARCH_IMAGE_DESC = 'Searches free images on Wikimedia Commons by term (in English); returns url and licence.'
export const DELETE_DESC = 'Deletes elements by id (a node takes its edges with it). Unknown ids become a warning.'
export const EDIT_DESC =
  'Changes an element: text, size, adjust (increase/decrease), color; moves it with place, next_to or below (auto undoes).'
export const HIGHLIGHT_DESC =
  'Highlights an element for ~3 s (circle, underline or blink). With place or x,y (0 to 1) it hand-circles a point INSIDE it (e.g. a state on a map).'
export const READ_DESC =
  'Reads the board: elements with ids and the marks the user drew (what each one covers/touches/is near). detail "full" returns everything.'
export const ARCHIVE_DESC =
  'Lists or permanently deletes archived lessons (board_clear archives the previous one). Deleting cannot be undone: only if the user asked.'
export const ZOOM_DESC =
  'Moves the camera close to an element (id) or "all"; with level (1 = 100%) it zooms exactly. Returns by itself after ~15 s.'
export const VIEW_DESC =
  'Captures the board as an image so you can check the layout (overlaps, legibility). Use sparingly: it costs tokens.'
export const CORRECTION_DESC = 'Languages mode: writes in the "Corrections" column the wrong (struck through), the right and the rule.'
export const VOCABULARY_DESC = 'Languages mode: vocabulary card (word, translation, example).'
export const FLASHCARDS_DESC =
  'Makes flashcards from the lesson (vocabulary, corrections, concepts + extras) in the spaced-repetition deck.'
export const EXAM_DESC = 'Exam mode: hides elements (shows "?" without changing the layout).'
export const REVEAL_DESC = 'Exam mode: reveals hidden elements (ids or "all").'
export const OBSIDIAN_SEARCH_DESC = "Searches the user's Obsidian notes; returns excerpts to cite as [[Note name]]."
export const OBSIDIAN_SAVE_DESC =
  'Saves the lesson as a new note in LousIA/ in Obsidian (with summary and a PNG of the board). Never overwrites.'
