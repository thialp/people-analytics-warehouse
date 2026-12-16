"""Builds the seats page: inlines engine.js, intake.js and the usher drawing into artifact/template.html and
writes artifact/index.html. Also copies the four sample CSVs beside it, since the page fetches them by
relative path and the artifact host serves them from the same folder.

    python seats/build_artifact.py           # write index.html and copy the four CSVs
    python seats/build_artifact.py --check   # exit 1 if index.html or a CSV copy is not the current build
"""
import filecmp
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ART = HERE / "artifact"
CSVS = [f"{n}_2026-06-30.csv" for n in ("seats", "people", "candidates", "fills")]
SCRIPTS = {"/*@ENGINE@*/": HERE / "engine.js", "/*@INTAKE@*/": HERE / "intake.js"}
USHER = "<!--@WHY_FIGURE@-->"


def usher() -> str:
    # The SVG goes in inline so it takes the page's light and dark colors; its size comes from CSS.
    return (ART / "img" / "usher.svg").read_text(encoding="utf-8").strip()


def render() -> str:
    html = (ART / "template.html").read_text(encoding="utf-8")
    for marker, path in SCRIPTS.items():
        code = path.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"{path.name} contains </script and cannot be inlined")
        if html.count(marker) != 1:
            raise SystemExit(f"template.html must hold {marker} exactly once")
        html = html.replace(marker, code.rstrip("\n"))
    if html.count(USHER) != 1:
        raise SystemExit(f"template.html must hold {USHER} exactly once")
    return html.replace(USHER, usher())


def main() -> int:
    html = render()
    out = ART / "index.html"
    if "--check" in sys.argv[1:]:
        stale = []
        if not out.exists() or out.read_text(encoding="utf-8") != html:
            stale.append("artifact/index.html")
        for name in CSVS:
            copy = ART / name
            if not copy.exists() or not filecmp.cmp(HERE / name, copy, shallow=False):
                stale.append(f"artifact/{name}")
        if stale:
            print(f"seats: {', '.join(stale)} not the current build: run python seats/build_artifact.py", file=sys.stderr)
            return 1
        return 0
    out.write_text(html, encoding="utf-8")
    for name in CSVS:
        shutil.copyfile(HERE / name, ART / name)
    print(f"wrote {out.relative_to(HERE.parent)} ({len(html):,} bytes) and copied {', '.join(CSVS)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
