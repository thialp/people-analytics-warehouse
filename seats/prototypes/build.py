"""Builds the seat page prototypes: inlines seats/engine.js into each prototype's template.html at
/*@ENGINE@*/ and writes index.html, then copies the four sample CSVs and the twin snapshot beside it,
since the page fetches them by relative path (as the artifact host serves them). A template that holds
<!--@WHY_FIGURE@--> gets why_drawings/option_1.svg inlined there; the marker is optional.

    python seats/prototypes/build.py            # every prototype folder with a template.html
    python seats/prototypes/build.py theater    # one folder
"""
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEATS = HERE.parent
WHY_MARK = "<!--@WHY_FIGURE@-->"  # optional: the chosen "Why I built this" drawing
CSVS = [f"{n}_2026-06-30.csv" for n in ("seats", "people", "candidates", "fills")]


def build(folder: Path) -> None:
    html = (folder / "template.html").read_text(encoding="utf-8")
    engine = (SEATS / "engine.js").read_text(encoding="utf-8")
    if html.count("/*@ENGINE@*/") != 1:
        raise SystemExit(f"{folder.name}/template.html must hold /*@ENGINE@*/ exactly once")
    html = html.replace("/*@ENGINE@*/", engine.rstrip("\n"))
    if WHY_MARK in html:
        html = html.replace(WHY_MARK, (HERE / "why_drawings" / "option_1.svg").read_text(encoding="utf-8").strip())
    (folder / "index.html").write_text(html, encoding="utf-8")
    for name in CSVS:
        shutil.copyfile(SEATS / name, folder / name)
    (folder / "img").mkdir(exist_ok=True)
    shutil.copyfile(HERE / "shared" / "seats_dashboard.webp", folder / "img" / "seats_dashboard.webp")
    print(f"built {folder.relative_to(SEATS.parent)}/index.html")


def main() -> None:
    names = sys.argv[1:]
    folders = [HERE / n for n in names] if names else sorted(p.parent for p in HERE.glob("*/template.html"))
    for f in folders:
        build(f)


if __name__ == "__main__":
    main()
