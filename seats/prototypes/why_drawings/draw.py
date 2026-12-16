"""Draws the three "Why I built this" options for the seats page and the preview page.

    python seats/prototypes/why_drawings/draw.py
    python seats/prototypes/why_drawings/shoot.py

Same hand as two_lists/artifact/img/climb.svg: 1.7 strokes on a ~240 unit canvas,
paper-filled characters with ink outlines, scenery as flat taupe fills, one amber accent.
Colours come from the page's CSS variables, so one SVG works in light and dark mode.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]

INK = "var(--ink,#4B3F36)"
PAPER = "var(--paper,#F8F5EF)"
SCENE = "var(--scene,var(--support,#B8AA99))"
LAMP = "var(--lamp,#F4B860)"


def style(p):
    return f"""<style>
.{p} .s-ink{{stroke:{INK};fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}}
.{p} .s-arm{{stroke:{INK};fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}}
.{p} .s-body{{fill:{PAPER};stroke:{INK};stroke-width:1.7;stroke-linejoin:round}}
.{p} .s-hand{{fill:{PAPER};stroke:{INK};stroke-width:1.2}}
.{p} .s-lab{{fill:{INK};font:700 6.4px/1 "Instrument Sans",Figtree,system-ui,sans-serif;text-anchor:middle;letter-spacing:-.1px}}
.{p} .s-face{{fill:{INK}}}
.{p} .s-seat{{fill:{SCENE}}}
.{p} .s-seat2{{fill:{SCENE};opacity:.45}}
.{p} .s-floor{{fill:{SCENE};opacity:.28}}
.{p} .s-gap{{stroke:{PAPER};fill:none;stroke-width:.9;opacity:.8;stroke-linecap:round}}
.{p} .s-trail{{stroke:{SCENE};fill:none;stroke-width:1.5;stroke-linecap:round;stroke-dasharray:.1 4.2}}
.{p} .s-acc{{fill:{LAMP};stroke:{INK};stroke-width:1.2;stroke-linejoin:round}}
.{p} .s-beam{{fill:{LAMP};opacity:.22}}
</style>"""


def defs(p):
    return (f'<defs><radialGradient id="{p}-glow"><stop offset="0" style="stop-color:{LAMP};stop-opacity:.6"/>'
            f'<stop offset=".45" style="stop-color:{LAMP};stop-opacity:.22"/>'
            f'<stop offset="1" style="stop-color:{LAMP};stop-opacity:0"/></radialGradient></defs>')


def f(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


# ---------------------------------------------------------------- faces and limbs
def face(cx, ey, wink=False):
    s = f'<circle class="s-face" cx="{f(cx-2.6)}" cy="{f(ey)}" r="1.05"/>'
    if wink:
        s += f'<path class="s-ink" style="stroke-width:1.1" d="M{f(cx+1.7)} {f(ey)} q.9 -.9 1.8 0"/>'
    else:
        s += f'<circle class="s-face" cx="{f(cx+2.6)}" cy="{f(ey)}" r="1.05"/>'
    s += f'<path class="s-ink" style="stroke-width:1.25" d="M{f(cx-2.3)} {f(ey+2)} q2.3 2.4 4.6 0"/>'
    return s


def legs(cx, y, mode="walk", flip=False):
    if mode == "stand":
        return f'<path class="s-ink" d="M{f(cx-3)} {f(y)} v5.5 M{f(cx+3)} {f(y)} v5.5"/>'
    if mode == "down":  # walking downhill to the right
        return f'<path class="s-ink" d="M{f(cx-3)} {f(y)} L{f(cx-5)} {f(y+4.5)} M{f(cx+3)} {f(y)} L{f(cx+4.5)} {f(y+6.5)}"/>'
    if flip:  # walking to the left
        return f'<path class="s-ink" d="M{f(cx+3)} {f(y)} L{f(cx+4.5)} {f(y+5.5)} M{f(cx-3)} {f(y)} L{f(cx-5)} {f(y+2.5)}"/>'
    return f'<path class="s-ink" d="M{f(cx-3)} {f(y)} L{f(cx-4.5)} {f(y+5.5)} M{f(cx+3)} {f(y)} L{f(cx+5)} {f(y+2.5)}"/>'


def arm(x1, y1, x2, y2, hand=True, q=None):
    d = f"M{f(x1)} {f(y1)} " + (f"Q{f(q[0])} {f(q[1])} " if q else "L") + f"{f(x2)} {f(y2)}"
    s = f'<path class="s-arm" d="{d}"/>'
    if hand:
        s += f'<circle class="s-hand" cx="{f(x2)}" cy="{f(y2)}" r="2"/>'
    return s


# ---------------------------------------------------------------- the five tools (climb.svg shapes)
GEAR = [(70.0, 37.2), (66.9, 39.8), (66.6, 43.9), (62.6, 44.2), (60.0, 47.3), (56.5, 45.2), (52.6, 46.2),
        (51.0, 42.4), (47.3, 40.9), (48.2, 37.0), (46.0, 33.6), (49.1, 30.9), (49.4, 26.9), (53.4, 26.6),
        (56.0, 23.4), (59.5, 25.6), (63.4, 24.5), (65.0, 28.3), (68.7, 29.8), (67.8, 33.7)]


def tool(kind, cx, top, lab=True, wink=False):
    """Body only, top = visual top. Returns (svg, bottom)."""
    if kind == "sheet":
        s = (f'<rect class="s-body" x="{f(cx-9.5)}" y="{f(top)}" width="19" height="23" rx="3"/>'
             f'<path class="s-ink" style="stroke-width:1;opacity:.5" d="M{f(cx-9.5)} {f(top+4.2)} h19 M{f(cx-5)} {f(top)} v23"/>'
             + face(cx, top + 9.5, wink) + (f'<text class="s-lab" x="{f(cx)}" y="{f(top+20.2)}">fx</text>' if lab else ""))
        return s, top + 23
    if kind == "gear":
        pts = " ".join(f"{f(x-58+cx)},{f(y-23.4+top)}" for x, y in GEAR)
        s = (f'<polygon class="s-body" points="{pts}"/>' + face(cx - 0.0, top + 8.4, wink)
             + (f'<text class="s-lab" style="font-size:5.4px" x="{f(cx)}" y="{f(top+18.6)}">VBA</text>' if lab else ""))
        return s, top + 22.5
    if kind == "db":
        y = top + 3.2
        s = (f'<path class="s-body" d="M{f(cx-9.5)} {f(y)} v16.6 a9.5 3.2 0 0 0 19 0 v-16.6 a9.5 3.2 0 0 0 -19 0 a9.5 3.2 0 0 0 19 0"/>'
             + face(cx, y + 6.8, wink) + (f'<text class="s-lab" x="{f(cx)}" y="{f(y+17)}">SQL</text>' if lab else ""))
        return s, y + 19.8
    if kind == "py":
        s = (f'<path class="s-body" d="M{f(cx-9.5)} {f(top)} h14 l5 5 v18 h-19 z"/>'
             f'<path class="s-ink" style="stroke-width:1.1" d="M{f(cx+4.5)} {f(top)} v5 h5"/>'
             + face(cx, top + 8.5, wink) + (f'<text class="s-lab" x="{f(cx)}" y="{f(top+20.2)}">py</text>' if lab else ""))
        return s, top + 23
    if kind == "ai":
        b = top + 5.6
        s = (f'<path class="s-ink" d="M{f(cx)} {f(b)} v-3.5"/><circle class="s-acc" cx="{f(cx)}" cy="{f(b-4.6)}" r="2"/>'
             f'<rect class="s-body" x="{f(cx-9.5)}" y="{f(b)}" width="19" height="22" rx="7"/>'
             + face(cx, b + 7.5, wink) + (f'<text class="s-lab" x="{f(cx)}" y="{f(b+19.2)}">AI</text>' if lab else ""))
        return s, b + 22
    if kind == "person":  # a person: no label, a plain rounded pill
        s = f'<rect class="s-body" x="{f(cx-8.5)}" y="{f(top)}" width="17" height="21" rx="8.5"/>' + face(cx, top + 8.6, wink)
        return s, top + 21
    if kind == "ledger":  # Finance: a bound ledger book
        s = (f'<rect class="s-body" x="{f(cx-10)}" y="{f(top)}" width="20" height="24" rx="2.4"/>'
             f'<path class="s-ink" style="stroke-width:1.1" d="M{f(cx-6.2)} {f(top)} v24"/>'
             f'<path class="s-ink" style="stroke-width:1;opacity:.5" d="M{f(cx-3.4)} {f(top+16.2)} h10.4 M{f(cx-3.4)} {f(top+19.6)} h10.4"/>'
             + face(cx + 1.4, top + 8.6))
        return s, top + 24
    if kind == "clip":  # recruiting: a clipboard
        s = (f'<rect class="s-body" x="{f(cx-10)}" y="{f(top+1.5)}" width="20" height="23" rx="2.6"/>'
             f'<rect class="s-acc" x="{f(cx-4.5)}" y="{f(top-.6)}" width="9" height="4.4" rx="1.6"/>'
             f'<path class="s-ink" style="stroke-width:1;opacity:.5" d="M{f(cx-5.5)} {f(top+17)} l1.4 1.4 l2.4 -2.6 M{f(cx+.4)} {f(top+17.4)} h5.2 M{f(cx-5.5)} {f(top+21)} l1.4 1.4 l2.4 -2.6 M{f(cx+.4)} {f(top+21.4)} h5.2"/>'
             + face(cx, top + 9.6))
        return s, top + 24.5
    raise ValueError(kind)


def figure(kind, cx, top, leg="walk", flip=False, lab=True, wink=False):
    s, bot = tool(kind, cx, top, lab, wink)
    return legs(cx, bot - 1, leg, flip) + s, bot


# ---------------------------------------------------------------- seats, seen from the stage
def seat_back(cx, t):
    return f'<rect class="s-seat" x="{f(cx-13)}" y="{f(t)}" width="26" height="22" rx="6.5"/>'


def seat_front(cx, t):
    return (f'<rect class="s-seat" x="{f(cx-13.5)}" y="{f(t+17.5)}" width="27" height="6.5" rx="3.2"/>'
            f'<path class="s-gap" d="M{f(cx-9)} {f(t+17.5)} h18"/>'
            f'<rect class="s-seat" x="{f(cx-15.5)}" y="{f(t+13.5)}" width="3.8" height="11" rx="1.9"/>'
            f'<rect class="s-seat" x="{f(cx+11.7)}" y="{f(t+13.5)}" width="3.8" height="11" rx="1.9"/>')


def lamp(p, cx, cy, r=2.6, glow=14):
    return (f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(glow)}" fill="url(#{p}-glow)"/>'
            f'<circle class="s-acc" cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"/>')


def seat(p, cx, t, who=None, lit=False, wink=False):
    s = ""
    if lit:
        s += f'<circle cx="{f(cx)}" cy="{f(t+8)}" r="17" fill="url(#{p}-glow)"/>'
    s += seat_back(cx, t)
    if who:
        body, _ = tool(who, cx, t - 6 if who != "person" else t - 4, True, wink)
        s += body
    s += seat_front(cx, t)
    if lit:
        s += f'<circle class="s-acc" cx="{f(cx)}" cy="{f(t+8.5)}" r="2.7"/>'
    return s


def svg(p, vb, label, body):
    x, y, w, h = vb
    return (f'<svg xmlns="http://www.w3.org/2000/svg" class="{p}" viewBox="{f(x)} {f(y)} {f(w)} {f(h)}" '
            f'width="{f(w)}" height="{f(h)}" role="img" aria-label="{label}">' + style(p) + defs(p) + body + "</svg>")


# ---------------------------------------------------------------- option 1: the usher
def option_1():
    p = "wd1"
    b = ""
    # tiers: the back row stands higher than the front row
    b += '<rect class="s-floor" x="10" y="42" width="112" height="5" rx="2.5"/>'
    b += '<rect class="s-floor" x="4" y="74" width="124" height="5" rx="2.5"/>'
    # aisle runner climbing from the usher to the back row, with step lines
    b += '<path class="s-floor" d="M129 44 L145 44 L182 90 L155 90 Z"/>'
    steps = " ".join(f"M{f(131 + k*6.6)} {f(53 + k*9.2)} h{f(14.5 + k*2.1)}" for k in range(4))
    b += f'<path class="s-ink" style="stroke:{SCENE};stroke-width:1.1;opacity:.8" d="{steps}"/>'
    # flashlight beam from the usher's lamp to the lit seat
    b += '<path class="s-beam" d="M175.5 58.5 L101 14 L104 41 Z"/>'
    # back row: gear, py, the lit seat
    b += seat(p, 36, 18, "gear") + seat(p, 64, 18, "py") + seat(p, 106, 18, lit=True)
    # front row: people and SQL
    b += seat(p, 28, 50, "person") + seat(p, 56, 50, "db") + seat(p, 84, 50, "person", wink=True) + seat(p, 112, 50, "person")
    # py waves at the newcomer
    b += arm(73.5, 22, 80.5, 14.5)
    # the agent walking up the aisle with its rules file
    ai, bot = figure("ai", 157, 43.5, "walk", flip=True)
    b += ai
    b += arm(147.5, 57, 141, 50)
    b += ('<g transform="rotate(-12 136 45)"><rect class="s-acc" x="131" y="39" width="10" height="12" rx="1.2"/>'
          '<path class="s-ink" style="stroke-width:.9" d="M133.2 42.6h5.6M133.2 45.2h5.6M133.2 47.8h3.4"/></g>')
    # the spreadsheet usher with a flashlight
    us, _ = figure("sheet", 198, 60, "stand")
    b += us
    b += ('<g transform="rotate(-33 182 63)"><rect class="s-body" x="178.5" y="60.6" width="10" height="5" rx="1.8"/>'
          '<path class="s-acc" d="M178.8 60.2 h-3 a1 1 0 0 0 -1 1 v4.6 a1 1 0 0 0 1 1 h3 z"/></g>')
    b += arm(188.5, 69, 185, 66.5, hand=False)
    b += arm(207.5, 70, 214, 75)
    return svg(p, (0, 4, 236, 88),
               "A small theater seen from the stage. A spreadsheet usher shines a flashlight on the one empty seat, "
               "where a lamp is on; an AI agent with its rules file walks up the aisle to it while a gear, a script "
               "page, a database and three people, already seated, smile and wave", b)


# ---------------------------------------------------------------- option 2: two counts, one row
def option_2():
    p = "wd2"
    b = ""
    b += '<rect class="s-floor" x="8" y="44" width="220" height="5" rx="2.5"/>'
    xs = [29, 59, 89, 118, 147, 177, 207]
    plan = ["person", "lit", "person", "dark", "person", "lit", "person"]
    for x, w in zip(xs, plan):
        if w == "lit":
            b += seat(p, x, 20, lit=True)
        elif w == "dark":
            b += seat(p, x, 20)
        else:
            b += seat(p, x, 20, w)
    # dotted trails: one walked in from each end of the row
    b += '<path class="s-trail" d="M14 56 H58 Q80 56 92 84"/>'
    b += '<path class="s-trail" d="M222 56 H178 Q156 56 144 84"/>'
    # Finance ledger from the left, recruiting clipboard from the right, shaking hands
    led, _ = figure("ledger", 105, 59, "stand")
    clp, _ = figure("clip", 131, 58.5, "stand")
    b += led + clp
    b += arm(115, 73, 118, 75.5, hand=False) + arm(121, 73, 118, 75.5)
    # tally cards held up: Finance counts three empty seats, recruiting counts two open jobs
    b += arm(95, 69, 88, 61)
    b += ('<g transform="rotate(-8 83 54)"><rect class="s-body" style="stroke-width:1.3" x="76" y="48" width="13" height="10" rx="1.6"/>'
          '<path class="s-ink" style="stroke-width:1.2" d="M79.4 50.6 v5.4 M82.4 50.6 v5.4 M85.4 50.6 v5.4"/></g>')
    b += arm(141, 69, 148, 61)
    b += ('<g transform="rotate(8 153 54)"><rect class="s-body" style="stroke-width:1.3" x="147" y="48" width="13" height="10" rx="1.6"/>'
          '<path class="s-ink" style="stroke-width:1.2" d="M151.5 50.6 v5.4 M155.5 50.6 v5.4"/></g>')
    return svg(p, (0, 4, 236, 88),
               "A row of seven seats with four people and three empty seats, two of them with a lamp on. "
               "A Finance ledger and a recruiting clipboard have counted the row from opposite ends and shake hands "
               "in the middle, smiling; the ledger's card shows three marks and the clipboard's shows two", b)


# ---------------------------------------------------------------- option 3: the queue
def option_3():
    p = "wd3"
    b = ""
    k = 0.27

    def ground(x):  # the aisle slopes down from the lobby door to the seat
        return 36 + (x - 10) * k

    # lobby doorway, warm light inside, door leaf swung open
    b += f'<path d="M7 36 V12 a8 8 0 0 1 16 0 V36 Z" style="fill:{LAMP};opacity:.5"/>'
    b += f'<path d="M4 36.5 V12 a11 11 0 0 1 22 0 V36.5" style="fill:none;stroke:{SCENE};stroke-width:3;stroke-linejoin:round"/>'
    b += '<path class="s-seat" d="M25.5 12.5 L33 15 V39 L25.5 37 Z"/>'
    # the aisle: a band of shallow steps down to the front
    pts, x, y = ["2,36"], 2.0, 36.0
    while x < 194:
        x2 = min(x + 11, 196)
        pts += [f"{f(x2)},{f(y)}"]
        y += 11 * k
        pts += [f"{f(x2)},{f(y)}"]
        x = x2
    pts += [f"{f(x)},{f(y+5)}", f"2,{f(36+5)}"]
    b += f'<polygon class="s-floor" style="opacity:.34" points="{" ".join(pts)}"/>'
    # the empty seat at the front, lamp on
    b += f'<circle cx="212" cy="66" r="27" fill="url(#{p}-glow)"/>'
    b += '<rect class="s-seat2" x="190" y="82" width="44" height="5" rx="2.5"/>'
    b += seat_back(212, 58) + seat_front(212, 58)
    b += '<circle class="s-acc" cx="212" cy="66.5" r="2.8"/>'
    # three candidates walking down, the first nearly there
    for cx in (180, 155, 130):
        body, _ = figure("person", cx, ground(cx) - 25.5, "down", wink=(cx == 155))
        b += body
    b += arm(188.5, ground(180) - 15, 194.5, ground(180) - 20.5)
    # two tools carry one more seat down the aisle, lifted between them
    c1, c2 = 56, 100
    g1, g2 = ground(c1), ground(c2)
    d1, _ = figure("db", c1, g1 - 26.5, "down")
    d2, _ = figure("py", c2, g2 - 27.5, "down")
    b += d1 + d2
    sx, sy = 78, 0
    b += f'<g transform="rotate(15 {f(sx)} {f(sy+10)})">' + seat_back(sx, sy) + seat_front(sx, sy) + '</g>'
    b += arm(c1 + 6.5, g1 - 23, sx - 16.2, sy + 20.5) + arm(c2 - 6.5, g2 - 25, sx + 9.6, sy + 27.5)
    return svg(p, (0, -5, 238, 100),
               "An aisle slopes down from a warmly lit lobby doorway to one empty seat with a lamp on. Three smiling "
               "candidates walk down toward it in a queue, and behind them a database and a script page carry one "
               "more seat between them", b)


# ---------------------------------------------------------------- preview page
CAPTIONS = {
    "climb": "For comparison: climb.svg from “Do your two lists agree?”, in this page's colours.",
    "option_1": "Option 1, The usher: the spreadsheet lights the way, and the newest tool finds the one empty seat with its lamp on.",
    "option_2": "Option 2, Two counts, one row: Finance counts three empty seats, recruiting counts two open jobs, and both shake hands.",
    "option_3": "Option 3, The queue: candidates walk down the aisle to the lit seat while two tools carry in one more.",
}

LIGHT = ("--field:#F1ECE4;--paper:#F8F5EF;--head:#3A2E26;--ink:#4B3F36;--soft:#76695E;--support:#B8AA99;"
         "--accent:#B57A22;--lamp:#F4B860;--line:rgba(58,46,38,.14)")
DARK = ("--field:#1C1815;--paper:#24201C;--head:#F1E7DA;--ink:#DACEC0;--soft:#ABA092;--support:#6E6157;"
        "--accent:#E8AE58;--lamp:#F4B860;--line:rgba(241,231,218,.12)")


def page(svgs):
    rows = ""
    for key, s in svgs.items():
        wrap = "climb" if key == "climb" else "why"
        tiles = ""
        for mode in ("light", "dark"):
            tiles += (f'<div class="tile {mode}"><span class="mode">{mode}</span>'
                      f'<figure class="fig"><span class="{wrap}">{s}</span></figure></div>')
        rows += f'<section class="row"><p class="cap">{CAPTIONS[key]}</p><div class="pair">{tiles}</div></section>'
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Why I built this: three drawings</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Instrument+Serif&family=Figtree:wght@800&display=swap">
<style>
body{{margin:0;background:#E7E1D8;font-family:"Instrument Sans",system-ui,sans-serif;color:#3A2E26}}
main{{max-width:1240px;margin:0 auto;padding:40px 32px 64px}}
h1{{font:400 40px/1.1 "Instrument Serif",Georgia,serif;margin:0 0 6px}}
.lede{{margin:0 0 28px;color:#76695E}}
.row{{margin:0 0 30px}}
.cap{{margin:0 0 10px;font-size:15px}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}
.tile{{position:relative;border-radius:14px;padding:34px 40px;display:flex;justify-content:center;background:var(--field)}}
.tile.light{{{LIGHT}}}
.tile.dark{{{DARK}}}
.mode{{position:absolute;top:10px;left:14px;font-size:12px;color:var(--soft)}}
.fig{{margin:0;width:min(470px,100%)}}
.fig svg{{display:block;width:100%;height:auto}}
.why{{--scene:var(--support);display:block}}
.climb{{--peri:var(--support);--accent:initial;--rope:#B5651D;display:block}}
</style></head><body><main>
<h1>Why I built this: three drawings</h1>
<p class="lede">Each drawing at 470px, on the page's paper (light) and charcoal (dark). One SVG per option, coloured by the page's CSS variables.</p>
{rows}
</main></body></html>
"""


def main():
    out = {"option_1": option_1(), "option_2": option_2(), "option_3": option_3()}
    for k, s in out.items():
        (HERE / f"{k}.svg").write_text(s + "\n")
    climb = (ROOT / "two_lists/artifact/img/climb.svg").read_text().strip()
    (HERE / "index.html").write_text(page({"climb": climb, **out}))
    print("wrote", ", ".join(out), "and index.html")


if __name__ == "__main__":
    main()
