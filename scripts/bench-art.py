"""Draws the benchmark's test assets: a 216x16 looping panorama, a 16-frame approaching enemy, a sprite sheet."""
import json, os, sys, tempfile, types
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FW = Path(os.environ["FIRMWARE"])
try:
    import colorlog  # noqa: F401
except ImportError:
    sys.modules["colorlog"] = types.SimpleNamespace(ColoredFormatter=None)
sys.path.insert(0, str(FW / "scripts"))
from seq2anim import BSBAnimConverter

def pack(name, frames, fps, sections, mode="argb8888"):
    out = ROOT / "bench/src/animations"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        for i, f in enumerate(frames):
            f.save(Path(t) / f"frame_{i}.png")
        (Path(t) / "meta.json").write_text(json.dumps({"fps": fps, "color_mode": mode, "sections": [
            {"name": n, "start": a, "end": b} for n, a, b in sections]}))
        BSBAnimConverter().convert_dir(Path(t), out / f"{name}.anim")
    print(name, len(frames), (out / f"{name}.anim").stat().st_size)

world = []
for f in range(12):
    im = Image.new("RGBA", (216, 16), (4, 4, 24, 255))
    d = ImageDraw.Draw(im)
    for x in range(0, 216, 9):
        im.putpixel((x, (x * 7) % 6), (150, 150, 200, 255))
    for y in range(7, 16):
        z = 12 / (y - 6.4)
        c = (200, 0, 140, 255) if int(z * 2 + f / 6) % 2 else (40, 0, 60, 255)
        d.line([(0, y), (215, y)], fill=c)
    world.append(im)
pack("world", world, 30, [("run", 0, 11)], "rgb888")

def enemy(size, hue):
    im = Image.new("RGBA", (16, 14), (0, 0, 0, 0))
    ImageDraw.Draw(im).ellipse([8 - size / 2, 7 - size / 2, 7 + size / 2, 6 + size / 2], fill=hue)
    return im
pack("enemy", [enemy(1 + i * 13 / 59, (40 + i * 3, 220, 80, 255)) for i in range(60)], 30, [("fly", 0, 59)])
pack("sheet", [enemy(2 + i, (255, 120, 20, 255)) for i in range(12)], 30, [(f"s{i}", i, i) for i in range(12)])
img = ROOT / "bench/src/images"; img.mkdir(parents=True, exist_ok=True)
enemy(8, (255, 60, 60, 255)).save(img / "dot.png")
