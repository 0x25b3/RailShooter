/**
 * RailBench: measures what a BUSY Bar app can draw and compute, then shows live input.
 *
 * Phase one runs every test once and keeps the results in localStorage. Phase two moves a sprite with the
 * wheel and shows the last input, the draw rate and the time from an input to the answered draw. Back quits.
 */
import manifest from "./appmeta/manifest.json";
import "./animations/world.anim";
import "./animations/enemy.anim";
import "./animations/sheet.anim";
import "./images/dot.png";

const APP = manifest.id;
const API = `http://${__BUSY_ADDR__}/api`;
const W = 72;
const H = 16;
const CHARS = "abcdefghijklmnopqrstuvwxyzABCDEF";
const HEADERS = { "Content-Type": "application/json" };
const PREFIX = `{"application_name":"${APP}","priority":50,"elements":[`;

let stopped = false;
const results: Record<string, unknown> = {};

async function send(elements: string): Promise<void> {
  const r = await fetch(`${API}/display/draw`, { method: "POST", headers: HEADERS, body: `${PREFIX}${elements}]}` });
  if (!r.ok) throw new Error(`draw ${r.status}: ${await r.text()}`);
}
async function clear(): Promise<void> {
  await fetch(`${API}/display/draw`, { method: "DELETE", headers: HEADERS, body: `{"application_name":"${APP}"}` });
}
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const text = (id: string, x: number, y: number, s: string, display: string) =>
  `{"id":"${id}","type":"text","font":"small","display":"${display}","x":${x},"y":${y},"z_index":9,"color":"#FFFFFFFF","text":"${s}"}`;
const anim = (id: string, file: string, section: string, x: number, y: number, z: number) =>
  `{"id":"${id}","type":"animation","path":"animations/${file}.anim","section":"${section}","loop":true,"await_previous_end":true,"x":${x},"y":${y},"z_index":${z}}`;
const world = (x: number) => anim("w", "world", "run", x, 0, 0);

const PALETTE = (() => {
  let s = "";
  for (let i = 0; i < 32; i++) {
    const hex = (v: number) => (v < 16 ? "0" : "") + v.toString(16);
    s += `${CHARS[i]} c #${hex(i * 8)}${hex(40)}${hex(255 - i * 8)}\\n`;
  }
  return s;
})();
const xpm = (rows: string) =>
  `{"id":"x","type":"xpmbitmap","x":0,"y":0,"z_index":1,"data":"! XPM2\\n${W} ${H} 32 1\\n${PALETTE}${rows}"}`;

/** Runs `frame` n times and records milliseconds: average, fastest, slowest. */
async function measure(name: string, n: number, frame: (i: number) => void | Promise<void>): Promise<void> {
  if (stopped) return;
  let min = 1e9;
  let max = 0;
  const start = Date.now();
  let last = start;
  for (let i = 0; i < n && !stopped; i++) {
    const p = frame(i);
    if (p) await p;
    const now = Date.now();
    if (now - last < min) min = now - last;
    if (now - last > max) max = now - last;
    last = now;
  }
  const avg = (last - start) / n;
  results[name] = { n, avg: Math.round(avg * 100) / 100, min, max, fps: Math.round(10000 / avg) / 10 };
  console.log(`bench ${name}: ${avg} ms`);
  await pause(50);
}

const px = new Uint8Array(W * H);
const codes: number[] = new Array(W).fill(97);
const CODE = Array.from(CHARS, (c) => c.charCodeAt(0));

function gradient(t: number): void {
  let at = 0;
  for (let y = 0; y < H; y++) {
    const base = y * 2 + t;
    for (let x = 0; x < W; x++) px[at++] = (base + x) & 31;
  }
}
function encode(): string {
  let out = "";
  let at = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) codes[x] = CODE[px[at++]!]!;
    out += `${String.fromCharCode.apply(null, codes)}\\n`;
  }
  return out;
}

const objX = new Int32Array(50);
const objZ = new Int32Array(50);
const fX: number[] = [];
const fZ: number[] = [];
for (let i = 0; i < 50; i++) {
  objX[i] = (i * 37 - 900) << 4;
  objZ[i] = 256 + i * 90;
  fX.push(i * 3.7 - 90.5);
  fZ.push(1.5 + i * 0.35);
}
/** One over z in 16.16 fixed point, by z / 32. */
const RECIP = new Int32Array(256);
for (let i = 0; i < 256; i++) RECIP[i] = (65536 / (i + 1)) | 0;
let sink = 0;
const COS_I = 3547;
const SIN_I = 2048;
function projectFixed(): void {
  for (let i = 0; i < 50; i++) {
    const x = objX[i]!;
    const z = objZ[i]!;
    const rx = (x * COS_I - z * SIN_I) >> 12;
    const rz = (x * SIN_I + z * COS_I) >> 12;
    sink += 36 + ((rx * RECIP[(rz >> 5) & 255]!) >> 16);
  }
}
function projectFloat(): void {
  const c = 0.8660254;
  const s = 0.5;
  for (let i = 0; i < 50; i++) {
    const x = fX[i]!;
    const z = fZ[i]!;
    const rx = x * c - z * s;
    const rz = x * s + z * c;
    sink += 36 + (rx * 40.5) / (rz + 100.25);
  }
}

