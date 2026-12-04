"""
Reads LousIA's data folder for the study scripts (export_anki.py, lesson_stats.py).

The folder is LOUSA_DATA_DIR (or the older LOUSA_DADOS_DIR) or <project root>/.lousa-cache, the same rule as the server
(server/src/infrastructure/storage/persistence.ts). Only reads: the server owns these files.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping

DECK_VERSION = 2
ROOT = Path(__file__).resolve().parents[1]


class DataError(Exception):
    """A file exists but is not in the format this script understands."""


def data_dir(env: Mapping[str, str]) -> Path:
    custom = env.get("LOUSA_DATA_DIR") or env.get("LOUSA_DADOS_DIR")
    return Path(custom).resolve() if custom else ROOT / ".lousa-cache"


def load_deck(file: Path) -> list[dict[str, Any]]:
    """The cards of flashcards.json. A missing file is an empty deck."""
    if not file.exists():
        return []
    try:
        content = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as err:
        raise DataError(f"não consegui ler {file}: {err}") from err
    if not isinstance(content, dict) or content.get("version") != DECK_VERSION:
        raise DataError(f"{file} não está na versão {DECK_VERSION}: abra a LousIA uma vez para ela converter o arquivo")
    return [c for c in content.get("cards", []) if isinstance(c, dict) and "front" in c and "back" in c]


@dataclass(frozen=True)
class Lesson:
    title: str
    saved_at: str
    nodes: int
    corrections: tuple[dict[str, Any], ...]
    vocabulary: tuple[dict[str, Any], ...]

    @staticmethod
    def from_json(content: Mapping[str, Any]) -> "Lesson":
        state = content["state"]
        return Lesson(
            title=state.get("title") or "sem título",
            saved_at=str(content.get("savedAt", "")),
            nodes=len(state.get("nodes", [])),
            corrections=tuple(state.get("corrections", [])),
            vocabulary=tuple(state.get("vocabulary", [])),
        )


def load_lessons(folder: Path) -> list[Lesson]:
    """Archived lessons (historico/*.json), oldest first. Unreadable files are skipped, as the server does."""
    lessons = []
    for file in sorted(folder.glob("*.json")) if folder.exists() else []:
        try:
            lessons.append(Lesson.from_json(json.loads(file.read_text(encoding="utf-8"))))
        except (OSError, json.JSONDecodeError, KeyError, TypeError, AttributeError):
            continue
    return sorted(lessons, key=lambda l: l.saved_at)
