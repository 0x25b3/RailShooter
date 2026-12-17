"""Mockup of the Wild West look at the displays' real resolution. Throwaway: writes wild-west.png beside itself."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HORIZON = 8
SKY = [(52, 20, 70), (84, 26, 78), (122, 34, 76), (164, 48, 66), (204, 70, 50), (232, 100, 40), (250, 136, 44), (255, 172, 70)]

def mix(a, b, t):
    return tuple(int(p + (q - p) * t) for p, q in zip(a, b))

def panorama(phase):
    im = Image.new("RGB", (216, 16))
    d = ImageDraw.Draw(im)
    for y in range(HORIZON):
        d.line([(0, y), (215, y)], fill=SKY[y])
    d.ellipse([122, 1, 130, 9], fill=(255, 226, 120))
    for x, w, h in [(8, 22, 5), (40, 12, 3), (66, 18, 4), (92, 9, 2), (140, 16, 4), (166, 26, 5), (200, 11, 3)]:
        d.polygon([(x, HORIZON), (x + 2, HORIZON - h), (x + w - 3, HORIZON - h), (x + w, HORIZON)], fill=(112, 38, 44))
        d.line([(x + 2, HORIZON - h), (x + w - 3, HORIZON - h)], fill=(176, 66, 48))
    for y in range(HORIZON, 16):
        z = 10 / (y - HORIZON + 0.6)
        near = (y - HORIZON) / 7
        light = int(z * 2.2 + phase) % 2
        d.line([(0, y), (215, y)], fill=mix((150, 78, 36), (214, 134, 62), near) if light else mix((132, 66, 32), (186, 108, 48), near))
    for y in range(HORIZON, 16):
        half = 0.6 + (y - HORIZON) * 1.75
        if int(12 / (y - HORIZON + 0.8) * 2 + phase) % 2 == 0:
            d.line([(108 - half - 1, y), (107 + half + 1, y)], fill=(84, 46, 28))
        for s in (-1, 1):
            im.putpixel((int(107.5 + s * half), y), (206, 214, 226))
    for x, y, h in [(30, 12, 6), (60, 10, 3), (84, 11, 4), (136, 11, 4), (158, 13, 7), (190, 10, 3)]:
        g = (46, 120, 58)
        d.line([(x, y), (x, y - h)], fill=g)
        if h > 3:
            m = y - h // 2
            d.line([(x - 2, m), (x, m)], fill=g); im.putpixel((x - 2, m - 1), g)
            d.line([(x, m - 1), (x + 2, m - 1)], fill=g); im.putpixel((x + 2, m - 2), g)
    return im

RIDER = ["..kkk...", ".kkkkk..", "..sss...", "..rrr.g.", ".rrrrrg.", "..bbb...", ".bbwbb..", ".bbbbb..", "..b.b...", "..b.b..."]
BANDIT = ["..kkk..", "kkkkkkk", "..sss..", "..rrr..", ".nnnnng", ".nnnnn.", "..nnn..", "..n.n..", "..k.k.."]
VULTURE = ["k.....k", ".kk.kk.", "..krk..", "...k..."]
DYNAMITE = ["...y", "..w.", "rr..", "rr.."]
BOOM = ["..y..o.", ".oyyy..", "yywwwyo", ".ywwwy.", "oyywyy.", "..oy..o"]
COLORS = dict(k=(28, 18, 22), s=(236, 180, 130), r=(214, 34, 34), g=(220, 226, 236), b=(98, 50, 26), w=(255, 250, 230),
              n=(50, 74, 140), y=(255, 226, 80), o=(255, 120, 20))

def sprite(im, rows, x, y):
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c != "." and 0 <= x + i < im.width and 0 <= y + j < im.height:
                im.putpixel((x + i, y + j), COLORS[c])

def cross(im):
    for dx, dy in [(-3, 0), (-2, 0), (2, 0), (3, 0), (0, -2), (0, 2)]:
        im.putpixel((36 + dx, 8 + dy), (120, 255, 255))

def view(yaw, phase, draw):
    im = panorama(phase).crop((72 + yaw, 0, 144 + yaw, 16))
    draw(im)
    cross(im)
    return im

def ahead(im):
    sprite(im, VULTURE, 52, 1); sprite(im, RIDER, 12, 5); sprite(im, DYNAMITE, 25, 4)
def left(im):
    sprite(im, BANDIT, 33, 5); sprite(im, RIDER, 56, 5)
    im.putpixel((71, 8), (255, 40, 40))
def hit(im):
    sprite(im, BOOM, 33, 5); sprite(im, VULTURE, 10, 2)
    for x, y in [(35, 15), (36, 15), (37, 15), (36, 14)]:
        im.putpixel((x, y), (255, 240, 150))

def back():
    im = Image.new("L", (160, 80), 0)
    d = ImageDraw.Draw(im)
    f = ImageFont.load_default(10)
    d.text((6, 4), "SCORE 2450", fill=255, font=f); d.text((6, 18), "WAVE 3", fill=170, font=f)
    for i in range(3):
        x = 88 + i * 16
        c = 255 if i < 2 else 68
        d.line([(x, 14), (x + 10, 14)], fill=c, width=2); d.rectangle([x + 3, 8, x + 7, 13], fill=c)
    for i in range(6):
        d.rectangle([88 + i * 8, 22, 91 + i * 8, 29], fill=255 if i < 4 else 51)
    d.arc([40, 40, 110, 110], 180, 360, fill=119); d.line([(40, 75), (110, 75)], fill=119)
    d.line([(75, 75), (58, 45)], fill=204); d.line([(75, 75), (92, 45)], fill=204)
    for x, y in [(62, 56), (84, 50), (98, 66)]:
        d.rectangle([x, y, x + 2, y + 2], fill=255)
    return im.convert("RGB")

S = 12
shots = [view(0, 0, ahead), view(-58, 1, left), view(22, 0, hit)]
out = Image.new("RGB", (72 * S, 3 * (16 * S + 16) + 80 * 5), (24, 24, 26))
for i, s in enumerate(shots):
    out.paste(s.resize((72 * S, 16 * S), 0), (0, i * (16 * S + 16)))
out.paste(back().resize((800, 400), 0), (32, 3 * (16 * S + 16)))
out.save(Path(__file__).with_suffix(".png"))
