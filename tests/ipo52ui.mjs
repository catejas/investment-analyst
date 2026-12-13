/* Build 52 in the real app in Chrome: IPO Research (the IPO Analyst v4.6 in
 * ipo/) inside Investment Analyst. TEST IPO data only. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { ROOT } from './_paths.mjs';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const PAY = fs.readFileSync(ROOT + '/tests/fixtures/ipo/test-ipo-payload.json', 'utf8');
const BASE = 'http://localhost:8848/';
const today = new Date(), iso = (d) => d.toISOString().slice(0, 10);
const OLD_REC = { id: 'r1700000000000', ts: 1700000000000, source: 'Gemini', company: 'TEST Older Analysis Limited',
  data: { meta: { company: 'TEST Older Analysis Limited', ipo_type: 'SME', close_date: '2026-11-20' }, verdict: { recommendation: 'AVOID', scores: { ipo_quality: 41.5 } }, score_lines: {} } };
const LIST = { ts: Date.now(), list: [{ company: 'TEST Open Issue Limited', open_date: iso(new Date(today - 864e5)), close_date: iso(new Date(+today + 864e5)), type: 'Mainboard' }] };

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
await ctx.addInitScript(([rec, list]) => { try {
  localStorage.setItem('eq.navTest', 'on');
  if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
    if (!localStorage.getItem('ipo.library')) localStorage.setItem('ipo.library', JSON.stringify([rec]));
    localStorage.setItem('ipo.list', JSON.stringify(list)); localStorage.setItem('ipo.model', 'TEST-MODEL'); localStorage.setItem('ipo.key', 'TEST-SECRET'); }
} catch (e) {} }, [OLD_REC, LIST]);
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
const ready = async () => { await p.waitForTimeout(1800); await p.waitForFunction(() => document.readyState === 'complete'); };
const onIpo = () => p.evaluate(() => /\/ipo\/index\.html/.test(location.pathname));

console.log('\nHome and the IPO Research page');
await p.goto(BASE + 'index.html'); await ready();
ok('Needs Attention names the IPO open today', /IPO Research · 1 open now: TEST Open Issue Limited/.test(await p.evaluate(() => document.getElementById('homeAttention').innerText)));
ok('the IPO box’s sub-headings: Find & Analyse IPOs, IPO Reports, IPO Score Card', await p.evaluate(() => [...document.querySelectorAll('#tab-home .seg-ipo .ht-subs button')].map((x) => x.textContent).join('|')) === 'Find & Analyse IPOs|IPO Reports|IPO Score Card');
await p.click('#tab-home .seg-ipo .ht-head'); await p.waitForTimeout(300);
const hub = await p.evaluate(() => document.getElementById('tab-ipo').innerText);
ok('IPO Research lists its pages and the saved analyses, older IPO Analyst ones included', /Find & Analyse IPOs/.test(hub) && /1 open now · TEST Open Issue Limited/.test(hub) && /TEST Older Analysis Limited/.test(hub) && /SME · closes 20-11-2026 · AVOID · 41\.5\/100/.test(hub), hub.slice(0, 300));
ok('in lavender', await p.evaluate(() => document.documentElement.getAttribute('data-seg')) === 'ipo');
await p.click('#tab-ipo [data-ipo="analyse"]'); await ready();
ok('Find & Analyse IPOs opens IPO Research, framed as the app', await onIpo() && await p.title() === 'IPO Research — Investment Analyst'
  && await p.evaluate(() => document.getElementById('iaTitle').textContent) === 'Find & Analyse IPOs' && await p.evaluate(() => !document.getElementById('tab-analyse').classList.contains('hidden')));
ok('with the app’s bottom bar', await p.evaluate(() => [...document.querySelectorAll('.ia-bottom a')].map((a) => a.lastChild.textContent.trim() + '>' + a.getAttribute('href')).join(',')) === 'Home>../index.html#home,Reports>../index.html#reports,Portfolio>../index.html#portfolio,Setup>../index.html#setup');
ok('its own sub-pages as chips: Analyse, Reports, Score Card, Settings', await p.evaluate(() => [...document.querySelectorAll('header.ia-top nav button')].map((x) => x.textContent).join(',')) === 'Analyse,Reports,Score Card,Settings');
ok('its header is lavender', await p.evaluate(() => getComputedStyle(document.querySelector('header.ia-top')).backgroundColor) === 'rgb(238, 231, 253)');
ok('the PDF libraries are the app’s own, and no second service worker', await p.evaluate(() => [...document.scripts].map((s) => s.getAttribute('src')).filter(Boolean).join(',')) === '../vendor/html2canvas.min.js,../vendor/jspdf.umd.min.js,render.js,docs.js'
  && !/register\('sw\.js'\)/.test(await p.content()));
await p.click('header.ia-top nav [data-tab="score"]'); await p.waitForTimeout(200);
ok('a chip changes the page and its title', await p.evaluate(() => document.getElementById('iaTitle').textContent) === 'IPO Score Card' && /#score$/.test(p.url()));
await p.click('#iaBack'); await ready();
ok('back returns to the app’s IPO Research', !(await onIpo()) && await p.evaluate(() => currentRoute()) === 'ipo');

console.log('\nAn analysis, then its documents from Research Reports');
await p.goto(BASE + 'ipo/index.html#report'); await ready();
await p.click('#btnImport'); await p.fill('#importText', PAY); await p.click('#btnDoImport'); await p.waitForTimeout(600); await p.click('#btnSaveImport'); await p.waitForTimeout(600);
const newId = await p.evaluate(() => JSON.parse(localStorage.getItem('ipo.library'))[0].id);
ok('imported and saved on IPO Research', await p.evaluate(() => JSON.parse(localStorage.getItem('ipo.library')).map((r) => r.company).join('|')) === 'TEST Precision Components Limited|TEST Older Analysis Limited');
await p.click('.ia-bottom [data-ia="reports"]'); await ready();
ok('the bottom bar’s Reports opens Research Reports', !(await onIpo()) && await p.evaluate(() => currentRoute()) === 'reports');
await p.click('.rep-f[data-rf="ipo"]'); await p.waitForTimeout(200);
const rep = await p.evaluate(() => document.getElementById('reportsBox').innerText);
ok('the IPOs filter lists both analyses with the five documents', /IPOS/i.test(rep) && /TEST Precision Components Limited/.test(rep) && /TEST Older Analysis Limited/.test(rep) && !/\nCOMPANIES\n/i.test(rep.replace(/^[\s\S]*?Mutual Funds/, ''))
  && await p.evaluate(() => [...document.querySelectorAll('#reportsBox .ritem')][0].querySelectorAll('.dn').length) === 5, rep.slice(0, 260));
await p.click('.rep-f[data-rf="scores"]'); await p.waitForTimeout(200);
ok('Score Cards includes the IPO Score Card', /TEST Precision Components Limited/.test(await p.evaluate(() => document.getElementById('reportsBox').innerText)) && await p.evaluate(() => [...document.querySelectorAll('#reportsBox [data-ipodoc]')].every((x) => x.getAttribute('data-ipodoc') === 'score')));
await p.click('.rep-f[data-rf="ipo"]'); await p.waitForTimeout(200);
await p.click('.rep-lang[data-lang="gu"]'); await p.waitForTimeout(150);
ok('a language choice for the IPO documents, ENG or GUJ', await p.evaluate(() => document.querySelector('.rep-lang.on').getAttribute('data-lang')) === 'gu');
await p.click('.rep-lang[data-lang="en"]'); await p.waitForTimeout(150);
await p.evaluate(() => { document.querySelector('#reportsBox details.docfold').open = true; });
await p.click(`#reportsBox [data-ipodoc="exec"][data-ipoid="${newId}"][data-ipoact="make"]`);
await p.waitForFunction(() => /\/ipo\//.test(location.pathname) && document.getElementById('pvFrame') && /TEST Precision/.test(document.getElementById('pvFrame').srcdoc || ''), null, { timeout: 30000 }).catch(() => {});
ok('its PDF button opens IPO Research and builds that analysis’s Executive Summary', await onIpo() && await p.evaluate(() => document.getElementById('libSel').value) === newId
  && await p.evaluate(() => /TEST Precision/.test(document.getElementById('pvFrame').srcdoc) && !document.getElementById('preview').classList.contains('hidden')));
await p.evaluate(() => document.getElementById('pvBack').click());
await p.goto(BASE + 'ipo/index.html#rec=nothere'); await ready();
ok('a link to an analysis not on this phone says so', /not saved on this device/.test(await p.evaluate(() => document.getElementById('docMsg').textContent)));

console.log('\nShared storage');
await p.goto(BASE + 'index.html#setup'); await ready();
ok('the equity side keeps its own keys now: the model choice carried to eq.model', await p.evaluate(() => localStorage.getItem('eq.model')) === 'TEST-MODEL');
const bk = await p.evaluate(() => backupObject());
ok('a backup carries IPO Research’s analyses and list, never its API key', /TEST Precision/.test(bk.ipo['ipo.library'] || '') && !!bk.ipo['ipo.list'] && !('ipo.key' in bk.ipo));
await p.evaluate(() => localStorage.setItem('ipo.library', JSON.stringify([JSON.parse(localStorage.getItem('ipo.library'))[0]])));
const rs = await p.evaluate((o) => restoreObject(o), bk);
ok('a restore adds the IPO analyses this phone lacks', rs.ok && rs.ipoAdded === 1 && await p.evaluate(() => JSON.parse(localStorage.getItem('ipo.library')).length) === 2, JSON.stringify(rs));
ok('Setup points to IPO Research’s settings', /IPO Research Settings/.test(await p.evaluate(() => document.getElementById('ipoSetBox').innerText)));

console.log('\nApp Lock covers IPO Research');
const cdp = await ctx.newCDPSession(p); await cdp.send('WebAuthn.enable');
await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
await p.evaluate(() => localStorage.setItem('eq.lockTest', 'on'));
await p.evaluate(() => appLock.on()); await p.waitForTimeout(800);
ok('the lock is on, and a backup leaves it out', await p.evaluate(() => !!appLock.state() && !('eq.lock' in backupObject().settings)));
await p.evaluate(() => sessionStorage.removeItem('ia.unlockedAt'));
await p.goto(BASE + 'ipo/index.html#score'); await p.waitForTimeout(3000);
ok('opening IPO Research while locked asks first, then returns there', await onIpo() && /#score$/.test(p.url()) && await p.evaluate(() => !!sessionStorage.getItem('ia.unlockedAt')), p.url());
await p.click('.ia-bottom [data-ia="home"]'); await ready();
ok('moving between the pages does not ask again', await p.evaluate(() => !document.documentElement.classList.contains('locked') && document.getElementById('lockScreen').classList.contains('hidden')));
await p.evaluate(() => { localStorage.removeItem('eq.lock'); localStorage.removeItem('eq.lockTest'); });

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
