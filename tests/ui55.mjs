/* Build 55 (Tejas's screenshots, 14-12-2026): ranks 1–5 in place of stars, an
 * approved Top 5 that holds while the weekly study moves, folded report groups,
 * the Score Card Workbench in its own box, the lone Equity tile centred, the
 * bar's colour carried under it, and the Coverage table without a Results column. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); localStorage.setItem('eq.foldTest', 'on'); } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2200);
await p.waitForFunction(() => window.EQ && window.go);

console.log('\nEquity Research and the bar');
ok('Top 3 Companies no longer stands alone: the Screener (build 59) shares its row', await p.evaluate(() => { const t = document.querySelector('#tab-equity [data-go="top3companies"]'), s = document.querySelector('#tab-equity .lrow[data-go="screener"]');
  const a = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return Math.abs(a.top - b.top) < 2 && Math.abs(a.width - b.width) < 4 && a.width < t.parentNode.getBoundingClientRect().width / 2 + 4; }));
ok('the bar’s colour runs on below it', await p.evaluate(() => { const a = getComputedStyle(document.querySelector('.bottombar'), '::after'); return a.content !== 'none' && a.top !== 'auto' && a.backgroundColor === getComputedStyle(document.querySelector('.bottombar')).backgroundColor; }));
ok('the Coverage table has no Results column; the date sits under the company', await p.evaluate(() => { renderCoverage(); return !/<th>Results<\/th>/.test(document.getElementById('coverageBox').innerHTML); }));

console.log('\nMutual funds: ranks, and an approval that holds');
await p.evaluate(() => go('fundscreen')); await p.waitForFunction(() => document.querySelector('#fundScreenBox .fstar'), null, { timeout: 30000 });
const nums = await p.evaluate(() => [...document.querySelectorAll('#fundScreenBox .fstar.on')].map((x) => x.textContent).join(','));
ok('the Top 5 carries ranks 1 to 5, not stars', nums === '1,2,3,4,5' && !/[★☆]/.test(await p.evaluate(() => document.getElementById('fundScreenBox').innerText)), nums);
ok('ranks follow the score', await p.evaluate(() => { const R = fundRanked(), t = fundTop(R), sc = {}; R.forEach((r) => sc[r.key] = r.score); return t.every((k, i) => i === 0 || sc[t[i - 1]] >= sc[k]); }));
await p.click('#btnFundApprove'); await p.waitForTimeout(200);
const before = await p.evaluate(() => fundTop().join());
await p.evaluate(() => { FUNDS.weights = { returns: 0, riskAdj: 0, consistency: 0, downside: 100, outlook: 0 }; renderFundScreen(); });
const drift = await p.evaluate(() => ({ top: fundTop().join(), now: fundTopNow().join(), note: document.getElementById('fundScreenBox').innerText }));
ok('when the ranking moves, the approved Top 5 holds', drift.top.split(',').sort().join() === before.split(',').sort().join(), JSON.stringify(drift).slice(0, 200));
ok('and a note says what the latest study would change', drift.now.split(',').sort().join() !== before.split(',').sort().join() && /would bring in/.test(drift.note), drift.now);
await p.click('#fundScreenBox .fstar'); await p.waitForTimeout(150);
ok('the Top 5 cannot be changed while approved', await p.evaluate(() => fundApproved()) && (await p.evaluate(() => fundTop().join())).split(',').sort().join() === before.split(',').sort().join());
await p.click('#btnFundWithdraw'); await p.waitForTimeout(200);
ok('withdrawing lets the Top 5 follow the latest study again', !(await p.evaluate(() => fundApproved())) && await p.evaluate(() => fundTop().join() === fundTopNow().join()));
await p.evaluate(() => { delete FUNDS.weights; fundsSave(); go('fundcompare'); }); await p.waitForTimeout(800);
const og = await p.evaluate(() => [...document.querySelectorAll('#fundSel optgroup')].map((g) => g.label + ':' + [...g.children].map((o) => o.textContent).join('|')));
ok('the comparison picker lists the Top 5 first, as 1 to 5, then each group', /^Top 5, in rank order:1 · [^|]+\|2 · [^|]+\|3 · [^|]+\|4 · [^|]+\|5 · /.test(og[0] || '') && og.length >= 3, og[0]);

console.log('\nResearch Reports');
await p.evaluate(() => go('reports')); await p.waitForTimeout(1500);
ok('each scheme type’s report is picked from a drop-down (build 56)', await p.evaluate(() => { const s = document.querySelector('#reportsBox select.repsel[data-rk="fundtypes"]'); return !!s && s.options.length >= 2 && /^\d+\. |^/.test(s.options[0].textContent); }));
ok('the Score Card Workbench has a box of its own', await p.evaluate(() => { const c = document.getElementById('scoreWbBox'); return !!c && c.classList.contains('card') && /Score Card Workbench/i.test(c.innerText) && !!c.querySelector('[data-go="score"]'); }));
await p.click('#reportsBox [data-rf="funds"]'); await p.waitForTimeout(300);
ok('filtering keeps the drop-down', await p.evaluate(() => !!document.querySelector('#reportsBox select.repsel[data-rk="fundtypes"]') && /Each Scheme Type/i.test(document.getElementById('reportsBox').innerText)));

ok('no page errors', !errs.length, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
