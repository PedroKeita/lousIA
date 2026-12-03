#!/usr/bin/env python3
"""
Summary of what was studied: lessons per month, repeated language mistakes and the flashcard deck.

Reads the archived lessons (<data>/historico) and flashcards.json. Standard library only.

    npm run stats
"""

from __future__ import annotations

import os
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import date
from typing import Any, Sequence

from lousia_data import DataError, Lesson, data_dir, load_deck, load_lessons

TOP_MISTAKES = 5
# a deck card counts as learned after this many correct reviews in a row
LEARNED_REPETITIONS = 3


@dataclass(frozen=True)
class Summary:
    lessons: int
    nodes: int
    per_month: dict[str, int]
    corrections_by_language: dict[str, int]
    repeated_mistakes: list[tuple[str, int]]
    vocabulary: int
    cards_by_source: dict[str, int]
    cards_due: int
    cards_learned: int


def _normalize(sentence: str) -> str:
    return " ".join(sentence.lower().split())


def summarize(lessons: Sequence[Lesson], deck: Sequence[dict[str, Any]], today: date) -> Summary:
    """Pure: the numbers shown by report()."""
    corrections = [c for l in lessons for c in l.corrections]
    mistakes = Counter(_normalize(c.get("wrong", "")) for c in corrections)
    schedules = [c.get("schedule", {}) for c in deck]
    return Summary(
        lessons=len(lessons),
        nodes=sum(l.nodes for l in lessons),
        per_month=dict(sorted(Counter(l.saved_at[:7] for l in lessons).items())),
        corrections_by_language=dict(Counter(c.get("language", "?") for c in corrections)),
        repeated_mistakes=[(m, n) for m, n in mistakes.most_common(TOP_MISTAKES) if n > 1],
        vocabulary=len({_normalize(v.get("word", "")) for l in lessons for v in l.vocabulary}),
        cards_by_source=dict(Counter(c.get("source", "extra") for c in deck)),
        cards_due=sum(1 for s in schedules if s.get("next", "9999") <= today.isoformat()),
        cards_learned=sum(1 for s in schedules if s.get("repetitions", 0) >= LEARNED_REPETITIONS),
    )


def report(s: Summary) -> str:
    """Pure: the text printed on the terminal."""
    if s.lessons == 0 and not s.cards_by_source:
        return "nenhuma aula arquivada ainda: as aulas entram no histórico quando o Claude limpa a lousa (board_clear)"
    lines = [f"Aulas: {s.lessons} ({s.nodes} nós na lousa)"]
    lines += [f"  {month}: {n}" for month, n in s.per_month.items()]
    if s.corrections_by_language:
        langs = ", ".join(f"{lang} {n}" for lang, n in s.corrections_by_language.items())
        lines.append(f"Correções: {langs}")
    if s.repeated_mistakes:
        lines.append("Erros que se repetem:")
        lines += [f'  {n}x "{m}"' for m, n in s.repeated_mistakes]
    if s.vocabulary:
        lines.append(f"Vocabulário: {s.vocabulary} palavras")
    if s.cards_by_source:
        total = sum(s.cards_by_source.values())
        sources = ", ".join(f"{src} {n}" for src, n in s.cards_by_source.items())
        lines.append(f"Flashcards: {total} ({sources}); {s.cards_due} para revisar hoje, {s.cards_learned} aprendidos")
    return "\n".join(lines)


def main() -> int:
    folder = data_dir(os.environ)
    try:
        deck = load_deck(folder / "flashcards.json")
    except DataError as err:
        print(err, file=sys.stderr)
        return 1
    print(report(summarize(load_lessons(folder / "historico"), deck, date.today())))
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
