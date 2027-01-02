"""Render the opening with Pillow and FFmpeg after running demo/preview.mjs."""
import json
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

folder = Path(sys.argv[1])
width, height, fps = 1920, 1080, 60
paper, ink, orange = "#f6f6ef", "#242520", "#c34600"
blank = Image.new("RGB", (width, height), paper)
before, idle, after = [Image.open(folder / f"{name}.png").convert("RGB")
                       for name in ("before", "idle", "after")]
first, last = [json.loads((folder / f"{name}.json").read_text()) for name in ("before", "after")]
logo = Image.open("icons/hnest-128.png").convert("RGBA")


def ease(t, start, end):
    x = min(1, max(0, (t-start)/(end-start)))
    return x*x*(3-2*x)


@lru_cache(None)
def font(size, weight="Heavy"):
    return ImageFont.truetype(f"/usr/share/fonts/truetype/lato/Lato-{weight}.ttf", size)


def stamp(image, layer, x, y, opacity=1):
    if opacity <= 0:
        return
    alpha = layer.getchannel("A")
    if opacity < 1:
        alpha = alpha.point(lambda p: round(p*opacity))
    image.paste(layer, (round(x), round(y)), alpha)


def transparent(w, h):
    return Image.new("RGBA", (w, h))


def caption(lines, branded=False):
    layer = transparent(660, 450)
    draw = ImageDraw.Draw(layer)
    if branded:
        stamp(layer, logo.resize((53, 53)), 0, 0)
        draw.text((69, 26), "HNest", fill=ink, font=font(38), anchor="lm")
    else:
        draw.rounded_rectangle((2, 39, 80, 46), 3, "#f15a0a")
    for i, (text, color) in enumerate(lines):
        draw.text((0, 93 + i*88), text, fill=color, font=font(80), anchor="lt")
    return layer


question = caption([("Who is", ink), ("pinecone", orange), ("replying to?", ink)])
hint = caption([("Hover over", ink), ("the line.", orange)], True)
answer = caption([("pinecone", ink), ("is replying to", ink), ("mapfold.", orange)], True)
pointer = transparent(176, 220)
ImageDraw.Draw(pointer).polygon([(12, 12), (12, 186), (56, 147), (86, 211),
                                (119, 195), (90, 134), (151, 134), (12, 12)],
                               fill=ink, outline="white", width=10)
pointer = pointer.resize((44, 55), Image.Resampling.LANCZOS)
# De-emphasize intervening comments without covering the highlighted guide.
shade = Image.new("L", (width, height))
for y in range(300, 920):
    value = round(130 * ease(y, 300, 370) * (1-ease(y, 840, 920)))
    ImageDraw.Draw(shade).line((120, y, 1190, y), value)
dimmed = Image.composite(blank, after, shade)

word = transparent(540, 152)
stamp(word, logo, 6, 10)
ImageDraw.Draw(word).text((164, 69), "HNest", fill=ink, font=font(124, "Black"), anchor="lm")
tagline = transparent(900, 110)
ImageDraw.Draw(tagline).text((450, 50), "Follow the conversation.", fill=ink, font=font(58, "Regular"), anchor="mm")


def movement(t, start, end, speed=1.25):
    return ease(t, start, start + (end-start)/speed)


def frame(t):
    gx, top, bottom = last["guide"]
    slide = ease(t, 4.15, 5.45)
    approach = movement(t, 6.65, 7.72)
    trace = movement(t, 7.92, 10.62)
    x = first["reply"][0] + 25 + 285*(1-movement(t, .25, 2.2))
    y = first["reply"][1] - 42 - 200*(1-movement(t, .25, 2.2))
    x += (last["reply"][0]-first["reply"][0])*slide
    y += (last["reply"][1]-first["reply"][1])*slide
    x += (gx-x)*approach
    y += (bottom-12-y)*approach - 53*approach*(1-approach)
    y += (top-12-y)*trace
    hovered = x <= gx+15 and t > 7
    if t >= 12.58:
        image = blank.copy()
    elif hovered:
        image = Image.blend(after, dimmed, ease(t, 7.54, 8.24))
    elif slide == 1:
        image = idle.copy()
    else:
        image = before.copy()
        if slide > 0:
            edge = round(slide*width)
            image.paste(idle.crop((0, 0, edge, height)), (0, 0))
            ImageDraw.Draw(image).line((edge, 0, edge, height), "#ff6600", 4)
    if t < 12.58:
        for layer, start, stop, y0 in [(question, 0, 3.84, 341), (hint, 4.82, 8.35, 385),
                                       (answer, 9.05, 12.08, 341)]:
            enter = ease(t, start, start+.53)
            leave = ease(t, stop, stop+.37)
            stamp(image, layer, 1260, y0 + 24*(1-enter-leave), enter*(1-leave))
        line = ease(t, 1.51, 2.07) - ease(t, 3.72, 4.1)
        if line > 0:
            ImageDraw.Draw(image).rounded_rectangle((160, 941, 160+86*line, 944), 2, orange)
        stamp(image, pointer, x-3, y-3, ease(t, .15, .65)-ease(t, 12.04, 12.43))
    return closing(image, t-12)


def closing(image, t):
    if t > 0:
        image = Image.blend(image, blank, ease(t, 0, .58))
    if t > .29:
        appear = ease(t, .29, .99)
        stamp(image, word, 690, 402+30*(1-appear), appear)
        follow = ease(t, .68, 1.31)
        stamp(image, tagline, 510, 558+18*(1-follow), follow)
    return image


def render(frame, duration, filename, samples):
    if "--proof" in sys.argv:
        for t in samples:
            frame(t).resize((768, 432)).save(folder / f"proof-{t}.png")
    else:
        command = ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                   "-s", "1920x1080", "-r", str(fps), "-i", "-", "-an", "-c:v", "libx264",
                   "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p", "-movflags",
                   "+faststart", str(folder / filename)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
            for index in range(round(duration*fps)):
                process.stdin.write(frame(index/fps).tobytes())
        sys.exit(process.returncode)


if __name__ == "__main__":
    render(frame, 15, "hnest-opening-faster.mp4", (3, 6, 10.9, 14))
