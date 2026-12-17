# RailShooter: design

Status: approved 2026-12-17.

## Intent

An arcade rail shooter in the Wild West (the user's choice): you ride at the front of a train and fend off bandits. It runs on the BUSY Bar alone and is fit for the BUSY Apps Catalog.
Id `io.github.0x25b3.railshooter`, English texts, structure like BrushBar. Publishing needs a separate go-ahead.

**Goals:** it feels fast, turning and shooting respond at once, a round takes two to four minutes.
**Not goals:** real polygons, levels or a story, online scores.
**Would be a failure:** stutter while turning, or hits that look wrong.

## Approaches

1. **Prerendered animations, moved by JavaScript (chosen).** Smooth approach and ground; 22 to 25 updates a second.
2. Every pixel computed on the bar: free camera, but 7 FPS measured.
3. The Mac computes frames: the game would not run on its own.

## The game

- **View:** a 216x16 panorama stands for 180°, the display shows 60° of it. The wheel turns by 4 px a click, 36 clicks from
  edge to edge, and the view glides there over two or three updates. The crosshair stays in the middle.
- **World:** a desert at sunset with mesas, cacti and a low sun. The ground rushes at the player, and straight ahead the
  rails and sleepers run to the horizon. One looping animation. Look: `docs/mockups/wild-west.png`.
- **Enemies:** come from the horizon to the player in 2 to 4 s as a prerendered zoom, at a fixed angle. At most 4 at once:
  - bandit on foot: slow, one hit;
  - dynamite, thrown: small and fast, one hit;
  - rider: takes two hits, the first one knocks the hat off;
  - vulture: high in the sky, harmless, bonus points.
- **Shooting:** Start or wheel push, on `press`, 250 ms between shots, muzzle flash at the bottom. A hit counts when the
  crosshair is within the enemy's current width plus 1 px. An explosion or dust cloud replaces the enemy.
- **Revolver:** six shots, then it reloads by itself in about a second.
- **Damage:** an enemy that arrives costs one of three lives, shown as hats; the display flashes red. A vulture costs none.
- **Waves:** each has more and faster enemies and a wider spread of angles. Combo for hits without a miss.
- **Edge marks:** a colored pixel at the left or right edge shows an enemy outside the view.
- **Front HUD:** hats (lives) in the top left corner, cartridges in the top right. Score and wave show between waves.
- **Back display:** nothing of ours: the player cannot see it. The firmware then mirrors the front there.
- **Back key:** pauses; again quits. Start continues. Holding it quits through the firmware.
- **Sound:** shot, ricochet, reload, explosion, damage, train whistle for a new wave. Can be turned off in the settings. High score in `localStorage`.

## Build

- `src/lib/`: pure logic with unit tests: time, waves, enemies, aim, score. Time comes in as a number.
- `src/ui/`: builds the draw request as text with one request in flight; sound.
- `src/main.ts`: input, loop, clean exit. The loop awaits each draw and computes positions from the clock.
- `scripts/build-art.py`: draws all animations in code and packs them with the firmware's encoder. Results are committed.
- Four enemy elements live for the whole game and are parked off screen when idle, where the firmware skips them.
  Moving uses `await_previous_end: true`; a new enemy or an explosion is another section of the same file.
- Every section loops and ends in held frames, so the logic switches before the loop shows.
- Sections also start part-way, to go on after a pause or after the rider lost his hat.
- If updates fall under 20 a second, the limit goes to 3 enemies.

## Order

1. Measure sound start and its effect on drawing.
2. World, turning, crosshair. Try on the bar.
3. Enemies, shooting, hits.
4. Waves, HUD, sound, pause, high score.
5. Tests on the bar with the real wheel, then catalog texts and screenshots.
