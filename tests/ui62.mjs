/* Build 62: the follow-up offered at once after a save (and run through the
 * API when allowed), alerts on the phone (the list sealed into a GitHub
 * secret), guidance and consensus on the company page, the IPO listing
 * record, and the wide layout. TEST data; GitHub and the model are mocked. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import vm from 'node:vm';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
/* a key pair for the mocked repository, made with the app's own nacl */
const ctxN = { window: {}, self: {}, Uint8Array, crypto: globalThis.crypto }; ctxN.window = ctxN; ctxN.self = ctxN;
vm.createContext(ctxN); vm.runInContext(fs.readFileSync(new URL('../app/vendor/nacl-fast.min.js', import.meta.url), 'utf8'), ctxN);
vm.runInContext(fs.readFileSync(new URL('../app/vendor/sealedbox.js', import.meta.url), 'utf8'), ctxN);
const kp = ctxN.nacl.box.keyPair();
const port = [{ id: 't1', symbol: 'TSTA', side: 'buy', qty: 10, price: 100, date: '2025-01-10', charges: 0 }];
const watch = [{ symbol: 'TSTW', name: 'TEST Watch Ltd', added: 1, price: null }];
const ipoLib = [{ id: 'ipo1', company: 'TEST Issue One', data: { meta: { company: 'TEST Issue One', close_date: '2026-11-20' }, verdict: { scores: { listing_gain: 72 } } } },
  { id: 'ipo2', company: 'TEST Issue Two', data: { meta: { company: 'TEST Issue Two', close_date: '2026-10-02' }, verdict: { scores: { listing_gain: 30 } } } },
  { id: 'ipo3', company: 'TEST Issue Three', data: { meta: { company: 'TEST Issue Three', close_date: '2099-01-01' }, verdict: { scores: { listing_gain: 80 } } } }];
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(([p, w, il]) => {
  try { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('eq.navTest', 'on'); localStorage.setItem('eq.portfolio', p); localStorage.setItem('eq.watch', w); localStorage.setItem('ipo.library', il); localStorage.setItem('ipo.outcomes', JSON.stringify({ ipo2: { listed_pct: -4, ts: 1 } })); localStorage.setItem('eq.ghToken', 'github_pat_TESTTOKEN000000000000000'); sessionStorage.setItem('seeded', '1'); } } catch (e) {}
  const sub = { endpoint: 'https://push.example.com/TEST', keys: { p256dh: 'BTEST', auth: 'ATEST' } };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager: { getSubscription: () => Promise.resolve(window.__sub || null), subscribe: (o) => { window.__subOpts = o; window.__sub = { toJSON: () => sub, options: o, unsubscribe: () => { window.__sub = null; return Promise.resolve(true); } }; return Promise.resolve(window.__sub); } } }), register: () => Promise.resolve({}), addEventListener: () => {}, getRegistrations: () => Promise.resolve([]), controller: null } });
  window.PushManager = function(){}; try { Notification.requestPermission = () => Promise.resolve('granted'); } catch (e) {}
}, [JSON.stringify(port), JSON.stringify(watch), JSON.stringify(ipoLib)]);
const p = await ctx.newPage(); const errs = [], dialogs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
let putBody = null, deleted = 0, dispatched = null, apiAsked = null;
await p.route('https://api.github.com/repos/*/*/actions/secrets/public-key', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ key_id: 'KID1', key: Buffer.from(kp.publicKey).toString('base64') }) }));
await p.route('https://api.github.com/repos/*/*/actions/secrets/ALERTS_CONFIG', (r) => { if (r.request().method() === 'PUT') { putBody = JSON.parse(r.request().postData()); return r.fulfill({ status: 201, body: '' }); } deleted++; return r.fulfill({ status: 204, body: '' }); });
await p.route('https://api.github.com/repos/*/*/actions/workflows/alerts.yml/dispatches', (r) => { dispatched = JSON.parse(r.request().postData()); r.fulfill({ status: 204, body: '' }); });
await p.route('https://api.anthropic.com/v1/messages', (r) => { apiAsked = JSON.parse(r.request().postData()); r.fulfill({ contentType: 'application/json', body: JSON.stringify({ content: [{ type: 'text', text: 'Here is the follow-up.\n```json\n{"run":{"topUp":true}}\n```' }] }) }); });
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && EQ.completeness && window.go && window.paintAlerts);

