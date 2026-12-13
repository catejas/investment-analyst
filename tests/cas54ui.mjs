/* Build 54 in the real app in Chrome: a second CDSL statement 15 days later.
 * The closing quantities must be the newer statement's, fund purchases kept
 * once, and an older statement imported afterwards must not move them back.
 * TEST holdings, saved through the app's own save path (casSaveImport). */
import { chromium } from 'playwright-core';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const stock = (isin, symbol, name, qty, price) => ({ isin, symbol, name, security: name, qty, price, value: qty * price, account: 'TEST DP' });
const fund = (isin, scheme, folio, units, nav, invested) => ({ isin, scheme, folio, units, nav, invested, value: +(units * nav).toFixed(2) });
const tx = (isin, date, units, amount) => ({ isin, date, desc: 'TEST Purchase', side: 'buy', amount, stamp: 0, cost: amount, nav: +(amount / units).toFixed(4), units });
const S30 = { source: 'CDSL CAS', asOf: '2026-11-30', period: '01-11-2026 to 30-11-2026',
  stocks: [stock('INE160A01022', 'PNB', 'TEST PUNJAB NATIONAL BANK', 500, 120), stock('INE285B01017', 'SPICEJET', 'TEST SPICEJET', 200, 30), stock('INE351F01018', 'JPPOWER', 'TEST JAIPRAKASH POWER', 1000, 13)],
  funds: [fund('INF000T01AA1', 'TEST Alpha Flexi Cap Fund - Direct Growth', 'F1', 100, 50, 4800)],
  fundTxns: [tx('INF000T01AA1', '2026-11-10', 20, 980)], statementTotal: null, parsedTotal: 0, totalsAgree: true, warnings: [] };
const S15 = { source: 'CDSL CAS', asOf: '2026-12-15', period: '01-12-2026 to 15-12-2026',
  stocks: [stock('INE160A01022', 'PNB', 'TEST PUNJAB NATIONAL BANK', 750, 125), stock('INE285B01017', 'SPICEJET', 'TEST SPICEJET', 200, 29), stock('INE066F01020', 'HAL', 'TEST HINDUSTAN AERONAUTICS', 5, 4000)],
  funds: [fund('INF000T01AA1', 'TEST Alpha Flexi Cap Fund - Direct Growth', 'F1', 120, 51, 5820), fund('INF000T01BB2', 'TEST Beta Liquid Fund - Direct Growth', 'F2', 10, 3000, 30000)],
  fundTxns: [tx('INF000T01AA1', '2026-11-10', 20, 980), tx('INF000T01AA1', '2026-12-05', 20, 1020), tx('INF000T01BB2', '2026-12-08', 10, 30000)], statementTotal: null, parsedTotal: 0, totalsAgree: true, warnings: [] };

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.EQ.portfolio && typeof casSaveImport === 'function');
await p.evaluate(() => go('portfolio'));
const save = (st) => p.evaluate((st) => { CAS_PENDING = JSON.parse(JSON.stringify(st)); casSaveImport(); }, st);
const rows = () => p.evaluate(() => portSummary().rows.filter((r) => r.open).map((r) => [r.isin, r.qty]).sort().map((x) => x.join(':')).join(' '));

console.log('\nThe first statement, 30-11-2026');
await save(S30);
ok('its closing quantities', await rows() === 'INE160A01022:500 INE285B01017:200 INE351F01018:1000 INF000T01AA1:100', await rows());
await p.evaluate(() => { CAS_COST['INE160A01022'] = 110; casSave && casSave(); });

console.log('\nThe second, 15 days later');
await save(S15);
ok('the newer statement’s closing quantities: bought PNB, sold Jaiprakash, new HAL, more fund units, a new fund', await rows() === 'INE066F01020:5 INE160A01022:750 INE285B01017:200 INF000T01AA1:120 INF000T01BB2:10', await rows());
ok('nothing counted twice: quantities are not the two statements added together', !/INE160A01022:1250/.test(await rows()));
ok('the fund purchase in both statements kept once; the new ones added', await p.evaluate(() => CAS_H.fundTxns.map((t) => t.isin.slice(-3) + '@' + t.date).join(' ')) === 'AA1@2026-11-10 AA1@2026-12-05 BB2@2026-12-08');
const msg = await p.evaluate(() => document.getElementById('casMsg').textContent);
ok('the message says what changed since the earlier statement', /Since the statement of 30-11-2026/.test(msg) && /PUNJAB NATIONAL BANK 500 → 750/.test(msg) && /JAIPRAKASH POWER 1000 → 0/.test(msg), msg);
const port = await p.evaluate(() => { setFold('port', true); ['port:stock','port:fund','port:alerts'].forEach((k) => setFold(k, true)); renderPortfolio(); return document.getElementById('portBox').textContent; });
ok('a quantity that changed after its average cost was typed is flagged', /moved from 500 to 750 between the statements of 30-11-2026 and 15-12-2026, after your average cost was typed/.test(port), port.slice(0, 300));

console.log('\nThe older statement again, afterwards');
await save(S30);
ok('the holdings stay the newer statement’s', await rows() === 'INE066F01020:5 INE160A01022:750 INE285B01017:200 INF000T01AA1:120 INF000T01BB2:10', await rows());
ok('and it adds no purchase twice', await p.evaluate(() => CAS_H.fundTxns.length) === 3);

console.log('\nThe same statement twice');
await save(S15);
ok('no change, no duplicate', await rows() === 'INE066F01020:5 INE160A01022:750 INE285B01017:200 INF000T01AA1:120 INF000T01BB2:10' && await p.evaluate(() => CAS_H.fundTxns.length) === 3 && await p.evaluate(() => CAS_H.asOf) === '2026-12-15');

console.log('\nPrices for the statement’s shares');
const asked = await p.evaluate(async () => { const seen = []; const orig = window.watchPrice; window.watchPrice = function(k, isin){ seen.push(k + '|' + (isin || '')); return Promise.resolve(null); };
  LIVE = {}; await refreshPortfolio(); window.watchPrice = orig; return seen.sort().join(' '); });
ok('the daily refresh prices the statement’s shares too, with their ISIN', /SPICEJET\|INE285B01017/.test(asked) && /PNB\|INE160A01022/.test(asked) && /HAL\|INE066F01020/.test(asked), asked);
await p.evaluate(() => { LIVE.SPICEJET = { price: 27.15, asOf: '2026-10-03', exchange: 'BSE', stale: true, day: new Date().toISOString().slice(0, 10) }; renderPortfolio(); });
ok('a suspended share shows its last traded price and day', /last traded 03-10-2026 \(BSE\)/.test(await p.evaluate(() => document.getElementById('portBox').innerText)));

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
