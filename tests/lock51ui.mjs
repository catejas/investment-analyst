/* Build 51 in the real app in Chrome: App Lock. Chrome's virtual
 * authenticator stands in for Face ID or a fingerprint: it can confirm the
 * user, or refuse. */
import { chromium } from 'playwright-core';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };

const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage();
const errs = [], dialogs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
p.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
const cdp = await ctx.newCDPSession(p);
await cdp.send('WebAuthn.enable');
const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
await p.goto('http://localhost:8848/index.html');
await p.waitForTimeout(2500);
await p.waitForFunction(() => window.appLock && window.go);
const locked = () => p.evaluate(() => document.documentElement.classList.contains('locked') && !document.getElementById('lockScreen').classList.contains('hidden'));

console.log('\nTurning it on');
await p.evaluate(() => go('setup')); await p.waitForTimeout(200);
ok('Setup has App Lock, off', /App Lock/.test(await p.evaluate(() => document.getElementById('lockBox').innerText)) && /Off\./.test(await p.evaluate(() => document.getElementById('lockBox').innerText)));
await p.click('#btnLockOn'); await p.waitForSelector('#lockCodeShow', { timeout: 15000 }).catch(() => {});
const code = await p.evaluate(() => { const t = (document.getElementById('lockCodeShow') || {}).textContent || ''; const m = /Recovery code: ([A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4})/.exec(t); return m ? m[1] : null; });
ok('on, with a recovery code shown once', !!code && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code) && await p.evaluate(() => !!appLock.state()), code);
ok('the code itself is not kept, only its hash', await p.evaluate((c) => !JSON.stringify(localStorage).includes(c.replace(/-/g, '')) && !JSON.stringify(localStorage).includes(c) && /^[0-9a-f]{64}$/.test(appLock.state().rec), code));

console.log('\nOpening the app');
await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
await p.reload(); await p.waitForTimeout(2000);
ok('it opens locked, the content hidden', await locked() && await p.evaluate(() => getComputedStyle(document.querySelector('.wrap')).visibility === 'hidden'));
await p.click('#btnUnlock'); await p.waitForTimeout(800);
ok('a refused check leaves it locked', await locked() && /Not unlocked/.test(await p.evaluate(() => document.getElementById('lockMsg').textContent)));
await cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
await p.click('#btnUnlock'); await p.waitForTimeout(800);
ok('the phone confirms it is you: unlocked', !(await locked()));

console.log('\nAfter time away');
await p.evaluate(() => { appLock.setAfter(50); document.dispatchEvent(new Event('visibilitychange')); });
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(120);
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForTimeout(200);
ok('it locks again after the set time away', await locked());

console.log('\nThe recovery code');
await p.evaluate(() => { document.querySelector('#lockScreen details').open = true; });
await p.fill('#lockCode', 'AAAA-BBBB-CCCC'); await p.click('#btnLockCode'); await p.waitForTimeout(300);
ok('a wrong code is refused', await locked() && /not the recovery code/.test(await p.evaluate(() => document.getElementById('lockMsg').textContent)));
await p.fill('#lockCode', code.toLowerCase()); await p.click('#btnLockCode'); await p.waitForTimeout(400);
ok('the code unlocks and turns the lock off', !(await locked()) && await p.evaluate(() => !appLock.state() && !localStorage.getItem('eq.lock')) && dialogs.some((d) => /App Lock is off/.test(d)));

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
