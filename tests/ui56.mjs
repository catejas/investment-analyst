/* Build 56 (Tejas's screenshots, 14-12-2026): My Portfolio with Equity and
 * Mutual Funds as folded sections and sub-totals that follow All / Equity /
 * Mutual Funds; a share with no market price valued at the statement's price
 * (SpiceJet); no folio numbers; Reports lists as drop-downs; no gold bar
 * beside a rank. TEST data only. */
import { chromium } from 'playwright-core';
import { subtotal } from '../src/core/portfolio.js';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };

console.log('\nThe sub-total');
const st = subtotal([{ open: true, value: 1000, invested: 800, baseFlows: [] }, { open: true, value: 500, invested: null }, { open: true, value: null }, { open: false, value: 9 }]);
ok('counts priced value, gains on costed holdings, and what is left out', st.value === 1500 && st.invested === 800 && st.unrealised === 200 && st.unrealisedPct === 25 && st.unpriced === 1 && st.uncosted === 1 && st.count === 3, JSON.stringify(st));

const CAS = { asOf: '2026-11-30', stocks: [
  { isin: 'INE000T01011', symbol: 'TESTJET', name: 'TEST JET LIMITED', qty: 300, price: 40 },
  { isin: 'INE000T01029', symbol: 'TESTBANK', name: 'TEST BANK LIMITED', qty: 100, price: 200 } ],
  funds: [{ isin: 'INF000T01019', scheme: 'TEST Mid Cap Fund - Growth', units: 1000, nav: 50, invested: 40000, folio: '99999999/01' },
          { isin: 'INF000T01027', scheme: 'TEST Small Cap Fund - Growth', units: 500, nav: 20, invested: 9000, folio: '88888888/02' }], fundTxns: [] };
const TX = [{ id: 't1', symbol: 'TESTJET', side: 'buy', qty: 300, price: 30, date: '2026-06-01', charges: 0 }];

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light', serviceWorkers: 'block' });
await ctx.addInitScript(([cas, tx]) => { try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eq.navTest', 'on'); localStorage.setItem('eq.foldTest', 'on'); localStorage.setItem('eq.casHoldings', cas); localStorage.setItem('eq.portfolio', tx); sessionStorage.setItem('seeded', '1'); } } catch (e) {} }, [JSON.stringify(CAS), JSON.stringify(TX)]);
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2200);
await p.waitForFunction(() => window.EQ && window.go);
await p.evaluate(() => { go('portfolio'); setFold('port', true); }); await p.waitForTimeout(400);

console.log('\nMy Portfolio');
const order = await p.evaluate(() => { const t = document.getElementById('portBox').innerHTML; return ['port-kind', 'data-fold="port:stock"', 'data-fold="port:fund"', 'porttot', 'btnPortAdd'].map((x) => t.indexOf(x)); });
ok('All / Equity / Mutual Funds first, then the sections and total, the form below', order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), order.join());
ok('Equity and Mutual Funds are folded sections', await p.evaluate(() => ['port:stock', 'port:fund'].every((k) => { const d = document.querySelector('#portBox details[data-fold="' + k + '"]'); return d && !d.open; })));
const jet = await p.evaluate(() => portSummary().rows.find((r) => r.symbol === 'TESTJET'));
ok('a share with no market price is valued at the statement price (SpiceJet)', jet.price === 40 && jet.value === 12000 && jet.unrealised === 3000 && jet.priceFrom === 'statement', JSON.stringify({ p: jet.price, v: jet.value }));
const txt = await p.evaluate(() => document.getElementById('portBox').textContent);
ok('marked as the statement price, with its date', /statement price 30-11-2026/.test(txt));
ok('no folio numbers', !/\bfolio\b|99999999|88888888/i.test(txt), (txt.match(/.{0,80}(\bfolio\b|99999999|88888888).{0,40}/i) || [''])[0]);
const tot = () => p.evaluate(() => [...document.querySelectorAll('#portBox .porttot tbody tr')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()));
let T = await tot();
ok('All: sub-totals for Equity and Mutual Funds, and the total', T.length === 3 && /^Equity.*₹32,000/.test(T[0]) && /^Mutual Funds.*₹60,000/.test(T[1]) && /^Total.*₹92,000/.test(T[2]), T.join(' | '));
ok('the Equity sub-total leaves the uncosted share out of the gain and says so', /cost known ₹9,000/.test(T[0]) && /₹3,000/.test(T[0]));
ok('each section ends with its own sub-total', await p.evaluate(() => [...document.querySelectorAll('#portBox details.portsec')].every((d) => /Sub Total/.test(d.querySelector('tr.tot').textContent))));
await p.click('#portBox .port-kind[data-pk="fund"]'); await p.waitForTimeout(300);
T = await tot();
ok('Mutual Funds: the total is the funds’ alone, ₹60,000, gain ₹11,000', T.length === 1 && /^Total, Mutual Funds.*₹60,000.*₹11,000/.test(T[0]) && !(await p.evaluate(() => !!document.querySelector('#portBox details[data-fold="port:stock"]'))), T.join(' | '));
ok('its section opens, weights within the funds', await p.evaluate(() => document.querySelector('#portBox details[data-fold="port:fund"]').open) && /83\.3%/.test(await p.evaluate(() => document.querySelector('#portBox details[data-fold="port:fund"]').textContent)));
await p.click('#portBox .port-kind[data-pk="stock"]'); await p.waitForTimeout(300);
T = await tot();
ok('Equity: the total is the shares’ alone, ₹32,000', T.length === 1 && /^Total, Equity.*₹32,000/.test(T[0]), T.join(' | '));
await p.click('#portBox .port-kind[data-pk="all"]'); await p.waitForTimeout(300);
ok('All again: ₹92,000', /₹92,000/.test((await tot()).pop()));
ok('points to look at in a folded box, below the totals', await p.evaluate(() => { const d = document.querySelector('#portBox details[data-fold="port:alerts"]'), t = document.querySelector('#portBox .porttot'); return !d || (!d.open && (t.compareDocumentPosition(d) & 4)); }));

console.log('\nResearch Reports and ranked boxes');
await p.evaluate(() => go('reports')); await p.waitForTimeout(2500);
const sel = await p.evaluate(() => { const s = document.querySelector('#reportsBox select.repsel[data-rk="fundtypes"]'); return s ? [...s.options].map((o) => o.textContent) : null; });
ok('each scheme type from one drop-down', sel && sel.length >= 2, JSON.stringify(sel));
if (sel) {
  await p.selectOption('#reportsBox select.repsel[data-rk="fundtypes"]', '1'); await p.waitForTimeout(300);
  ok('choosing one shows its reports', await p.evaluate((n) => { const s = document.querySelector('#reportsBox select.repsel[data-rk="fundtypes"]'); const w = s.closest('.selwrap') || s; return s.value === '1' && w.nextElementSibling.querySelector('b').textContent === n; }, sel[1].split(' · ')[0]));
}
ok('no gold bar beside a rank number', await p.evaluate(() => { const d = document.createElement('div'); d.className = 'card'; d.innerHTML = '<h2><span class="rank-badge">1</span><span>X</span></h2>'; document.body.appendChild(d);
  const v = getComputedStyle(d.querySelector('h2'), '::before').display; d.remove(); return v === 'none'; }));
ok('no page errors', !errs.length, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
