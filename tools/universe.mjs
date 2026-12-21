#!/usr/bin/env node
/* Build 58: every company file in data/filings -> data/universe/index.json, one
 * row a company with its ratios, scores and red flags (src/core/universe.js).
 * Once a week it also keeps a snapshot of the scores and prices in
 * data/universe/history/, so the scores can be tested against what followed
 * (doc 67, item 6). Run by the filings workflow after each fetch. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { universeFile } from '../src/core/universe.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const IN = path.join(ROOT, 'data', 'filings'), OUT = path.join(ROOT, 'data', 'universe'), HIST = path.join(OUT, 'history');
const files = fs.readdirSync(IN).filter((f) => /^[A-Z0-9&_-]+\.json$/.test(f)).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8')); } catch { return null; } }).filter(Boolean);
const u = universeFile(files);
fs.mkdirSync(HIST, { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(u));
const priced = u.rows.filter((r) => r.px != null).length, scored = u.rows.filter((r) => r.score != null).length;
console.log(`universe: ${u.count} companies, ${priced} priced, ${scored} scored.`);
const snaps = fs.readdirSync(HIST).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
const last = snaps.length ? Date.parse(snaps[snaps.length - 1].slice(0, 10)) : 0;
if (Date.now() - last > 6 * 864e5 && scored) {
  const day = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(HIST, day + '.json'), JSON.stringify({ asOf: u.asOf,
    rows: u.rows.filter((r) => r.score != null).map((r) => ({ s: r.s, px: r.px, score: r.score, q: r.quality, v: r.valuation, m: r.momentum, sec: r.sec })) }));
  console.log('weekly snapshot kept: ' + day);
}
/* Build 61: the list of snapshots, for the app's backtest of the score. */
const all = fs.readdirSync(HIST).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().map((f) => f.slice(0, 10));
fs.writeFileSync(path.join(HIST, 'list.json'), JSON.stringify({ dates: all }));
