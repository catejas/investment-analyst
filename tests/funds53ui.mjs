/* Build 53 in the real app in Chrome: Mutual Fund Research on the fixed fund
 * study in tests/fixtures/funds (real AMFI NAV figures, 3 schemes a type),
 * with a TEST reply from the research tool. Also the small UI changes. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { ROOT } from './_paths.mjs';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const FIX = ROOT + '/tests/fixtures/funds/';
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }); /* the service worker would fetch data/funds itself, past page.route */
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage();
const errs = [], dialogs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0]));
p.on('dialog', (d) => { dialogs.push(d.message()); d.type() === 'prompt' ? d.accept('TEST note for the review') : d.accept(); });   /* build 63: Take Out / Put In asks for a note */
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.route('**/data/funds/**', (r) => { const f = FIX + r.request().url().split('/data/funds/')[1].split('?')[0];
  return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: 'application/json', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); });
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.EQ.funds && window.go);

console.log('\nMutual Fund Research');
await p.click('.bottombar [data-go="funds"]'); await p.waitForTimeout(300);
ok('MF on the bottom bar opens Mutual Fund Research: the screen, the Top 5, the comparison, the Fund Card (build 61)', await p.evaluate(() => [...document.querySelectorAll('#fundHub .lrow b')].map((x) => x.textContent).join('|')) === 'Scheme Type Screen|Top 5 Scheme Types|Fund House Comparison|Fund Card');
await p.click('#fundHub [data-go="fundscreen"]');
await p.waitForFunction(() => /NAVs to 10-12-2026/.test(document.getElementById('fundScreenBox').innerText), null, { timeout: 15000 }).catch(() => {});
const scr = await p.evaluate(() => document.getElementById('fundScreenBox').innerText);
ok('every scheme type in its SEBI group: Equity, Hybrid, Index Funds & ETFs, Debt', ['EQUITY', 'HYBRID', 'INDEX FUNDS & ETFS', 'DEBT'].every((g) => scr.toUpperCase().includes(g)) && /Small Cap/.test(scr) && /Liquid/.test(scr), scr.slice(0, 160));
ok('6 months, 1, 3 and 5 years for every type', /6 M\s+1 Y\s+3 Y\s+5 Y/.test(scr));
ok('five stars marked: the Top 5', await p.evaluate(() => document.querySelectorAll('#fundScreenBox .fstar.on').length) === 5);
const first = await p.evaluate(() => fundTop());
ok('Top 5 From is on one line, and Equity by default', await p.evaluate(() => new Set([...document.querySelectorAll('.ffrom')].map((x) => Math.round(x.getBoundingClientRect().top))).size === 1 && document.querySelector('.ffrom.on').getAttribute('data-v') === 'equity'));
ok('headings in capitals: Scheme Type', /Scheme Type\s+6 M/.test(scr));
await p.click('.ffrom[data-v="equity"]'); await p.waitForTimeout(200);
const eqTop = await p.evaluate(() => { const R = fundRanked(); return fundTop(R).map((k) => R.find((r) => r.key === k).group); }); /* equity is the default */
ok('"Top 5 From Equity" draws the five from equity types only', eqTop.length === 5 && eqTop.every((g) => g === 'equity'), eqTop.join());
await p.click('.ffrom[data-v="all"]'); await p.waitForTimeout(200);
ok('"All" draws on every group\u2019s leaders, each scored within its group', await p.evaluate(() => { const R = fundRanked(); return new Set(fundTop(R).map((k) => R.find((r) => r.key === k).group)).size >= 2; }));
await p.click('.ffrom[data-v="equity"]'); await p.waitForTimeout(200);
const out = first[4], add = await p.evaluate((top) => fundRanked().find((r) => r.eligible && !top.includes(r.key)).key, first);
await p.click(`.fstar[data-fk="${out}"]`); await p.waitForTimeout(150); await p.click(`.fstar[data-fk="${add}"]`); await p.waitForTimeout(150);
ok('a star swaps a type in or out of the Top 5, each change with its note (build 63)', await p.evaluate(() => fundTop()).then((t) => t.includes(add) && !t.includes(out) && t.length === 5) && await p.evaluate(([a, o]) => { const r = JSON.parse(localStorage.getItem('eq.funds')).review || []; return r.length === 2 && r.some((x) => x.key === a && x.act === 'in') && r.some((x) => x.key === o && x.act === 'out' && /TEST note/.test(x.note)); }, [add, out]) && /Your Review/i.test(await p.evaluate(() => document.getElementById('fundScreenBox').textContent)));
await p.evaluate(() => setFold('fund:weights', true)); await p.waitForTimeout(150);
await p.fill('#fw-returns', '0'); await p.fill('#fw-riskAdj', '0'); await p.fill('#fw-consistency', '0'); await p.fill('#fw-downside', '100'); await p.fill('#fw-outlook', '0');
await p.click('#btnFundFwSave'); await p.waitForTimeout(200);
const byFall = await p.evaluate(() => fundRanked().filter((r) => r.group === 'equity')[0].key);
ok('your weights change the order (all on protection in falls: the calmest equity type leads equity)', byFall !== first[0], byFall);
await p.evaluate(() => { document.getElementById('btnFundFwReset').click(); const a = document.getElementById('btnFundAuto'); if (a) a.click(); }); await p.waitForTimeout(200);
await p.click('#btnFundApprove'); await p.waitForTimeout(200);
ok('Approve Top 5', await p.evaluate(() => fundApproved()) && /Approved/.test(await p.evaluate(() => document.getElementById('fundScreenMsg').textContent)));
ok('build 54: the Top 5 first; every other type in a fold', await p.evaluate(() => { const b = document.getElementById('fundScreenBox'); const f = b.querySelector('details[data-fold="fund:all"]'); return b.querySelector('.ftbl').querySelectorAll('tr.top').length === 5 && !!f && /All Other Scheme Types/.test(f.querySelector('summary').textContent) && f.querySelectorAll('tr.top').length === 0; }));
await p.click('#btnFundWithdraw'); await p.waitForTimeout(200);
ok('build 54: an approval can be withdrawn', !(await p.evaluate(() => fundApproved())) && /withdrawn/.test(await p.evaluate(() => document.getElementById('fundScreenMsg').textContent)));
await p.click('#btnFundApprove'); await p.waitForTimeout(200);
await p.click('#fundScreenBox [data-doc="fundscreen"][data-act="make"]');
await p.waitForFunction(() => { const f = document.querySelector('#preview iframe'); return f && /Scheme Type Screen/.test(f.srcdoc || ''); }, null, { timeout: 30000 }).catch(() => {});
const sdoc = await p.evaluate(() => { const f = document.querySelector('#preview iframe'); return f ? f.srcdoc : ''; });
ok('the Scheme Type Screen report: Top 5, every type, charts each with what it shows', /Top 5 Scheme Types · approved/.test(sdoc) && (sdoc.match(/What it shows/g) || []).length >= 6 && /What the Regular Plan Costs/.test(sdoc) && /Method in Full/.test(sdoc), (sdoc.match(/What it shows/g) || []).length);
ok('with the approved footnote on its pages', /not a SEBI-registered|academic/i.test(sdoc));
await p.evaluate(() => document.getElementById('preview').classList.add('hidden'));

