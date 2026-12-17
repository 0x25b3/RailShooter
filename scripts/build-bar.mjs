#!/usr/bin/env node
/**
 * Builds an app folder with busy-cli and archives it without macOS file metadata (the bar unpacks that as `._*`
 * files, which made installs stop halfway).
 *
 *     node scripts/build-bar.mjs bench     # → bench/dist/<id>.tgz
 */
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = join(ROOT, process.argv[2] ?? ".");
const { id } = JSON.parse(readFileSync(join(app, "src", "appmeta", "manifest.json"), "utf8"));
const dist = join(app, "dist");

execFileSync(process.execPath, [join(ROOT, "node_modules/@busy-app/cli/dist/index.js"), "build", "--emit", "dir"], {
  cwd: app,
  stdio: ["ignore", "inherit", "inherit"],
});
const flags = process.platform === "darwin" ? ["--no-xattrs", "--no-mac-metadata"] : [];
execFileSync("tar", [...flags, "-czf", join(dist, `${id}.tgz`), "-C", dist, id], {
  env: { ...process.env, COPYFILE_DISABLE: "1" },
});
rmSync(join(dist, id), { recursive: true, force: true });
console.log(`${join(dist, id)}.tgz`);
