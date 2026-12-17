#!/usr/bin/env python3
"""
Draws all of RailShooter's art in code and packs it: src/animations/*.anim, src/images/*.png, src/appmeta/icon_*.png.

Animations are packed with the BUSY Bar firmware's own encoder (scripts/seq2anim.py of
https://github.com/busy-app/busybar-firmware, GPLv2, a tool and not part of this repository):

    FIRMWARE=../busybar-firmware python3 scripts/build-art.py [preview.png]

Sizes and durations come from src/lib/foes.json, which the game reads too. The packed files are committed, because the
catalog builds the app without running project scripts. Needs Pillow.
"""
import json
import math
import os
import sys
import tempfile
import types
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FIRMWARE = Path(os.environ.get("FIRMWARE", ROOT.parent / "busybar-firmware"))
FOES = json.loads((ROOT / "src/lib/foes.json").read_text())
FPS = 1000 // FOES["frameMs"]
HORIZON = 8
CLEAR = (0, 0, 0, 0)


def encoder():
    if not (FIRMWARE / "scripts/seq2anim.py").exists():
        raise SystemExit("Set FIRMWARE to a copy of busy-app/busybar-firmware.")
    try:
        import colorlog  # noqa: F401
    except ImportError:
        sys.modules["colorlog"] = types.SimpleNamespace(ColoredFormatter=None)
    sys.path.insert(0, str(FIRMWARE / "scripts"))
    from seq2anim import BSBAnimConverter

    return BSBAnimConverter


CONVERTER = encoder()


