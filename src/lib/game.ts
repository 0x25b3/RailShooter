/**
 * The rules of the game: turning, shooting, foes, waves, lives and score. Pure logic: time comes in as milliseconds,
 * randomness as a function, and what happened goes out as events.
 *
 * Angles are pixels of the 216 px panorama (180 degrees). `view` is the panorama's x at the display's left edge.
 */
import foes from "./foes.json" with { type: "json" };

export const PANORAMA = 216;
export const SCREEN = 72;
export const CENTER = 36;
export const MAX_VIEW = PANORAMA - SCREEN;
export const CLICK = 4;
export const SLOTS = 4;
export const LIVES = 3;
export const ROUNDS = 6;
export const SHOT_MS = 250;
export const RELOAD_MS = 1000;
/** How long an explosion's fire shows; its animation holds empty frames long after that. */
export const BOOM_MS = 400;
export const INTRO_MS = 2000;
/** After a hit, foes that arrive cost no life for this long: one moment must not take two. */
export const GRACE_MS = 1500;
/** How long "game over" stands alone, before the result shows and a press starts a new game. */
export const OVER_MS = 1800;
const MAX_COMBO = 5;

export type Kind = "bandit" | "dynamite" | "rider" | "vulture";
export type State = "title" | "intro" | "play" | "over";
export type Sound = "shot" | "hat" | "boom" | "reload" | "hurt" | "whistle" | "over" | "best";

export interface Foe {
  state: "idle" | "coming" | "boom";
  kind: Kind;
  speed: 0 | 1;
  hatless: boolean;
  /** Panorama x of the foe's middle. A vulture's moves. */
  x: number;
  /** When the foe's animation began, as if it had been played from its first frame. */
  since: number;
  /** When it reaches the player; a vulture is gone then. */
  arrives: number;
  /** The animation section to play. */
  section: string;
  /** Grows whenever the section has to start anew. */
  turn: number;
  /** Drawing order: foes that came later are farther away. */
  z: number;
}

const POINTS: Record<Kind, number> = { bandit: 100, dynamite: 150, rider: 250, vulture: 300 };
const HAT_POINTS = 50;
const VULTURE_MS = 5000;
const VULTURE_SPAN = 110;

export interface Wave {
  foes: number;
  alive: number;
  gap: number;
  spread: number;
  fast: number;
}

export function waveOf(n: number): Wave {
  return {
    foes: Math.min(24, 4 + n * 2),
    // One slot is left for the vulture; more at once also drops the display below 20 updates a second.
    alive: Math.min(SLOTS - 1, 2 + Math.floor((n - 1) / 2)),
    gap: Math.max(450, 1700 - n * 130),
    spread: Math.min(66, 24 + n * 9),
    fast: Math.max(0, Math.min(0.8, (n - 2) * 0.13)),
  };
}

function kindOf(wave: number, roll: number): Exclude<Kind, "vulture"> {
  // Each newcomer is rare in its first wave.
  if (wave >= 3 && roll < (wave === 3 ? 0.12 : 0.25)) return "rider";
  if (wave >= 2 && roll < (wave === 2 ? 0.25 : wave === 3 ? 0.35 : 0.5)) return "dynamite";
  return "bandit";
}

/** Milliseconds a foe takes from the horizon to the player. */
export function travel(f: Foe): number {
  return f.kind === "vulture" ? VULTURE_MS : foes.kinds[f.kind].frames[f.speed]! * foes.frameMs;
}

/** 0 at the horizon, 1 at the player. */
export function progress(f: Foe, now: number): number {
  return Math.max(0, Math.min(1, (now - f.since) / travel(f)));
}

/** Half the foe's width on the display right now, in pixels. */
export function halfWidth(f: Foe, now: number): number {
  if (f.kind === "vulture") return 5;
  return foes.kinds[f.kind].width / 2 / (foes.far - (foes.far - 1) * progress(f, now));
}

export class Game {
  state: State = "title";
  readonly foes: Foe[] = [];
  view = MAX_VIEW / 2;
  lives = LIVES;
  rounds = ROUNDS;
  score = 0;
  wave = 0;
  combo = 0;
  paused = false;
  /** The best score so far, and whether the game that just ended set it. */
  best = 0;
  newBest = false;
  /** When the game ended. */
  overAt = 0;
  /** When the last shot was fired and the last damage taken, for the flashes. */
  shotAt = -1e9;
  hurtAt = -1e9;
  /** Where the last damage came from: left of the view, within it, or right of it. */
  hurtSide: -1 | 0 | 1 = 0;
  private aim = MAX_VIEW / 2;
  private reloadAt = 0;
  private left = 0;
  private nextAt = 0;
  private introUntil = 0;
  private vultureAt = 0;
  private count = 0;
  private pausedAt = 0;
  private cheered = false;
  private readonly random: () => number;
  private readonly emit: (sound: Sound) => void;

