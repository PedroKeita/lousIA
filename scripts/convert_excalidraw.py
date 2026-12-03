#!/usr/bin/env python3
"""
Convert Excalidraw libraries (.excalidrawlib) into standalone SVG files plus an index.

Each library item becomes one SVG that LousIA can place on the board (board_illustration
accepts SVG with a viewBox, up to 20 KB). The index lists every item with its name, library,
file and size, so a future asset search can find items without opening the SVGs.

Only the Python standard library is used.

    python scripts/convert_excalidraw.py                      # assets/*.excalidrawlib -> assets/converted/
    python scripts/convert_excalidraw.py --only stick-figures network-topology-icons
    python scripts/convert_excalidraw.py --exclude aws-architecture-icons google-icons
    python scripts/convert_excalidraw.py --input other/dir --output other/out
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from xml.sax.saxutils import escape

# board_illustration refuses SVGs above this size
MAX_ILLUSTRATION_BYTES = 20 * 1024
PADDING = 8
DEFAULT_LINE_HEIGHT = 1.25
# Excalidraw draws legacy rounded rectangles with a radius of 25% of the shorter side
ROUND_RATIO = 0.25
MAX_RADIUS = 32
# hachure/cross-hatch fills are drawn as a translucent solid fill (no patterns: simpler, smaller SVGs)
HATCH_FILL_OPACITY = 0.35
ARROWHEAD_SIZE = 10
ARROWHEAD_ANGLE = math.radians(25)

FONT_FAMILIES = {
    1: "Virgil, 'Comic Sans MS', cursive",  # hand-drawn
    2: "Helvetica, Arial, sans-serif",
    3: "'Cascadia Code', Consolas, monospace",
    5: "Excalifont, 'Comic Sans MS', cursive",
    6: "Nunito, Arial, sans-serif",
    7: "'Lilita One', Arial, sans-serif",
    8: "'Comic Shanns', monospace",
}
TEXT_ANCHOR = {"left": "start", "center": "middle", "right": "end"}
POINT_TYPES = {"line", "arrow", "draw", "freedraw"}


@dataclass(frozen=True)
class Box:
    min_x: float
    min_y: float
    max_x: float
    max_y: float

    @property
    def width(self) -> float:
        return self.max_x - self.min_x

    @property
    def height(self) -> float:
        return self.max_y - self.min_y


@dataclass(frozen=True)
class ConvertedItem:
    name: str
    svg: str
    width: float
    height: float


def fmt(value: float) -> str:
    """Short number for SVG attributes (keeps files small)."""
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def slugify(text: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")
    return slug[:60] or "item"


def color(value: str | None) -> str:
    return "none" if not value or value == "transparent" else value


def live_elements(item: object) -> list[dict]:
    """Library v1 stores each item as a list of elements; v2 as {name, elements}."""
    elements = item if isinstance(item, list) else (item or {}).get("elements", [])
    return [e for e in elements if isinstance(e, dict) and not e.get("isDeleted")]


def item_name(item: object, elements: list[dict], library: str, index: int) -> str:
    if isinstance(item, dict) and str(item.get("name", "")).strip():
        return str(item["name"]).strip()
    for element in elements:
        if element.get("type") == "text":
            text = (element.get("originalText") or element.get("text") or "").strip()
            if text:
                return text.splitlines()[0][:40]
    return f"{library} {index + 1}"


def element_box(element: dict) -> Box:
    x, y = float(element.get("x", 0)), float(element.get("y", 0))
    if element.get("type") in POINT_TYPES and element.get("points"):
        xs = [x + float(p[0]) for p in element["points"]]
        ys = [y + float(p[1]) for p in element["points"]]
        return Box(min(xs), min(ys), max(xs), max(ys))
    width, height = float(element.get("width", 0)), float(element.get("height", 0))
    return Box(x, y, x + width, y + height)


def union(boxes: Iterable[Box]) -> Box:
    boxes = list(boxes)
    return Box(
        min(b.min_x for b in boxes),
        min(b.min_y for b in boxes),
        max(b.max_x for b in boxes),
        max(b.max_y for b in boxes),
    )


def stroke_attrs(element: dict) -> str:
    width = float(element.get("strokeWidth", 1))
    attrs = [f'stroke="{escape(color(element.get("strokeColor")))}"', f'stroke-width="{fmt(width)}"']
    style = element.get("strokeStyle")
    if style == "dashed":
        attrs.append(f'stroke-dasharray="{fmt(width * 4)} {fmt(width * 4)}"')
    elif style == "dotted":
        attrs.append(f'stroke-dasharray="{fmt(width * 0.75)} {fmt(width * 3)}"')
    attrs.append('stroke-linecap="round" stroke-linejoin="round"')
    return " ".join(attrs)


def fill_attrs(element: dict) -> str:
    fill = color(element.get("backgroundColor"))
    if fill == "none":
        return 'fill="none"'
    if element.get("fillStyle") in ("hachure", "cross-hatch", "zigzag"):
        return f'fill="{escape(fill)}" fill-opacity="{HATCH_FILL_OPACITY}"'
    return f'fill="{escape(fill)}"'


def common_attrs(element: dict) -> str:
    """Opacity and rotation (Excalidraw rotates around the element centre)."""
    attrs = []
    opacity = float(element.get("opacity", 100))
    if opacity < 100:
        attrs.append(f'opacity="{fmt(opacity / 100)}"')
    angle = float(element.get("angle", 0) or 0)
    if angle:
        box = element_box(element)
        cx, cy = (box.min_x + box.max_x) / 2, (box.min_y + box.max_y) / 2
        attrs.append(f'transform="rotate({fmt(math.degrees(angle))} {fmt(cx)} {fmt(cy)})"')
    return " ".join(attrs)


def is_rounded(element: dict) -> bool:
    return bool(element.get("roundness")) or element.get("strokeSharpness") == "round"


def render_rectangle(element: dict) -> str:
    x, y = float(element["x"]), float(element["y"])
    width, height = float(element.get("width", 0)), float(element.get("height", 0))
    radius = min(min(abs(width), abs(height)) * ROUND_RATIO, MAX_RADIUS) if is_rounded(element) else 0
    rx = f' rx="{fmt(radius)}"' if radius else ""
    return (
        f'<rect x="{fmt(x)}" y="{fmt(y)}" width="{fmt(width)}" height="{fmt(height)}"{rx} '
        f"{fill_attrs(element)} {stroke_attrs(element)} {common_attrs(element)}/>"
    )


def render_ellipse(element: dict) -> str:
    width, height = float(element.get("width", 0)), float(element.get("height", 0))
    cx, cy = float(element["x"]) + width / 2, float(element["y"]) + height / 2
    return (
        f'<ellipse cx="{fmt(cx)}" cy="{fmt(cy)}" rx="{fmt(abs(width) / 2)}" ry="{fmt(abs(height) / 2)}" '
        f"{fill_attrs(element)} {stroke_attrs(element)} {common_attrs(element)}/>"
    )


def render_diamond(element: dict) -> str:
    x, y = float(element["x"]), float(element["y"])
    width, height = float(element.get("width", 0)), float(element.get("height", 0))
    points = [(x + width / 2, y), (x + width, y + height / 2), (x + width / 2, y + height), (x, y + height / 2)]
    coords = " ".join(f"{fmt(px)},{fmt(py)}" for px, py in points)
    return f'<polygon points="{coords}" {fill_attrs(element)} {stroke_attrs(element)} {common_attrs(element)}/>'


def arrowhead(kind: str | None, tip: tuple[float, float], before: tuple[float, float], element: dict) -> str:
    """Draws one arrowhead pointing from `before` to `tip`."""
    if not kind:
        return ""
    direction = math.atan2(tip[1] - before[1], tip[0] - before[0])
    size = ARROWHEAD_SIZE + float(element.get("strokeWidth", 1)) * 2
    stroke = escape(color(element.get("strokeColor")))
    width = fmt(float(element.get("strokeWidth", 1)))
    if kind in ("dot", "circle", "circle_outline"):
        fill = "none" if kind == "circle_outline" else stroke
        return f'<circle cx="{fmt(tip[0])}" cy="{fmt(tip[1])}" r="{fmt(size / 3)}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'
    if kind == "bar":
        dx, dy = math.cos(direction + math.pi / 2) * size / 2, math.sin(direction + math.pi / 2) * size / 2
        return (
            f'<line x1="{fmt(tip[0] - dx)}" y1="{fmt(tip[1] - dy)}" x2="{fmt(tip[0] + dx)}" y2="{fmt(tip[1] + dy)}" '
            f'stroke="{stroke}" stroke-width="{width}" stroke-linecap="round"/>'
        )
    left = (tip[0] - size * math.cos(direction - ARROWHEAD_ANGLE), tip[1] - size * math.sin(direction - ARROWHEAD_ANGLE))
    right = (tip[0] - size * math.cos(direction + ARROWHEAD_ANGLE), tip[1] - size * math.sin(direction + ARROWHEAD_ANGLE))
    if kind.startswith("triangle"):
        fill = "none" if kind == "triangle_outline" else stroke
        coords = " ".join(f"{fmt(px)},{fmt(py)}" for px, py in (tip, left, right))
        return f'<polygon points="{coords}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round"/>'
    coords = " ".join(f"{fmt(px)},{fmt(py)}" for px, py in (left, tip, right))
    return f'<polyline points="{coords}" fill="none" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def render_points(element: dict) -> str:
    """line, arrow, draw and freedraw: a polyline through the element's points."""
    x, y = float(element.get("x", 0)), float(element.get("y", 0))
    points = [(x + float(p[0]), y + float(p[1])) for p in element.get("points") or []]
    if len(points) < 2:
        return ""
    coords = " ".join(f"{fmt(px)},{fmt(py)}" for px, py in points)
    closed = math.dist(points[0], points[-1]) < 1 and len(points) > 2
    fill = fill_attrs(element) if closed else 'fill="none"'
    tag = "polygon" if closed else "polyline"
    parts = [f'<{tag} points="{coords}" {fill} {stroke_attrs(element)}/>']
    if element.get("type") == "arrow":
        parts.append(arrowhead(element.get("endArrowhead"), points[-1], points[-2], element))
        parts.append(arrowhead(element.get("startArrowhead"), points[0], points[1], element))
    body = "".join(p for p in parts if p)
    extra = common_attrs(element)
    return f"<g {extra}>{body}</g>" if extra else body