def pack(name, frames, sections, mode="argb8888"):
    target = ROOT / "src/animations" / f"{name}.anim"
    with tempfile.TemporaryDirectory() as tmp:
        for i, frame in enumerate(frames):
            frame.save(Path(tmp) / f"frame_{i}.png")
        meta = {"fps": FPS, "color_mode": mode, "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
        (Path(tmp) / "meta.json").write_text(json.dumps(meta))
        CONVERTER().convert_dir(Path(tmp), target)
    print(f"  {name}.anim: {len(frames)} frames, {len(sections)} sections, {target.stat().st_size} bytes")


def mix(a, b, t):
    return tuple(int(p + (q - p) * t) for p, q in zip(a, b))


# ---------------------------------------------------------------- world

SKY = [(40, 14, 62), (66, 20, 70), (100, 28, 70), (140, 38, 62), (184, 56, 46), (220, 84, 34), (246, 124, 36), (255, 164, 62)]
MESAS = [(8, 22, 5), (40, 12, 3), (66, 18, 4), (92, 9, 2), (140, 16, 4), (166, 26, 5), (200, 11, 3)]
WORLD_FRAMES = 40
# Cacti stand beside the track (side, distance along one loop) and drift outwards as the train passes them.
CACTI = [(-1.6, 0.1), (1.9, 0.35), (-2.6, 0.6), (2.4, 0.85)]
LOOP = 6.0


def cactus(im, x, feet, h):
    green, dark = (52, 132, 62), (30, 84, 48)
    for j in range(h):
        if 0 <= x < 216 and 0 <= feet - j < 16:
            im.putpixel((x, feet - j), green)
            if h >= 7 and x + 1 < 216:
                im.putpixel((x + 1, feet - j), dark)
    if h < 4:
        return
    arm = max(2, h // 4)
    for side, at in ((-1, h // 2), (1 + (h >= 7), h // 2 + 1)):
        for i in range(1, arm + 1):
            put(im, x + (i if side > 0 else -i) + (side > 1), feet - at, green)
        for j in range(1, arm + 1):
            put(im, x + (arm if side > 0 else -arm) + (side > 1), feet - at - j, green)


def put(im, x, y, c):
    if 0 <= x < im.width and 0 <= y < im.height:
        im.putpixel((x, y), c)


def world_frame(f):
    im = Image.new("RGB", (216, 16))
    d = ImageDraw.Draw(im)
    for y in range(HORIZON):
        d.line([(0, y), (215, y)], fill=SKY[y])
    for x in range(3, 216, 23):
        put(im, x, (x * 5) % 2, (190, 160, 200))
    d.ellipse([121, 1, 130, 10], fill=(255, 214, 96))
    d.ellipse([123, 2, 128, 8], fill=(255, 238, 160))
    for x, w, h in MESAS:
        d.polygon([(x, HORIZON), (x + 2, HORIZON - h), (x + w - 3, HORIZON - h), (x + w, HORIZON)], fill=(96, 30, 44))
        d.line([(x + 2, HORIZON - h), (x + w - 3, HORIZON - h)], fill=(168, 58, 48))
    phase = f / WORLD_FRAMES * 8  # eight stripe pairs pass per loop
    for y in range(HORIZON, 16):
        z = 7 / (y - HORIZON + 0.7)
        near = (y - HORIZON) / 7
        light = math.floor((z + phase) * 1.0) % 2
        a, b = ((168, 88, 38), (222, 138, 62)) if light else ((140, 68, 32), (182, 102, 44))
        d.line([(0, y), (215, y)], fill=mix(a, b, near))
        half = 0.6 + (y - HORIZON) * 1.75
        if math.floor((z + phase) * 2.0) % 2 == 0:
            d.line([(107 - half, y), (108 + half, y)], fill=(78, 42, 26))
        for s in (-1, 1):
            put(im, int(107.5 + s * half), y, (200, 208, 222))
    shown = []
    for side, at in CACTI:
        ahead = ((at - f / WORLD_FRAMES) % 1.0) * LOOP + 0.25
        for z in (ahead,):
            shown.append((z, side))
    for z, side in sorted(shown, reverse=True):
        angle = math.atan2(side, z)
        dist = math.hypot(side, z)
        x = round(108 + angle / (math.pi / 2) * 108)
        cactus(im, x, min(15, round(HORIZON + 11 / dist)), max(2, min(11, round(13 / dist))))
    return im


# ---------------------------------------------------------------- foes

COLORS = dict(
    k=(30, 18, 24), h=(96, 54, 28), s=(240, 184, 132), r=(230, 36, 36), g=(226, 232, 242), n=(44, 82, 170), b=(122, 64, 32),
    w=(255, 250, 230), y=(255, 226, 80), o=(255, 120, 20), d=(70, 36, 22), t=(206, 160, 96), l=(40, 56, 110), c=(236, 226, 206), e=(120, 100, 92),
)
BANDIT = [
    """
...kkkk...
...kkkk...
.kkkkkkkk.
...ssss...
...rrrr...
..nnrrnn.g
.nnnnnnngg
.nnnnnnnn.
.s.nnnn...
...yyyy...
...llll...
...l..l...
...l..kk..
..kk......
""",
    """
...kkkk...
...kkkk...
.kkkkkkkk.
...ssss...
...rrrr...
..nnrrnn..
.nnnnnnngg
.nnnnnnn.g
.s.nnnn...
...yyyy...
...llll...
...l..l...
..kk..l...
......kk..
""",
]
HATLESS_HEAD = ["............", "............", "....dddd....", "....ssss....", "....rrrr...."]
RIDER = [
    """
....hhhh....
....hhhh....
..hhhhhhhh..
....ssss....
....rrrr....
...rrrrrr.g.
..rrrrrrrgg.
..rrccccrr..
...cccccc...
..ccceeccc..
..ccceeccc..
..cckcckcc..
...cceecc...
...cceecc...
...cc..cc...
...cc..ee...
...ee.......
""",
    """
....hhhh....
....hhhh....
..hhhhhhhh..
....ssss....
....rrrr....
...rrrrrr...
..rrrrrrrgg.
..rrccccrr.g
...cccccc...
..ccceeccc..
..ccceeccc..
..cckcckcc..
...cceecc...
...cceecc...
...cc..cc...
...ee..cc...
.......ee...
""",
]
VULTURE = [
    """
kk......kk
.kkk..kkk.
...kkkk...
....kr....
....k.....
""",
    """
..........
...kkkk...
.kkkkkkkk.
kk..kr..kk
....k.....
""",
]


def art(text, head=None):
    rows = text.strip("\n").split("\n")
    if head:
        rows = head + rows[len(head):]
    im = Image.new("RGBA", (max(map(len, rows)), len(rows)), CLEAR)
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c != ".":
                im.putpixel((x, y), (*COLORS[c], 255))
    return im


def scaled(im, h):
    """Shrinks to h pixels high: each pixel takes the color that covers most of it, or nothing. Keeps edges hard."""
    h = max(2, h)
    w = max(2, round(im.width * h / im.height))
    out = Image.new("RGBA", (w, h), CLEAR)
    for y in range(h):
        for x in range(w):
            x0, x1 = x * im.width / w, (x + 1) * im.width / w
            y0, y1 = y * im.height / h, (y + 1) * im.height / h
            area, parts = 0.0, {}
            for j in range(int(y0), min(im.height, math.ceil(y1))):
                for i in range(int(x0), min(im.width, math.ceil(x1))):
                    color = im.getpixel((i, j))
                    if color[3]:
                        part = (min(x1, i + 1) - max(x0, i)) * (min(y1, j + 1) - max(y0, j))
                        area += part
                        parts[color] = parts.get(color, 0) + part
            if area >= 0.45 * (x1 - x0) * (y1 - y0):
                out.putpixel((x, y), max(parts, key=parts.get))
    return out


CANVAS = 20


def approach(poses, kind, count, f):
    """Frame f of a foe that reaches the player at frame `count`."""
    p = min(1.0, f / count)
    z = FOES["far"] - (FOES["far"] - 1) * p
    spec = FOES["kinds"][kind]
    im = Image.new("RGBA", (CANVAS, 16), CLEAR)
    if kind == "dynamite":
        size = max(3, round(spec["height"] / z))
        s = scaled(poses[0], size)
        turn = (f // 3) % 4
        s = s.rotate(90 * turn, expand=True)
        y = 8 + 4 * p - math.sin(p * math.pi) * 7
        left, top = max(0, 10 - s.width // 2), max(0, min(16 - s.height, round(y - s.height / 2)))
        im.alpha_composite(s, (left, top))
        # Sparks that blink around it: what makes something this small stand out from the sky.
        if f % 6 < 3:
            cx, cy = left + s.width // 2, top + s.height // 2
            for x, y in ((left - 1, cy), (left + s.width, cy), (cx, top - 1), (cx, top + s.height)):
                put(im, x, y, (*COLORS["w"], 255))
        return im
    s = scaled(poses[(f // 4) % 2], round(spec["height"] / z))
    feet = round(HORIZON + 8 / z)
    top = feet - s.height
    crop = max(0, -top)
    im.alpha_composite(s.crop((0, crop, s.width, s.height)), (10 - s.width // 2, max(0, top)))
    return im


def boom(size, f):
    """An explosion of radius `size`, at frame f of 8, then nothing."""
    im = Image.new("RGBA", (CANVAS, 16), CLEAR)
    if f >= 8:
        return im
    d = ImageDraw.Draw(im)
    cy = 9 if size > 3 else 8
    r = size * min(1, (f + 2) / 5)
    ring = [(255, 250, 230), (255, 250, 230), (255, 226, 80), (255, 180, 40), (255, 120, 20), (200, 70, 30), (130, 60, 40), (90, 50, 40)][f]
    if f < 5:
        d.ellipse([9.5 - r, cy - r, 9.5 + r, cy + r], fill=(*ring, 255))
        if f >= 2:
            q = r * (f - 1) / 5
            d.ellipse([9.5 - q, cy - q, 9.5 + q, cy + q], fill=(255, 250, 220, 255) if f < 4 else CLEAR)
    for i in range(7):
        a = i * 0.9 + size
        rr = size * (0.5 + f * 0.16)
        put(im, round(9.5 + math.cos(a) * rr), round(cy + math.sin(a) * rr * 0.8), (*ring, 255))
    return im


def foes():
    frames, sections = [], []

    def add(name, items, every=None, count=None):
        start = len(frames)
        frames.extend(items)
        if every:
            for at in range(0, count, every):
                sections.append((f"{name}_{at // every}", start + at, len(frames) - 1))
        else:
            sections.append((name, start, len(frames) - 1))

    stick = Image.new("RGBA", (7, 7), CLEAR)
    for y, row in enumerate(["...ty..", "...t.o.", "rrrrrrr", "rrrrrrr", "wwwwwww", "rrrrrrr", "rrrrrrr"]):
        for x, c in enumerate(row):
            if c != ".":
                stick.putpixel((x, y), (*COLORS[c], 255))
    poses = {"bandit": [art(p) for p in BANDIT], "dynamite": [stick, stick], "rider": [art(p) for p in RIDER]}
    for kind, spec in FOES["kinds"].items():
        for speed, count in enumerate(spec["frames"]):
            variants = [("", poses[kind])]
            if kind == "rider":
                variants.append(("x", [art(p, HATLESS_HEAD) for p in RIDER]))
            for suffix, p in variants:
                items = [approach(p, kind, count, f) for f in range(count + FOES["hold"])]
                add(f"{spec['code']}{speed}{suffix}", items, FOES["step"], count)
    fly = []
    for f in range(8):
        im = Image.new("RGBA", (CANVAS, 16), CLEAR)
        im.alpha_composite(art(VULTURE[f // 4]), (5, 0 + f // 4))
        fly.append(im)
    add("v", fly)
    for i, size in enumerate((2, 4, 7)):
        add(f"x{i}", [boom(size, f) for f in range(8 + 12)])
    pack("foes", frames, sections)
    return frames, sections


# ---------------------------------------------------------------- overlays, icons

def flash():
    """Muzzle flash at the bottom center: three frames of fire, then nothing until the game takes it away."""
    frames = []
    for f in range(15):
        im = Image.new("RGBA", (11, 6), CLEAR)
        d = ImageDraw.Draw(im)
        if f == 0:
            d.polygon([(2, 5), (5, 0), (8, 5)], fill=(255, 250, 220, 255))
        if f == 1:
            d.polygon([(1, 5), (5, 1), (9, 5)], fill=(255, 210, 70, 255))
            d.line([(5, 3), (5, 5)], fill=(255, 250, 220, 255))
        if f == 2:
            for x, y in ((3, 3), (7, 2), (5, 4)):
                im.putpixel((x, y), (200, 190, 190, 200))
        if f == 3:
            for x, y in ((2, 1), (7, 0)):
                im.putpixel((x, y), (150, 140, 140, 130))
        frames.append(im)
    pack("flash", frames, [("go", 0, len(frames) - 1)])


def cross():
    im = Image.new("RGBA", (7, 5), CLEAR)
    for x, y in [(0, 2), (1, 2), (5, 2), (6, 2), (3, 0), (3, 4)]:
        im.putpixel((x, y), (120, 255, 255, 255))
    im.save(ROOT / "src/images/cross.png")


def icons():
    hat = ["........", "..rrrr..", "..rrrr..", "..yyyy..", "rrrrrrrr", ".ssssss.", ".skssks.", "..rrrr.."]
    im = Image.new("RGBA", (8, 8), CLEAR)
    for y, row in enumerate(hat):
        for x, c in enumerate(row):
            if c != ".":
                im.putpixel((x, y), (*{**COLORS, "r": (170, 92, 40)}[c], 255))
    im.save(ROOT / "src/appmeta/icon_front_8x8.png")
    back = Image.new("RGBA", (11, 11), CLEAR)
    d = ImageDraw.Draw(back)
    d.rectangle([3, 1, 7, 4], fill=(255, 255, 255, 255))
    d.line([(0, 5), (10, 5)], fill=(255, 255, 255, 255))
    d.rectangle([2, 7, 8, 8], fill=(160, 160, 160, 255))
    d.polygon([(3, 9), (7, 9), (5, 10)], fill=(160, 160, 160, 255))
    back.save(ROOT / "src/appmeta/icon_back_11x11.png")


def preview(path, world, frames, sections):
    start = {n: a for n, a, _ in sections}
    s = 10
    out = Image.new("RGB", (72 * s, 8 * (16 * s + 6)), (20, 20, 22))
    for row in range(5):
        f = row * 8
        im = world[f].convert("RGBA").crop((72, 0, 144, 16)) if row % 2 == 0 else world[f].convert("RGBA").crop((10, 0, 82, 16))
        for x, name, at in [(0, "b0_0", row * 25), (14, "r0_0", row * 20), (30, "d0_0", row * 13), (44, "r0x_0", row * 20)]:
            im.alpha_composite(frames[start[name] + at], (x, 0))
        im.alpha_composite(frames[start["v"] + row % 2 * 4], (52, 0))
        out.paste(im.convert("RGB").resize((72 * s, 16 * s), 0), (0, row * (16 * s + 6)))
    for size in range(3):
        im = world[0].convert("RGBA").crop((72, 0, 144, 16))
        for i, f in enumerate((0, 2, 4, 6)):
            im.alpha_composite(frames[start[f"x{size}"] + f], (i * 17, 0))
        out.paste(im.convert("RGB").resize((72 * s, 16 * s), 0), (0, (5 + size) * (16 * s + 6)))
    out.save(path)


if __name__ == "__main__":
    for folder in ("src/animations", "src/images", "src/appmeta"):
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
    world = [world_frame(f) for f in range(WORLD_FRAMES)]
    pack("world", world, [("run", 0, WORLD_FRAMES - 1)], "rgb888")
    frames, sections = foes()
    flash()
    cross()
    icons()
    if len(sys.argv) > 1:
        preview(sys.argv[1], world, frames, sections)
