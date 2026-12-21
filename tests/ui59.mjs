/* Build 59: the Screener page, saved screens and their alerts, one page per
 * company (chart with our lines, scores, red flags, statements, peers,
 * news), and one search box. The BEL figures are its real page (21-12-2026);
 * the other companies are TEST. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import * as U from '../src/core/universe.js';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const bel = JSON.parse(fs.readFileSync(new URL('./fixtures/sources/universe-BEL-21-12-2026.json', import.meta.url), 'utf8'));
const mk = (s, o) => Object.assign({ s, n: s + ' TEST Ltd', lender: false, sec: 'Industrials', ind: 'Aerospace & Defense', up: new Date().toISOString() }, o);
const rows = [U.metricsOf(bel)];
for (let i = 0; i < 12; i++) rows.push(mk('TST' + i, { roe: 5 + 2 * i, roce: 6 + 2 * i, opm: 10 + i, cfoPat: 0.6 + i / 20, de: 1.5 - i / 10, ic: 3 + i, pg5: i, pe: 50 - 3 * i, pb: 6 - i / 3, dy: i / 5, px: 100 + i, h52: 130, l52: 80, qpg: 3 * i, qsg: i, promChg: i === 11 ? -4 : 0, fiiChg: 0, pg1: i, pg3: 4 + i, mc: 1000 * (i + 1) }));
const uni = { asOf: new Date().toISOString(), count: rows.length, rows: U.scoreUniverse(rows) };
const days = []; for (let i = 0; i < 250; i++) { const d = new Date(Date.now() - (250 - i) * 864e5); days.push([d.toISOString(), 0, 0, 0, 380 + i / 5, 0, 0]); }
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); let dialogs = []; p.on('dialog', (d) => { dialogs.push(d.message()); d.accept('TEST Quality'); });
await p.route('**/api.upstox.com/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ status: 'success', data: { candles: days.slice().reverse() } }) }));
await p.route('**/data/universe/index.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(uni) }));
await p.route('**/data/filings/BEL.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(bel) }));
await p.route('**/data/news/index.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ asOf: new Date().toISOString(), sources: [], items: [{ source: 'mint', title: 'TEST: Bharat Electronics wins radar order', link: 'https://example.com/1', date: new Date().toISOString(), topics: ['deal'] }] }) }));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(3000);
await p.waitForFunction(() => window.EQ && window.uniLoad && window.go);
await p.evaluate(() => uniLoad());

console.log('\nThe Screener');
await p.evaluate(() => go('screener')); await p.waitForTimeout(400);
await p.fill('#scrQ', 'ROE > 15 AND P/E < 40'); await p.click('#btnScrRun'); await p.waitForTimeout(300);
const t1 = await p.evaluate(() => document.getElementById('screenerBox').innerText);
ok('a condition runs over every company', /\b\d+ companies match/.test(t1) && /BEL/.test(t1) === false, t1.slice(0, 300));
const hits = await p.evaluate(() => [...document.querySelectorAll('#screenerBox .scrtbl tbody tr')].map((r) => r.querySelector('b').textContent));
ok('the matches, best score first, with the measures used as columns', hits.length === 6 && await p.evaluate(() => [...document.querySelectorAll('#screenerBox .scrtbl thead th')].map((x) => x.textContent).join('|')) === 'Company|Score|ROE|P/E', hits.join());
await p.fill('#scrQ', 'ROE >'); await p.click('#btnScrRun'); await p.waitForTimeout(200);
ok('a mistake is explained in words', /Expected a number after ROE/.test(await p.evaluate(() => document.getElementById('screenerBox').innerText)));
await p.fill('#scrQ', 'Sector = industrials AND Market cap > 100000'); await p.click('#btnScrRun'); await p.waitForTimeout(200);
ok('by sector and size: BEL alone', (await p.evaluate(() => [...document.querySelectorAll('#screenerBox .scrtbl tbody tr b')].map((x) => x.textContent))).join() === 'BEL');
await p.fill('#scrQ', 'ROE > 25'); await p.click('#btnScrRun'); await p.waitForTimeout(200);
await p.click('#btnScrSave'); await p.waitForTimeout(300);
ok('a screen is saved with its name', await p.evaluate(() => JSON.parse(get('eq.screens', '[]'))[0].name === 'TEST Quality'));
ok('no alert while nothing new has come in', !(await p.evaluate(() => homeItems().some((x) => /new compan/.test(x.html)))));
await p.evaluate(() => { const S = JSON.parse(get('eq.screens', '[]')); S[0].seen = S[0].seen.slice(1); set('eq.screens', JSON.stringify(S)); });
await p.reload(); await p.waitForTimeout(3000); await p.waitForFunction(() => window.uniLoad); await p.evaluate(() => uniLoad());
ok('Needs Attention says when a saved screen gains a company', await p.evaluate(() => homeItems().some((x) => /TEST Quality<\/b> · 1 new company in your screen/.test(x.html))));

console.log('\nOne company’s page');
await p.evaluate(() => openStock('BEL')); await p.waitForTimeout(1500);
const st = await p.evaluate(() => document.getElementById('stockBox').innerText);
ok('name, sector and industry', /Bharat Electronics Ltd/.test(st) && /Industrials › Aerospace & Defense/.test(st), st.slice(0, 200));
ok('price, market cap, P/E and P/B', /₹426/.test(st) && /3,11,397/.test(st) && /48\.7/.test(st) && /11\.87/.test(st));
ok('a year of prices drawn as a chart', await p.evaluate(() => !!document.querySelector('#stockBox svg path')));
ok('the app’s scores, with BEL’s place in its sector', /The App’s Scores/i.test(st) && /of 13 in Industrials/.test(st), st.match(/Quality[\s\S]{0,60}/)?.[0]);
ok('red flags from the figures (BEL: cash from operations under half the profit)', /Cash from operations under half of the profit/.test(st));
ok('statements, quarters, shareholding and peers in folds', await p.evaluate(() => ['stock:annual', 'stock:quarters', 'stock:holding', 'stock:peers'].every((k) => !!document.querySelector('#stockBox details[data-fold="' + k + '"]'))));
ok('the news about it', /Bharat Electronics wins radar order/.test(st));
await p.evaluate(() => { CALLS.push({ symbol: 'BEL', name: 'BEL', at: new Date().toISOString(), rating: 'Hold', target: 437.5, price: 421, bear: 340, bull: 560 }); renderStock(); }); await p.waitForTimeout(300);
ok('our call, with target, bear and bull drawn on the chart', /Our call: Hold, target ₹437\.5/.test(await p.evaluate(() => document.getElementById('stockBox').innerText)) && (await p.evaluate(() => document.querySelectorAll('#stockBox svg line').length)) === 3);
await p.click('#stockBox .stock-research'); await p.waitForTimeout(400);
ok('Research This Company opens Independent Company with its name', await p.evaluate(() => currentRoute() === 'solocompany' && document.getElementById('soloCo').value === 'Bharat Electronics Ltd'));

console.log('\nOne search box');
await p.evaluate(() => go('equity')); await p.waitForTimeout(300);
await p.fill('#eqSearch', 'bharat'); await p.waitForTimeout(600);
const sh = await p.evaluate(() => [...document.querySelectorAll('#eqSearchHits .srch-hit')].map((x) => x.getAttribute('data-kind') + ':' + x.getAttribute('data-key')));
ok('a company found by its name', sh.includes('stock:BEL'), sh.join());
await p.fill('#eqSearch', 'ship'); await p.waitForTimeout(400);
ok('a sector found too', (await p.evaluate(() => [...document.querySelectorAll('#eqSearchHits .srch-hit')].map((x) => x.getAttribute('data-kind')))).includes('sector'));
await p.fill('#eqSearch', 'bharat'); await p.waitForTimeout(400);
await p.click('#eqSearchHits .srch-hit[data-key="BEL"]'); await p.waitForTimeout(800);
ok('tapping it opens the company page', await p.evaluate(() => currentRoute() === 'stock' && /Bharat Electronics Ltd/.test(document.getElementById('stockBox').innerText)));
ok('the Equity page still fits one screen', await p.evaluate(() => { go('equity'); return document.documentElement.scrollHeight <= 844 + 2; }), await p.evaluate(() => document.documentElement.scrollHeight));
ok('no page errors', !errs.length, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
