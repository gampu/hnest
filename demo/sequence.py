"""Render the combined preview with python3 demo/sequence.py <capture-directory>."""
from identity import identity
from voting import voting
from reply import reply
from edit import edit
from deletion import deletion
from finish import finish
from opening import (answer, Image, ImageDraw, folder, json, blank, ink, orange, pointer, stamp,
                     caption, ease, movement, after, idle, dimmed, transparent, render,
                     frame as opening, closing)


points = json.loads((folder / "folds.json").read_text())
shots = {name: Image.open(folder / (name + ".png")).convert("RGB") for name in (
    "inner-hover", "inner-fold", "outer-hover", "outer-fold", "outer-open",
    "inner-still", "plus-hover", "inner-open")}
shots.update(idle=idle, after=after)
captions = [
    (12.45, 15.72, caption([("Click a line", ink), ("to fold", ink), ("a branch.", orange)], True)),
    (16.13, 18.98, caption([("Now fold", ink), ("the parent.", orange)], True)),
    (19.38, 22.62, caption([("Reopen it.", ink), ("The branch", ink), ("stays folded.", orange)], True)),
    (23.02, 25.45, caption([("Click + to", ink), ("bring back", ink), ("both replies.", orange)], True)),
]
# Times match the captured state changes. Hold each fold for a beat.
clicks = [(14.45, "line"), (17.65, "outer"), (20.45, "outer"), (24.05, "inner")]


def cursor(t):
    x, y = points["outer"]
    y += 10
    for start, duration, key, bend in [(12.45, 1.35, "line", 24), (16.02, 1.34, "outer", -26),
                                       (21.4, 1.04, "inner", 28)]:
        p = movement(t, start, start + duration)
        tx, ty = points[key]
        x += (tx - x)*p + bend*4*p*(1-p)
        y += (ty - y)*p
    # Move off the guide that rises under the pointer when the replies disappear.
    shift = ease(t, 14.45, 14.78) - ease(t, 16.02, 16.92)
    return x + 52*shift, y - 65*shift


def frame(t):
    if t < 12:
        return opening(t)
    if t >= 88.35:
        return finish(t)
    if t >= 76.24:
        return deletion(t)
    if t >= 65.17:
        return edit(t)
    if t >= 47:
        return reply(t)
    if t >= 35.45:
        return voting(t)
    if t >= 25.77:
        return identity(t, points["inner"], shots["inner-open"])
    x, y = cursor(t)
    if t < 12.45:
        image = Image.blend(dimmed, after, ease(t, 12, 12.45))
    else:
        if t < 14.45:
            state = "after" if x < 80 else "inner-hover" if y > 365 else "idle"
        elif t < 17.65:
            state = "outer-hover" if x < 80 else "inner-fold" if x < 128 and y >= 454 else "inner-still"
        elif t < 20.45:
            state = "outer-fold"
        elif t < 24.05:
            state = "outer-open" if x < 80 else "plus-hover" if y > 364 else "inner-still"
        else:
            state = "inner-open"
        image = shots[state].copy()

    if t < 12.45:
        fade = ease(t, 12.08, 12.45)
        stamp(image, answer, 1260, 341 - 24*fade, 1-fade)
    for start, end, layer in captions:
        show = ease(t, start, start+.4)
        hide = ease(t, end, end+.32)
        stamp(image, layer, 1260, 341 + 24*(1-show-hide), show-hide)
    for start, key in clicks:
        p = (t-start)/.43
        if 0 <= p <= 1:
            ring = transparent(120, 120)
            r = 12+39*(1-(1-p)**2)
            ImageDraw.Draw(ring).ellipse((60-r, 60-r, 60+r, 60+r), outline="#fa6900", width=4)
            cx, cy = points[key]
            stamp(image, ring, cx-60, cy-60, 1-p)
    for start, key in [(14.6, "count102"), (17.79, "count101"), (20.6, "count102")]:
        if start < t < start+1.55:
            left, top, w, h = points[key]
            badge = transparent(round(w)+20, round(h)+20)
            ImageDraw.Draw(badge).rounded_rectangle((4, 4, w+16, h+16), 15, outline="#e45c00", width=3)
            opacity = ease(t, start, start+.23)-ease(t, start+1, start+1.55)
            stamp(image, badge, left-10, top-10, opacity)
    stamp(image, pointer, x-3, y-3, 1)
    return image


if __name__ == "__main__":
    render(frame, 106, "hnest-demo.mp4", (89.3, 91.7, 94, 96.8, 99.5, 104))
