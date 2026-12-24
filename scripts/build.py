#!/usr/bin/env python3
"""Build static HTML pages from templates with shared includes."""

from pathlib import Path
import re
import sys


ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "src" / "pages"
PARTIALS_DIR = ROOT / "partials"
INCLUDE_MARKER = "<!-- INCLUDE: head.html -->"
INCLUDE_LINE_RE = re.compile(r"(?m)^(?P<indent>[ \t]*)<!-- INCLUDE: head\.html -->[ \t]*$")


def render_page(source_path: Path, common_head: str) -> str:
    html = source_path.read_text(encoding="utf-8")
    match = INCLUDE_LINE_RE.search(html)
    if not match:
        raise ValueError(f"{source_path.relative_to(ROOT)} is missing {INCLUDE_MARKER}")

    indent = match.group("indent")
    indented_head = "\n".join(
        f"{indent}{line}" if line else ""
        for line in common_head.rstrip().splitlines()
    )
    return INCLUDE_LINE_RE.sub(indented_head, html, count=1)


def build() -> int:
    head_path = PARTIALS_DIR / "head.html"
    if not head_path.exists():
        print(f"Missing shared head partial: {head_path.relative_to(ROOT)}", file=sys.stderr)
        return 1

    if not SOURCE_DIR.exists():
        print(f"Missing source directory: {SOURCE_DIR.relative_to(ROOT)}", file=sys.stderr)
        return 1

    common_head = head_path.read_text(encoding="utf-8")
    pages = sorted(SOURCE_DIR.rglob("*.html"))
    if not pages:
        print(f"No HTML templates found in {SOURCE_DIR.relative_to(ROOT)}", file=sys.stderr)
        return 1

    for source_path in pages:
        relative_path = source_path.relative_to(SOURCE_DIR)
        output_path = ROOT / relative_path
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(render_page(source_path, common_head), encoding="utf-8")
        print(f"Built {relative_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(build())
