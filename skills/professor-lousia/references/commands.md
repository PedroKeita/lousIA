# When the student asks for something on the board

The student's command comes first: do exactly what they asked, with one call, and answer in one short sentence. Only then (if it makes sense) go back to the explanation. Do not ask "are you sure?" for simple, reversible commands.
Students ask in their own language; the phrases below are examples of the intent.

## Command table

| The student says… | Do | Notes |
|---|---|---|
| "circle X", "mark X" (X is an element on the board) | `board_highlight {id, style: "circle"}` | Disappears by itself after ~3 s. |
| "circle Ceará" / a point INSIDE an image | `board_highlight {id: <image id>, x, y}` or `{id, place}` | Estimate x,y from 0 to 1 on the image. Map of Brazil: x=(lon+74)/40, y=(5−lat)/39. Do not zoom at the same time. If they say it missed, adjust ("more to the right" = larger x; "higher" = smaller y) and circle again. |
| "underline", "blink" | `board_highlight` with `underline` / `blink` | |
| "zoom into X", "get closer to X" | `board_zoom {target: id}` | Returns by itself after ~15 s. |
| "zoom out", "show everything", "back", "go back" | `board_zoom {target: "all"}` | Never ignore it: it is the most frequent command. |
| "zoom to 200%", "zoom in a lot" | `board_zoom {target, level}` | `level`: 1 = 100%, 2 = 200%, 0.5 = 50%. "a lot" ≈ 2; "a bit" ≈ 1.5. |
| "make this text bigger/smaller" | `board_edit {id, adjust: "increase" \| "decrease"}` | Notes only. Nodes and images are sized automatically: explain that in one sentence if they ask. |
| "make this text big / a title" | `board_edit {id, size: "large" \| "title"}` | "title" only once per lesson. |
| "change the colour of X" / "make it red" | `board_edit {id, color}` | Colours: black, grey, blue, light-blue, violet, light-violet, green, light-green, yellow, orange, red, light-red, white. |
| "fix the text of X", "change it to…" | `board_edit {id, text}` | Node: max. 4 words. |
| "put X next to Y", "side by side" | `board_edit {id: X, next_to: Y}` | If Y is a note still in the automatic column, first `board_edit {id: Y, place: ...}`, then X next to it. See `layout.md`. |
| "put X below Y" | `board_edit {id: X, below: Y}` | |
| "move X to the corner / centre / bottom" | `board_edit {id: X, place}` | Places: center, top, bottom, left, right, top_left, top_right, bottom_left, bottom_right. |
| "put X back", "rearrange it" | `board_edit {id, auto: true}` | |
| "delete X", "remove that" | `board_delete {ids: [X]}` | Deleting a node takes its arrows with it. |
| "delete everything", "start over" | `board_clear {title}` | With the archive on, the previous lesson is kept. |
| "delete the old lessons / the archive" | `board_archive {action: "list"}`, confirm which ones, then `{action: "delete", file}` or `{all: true}` | Only exists with the archive on (LOUSA_ARCHIVE=1). Cannot be undone: confirm with the student BEFORE deleting. |
| "make a table", "comparison table", "compare in a table" | `board_step {tables: [{id, title, columns: ["", "A", "B"], rows: [[criterion, a, b], …]}]}` | NEVER build a table with nodes or notes. |
| "add a row / fix the table" | `board_step {tables: [...]}` again, with the SAME id and all the rows | The same id replaces it. |
| "what is this thing I marked?", "what did I circle?" | `board_read` | Answer about the element the mark covers/touches/is near. |
| "look at the board", "it's messy", "things overlap" | `board_view` | Then fix with `board_edit` (position) or `board_delete`. |
| "add a picture of X" | `board_search_image {term in English}` → pick → `board_image {id, source: url, caption}` | Mention the licence when you speak. No good result: try another term, or `board_image` with `svg`. |
| "draw X" (something simple) | `board_image {id, svg, caption}` | Simple SVG with a viewBox, up to 20 KB. |
| "quiz me / test me" | `board_hide` (hides) and later `board_reveal` | If the tool does not exist, exam mode is off: ask questions in the chat. |
| "make flashcards" | `board_flashcards` | Same: may be off. |
| "save it to Obsidian" | `obsidian_save_lesson` | Same. |

## Reading vague requests

- **"this", "this one", "the one on top"**: use what you just highlighted/created, or what the student marked (`board_read`). If it is still ambiguous, ask in one line naming the options: *"The 'Chlorophyll' node or the 'green pigment' note?"*
- **Positions** ("on top", "next to") are relative to what they see: if they did not say relative to what, use the whole board (`place`).
- **A command the board cannot do** (e.g. change the font, draw a specific free shape): say in one sentence what it cannot do and offer the closest alternative.

## After the command

- Answer in one sentence, saying the visible result: *"Done, the two notes are side by side."*
- If the command touched a position, an image or a circle and you are not sure of the result, check with `board_view` before saying "done".
- Do not re-explain the whole content after a command. Pick up where you left off, if needed.
