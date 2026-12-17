# Benchmark

`io.github.0x25b3.railbench` on a BUSY Bar, firmware 1.6.2, over Wi-Fi, 2026-12-17. One run.
Repeat: `npm run bench:build && npm run bench:deploy`, wait a minute, `node scripts/bench-results.mjs`.

Times are per frame, from one answered draw to the next. They say how often JavaScript can update the display, not how
often the display refreshes.

## The three variants from the brief

| Every pixel computed each frame | ms | FPS |
|---|---:|---:|
| a) fill 72x16 | 134.9 | 7.4 |
| b) plus 50 fixed-point projections | 141.4 | 7.1 |
| c) plus 50 float projections | 141.9 | 7.0 |

Where the time goes: 30 ms filling the pixels, 55 ms turning them into text, the rest sending and drawing.
50 projections cost under 5 ms in either arithmetic.

## Other ways to draw

| Per frame | ms | FPS |
|---|---:|---:|
| short text | 26.8 | 37.4 |
| full bitmap, prepared before | 45.6 | 21.9 |
| full bitmap from prepared rows | 49.5 | 20.2 |
| one PNG moved | 37.2 | 26.9 |
| one sprite moved, with a new frame | 27.3 | 36.6 |
| 4 sprites moved | 39.6 | 25.3 |
| 8 sprites moved | 59.2 | 16.9 |
| 216x16 panorama moved | 29.6 | 33.8 |
| panorama and 4 sprites | 45.5 | 22.0 |
| **panorama, 4 sprites and score on the back** | **40.1** | **24.9** |
| panorama, 8 sprites and score on the back | 54.3 | 18.4 |
| panorama and 4 sprites, two requests at once | 32.7 | 30.6 |

## Input

30 simulated wheel clicks and 4 presses (`POST /api/input`), with the panorama and one sprite running at about 30 FPS:
47 to 85 ms from the event in JavaScript to the answered draw. No event was lost.

## Decision

**Prerendered animations, moved by JavaScript.** The ground and the approaching enemies are `.anim` files at 30 FPS that
the firmware plays. JavaScript sets positions, hits and the HUD about 22 to 25 times a second with up to 4 enemies.

Computing every pixel reaches 7 FPS at best and is out. The goal of 30 FPS holds for the animations' own frame rate;
turning the view runs at the lower rate.

## The finished game, measured on the bar (2026-12-17, firmware 1.6.2)

An autopilot inside a temporary build turned, aimed and shot without pause; averages over 50 drawn frames each.

| Version | Game logic | Building the request | Draw | Sum |
|---|---|---|---|---|
| First version, waves 1–3 | 8–11 ms | 19–29 ms | 30–39 ms | 60–80 ms |
| Optimized, up to 3 foes + vulture, waves 2–6 | 2–7 ms | 6–13 ms | 32–43 ms | 45–60 ms (17–22 updates/s) |

- Building text is what costs on the bar's interpreter: the first version rebuilt every element's text to compare it.
- Single frames take up to 140 ms. Starting a sound took 35–150 ms to be answered, so the two probably meet there.
- These updates only move the view. The train ride and the foes' approach play at 25 frames/s in the firmware.
- The 30 updates/s the project aimed for are not reached while turning: one draw request alone takes about 27 ms.
