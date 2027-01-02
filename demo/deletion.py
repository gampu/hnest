"""Show both paths through HNest's inline delete confirmation."""
import json
from functools import lru_cache
from edit import cursor as edit_cursor
from opening import (Image, ImageDraw, blank, caption, closing, ease, folder, ink,
                     movement, orange, pointer, stamp, transparent)

coords = json.loads((folder / "delete.json").read_text())
clicks = [(77.75, "link"), (80.15, "cancel"), (82.57, "link"), (85.18, "remove")]
captions = [
    (76.28, 78.72, caption([("Delete this", ink), ("reply?", orange)], True)),
    (79.09, 81.54, caption([("Cancel to", ink), ("keep it.", orange)], True)),
    (81.92, 85.28, caption([("Confirm to", ink), ("delete it.", "#ab2c1e")], True)),
    (85.68, 88.06, caption([("Keep your", ink), ("place.", orange)], True)),
]


@lru_cache(None)
def background(name):
    image = blank.copy()
    with Image.open(folder / name) as shot:
        image.paste(shot, (0, 0))
    bottom = 710 if name in ("delete-prompt.png", "delete-cancel.png", "delete-remove.png") else 608
    if name == "delete-done.png":
        bottom = 420
    for a, b in [(0, 220), (bottom, 1080)]:
        region = (0, a, 1200, b)
        image.paste(Image.blend(image.crop(region), blank.crop(region), .68), region)
    return image


def deletion(t):
    x, y = edit_cursor(76.24)
    for start, length, key, bend in [
        (76.32, 1.39, "link", 55), (78.67, 1.30, "cancel", -34),
        (81.07, 1.37, "link", -33), (83.34, 1.65, "remove", -44),
    ]:
        dx, dy = coords[key]
        f = movement(t, start, start+length)
        x += (dx-x)*f
        y += (dy-y)*f + 4*bend*f*(1-f)

    if t < 77.75 or 80.15 <= t < 82.57:
        name = "edit-saved.png" if t < 77.75 else "delete-kept.png"
        if abs(x-coords["link"][0]) < 47:
            name = "delete-link.png"
    elif t < 85.18:
        name = "delete-prompt.png"
        for key, radius in [("cancel", 59), ("remove", 115)]:
            dx, dy = coords[key]
            if abs(x-dx) < radius and abs(y-dy) < 26:
                name = "delete-" + key + ".png"
    else:
        name = "delete-done.png"
    image = background(name).copy()
    for start, end, layer in captions:
        show = ease(t, start, start+.38)
        hide = ease(t, end, end+.31)
        stamp(image, layer, 1260, 385+22*(1-show-hide), show-hide)
    for start, key in clicks:
        f = (t-start)/.42
        if 0 <= f <= 1:
            cx, cy = coords[key]
            ring = transparent(130, 130)
            r = 12 + 46*(1-(1-f)**2)
            ImageDraw.Draw(ring).ellipse((65-r, 65-r, 65+r, 65+r), outline="#f15a0a", width=4)
            stamp(image, ring, cx-65, cy-65, 1-f)
    stamp(image, pointer, x-3, y-3, 1-ease(t, 87.79, 88.23))
    return Image.blend(image, blank, ease(t, 87.99, 88.35)) if t > 87.99 else image
