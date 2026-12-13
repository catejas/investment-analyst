/* Build 51 in the real app in Chrome, with the new navigation: Home, one page
 * at a time, the back button and the phone's back, the bottom bar, the
 * colours of each area, Research Reports and Scenario from a report.
 * Tejas's real BEL reply. Under browser tests the old tab row is kept unless
 * eq.navTest=on; the last checks look at that too. */
import { REAL } from './_paths.mjs';
import { chromium } from 'playwright-core';
import fs from 'node:fs';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const BEL = JSON.parse(fs.readFileSync(REAL + '/bel-company-27-11-2026.json', 'utf8'));

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.route('**/data/filings/**', (r) => r.fulfill({ status: 404, body: '' }));
await p.goto('http://127.0.0.1:8848/index.html');
await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.EQLib && window.go);
await p.evaluate(() => window.EQLib.ready);
const vis = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!e && e.checkVisibility() && e.getBoundingClientRect().height > 0; }, sel);
const state = () => p.evaluate(() => ({ route: currentRoute(), title: document.getElementById('pageTitle').textContent, crumb: document.getElementById('pageCrumb').textContent, seg: document.documentElement.getAttribute('data-seg'), back: !document.getElementById('btnBack').classList.contains('hidden') }));

console.log('\nHome');
let s = await state();
ok('the app opens on Home, named Investment Analyst', s.route === 'home' && s.title === 'Investment Analyst' && !s.back && await p.title() === 'Investment Analyst' && await vis('#tab-home'), JSON.stringify(s));
ok('the old tab row is gone; a bottom bar of Home, Reports, Portfolio, Setup', !(await vis('nav.legacy')) && await p.evaluate(() => [...document.querySelectorAll('.bottombar button')].map((x) => x.textContent.trim()).join(',')) === 'Home,Reports,Portfolio,Setup');
ok('three research boxes with their sub-headings, then Reports and Portfolio', await p.evaluate(() => [...document.querySelectorAll('#tab-home .ht-t b, #tab-home .hometile.small b')].map((x) => x.textContent).join('|')) === 'Equity Research|IPO Research|Mutual Fund Research|Research Reports|My Portfolio'
  && await p.evaluate(() => [...document.querySelectorAll('#tab-home .seg-equity .ht-subs button')].map((x) => x.textContent).join('|')) === 'Sector Finder|Top 3 Sectors|Top 3 Companies|Independent Sector|Independent Company');
ok('Needs Attention points to the Sector Finder when there is no screen', /Sector Finder · start here/.test(await p.evaluate(() => document.getElementById('homeAttention').innerText)));

console.log('\nOne page at a time');
await p.click('#tab-home .seg-equity .ht-subs [data-go="finder"]'); await p.waitForTimeout(300);
s = await state();
ok('Sector Finder opens alone: its own title, a way back, the Equity colour', s.route === 'finder' && s.title === 'Sector Finder' && s.crumb === 'Equity Research' && s.seg === 'equity' && s.back && await vis('#finderBox') && !(await vis('#secBoxes')), JSON.stringify(s));
await p.click('#btnBack'); await p.waitForTimeout(300);
ok('back returns to Home', (await state()).route === 'home');
await p.click('#tab-home .seg-equity .ht-head'); await p.waitForTimeout(300);
await p.click('#tab-equity .lrow[data-go="coverage"]'); await p.waitForTimeout(300);
ok('Coverage & Alerts alone on its page', (await state()).route === 'coverage' && await vis('#coverageBox') && !(await vis('#watchBox')) && !(await vis('#coBoxes')));
await p.goBack(); await p.waitForTimeout(300);
ok('the phone’s back steps back to Equity Research', (await state()).route === 'equity' && await vis('#tab-equity'));
/* Build 53: the Watchlist is on My Portfolio; Needs Attention at the bottom of Home. */
await p.evaluate(() => go('portfolio')); await p.waitForTimeout(300);
ok('the Watchlist sits on My Portfolio, not on Equity Research', await vis('#watchBox') && !(await p.evaluate(() => !!document.querySelector('#tab-equity [data-go="watchlist"], #tab-home .seg-equity [data-go="watchlist"]'))));
await p.evaluate(() => go('home')); await p.waitForTimeout(200);
ok('Needs Attention is at the bottom of Home', await p.evaluate(() => document.getElementById('tab-home').lastElementChild.id === 'homeAttention'));
ok('Equity Research’s sub-headings fit in two lines', await p.evaluate(() => new Set([...document.querySelectorAll('#tab-home .seg-equity .ht-subs button')].map((b) => Math.round(b.getBoundingClientRect().top))).size) === 2);
const segs = {};
for (const r of ['ipo', 'funds', 'reports', 'portfolio', 'setup']) { await p.evaluate((r) => go(r), r); await p.waitForTimeout(150); const st = await state(); segs[r] = st.seg + ':' + await p.evaluate(() => getComputedStyle(document.querySelector('header')).backgroundColor); }
ok('each area has its own soft colour', new Set(Object.values(segs).map((x) => x.split(':')[1])).size === 5 && Object.keys(segs).every((k) => segs[k].startsWith(k + ':')), JSON.stringify(segs));
ok('the bottom bar marks where you are', await p.evaluate(() => document.querySelector('.bottombar .on').getAttribute('data-bb')) === 'setup');
ok('IPO Research is there (build 52), and Mutual Fund Research (build 53)', await p.evaluate(() => { go('ipo'); return /Find & Analyse IPOs/.test(document.getElementById('tab-ipo').innerText); }) && await p.evaluate(() => { go('funds'); return /Scheme Type Screen/.test(document.getElementById('tab-funds').innerText); }));

