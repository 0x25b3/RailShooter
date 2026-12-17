#!/usr/bin/env node
/** Prints what RailBench measured, from the app's localStorage on the bar. */
const base = `http://${process.env.BUSY_ADDR ?? "192.168.178.101"}/api`;
const r = await fetch(`${base}/storage/read?path=/ext/apps_data/jsrunner/io.github.0x25b3.railbench.localstorage.json`);
const t = await r.text();
if (!r.ok) throw new Error(`${r.status} ${t}`);
const store = JSON.parse(t);
const results = JSON.parse(store.results ?? store.data?.results);
for (const [k, v] of Object.entries(results)) console.log(k.padEnd(22), JSON.stringify(v));
