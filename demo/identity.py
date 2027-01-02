"""Show the two author badges and the timestamp without navigating away."""
import json

from opening import (Image, ImageDraw, blank, caption, closing, ease, folder, font,
                     idle, ink, movement, orange, pointer, stamp, transparent)

data = json.loads((folder / "identity.json").read_text())
timestamp = Image.open(folder / "timestamp.png").convert("RGB")
colors = {"op": ("#ffdfbf", "#923900"), "you": ("#dfeafa", "#284e80")}


def badge_caption(key, label, lines):
    layer = caption([("", ink), *[(line, ink) for line in lines]], True)
    bg, fg = colors[key]
    draw = ImageDraw.Draw(layer)
    face = font(63, "Black")
    width = round(face.getlength(label)) + 48
    draw.rounded_rectangle((0, 79, width, 160), radius=18, fill=bg)
    draw.text((width/2, 117), label, font=face, fill=fg, anchor="mm")
    return layer


captions = [
    (25.81, 28.45, badge_caption("op", "OP", ["The story", "submitter"])),
    (28.82, 31.27, badge_caption("you", "You", ["Your own", "comments"])),
    (31.62, 35.15, caption([("Hover for", ink), ("the exact", ink), ("time.", orange)], True)),
]

# Chrome's native tooltip lives outside a tab screenshot. Use the actual link title.
tooltip = transparent(306, 86)
draw = ImageDraw.Draw(tooltip)
draw.rounded_rectangle((2, 2, 302, 82), radius=10, fill="#30302f")
draw.multiline_text((20, 12), data["title"], fill="white", font=font(24, "Regular"), spacing=7)

# Leave the first reply at full contrast while drawing attention to its header.
mask = Image.new("L", idle.size, 0)
draw = ImageDraw.Draw(mask)
for y in range(idle.height):
    strength = ease(y, 145, 187) - ease(y, 280, 355) + ease(y, 510, 555)
    draw.line((0, y, 1210, y), round(116*strength))
muted = Image.composite(blank, idle, mask)
time_view = Image.composite(blank, timestamp, mask)


def identity(t, start, initial):
    x, y = start
    for key, when, length in [("op", 25.78, .97), ("you", 28.71, .67), ("age", 31.55, .96)]:
        left, top, w, h = data[key]
        p = movement(t, when, when + length)
        x += (left+w/2-x)*p
        y += ((top+h*.72 if key == "age" else top-61)-y)*p - 64*p*(1-p)

    if t < 26.45:
        image = Image.blend(initial, muted, ease(t, 25.78, 26.45))
    else:
        image = (time_view if y >= data["age"][1] else muted).copy()
    for when, stop, layer in captions:
        enter = ease(t, when, when+.39)
        leave = ease(t, stop, stop+.32)
        stamp(image, layer, 1260, 341 + 22*(1-enter-leave), enter-leave)
    for key, when, stop in [("op", 26.34, 28.48), ("you", 29.04, 31.3)]:
        left, top, w, h = data[key]
        outline = transparent(round(w)+18, round(h)+18)
        ImageDraw.Draw(outline).rounded_rectangle((3, 3, w+15, h+15), radius=12,
                                                 outline=colors[key][1], width=3)
        stamp(image, outline, left-9, top-9, ease(t, when, when+.26)-ease(t, stop, stop+.25))
    stamp(image, tooltip, x+32, y-125, ease(t, 32.86, 33.02)-ease(t, 35.06, 35.36))
    stamp(image, pointer, x-3, y-3)
    return closing(image, t-35.45)
