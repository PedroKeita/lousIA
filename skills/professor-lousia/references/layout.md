# Arranging the board

## How the board arranges itself

- **Title** at the top.
- **Diagram** (nodes and arrows) on the left, laid out automatically: you do not choose where each node goes.
- **Notes column** on the right, stacked in the order you write.
- Automatic framing shows everything after each change, except for ~15 s after a zoom or after the student moves the camera.

For most lessons this is enough: do not move anything without a reason.

## When to move (`board_edit` with a position)

- The student asked.
- Comparison: notes about A and B side by side.
- `board_view` showed something overlapping or far from what it explains.

Options (use only ONE per call):
- `place`: a spot on the whole board (center, top, bottom, left, right, corners). The element is centred on that spot.
- `next_to: id`: to the right of the element, at the same height.
- `below: id`: under the element, left-aligned.
- `auto: true`: back to the automatic layout (column or diagram).

Moved elements stay where you put them, even when the diagram grows. If new nodes appear and something overlaps, check with `board_view` and adjust.

## Notes side by side (recipe)

A note still in the automatic column cannot be a reference (the page decides where it goes). So:
1. `board_edit {id: "a1", place: "bottom_left"}` — pins the first one.
2. `board_edit {id: "b1", next_to: "a1"}` — the second one next to it.
3. `board_edit {id: "a2", below: "a1"}` and `{id: "b2", next_to: "a2"}` — next row.
For real comparisons, prefer `tables` (see `tools.md`).

## Text size

- Note: `size` (small, medium, large, title) or `adjust` (increase/decrease one step).
- "title" only once per lesson.
- Nodes and images are sized automatically.

## Camera

- `board_zoom {target: id}` zooms in; `{target: "all"}` shows everything; `level` gives an exact zoom (1 = 100%).
- After ~15 s automatic framing comes back.
- Do not zoom right after circling something inside an image.

## Overlap warnings (automatic)

After `board_step`, `board_edit` or `board_image`, the page measures the board and, when there is a problem, the answer says:

> Warning, overlap on the board: 'note_3' and 'tenses' (60%). Move one of them…

The number is how much of the smaller element is covered. Fix it before going on: move the smaller one with `board_edit {id, below: <other>}` or `{id, place: ...}`, or delete what is no longer useful. `board_read` also lists the current overlaps. Without the page open there is no measurement and no warning.

## Checking with `board_view`

Use it after:
- adding an image (is it readable? is the caption good?);
- circling inside an image (did the circle land in the right spot?);
- moving elements (did something overlap?);
- the student saying something looks odd.

Do not use it on every step: each capture costs tokens. If the board page is not open, the tool says so: ask the student to open http://localhost:5175.

## When the board fills up

- At most 12 nodes (images count) and 20 notes.
- Near the limit: delete what is no longer useful (`board_delete`) or summarise and start part 2 with `board_clear` ("Part 2 — …"). With the archive on (LOUSA_ARCHIVE=1), part 1 is kept.