def render_text(element: dict) -> str:
    text = element.get("text") or element.get("originalText") or ""
    if not text.strip():
        return ""
    font_size = float(element.get("fontSize", 20))
    line_height = font_size * float(element.get("lineHeight") or DEFAULT_LINE_HEIGHT)
    align = element.get("textAlign", "left")
    x = float(element["x"])
    width = float(element.get("width", 0))
    anchor_x = {"left": x, "center": x + width / 2, "right": x + width}.get(align, x)
    family = FONT_FAMILIES.get(element.get("fontFamily"), FONT_FAMILIES[2])
    lines = "".join(
        f'<tspan x="{fmt(anchor_x)}" dy="{fmt(font_size if i == 0 else line_height)}">{escape(line) or " "}</tspan>'
        for i, line in enumerate(text.split("\n"))
    )
    return (
        f'<text x="{fmt(anchor_x)}" y="{fmt(float(element["y"]))}" font-size="{fmt(font_size)}" '
        f'font-family="{escape(family)}" fill="{escape(color(element.get("strokeColor")))}" '
        f'text-anchor="{TEXT_ANCHOR.get(align, "start")}" {common_attrs(element)}>{lines}</text>'
    )


RENDERERS = {
    "rectangle": render_rectangle,
    "ellipse": render_ellipse,
    "diamond": render_diamond,
    "line": render_points,
    "arrow": render_points,
    "draw": render_points,
    "freedraw": render_points,
    "text": render_text,
}


