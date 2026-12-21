#!/usr/bin/env node
/* Build 62 (21-12-2026): alerts outside the app.
 *
 * Reads the sealed list from the ALERTS_CONFIG secret (set by the app:
 * Setup → Alerts on This Phone), checks it against the published figures
 * (data/universe) and the news (data/news), and sends one web-push
 * notification to his phone when something needs him.
 *
 * Privacy (the repository is public): no company, figure or address is
 * printed — the log has counts only — and nothing is written to the
 * repository. What was already sent is remembered in the job's cache, as
 * keyed hashes.
 *
 * Env: ALERTS_CONFIG (the secret), ALERTS_TEST=yes (send a test),
 * ALERTS_STATE (folder for the cache, default .alerts-state),
 * ALERTS_DRY=yes (work out the notification, do not send), ALERTS_NOW,
 * ALERTS_DATA (folder with universe/ and news/, for tests). */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { FLAG_TEXT } from '../src/core/universe.js';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const STATE_DIR = process.env.ALERTS_STATE || path.join(ROOT, '.alerts-state');
const NOW = process.env.ALERTS_NOW ? new Date(process.env.ALERTS_NOW) : new Date();
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

export function clean(n) { return String(n || '').replace(/\b(limited|ltd|india|industries|corporation|company|co)\b\.?/gi, ' ').replace(/[^A-Za-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
/* a headline names the company: its cleaned name, or its symbol (four letters or more) as a word */
export function mentions(item, it) {
  const t = ' ' + (item.title || '') + ' ' + (item.summary || '') + ' ';
  const nm = clean(it.n);
  if (nm && nm.length >= 4 && new RegExp('\\b' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+') + '\\b', 'i').test(t)) return true;
  if (it.s && it.s.length >= 4 && new RegExp('\\b' + it.s.replace(/[&]/g, '\\&') + '\\b').test(t)) return true;
  return false;
}
const money = (v) => '\u20b9' + (v >= 100 || Number.isInteger(v) ? Math.round(v).toLocaleString('en-IN') : v.toFixed(2));

/* Everything that needs him today: [{ key, line, kind }] */
export function events(cfg, uni, news, { now = NOW } = {}) {
  const rows = {}; for (const r of (uni && uni.rows) || []) rows[r.s] = r;
  const out = [];
  const since = now.getTime() - 36 * 3600e3;
  const fresh = ((news && news.items) || []).filter((x) => { const t = Date.parse(x.firstSeen || x.date || ''); return Number.isFinite(t) && t >= since && t <= now.getTime() + 3600e3; });
  for (const it of (cfg && cfg.items) || []) {
    const r = rows[it.s], px = r && typeof r.px === 'number' ? r.px : null, label = it.s;
    const want = (cfg.want || {});
    if (want.targets !== false && px != null) {
      if (typeof it.target === 'number' && it.target > 0) {
        const up = it.rating === 'Sell' || it.rating === 'Reduce' ? px <= it.target : px >= it.target;
        if (up) out.push({ kind: 'target', key: 'target:' + it.s + ':' + it.target, line: label + ' at ' + money(px) + ': reached the target ' + money(it.target) + (it.rating ? ' (' + it.rating + ')' : '') });
      }
      if (typeof it.bear === 'number' && it.bear > 0 && px <= it.bear) out.push({ kind: 'bear', key: 'bear:' + it.s + ':' + it.bear, line: label + ' at ' + money(px) + ': below the bear case ' + money(it.bear) });
    }
    if (want.flags !== false && r && Array.isArray(r.flags) && it.kinds && it.kinds.includes('held')) {
      for (const f of r.flags) if (f !== 'stale') out.push({ kind: 'flag', key: 'flag:' + it.s + ':' + f, line: label + ': ' + (FLAG_TEXT[f] || f) });
    }
    if (want.news !== false) {
      for (const x of fresh) if (mentions(x, it)) out.push({ kind: 'news', key: 'news:' + it.s + ':' + (x.link || x.title), line: label + ' in the news: ' + String(x.title || '').slice(0, 110) });
    }
  }
  return out;
}

/* already sent: keyed hashes with the day sent; a flag or target is said again after 30 days, news never */
export function hashKey(secret, key) { return crypto.createHmac('sha256', String(secret || 'x')).update(key).digest('base64url').slice(0, 22); }
export function unsent(evs, sent, secret, { now = NOW } = {}) {
  const day = 864e5;
  return evs.filter((e) => { const h = hashKey(secret, e.key), t = sent[h]; return !t || (e.kind !== 'news' && now.getTime() - t > 30 * day); });
}
export function notification(evs, { test = false, watched = 0 } = {}) {
  if (test) return { title: 'Investment Analyst', body: 'Test: alerts are working. ' + watched + ' companies are watched, checked at about 9 am and 6 pm.', url: './', tag: 'ia-test' };
  if (!evs.length) return null;
  const order = { target: 0, bear: 1, flag: 2, news: 3 };
  const L = evs.slice().sort((a, b) => order[a.kind] - order[b.kind]);
  const lines = L.slice(0, 4).map((e) => e.line);
  if (L.length > 4) lines.push('and ' + (L.length - 4) + ' more \u2014 open the app');
  return { title: L.length + ' alert' + (L.length === 1 ? '' : 's') + ' \u00b7 Investment Analyst', body: lines.join('\n'), url: './', tag: 'ia-alerts' };
}

async function main() {
  const raw = process.env.ALERTS_CONFIG || '';
  if (!raw.trim()) { console.log('alerts: not set up (no ALERTS_CONFIG secret). Turn them on in the app: Setup \u2192 Alerts on This Phone.'); return; }
  let cfg; try { cfg = JSON.parse(raw); } catch { console.log('alerts: the sealed list could not be read; turn alerts on again in the app.'); process.exitCode = 1; return; }
  const DATA = process.env.ALERTS_DATA || path.join(ROOT, 'data');
  const uni = read(path.join(DATA, 'universe', 'index.json'), { rows: [] });
  const news = read(path.join(DATA, 'news', 'index.json'), { items: [] });
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const stateFile = path.join(STATE_DIR, 'sent.json'), sent = read(stateFile, {});
  const secret = cfg.vapid && cfg.vapid.privateKey;
  const test = /^(yes|true|1)$/i.test(process.env.ALERTS_TEST || '');
  const all = events(cfg, uni, news), todo = test ? [] : unsent(all, sent, secret);
  const note = notification(todo, { test, watched: (cfg.items || []).length });
  console.log(`alerts: ${(cfg.items || []).length} watched, ${all.length} found, ${todo.length} new${test ? ', test' : ''}.`);
  if (!note) return;
  if (/^(yes|true|1)$/i.test(process.env.ALERTS_DRY || '')) { console.log('alerts: dry run, nothing sent.'); return; }
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(cfg.vapid.subject || 'https://catejas.github.io/investment-analyst/', cfg.vapid.publicKey, cfg.vapid.privateKey);
  try {
    await webpush.sendNotification(cfg.sub, JSON.stringify(note), { TTL: 12 * 3600, urgency: 'normal' });
    for (const e of todo) sent[hashKey(secret, e.key)] = NOW.getTime();
    /* keep the memory small: drop entries older than 90 days */
    for (const [k, t] of Object.entries(sent)) if (NOW.getTime() - t > 90 * 864e5) delete sent[k];
    fs.writeFileSync(stateFile, JSON.stringify(sent));
    console.log('alerts: notification sent.');
  } catch (e) {
    const code = e && e.statusCode;
    console.log('alerts: the phone did not take the notification (' + (code || 'error') + ').' + (code === 404 || code === 410 ? ' Its push address has expired: turn alerts on again in the app.' : ''));
    process.exitCode = code === 404 || code === 410 ? 0 : 1;
  }
}
if (import.meta.url === 'file://' + process.argv[1]) main();
