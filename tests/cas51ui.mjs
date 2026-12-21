/* Build 51 in the real app in Chrome: My Portfolio's statement import. The
 * TEST statement (locked, password ABCDE1234F) is opened by pdf.js on the
 * page, as on the phone. Prices are TEST values. */
import { ROOT } from './_paths.mjs';
import { chromium } from 'playwright-core';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const PDF = ROOT + '/tests/fixtures/cas/test-cas-locked.pdf';

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage();
const errs = [], dialogs = [], sent = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
p.on('request', (r) => { if (!/127\.0\.0\.1:8848/.test(r.url())) sent.push(r.url()); });
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.route('**/data/filings/**', (r) => r.fulfill({ status: 404, body: '' }));
await p.goto('http://127.0.0.1:8848/index.html');
await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.EQ.cas && window.casRead && window.go);
await p.evaluate(() => { window.watchPrice = (s) => { const px = { PNB: 160, APOLLO: 450, JPPOWER: 14 }[s]; if (px) LIVE[s] = { price: px, day: new Date().toISOString().slice(0, 10) }; return Promise.resolve(px || null); }; });

console.log('\nThe import card');
await p.click('.bottombar [data-go="portfolio"]'); await p.waitForTimeout(400);
ok('My Portfolio is its own page, the statement import last (build 55; capital gains and splits from build 60)', await p.evaluate(() => currentRoute() === 'portfolio' && !document.getElementById('tab-portfolio').classList.contains('hidden')
  && [...document.querySelectorAll('#tab-portfolio > .card')].map((c) => c.id).join() === 'portBox,watchBox,attnBox,cgBox,actBox,casBox'));
ok('a Browse button, a file picker for PDFs and a password box', await p.evaluate(() => !!document.getElementById('btnCasBrowse') && document.getElementById('casFile').accept.includes('pdf') && document.getElementById('casPass').type === 'password'));

console.log('\nThe password');
await p.setInputFiles('#casFile', PDF);
ok('the chosen file is named', /test-cas-locked\.pdf/.test(await p.evaluate(() => document.getElementById('casFileName').textContent)));
await p.click('#btnCasRead'); await p.waitForFunction(() => /password|locked/i.test(document.getElementById('casMsg').textContent), null, { timeout: 30000 }).catch(() => {});
ok('without a password: asks for it', /locked: type its password/.test(await p.evaluate(() => document.getElementById('casMsg').textContent)));
await p.setInputFiles('#casFile', PDF); await p.fill('#casPass', 'WRONG1234X'); await p.click('#btnCasRead');
await p.waitForFunction(() => /not right/.test(document.getElementById('casMsg').textContent), null, { timeout: 30000 }).catch(() => {});
ok('a wrong password: says so, and the box is emptied', /That password is not right/.test(await p.evaluate(() => document.getElementById('casMsg').textContent)) && await p.evaluate(() => document.getElementById('casPass').value) === '');
await p.setInputFiles('#casFile', PDF); await p.fill('#casPass', 'ABCDE1234F'); await p.click('#btnCasRead');
await p.waitForSelector('#btnCasSave', { timeout: 30000 }).catch(() => {});
const rv = await p.evaluate(() => (document.querySelector('.casreview') || {}).innerText || '');
ok('the right password: what was read, against the statement’s total', /as on 30-12-2026|as on 30-11-2026/.test(rv) && /3 shares and 2 funds, worth ₹2,25,755\.30 — the same as the statement’s own total/.test(rv), rv.slice(0, 160));
ok('ISINs matched to NSE symbols', /PUNJAB NATIONAL BANK\s*PNB/.test(rv) && /APOLLO/.test(rv), rv.slice(160, 400));
ok('the password is not kept anywhere', await p.evaluate(() => document.getElementById('casPass').value === '' && !Object.keys(localStorage).some((k) => (localStorage.getItem(k) || '').includes('ABCDE1234F'))));

console.log('\nSaved to My Portfolio');
await p.click('#btnCasSave'); await p.waitForTimeout(800);
const st = await p.evaluate(() => { const h = JSON.parse(localStorage.getItem('eq.casHoldings')); return { h, msg: document.getElementById('casMsg').textContent, sum: document.querySelector('#casBox .fold-sum').textContent }; });
ok('kept on the device: 3 shares, 2 funds, 2 purchases; no name or PAN', st.h.stocks.length === 3 && st.h.funds.length === 2 && st.h.fundTxns.length === 2 && !/TEST INVESTOR/.test(JSON.stringify(st.h)) && /Statement as on 30-11-2026 · 3 shares, 2 funds/.test(st.sum), st.sum);
await p.evaluate(() => { setFold('port', true); ['port:stock','port:fund','port:alerts'].forEach((k) => setFold(k, true)); renderPortfolio(); }); await p.waitForTimeout(300);
const rows = await p.evaluate(() => [...document.querySelectorAll('#portBox .porttbl tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ')));
ok('the holdings in the table, with today’s prices where known', rows.some((r) => /PUNJAB NATIONAL BANK 500 ₹80,000/.test(r)) && rows.some((r) => /Parag Parikh Flexi Cap Fund.*1000 units ₹/.test(r)) && !rows.some((r) => /folio/.test(r)), rows.join(' || ').slice(0, 300));
ok('All / Equity / Mutual Funds (build 56)', await p.evaluate(() => [...document.querySelectorAll('#portBox .port-kind')].map((x) => x.textContent).join(',')) === 'All 5,Equity 3,Mutual Funds 2');
await p.click('#portBox .port-kind[data-pk="fund"]'); await p.waitForTimeout(200);
ok('Funds shows only the two funds', await p.evaluate(() => document.querySelectorAll('#portBox .porttbl tbody tr:not(.tot)').length) === 2);
await p.click('#portBox .port-kind[data-pk="all"]'); await p.waitForTimeout(200);
await p.fill('#portBox .cas-cost[data-isin="INE160A01022"]', '120'); await p.click('#portBox .cas-cost-save[data-isin="INE160A01022"]'); await p.waitForTimeout(300);
const pn = await p.evaluate(() => [...document.querySelectorAll('#portBox .porttbl tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ')).find((r) => /PUNJAB/.test(r)));
ok('an average cost for a share brings its gain: 500 at ₹120, now ₹160', /500 at ₹120\.00/.test(pn) && /₹20,000/.test(pn) && /\+33\.3%/.test(pn), pn);
ok('nothing was sent anywhere (only the app\u2019s usual data reads)', sent.filter((u) => !/api\.upstox\.com|raw\.githubusercontent\.com\/catejas\/[a-z-]+\/main\/data\//.test(u)).length === 0, sent.join(' '));
await p.click('#btnCasRemove'); await p.waitForTimeout(300);
ok('the imported holdings can be removed', await p.evaluate(() => !localStorage.getItem('eq.casHoldings') && !window.CAS_HOLDINGS()));

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
