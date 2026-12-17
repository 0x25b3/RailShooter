#!/usr/bin/env python3
"""Saves both displays of the bar as PNG files: python3 scripts/screenshot.py <prefix> (BUSY_ADDR: the bar)."""
import base64, os, sys, urllib.request
from PIL import Image

ADDR = os.environ.get("BUSY_ADDR", "192.168.178.101")
prefix = sys.argv[1] if len(sys.argv) > 1 else "screen"

def raw(display):
    data = urllib.request.urlopen(f"http://{ADDR}/api/screen?display={display}", timeout=10).read()
    return base64.b64decode(data)

front = Image.frombytes("RGB", (72, 16), raw(0), "raw", "BGR")
back = Image.new("L", (160, 80))
packed = raw(1)[:6400]
back.putdata([v * 17 for byte in packed for v in (byte & 15, byte >> 4)])
front.resize((720, 160), 0).save(f"{prefix}-front.png")
back.resize((640, 320), 0).save(f"{prefix}-back.png")