console.log('\nAlerts on this phone');
await p.evaluate(() => go('setup')); await p.waitForTimeout(300);
let t = await p.evaluate(() => document.getElementById('alertsBox').innerText);
ok('the Alerts box in Setup, off, with the companies to watch', /Alerts on This Phone/i.test(t) && /Off · 2 companies to watch now/.test(t), t);
await p.evaluate(() => alertsTurnOn()); await p.waitForTimeout(800);
t = await p.evaluate(() => document.getElementById('alertsBox').innerText);
ok('turned on: the list sealed and saved as a GitHub secret', putBody && putBody.key_id === 'KID1' && /On · 2 companies/.test(t), t);
const opened = putBody && ctxN.sealOpenForTest(Uint8Array.from(Buffer.from(putBody.encrypted_value, 'base64')), kp.publicKey, kp.secretKey);
const cfg = opened && JSON.parse(Buffer.from(opened).toString());
ok('only the repository’s private key opens it: the held and watched companies, the phone’s address, the signing key', cfg && cfg.items.map((x) => x.s).join() === 'TSTA,TSTW' && cfg.items[0].kinds.includes('held') && cfg.sub.endpoint === 'https://push.example.com/TEST' && cfg.vapid.publicKey.length > 80 && cfg.vapid.privateKey.length > 40, JSON.stringify(cfg && cfg.items));
ok('the phone subscribed with the same signing key', await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('eq.alertVapid')); return !!window.__subOpts && window.__subOpts.applicationServerKey.length === 65 && v.publicKey.length > 80; }));
ok('the signing key is left out of backups', /alertVapid/.test(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/eq\\\.\(ghToken[^)]*\)/)[0]));
await p.click('#btnAlertsTest'); await p.waitForTimeout(300);
ok('Send a Test starts the alerts job with test=yes', dispatched && dispatched.inputs.test === 'yes');
await p.evaluate(() => { WATCH.push({ symbol: 'TSTX', name: 'TEST X' }); });
ok('a change in the companies asks for an update in Needs Attention', await p.evaluate(() => alertsItems().length === 1));
await p.click('#btnAlertsUpdate'); await p.waitForTimeout(600);
const cfg2 = JSON.parse(Buffer.from(ctxN.sealOpenForTest(Uint8Array.from(Buffer.from(putBody.encrypted_value, 'base64')), kp.publicKey, kp.secretKey)).toString());
ok('Update the List re-seals it with the new company', cfg2.items.length === 3 && await p.evaluate(() => alertsItems().length === 0));
await p.click('#btnAlertsOff'); await p.waitForTimeout(500);
ok('Turn Off removes the secret and the subscription', deleted === 1 && await p.evaluate(() => window.__sub === null && localStorage.getItem('eq.alertsOn') === 'off'));

