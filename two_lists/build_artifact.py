"""Builds the two lists page: inlines engine.js, decisions.js and the climb illustration into
artifact/template.html and writes artifact/index.html. Also copies the two sample CSVs beside it, since the
page fetches them by relative path.

    python3 two_lists/build_artifact.py           # write index.html and copy the two CSVs
    python3 two_lists/build_artifact.py --check   # exit 1 if index.html is not the current build
"""
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ART = HERE / "artifact"
CSVS = ["bridgeway_2026-06-30.csv", "keystone_2026-06-30.csv"]
MARKERS = {"/*@ENGINE@*/": HERE / "engine.js", "/*@DECISIONS@*/": HERE / "decisions.js"}


def climb() -> str:
    # The SVG goes in inline so it takes the page's light and dark colours; its own size comes from CSS.
    svg = (ART / "img" / "climb.svg").read_text(encoding="utf-8").strip()
    return re.sub(r'\s(width|height)="\d+"', "", svg, count=2)


def render() -> str:
    html = (ART / "template.html").read_text(encoding="utf-8")
    for marker, path in MARKERS.items():
        code = path.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"{path.name} contains </script and cannot be inlined")
        if html.count(marker) != 1:
            raise SystemExit(f"template.html must hold {marker} exactly once")
        html = html.replace(marker, code.rstrip("\n"))
    as_of = json.loads((HERE / "flag_map.json").read_text(encoding="utf-8"))["as_of"]
    for marker, value in {"@SAMPLE_AS_OF@": as_of, "<!--@CLIMB@-->": climb()}.items():
        if html.count(marker) != 1:
            raise SystemExit(f"template.html must hold {marker} exactly once")
        html = html.replace(marker, value)
    return html


def main() -> int:
    html = render()
    out = ART / "index.html"
    if "--check" in sys.argv[1:]:
        if not out.exists() or out.read_text(encoding="utf-8") != html:
            print("two_lists/artifact/index.html is stale: run python3 two_lists/build_artifact.py", file=sys.stderr)
            return 1
        return 0
    out.write_text(html, encoding="utf-8")
    for name in CSVS:
        shutil.copyfile(HERE / name, ART / name)
    print(f"wrote {out.relative_to(HERE.parent)} ({len(html):,} bytes) and copied {', '.join(CSVS)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