async function bench(): Promise<void> {
  // JavaScript alone.
  await measure("js_fill_1152", 10, (i) => gradient(i));
  await measure("js_encode_xpm", 10, () => void encode());
  await measure("js_project_fixed_50", 30, projectFixed);
  await measure("js_project_float_50", 30, projectFloat);

  // Draw requests alone.
  await clear();
  await measure("draw_text", 40, (i) => send(text("t", 0, 0, `N${i}`, "front")));
  gradient(0);
  const a = xpm(encode());
  gradient(9);
  const b = xpm(encode());
  await measure("draw_xpm_prebuilt", 40, (i) => send(i & 1 ? a : b));

  // The three variants the brief asks for: every pixel, plus 50 projections, fixed and float.
  await measure("full_pixels", 15, (i) => {
    gradient(i);
    return send(xpm(encode()));
  });
  await measure("full_pixels_fixed", 15, (i) => {
    gradient(i);
    projectFixed();
    return send(xpm(encode()));
  });
  await measure("full_pixels_float", 15, (i) => {
    gradient(i);
    projectFloat();
    return send(xpm(encode()));
  });

  // Whole rows picked from prebuilt text: scrolling without touching pixels.
  const rows: string[] = [];
  for (let i = 0; i < 32; i++) {
    for (let x = 0; x < W; x++) codes[x] = CODE[(i + x) & 31]!;
    rows.push(`${String.fromCharCode.apply(null, codes)}\\n`);
  }
  await measure("rows_prebuilt", 40, (i) => {
    let s = "";
    for (let y = 0; y < H; y++) s += rows[(y * 2 + i) & 31];
    return send(xpm(s));
  });

  // Sprites: the firmware plays, JavaScript only moves.
  await clear();
  await measure("move_1_image", 40, (i) => send(`{"id":"d","type":"image","path":"images/dot.png","x":${i},"y":1,"z_index":3}`));
  await clear();
  await measure("move_1_sheet", 40, (i) => send(anim("e0", "sheet", `s${i % 12}`, i, 1, 3)));
  const sprites = (n: number, i: number) => {
    let s = anim("e0", "enemy", "fly", i, 1, 3);
    for (let k = 1; k < n; k++) s += `,${anim(`e${k}`, "enemy", "fly", (i + k * 9) % 72, 1, 3)}`;
    return s;
  };
  await measure("move_4_anims", 40, (i) => send(sprites(4, i)));
  await measure("move_8_anims", 40, (i) => send(sprites(8, i)));
  await clear();
  await send(world(-72));
  await pause(300);
  await measure("world_still_text", 40, (i) => send(text("t", 0, 0, `N${i}`, "front")));
  await measure("world_moved", 40, (i) => send(world(-72 - (i % 40))));
  await measure("world_4_anims", 40, (i) => send(`${world(-72 - (i % 40))},${sprites(4, i)}`));
  await measure("world_4_anims_hud", 40, (i) =>
    send(`${world(-72 - (i % 40))},${sprites(4, i)},${text("h", 2, 30, `SCORE ${i}`, "back")}`));
  await measure("world_8_anims_hud", 40, (i) =>
    send(`${world(-72 - (i % 40))},${sprites(8, i)},${text("h", 2, 30, `SCORE ${i}`, "back")}`));

  // Two requests under way at once: does it raise the rate?
  let other: Promise<void> = Promise.resolve();
  await measure("two_in_flight", 40, async (i) => {
    const mine = send(`${world(-72 - (i % 40))},${sprites(4, i)}`);
    await other;
    other = mine;
  });
  await other;
  results["sink"] = sink;

  localStorage.setItem("results", JSON.stringify(results));
}

function main(): void {
  const report = (err: unknown) => console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
  let yaw = 0;
  let turns = 0;
  let last = "-";
  let inputAt = 0;
  let live = false;
  let dirty = true;
  let frames = 0;
  let since = 0;
  let fps = 0;
  let latency = 0;

  const unbind = listen("input", (event) => {
    if (event.key === "back") {
      if (event.action !== "short" || stopped) return;
      stopped = true;
      setTimeout(unbind, 0);
      return;
    }
    if (inputAt === 0) inputAt = Date.now();
    if (event.key === "encoder") {
      yaw += event.delta;
      turns += 1;
      last = `${event.action === "clockwise" ? "CW" : "CCW"}`;
    } else last = `${event.key} ${event.action}`;
    dirty = true;
  });

  async function liveLoop(): Promise<void> {
    await clear();
    since = Date.now();
    while (!stopped) {
      const at = inputAt;
      inputAt = 0;
      if (dirty || frames % 5 === 0) {
        dirty = false;
        await send(
          `${world(-72 - Math.max(-72, Math.min(72, yaw * 4)))},${anim("e0", "enemy", "fly", 28, 1, 3)},` +
            `${text("a", 2, 4, `in ${last} yaw ${yaw} n ${turns}`, "back")},${text("b", 2, 20, `fps ${fps} lat ${latency}ms`, "back")}`,
        );
      } else await send(world(-72 - Math.max(-72, Math.min(72, yaw * 4))));
      const now = Date.now();
      if (at > 0) {
        latency = now - at;
        console.error(`input ${last}: ${latency} ms`);
      }
      frames++;
      if (frames % 20 === 0) {
        fps = Math.round(200000 / (now - since)) / 10;
        since = now;
      }
    }
  }

  void (async () => {
    if (!live) await bench();
    live = true;
    await liveLoop();
    await clear();
  })().catch((err: unknown) => {
    report(err);
    results["error"] = String(err);
    stopped = true;
    setTimeout(unbind, 0);
  });
}

main();
