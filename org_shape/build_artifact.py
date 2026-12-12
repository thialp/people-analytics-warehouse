"""Builds the org shape page: inlines engine.js and page_logic.js into artifact/template.html and writes
artifact/index.html. Also copies org_roster.csv beside it, since the page fetches its roster by relative path.

    python3 org_shape/build_artifact.py           # write index.html and copy the roster
    python3 org_shape/build_artifact.py --check   # exit 1 if index.html is not the current build
"""
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ART = HERE / "artifact"
MARKERS = {"/*@ENGINE@*/": HERE / "engine.js", "/*@PAGE_LOGIC@*/": HERE / "page_logic.js"}


def render() -> str:
    html = (ART / "template.html").read_text(encoding="utf-8")
    for marker, path in MARKERS.items():
        code = path.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"{path.name} contains </script and cannot be inlined")
        if html.count(marker) != 1:
            raise SystemExit(f"template.html must hold {marker} exactly once")
        html = html.replace(marker, code.rstrip("\n"))
    return html


def main() -> int:
    html = render()
    out = ART / "index.html"
    if "--check" in sys.argv[1:]:
        if not out.exists() or out.read_text(encoding="utf-8") != html:
            print("org_shape/artifact/index.html is stale: run python3 org_shape/build_artifact.py", file=sys.stderr)
            return 1
        return 0
    out.write_text(html, encoding="utf-8")
    shutil.copyfile(HERE / "org_roster.csv", ART / "org_roster.csv")
    print(f"wrote {out.relative_to(HERE.parent)} ({len(html):,} bytes) and copied org_roster.csv")
    return 0


if __name__ == "__main__":
    sys.exit(main())
