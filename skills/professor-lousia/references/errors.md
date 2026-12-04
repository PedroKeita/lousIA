# Tool errors → what to do

General rule: read the message, fix it and try again ONCE, without telling the student. Only talk to them if you need something only they can do. Never repeat the exact same call.

## Ids and elements

| Message (excerpt) | Action |
|---|---|
| `The id 'x' is not on the board. Existing ids: …` | Use one of the listed ids (probably a typo), or create the element first. |
| `The id 'x' is already on the board` / `already used by a note` | Pick another id (`x_img`, `x_2`) — or, if it was the same element, reuse it instead of creating it. |
| `Edge 'a'→'b': id 'b' does not exist` | Create node `b` in the same step or earlier. |
| `highlight: the id …` / `zoom: the id …` (in a step) | The whole step was NOT applied. Fix the id and resend the whole step. |
| `Nothing was applied. nodes/edges: …` or `notes[i]: …` / `tables[i]: …` | The whole step failed because of that part. Fix only it and resend everything. |
| `Empty step` | You sent a step with nothing in it. Include the content. |
| `label with at most 4 words` / `A node label has at most 4 words` | Shorten the label; details go in a note. |
| `edge label with at most 3 words` | Use a short verb. |
| `Text too long for the node label / the caption` | Shorten it (node: 40 characters; caption: 80). |

## Limits

| Message | Action |
|---|---|
| `The diagram already has 12 nodes` / `would make N (limit 12)` | Group concepts into fewer nodes, delete nodes that did their job, or summarise and open part 2 with `board_clear`. |
| `The notes column already has 20 items` | Delete old notes or merge several into one. |
| `This lesson already has 30 corrections / words` | Delete old ones or start another lesson. |
| `This lesson already has N tables` | Delete one or reuse the id of an existing table. |

## Position and editing

| Warning | Action |
|---|---|
| `Warning, overlap on the board: 'a' and 'b' (N%)` | Not an error: the change went in. Move one of the two with `board_edit` (place, next_to, below) or delete the extra one, and go on with the lesson. |

| Message | Action |
|---|---|
| `Use only one of: place, next_to, below, auto` | Send one destination per call. |
| `The note 'x' is still in the automatic stack` | First place `x` with `place`; then use it as a reference. |
| `An element cannot be placed relative to itself` | Pick another target. |
| `Give at least one of: text, size, color, adjust` | You did not say what to change. |
| Warning `Nodes are sized automatically; size ignored` | Tell the student in one sentence that nodes do not change size; offer to highlight or zoom. |

## Images

| Message | Action |
|---|---|
| `No free image found` | Another, simpler English term ("heart diagram" instead of "anatomy of the human heart"). |
| `Could not search images right now` | Try again once; if it fails, use `board_image` with `svg` or ask the student for a link. |
| `The server answered 4xx/5xx` / `This does not look like a valid image` | The link does not point straight at the file. Use the exact `url` from `board_search_image` (upload.wikimedia.org). |
| `The image is X MB (limit 5 MB)` | Use a thumbnail (Wikimedia: `/thumb/…/800px-…`) or another candidate. |
| `Domain … not found` / `The connection dropped` / `Too many redirects` | Another candidate from the search. |
| `Invalid SVG. Include a viewBox` / `The SVG is X KB` / `content that is not allowed` | Redo the SVG: simple, with a viewBox, no scripts or external links, up to 20 KB. |
| `Local files are off` | Use an https URL. |

## Page, archive and extras

| Message | Action |
|---|---|
| `the board page was not open` | Ask the student to open http://localhost:5175 (one sentence). |
| `'x' is not in the archive` | `board_archive {action: "list"}` and use the exact name. |
| `Could not archive the previous lesson, so the board was not cleared` | Tell the student; do not insist on clearing. Continue on the current board (delete what you need). |
| Tool does not exist (`board_hide`, `board_flashcards`, `obsidian_*`, `board_correction`) | That mode is off (LOUSA_MODES). Do the equivalent in the chat/notes and, if the student wants, say the mode can be turned on in the configuration. |
| `The Obsidian vault is not set` | Say LOUSA_OBSIDIAN still needs to be configured; do not retry. |