console.log('\nResearch Reports');
await p.evaluate(() => go('solocompany')); await p.waitForTimeout(200);
await p.evaluate(() => setFold('soloCo', true));
await p.click('#btnSoloImport'); await p.fill('#importText', JSON.stringify(BEL)); await p.click('#btnDoImport'); await p.waitForTimeout(400); await p.click('#btnSaveImport'); await p.waitForTimeout(2000);
await p.click('.bottombar [data-go="reports"]'); await p.waitForTimeout(400);
const rep = await p.evaluate(() => document.getElementById('reportsBox').innerText);
ok('BEL listed under Companies with its documents', /Companies/i.test(rep) && /Bharat Electronics/.test(rep) && /Independent/.test(rep), rep.slice(0, 200));
ok('filters: All, Sectors, Companies, Score Cards, Sector Screens, IPOs, Mutual Funds', await p.evaluate(() => [...document.querySelectorAll('#reportsBox .rep-f')].map((x) => x.textContent + (x.disabled ? '-' : '')).join(',')) === 'All,Sectors,Companies,Score Cards,Sector Screens,IPOs,Mutual Funds');
await p.click('.rep-f[data-rf="scores"]'); await p.waitForTimeout(200);
ok('Score Cards shows only score cards', await p.evaluate(() => [...document.querySelectorAll('#reportsBox .dn')].map((x) => x.textContent).join(',')) === 'Score Card');
await p.evaluate(() => { document.querySelector('#reportsBox details.docfold').open = true; });
await p.click('#reportsBox [data-doc="solo:score"][data-act="make"]');
await p.waitForFunction(() => { const pv = document.getElementById('preview'); const f = pv && pv.querySelector('iframe'); return pv && !pv.classList.contains('hidden') && f && /Score Card/i.test(f.srcdoc || ''); }, null, { timeout: 30000 }).catch(() => {});
ok('its PDF button builds BEL’s Score Card', await p.evaluate(() => { const f = document.querySelector('#preview iframe'); return !!f && /Bharat Electronics/.test(f.srcdoc) && /Score Card/i.test(f.srcdoc); }));
await p.evaluate(() => { const pv = document.getElementById('preview'); if (pv) pv.classList.add('hidden'); });
await p.click('.rep-f[data-rf="all"]'); await p.waitForTimeout(200);
await p.click('#reportsBox .rep-scn'); await p.waitForTimeout(500);
ok('What-If opens Scenario on BEL', (await state()).route === 'scenario' && await p.evaluate(() => document.getElementById('scnCompany').value) === 'BEL' && /₹\d/.test(await p.evaluate(() => document.getElementById('scnResult').textContent)));
await p.fill('#repQ', 'zzz').catch(() => {});

console.log('\nThe automated tests’ old tab row');
const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
const p2 = await c2.newPage();
await p2.goto('http://127.0.0.1:8848/index.html'); await p2.waitForTimeout(2500);
ok('kept for the older suites: the tab row and the first page as before', await p2.evaluate(() => document.documentElement.classList.contains('legacy-nav') && getComputedStyle(document.querySelector('nav.legacy')).display !== 'none' && !document.getElementById('tab-sector').classList.contains('hidden') && document.getElementById('tab-home').classList.contains('hidden')));
await c2.close();

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
