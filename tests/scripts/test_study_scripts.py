"""Tests for scripts/export_anki.py and scripts/lesson_stats.py (python -m unittest discover -s tests/scripts)."""

import importlib.util
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[2] / "scripts"
sys.path.insert(0, str(SCRIPTS))


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


data = load("lousia_data")
anki = load("export_anki")
stats = load("lesson_stats")


def card(front, source="vocabulary", next_due="2026-12-01", repetitions=0):
    return {
        "id": front[:16],
        "front": front,
        "back": "verso\nlinha 2",
        "source": source,
        "lesson": "Aula",
        "createdAt": "2026-12-01T10:00:00Z",
        "schedule": {"interval": 1, "ease": 2.5, "repetitions": repetitions, "next": next_due},
    }


def lesson(title, saved, corrections=(), vocabulary=(), nodes=0):
    return {
        "version": 2,
        "savedAt": saved,
        "state": {
            "lessonId": title,
            "title": title,
            "nodes": [{"id": f"n{i}", "label": f"N{i}", "kind": "concept"} for i in range(nodes)],
            "edges": [],
            "notes": [],
            "corrections": list(corrections),
            "vocabulary": list(vocabulary),
        },
    }


def correction(wrong, language="en"):
    return {"wrong": wrong, "right": "ok", "explanation": "", "language": language}


class DataTest(unittest.TestCase):
    def test_data_dir_uses_lousa_dados_dir_when_set(self):
        self.assertEqual(data.data_dir({"LOUSA_DATA_DIR": "/x/y"}), Path("/x/y").resolve())
        self.assertEqual(data.data_dir({"LOUSA_DADOS_DIR": "/x/z"}), Path("/x/z").resolve())

    def test_deck_rejects_an_unknown_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            file = Path(tmp) / "flashcards.json"
            file.write_text(json.dumps({"version": 1, "cards": []}), encoding="utf-8")
            with self.assertRaises(data.DataError):
                data.load_deck(file)

    def test_missing_deck_is_empty(self):
        self.assertEqual(data.load_deck(Path("/nao/existe.json")), [])

    def test_unreadable_lessons_are_skipped(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "a.json").write_text(json.dumps(lesson("A", "2026-11-01T00:00:00Z")), encoding="utf-8")
            (folder / "b.json").write_text("{quebrado", encoding="utf-8")
            self.assertEqual([l.title for l in data.load_lessons(folder)], ["A"])


class AnkiTest(unittest.TestCase):
    def test_note_keeps_line_breaks_tags_by_source_and_a_stable_guid(self):
        cards = [card("hello"), card("Corrija: x", source="correction")]
        notes = anki.build_notes(cards)
        self.assertEqual(notes[0].fields, ["hello", "verso<br>linha 2"])
        self.assertEqual(notes[1].tags, ["lousia", "correction"])
        self.assertEqual(anki.build_notes(cards)[0].guid, notes[0].guid)

    def test_fields_are_html_escaped(self):
        self.assertEqual(anki.build_notes([card("a < b & c")])[0].fields[0], "a &lt; b &amp; c")

    def test_source_filter(self):
        cards = [card("a"), card("b", source="concept")]
        self.assertEqual([n.fields[0] for n in anki.build_notes(cards, sources={"concept"})], ["b"])

    def test_writes_an_apkg_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "deck.apkg"
            anki.write_package(anki.build_notes([card("a")]), out)
            self.assertGreater(out.stat().st_size, 0)


class StatsTest(unittest.TestCase):
    def test_summary_counts_lessons_months_and_repeated_mistakes(self):
        lessons = [
            data.Lesson.from_json(lesson("A", "2026-11-03T00:00:00Z", [correction("I have 20 years")], nodes=3)),
            data.Lesson.from_json(lesson("B", "2026-12-01T00:00:00Z", [correction("i have 20 years "), correction("x", "es")], nodes=2)),
        ]
        deck = [card("a", next_due="2026-12-01"), card("b", source="concept", next_due="2026-12-09", repetitions=3)]
        s = stats.summarize(lessons, deck, today=date(2026, 12, 3))
        self.assertEqual(s.lessons, 2)
        self.assertEqual(s.nodes, 5)
        self.assertEqual(s.per_month, {"2026-11": 1, "2026-12": 1})
        self.assertEqual(s.corrections_by_language, {"en": 2, "es": 1})
        self.assertEqual(s.repeated_mistakes, [("i have 20 years", 2)])
        self.assertEqual(s.cards_by_source, {"vocabulary": 1, "concept": 1})
        self.assertEqual((s.cards_due, s.cards_learned), (1, 1))

    def test_report_on_empty_data_says_there_is_nothing(self):
        self.assertIn("no archived lessons", stats.report(stats.summarize([], [], today=date(2026, 12, 3))))


if __name__ == "__main__":
    unittest.main()
