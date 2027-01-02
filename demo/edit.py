"""Show an inline edit on the reply just submitted."""
import json
from functools import lru_cache

from opening import (Image, ImageDraw, blank, caption, closing, ease, folder, ink,
                     movement, orange, pointer, stamp, transparent)
from reply import cursor as reply_cursor

coords = json.loads((folder / "edit.json").read_text())
captions = [
    (65.25, 68.12, caption([("Edit your", ink), ("reply.", orange)], True)),
    (68.53, 71.48, caption([("Use *text*", ink), ("for italics.", orange)], True)),
    (71.91, 75.92, caption([("Save without", ink), ("leaving the", ink), ("discussion.", orange)], True)),
]
clicks = [(66.98, "link"), (73.12, "save")]


@lru_cache(4)
def background(name):
    image = blank.copy()
    image.paste(Image.open(folder / name), (0, 0))
    bottom = 608 if name in ("reply-posted.png", "edit-link.png", "edit-saved.png") else 939
    for a, b in [(0, 220), (bottom, 1080)]:
        region = (0, a, 1200, b)
        image.paste(Image.blend(image.crop(region), blank.crop(region), .68), region)
    return image


def cursor(t):
    x, y = reply_cursor(65.15)
    for start, length, (tx, ty), arc in [
        (65.19, 1.65, coords["link"], 72),
        (67.15, .94, (455, 565), 8),
        (71.45, 1.48, coords["save"], 103),
        (73.38, 1.32, (852, 564), 57),
    ]:
        f = movement(t, start, start+length)
        x += (tx-x)*f
        y += (ty-y)*f + arc*4*f*(1-f)
    return x, y


def edit(t):
    x, y = cursor(t)
    if t < 66.98:
        name = "edit-link.png" if x < 253 else "reply-posted.png"
    elif t < 73.12:
        count = max(0, min(coords["length"], int((t-68.72)*10)))
        name = "edit-save.png" if y > 834 else f"edit-{count}.png"
    else:
        name = "edit-saved.png"
    image = background(name).copy()
    for start, stop, layer in captions:
        show = ease(t, start, start+.38)
        hide = ease(t, stop, stop+.31)
        y0 = 341 if start > 71 else 385
        stamp(image, layer, 1260, y0+22*(1-show-hide), show-hide)
    for start, key in clicks:
        f = (t-start)/.42
        if 0 <= f <= 1:
            cx, cy = coords[key]
            ring = transparent(130, 130)
            r = 12 + 46*(1-(1-f)**2)
            ImageDraw.Draw(ring).ellipse((65-r, 65-r, 65+r, 65+r), outline="#f15a0a", width=4)
            stamp(image, ring, cx-65, cy-65, 1-f)
    left, bottom, width = coords["emphasis"]
    underline = ease(t, 73.49, 74.04) - ease(t, 75.42, 75.88)
    if underline:
        ImageDraw.Draw(image).rounded_rectangle(
            (left, bottom+6, left+width*underline, bottom+9), 2, orange)
    stamp(image, pointer, x-3, y-3, 1)
    return image
