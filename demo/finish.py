"""End the walkthrough with a responsive window, keyboard controls, and project URL."""
from functools import lru_cache

from opening import (Image, ImageDraw, blank, caption, ease, folder, font, ink,
                     orange, stamp, tagline, transparent, word)


@lru_cache(4)
def window(name):
    with Image.open(folder / f"window-{name}.png") as shot:
        w, h = shot.size
        panel = transparent(w+20, h+88)
        d = ImageDraw.Draw(panel)
        d.rounded_rectangle((2, 6, w+17, h+86), 25, fill="#e3e2d9")
        d.rounded_rectangle((2, 2, w+17, h+80), 25, fill="#fffefa", outline="#cccbbf", width=2)
        for i, color in enumerate(["#ff6600", "#cecdc2", "#cecdc2"]):
            left = 28+i*26
            d.ellipse((left, 27, left+15, 42), fill=color)
        d.text((w/2+10, 34), "SAMPLE DISCUSSION", fill="#69685f", font=font(19), anchor="mm")
        d.text((w-17, 34), f"{w//2} px", fill=ink, font=font(21), anchor="rm")
        panel.paste(shot, (10, 65))
        return panel


resize = caption([("The guides", ink), ("adapt as", ink), ("you resize.", orange)], True)
keys = [
    (92.95, 93.92, 95.39, "Tab", "Focus", "the toggle.", "focus"),
    (95.72, 96.69, 98.12, "Enter", "Collapse", "the thread.", "fold"),
    (98.45, 99.42, 101.12, "Space", "Reopen", "the thread.", "open"),
]


@lru_cache(None)
def key_caption(key, action, subject, pressed):
    layer = caption([("", ink), (action, ink), (subject, ink)], True)
    d = ImageDraw.Draw(layer)
    width = round(font(55).getlength(key)) + 74
    offset = 7 if pressed else 0
    d.rounded_rectangle((1, 84, width, 168), 15, fill="#bcbbae")
    d.rounded_rectangle((1, 78+offset, width, 161+offset), 15,
                        fill="#ffdfbf" if pressed else "#fffefa",
                        outline=orange if pressed else "#96968a", width=3)
    d.text((width/2, 117+offset), key, fill=orange if pressed else ink, font=font(55), anchor="mm")
    return layer


address = transparent(900, 72)
ImageDraw.Draw(address).text((450, 35), "github.com/gampu/hnest", fill=orange,
                             font=font(44, "Bold"), anchor="mm")


def finish(t):
    image = blank.copy()
    if t < 101.65:
        index = min(48, max(0, round((t-89.69)*30)))
        name = index
        for start, press, stop, key, action, subject, state in keys:
            if t >= press:
                name = state
            show = ease(t, start, start+.33)
            hide = ease(t, stop, stop+.30)
            layer = key_caption(key, action, subject, press-.07 <= t < press+.16)
            stamp(image, layer, 1150, 341+22*(1-show-hide), show-hide)
        panel = window(name)
        stamp(image, panel, 618-panel.width/2, 40, ease(t, 88.35, 88.83)-ease(t, 101.12, 101.65))
        show, hide = ease(t, 88.55, 89), ease(t, 92.54, 92.88)
        stamp(image, resize, 1260, 341+22*(1-show-hide), show-hide)
    if t > 101.5:
        for layer, start, x, y in [(word, 101.5, 690, 341), (tagline, 101.89, 510, 495),
                                   (address, 102.3, 510, 661)]:
            appear = ease(t, start, start+.61)
            stamp(image, layer, x, y+23*(1-appear), appear)
    return image