console.log('\nThe Top 5, the research tool, the comparison');
await p.evaluate(() => go('fundtop5')); await p.waitForTimeout(800);
const tp = await p.evaluate(() => document.getElementById('fundTopBox').innerText);
ok('the five approved types with their returns, each to compare', (tp.match(/Compare Fund Houses/g) || []).length === 5 && /Approved 13-12-2026|Approved \d\d-\d\d-\d{4}/.test(tp));
await p.click('#btnFundPrompt'); await p.waitForTimeout(1500);
const prompt = await p.evaluate(() => LAST_PROMPT);
const top = await p.evaluate(() => fundTop().map((k) => FUND_TYPES[k] && FUND_TYPES[k].name));
ok('the prompt: one part per type, the leading funds by code, no returns asked', /PART 1 of 5/.test(prompt) && /PART 5 of 5/.test(prompt) && /do NOT send returns/.test(prompt) && top.every((n) => prompt.includes(n)), top.join());
const k0 = await p.evaluate(() => fundTop()[0]), T0 = await p.evaluate((k) => ({ name: FUND_TYPES[k].name, codes: fundScored(k, 'direct').filter((f) => f.score != null).map((f) => f.code) }), k0);
const reply = 'Part 1\n```json\n' + JSON.stringify({ fundResearch: { part: '1 of 5', asOf: '2026-11', type: T0.name, outlook: { view: 'positive', why: 'TEST outlook for the test', risks: ['TEST risk'], drivers: { global: 'TEST global force', budget: 'TEST budget force' }, marketNow: { date: '2026-12-11', benchmark: 'TEST Index', level: 1000, change1y: 5 }, forecast: { view: 'TEST forecast', returnRange: [8, 12], basis: 'TEST basis' } },
  typeAum: { totalCr: 100000, asOf: '2026-11', history: [{ period: '2024-03', aumCr: 60000 }, { period: '2025-03', aumCr: 80000 }, { period: '2026-11', aumCr: 100000 }] },
  managers: [{ name: 'TEST Manager 0', schemes: [T0.codes[0]], experienceYears: 20, career: 'TEST career', trackRecord: [{ fund: 'TEST Old Fund', from: '2006', to: '2016', cagr: 15, benchmarkCagr: 12 }] }],
  schemes: T0.codes.map((c, i) => ({ code: c, aumCr: 5000 + i * 1000, terDirect: 0.5 + i * 0.1, terRegular: 1.5 + i * 0.1, manager: 'TEST Manager ' + i, managerSince: '2018', top5Weight: 25, largeMidSmall: [60, 25, 15], pe: 30 })) } }) + '\n```';
