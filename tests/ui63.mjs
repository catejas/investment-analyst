/* Build 63: the page follows the screen (header, page and bar on one width;
 * all six bar buttons on a computer), the Fund House Comparison ranked on the
 * period clicked with the Top 5 shown and the rest folded, the Top 5's one
 * .json file and joined pieces, the follow-up, Update and Import on the
 * screen, and the Executive Summary and Fund Fact Sheet. TEST research data. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const geo = async (url, w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' }); await ctx.addInitScript(() => { localStorage.setItem('eq.navTest', 'on'); });
  const p = await ctx.newPage(); await p.goto(url); await p.waitForTimeout(1800);
  const g = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right)]; };
    const bar = document.querySelector('.bottombar') || document.querySelector('.ia-bottom');
    return { wrap: r('.wrap'), head: r('header .in'), bar: bar && [Math.round(bar.getBoundingClientRect().left), Math.round(bar.getBoundingClientRect().right)], seen: [...bar.querySelectorAll('button, a')].filter((x) => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.width > 20; }).length, sw: document.documentElement.scrollWidth }; });
  await ctx.close(); return g; };

console.log('\nThe page follows the screen');
for (const [w, h] of [[1890, 950], [1366, 768], [1024, 1366]]) {
  const g = await geo('http://127.0.0.1:8848/index.html#equity', w, h);
  ok(w + ' px: all six bar buttons in view, header, page and bar on one width and centre', g.seen === 6 && g.wrap[0] === g.head[0] && g.wrap[1] === g.head[1] && g.bar[0] === g.wrap[0] && g.bar[1] === g.wrap[1] && Math.abs((g.wrap[0] + g.wrap[1]) / 2 - w / 2) <= 1 && g.sw === w, JSON.stringify(g));
}
let g = await geo('http://127.0.0.1:8848/index.html#equity', 1890, 950);
ok('a large monitor caps the page at 1,240 px', g.wrap[1] - g.wrap[0] === 1240, JSON.stringify(g));
g = await geo('http://127.0.0.1:8848/index.html#equity', 390, 844);
ok('a phone: the bar runs the full width, as before', g.bar[0] === 0 && g.bar[1] === 390 && g.seen === 6 && g.sw === 390, JSON.stringify(g));
g = await geo('http://127.0.0.1:8848/ipo/index.html', 1890, 950);
ok('the IPO page keeps the same width and bar', g.wrap[1] - g.wrap[0] === 1240 && g.bar[0] === g.wrap[0] && g.bar[1] === g.wrap[1] && g.seen === 6, JSON.stringify(g));

console.log('\nFund House Comparison');
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('s')) { localStorage.setItem('eq.navTest', 'on'); sessionStorage.setItem('s', '1'); } } catch (e) {} window.__copied = []; });
const p = await ctx.newPage(); const errs = [], dialogs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => { dialogs.push(d.message()); d.type() === 'prompt' ? d.accept('TEST reason') : d.accept(); });
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && EQ.funds && window.go);
await p.evaluate(() => { window.copyText = function(t){ window.__copied.push(t); return Promise.resolve(); }; });
await p.evaluate(() => go('funds')); await p.waitForFunction(() => window.FUND_INDEX);
await p.evaluate(() => { FUND_SEL = 'mid-cap'; go('fundcompare'); }); await p.waitForFunction(() => document.querySelector('.ftbl.fcmp'), null, { timeout: 15000 });
const rows = () => p.evaluate(() => [...document.querySelectorAll('#fundCmpBox .ftbl.fcmp')].map((t) => [...t.querySelectorAll('tr')].slice(1).map((r) => r.children[1].querySelector('b').textContent)));
let R0 = await rows();
ok('the Top 5 shown, houses 6 onward in a fold', R0[0].length === 5 && R0[1].length >= 20 && await p.evaluate(() => /Fund Houses 6 to \d+/.test(document.querySelector('[data-fold="fund:cmprest"] summary').textContent)));
const nums = await p.evaluate(() => [...document.querySelectorAll('#fundCmpBox .ftbl.fcmp tr')].filter((r) => r.querySelector('td')).map((r) => r.children[0].textContent));
ok('every row numbered 1 to the last', nums.every((x, i) => x === String(i + 1)), nums.slice(25).join());
ok('Score sits after 5 Y and there is no Sharpe column', await p.evaluate(() => { const h = [...document.querySelector('.ftbl.fcmp tr').children].map((x) => x.textContent.trim()); return /^5 Y/.test(h[5]) && /^Score/.test(h[6]) && !h.some((x) => /Sharpe/.test(x)); }));
ok('on a phone the table fits the box, no sideways scroll', await p.evaluate(() => { const t = document.querySelector('.ftbl.fcmp'), w = t.parentNode; return t.getBoundingClientRect().width <= w.getBoundingClientRect().width + 1 && w.scrollWidth <= w.clientWidth + 1; }));
await p.click('.rchips .fcper[data-v="r1y"]'); await p.waitForTimeout(300);
const R1 = await rows();
const s1 = await p.evaluate(() => fundScored('mid-cap', 'direct', 'r1y').slice(0, 5).map((f) => f.house));
ok('a click on 1 Y re-scores and re-sorts on the year', R1[0].join() === s1.join() && R1[0].join() !== R0[0].join() && await p.evaluate(() => /Score1Y/.test(document.querySelector('.ftbl.fcmp tr').textContent.replace(/\s+/g, ''))), R1[0].join());
for (const k of ['r6m', 'r3y', 'r5y']) { await p.click(`.rchips .fcper[data-v="${k}"]`); await p.waitForTimeout(250);
  const R = await rows(), s = await p.evaluate((kk) => fundScored('mid-cap', 'direct', kk).slice(0, 5).map((f) => f.house), k);
  ok('and on ' + k, R[0].join() === s.join()); }
await p.click('.ftbl.fcmp th .fcper[data-v="r1y"]'); await p.waitForTimeout(250);
ok('the period headings in the table also rank', (await rows())[0].join() === s1.join());
await p.click('.rchips .fcper[data-v=""]'); await p.waitForTimeout(250);
ok('All Periods brings back the blended score', (await rows())[0].join() === R0[0].join());
ok('the Executive Summary and Fund Fact Sheet sit beside the comparison', await p.evaluate(() => !!document.querySelector('#fundCmpBox [data-doc="fundexec-mid-cap"]') && !!document.querySelector('#fundCmpBox [data-doc="fundfacts-mid-cap"]')));

console.log('\nTop 5: one file, joined pieces, the follow-up');
await p.evaluate(() => go('fundtop5')); await p.waitForTimeout(600);
await p.evaluate(() => Promise.all(fundTop().map(fundType)));
await p.evaluate(() => renderFundTop()); await p.waitForTimeout(300);
await p.click('#btnFundPrompt'); await p.waitForTimeout(800);
const prm = await p.evaluate(() => window.__copied[window.__copied.length - 1] || '');
ok('the prompt asks for one downloadable .json file for all five', /ONE DOWNLOADABLE FILE/.test(prm) && /"fundResearchSet"/.test(prm) && (prm.match(/^PART \d of 5/gm) || []).length === 5, prm.slice(0, 120));
const T0 = await p.evaluate(() => { const k = fundTop()[0]; return { k, name: FUND_TYPES[k].name, codes: fundScored(k, 'direct').filter((f) => f.score != null).slice(0, 15).map((f) => String(f.code)) }; });
const set = { fundResearchSet: { asOf: '2026-12', types: [{ fundResearch: { type: T0.name, outlook: { view: 'positive', why: 'TEST' }, schemes: T0.codes.slice(0, 3).map((c, i) => ({ code: c, aumCr: 1000 + i, terDirect: 0.5, terRegular: 1.4, manager: 'TEST M', turnover: 40, top10: [{ name: 'TEST Co', weight: 7 }] })) } }] } };
fs.writeFileSync('/tmp/fund-research-test.json', JSON.stringify(set));
await p.setInputFiles('#fundFileIn', '/tmp/fund-research-test.json'); await p.waitForTimeout(600);
ok('Import File reads the .json file', await p.evaluate((k) => { const r = JSON.parse(localStorage.getItem('eq.funds')).research; return r && r.types[k] && Object.keys(r.types[k].schemes).length === 3; }, T0.k) && /Read 1 scheme type/.test(await p.evaluate(() => document.getElementById('fundReplyMsg').textContent)));
const gapsTxt = await p.evaluate(() => document.getElementById('fundTopBox').textContent);
ok('what is still missing is counted, with a follow-up', /Still missing: \d+ items/.test(gapsTxt) && await p.evaluate(() => !!document.getElementById('btnFundFollow')), gapsTxt.slice(gapsTxt.indexOf('Still'), gapsTxt.indexOf('Still') + 80));
await p.click('#btnFundFollow'); await p.waitForTimeout(400);
const fu = await p.evaluate(() => window.__copied[window.__copied.length - 1] || '');
ok('the follow-up asks only for what is missing', /Only these items are still missing/.test(fu) && new RegExp('scheme ' + T0.codes[3] + ': aumCr').test(fu) && !new RegExp('scheme ' + T0.codes[0] + ':').test(fu.split(T0.name)[1] || ''), fu.slice(0, 300));
const s2 = { fundResearchSet: { asOf: '2026-12', types: [{ fundResearch: { type: T0.name, schemes: [{ code: T0.codes[0], aumCr: null, terDirect: 0.45 }, { code: T0.codes[3], aumCr: 777 }] } }] } };
const t2 = '```json\n' + JSON.stringify(s2) + '\n```', half = Math.floor(t2.length / 2);
await p.fill('#fundReply', t2.slice(0, half)); await p.click('#btnFundRead'); await p.waitForTimeout(250);
ok('the first piece of a reply is held', /This piece is held/.test(await p.evaluate(() => document.getElementById('fundReplyMsg').textContent)));
await p.fill('#fundReply', t2.slice(half)); await p.click('#btnFundRead'); await p.waitForTimeout(400);
const sc = await p.evaluate(([k, a, d]) => { const r = JSON.parse(localStorage.getItem('eq.funds')).research.types[k].schemes; return [r[a].aumCr, r[a].terDirect, r[d].aumCr]; }, [T0.k, T0.codes[0], T0.codes[3]]);
ok('the second piece joins it; a null never erases a figure held, new figures merge', sc[0] === 1000 && sc[1] === 0.45 && sc[2] === 777, JSON.stringify(sc));

console.log('\nThe Scheme Type Screen: Update, Import, Take Out and Put In');
await p.evaluate(() => go('fundscreen')); await p.waitForTimeout(500);
ok('Update and Import on the screen', await p.evaluate(() => !!document.getElementById('btnFundUpdate') && !!document.getElementById('btnFundScrFile')));
await p.evaluate(() => { delete FUNDS.approved; FUNDS.picks = []; FUNDS.review = []; fundsSave(); renderFundScreen(); });
const top0 = await p.evaluate(() => fundTop());
await p.click(`.fstar[data-fk="${top0[4]}"]`); await p.waitForTimeout(250);
ok('Take Out asks for a reason and keeps it', /Why take .* out of the Top 5/.test(dialogs[dialogs.length - 1]) && await p.evaluate((k) => FUNDS.review.some((x) => x.key === k && x.act === 'out' && x.note === 'TEST reason') && fundTop().indexOf(k) < 0, top0[4]));
ok('Your Review lists the note', /Taken out: .*TEST reason/.test(await p.evaluate(() => document.getElementById('fundScreenBox').textContent.replace(/\s+/g, ' '))));
ok('the screen report prints it', await p.evaluate(() => /Your Review of the Top 5/.test(EQDocs.buildFundScreen(fundScreenPayload(), 'en'))));
await p.click('#btnFundUpdate'); await p.waitForFunction(() => /NAV study/.test((document.getElementById('fundScreenMsg') || {}).textContent || ''), null, { timeout: 15000 });
await p.waitForTimeout(800);
ok('Update reloads the study, reports what moved and copies the update prompt', /NAV study/.test(await p.evaluate(() => document.getElementById('fundScreenMsg').textContent)) && /THIS IS AN UPDATE/.test(await p.evaluate(() => window.__copied[window.__copied.length - 1] || '')) && await p.evaluate(() => !!FUNDS.updatedAt));

console.log('\nThe Executive Summary and Fund Fact Sheet');
const docs = await p.evaluate(async () => { await fundType('mid-cap'); const P = fundComparePayload('mid-cap'); const P5 = fundComparePayload(''); return { ex: EQDocs.buildFundExec(P, 'en'), fa: EQDocs.buildFundFacts(P, 'en'), ex5: P5 ? EQDocs.buildFundExec(P5, 'en') : '', cmp: EQDocs.buildFundCompare(P, 'en') }; });
ok('the summary: the bottom line and the five leading houses', /Executive Summary/.test(docs.ex) && /The Bottom Line/.test(docs.ex) && /the Five Leading Fund Houses/.test(docs.ex));
ok('the Top 5 summary sets the types side by side', /The Types Side by Side/.test(docs.ex5));
ok('the fact sheet: facts, risk with Treynor and R², capture, SIP XIRR, portfolio', /Fund Fact Sheet/.test(docs.fa) && /Treynor/.test(docs.fa) && /R²/.test(docs.fa) && /Down-market capture/.test(docs.fa) && /SIP of ₹10,000 a Month/.test(docs.fa) && /Top Holdings|Top holdings arrive/.test(docs.fa));
ok('the comparison report numbers the young schemes too', /under 3 years, not scored/.test(docs.cmp) || !/younger scheme/.test(docs.cmp));
const white = (docs.cmp.match(/<text[^>]*fill="#fff"[^>]*>[^<]{4,}<\/text>/g) || []);
ok('no fund house name printed in white on the charts', white.length === 0, white.slice(0, 2).join(' '));
ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
