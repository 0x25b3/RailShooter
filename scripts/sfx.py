#!/usr/bin/env python3
"""Synthesizes src/sounds/*.snd: raw PCM, signed 16 bit little endian, mono, 44.1 kHz. Deterministic, no dependencies."""
import math
import random
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"
rnd = random.Random(1881)


def render(seconds, voice):
    return [voice(i / RATE) for i in range(int(seconds * RATE))]


def noise(seconds, cutoff):
    """Low-passed white noise, as a function of time."""
    k = 1 - math.exp(-2 * math.pi * cutoff / RATE)
    state, data = 0.0, []
    for _ in range(int(seconds * RATE) + 1):
        state += k * (rnd.uniform(-1, 1) - state)
        data.append(state)
    return lambda t: data[min(len(data) - 1, int(t * RATE))]


def sweep(f0, f1, length):
    """Phase of an exponential glide from f0 to f1."""
    r = math.log(f1 / f0) / length
    return lambda t: 2 * math.pi * f0 * (math.exp(r * min(t, length)) - 1) / r + 2 * math.pi * f1 * max(0, t - length)


def save(name, samples, level=0.8):
    # High-pass at 200 Hz: the small speaker only buzzes below that.
    k, low, out = 1 - math.exp(-2 * math.pi * 200 / RATE), 0.0, []
    for x in samples:
        low += k * (x - low)
        out.append(x - low)
    peak = max(map(abs, out))
    fade = int(0.005 * RATE)
    n = len(out)
    data = b"".join(struct.pack("<h", int(32767 * level * x / peak * min(1, (n - i) / fade))) for i, x in enumerate(out))
    (OUT / f"{name}.snd").write_bytes(data)
    print(f"  {name}.snd: {n / RATE:.2f} s, {len(data)} bytes")


OUT.mkdir(parents=True, exist_ok=True)
bright, dull = noise(1, 7000), noise(1, 1800)
p = sweep(900, 200, 0.06)
save("shot", render(0.2, lambda t: bright(t) * 3 * math.exp(-t * 32) + dull(t) * 4 * math.exp(-t * 14) + 0.7 * math.sin(p(t)) * math.exp(-t * 40)))
q = sweep(2600, 900, 0.3)
save("hat", render(0.35, lambda t: bright(t) * 2 * math.exp(-t * 60) + math.sin(q(t)) * math.exp(-t * 9)), 0.7)
save("boom", render(0.5, lambda t: math.tanh(dull(t) * 9 * math.exp(-t * 7) + bright(t) * 2 * math.exp(-t * 25))))
clicks = (0.0, 0.09, 0.18, 0.34)
save("reload", render(0.42, lambda t: sum(
    math.exp(-(t - c) * 130) * (math.sin(2 * math.pi * (2100 + 500 * i) * (t - c)) + bright(t)) for i, c in enumerate(clicks) if t >= c)), 0.5)
h = sweep(520, 230, 0.45)
save("hurt", render(0.5, lambda t: math.tanh(3 * math.sin(h(t))) * math.exp(-t * 4) + dull(t) * 4 * math.exp(-t * 10)))
steam = noise(1.3, 4000)


def whistle(t):
    on = 1.0 if t < 0.28 or 0.4 < t < 1.15 else 0.0
    since = t if t < 0.4 else t - 0.4
    env = on * min(1, since * 30) * (min(1, (1.15 - t) * 6) if t > 0.4 else min(1, (0.28 - t) * 20))
    bend = 1 - 0.03 * math.exp(-since * 12)
    return max(0, env) * (sum(math.sin(2 * math.pi * f * bend * t) for f in (466, 554, 698, 932)) + steam(t) * 1.2)


save("whistle", render(1.2, whistle), 0.7)
notes = [(0, 587), (0.12, 784), (0.24, 587), (0.36, 784), (0.48, 587), (0.85, 466), (1.2, 523), (1.55, 392)]
save("over", render(2.1, lambda t: sum(
    math.exp(-(t - at) * 4) * (math.sin(2 * math.pi * f * t) + 0.4 * math.sin(4 * math.pi * f * t)) for at, f in notes if at <= t < at + 0.9)), 0.7)
fanfare = [(0, 523, 0.12), (0.13, 659, 0.12), (0.26, 784, 0.12), (0.39, 1047, 0.5)]
save("best", render(0.95, lambda t: sum(
    min(1, (t - at) * 80) * math.exp(-max(0, t - at - hold) * 12) * (math.tanh(2 * math.sin(2 * math.pi * f * t)) + 0.5 * math.sin(2 * math.pi * f * 1.5 * t))
    for at, f, hold in fanfare if at <= t)), 0.6)
