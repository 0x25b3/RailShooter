/**
 * Turns the game into display elements. Every element keeps its id for the whole run; what is not needed is parked off
 * the display, where the firmware does not play it. `changes()` gives only what differs from the last call.
 *
 * This runs for every frame on a slow interpreter, where building text is what costs: so what has not changed is found
 * by comparing numbers, and turning only puts a new x between two ready pieces of text.
 */
import { CENTER, Game, LIVES, ROUNDS, SCREEN, SLOTS, type Foe, type State } from "../lib/game.ts";

const PARKED = -200;
const FOE_HALF = 10;
const FLASH_MS = 160;
const HURT_MS = 220;
/** The marks for foes outside the view are looked at only every so many frames. */
const EDGE_EVERY = 4;

/** An animation as text around its x. `anew` starts the section; otherwise a playing one goes on where it is. */
function before(id: string, file: string, section: string, anew: boolean): string {
  return (
    `{"id":"${id}","type":"animation","path":"animations/${file}.anim","section":"${section}","loop":true,` +
    `"await_previous_end":${anew ? "false" : "true"},"x":`
  );
}
function after(y: number, z: number): string {
  return `,"y":${y},"z_index":${z}}`;
}
const WORLD = before("world", "world", "run", false);
const WORLD_END = after(0, 0);
const FLASH = before("flash", "flash", "go", true) + 31 + after(10, 940);
const NO_FLASH = before("flash", "flash", "go", false) + PARKED + after(10, 940);
function box(id: string, x: number, y: number, w: number, h: number, color: string, z: number): string {
  return (
    `{"id":"${id}","type":"rectangle","x":${x},"y":${y},"width":${w},"height":${h},"border_width":0,"radius":0,` +
    `"fill":"solid","fill_colors":["${color}"],"z_index":${z}}`
  );
}
function text(id: string, s: string, y: number, color: string): string {
  return (
    `{"id":"${id}","type":"text","font":"small","align":"top_mid","x":${s === " " ? PARKED : CENTER},"y":${y},"z_index":960,` +
    `"color":"${color}","text":"${s}"}`
  );
}

/** Three little hats and six cartridges as small bitmaps, one text for each count. */
function row(id: string, x: number, count: number, of: number, shape: readonly string[], gap: number, on: string): string {
  let rows = "";
  for (const line of shape) {
    let r = "";
    for (let i = 0; i < of; i++) {
      r += i < count ? line : line.replace(/a/g, "b");
      if (i < of - 1) r += ".".repeat(gap);
    }
    rows += `\\n${r}`;
  }
  const width = of * shape[0]!.length + (of - 1) * gap;
  return (
    `{"id":"${id}","type":"xpmbitmap","x":${x},"y":0,"z_index":950,` +
    `"data":"! XPM2\\n${width} ${shape.length} 3 1\\n. c none\\na c ${on}\\nb c #301038${rows}"}`
  );
}
const HAT = [".aa.", "aaaa"];
const CARTRIDGE = ["a", "a"];

function message(game: Game, best: number, showBest: boolean): [string, string] {
  if (game.paused) return ["PAUSED", "BACK: QUIT"];
  if (game.state === "title") return ["RAIL SHOOTER", showBest ? `BEST ${best}` : "PRESS START"];
  if (game.state === "over") return [best > 0 && game.score >= best ? "NEW BEST!" : "GAME OVER", `${game.score}`];
  if (game.state === "intro") return [`WAVE ${game.wave}`, game.wave === 1 ? "BANDITS!" : `${game.score}`];
  return [" ", " "];
}

export class Scene {
  private out = "";
  private fresh = true;
  private view = 0;
  private readonly turns: number[] = new Array<number>(SLOTS).fill(-1);
  private readonly xs: number[] = new Array<number>(SLOTS).fill(PARKED);
  private readonly starts: string[] = new Array<string>(SLOTS).fill("");
  private readonly ends: string[] = new Array<string>(SLOTS).fill("");
  private shot = -1e9;
  private flashOn = false;
  private hurtOn = false;
  private lives = -1;
  private rounds = -1;
  private state: State = "title";
  private paused = false;
  private showBest = false;
  private frame = 0;
  private left = 0;
  private right = 0;

