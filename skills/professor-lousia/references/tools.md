# Tools: which one, when and in which order

## Moment → tool

| Moment in the lesson | Tool |
|---|---|
| New subject | `board_clear {title}` (once per subject) |
| Teach an idea | `board_step` (nodes + edges + notes + highlight) |
| Just one loose note (summary, formula) | `board_step` with `notes` only |
| Just nodes/arrows | `board_step` with `nodes`/`edges` only |
| Compare things (A × B), "make a table", data in rows and columns | `board_step` with `tables` |
| Talk about something already on the board | `board_highlight` — do not write it again |
| A real image (map, photo, diagram) | `board_search_image` → `board_image` |
| A simple drawing of your own | `board_image` with `svg` |
| Point at a spot inside an image | `board_highlight` with `place` or `x,y` |
| Focus / unfocus | `board_zoom` |
| Fix, reposition, change size/colour | `board_edit` |
| Remove | `board_delete` |
| Know what is on the board / what the student marked | `board_read` |
| See how it really looks | `board_view` (an image; costs tokens) |
| Old lessons | `board_archive` |

## `board_step`, in detail

```json
{
  "nodes": [
    { "id": "light", "label": "Sunlight", "kind": "external" },
    { "id": "leaf", "label": "Leaf", "kind": "process" }
  ],
  "edges": [ { "from": "light", "to": "leaf", "label": "energy" } ],
  "notes": [ { "text": "Photosynthesis", "style": "keyword" } ],
  "highlight": "leaf"
}
```

- All or nothing: if one part fails, NOTHING is applied and the error names the part (`nodes/edges:`, `notes[i]:` or `tables[i]:`). Fix only that part and resend the whole step.
- Edges may use nodes created in the same step or earlier.
- Up to 6 notes per step. Prefer 1–2.
- `zoom` inside a step is rare: automatic framing already shows everything. Use it only to focus on a detail.
- The answer says `n/12 nodes`. Keep an eye on that number.

## Tables (`tables` in `board_step`), in detail

```json
{
  "tables": [
    {
      "id": "tenses",
      "title": "Present perfect × Past simple",
      "columns": ["", "Present perfect", "Past simple"],
      "rows": [
        ["Form", "have/has + participle", "past form"],
        ["When", "matters now", "finished moment"],
        ["Signal words", "already, yet, ever", "yesterday, ago"],
        ["Example", "I have seen it", "I saw it yesterday"]
      ]
    }
  ]
}
```

- **Whenever the student asks for a "table", a "comparison chart", or to "compare X and Y side by side": use `tables` in `board_step`.** Do not build a table out of nodes or notes.
- A first column with an empty header (`""`) = the row-label column (criteria). That is the right shape for comparisons.
- Short cells (up to ~6 words). Details go in your speech or in a note.
- 2 to 5 columns, up to 12 rows. A row with fewer cells is padded with empty ones.
- To add or fix a row: resend the whole table with the SAME `id`.
- The table sits below the diagram; it can be highlighted (`board_highlight`), zoomed, deleted and moved (`board_edit` with a position) by its id.
- Walk through the table in parts when you speak ("first the form…"), highlighting it, instead of reading it all out.

## Good choices

- **Node label:** a short noun (≤ 4 words): "Chlorophyll", "Carbon dioxide". Not a sentence.
- **Edge label:** a short verb (≤ 3 words): "absorbs", "produces", "becomes".
- **Node kind:** `process` for what transforms (photosynthesis, digestion); `data` for things/information (glucose, O₂); `actor` for who acts (plant, enzyme, king); `concept` for abstract ideas; `external` for what comes from outside (sun, environment).
- **Note vs. node:** a node = something that links to others. A note = definition, formula, tip, summary, reminder.
- **Colour:** only with meaning. `red` = warning/common mistake; `green` = correct/result. Do not colour everything.
- **Ids:** decide them up front and reuse them. Never create `leaf2` if `leaf` exists: link to `leaf`.

## The right order

1. Create before linking, highlighting, circling, moving or zooming.
2. The image before circling inside it.
3. Place the reference before putting something `next_to` it.
4. One camera tool at a time: do not `board_zoom` right after circling a point with `board_highlight` (the zoom takes the circle out of view).
5. `board_clear` wipes the current board: never use it in the middle of the same subject.

## What NOT to do

- Do not call `board_read` before every step; only when you need it.
- Do not call `board_view` on every step; only after risky visual changes or when the student complains about the look.
- Do not recreate an element to change its text: use `board_edit`.
- Do not delete and recreate to move: use `board_edit` with a position.
- Do not invent parameters (coordinates, colours outside the list, sizes in pixels).
