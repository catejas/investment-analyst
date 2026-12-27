/* Build 63: fund engine — ranking on one period, every row numbered, the
 * one-file Top 5 set, pieces joined, what is missing and its follow-up, and
 * the new measures (R², tracking error, information ratio, Treynor, Calmar). */
import fs from 'node:fs';
import * as F from '../src/core/funds.js';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  — ' + JSON.stringify(x) : '')); } };
const mid = JSON.parse(fs.readFileSync(new URL('../data/funds/mid-cap.json', import.meta.url), 'utf8'));

const all = F.scoreFunds(mid.schemes, {});
ok(all.every((r, i) => r.rank === i + 1) && all.length === mid.schemes.filter((x) => x.plan === 'direct' && x.m).length, 'every row numbered 1 to the last, the unscored too (rows past 28 had no number)', all.length);
ok(all.findIndex((r) => r.score == null) > all.filter((r) => r.score != null).length - 1, 'the unscored after the scored');
for (const p of ['r6m', 'r1y', 'r3y', 'r5y']) {
  const R = F.scoreFunds(mid.schemes, { period: p }), S = R.filter((r) => r.score != null);
  ok(S.every((r) => r.m[p] != null) && S.every((r, i) => i === 0 || S[i - 1].score >= r.score) && R.every((r) => r.period === p), 'ranked on ' + p + ': scored only with that period, best first');
}
const y1 = F.scoreFunds(mid.schemes, { period: 'r1y' }), y3 = F.scoreFunds(mid.schemes, { period: 'r3y' });
ok(y1.slice(0, 5).map((r) => r.code).join() !== y3.slice(0, 5).map((r) => r.code).join(), 'the 1-year and 3-year rankings differ', [y1[0].house, y3[0].house]);
ok(y1.filter((r) => r.score != null).length >= y3.filter((r) => r.score != null).length, 'more funds can be ranked on one year than on three');
const bestRet = y1.filter((r) => r.score != null).sort((a, b) => b.pillars.returns - a.pillars.returns)[0];
ok(bestRet.pillars.returns === 100, 'the returns pillar on 1 Y is the 1-year percentile');

/* the one-file set and pieces */
const set = { fundResearchSet: { asOf: '2026-12', types: [{ fundResearch: { type: 'Mid Cap', schemes: [{ code: '100', terDirect: 0.6, aumCr: 5000, top10: [{ name: 'TEST A', weight: 8 }], topSectors: [{ name: 'Financials', weight: 28 }], cashPct: 4 }] } }, { type: 'Flexi Cap', outlook: { view: 'neutral', why: 'TEST' } }], changes: [{ type: 'Mid Cap', item: 'Expense ratio', before: '0.7', now: '0.6' }] } };
const txt = '```json\n' + JSON.stringify(set, null, 1) + '\n```';
const cut = Math.floor(txt.length / 3), a = F.joinPieces('', txt.slice(0, cut)), b = F.joinPieces(a.pending, txt.slice(cut, 2 * cut)), c = F.joinPieces(b.pending, txt.slice(2 * cut));
ok(!a.blocks.length && a.pending && !b.blocks.length && b.pending && c.blocks.length === 2 && !c.pending, 'a reply in three pieces is held, then joined and read');
ok(F.joinPieces('', 'hello, no data').pending === '', 'text with no data is not held');
const r = F.readFundResearch(c.blocks, ['mid-cap', 'flexi-cap']);
ok(Object.keys(r.types).join() === 'mid-cap,flexi-cap' && r.asOf === '2026-12' && r.changes.length === 1 && r.types['mid-cap'].schemes['100'].topSectors[0].weight === 28 && r.types['mid-cap'].schemes['100'].cashPct === 4, 'the set: two types, its date, what changed, sector weights and cash');
ok(F.fundBlocks(JSON.stringify({ fundResearch: { type: 'Mid Cap' } })).length === 1, 'the older one-block-per-type reply still reads');

/* the prompt */
const pr = F.fundPrompt([{ name: 'Mid Cap', group: 'equity', funds: [{ code: '100', name: 'TEST' }] }, { name: 'Flexi Cap', group: 'equity', funds: [] }], '26-12-2026');
ok(/ONE DOWNLOADABLE FILE named fund-research-26-12-2026\.json/.test(pr) && /"fundResearchSet"/.test(pr) && /carry on in the next message exactly where you stopped/.test(pr) && /topSectors/.test(pr) && !/THIS IS AN UPDATE/.test(pr), 'the prompt asks for one downloadable .json file for all the types');
const up = F.fundPrompt([{ name: 'Mid Cap', group: 'equity', funds: [] }], '26-12-2026', { update: { asOf: '2026-11' } });
ok(/THIS IS AN UPDATE/.test(up) && /as of 2026-11/.test(up) && /"changes"/.test(up), 'the update prompt names the month held and asks what changed');

/* gaps and the follow-up */
const g = F.fundGaps(r, { 'mid-cap': ['100', '200'], 'flexi-cap': ['300'], 'small-cap': ['400'] }, { 'small-cap': 'Small Cap', 'mid-cap': 'Mid Cap', 'flexi-cap': 'Flexi Cap' });
const gm = g.find((x) => x.key === 'mid-cap');
ok(gm.items.includes('outlook') && gm.schemes.find((x) => x.code === '100').need.join() === 'terRegular,manager,turnover' && gm.schemes.find((x) => x.code === '200').need.length === 6, 'what is missing, type by type and scheme by scheme', gm);
ok(g.find((x) => x.key === 'small-cap').all && F.gapCount(g) > 10, 'a type with nothing yet asks for everything');
const fu = F.fundFollowUpPrompt(g, '26-12-2026');
ok(/Only these items are still missing/.test(fu) && /scheme 100: terRegular, manager, turnover/.test(fu) && /Small Cap: the full fundResearch object/.test(fu) && /ONE downloadable file/.test(fu), 'the follow-up lists only what is missing, as one file');
ok(F.gapCount(F.fundGaps({ types: { x: { outlook: {}, typeAum: {}, managers: [{}], schemes: { 1: { aumCr: 1, terDirect: 1, terRegular: 1, manager: 'm', turnover: 1, top10: [{}] } } } } }, { x: ['1'] })) === 0, 'nothing missing: no follow-up');

/* the new measures */
const idx = [], w = [100]; let v = 100;
for (let i = 0; i < 156; i++) { const q = 0.002 + 0.02 * Math.sin(i / 3); idx.push(q); v *= 1 + 1.1 * q + 0.0004; w.push(v); }
const vs = F.versusType(w, idx);
ok(vs.rsq > 99 && vs.beta > 1.05 && vs.trackErr > 0 && vs.infoRatio > 0, 'a fund that moves with its type, a little ahead: R² near 100, beta 1.1, positive information ratio', vs);
const noisy = w.map((x, i) => (i ? x * (1 + 0.03 * Math.cos(i * 7)) : x)), vn = F.versusType(noisy, idx);
ok(vn.rsq < vs.rsq && vn.trackErr > vs.trackErr, 'an erratic fund: lower R², higher tracking error');
const ex = F.extraMetrics({ r3y: 18, fall3y: -20, vs: { beta: 1.2 } }, 6.5);
ok(ex.treynor === 9.58 && ex.calmar === 0.9 && F.extraMetrics({}).treynor === null, 'Treynor (18 − 6.5) / 1.2 = 9.58; Calmar 18 / 20 = 0.9', ex);

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