  /** The elements that changed since the last call, as JSON text; empty when nothing did. */
  changes(game: Game, best: number, now: number): string {
    const fresh = this.fresh;
    this.fresh = false;
    this.out = "";
    const view = game.view;
    if (fresh || view !== this.view) {
      this.view = view;
      this.out = WORLD + -view + WORLD_END;
    }

    const state = game.state;
    const hidden = game.paused || state === "title" || state === "over";
    for (let i = 0; i < SLOTS; i++) {
      const f = game.foes[i]!;
      let x = PARKED;
      if (!hidden && f.state !== "idle") {
        x = f.x - view - FOE_HALF;
        if (x <= -2 * FOE_HALF || x >= SCREEN) x = PARKED;
      }
      if (f.turn !== this.turns[i]) this.begin(i, f, x);
      else if (x !== this.xs[i]) {
        this.xs[i] = x;
        this.add(this.starts[i]! + x + this.ends[i]!);
      }
    }

    if (game.shotAt !== this.shot) {
      this.shot = game.shotAt;
      this.flashOn = true;
      this.add(FLASH);
    } else if (this.flashOn && now - this.shot >= FLASH_MS) {
      this.flashOn = false;
      this.add(NO_FLASH);
    }
    const hurt = now - game.hurtAt < HURT_MS;
    if (fresh || hurt !== this.hurtOn) {
      this.hurtOn = hurt;
      this.add(box("hurt", hurt ? 0 : PARKED, 0, SCREEN, 16, "#FF000090", 920));
    }
    if (state !== "title") {
      if (game.lives !== this.lives) {
        this.lives = game.lives;
        this.add(row("lives", 0, game.lives, LIVES, HAT, 1, "#FFC850"));
      }
      if (game.rounds !== this.rounds) {
        this.rounds = game.rounds;
        this.add(row("rounds", 61, game.rounds, ROUNDS, CARTRIDGE, 1, "#FFE070"));
      }
    }
    if (fresh || ++this.frame % EDGE_EVERY === 0) {
      this.left = this.edge("left", 0, hidden ? 0 : game.danger(-1, now), fresh ? -1 : this.left);
      this.right = this.edge("right", SCREEN - 1, hidden ? 0 : game.danger(1, now), fresh ? -1 : this.right);
    }

    const showBest = state === "title" && best > 0 && now % 5000 < 2000;
    if (fresh || state !== this.state || game.paused !== this.paused || showBest !== this.showBest) {
      this.state = state;
      this.paused = game.paused;
      this.showBest = showBest;
      this.add(`{"id":"cross","type":"image","path":"images/cross.png","x":${hidden ? PARKED : 33},"y":6,"z_index":930}`);
      const [top, bottom] = message(game, best, showBest);
      this.add(box("shade", top === " " ? PARKED : 4, 1, 64, 14, "#180818D0", 955));
      this.add(text("top", top, 1, "#FFD060FF"));
      this.add(text("bottom", bottom, 8, "#FFFFFFFF"));
    }
    return this.out;
  }

  /** Forgets what is on the display, after a draw that failed. */
  reset(): void {
    this.fresh = true;
    this.lives = -1;
    this.rounds = -1;
    this.turns.fill(-1);
  }

  private add(element: string): void {
    this.out = this.out === "" ? element : this.out + "," + element;
  }

  /** The foe plays another section, or starts its section again. */
  private begin(i: number, f: Foe, x: number): void {
    this.turns[i] = f.turn;
    // A slot that no foe has used yet has nothing to play.
    if (f.section === "") return;
    const id = `foe${i}`;
    this.xs[i] = x;
    this.starts[i] = before(id, "foes", f.section, false);
    this.ends[i] = after(0, f.z);
    this.add(before(id, "foes", f.section, true) + x + this.ends[i]);
  }

  /** Draws a mark at the display's edge if its level changed; returns the level. */
  private edge(id: string, x: number, danger: number, last: number): number {
    const level = danger === 0 ? 0 : danger > 0.6 ? 3 : danger > 0.3 ? 2 : 1;
    if (level === last) return level;
    const color = level === 3 ? "#FF2020FF" : level === 2 ? "#FF9020FF" : "#FFE060FF";
    // The bar refuses a height of 0, even off the display.
    this.add(box(id, level === 0 ? PARKED : x, 8 - level, 1, Math.max(1, level * 2), color, 945));
    return level;
  }
}
