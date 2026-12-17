# Rail Shooter

![Rail Shooter on a BUSY Bar: waves 5 and 6, recorded from the display](docs/media/demo.gif)

A Wild West shooting gallery on rails for the [BUSY Bar](https://busy.app): turn the wheel to aim, press to shoot. [CATALOG.md](CATALOG.md) explains the game.

| | |
| --- | --- |
| ![A shot at a rider](screenshots/front-2@8x.png) | ![An explosion, and dynamite in the air](screenshots/front-3@8x.png) |
| ![Arrows on both sides](screenshots/front-4@8x.png) | ![A bandit in the crosshair](screenshots/front-5@8x.png) |

## Development

Needs Node 24 and a BUSY Bar. The scripts reach it over USB at `10.0.4.20`; for Wi-Fi, set `BUSY_ADDR` to its address.

```
npm ci
npm test
npm run typecheck
npm run build:bar                        # dist/<id>.tgz
npm run deploy                           # installs and starts it on the bar
```

- `src/lib/game.ts` holds the rules, without any device code; `src/ui/scene.ts` turns the game into display elements; `src/main.ts` is the loop.
- The firmware plays the train ride and the foes' approach as `.anim` files; the script only moves them. [BENCHMARK.md](BENCHMARK.md) has the measurements behind that, [NOTES.md](NOTES.md) what we learned about the platform.
- `npm run art` draws all graphics (needs Python, Pillow and `FIRMWARE=<copy of busy-app/busybar-firmware>`), `npm run sfx` makes the sounds. Their output is committed.

## License

MIT, see [LICENSE](LICENSE).
