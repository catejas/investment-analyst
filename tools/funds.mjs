/* Weekly (Saturday 07:23 IST) and by hand: the mutual fund study's figures.
 *
 * 1. AMFI's NAVAll.txt: every scheme's code, name, fund house, SEBI category.
 * 2. For each open-ended growth scheme in the study (equity, hybrid, index
 *    funds and ETFs, debt; Direct and Regular), about five years of NAVs from
 *    mfapi.in, asked with a start date so only what is needed is sent.
 * 3. src/core/funds.js computes returns, risk, consistency, falls, and each
 *    fund against its scheme type's average; data/funds/ keeps the results
 *    (index.json, one file per scheme type), not the NAVs.
 *
 * Polite: an honest User-Agent, robots.txt obeyed, three requests at a time
 * with a pause, retries with a growing wait, a timeout on every request.
 *
 * Env: FUNDS_MODE=probe (report only), FUNDS_GROUPS=equity,hybrid (default
 * all four), FUNDS_LIMIT=n (schemes per type, for trials), FUNDS_OUT (folder).
 */
import fs from 'node:fs';
import path from 'node:path';
import { UA, robotsRules, robotsAllows } from './sources.mjs';
import * as F from '../src/core/funds.js';

const MODE = process.env.FUNDS_MODE || 'fetch';
const GROUPS = (process.env.FUNDS_GROUPS || 'equity,hybrid,index,debt').split(',').map((s) => s.trim()).filter(Boolean);
const LIMIT = +process.env.FUNDS_LIMIT || 0;
const OUT = process.env.FUNDS_OUT || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'funds');
const NAVALL = 'https://www.amfiindia.com/spages/NAVAll.txt';
const MFAPI = 'https://api.mfapi.in';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const robots = {};

async function allowed(url) {
  const u = new URL(url);
  if (!(u.host in robots)) {
    try { const r = await fetch(u.origin + '/robots.txt', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) }); robots[u.host] = r.ok ? robotsRules(await r.text()) : []; }
    catch { robots[u.host] = []; }
  }
  return robotsAllows(robots[u.host], u.pathname + u.search);
}
async function get(url, as = 'text', tries = 3) {
  if (!(await allowed(url))) throw new Error('robots.txt disallows ' + url);
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : 'text/plain' }, signal: AbortSignal.timeout(25000) });
      if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
      if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { final: true });
      return as === 'json' ? await r.json() : await r.text();
    } catch (e) { last = e; if (e.final) break; await sleep(2000 * (i + 1)); }
  }
  throw last;
}
async function pool(items, n, fn) {
  let i = 0; const out = new Array(items.length);
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); await sleep(300); } }));
  return out;
}
const isoDaysAgo = (d) => new Date(Date.now() - d * F.DAY).toISOString().slice(0, 10);

