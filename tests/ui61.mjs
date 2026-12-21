/* Build 61: the Fund Card and the Backtests page, on the real flexi-cap study
 * (data/funds). TEST research and holdings. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const fc = JSON.parse(fs.readFileSync(new URL('../data/funds/flexi-cap.json', import.meta.url), 'utf8'));
const d = fc.schemes.filter((x) => x.plan === 'direct' && x.m && x.m.r3y != null).slice(0, 2);
const research = { types: { 'flexi-cap': { at: Date.now(), schemes: {
  [d[0].code]: { terDirect: 0.62, aumCr: 12345, top10: [{ name: 'HDFC Bank Ltd', weight: 8 }, { name: 'ICICI Bank', weight: 6 }, { name: 'TEST Alpha', weight: 4 }], portfolioDate: '2026-11-30' },
  [d[1].code]: { terDirect: 0.8, top10: [{ name: 'HDFC Bank', weight: 5 }, { name: 'ICICI Bank Limited', weight: 7 }, { name: 'TEST Beta', weight: 3 }] } } } } };
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(([r]) => { try { localStorage.setItem('eq.navTest', 'on'); localStorage.setItem('eq.funds', JSON.stringify({ research: r })); localStorage.setItem('eq.fcType', 'flexi-cap'); localStorage.setItem('eq.btType', 'flexi-cap'); } catch (e) {} }, [research]);
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
await p.route('**/data/universe/history/list.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ dates: ['2026-12-21'] }) }));
await p.route('**/data/universe/history/2026-12-21.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ rows: [{ s: 'TSTA', px: 10, score: 50 }] }) }));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && EQ.fundtools && window.go);

console.log('\nThe Fund Card');
await p.evaluate(() => go('funds')); await p.waitForTimeout(500);
ok('the Mutual Fund page links the Fund Card', await p.evaluate(() => !!document.querySelector('#fundHub [data-go="fundcard"]')));
await p.evaluate(() => go('fundcard')); await p.waitForFunction(() => /SIP of/i.test(document.getElementById('fundCardBox').textContent), null, { timeout: 15000 }).catch(() => {});
let t = await p.evaluate(() => document.getElementById('fundCardBox').innerText);
if (!/SIP/.test(t)) console.log('DBG', await p.evaluate(() => [document.getElementById('fundCardBox').className, getComputedStyle(document.getElementById('fundCardBox')).display, ROUTE, document.getElementById('fundCardBox').textContent.slice(-300)]));
ok('stars, NAV, expense ratio and size', /App Stars/.test(t) && /Expense Ratio/.test(t) && /Fund Size/.test(t), t.slice(0, 300));
ok('against its type: four periods with the median and the band', (t.match(/Median|Quartile/g) || []).length >= 4 && /3 Years/.test(t));
ok('rolling returns for the holds the history allows', /Rolling Returns/i.test(t) && /1-Year Holds/.test(t));
ok('SIP of ₹10,000 a month for 1, 3 and 5 years with XIRR', /SIP of ₹10,000 a Month/i.test(t) && /₹1,20,000/.test(t) && /₹3,60,000/.test(t), t);
await p.selectOption('#fcCode', d[0].code); await p.waitForTimeout(300);
t = await p.evaluate(() => document.getElementById('fundCardBox').innerText);
ok('the researched fund shows 0.62% and ₹12,345 Cr', /0\.62%/.test(t) && /12,345 Cr/.test(t), t.slice(0, 400));
const txt = await p.evaluate(() => document.getElementById('fundCardBox').textContent);
ok('its top holdings', /Top Holdings \(2026-11-30\)/.test(txt) && /HDFC Bank Ltd/.test(txt));
ok('the overlap of the two researched funds: 5 + 6 = 11%', /Portfolio Overlap \(1 pair\)/i.test(txt) && /11%/.test(txt), txt.slice(txt.indexOf('Portfolio Overlap'), txt.indexOf('Portfolio Overlap') + 300));
const stars = await p.evaluate(() => { const T = FUND_TYPES['flexi-cap']; const s = EQ.fundtools.stars(T.schemes, { plan: 'direct' }); return Object.values(s).length; });
ok('stars for every direct scheme with three years', stars >= 20, stars);

console.log('\nBacktests');
await p.evaluate(() => go('reports')); await p.waitForTimeout(400);
ok('the Reports page links the Backtests', await p.evaluate(() => { const e = document.querySelector('#backtestLink'); return e && e.offsetParent !== null && !document.getElementById('backtestBox').offsetParent; }));
await p.evaluate(() => go('backtest')); await p.waitForFunction(() => /Months the Picks Won/.test(document.getElementById('backtestBox').innerText), null, { timeout: 15000 }).catch(() => {});
await p.waitForTimeout(500);
t = await p.evaluate(() => document.getElementById('backtestBox').innerText);
ok('fund picking: picks, median, lead and months won', /Top 5 Picks/.test(t) && /Type Median/.test(t) && /Months the Picks Won/.test(t) && /of 37/.test(t), t.slice(0, 500));
ok('a bar per test', await p.evaluate(() => document.querySelectorAll('#backtestBox .bt-bars rect').length === 37));
await p.selectOption('#btRule', 'momentum'); await p.waitForTimeout(400);
const t2 = await p.evaluate(() => document.getElementById('backtestBox').innerText);
ok('another rule gives other figures', t2 !== t && /Best Past Return/.test(t2));
ok('the company score: building, 1 weekly snapshot so far', /Building: 1 weekly snapshot/.test(t2), t2.slice(t2.indexOf('Company Score'), t2.indexOf('Company Score') + 200));
ok('our research calls are judged here too', /Our Research Calls/.test(t2));
ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
