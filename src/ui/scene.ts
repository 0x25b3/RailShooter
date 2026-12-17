/**
 * Turns the game into display elements. Every element keeps its id for the whole run; what is not needed is parked off
 * the display, where the firmware does not play it. `changes()` gives only what differs from the last call.
 *
 * This runs for every frame on a slow interpreter, where building text is what costs: so what has not changed is found
 * by comparing numbers, and turning only puts a new x between two ready pieces of text.
 */
import { CENTER, Game, LIVES, OVER_MS, ROUNDS, SCREEN, SLOTS, type Foe } from "../lib/game.ts";

const PARKED = -200;
const FOE_HALF = 10;
const FLASH_MS = 160;
const HURT_MS = 450;
/** How much of the display turns red on the side that damage came from. */
const HURT_WIDTH = 26;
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

/** Arrow colors by level, from far away to about to arrive. */
const ARROW = ["#FFE060", "#FFE060", "#FF9020", "#FF2020", "#FFFFFF"];

/** An arrow that points out of the display, with a dark rim to stand out from sand and sky; it grows with the level. */
function arrow(id: "left" | "right", level: number): string {
  const w = Math.min(5, level + 2);
  let rows = "";
  for (let y = 1 - w; y < w; y++) {
    const from = Math.abs(y);
    let r = "";
    for (let i = 0; i < w; i++) {
      const c = i < from ? "." : i === from || i === w - 1 ? "b" : "a";
      r = id === "left" ? r + c : c + r;
    }
    rows += `\\n${r}`;
  }
  return (
    `{"id":"${id}","type":"xpmbitmap","x":${level === 0 ? PARKED : id === "left" ? 0 : SCREEN - w},"y":${9 - w},"z_index":945,` +
    `"data":"! XPM2\\n${w} ${2 * w - 1} 3 1\\n. c none\\na c ${ARROW[level]}\\nb c #200810${rows}"}`
  );
}

/** What the message box says; a change of page is what makes it draw anew. */
type Page = "none" | "paused" | "title" | "titleBest" | "intro" | "over" | "score" | "record" | "recordDim" | "again";
const RESULT_MS = 3000;
const AGAIN_MS = 2000;
const BLINK_MS = 300;

function pageOf(game: Game, now: number): Page {
  if (game.paused) return "paused";
  if (game.state === "title") return game.best > 0 && now % 5000 < 2000 ? "titleBest" : "title";
  if (game.state === "intro") return "intro";
  if (game.state !== "over") return "none";
  const since = now - game.overAt - OVER_MS;
  if (since < 0) return "over";
  const at = since % (RESULT_MS + AGAIN_MS);
  if (at >= RESULT_MS) return "again";
  if (!game.newBest) return "score";
  return Math.floor(at / BLINK_MS) % 2 === 0 ? "record" : "recordDim";
}

const GOLD = "#FFD060FF";
const WHITE = "#FFFFFFFF";
const DUSK = "#180818D0";

/** Top line, its color, bottom line, its color, the box's color. */
function message(game: Game, page: Page): [string, string, string, string, string] {
  switch (page) {
    case "paused":
      return ["PAUSED", GOLD, "BACK: QUIT", WHITE, DUSK];
    case "title":
      return ["RAIL SHOOTER", GOLD, "PRESS START", WHITE, DUSK];
    case "titleBest":
      return ["RAIL SHOOTER", GOLD, `BEST ${game.best}`, WHITE, DUSK];
    case "intro":
      return [`WAVE ${game.wave}`, GOLD, game.wave === 1 ? "BANDITS!" : `${game.score}`, WHITE, DUSK];
    case "over":
      return ["GAME OVER", WHITE, `WAVE ${game.wave}`, "#FFB0A0FF", "#800810F0"];
    case "score":
      return [`SCORE ${game.score}`, WHITE, `BEST ${game.best}`, GOLD, "#180818F0"];
    case "record":
      return ["NEW BEST!", GOLD, `${game.score}`, WHITE, "#0C4020F0"];
    case "recordDim":
      return ["NEW BEST!", WHITE, `${game.score}`, WHITE, "#0C4020F0"];
    case "again":
      return ["PLAY AGAIN?", GOLD, "PRESS START", WHITE, "#180818F0"];
    default:
      return [" ", GOLD, " ", WHITE, DUSK];
  }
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
  private page: Page = "none";
  private frame = 0;
  private left = 0;
  private right = 0;

  /** The elements that changed since the last call, as JSON text; empty when nothing did. */
  changes(game: Game, now: number): string {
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
      const side = game.hurtSide;
      const x = side > 0 ? SCREEN - HURT_WIDTH : 0;
      this.add(box("hurt", hurt ? x : PARKED, 0, side === 0 ? SCREEN : HURT_WIDTH, 16, side === 0 ? "#FF000070" : "#FF0000D0", 946));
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
      this.left = this.edge("left", hidden ? 0 : game.danger(-1, now), fresh ? -1 : this.left);
      this.right = this.edge("right", hidden ? 0 : game.danger(1, now), fresh ? -1 : this.right);
    }

    const page = pageOf(game, now);
    if (fresh || page !== this.page) {
      this.page = page;
      this.add(`{"id":"cross","type":"image","path":"images/cross.png","x":${hidden ? PARKED : 33},"y":6,"z_index":930}`);
      const [top, topColor, bottom, bottomColor, back] = message(game, page);
      // After the game the box covers the whole display: there is nothing left to see behind it.
      const full = state === "over";
      this.add(box("shade", page === "none" ? PARKED : full ? 0 : 4, full ? 0 : 1, full ? SCREEN : 64, full ? 16 : 14, back, 955));
      // The font has two empty rows on top: the two lines fill rows 2 to 13, the middle of the display.
      this.add(text("top", top, 0, topColor));
      this.add(text("bottom", bottom, 7, bottomColor));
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

  /** Draws an arrow at the display's edge if its level changed; returns the level. Levels 3 and 4 take turns: it blinks. */
  private edge(id: "left" | "right", danger: number, last: number): number {
    const level = danger === 0 ? 0 : danger > 0.55 ? (last === 3 ? 4 : 3) : danger > 0.25 ? 2 : 1;
    if (level !== last) this.add(arrow(id, level));
    return level;
  }
}