await p.fill('#fundReply', reply); await p.click('#btnFundRead'); await p.waitForTimeout(300);
ok('the reply read and kept: fund facts and outlook for the type', new RegExp('Read 1 scheme type: ' + T0.name.replace(/[()&]/g, '.') + ' \\(' + T0.codes.length + ' funds\\)').test(await p.evaluate(() => document.getElementById('fundReplyMsg').textContent)) && await p.evaluate((k) => JSON.parse(localStorage.getItem('eq.funds')).research.types[k].outlook.view, k0) === 'positive');
ok('the outlook now counts in the screen’s score', await p.evaluate((k) => fundRanked().find((r) => r.key === k).pillars.outlook, k0) === 85);
await p.click(`#fundTopBox [data-fcmp="${k0}"]`); await p.waitForTimeout(800);
const cmp = await p.evaluate(() => document.getElementById('fundCmpBox').innerText);
ok('Compare Fund Houses opens that type: every fund house, 6 M to 5 Y, score', (await p.evaluate(() => currentRoute())) === 'fundcompare' && cmp.includes(T0.name) && /6 M\s+1 Y\s+3 Y\s+5 Y\s+Score/.test(cmp), cmp.slice(0, 400));
await p.click('.fpv[data-v="regular"]'); await p.waitForTimeout(300);
ok('the same table for the Regular plans', /Regular schemes from/.test(await p.evaluate(() => document.getElementById('fundCmpBox').innerText)));
await p.click(`#fundCmpBox [data-doc="fundcompare-${k0}"][data-act="make"]`);
await p.waitForFunction(() => { const f = document.querySelector('#preview iframe'); return f && /Fund House Comparison/.test(f.srcdoc || '') && !document.getElementById('preview').classList.contains('hidden'); }, null, { timeout: 30000 }).catch(() => {});
const cdoc = await p.evaluate(() => { const f = document.querySelector('#preview iframe'); return f ? f.srcdoc : ''; });
ok('the type’s Fund House Comparison report: returns by period (four charts, the ten leaders of each), growth, risk, cost, the funds inside, the leaders', cdoc.includes(T0.name) && /Returns by Period, the Leaders of Each/.test(cdoc) && ['6 Months', '1 Year', '3 Years', '5 Years'].every((pr) => cdoc.includes(' · ' + pr + ': the ten leading fund houses')) && /What ₹10,000 became/i.test(cdoc) && /Direct Against Regular, and Cost/.test(cdoc) && /Inside the Leading Funds/.test(cdoc) && /the Leaders and What to Watch/i.test(cdoc), (cdoc.match(/What it shows/g) || []).length);
ok('the research tool’s facts in it: outlook, expense ratios, managers', /TEST outlook for the test/.test(cdoc) && /TEST Manager 0/.test(cdoc) && /0\.50% \/ 1\.50%/.test(cdoc));
ok('build 54: the outlook\u2019s forces, the market now, the 12-month view', /Outlook and the Forces Behind It/.test(cdoc) && /TEST global force/.test(cdoc) && /TEST budget force/.test(cdoc) && /\+8% to \+12%/.test(cdoc));
ok('build 54: fund size of the type, its trend, and each house', /Fund Size, the Type and Its Houses/.test(cdoc) && /₹1,00,000 Crs/.test(cdoc) && /assets of the scheme type/.test(cdoc));
ok('build 54: who runs the leading funds, with a track record', /Who Runs the Leading Funds/.test(cdoc) && /TEST Old Fund/.test(cdoc) && /20 years in markets/.test(cdoc));
await p.evaluate(() => document.getElementById('preview').classList.add('hidden'));
await p.evaluate(() => go('fundtop5')); await p.waitForTimeout(300);
await p.click('#fundTopBox [data-doc="fundcompare"][data-act="make"]');
await p.waitForFunction(() => { const f = document.querySelector('#preview iframe'); return f && /The Five Types Side by Side/.test(f.srcdoc || ''); }, null, { timeout: 40000 }).catch(() => {});
ok('the Top 5 report puts the five side by side, then each in turn', await p.evaluate((names) => { const d = document.querySelector('#preview iframe').srcdoc; return /The Five Types Side by Side/.test(d) && names.every((n) => d.includes(n)); }, top));
await p.evaluate(() => document.getElementById('preview').classList.add('hidden'));
await p.evaluate(() => go('funds')); await p.waitForTimeout(300);
ok('the hub’s flow: screened, approved, researched (one of five), compared', /✓\s*Screen Types/.test(await p.evaluate(() => document.getElementById('fundFlow').innerText)) && /✓\s*Approve Top 5/.test(await p.evaluate(() => document.getElementById('fundFlow').innerText)));

await p.evaluate(() => go('reports')); await p.waitForTimeout(600);
await p.click('.rep-f[data-rf="funds"]'); await p.waitForTimeout(300);
const rp = await p.evaluate(() => document.getElementById('reportsBox').innerText);
ok('Research Reports lists the fund reports: the screen, the Top 5 comparison, each type', /MUTUAL FUNDS/i.test(rp) && /Scheme Type Screen · 44 scheme types/.test(rp) && /Top 5 · Fund House Comparison/.test(rp) && top.every((n) => rp.includes(n)), rp.slice(0, 300));
ok('no stray alerts from other pages\u2019 buttons', !dialogs.some((d) => /Each weight must be/.test(d)), dialogs.join(' | '));
ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
