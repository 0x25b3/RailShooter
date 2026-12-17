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
  section?: string;
  await_previous_end?: boolean;
}
const parse = (changes: string) => JSON.parse(`[${changes}]`) as Element[];

test("a whole game draws only elements the bar accepts", () => {
  let seed = 3;
  const game = new Game(() => (seed = (seed * 16807) % 2147483647) / 2147483647, () => {});
  const scene = new Scene();
  const ids = new Set<string>();
  let now = 0;
  let frames = 0;
  const draw = () => {
    for (const e of parse(scene.changes(game, 100, now))) {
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
  assert.equal(parse(scene.changes(game, 0, now)).find((e) => e.id === "foe0")?.await_previous_end, false);
  assert.equal(scene.changes(game, 0, now), "");
  game.turn(1);
  game.step(now);
  const moved = parse(scene.changes(game, 0, now));
  assert.deepEqual(moved.map((e) => e.id).sort(), ["foe0", "world"]);
  assert.ok(moved.every((e) => e.await_previous_end));
});
