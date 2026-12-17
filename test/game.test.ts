import assert from "node:assert/strict";
import { test } from "node:test";
import { CENTER, Game, LIVES, MAX_VIEW, RELOAD_MS, ROUNDS, SCREEN, halfWidth, progress, travel, waveOf, type Foe, type Sound } from "../src/lib/game.ts";

function setup(roll: () => number = () => 0.5) {
  const sounds: Sound[] = [];
  const game = new Game(roll, (s) => sounds.push(s));
  return { game, sounds };
}
/** Plays until `done`, one frame every 40 ms. Returns the time. */
function run(game: Game, from: number, done: () => boolean, each: (now: number) => void = () => {}, limit = 600_000): number {
  let now = from;
  while (!done()) {
    now += 40;
    assert.ok(now - from < limit, "took too long");
    game.step(now);
    each(now);
  }
  return now;
}
const coming = (g: Game): Foe | undefined => g.foes.find((f) => f.state === "coming");
const viewAt = (f: Foe) => f.x - CENTER;

test("the wheel turns the view to both ends and no further", () => {
  const { game } = setup();
  game.start(0);
  game.turn(-100);
  run(game, 0, () => game.view === 0);
  game.turn(1000);
  run(game, 0, () => game.view === MAX_VIEW);
});

test("a shot on target scores, one beside it breaks the combo", () => {
  const { game, sounds } = setup();
  game.start(0);
  let now = run(game, 0, () => coming(game) !== undefined);
  const foe = coming(game)!;
  game.press(now, viewAt(foe) + 12);
  assert.equal(game.score, 0);
  assert.equal(sounds.at(-1), "shot");
  now += 300;
  game.press(now, viewAt(foe));
  assert.equal(game.score, 100);
  assert.equal(foe.state, "boom");
  assert.equal(game.combo, 1);
  game.press(now + 300, 0);
  assert.equal(game.combo, 0);
});

test("the revolver holds six rounds, waits between shots and reloads", () => {
  const { game, sounds } = setup();
  game.start(0);
  let now = run(game, 0, () => game.state === "play");
  game.press(now, 0);
  game.press(now + 50, 0);
  assert.equal(game.rounds, ROUNDS - 1);
  for (let i = 1; i < ROUNDS; i++) game.press((now += 260), 0);
  assert.equal(game.rounds, 0);
  assert.equal(sounds.at(-1), "reload");
  game.press(now + 300, 0);
  assert.equal(game.rounds, 0);
  game.step(now + RELOAD_MS);
  assert.equal(game.rounds, ROUNDS);
});

test("a foe that arrives costs a life; the third ends the game", () => {
  const { game, sounds } = setup();
  game.start(0);
  const now = run(game, 0, () => game.lives === LIVES - 1);
  assert.equal(sounds.at(-1), "hurt");
  const end = run(game, now, () => game.state === "over");
  assert.equal(game.lives, 0);
  assert.equal(sounds.at(-1), "over");
  game.press(end + 100);
  assert.equal(game.state, "over", "a late shot does not skip the result");
  game.press(end + 2000);
  assert.equal(game.state, "intro");
  assert.equal(game.lives, LIVES);
  assert.equal(game.score, 0);
});

test("a second foe right after a hit costs no life, and the side of a hit is known", () => {
  const { game } = setup();
  game.start(0);
  const now = run(game, 0, () => coming(game) !== undefined);
  const [a, b] = [game.foes[0]!, game.foes[1]!];
  Object.assign(a, { state: "coming", kind: "bandit", x: game.view - 5, since: now - 4000, arrives: now });
  Object.assign(b, { state: "coming", kind: "bandit", x: 100, since: now - 3500, arrives: now + 500 });
  game.step(now);
  assert.equal(game.lives, LIVES - 1);
  assert.equal(game.hurtSide, -1);
  game.step(now + 520);
  assert.equal(game.lives, LIVES - 1);
  assert.equal(b.state, "boom");
});

test("a new best is cheered once, after the game over", () => {
  const { game, sounds } = setup();
  game.start(0);
  const end = run(game, 0, () => game.state === "over", () => (game.score = 500));
  assert.equal(game.best, 500);
  assert.equal(sounds.at(-1), "over");
  for (let t = 0; t < 6000; t += 40) game.step(end + t);
  assert.equal(sounds.filter((s) => s === "best").length, 1);
  assert.equal(sounds.at(-1), "best");
});

