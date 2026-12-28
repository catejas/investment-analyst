/* Build 64: the Scheme Type Screen ranks on the period clicked (6 M, 1 Y,
 * 3 Y, 5 Y or All) and its table fits a phone without sideways scrolling. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import * as F from '../src/core/funds.js';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const idx = JSON.parse(fs.readFileSync(new URL('../data/funds/index.json', import.meta.url), 'utf8'));
console.log('\nThe engine');
const all = F.scoreTypes(idx.types, {});
for (const k of ['r6m', 'r1y', 'r3y', 'r5y']) {
  const R = F.scoreTypes(idx.types, { period: k }), E = R.filter((r) => r.eligible);
  const ret = E.map((r) => r.pillars.returns);
  ok(k + ': the returns pillar is that period\u2019s percentile, best scored first', E.every((r, i) => i === 0 || E[i - 1].score >= r.score) && R.every((r) => r.period === k) && Math.max(...ret) === 100);
}
const r6 = F.scoreTypes(idx.types, { period: 'r6m' }), r3 = F.scoreTypes(idx.types, { period: 'r3y' });
const topOf = (R) => F.topTypes(R, 5, ['equity']).map((r) => r.key).join();
ok('the equity Top 5 on 6 months differs from that on 3 years', topOf(r6) !== topOf(r3), [topOf(r6), topOf(r3)].join(' / '));
ok('All Periods is the blend, as before', topOf(F.scoreTypes(idx.types, {})) === topOf(all));

console.log('\nThe page, on a phone');
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('s')) { localStorage.setItem('eq.navTest', 'on'); localStorage.removeItem('eq.funds'); sessionStorage.setItem('s', '1'); } } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
await p.goto('http://127.0.0.1:8848/index.html#fundscreen');
await p.waitForFunction(() => document.querySelector('.ftbl.ftype'), null, { timeout: 15000 });
const fits = () => p.evaluate(() => [...document.querySelectorAll('#fundScreenBox .ftbl.ftype')].filter((t) => t.getBoundingClientRect().width > 0).every((t) => { const w = t.parentNode; return w.scrollWidth <= w.clientWidth + 1 && t.getBoundingClientRect().right <= innerWidth; }) && document.documentElement.scrollWidth <= innerWidth);
ok('the Top 5 table fits the screen, no sideways scroll', await fits());
ok('the Top button fits inside the table', await p.evaluate(() => [...document.querySelectorAll('.ftbl.ftype .fstar')].filter((x) => x.getBoundingClientRect().width).every((x) => x.getBoundingClientRect().right <= x.closest('table').getBoundingClientRect().right + 0.5)));
const shown = () => p.evaluate(() => [...document.querySelector('.ftbl.ftype').querySelectorAll('tr')].slice(1).map((r) => r.querySelector('.fstar').getAttribute('data-fk')));
const want = (k) => p.evaluate((kk) => { const R = EQ.funds.scoreTypes(FUND_INDEX.types.map((t) => Object.assign({}, t)), { plan: 'direct', period: kk || null }); return EQ.funds.topTypes(R, 5, ['equity']).map((r) => r.key); }, k);
for (const k of ['r6m', 'r1y', 'r3y', 'r5y']) {
  await p.click(`.rchips .fsper[data-v="${k}"]`); await p.waitForTimeout(250);
  const s = await shown(), w = await want(k);
  ok('tap ' + k + ': the Top 5 is the best five on ' + k + ', in its order', s.join() === w.join(), s.join() + ' vs ' + w.join());
  ok('   the ' + k + ' column is marked, the score labelled', await p.evaluate((kk) => { const th = [...document.querySelector('.ftbl.ftype tr').children]; const i = ['r6m', 'r1y', 'r3y', 'r5y'].indexOf(kk) + 2; return th[i].classList.contains('on') && /Score\s*\d? ?[MY]/.test(th[6].textContent.replace(/\s+/g, ' ')); }, k));
  ok('   still fits', await fits());
}
await p.click('.ftbl.ftype th .fsper[data-v="r6m"]'); await p.waitForTimeout(250);
ok('the column heading buttons rank too', (await shown()).join() === (await want('r6m')).join());
await p.click('.ftbl.ftype th.on .fsper'); await p.waitForTimeout(250);
ok('tapping the chosen period again goes back to All Periods', (await shown()).join() === (await want('')).join() && await p.evaluate(() => !FUNDS.screenPeriod));
await p.click('.rchips .fsper[data-v="r1y"]'); await p.waitForTimeout(250);
await p.reload(); await p.waitForFunction(() => document.querySelector('.ftbl.ftype'));
ok('the choice is kept', await p.evaluate(() => FUNDS.screenPeriod === 'r1y') && (await shown()).join() === (await want('r1y')).join());
ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
