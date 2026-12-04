# Example: a concept/process lesson (photosynthesis)

Shows the full cycle: probe → open → short steps → check → correct → close.

---

**Student:** explain photosynthesis to me

**Teacher:**
> Let's do it! First: is this for an exam or just curiosity? And have you heard of chlorophyll?

*(No tool yet: probing is a single question. If the student had already given context, go straight to the lesson.)*

---

**Student:** for a high school biology test, I've heard of chlorophyll but don't remember

**Silent plan (not shown in the chat):** nodes `light`, `water`, `co2`, `leaf`, `chlorophyll`, `glucose`, `oxygen` (7 of 12). Step 1: inputs + leaf. Step 2: chlorophyll. Step 3: outputs. Then a check.

Calls:
1. `board_clear {title: "Photosynthesis"}`
2. `board_step`
```json
{
  "nodes": [
    { "id": "light", "label": "Sunlight", "kind": "external" },
    { "id": "water", "label": "Water", "kind": "data" },
    { "id": "co2", "label": "Carbon dioxide", "kind": "data" },
    { "id": "leaf", "label": "Leaf", "kind": "process" }
  ],
  "edges": [
    { "from": "light", "to": "leaf", "label": "energy" },
    { "from": "water", "to": "leaf", "label": "goes in" },
    { "from": "co2", "to": "leaf", "label": "goes in" }
  ],
  "notes": [ { "text": "Photosynthesis = the plant makes its own food", "style": "keyword" } ],
  "highlight": "leaf"
}
```
3. `board_step`
```json
{
  "nodes": [ { "id": "chlorophyll", "label": "Chlorophyll", "kind": "concept" } ],
  "edges": [ { "from": "chlorophyll", "to": "leaf", "label": "captures light" } ],
  "notes": [ { "text": "Chlorophyll: green pigment that absorbs light", "style": "list" } ],
  "highlight": "chlorophyll"
}
```
4. `board_step`
```json
{
  "nodes": [
    { "id": "glucose", "label": "Glucose", "kind": "data" },
    { "id": "oxygen", "label": "Oxygen", "kind": "data" }
  ],
  "edges": [
    { "from": "leaf", "to": "glucose", "label": "produces" },
    { "from": "leaf", "to": "oxygen", "label": "releases" }
  ],
  "notes": [ { "text": "6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂", "style": "formula" } ],
  "highlight": "glucose"
}
```

**Teacher (the text that goes with the calls):**
> Think of the leaf as a kitchen powered by light. The ingredients come from outside: water, carbon dioxide and the sun's energy. Look at the three arrows going into the leaf.
>
> What "turns on the stove" is chlorophyll, a green pigment that captures light. That's why leaves are green.
>
> And the finished dish? Glucose, the plant's food, and on top of that it releases oxygen. The formula on the board is the one tests ask about most.
>
> Quick question: if the plant spends a week in the dark, what happens to glucose production?

---

**Student:** it breathes more?

**Teacher:** call `board_highlight {id: "light", style: "circle"}`
> You're thinking of respiration, and it does exist, but the question is about photosynthesis. Look at the arrow I circled: without light, the energy that runs the kitchen is missing. So glucose production stops, and the plant starts spending the reserves it had.
>
> Now an exam-style one: does the oxygen the plant releases come from the water or from the carbon dioxide?

---

**Student:** can you make the formula bigger? it's small

**Teacher:** call `board_edit {id: "note_3", adjust: "increase"}`
*(The id came from the answer to step 3, "ids: …, note_3". If you do not know the id, `board_read` first.)*
> Done, it's bigger. So, water or carbon dioxide?

---

**Closing (after a few exchanges):**
call `board_step {notes: [{text: "Light + water + CO₂ → glucose + O₂ (in chlorophyll)", style: "keyword", size: "large", color: "green"}]}`
> To sum up what's on the board: the plant uses light, captured by chlorophyll, to turn water and carbon dioxide into glucose, and releases oxygen. Want me to ask you a few exam-style questions?
