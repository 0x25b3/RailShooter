/**
 * Rail Shooter: the entry point. One loop steps the game, draws what changed, waits for the bar's answer and goes on;
 * one input listener feeds the game. Quitting ends the loop and then releases the listener, which ends the app.
 */
import { audioPlay, displayClear, displayDraw, soundSetting } from "@shared/api";
import manifest from "./appmeta/manifest.json";
import { Game, type Sound } from "./lib/game.ts";
import { Scene } from "./ui/scene.ts";

const APP = manifest.id;
/** The pause between two looks at the game while nothing changes on the display. */
const IDLE_MS = 12;
const BEST_KEY = "best";

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

function main(): void {
  const report = (err: unknown) => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  let stopped = false;
  let sound = true;
  let best = Number(localStorage.getItem(BEST_KEY)) || 0;

  const game = new Game(Math.random, (name: Sound) => {
    if (sound) void audioPlay(APP, `sounds/${name}.snd`).catch(report);
  });
  const scene = new Scene();
  /** The view of the last frame that reached the display: shots go where the player sees the crosshair. */
  let seen = game.view;

  const unbind = listen("input", (event) => {
    if (stopped) return;
    const now = Date.now();
    if (event.key === "encoder") game.turn(event.delta);
    else if (event.key === "back") {
      if (event.action !== "short") return;
      if (!game.paused && (game.state === "play" || game.state === "intro")) game.pause(now);
      else stopped = true;
    } else if (event.action === "press") game.press(now, seen);
  });

  async function run(): Promise<void> {
    void soundSetting(APP).then((on) => (sound = on)).catch(report);
    let failures = 0;
    let saved = true;
    while (!stopped) {
      const now = Date.now();
      game.step(now);
      if (game.state === "over") {
        if (game.score > best) {
          best = game.score;
          saved = false;
        }
        if (!saved) {
          saved = true;
          localStorage.setItem(BEST_KEY, String(best));
        }
      }
      const changes = scene.changes(game, best, now);
      if (changes === "") {
        await sleep(IDLE_MS);
        continue;
      }
      const view = game.view;
      try {
        await displayDraw(APP, changes);
        seen = view;
        failures = 0;
      } catch (err) {
        // Another app may hold the display for a moment. Draw everything again, less and less often.
        report(err);
        scene.reset();
        await sleep(Math.min(2000, 100 << failures));
        if (failures < 5) failures++;
      }
    }
    await displayClear(APP).catch(report);
  }

  void run()
    .catch(report)
    .then(() => setTimeout(unbind, 0));
}

main();
