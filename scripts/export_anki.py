#!/usr/bin/env python3
"""
Exports LousIA's flashcards (flashcards.json) as an Anki package (.apkg): double-click to import.

Each card keeps a stable id, so exporting again updates the cards already in Anki instead of
duplicating them. Cards are tagged "lousia" plus their source (vocabulary, correction, concept, extra).
Needs genanki: pip install -r scripts/requirements.txt

    npm run export:anki                                  # -> <data>/exportes/lousia.apkg
    npm run export:anki -- --source vocabulary correction
    npm run export:anki -- --output ~/Desktop/lousia.apkg
"""

from __future__ import annotations

import argparse
import html
import os
import sys
from pathlib import Path
from typing import Any, Iterable

import genanki

from lousia_data import DataError, data_dir, load_deck

# fixed ids: Anki recognises the same deck and note type on every import
DECK_ID = 1_733_222_400_001
MODEL_ID = 1_733_222_400_002
DECK_NAME = "LousIA"
SOURCES = ("vocabulary", "correction", "concept", "extra")

MODEL = genanki.Model(
    MODEL_ID,
    "LousIA (frente/verso)",
    fields=[{"name": "Frente"}, {"name": "Verso"}],
    templates=[
        {
            "name": "Cartão",
            "qfmt": "{{Frente}}",
            "afmt": '{{FrontSide}}<hr id="answer">{{Verso}}',
        }
    ],
    css=".card { font-family: sans-serif; font-size: 22px; text-align: center; }",
)


def _field(text: str) -> str:
    return html.escape(text, quote=False).replace("\r\n", "\n").replace("\n", "<br>")


def build_notes(cards: Iterable[dict[str, Any]], sources: set[str] | None = None) -> list[genanki.Note]:
    """Pure: one Anki note per card, optionally only from some sources."""
    return [
        genanki.Note(
            model=MODEL,
            fields=[_field(c["front"]), _field(c["back"])],
            tags=["lousia", c.get("source", "extra")],
            guid=genanki.guid_for("lousia", c.get("id") or c["front"]),
        )
        for c in cards
        if sources is None or c.get("source") in sources
    ]


def write_package(notes: list[genanki.Note], output: Path) -> None:
    deck = genanki.Deck(DECK_ID, DECK_NAME)
    for note in notes:
        deck.add_note(note)
    output.parent.mkdir(parents=True, exist_ok=True)
    genanki.Package(deck).write_to_file(str(output))


def main(argv: list[str] | None = None) -> int:
    folder = data_dir(os.environ)
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--source", nargs="+", choices=SOURCES, help="exporta só estas origens")
    parser.add_argument("--output", type=Path, default=folder / "exportes" / "lousia.apkg")
    args = parser.parse_args(argv)
    try:
        cards = load_deck(folder / "flashcards.json")
    except DataError as err:
        print(err, file=sys.stderr)
        return 1
    notes = build_notes(cards, set(args.source) if args.source else None)
    if not notes:
        print("nenhum cartão para exportar: gere cartões com board_flashcards no fim de uma aula")
        return 0
    write_package(notes, args.output.expanduser())
    print(f"{len(notes)} cartões -> {args.output}")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