test("a rider loses his hat first and keeps coming from where he was", () => {
  const { game, sounds } = setup();
  game.start(0);
  game.wave = 3;
  let now = run(game, 0, () => coming(game) !== undefined);
  const foe = coming(game)!;
  Object.assign(foe, { kind: "rider", section: "r0_0" });
  now += 1600;
  const before = progress(foe, now);
  game.press(now, viewAt(foe));
  assert.equal(sounds.at(-1), "hat");
  assert.match(foe.section, /^r0x_\d+$/);
  assert.ok(Math.abs(progress(foe, now) - before) < 0.05);
  game.press(now + 300, viewAt(foe));
  assert.equal(foe.state, "boom");
});

test("a pause stops time for foes", () => {
  const { game } = setup();
  game.start(0);
  let now = run(game, 0, () => coming(game) !== undefined) + 1000;
  const foe = coming(game)!;
  const before = progress(foe, now);
  const turn = foe.turn;
  game.pause(now);
  now += 60_000;
  game.step(now);
  assert.equal(game.lives, LIVES);
  game.press(now);
  assert.equal(game.paused, false);
  assert.ok(Math.abs(progress(foe, now) - before) < 0.05);
  assert.ok(foe.turn > turn, "its animation starts again at the right place");
});

test("a shot goes to the foe closer to the player", () => {
  const { game } = setup();
  game.start(0);
  const now = run(game, 0, () => coming(game) !== undefined);
  const [a, b] = [game.foes[0]!, game.foes[1]!];
  Object.assign(a, { state: "coming", kind: "bandit", x: 100, since: now - 500 });
  Object.assign(b, { state: "coming", kind: "bandit", x: 101, since: now - 2500 });
  game.press(now, 100 - CENTER);
  assert.equal(b.state, "boom");
  assert.equal(a.state, "coming");
});

test("danger shows foes outside the view, on their side only", () => {
  const { game } = setup();
  game.start(0);
  const now = run(game, 0, () => coming(game) !== undefined);
  for (const f of game.foes) f.state = "idle";
  Object.assign(game.foes[0]!, { state: "coming", kind: "bandit", x: game.view - 5, since: now - 2000 });
  assert.ok(game.danger(-1, now) > 0.4);
  assert.equal(game.danger(1, now), 0);
  game.foes[0]!.x = game.view + SCREEN - 1;
  assert.equal(game.danger(1, now), 0);
});

test("waves get harder and leave a slot for the vulture", () => {
  for (let n = 1; n < 40; n++) {
    const [a, b] = [waveOf(n), waveOf(n + 1)];
    assert.ok(b.foes >= a.foes && b.alive >= a.alive && b.gap <= a.gap && b.fast >= a.fast && b.spread >= a.spread);
    assert.ok(b.alive <= 3);
    assert.ok(108 + b.spread - CENTER <= MAX_VIEW, "every foe can be aimed at");
  }
});

test("every section the game asks for exists in the packed animation", async () => {
  const { readFileSync } = await import("node:fs");
  const file = readFileSync(new URL("../src/animations/foes.anim", import.meta.url)).toString("latin1");
  let seed = 7;
  const { game } = setup(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  game.start(0);
  const seen = new Set<string>();
  // A sharp, immortal player who sometimes pauses, up to wave 12.
  let last = 0;
  run(game, 0, () => game.wave >= 12, (now) => {
    game.lives = LIVES;
    const foe = game.foes.find((f) => f.state === "coming" && progress(f, now) > 0.3 + ((now / 40) % 50) / 100);
    if (foe && now - last > 260) {
      last = now;
      game.press(now, viewAt(foe));
    }
    if (now % 1480 === 0) {
      game.pause(now);
      if (game.paused) game.press(now);
    }
    for (const f of game.foes) if (f.state !== "idle") seen.add(f.section);
  }, 3_000_000);
  assert.ok(seen.size > 30);
  for (const s of seen) assert.ok(file.includes(`${s}\0`), `section ${s} is missing`);
});

test("a foe's size and travel time follow foes.json", () => {
  const { game } = setup();
  const f = game.foes[0]!;
  Object.assign(f, { kind: "bandit", speed: 0, since: 0 });
  assert.equal(travel(f), 4000);
  assert.equal(halfWidth(f, 4000), 3.5);
  assert.ok(halfWidth(f, 0) < 1);
});
