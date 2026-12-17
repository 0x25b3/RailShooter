import assert from "node:assert/strict";
import { test } from "node:test";
import { CENTER, Game, progress } from "../src/lib/game.ts";
import { Scene } from "../src/ui/scene.ts";

interface Element {
  id: string;
  type: string;
  x: number;
  width?: number;
  height?: number;
  data?: string;
  text?: string;
  section?: string;
  await_previous_end?: boolean;
}
const parse = (changes: string) => JSON.parse(`[${changes}]`) as Element[];

test("a whole game draws only elements the bar accepts", () => {
  let seed = 3;
  const game = new Game(() => (seed = (seed * 16807) % 2147483647) / 2147483647, () => {});
  const scene = new Scene();
  const ids = new Set<string>();
  game.best = 100;
  let now = 0;
  let frames = 0;
  const draw = () => {
    for (const e of parse(scene.changes(game, now))) {
      ids.add(e.id);
      assert.ok(Number.isInteger(e.x), `${e.id}: x ${e.x}`);
      if (e.type === "rectangle") assert.ok(e.width! >= 1 && e.height! >= 1, `${e.id}: ${e.width}x${e.height}`);
      if (e.type === "animation") assert.ok(e.section, `${e.id} has no section`);
      if (e.type === "xpmbitmap") {
        const [, size, ...lines] = e.data!.split("\n");
        const [w, h, colors] = size!.split(" ").map(Number);
        const rows = lines.slice(colors!);
        assert.equal(rows.length, h, e.id);
        assert.ok(rows.every((r) => r.length === w), e.id);
      }
    }
    frames++;
  };
  draw();
  game.start(now);
  while (game.state !== "over") {
    now += 40;
    const foe = game.foes.find((f) => f.state === "coming" && progress(f, now) > 0.5);
    if (foe && game.wave < 5) {
      game.turn(Math.sign(Math.round((foe.x - CENTER - game.view) / 4)));
      if (Math.abs(foe.x - CENTER - game.view) < 3) game.press(now);
    }
    game.step(now);
    draw();
    assert.ok(frames < 100_000);
  }
  for (const id of ["world", "foe0", "foe3", "flash", "cross", "lives", "rounds", "left", "right", "hurt", "shade", "top"])
    assert.ok(ids.has(id), `${id} was never drawn`);
});

test("nothing is drawn twice, and turning does not restart animations", () => {
  const game = new Game(() => 0.5, () => {});
  const scene = new Scene();
  game.start(0);
  let now = 0;
  while (!game.foes.some((f) => f.state === "coming")) game.step((now += 40));
  assert.equal(parse(scene.changes(game, now)).find((e) => e.id === "foe0")?.await_previous_end, false);
  assert.equal(scene.changes(game, now), "");
  game.turn(1);
  game.step(now);
  const moved = parse(scene.changes(game, now));
  assert.deepEqual(moved.map((e) => e.id).sort(), ["foe0", "world"]);
  assert.ok(moved.every((e) => e.await_previous_end));
});

/** Lets a game end with the given score and lists the messages that follow, in order. */
function ending(score: number, best: number): string[] {
  const game = new Game(() => 0.5, () => {});
  const scene = new Scene();
  game.best = best;
  game.start(0);
  let now = 0;
  while (game.state !== "over") {
    game.score = score;
    game.step((now += 40));
    scene.changes(game, now);
  }
  scene.reset();
  const seen: string[] = [];
  for (const end = now + 6500; now < end; now += 40) {
    const drawn = parse(scene.changes(game, now));
    const top = drawn.find((e) => e.id === "top")?.text;
    const message = `${top} / ${drawn.find((e) => e.id === "bottom")?.text}`;
    if (top !== undefined && seen.at(-1) !== message) seen.push(message);
  }
  return seen;
}

test("the end says game over first, then the result, then how to go on", () => {
  assert.deepEqual(ending(700, 900), ["GAME OVER / WAVE 1", "SCORE 700 / BEST 900", "PLAY AGAIN? / PRESS START"]);
  assert.deepEqual(ending(1200, 900), ["GAME OVER / WAVE 1", "NEW BEST! / 1200", "PLAY AGAIN? / PRESS START"]);
  assert.equal(ending(900, 900)[1], "SCORE 900 / BEST 900", "the same score again is no new best");
  assert.equal(ending(0, 0)[1], "SCORE 0 / BEST 0");
});
