"""Compose the actual form, draft, collapsed state and local POST result."""
import json
from functools import lru_cache
from opening import (Image, ImageDraw, blank, caption, closing, ease, folder, ink,
                     movement, orange, pointer, stamp, transparent)

coords = json.loads((folder / "reply.json").read_text())
captions = [
    (47.55, 52.35, caption([("Reply", orange), ("right under", ink), ("a comment.", ink)], True)),
    (52.98, 56.16, caption([("Fold the", ink), ("thread.", orange)], True)),
    (56.58, 58.59, caption([("Your draft", ink), ("is still here.", orange)], True)),
    (59.03, 61.30, caption([("Post your", ink), ("reply.", orange)], True)),
    (61.75, 64.85, caption([("Keep your", ink), ("place.", orange)], True)),
]
clicks = [(49.35, "link"), (54.67, "toggle"), (56.65, "toggle"), (60.78, "send")]
# Leave a short pause after "Yes!".
keystrokes = [49.97 + i*.063 + (.28 if i >= 4 else 0) for i in range(coords["length"])]


@lru_cache(5)
def shot(name):
    with Image.open(folder / f"reply-{name}.png") as image:
        return image.convert("RGB")


def cursor(t):
    x, y = 490, 595
    for start, length, key, arc in [(47.66, 1.47, "link", -39), (49.52, .8, "rest", -25),
                                    (53.08, 1.31, "toggle", -26), (58.78, 2.02, "send", 165),
                                    (61.04, 1.32, "away", -20)]:
        dx, dy = {"rest": (338, 361), "away": (923, 525)}.get(key, coords.get(key))
        f = movement(t, start, start+length)
        x += (dx-x)*f
        y += (dy-y)*f + arc*4*f*(1-f)
    return x, y


def reply(t):
    x, y = cursor(t)
    if t < 49.35:
        name = "link" if abs(y-coords["link"][1]) < 23 else "start"
    elif t < 54.67:
        name = "toggle" if x < 65 else sum(t >= key for key in keystrokes)
    elif t < 56.65:
        name = "folded"
    elif t < 60.78:
        name = "expanded" if x < 65 else "send" if x > 912 and y > 650 else "draft"
    else:
        name = "posted"

    image = blank.copy()
    image.paste(shot(name), (0, 0))
    # Keep the preceding and following threads legible but in the background.
    bottom = (415 if t < 49.35 else 745 if t < 54.67 else 293 if t < 56.65
              else 745 if t < 60.78 else coords["bounds"][1])
    for a, b in [(0, 220), (bottom, 1080)]:
        region = (0, a, 1200, b)
        image.paste(Image.blend(image.crop(region), blank.crop(region), .68), region)
    for start, stop, layer in captions:
        show = ease(t, start, start+.38)
        hide = ease(t, stop, stop+.31)
        y0 = 341 if start == 47.55 else 385
        stamp(image, layer, 1260, y0+22*(1-show-hide), show-hide)
    for start, key in clicks:
        f = (t-start)/.42
        if 0 <= f <= 1:
            cx, cy = coords[key]
            ring = transparent(130, 130)
            r = 12 + 46*(1-(1-f)**2)
            ImageDraw.Draw(ring).ellipse((65-r, 65-r, 65+r, 65+r), outline="#f15a0a", width=4)
            stamp(image, ring, cx-65, cy-65, 1-f)
    stamp(image, pointer, x-3, y-3, ease(t, 47.45, 47.76))
    if t < 47.58:
        image = Image.blend(blank, image, ease(t, 47, 47.58))
    return image
