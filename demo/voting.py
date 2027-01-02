"""Close up on fernpath's action row and show HN's undo-before-switching rule."""
import json
from functools import lru_cache

from identity import data, time_view
from opening import (Image, ImageDraw, blank, caption, closing, ease, folder, ink,
                     movement, orange, pointer, stamp, transparent)

points = json.loads((folder / "votes.json").read_text())
blue = "#315eb5"
clicks = [(37.55, "up"), (40.25, "up"), (42.42, "down"), (45.44, "down")]
captions = [
    (36.02, 38.42, caption([("Upvote", orange), ("a comment.", ink)], True)),
    (38.78, 41.19, caption([("Click again", ink), ("to undo.", orange)], True)),
    (41.57, 44.05, caption([("Downvote", blue), ("when HN", ink), ("allows it.", ink)], True)),
    (44.42, 46.71, caption([("Click again", ink), ("to undo.", blue)], True)),
]
zoom = 2.05
focus_y = points["up"][1] - 51


@lru_cache(None)
def source(name):
    return Image.open(folder / ("vote-" + name + ".png")).convert("RGB")


def crop(name, p):
    scale = 1 + (zoom-1)*p
    top = (focus_y*scale - 540 - (focus_y-540)*(1-p))/scale
    box = (0, 2*top, 3840/scale, 2*top+2160/scale)
    return source(name).resize(blank.size, Image.Resampling.BILINEAR, box=box)


# Keep surrounding comments for context and leave room for captions.
mask = Image.new("L", blank.size)
draw = ImageDraw.Draw(mask)
for y in range(1080):
    fade = 1-ease(y, 255, 375)+ease(y, 730, 900)
    draw.line((0, y, 1920, y), round(215*fade))
for x in range(1100, 1251):
    draw.line((x, 0, x, 1080), round(215+40*ease(x, 1100, 1250)))
draw.rectangle((1250, 0, 1920, 1080), 255)


@lru_cache(None)
def closeup(name):
    return Image.composite(blank, crop(name, 1), mask)


def voting(t):
    p = ease(t, 35.52, 36.75)
    x0, y0, w, h = data["age"]
    x, y = x0+w/2, y0+h*.72
    for start, duration, key in [(35.57, 1.74, "up"), (41.27, .86, "down")]:
        dx, dy = points[key]
        f = movement(t, start, start+duration)
        x += (dx*zoom+13-x)*f + 42*f*(1-f)
        y += (540+(dy-focus_y)*zoom+16-y)*f + 65*f*(1-f)

    up = 37.55 <= t < 40.25
    down = 42.42 <= t < 45.44
    name = "idle"
    for key, (cx, cy) in points.items():
        if abs(x-cx*zoom) < 26*zoom and abs(y-540-(cy-focus_y)*zoom) < 26*zoom:
            name = key + "-hover"
    if up or down:
        name = "up" if up else "down"
    if p < 1:
        image = crop("idle", p)
        image = Image.blend(image, Image.composite(blank, image, mask), p)
        if t < 35.7:
            image = Image.blend(time_view, image, ease(t, 35.45, 35.7))
    else:
        image = closeup(name).copy()
    for start, stop, layer in captions:
        enter, leave = ease(t, start, start+.38), ease(t, stop, stop+.32)
        y0 = 341 if start == 41.57 else 385
        stamp(image, layer, 1260, y0 + 22*(1-enter-leave), enter-leave)
    for start, key in clicks:
        r = (t-start)/.46
        if 0 <= r <= 1:
            cx, cy = points[key]
            ring = transparent(184, 184)
            radius = 36+51*(1-(1-r)**2)
            ImageDraw.Draw(ring).ellipse((92-radius, 92-radius, 92+radius, 92+radius),
                                        outline=orange if key == "up" else blue, width=5)
            stamp(image, ring, cx*zoom-92, 540+(cy-focus_y)*zoom-92, 1-r)
    stamp(image, pointer, x-3, y-3, 1-ease(t, 46.65, 47))
    return Image.blend(image, blank, ease(t, 46.55, 47)) if t > 46.55 else image
