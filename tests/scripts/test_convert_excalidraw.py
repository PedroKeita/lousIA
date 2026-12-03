"""Tests for scripts/convert_excalidraw.py (stdlib unittest: python -m unittest discover -s tests/scripts)."""

import importlib.util
import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "convert_excalidraw.py"
spec = importlib.util.spec_from_file_location("convert_excalidraw", SCRIPT)
convert = importlib.util.module_from_spec(spec)
# dataclasses looks the module up in sys.modules while the class is being defined
sys.modules[spec.name] = convert
spec.loader.exec_module(convert)

SVG_NS = "{http://www.w3.org/2000/svg}"


def element(kind, **extra):
    base = {"type": kind, "x": 0, "y": 0, "width": 100, "height": 50, "strokeColor": "#000000", "backgroundColor": "transparent", "strokeWidth": 2}
    base.update(extra)
    return base


class ConvertItemTest(unittest.TestCase):
    def test_v2_item_keeps_its_name_and_is_valid_svg_with_viewbox(self):
        item = {"name": "Server", "elements": [element("rectangle"), element("ellipse", x=10, y=10, width=20, height=20)]}
        result = convert.convert_item(item, "lib", 0)
        self.assertEqual(result.name, "Server")
        root = ET.fromstring(result.svg)
        self.assertIn("viewBox", root.attrib)
        self.assertEqual(len(root.findall(f"{SVG_NS}rect")), 1)
        self.assertEqual(len(root.findall(f"{SVG_NS}ellipse")), 1)

    def test_v1_item_without_name_uses_its_first_text(self):
        item = [element("rectangle"), element("text", text="Load balancer\nsecond line", fontSize=16)]
        self.assertEqual(convert.convert_item(item, "lib", 3).name, "Load balancer")

    def test_v1_item_without_name_or_text_gets_library_and_position(self):
        self.assertEqual(convert.convert_item([element("diamond")], "flow", 4).name, "flow 5")

    def test_deleted_and_unknown_elements_are_ignored(self):
        item = [element("rectangle", isDeleted=True), element("image")]
        self.assertIsNone(convert.convert_item(item, "lib", 0))

    def test_arrow_gets_an_arrowhead_and_line_points_are_relative_to_x_y(self):
        arrow = element("arrow", x=10, y=20, points=[[0, 0], [50, 0]], endArrowhead="arrow")
        root = ET.fromstring(convert.convert_item([arrow], "lib", 0).svg)
        polylines = root.findall(f"{SVG_NS}polyline")
        self.assertEqual(polylines[0].attrib["points"], "10,20 60,20")
        self.assertEqual(len(polylines), 2)  # the line + the arrowhead

    def test_text_is_escaped_and_split_into_lines(self):
        item = [element("text", text="a < b\nc & d", fontSize=20)]
        root = ET.fromstring(convert.convert_item(item, "lib", 0).svg)
        spans = [t.text for t in root.iter(f"{SVG_NS}tspan")]
        self.assertEqual(spans, ["a < b", "c & d"])

    def test_no_style_attribute_or_external_reference(self):
        """The board's SVG sanitizer refuses style escapes and external url()/href; the output never uses them."""
        item = [element("rectangle", fillStyle="hachure", backgroundColor="#ffc9c9", strokeStyle="dashed", angle=0.5)]
        svg = convert.convert_item(item, "lib", 0).svg
        self.assertNotIn("style=", svg)
        self.assertNotIn("url(", svg)
        self.assertNotIn("href", svg)


class ConvertLibraryTest(unittest.TestCase):
    def test_writes_svgs_and_index_with_unique_slugs(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "in"
            source.mkdir()
            library = {"type": "excalidrawlib", "version": 2, "libraryItems": [
                {"name": "Caixa", "elements": [element("rectangle")]},
                {"name": "Caixa", "elements": [element("ellipse")]},
            ]}
            (source / "demo.excalidrawlib").write_text(json.dumps(library), encoding="utf-8")
            out = Path(tmp) / "out"
            self.assertEqual(convert.main(["--input", str(source), "--output", str(out)]), 0)
            index = json.loads((out / "index.json").read_text(encoding="utf-8"))
            self.assertEqual([e["id"] for e in index], ["demo/caixa", "demo/caixa-2"])
            self.assertTrue(all((out / e["file"]).is_file() for e in index))
            self.assertTrue(all(e["fitsIllustration"] for e in index))

    def test_only_and_exclude_filter_libraries(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp)
            for name in ("a", "b"):
                (source / f"{name}.excalidrawlib").write_text(json.dumps({"type": "excalidrawlib", "library": [[element("rectangle")]]}), encoding="utf-8")
            out = source / "out"
            convert.main(["--input", str(source), "--output", str(out), "--exclude", "a"])
            index = json.loads((out / "index.json").read_text(encoding="utf-8"))
            self.assertEqual({e["library"] for e in index}, {"b"})

    def test_rejects_a_file_that_is_not_a_library(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "x.excalidrawlib"
            path.write_text(json.dumps({"type": "excalidraw"}), encoding="utf-8")
            with self.assertRaises(ValueError):
                convert.library_items(path)


if __name__ == "__main__":
    unittest.main()
