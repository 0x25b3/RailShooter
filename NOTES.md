# Platform notes

What a BUSY Bar JavaScript app can do, as far as this game needs it. Checked on 2026-12-17.

**Sources**
- Bar: firmware 1.6.2, API 29.1.0 (`GET /api/status`), its own `/openapi.yaml`.
- FW: [busy-app/busybar-firmware](https://github.com/busy-app/busybar-firmware) at `fbe2ac1` (API 29.2.0, slightly newer than the bar). Read only.
- EMU: [busy-app/busybar-emulator](https://github.com/busy-app/busybar-emulator), `public-docs/differences.md` and `packages/server/bar-speed.json`.
- [BrushBar](https://github.com/0x25b3/BrushBar), an earlier app for the bar.
- Measured: [BENCHMARK.md](BENCHMARK.md).

## Package and manifest

- A TGZ with one root folder named like the app id: `appmeta/manifest.json`, `appmeta/icon_front_8x8.png`, `appmeta/icon_back_11x11.png`, `scripts/main.js`, and `animations/`, `images/`, `sounds/` (flat). Built by `@busy-app/cli`.
- Manifest: `format_version` (1), `id`, `name`, `version`, `api_version`, `description`, `author`, `heap_size_kib` (default 128, max 512), `debug`. The bar accepts an `api_version` up to its own. (FW `documentation/JavaScript Applications.dox.md`)
- On a Mac, archive without file metadata and stop the running app before installing, or installs can stop halfway (BrushBar). `scripts/build-bar.mjs` and `scripts/deploy.mjs` do both.
- `securitySchemes`: an API key in the `X-API-Token` header. It is needed only with password protection on; the deploy script uses `BUSY_API_KEY` if set.

## JavaScript engine

- JerryScript, built with `-Os`, typed arrays on (FW `lib/jerryscript.scons`). `main.js` at most 250 KiB.
- Fixed point is no faster than float: 50 projections took 4.7 ms against 4.6 ms (measured). The interpreter dominates, not the arithmetic.
- One app runs at a time. No `requestAnimationFrame`, no canvas, no `TextDecoder`.

## Drawing

- **No pixel access and no framebuffer.** Every draw is `POST http://localhost/api/display/draw`, through the bar's web server.
- Elements: `text`, `image`, `animation`, `countdown`, `rectangle`, `xpmbitmap` (up to 32 colors). At most 100 elements.
- One request updates all its elements under one lock, so a frame never shows half drawn (FW `canvas.c`).
- Both displays work: `"display": "front"` (72x16) or `"back"` (160x80; the status bar takes the right edge).
- An `animation` may be larger than the display and placed at negative x. A 216x16 panorama works (measured). Images may not be larger.
- No draw is accepted during a BUSY or CUSTOM session.

### Animations (FW `anim_player.c`, `anim_file_start.c`)

- The firmware plays `.anim` files itself at the file's frame rate, independent of the app's JavaScript.
- Drawing an animation again with the same section **restarts** it. With `await_previous_end: true` it keeps playing while its position changes.
- A finished animation that does not loop pauses for good: a new section on the same element does not start it. Delete the element, or let every section loop and switch in time.
- Single-frame sections make an `.anim` a sprite sheet. Switching frames costs no more than moving (measured).

## Input

- `listen("input", handler)` gives `encoder` (`clockwise`/`counterclockwise`, `delta` ±1 per click) and `ok`, `start`, `back` with `press`, `release`, `short`, `long`, `repeat`.
- Events wait in a queue of 32; more are dropped with a log line (FW `js_input.c`). None were dropped at ten clicks in half a second.
- Back never reports `long`: a long press belongs to the firmware and ends the app.
- The five-position mode switch is not given to apps.

## Game loop

- `setInterval` and `setTimeout` exist, with a smallest delay. The practical loop is to await each draw's answer, then draw again, and to compute movement from `Date.now()`.
- There is no fixed frame rate for JavaScript. Firmware animations keep theirs.

## Logs, files, sound

- `console.error` reaches the log (`POST /api/log_dump`, then `GET /api/storage/read`); `console.log` was not found there.
- `localStorage` lies in `/ext/apps_data/jsrunner/<id>.localstorage.json`. Every write rewrites the file.
- `GET /api/screen` answers base64 raw pixels, not a BMP: front BGR, back 4 bits per pixel.
- Sound: `POST /api/audio/play` with a `.snd` (raw PCM, signed 16 bit, mono, 44.1 kHz, as BrushBar ships).

## Open

- Whether playing a sound is what causes the slowest frames. Starting one took 35 to 150 ms to be answered.
- How many animations the firmware plays before its own frame rate drops. The benchmark timed the draw answers, not the display.
- Wheel latency by hand: measured with simulated input over the API, not with the real wheel.
