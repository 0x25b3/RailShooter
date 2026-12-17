# Rail Shooter

![A bandit and a vulture, and an arrow that warns of another foe](screenshots/front-1@8x.png)

A Wild West shooting gallery on rails for the [BUSY Bar](https://busy.app): turn the wheel to aim, press to shoot. [CATALOG.md](CATALOG.md) explains the game.

| | |
| --- | --- |
| ![A shot at a rider](screenshots/front-2@8x.png) | ![An explosion, and dynamite in the air](screenshots/front-3@8x.png) |
| ![Arrows on both sides](screenshots/front-4@8x.png) | ![A bandit in the crosshair](screenshots/front-5@8x.png) |

## Development

Needs Node 24 and a BUSY Bar in the same network.

```
npm ci
npm test
npm run typecheck
npm run build:bar                        # dist/<id>.tgz
BUSY_ADDR=<bar's address> npm run deploy # installs and starts it
```

- `src/lib/game.ts` holds the rules, without any device code; `src/ui/scene.ts` turns the game into display elements; `src/main.ts` is the loop.
- The firmware plays the train ride and the foes' approach as `.anim` files; the script only moves them. [BENCHMARK.md](BENCHMARK.md) has the measurements behind that, [NOTES.md](NOTES.md) what we learned about the platform.
- `npm run art` draws all graphics (needs Python, Pillow and `FIRMWARE=<copy of busy-app/busybar-firmware>`), `npm run sfx` makes the sounds. Their output is committed.

## License

MIT, see [LICENSE](LICENSE).
