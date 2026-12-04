# Example: a comparison table (present perfect × past simple)

Shows how to answer "make a comparison table": a real table (`tables` in `board_step`), explained in parts, not loose nodes or notes.
In this example the student is a Portuguese speaker learning English, so the teacher talks in Portuguese and writes the English examples on the board. Here the dialogue is shown in English.

## The mistake to avoid

Request: "make a table comparing present perfect and past simple".
Wrong: two nodes ("Past simple", "Present perfect") and notes in the right column like "Form: have/has + participle vs past form". That is not a table: the student has to cross-reference it in their head.

## The right way

Calls:
1. (new subject) `board_clear {title: "Present perfect × Past simple"}`
2. `board_step` (table, trap and highlight in a single step)
```json
{
  "tables": [
    {
      "id": "tenses",
      "title": "Present perfect × Past simple",
      "columns": ["", "Present perfect", "Past simple"],
      "rows": [
        ["Form", "have/has + participle", "past form"],
        ["When", "action that matters now", "finished action, clear moment"],
        ["Signal words", "already, yet, ever, never, since", "yesterday, last week, ago, in 2019"],
        ["Example", "I have seen that movie.", "I saw that movie yesterday."]
      ]
    }
  ],
  "notes": [{ "text": "Finished time (yesterday, ago…) → never present perfect", "style": "keyword", "color": "red" }],
  "highlight": "tenses"
}
```

**Teacher:**
> I built the table: present perfect in the middle, past simple on the right, and each row compares one point.
>
> The main difference is in the "when" row. The present perfect links the past to now: "I have seen that movie" means I've seen it and that matters now (I don't need to see it again). The past simple closes the action at a moment: "I saw it yesterday", yesterday, done.
>
> That's why the safest clue is the signal-words row: if a finished time shows up, like yesterday or last week, it's past simple. I left that in red.
>
> Quick test: "I ___ (finish) my homework already." Which one?

---

**Student:** have finished

**Teacher:** call `board_step` with the table again (the same id replaces it; it gains a row with the student's example)
```json
{
  "tables": [
    {
      "id": "tenses",
      "title": "Present perfect × Past simple",
      "columns": ["", "Present perfect", "Past simple"],
      "rows": [
        ["Form", "have/has + participle", "past form"],
        ["When", "action that matters now", "finished action, clear moment"],
        ["Signal words", "already, yet, ever, never, since", "yesterday, last week, ago, in 2019"],
        ["Example", "I have seen that movie.", "I saw that movie yesterday."],
        ["Your example", "I have finished my homework already.", ""]
      ]
    }
  ]
}
```
> That's it! "Already" gave it away: the homework is done and that counts now. I put your sentence in the table.
> And what if it were "I ___ (finish) my homework two hours ago"?

---

**Student:** I don't get the "matters now" difference

*(Do not repeat it the same way: another route, with a concrete situation and focus on the table row.)*
Calls:
- `board_highlight {id: "tenses", style: "circle"}`
- `board_step {notes: [{text: "\"I have lost my keys\" → still without the keys", style: "list"}, {text: "\"I lost my keys yesterday\" → happened yesterday (maybe found them)", style: "list"}]}`

> Think of it like this: "I have lost my keys" is what you say standing at your front door, unable to get in. The loss has a consequence now.
> "I lost my keys yesterday" is you telling a story about yesterday. You may even have found them since.
> In the first sentence, what matters to you right now?

## What this example teaches

- "Table" and "comparison" → `tables` in `board_step`, with a first column of criteria (`""` in the header). The table can go with notes and a highlight in the same step.
- Short cells; the explanation goes in your speech, row by row.
- The student's example becomes a new row: resend the table with the same id.
- The trap in a `red` note, separate from the table.
- "I don't get it" → a concrete situation, a contrast between two examples, an easier question.
