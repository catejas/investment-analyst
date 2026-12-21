/* Build 60: Capital Gains and Dividends, and Splits and Bonuses, on the
 * Portfolio page. TEST holdings only. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { inflateRawSync } from 'node:zlib';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const port = [
  { id: 't1', symbol: 'TSTA', side: 'buy', qty: 10, price: 100, date: '2016-05-01', charges: 0 },
  { id: 't2', symbol: 'TSTA', side: 'sell', qty: 10, price: 500, date: '2025-02-01', charges: 0 },
  { id: 't3', symbol: 'TSTB', side: 'buy', qty: 50, price: 200, date: '2025-01-10', charges: 0 },
  { id: 't4', symbol: 'TSTB', side: 'sell', qty: 20, price: 260, date: '2025-03-01', charges: 0 },
  { id: 't5', symbol: 'TSTC', side: 'buy', qty: 100, price: 300, date: '2023-01-01', charges: 0 },
];
const cas = { source: 'CDSL CAS', asOf: '2026-11-30', importedAt: Date.now(), stocks: [{ symbol: 'TSTC', isin: 'INE000TEST3', name: 'TSTC TEST', qty: 200, price: 160 }], funds: [{ isin: 'INF000TEST1', scheme: 'TEST Liquid Fund - Direct Growth', units: 0, nav: 15 }],
  fundTxns: [{ isin: 'INF000TEST1', side: 'buy', units: 100, nav: 10, amount: 1000, date: '2023-05-01' }, { isin: 'INF000TEST1', side: 'sell', units: 100, nav: 15, amount: 1500, date: '2025-02-10' }] };
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addInitScript(([p, c]) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eq.navTest', 'on'); localStorage.setItem('eq.foldTest', 'on'); localStorage.setItem('eq.portfolio', p); localStorage.setItem('eq.casHoldings', c); localStorage.setItem('eq.cgFy', '2024-25'); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, [JSON.stringify(port), JSON.stringify(cas)]);
const p = await ctx.newPage(); const errs = [], dialogs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
await p.route('**/api.upstox.com/**', (r) => r.abort());
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && EQ.capgains && window.go);
await p.evaluate(() => go('portfolio')); await p.waitForTimeout(600);
await p.evaluate(() => { document.querySelectorAll('#cgBox, #actBox').forEach((x) => { x.classList.remove('folded'); }); if (window.setFold) { setFold('cg', true); setFold('acts', true); } renderCg(); renderActs(); });
await p.waitForTimeout(300);
const txt = () => p.evaluate(() => document.getElementById('cgBox').textContent);

console.log('\nCapital Gains for FY 2024-25');
let t = await txt();
ok('the box and its year', /Capital Gains (and|&) Dividends/i.test(t) && /2024-25/.test(t), t.slice(0, 200));
ok('short term 111A from TSTB: ₹1,200 at 20%', /Short Term, 111A\s*₹1,200/.test(t), t);
ok('the old TSTA lot needs its 31-01-2018 value', /2018 Value Needed/i.test(t) && /Market Value on 31-01-2018/i.test(t));
ok('the liquid fund bought after 01-04-2023 goes to the slab rate', /Slab Rate \(Funds\)\s*₹500/.test(t), t);
ok('the fund type is taken from its name, and can be changed', await p.evaluate(() => { const s = document.querySelector('.cg-kind[data-i="INF000TEST1"]'); return !!s && s.value === 'debt'; }));
await p.fill('.cg-fmv[data-k="TSTA"]', '400'); await p.dispatchEvent('.cg-fmv[data-k="TSTA"]', 'change'); await p.waitForTimeout(300);
t = await txt();
ok('with the 2018 value: long term 112A ₹1,000 (cost 4,000)', /Long Term, 112A\s*₹1,000/.test(t) && !/2018 Value Needed/.test(t), t);
ok('the value is kept', await p.evaluate(() => JSON.parse(localStorage.getItem('eq.fmv2018')).TSTA === 400));

console.log('\nDividends');
await p.evaluate(() => { document.querySelectorAll('#cgBox details').forEach((d) => { d.open = true; }); });
await p.fill('#cgDivDate', '2024-08-20'); await p.fill('#cgDivSym', 'tsta'); await p.fill('#cgDivAmt', '1200'); await p.fill('#cgDivTds', '120'); await p.click('#btnCgDiv'); await p.waitForTimeout(300);
t = await txt();
ok('a dividend is added to its year', /dividends ₹1,200/.test(t) && /TSTA/.test(t), t.slice(0, 300));

console.log('\nThe workbook for the return');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#btnCgXlsx')]);
const file = await dl.path(); const buf = fs.readFileSync(file);
ok('downloads as capital-gains-FY2024-25.xlsx', dl.suggestedFilename() === 'capital-gains-FY2024-25.xlsx' && buf[0] === 0x50 && buf[1] === 0x4b, dl.suggestedFilename());
const names = []; for (let i = 0; i < buf.length - 30; i++) if (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), e = buf.readUInt16LE(i + 28); names.push(buf.slice(i + 30, i + 30 + n).toString()); }
ok('with four sheets', names.filter((n) => /^xl\/worksheets\/sheet\d\.xml$/.test(n)).length === 4, names.join());
const wb = (() => { for (let i = 0; i < buf.length - 30; i++) if (buf.readUInt32LE(i) === 0x04034b50) { const m = buf.readUInt16LE(i + 8), sz = buf.readUInt32LE(i + 18), n = buf.readUInt16LE(i + 26), e = buf.readUInt16LE(i + 28); const nm = buf.slice(i + 30, i + 30 + n).toString(); if (nm === 'xl/workbook.xml') { const d = buf.slice(i + 30 + n + e, i + 30 + n + e + sz); return (m === 8 ? inflateRawSync(d) : d).toString(); } } return ''; })();
ok('named Summary, Lots, Schedule 112A and Dividends', /Summary/.test(wb) && /Lots/.test(wb) && /Schedule 112A/.test(wb) && /Dividends/.test(wb));

console.log('\nSplits and Bonuses');
let a = await p.evaluate(() => document.getElementById('actBox').innerText);
ok('the statement holds twice TSTC: a 1:1 bonus or 2:1 split is suggested', /holds 200 TSTC, your entries 100/.test(a) && /bonus of 1:1/.test(a), a);
ok('and it is in Needs Attention', await p.evaluate(() => (window.cgItems() || []).length === 1));
await p.click('.act-fill'); await p.fill('#actDate', '2024-03-01'); await p.click('#btnActAdd'); await p.waitForTimeout(400);
a = await p.evaluate(() => document.getElementById('actBox').innerText);
ok('recorded: Bonus 1:1 on 01-03-2024, the suggestion gone', /Bonus 1:1/.test(a) && /01-03-2024/.test(a) && !/your entries/.test(a), a);
const row = await p.evaluate(() => { const r = portSummary().rows.find((x) => x.symbol === 'TSTC'); return r && [r.qty, r.avgCost, r.casQty ? 1 : 0]; });
ok('the portfolio now holds 200 TSTC at an average ₹150, matching the statement', row && row[0] === 200 && row[1] === 150 && row[2] === 0, JSON.stringify(row));
ok('the actions are kept', await p.evaluate(() => JSON.parse(localStorage.getItem('eq.actions')).length === 1));
await p.click('.act-del'); await p.waitForTimeout(300);
ok('and can be removed', await p.evaluate(() => JSON.parse(localStorage.getItem('eq.actions')).length === 0 && portSummary().rows.find((x) => x.symbol === 'TSTC').qty === 100));

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