def convert_item(item: object, library: str, index: int) -> ConvertedItem | None:
    """One library item → one SVG document. Items with nothing drawable return None."""
    elements = [e for e in live_elements(item) if e.get("type") in RENDERERS]
    if not elements:
        return None
    box = union(element_box(e) for e in elements)
    stroke = max(float(e.get("strokeWidth", 1)) for e in elements)
    pad = PADDING + stroke + ARROWHEAD_SIZE
    view = Box(box.min_x - pad, box.min_y - pad, box.max_x + pad, box.max_y + pad)
    body = "".join(RENDERERS[e["type"]](e) for e in elements)
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{fmt(view.min_x)} {fmt(view.min_y)} '
        f'{fmt(view.width)} {fmt(view.height)}" width="{fmt(view.width)}" height="{fmt(view.height)}">'
        f"{body}</svg>"
    )
    return ConvertedItem(item_name(item, elements, library, index), svg, view.width, view.height)


def library_items(path: Path) -> list[object]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("type") != "excalidrawlib":
        raise ValueError(f"{path.name} is not an Excalidraw library")
    return data.get("libraryItems") or data.get("library") or []


def convert_library(path: Path, output: Path) -> list[dict]:
    """Writes <output>/<library>/<item>.svg and returns the index entries for this library."""
    library = path.stem
    target = output / library
    target.mkdir(parents=True, exist_ok=True)
    entries, used = [], set()
    for index, item in enumerate(library_items(path)):
        converted = convert_item(item, library, index)
        if converted is None:
            continue
        slug = slugify(converted.name)
        unique, n = slug, 2
        while unique in used:
            unique, n = f"{slug}-{n}", n + 1
        used.add(unique)
        file = target / f"{unique}.svg"
        data = converted.svg.encode("utf-8")
        file.write_bytes(data)
        entries.append(
            {
                "id": f"{library}/{unique}",
                "name": converted.name,
                "library": library,
                "file": file.relative_to(output).as_posix(),
                "width": round(converted.width),
                "height": round(converted.height),
                "bytes": len(data),
                "fitsIllustration": len(data) <= MAX_ILLUSTRATION_BYTES,
            }
        )
    return entries


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Convert Excalidraw libraries into SVG files for LousIA.")
    parser.add_argument("--input", type=Path, default=Path("assets"), help="folder with .excalidrawlib files")
    parser.add_argument("--output", type=Path, default=Path("assets/converted"), help="where SVGs and index.json go")
    parser.add_argument("--only", nargs="*", default=[], help="library names (file stem) to convert")
    parser.add_argument("--exclude", nargs="*", default=[], help="library names (file stem) to skip")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    files = sorted(args.input.glob("*.excalidrawlib"))
    if args.only:
        files = [f for f in files if f.stem in args.only]
    files = [f for f in files if f.stem not in args.exclude]
    if not files:
        print(f"No .excalidrawlib files to convert in {args.input}", file=sys.stderr)
        return 1
    args.output.mkdir(parents=True, exist_ok=True)
    index: list[dict] = []
    for path in files:
        try:
            entries = convert_library(path, args.output)
        except (ValueError, json.JSONDecodeError) as error:
            print(f"skipped {path.name}: {error}", file=sys.stderr)
            continue
        too_big = sum(not e["fitsIllustration"] for e in entries)
        note = f" ({too_big} above {MAX_ILLUSTRATION_BYTES // 1024} KB)" if too_big else ""
        print(f"{path.stem}: {len(entries)} items{note}")
        index.extend(entries)
    (args.output / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(index)} items -> {args.output / 'index.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
