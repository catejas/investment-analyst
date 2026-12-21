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

console.log('\nOpening, and the bottom bar (build 54)');
let s = await state();
ok('the app opens on Equity Research, with no back button', s.route === 'equity' && s.title === 'Equity Research' && !s.back && await p.title() === 'Investment Analyst' && await vis('#tab-equity'), JSON.stringify(s));
ok('the old tab row is gone; a bottom bar of Equity, IPO, MF, Reports, Portfolio, Setup', !(await vis('nav.legacy')) && await p.evaluate(() => [...document.querySelectorAll('.bottombar button')].map((x) => x.textContent.trim()).join(',')) === 'Equity,IPO,MF,Reports,Portfolio,Setup');
ok('Equity Research fits one phone screen, above the bar', await p.evaluate(() => { const last = [...document.querySelectorAll('#tab-equity .lrow')].pop().getBoundingClientRect().bottom; return last <= document.querySelector('.bottombar').getBoundingClientRect().top && document.documentElement.scrollHeight <= innerHeight; }));
const bars = {};
for (const r of ['equity', 'funds', 'reports', 'portfolio', 'setup']) { await p.click(`.bottombar [data-go="${r}"]`); await p.waitForTimeout(250); const st = await state(); bars[r] = [st.route, st.back, await p.evaluate(() => { const b = document.querySelector('.bottombar').getBoundingClientRect(); return Math.round(b.top) + ':' + Math.round(b.height) + ':' + document.documentElement.scrollWidth; })]; }
ok('each button opens its section, as a top page (no back), the bar in the same place on every one', Object.keys(bars).every((r) => bars[r][0] === r && !bars[r][1]) && new Set(Object.values(bars).map((x) => x[2])).size === 1, JSON.stringify(bars));
await p.click('.bottombar [data-go="ipo"]'); await p.waitForTimeout(1500);
ok('IPO opens Find & Analyse IPOs directly, with no IPO landing page (build 55)', /\/ipo\/index\.html#analyse$/.test(p.url()) && await p.evaluate(() => !document.getElementById('iaBack')), p.url());
await p.goBack(); await p.waitForTimeout(2500); await p.waitForFunction(() => window.EQ && window.go);
await p.evaluate(() => go('portfolio')); await p.waitForTimeout(250);
ok('My Portfolio, Watchlist, then Needs Attention in a fold, then the statement import (build 55)', await p.evaluate(() => [...document.querySelectorAll('#tab-portfolio > .card')].map((c) => c.id).join() === 'portBox,watchBox,attnBox,cgBox,actBox,casBox' && document.getElementById('attnBox').getAttribute('data-fold') === 'attn') && /Sector Finder · start here/.test(await p.evaluate(() => document.getElementById('homeAttention').innerText)));
await p.evaluate(() => go('home')); await p.waitForTimeout(200);
ok('an old link to Home opens Equity Research', (await state()).route === 'equity');

console.log('\nOne page at a time');
await p.click('#tab-equity .lrow[data-go="finder"]'); await p.waitForTimeout(300);
s = await state();
ok('Sector Finder opens alone: its own title, a way back, the Equity colour', s.route === 'finder' && s.title === 'Sector Finder' && s.crumb === 'Equity Research' && s.seg === 'equity' && s.back && await vis('#finderBox') && !(await vis('#secBoxes')), JSON.stringify(s));
await p.click('#btnBack'); await p.waitForTimeout(300);
ok('back returns to Equity Research', (await state()).route === 'equity');
await p.click('#tab-equity .lrow[data-go="coverage"]'); await p.waitForTimeout(300);
ok('Coverage & Alerts alone on its page', (await state()).route === 'coverage' && await vis('#coverageBox') && !(await vis('#watchBox')) && !(await vis('#coBoxes')));
await p.goBack(); await p.waitForTimeout(300);
ok('the phone’s back steps back to Equity Research', (await state()).route === 'equity' && await vis('#tab-equity'));
/* Build 53: the Watchlist is on My Portfolio. */
await p.evaluate(() => go('portfolio')); await p.waitForTimeout(300);
ok('the Watchlist sits on My Portfolio, not on Equity Research', await vis('#watchBox') && !(await p.evaluate(() => !!document.querySelector('#tab-equity [data-go="watchlist"]'))));
const segs = {};
for (const r of ['funds', 'reports', 'portfolio', 'setup']) { await p.evaluate((r) => go(r), r); await p.waitForTimeout(150); const st = await state(); segs[r] = st.seg + ':' + await p.evaluate(() => getComputedStyle(document.querySelector('header')).backgroundColor); }
ok('each area has its own soft colour', new Set(Object.values(segs).map((x) => x.split(':')[1])).size === 4 && Object.keys(segs).every((k) => segs[k].startsWith(k + ':')), JSON.stringify(segs));
ok('the bottom bar marks where you are', await p.evaluate(() => document.querySelector('.bottombar .on').getAttribute('data-bb')) === 'setup');
ok('IPO Research is there (build 52), and Mutual Fund Research (build 53)', await p.evaluate(() => /ipo\/index\.html#analyse/.test(String(window.openIpo && 'ipo/index.html#analyse'))) && await p.evaluate(() => { go('funds'); return /Scheme Type Screen/.test(document.getElementById('tab-funds').innerText); }));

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
