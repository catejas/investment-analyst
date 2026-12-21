/* Build 58: data safety (encrypted backups, the GitHub gist copy, the backup
 * reminder, the storage status) and Fetch Now without company names. TEST data. */
import { chromium } from 'playwright-core';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => d.accept('TEST-passphrase-123'));
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
const sent = []; let gist = null;
await p.route('https://api.github.com/**', async (r) => {
  const u = r.request().url(), m = r.request().method(), body = r.request().postData();
  sent.push({ u, m, body });
  if (/\/dispatches$/.test(u)) return r.fulfill({ status: 204, body: '' });
  if (/\/gists\?/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(gist ? [gist] : []) });
  if (/\/gists$/.test(u) && m === 'POST') { const j = JSON.parse(body); gist = { id: 'g1', description: j.description, files: { 'investment-analyst-backup.json': { content: j.files['investment-analyst-backup.json'].content } } }; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(gist) }); }
  if (/\/gists\/g1$/.test(u) && m === 'PATCH') { const j = JSON.parse(body); gist.files['investment-analyst-backup.json'].content = j.files['investment-analyst-backup.json'].content; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(gist) }); }
  if (/\/gists\/g1$/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(gist) });
  return r.fulfill({ status: 404, body: '{}' });
});
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.encryptBackup && window.EQLib);

console.log('\nEncrypted backups');
const rt = await p.evaluate(async () => { const o = { kind: 'equity-analyst-backup', records: [{ id: 'x' }], settings: { 'eq.TEST': '1' } };
  const e = await encryptBackup(o, 'TEST-passphrase-123'); const back = await decryptBackup(e, 'TEST-passphrase-123');
  let wrong = ''; try { await decryptBackup(e, 'nope'); } catch (x) { wrong = x.message; }
  return { kind: e.kind, plain: JSON.stringify(e).includes('eq.TEST'), same: JSON.stringify(back) === JSON.stringify(o), wrong }; });
ok('a backup encrypts and opens with its passphrase, and not without', rt.kind === 'investment-analyst-backup-enc' && !rt.plain && rt.same && /does not open/.test(rt.wrong), JSON.stringify(rt));
await p.evaluate(() => { set('eq.backupPass', 'TEST-passphrase-123'); set('eq.ghToken', 'github_pat_TESTTESTTESTTESTTESTTEST'); set('eq.gistId', 'g9'); });
ok('the passphrase, gist id and token never go into a backup', await p.evaluate(() => { const s = backupObject().settings; return !('eq.backupPass' in s) && !('eq.gistId' in s) && !('eq.ghToken' in s); }));

console.log('\nThe GitHub copy');
await p.evaluate(() => localStorage.removeItem('eq.gistId'));
await p.evaluate(() => backupToGist());
const post = sent.find((x) => /\/gists$/.test(x.u) && x.m === 'POST');
ok('a secret gist is made, holding only the encrypted backup', !!post && JSON.parse(post.body).public === false && /investment-analyst-backup-enc/.test(post.body) && !/equity-analyst-backup"/.test(JSON.parse(JSON.parse(post.body).files['investment-analyst-backup.json'].content).data || ''));
await p.evaluate(() => backupToGist());
ok('the next backup updates the same gist', sent.some((x) => /\/gists\/g1$/.test(x.u) && x.m === 'PATCH'));
await p.evaluate(() => { set('eq.TESTmark', 'kept'); });
const res = await p.evaluate(async () => { localStorage.removeItem('eq.TESTmark'); const r = await restoreFromGist(); return { r, mark: get('eq.TESTmark', '') }; });
ok('restoring from the gist brings the settings back', res.r.ok && res.mark === '', JSON.stringify(res));
ok('the last backup is recorded', await p.evaluate(() => Date.now() - Number(get('eq.lastBackup', '0')) < 60000 && get('eq.lastBackupHow', '') === 'GitHub'));

console.log('\nThe reminder');
await p.evaluate(() => { const lib = libRead(); lib.push({ id: 'TESTREC', kind: 'company', line: 'C|TEST', ts: Date.now(), data: { run: {}, companies: [{ name: 'TEST Co', symbol: 'TEST' }] } }); libWrite(lib); set('eq.lastBackup', String(Date.now() - 20 * 864e5)); });
ok('Needs Attention asks for a backup after 14 days', await p.evaluate(() => homeItems().some((x) => /Back up<\/b> · the last backup was 20 days ago/.test(x.html))));
await p.evaluate(() => set('eq.lastBackup', String(Date.now())));
ok('and stops once backed up', await p.evaluate(() => !homeItems().some((x) => /Back up<\/b>/.test(x.html))));
await p.evaluate(() => { go('setup'); paintSafety(); }); await p.waitForTimeout(400);
ok('Setup shows the storage status and the backup choices', await p.evaluate(() => { const t = document.getElementById('safetyBox').textContent; return /Keep It Safe/i.test(t) && /promised to keep/.test(t) && !!document.getElementById('bkAuto') && !!document.getElementById('btnBkGist'); }));

console.log('\nFetch Now');
sent.length = 0;
await p.evaluate(() => document.getElementById('btnFetchNow').click()); await p.waitForTimeout(500);
const d = sent.find((x) => /dispatches$/.test(x.u));
ok('Fetch Now starts the job without naming any company', !!d && JSON.parse(d.body).inputs.symbols === '', d && d.body);

ok('no page errors', !errs.length, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
