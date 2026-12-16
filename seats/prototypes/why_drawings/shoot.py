"""Screenshots the preview page at 1440 wide into shots/ (git-ignored), plus a 2x crop per option."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SHOTS = HERE / "shots"


def main():
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        pg = br.new_page(viewport={"width": 1440, "height": 900})
        pg.goto((HERE / "index.html").as_uri())
        pg.wait_for_timeout(1200)
        pg.screenshot(path=str(SHOTS / "preview_1440.png"), full_page=True)
        pg2 = br.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        pg2.goto((HERE / "index.html").as_uri())
        pg2.wait_for_timeout(1200)
        for i, row in enumerate(pg2.query_selector_all(".row")):
            row.screenshot(path=str(SHOTS / f"row_{i}.png"))
        br.close()
    print("shots in", SHOTS)


if __name__ == "__main__":
    sys.exit(main())
