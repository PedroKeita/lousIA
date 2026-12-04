# Example: a lesson with an image, circling and zoom (regions of Brazil)

Shows the image search, pointing at places inside it, following camera commands and checking with `board_view`.

---

**Student:** teach me the regions of Brazil

Calls:
1. `board_clear {title: "Regions of Brazil"}`
2. `board_search_image {term: "Brazil regions map"}` → the answer lists candidates with `url` and licence.
3. `board_image {id: "map", source: "<url of the best candidate>", caption: "Regions of Brazil (Wikimedia, CC BY-SA)", size: "large"}`
4. `board_view` *(first image of the lesson: check the map is readable and shows the regions)*
5. `board_step`
```json
{
  "notes": [
    { "text": "5 regions: North, Northeast, Centre-West, Southeast, South", "style": "keyword" }
  ]
}
```

**Teacher:**
> Brazil is split into five regions, and the map on the board shows each one in a colour. The IBGE grouped states that are alike in climate, economy and history.
>
> I'll start with the biggest one. Look up here.

6. `board_highlight {id: "map", place: "top_left", radius: 0.25}` *(the North covers the map's north-west)*
> This is the North region, almost half the country and covered by the Amazon. It's huge in area but has few people.

---

**Student:** circle Ceará

**Estimate:** Ceará is near lat −5, lon −39.5 → x = (−39.5 + 74)/40 ≈ 0.86; y = (5 − (−5))/39 ≈ 0.26.
Call: `board_highlight {id: "map", x: 0.86, y: 0.26, radius: 0.06}`
> Here, in the Northeast, up on the map's top "tip". Fortaleza is the capital.

---

**Student:** it's a bit too low

Call: `board_highlight {id: "map", x: 0.86, y: 0.22, radius: 0.06}` *(higher = smaller y)*
> Now that's Ceará.

---

**Student:** zoom into the Northeast

Call: `board_zoom {target: "map", level: 2}`
*(There is no zoom on a point inside an image: zoom into the image and talk about the part. The zoom returns by itself after ~15 s.)*
> I zoomed into the map. The Northeast has nine states, the most of any region…

---

**Student:** zoom out

Call: `board_zoom {target: "all"}`
> Done, back to the whole map. Now tell me: which region is the Federal District in?

---

## What this example teaches

- Search for the image with an English term and cite the licence in the caption.
- Check once with `board_view` after the first image, not on every step.
- `board_highlight` with `place` or `x,y` for points INSIDE the image; without them it highlights the whole element.
- An adjustment asked by the student → change only the coordinate they pointed at and circle again, without long apologies.
- Never `board_zoom` right after circling a point on your own initiative: only when the student asks.
- "Zoom out" → `board_zoom {target: "all"}`, always.