  constructor(random: () => number, emit: (sound: Sound) => void) {
    this.random = random;
    this.emit = emit;
    for (let i = 0; i < SLOTS; i++)
      this.foes.push({ state: "idle", kind: "bandit", speed: 0, hatless: false, x: 0, since: 0, arrives: 0, section: "", turn: 0, z: 1 });
  }

  start(now: number): void {
    this.lives = LIVES;
    this.rounds = ROUNDS;
    this.reloadAt = 0;
    this.score = 0;
    this.wave = 0;
    this.combo = 0;
    this.count = 0;
    this.paused = false;
    this.newBest = false;
    this.aim = MAX_VIEW / 2;
    this.nextWave(now);
  }

  /** The wheel: one click turns the player by a few pixels. */
  turn(clicks: number): void {
    if (this.paused) return;
    this.aim = Math.max(0, Math.min(MAX_VIEW, this.aim + clicks * CLICK));
  }

  /** Start or the wheel's push. `view` is what the display shows, so that a hit is what the player saw. */
  press(now: number, view: number = this.view): void {
    if (this.paused) return this.resume(now);
    if (this.state === "title") return this.start(now);
    if (this.state === "over") {
      // A trigger finger still busy from the fight must not skip the result.
      if (now - this.overAt >= OVER_MS) this.start(now);
      return;
    }
    this.shoot(now, view);
  }

  pause(now: number): void {
    if (this.paused || (this.state !== "play" && this.state !== "intro")) return;
    this.paused = true;
    this.pausedAt = now;
  }

  /** Moves everything to its time. Call it before every frame. */
  step(now: number): void {
    if (this.paused) return;
    this.glide();
    if (this.state === "over") {
      if (this.newBest && !this.cheered && now - this.overAt >= OVER_MS) {
        this.cheered = true;
        this.emit("best");
      }
      return;
    }
    if (this.reloadAt > 0 && now >= this.reloadAt) {
      this.reloadAt = 0;
      this.rounds = ROUNDS;
    }
    if (this.state === "intro" && now >= this.introUntil) {
      this.state = "play";
      this.nextAt = now;
    }
    let idle = 0;
    for (let i = 0; i < SLOTS; i++) {
      const f = this.foes[i]!;
      if (f.state === "boom" && now - f.since >= BOOM_MS) f.state = "idle";
      if (f.state === "idle") idle++;
      if (f.state !== "coming") continue;
      if (f.kind === "vulture") f.x = this.vultureX(f, now);
      if (now < f.arrives) continue;
      if (f.kind === "vulture") f.state = "idle";
      else this.hurt(f, now);
      if (this.lives === 0) return;
    }
    if (this.state !== "play") return;
    if (this.left === 0) {
      if (idle === SLOTS) this.nextWave(now);
    } else if (idle > 0 && (now >= this.nextAt || (this.vultureAt > 0 && now >= this.vultureAt))) this.spawn(now);
  }

  /** The foe that is nearest to arriving outside the view on the given side, as 0 (none) to 1 (about to arrive). */
  danger(side: -1 | 1, now: number): number {
    let worst = 0;
    for (const f of this.foes) {
      if (f.state !== "coming" || f.kind === "vulture") continue;
      const out = side < 0 ? f.x < this.view : f.x >= this.view + SCREEN;
      if (out) worst = Math.max(worst, 0.01 + progress(f, now) * 0.99);
    }
    return worst;
  }

  get multiplier(): number {
    return Math.min(MAX_COMBO, 1 + Math.floor(this.combo / 5));
  }

  private glide(): void {
    const d = this.aim - this.view;
    this.view += Math.abs(d) <= 2 ? d : Math.trunc(d * 0.6);
  }

  private nextWave(now: number): void {
    this.wave += 1;
    if (this.wave > 1 && this.wave % 3 === 1 && this.lives < LIVES) this.lives += 1;
    const w = waveOf(this.wave);
    this.state = "intro";
    this.introUntil = now + INTRO_MS;
    this.left = w.foes;
    this.vultureAt = this.introUntil + 2500 + this.random() * 6000;
    this.rounds = ROUNDS;
    this.reloadAt = 0;
    for (const f of this.foes) f.state = "idle";
    this.emit("whistle");
  }

