/* Build 62: the alerts job — what it finds, what it has already said, the
 * notification, and that it prints no company. TEST companies only. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as A from '../tools/alerts.mjs';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  — ' + JSON.stringify(x) : '')); } };
const NOW = new Date('2026-12-22T03:30:00Z');
const cfg = { v: 1, vapid: { publicKey: 'p', privateKey: 'TESTSECRET' }, sub: {}, want: { targets: true, news: true, flags: true }, items: [
  { s: 'TSTA', n: 'Testa Motors Ltd', kinds: ['held', 'call'], rating: 'Buy', target: 500, bear: 300 },
  { s: 'TSTB', n: 'Testb Finance Limited', kinds: ['watch', 'call'], rating: 'Sell', target: 90, bear: 60 },
  { s: 'TSTC', n: 'Testc Power', kinds: ['held'] },
  { s: 'TSTD', n: 'Testd Pharma', kinds: ['watch'] }] };
const uni = { rows: [{ s: 'TSTA', px: 512, flags: [] }, { s: 'TSTB', px: 55, flags: ['highDebt'] }, { s: 'TSTC', px: 40, flags: ['promoterDown', 'stale'] }, { s: 'TSTD', px: 10, flags: ['loss'] }] };
const news = { items: [
  { title: 'Testa Motors wins a big order', link: 'https://example.com/a', firstSeen: '2026-12-21T20:00:00Z' },
  { title: 'Testd Pharma results next week', link: 'https://example.com/d', firstSeen: '2026-12-19T20:00:00Z' },
  { title: 'TSTC shares jump', link: 'https://example.com/c', firstSeen: '2026-12-22T01:00:00Z' },
  { title: 'Market closes flat', link: 'https://example.com/m', firstSeen: '2026-12-22T01:00:00Z' }] };
const ev = A.events(cfg, uni, news, { now: NOW });
const kinds = (k) => ev.filter((e) => e.kind === k).map((e) => e.key.split(':')[1]).join();
ok(kinds('target') === 'TSTA,TSTB', 'targets: a Buy above its target, a Sell below its target', kinds('target'));
ok(kinds('bear') === 'TSTB', 'below the bear case');
ok(kinds('flag') === 'TSTC', 'red flags for held companies only, not "stale"', kinds('flag'));
ok(kinds('news') === 'TSTA,TSTC', 'news in the last 36 hours that names the company (by name or symbol)', kinds('news'));
ok(ev.find((e) => e.kind === 'target').line === 'TSTA at ₹512: reached the target ₹500 (Buy)', 'the line says what happened', ev[0].line);
ok(A.mentions({ title: 'Tata Steel up' }, { s: 'TATASTEEL', n: 'Tata Steel Limited' }) && !A.mentions({ title: 'Tata Motors up' }, { s: 'TATASTEEL', n: 'Tata Steel Limited' }), 'a name matches whole words only');

const sent = {};
let todo = A.unsent(ev, sent, cfg.vapid.privateKey, { now: NOW });
ok(todo.length === ev.length, 'nothing sent yet: all new');
for (const e of todo) sent[A.hashKey(cfg.vapid.privateKey, e.key)] = NOW.getTime();
ok(A.unsent(ev, sent, cfg.vapid.privateKey, { now: new Date(NOW.getTime() + 864e5) }).length === 0, 'the next day: nothing said twice');
ok(A.unsent(ev, sent, cfg.vapid.privateKey, { now: new Date(NOW.getTime() + 31 * 864e5) }).every((e) => e.kind !== 'news') && A.unsent(ev, sent, cfg.vapid.privateKey, { now: new Date(NOW.getTime() + 31 * 864e5) }).length === 4, 'after 30 days a standing target or flag is said again, news never');
ok(!Object.keys(sent).some((k) => /TST/.test(k)), 'the memory holds keyed hashes, no company');

const n = A.notification(todo);
ok(n.title === '6 alerts · Investment Analyst' && n.body.split('\n').length === 5 && /and 2 more/.test(n.body) && /^TSTA at ₹512: reached the target/.test(n.body) && !/in the news/.test(n.body), 'one notification: targets first, four lines and "and 2 more"', n);
ok(A.notification([]) === null && /Test: alerts are working\. 4 companies/.test(A.notification([], { test: true, watched: 4 }).body), 'nothing new: no notification; a test says it works');

/* the job itself: counts only in its log */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alerts-')), data = fs.mkdtempSync(path.join(os.tmpdir(), 'alertsdata-'));
fs.mkdirSync(path.join(data, 'universe')); fs.mkdirSync(path.join(data, 'news'));
fs.writeFileSync(path.join(data, 'universe', 'index.json'), JSON.stringify(uni)); fs.writeFileSync(path.join(data, 'news', 'index.json'), JSON.stringify(news));
const run = (env) => execFileSync(process.execPath, [new URL('../tools/alerts.mjs', import.meta.url).pathname], { env: { ...process.env, ALERTS_STATE: dir, ALERTS_DRY: 'yes', ALERTS_DATA: data, ALERTS_NOW: NOW.toISOString(), ...env }, encoding: 'utf8' });
let log = run({ ALERTS_CONFIG: '' });
ok(/not set up/.test(log), 'without the secret: says so and stops', log);
log = run({ ALERTS_CONFIG: JSON.stringify(cfg) });
ok(/alerts: 4 watched, 6 found, 6 new\./.test(log) && /dry run/.test(log) && !/TST|Testa|example\.com/.test(log), 'with it: counts only, no company or link in the log', log);
log = run({ ALERTS_CONFIG: JSON.stringify(cfg), ALERTS_TEST: 'yes' });
ok(/test/.test(log) && !/TST/.test(log), 'a test run');
const wf = fs.readFileSync(new URL('../.github/workflows/alerts.yml', import.meta.url), 'utf8');
ok(/secrets\.ALERTS_CONFIG/.test(wf) && /contents: read/.test(wf) && !/git (add|commit|push)/.test(wf) && /actions\/cache/.test(wf), 'the workflow reads the secret, cannot write the repository, keeps its memory in the cache');
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