const t0 = Date.now();
console.log('Mutual fund study: ' + MODE + ', groups ' + GROUPS.join(', ') + (LIMIT ? ', ' + LIMIT + ' a type' : ''));
const RAW = await get(NAVALL);
if (MODE === 'probe') {
  const L = RAW.split(/\r?\n/);
  console.log('--- NAVAll.txt, first 12 lines ---'); L.slice(0, 12).forEach((x) => console.log('| ' + x));
  console.log('--- lines without ";" (headings), first 40 ---'); L.filter((x) => x.trim() && !x.includes(';')).slice(0, 40).forEach((x) => console.log('| ' + x));
  const H = new Map(); let cur = null;
  for (const x of L) { const t = x.trim(); if (!t) continue; if (!t.includes(';')) { if (/Schemes?\s*\(/i.test(t)) { cur = t; if (!H.has(cur)) H.set(cur, 0); } continue; } if (cur) H.set(cur, H.get(cur) + 1); }
  console.log('--- every scheme heading, with its line count ---'); for (const [h, n] of H) console.log('| ' + n + ' | ' + h);
}
const all = F.parseNavAll(RAW);
const study = F.studySchemes(all).filter((s) => GROUPS.includes(s.group));
const types = F.categoriesOf(study);
console.log(`NAVAll.txt: ${all.length} lines read, ${study.length} schemes in the study across ${types.length} scheme types`);
for (const [g, label] of F.GROUPS) {
  const T = types.filter((t) => t.group === g); if (!T.length) continue;
  console.log(`  ${label}: ` + T.map((t) => `${t.name} (${study.filter((s) => s.cat === t.key && s.plan === 'direct').length} D / ${study.filter((s) => s.cat === t.key && s.plan === 'regular').length} R)`).join(', '));
}
if (MODE === 'probe') {
  for (const s of study.slice(0, 3)) {
    const j = await get(`${MFAPI}/mf/${s.code}?startDate=${isoDaysAgo(5 * 365 + 60)}`, 'json');
    const m = F.schemeMetrics(j.data || []);
    console.log(`  ${s.code} ${s.name}: ${(j.data || []).length} NAVs, 1Y ${m && m.r1y}%, 3Y ${m && m.r3y}%, 5Y ${m && m.r5y}%; mfapi category "${j.meta && j.meta.scheme_category}"`);
  }
  console.log('probe done in ' + Math.round((Date.now() - t0) / 1000) + ' s');
  process.exit(0);
}

const work = [];
for (const t of types) { let L = study.filter((s) => s.cat === t.key); if (LIMIT) L = L.slice(0, LIMIT * 2); work.push(...L); }
const from = isoDaysAgo(5 * 365 + 60);
let done = 0, failed = 0;
await pool(work, 3, async (s) => {
  try { const j = await get(`${MFAPI}/mf/${s.code}?startDate=${from}`, 'json'); s.m = F.schemeMetrics(j.data || []); }
  catch (e) { s.m = null; s.why = String(e.message || e); failed++; }
  if (++done % 250 === 0) console.log(`  ${done}/${work.length} schemes (${failed} failed), ${Math.round((Date.now() - t0) / 1000)} s`);
});

/* stale schemes (no NAV for 10 days: wound up, merged) leave the study */
const latest = Math.max(...work.filter((s) => s.m).map((s) => Date.parse(s.m.asOf)));
for (const s of work) if (s.m && latest - Date.parse(s.m.asOf) > 10 * F.DAY) { s.why = 'no NAV since ' + s.m.asOf; s.m = null; }

fs.mkdirSync(OUT, { recursive: true });
const index = { schema: 'investment-analyst/funds-1', asOf: new Date(latest).toISOString().slice(0, 10), made: new Date().toISOString(), rf: F.RF,
  sources: ['AMFI NAVAll.txt (scheme list and categories)', 'mfapi.in (NAV history)'], schemes: 0, types: [] };
for (const t of types) {
  const L = F.dedupe(work.filter((s) => s.cat === t.key && s.m));
  if (!L.length) continue;
  const idx = F.typeIndex(L.filter((s) => s.plan === 'direct'));
  for (const s of L) s.m.vs = F.versusType(s.m.weekly, idx);
  const stats = { direct: F.typeStats(L, 'direct'), regular: F.typeStats(L, 'regular') };
  const gap = F.planGap(L);
  const file = { schema: 'investment-analyst/funds-1', key: t.key, name: t.name, group: t.group, amfi: t.amfi, headings: t.headings, asOf: index.asOf, rf: F.RF, stats, gap,
    schemes: L.map((s) => ({ code: s.code, name: s.name, house: s.house, plan: s.plan, pair: s.pair, isin: s.isin, m: F.stripWorking(s.m) })) };
  fs.writeFileSync(path.join(OUT, t.key + '.json'), JSON.stringify(file));
  index.types.push({ key: t.key, name: t.name, group: t.group, amfi: t.amfi, headings: t.headings, schemes: L.length, houses: new Set(L.map((s) => s.house)).size, stats: { direct: slim(stats.direct), regular: slim(stats.regular) }, gap });
  index.schemes += L.length;
}
function slim(st) { if (!st) return null; const o = { ...st }; return o; }
index.failed = work.filter((s) => !s.m).map((s) => ({ code: s.code, name: s.name, why: s.why || 'too few NAVs' })).slice(0, 200);
index.failedCount = work.filter((s) => !s.m).length;
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
console.log(`Saved ${index.types.length} scheme types, ${index.schemes} schemes (as of ${index.asOf}); ${index.failedCount} left out; ${Math.round((Date.now() - t0) / 1000)} s`);
