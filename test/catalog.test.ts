import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));

test("the catalog entry stays within the catalog's limits", () => {
  const c = JSON.parse(read("catalog.json").toString()) as {
    short_description: string;
    changelog: string;
    controls: Record<string, string>;
    screenshots: string[];
  };
  const within = (s: string, min: number, max: number) => assert.ok(s.length >= min && s.length <= max, `${s.length}: ${s.slice(0, 60)}`);
  within(c.short_description, 10, 120);
  within(c.changelog, 10, 4000);
  within(read("CATALOG.md").toString(), 50, 4000);
  for (const [key, s] of Object.entries(c.controls)) {
    assert.ok(["start", "encoder", "ok", "back"].includes(key));
    within(s, 2, 120);
  }
  assert.ok(c.screenshots.length >= 1 && c.screenshots.length <= 10);
  for (const path of c.screenshots) {
    const png = read(path);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [72, 16], path);
  }
});