  private spawn(now: number): void {
    const w = waveOf(this.wave);
    const free = this.foes.find((f) => f.state === "idle");
    if (!free) return;
    if (this.vultureAt > 0 && now >= this.vultureAt && this.left > 0) {
      this.vultureAt = 0;
      this.place(free, "vulture", 0, 0, now);
      free.hatless = this.random() < 0.5; // for a vulture: flies right to left
      free.x = this.vultureX(free, now);
      return;
    }
    if (this.left === 0 || now < this.nextAt) return;
    let alive = 0;
    for (const f of this.foes) if (f.state === "coming" && f.kind !== "vulture") alive++;
    if (alive >= w.alive) return;
    let x = 0;
    for (let tries = 0; tries < 6; tries++) {
      x = Math.round(PANORAMA / 2 + (this.random() * 2 - 1) * w.spread);
      if (this.foes.every((f) => f.state !== "coming" || Math.abs(f.x - x) >= 14)) break;
    }
    this.place(free, kindOf(this.wave, this.random()), this.random() < w.fast ? 1 : 0, x, now);
    this.left -= 1;
    this.nextAt = now + w.gap * (0.7 + this.random() * 0.6);
  }

  private place(f: Foe, kind: Kind, speed: 0 | 1, x: number, now: number): void {
    f.state = "coming";
    f.kind = kind;
    f.speed = speed;
    f.hatless = false;
    f.x = x;
    f.z = Math.max(1, 900 - ++this.count);
    this.play(f, 0, now);
  }

  /** Starts the foe's animation at the section nearest to `elapsed`, and sets its clock to match. */
  private play(f: Foe, elapsed: number, now: number): void {
    f.turn += 1;
    if (f.kind === "vulture") {
      f.section = "v";
      f.since = now - elapsed;
      f.arrives = f.since + VULTURE_MS;
      return;
    }
    const k = foes.kinds[f.kind];
    const part = Math.min(Math.round(elapsed / foes.frameMs / foes.step), Math.ceil(k.frames[f.speed]! / foes.step) - 1);
    f.section = `${k.code}${f.speed}${f.hatless ? "x" : ""}_${part}`;
    f.since = now - part * foes.step * foes.frameMs;
    f.arrives = f.since + travel(f);
  }

  private vultureX(f: Foe, now: number): number {
    const along = progress(f, now) * VULTURE_SPAN - VULTURE_SPAN / 2;
    return Math.round(PANORAMA / 2 + (f.hatless ? -along : along));
  }

  private explode(f: Foe, now: number): void {
    const near = f.kind === "vulture" ? 0.6 : progress(f, now);
    f.state = "boom";
    f.section = `x${near > 0.85 ? 2 : near > 0.5 ? 1 : 0}`;
    f.since = now;
    f.turn += 1;
  }

  private shoot(now: number, view: number): void {
    if (this.reloadAt > 0 || now - this.shotAt < SHOT_MS) return;
    this.shotAt = now;
    this.rounds -= 1;
    const empty = this.rounds === 0;
    if (empty) this.reloadAt = now + RELOAD_MS;

    const at = view + CENTER;
    let target: Foe | null = null;
    for (const f of this.foes) {
      if (f.state !== "coming" || Math.abs(f.x - at) > halfWidth(f, now) + 1) continue;
      if (!target || this.before(f, target, now)) target = f;
    }
    if (!target) {
      this.combo = 0;
      this.emit(empty ? "reload" : "shot");
      return;
    }
    this.combo += 1;
    if (target.kind === "rider" && !target.hatless) {
      target.hatless = true;
      this.score += HAT_POINTS * this.multiplier;
      this.play(target, now - target.since, now);
      this.emit("hat");
      return;
    }
    this.score += POINTS[target.kind] * this.multiplier;
    this.explode(target, now);
    this.emit("boom");
  }

  /** Whether a shot that could hit both takes `a`: the one closer to the player, and a vulture last. */
  private before(a: Foe, b: Foe, now: number): boolean {
    if (a.kind === "vulture") return false;
    if (b.kind === "vulture") return true;
    return progress(a, now) > progress(b, now);
  }

  private hurt(f: Foe, now: number): void {
    this.explode(f, now);
    if (now - this.hurtAt < GRACE_MS) return;
    this.hurtAt = now;
    this.hurtSide = f.x < this.view ? -1 : f.x >= this.view + SCREEN ? 1 : 0;
    this.combo = 0;
    this.lives -= 1;
    if (this.lives > 0) return this.emit("hurt");
    this.state = "over";
    this.overAt = now;
    this.cheered = false;
    this.newBest = this.score > this.best;
    if (this.newBest) this.best = this.score;
    for (const other of this.foes) other.state = "idle";
    this.emit("over");
  }

  private resume(now: number): void {
    const gap = now - this.pausedAt;
    this.paused = false;
    this.shotAt += gap;
    this.hurtAt += gap;
    this.nextAt += gap;
    this.introUntil += gap;
    if (this.reloadAt > 0) this.reloadAt += gap;
    if (this.vultureAt > 0) this.vultureAt += gap;
    for (const f of this.foes) {
      if (f.state === "coming") this.play(f, this.pausedAt - f.since, now);
      else f.state = "idle";
    }
  }
}
