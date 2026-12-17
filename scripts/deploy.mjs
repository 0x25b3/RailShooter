#!/usr/bin/env node
/**
 * Installs and starts a built app on the bar: quit → stage → install → launch, then checks what is running.
 *
 *     node scripts/deploy.mjs bench
 *
 * BUSY_ADDR: the bar's address (default 10.0.4.20, the bar over USB). BUSY_API_KEY: only with password protection on.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = join(ROOT, process.argv[2] ?? ".");
const { id } = JSON.parse(readFileSync(join(app, "src", "appmeta", "manifest.json"), "utf8"));
const base = `http://${process.env.BUSY_ADDR ?? "10.0.4.20"}/api`;
const key = process.env.BUSY_API_KEY;

async function call(method, path, body) {
  const headers = { ...(key && { "X-API-Token": key }), ...(body && { "Content-Type": "application/octet-stream" }) };
  const r = await fetch(base + path, { method, headers, body, signal: AbortSignal.timeout(60_000) });
  const text = await r.text();
  console.log(`${method} ${path} → ${r.status} ${text.slice(0, 200)}`);
  return { ok: r.ok, status: r.status, json: () => JSON.parse(text) };
}
const must = async (...args) => {
  const r = await call(...args);
  if (!r.ok) throw new Error("stopped: the bar refused the step above");
  return r;
};

await call("POST", "/apps/quit"); // 409 when nothing runs
const staged = (await must("POST", "/apps/stage", readFileSync(join(app, "dist", `${id}.tgz`)))).json();
await must("POST", `/apps/install?install_key=${staged.install_key}`);
await must("POST", `/apps/launch?app_id=${encodeURIComponent(id)}`);
await new Promise((r) => setTimeout(r, 1500));
await call("GET", "/apps/running");