console.log('\nFewer steps: the follow-up at once');
const rec = { id: 'r-test', kind: 'company', company: 'TEST Co', data: { run: { reporting: { unit: 'crore' } }, companies: [{ symbol: 'TSTA', name: 'TEST Co' }] } };
const hasPrompt = await p.evaluate((r) => !!EQ.completeness.topUpPrompt(r.data), rec);
ok('a thin record has a follow-up prompt', hasPrompt);
dialogs.length = 0;
let how = await p.evaluate((r) => { window.copyTopUp = function(){ window.__copied = true; }; return flowOfferGaps(r); }, rec);
ok('without the API: offered at once, and copied on yes', how === 'copied' && await p.evaluate(() => window.__copied === true) && /still thin/.test(dialogs[0] || ''), dialogs[0]);
await p.evaluate(() => { localStorage.setItem('eq.apiFollow', 'on'); localStorage.setItem('eq.key', 'sk-ant-TEST'); localStorage.setItem('eq.model', 'claude-sonnet-5-5'); });
how = await p.evaluate((r) => flowOfferGaps(r), rec); await p.waitForTimeout(800);
ok('with the API: the follow-up goes to the model with web search', how === 'api' && apiAsked && apiAsked.model === 'claude-sonnet-5-5' && apiAsked.tools[0].type === 'web_search_20250305' && apiAsked.messages[0].content.length > 100);
ok('and the reply lands in the import box, read', await p.evaluate(() => /topUp/.test(document.getElementById('importText').value) && !document.getElementById('importCard').classList.contains('hidden')));
await p.evaluate((r) => flowOfferGaps(r), rec); const third = await p.evaluate((r) => flowOfferGaps(r), rec);
ok('offered at most twice for one record', third === null);
ok('Setup has the switch', await p.evaluate(() => !!document.getElementById('apiFollow')));
ok('the model list is current, an old saved model moved to 5.5', await p.evaluate(() => [...document.querySelectorAll('#model option')].every((o) => /-5-5$/.test(o.value))));

console.log('\nThe IPO listing record, on the Backtests page');
await p.evaluate(() => go('backtest')); await p.waitForFunction(() => document.getElementById('ipoRecord'), null, { timeout: 15000 }); await p.waitForTimeout(300);
t = await p.evaluate(() => document.getElementById('ipoRecord').innerText);
ok('closed issues only, with our call', /TEST Issue One/.test(t) && /TEST Issue Two/.test(t) && !/Issue Three/.test(t) && /Gain/.test(t) && /No Gain/.test(t), t);
ok('the recorded −4% on a "no gain" call is right', /right 1 of 1/.test(t));
await p.fill('.ipo-out[data-id="ipo1"]', '-2.5'); await p.dispatchEvent('.ipo-out[data-id="ipo1"]', 'change'); await p.waitForTimeout(200);
t = await p.evaluate(() => document.getElementById('ipoRecord').innerText);
ok('typing a listing gain updates the shared record and the rate', /right 1 of 2 times \(50%\)/.test(t) && await p.evaluate(() => JSON.parse(localStorage.getItem('ipo.outcomes')).ipo1.listed_pct === -2.5), t.slice(0, 160));

console.log('\nGuidance and consensus on the company page');
const real = fs.readFileSync(new URL('./fixtures/real/107fec97-attachment.txt', import.meta.url), 'utf8');
const pnb = JSON.parse(real.slice(real.indexOf('{'), real.lastIndexOf('}') + 1));
const gh = await p.evaluate((d) => { const div = document.createElement('div'); div.innerHTML = stockGuideHtml([{ id: 'x', kind: 'company', data: d }], { target: 140 }); return div.textContent; }, pnb);
ok('the guidance record: promised against delivered', /Guidance Record/.test(gh) && /GNPA below 6%/.test(gh) && /delivered at 5\.73%/.test(gh), gh.slice(0, 300));
ok('the street beside ours: Trendlyne’s EPS 16.5 and 18, our base ₹145', /Consensus Beside Ours/.test(gh) && /16\.5/.test(gh) && /18/.test(gh) && /₹145/.test(gh) && /Trendlyne, 20-07-2026, 18 estimates, revisions up/.test(gh), gh.slice(gh.indexOf('Consensus'), gh.indexOf('Consensus') + 400));

console.log('\nThe wide layout');
await p.setViewportSize({ width: 1280, height: 900 }); await p.evaluate(() => go('portfolio')); await p.waitForTimeout(300);
ok('on a wide screen the page is wider (build 63: one width for header, page and bar; cards one above another)', await p.evaluate(() => { const w = document.querySelector('.wrap').getBoundingClientRect().width; return w > 1000 && getComputedStyle(document.getElementById('tab-portfolio')).display !== 'grid'; }));
ok('the bottom bar keeps to the page width', await p.evaluate(() => { const a = document.querySelector('.bottombar').getBoundingClientRect(), b = document.querySelector('.wrap').getBoundingClientRect(); return Math.abs(a.left - b.left) < 1 && Math.abs(a.right - b.right) < 1; }));
ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
