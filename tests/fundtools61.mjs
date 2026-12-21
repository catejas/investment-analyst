/* Build 61: SIP returns, the fund against its type, stars, overlap and the
 * backtests — on TEST NAVs and the real flexi-cap study. */
import fs from 'node:fs';
import * as F from '../src/core/fundtools.js';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  — ' + JSON.stringify(x) : '')); } };

/* a flat NAV: a SIP earns nothing */
const flat = Array(61).fill(10);
let s = F.sip(flat, '2026-12-18', 12);
ok(s.invested === 120000 && s.value === 120000 && Math.abs(s.xirr) < 0.01, 'a flat NAV: ₹1.2 lakh in, ₹1.2 lakh out, 0%', s);
/* a NAV growing 1% a month: each instalment's XIRR is about 12.68% a year */
const grow = Array.from({ length: 61 }, (_, i) => 10 * Math.pow(1.01, i));
s = F.sip(grow, '2026-12-18', 36);
ok(s.invested === 360000 && Math.abs(s.xirr - 12.68) < 0.3, 'a steady 1% a month: about 12.7% a year', s.xirr);
ok(F.sip(grow, '2026-12-18', 61) === null && F.sip([null, ...grow.slice(1)], '2026-12-18', 60) === null, 'too short a history gives no SIP figure');
ok(F.sips({ monthly: grow, asOf: '2026-12-18' }).map((x) => x.label).join() === '1 Year,3 Years,5 Years', 'SIP for 1, 3 and 5 years');

const st = { median: 10, q1: 13, q3: 7 };
ok(F.quartile(14, st) === 'Top Quartile' && F.quartile(11, st) === 'Above Median' && F.quartile(8, st) === 'Below Median' && F.quartile(5, st) === 'Bottom Quartile' && F.quartile(null, st) === null, 'quartile bands');
const vt = F.versusType({ r1y: 12, r3y: 15 }, { r1y: st, r3y: { median: 12, q1: 14, q3: 10 } });
ok(vt[1].diff === 2 && vt[1].band === 'Above Median' && vt[2].band === 'Top Quartile' && vt[0].fund === null, 'the fund against its type', vt);

/* stars */
const sch = Array.from({ length: 20 }, (_, i) => ({ code: 'T' + i, plan: 'direct', m: { r3y: 8 + i, downDev: 10 } }));
const stz = F.stars(sch, { plan: 'direct' });
const count = (k) => Object.values(stz).filter((x) => x === k).length;
ok(stz.T19 === 5 && stz.T0 === 1 && count(5) === 2 && count(4) === 5 && count(3) === 7 && count(2) === 4 && count(1) === 2, 'stars: 10% · 22.5% · 35% · 22.5% · 10% of 20 schemes', [count(5), count(4), count(3), count(2), count(1)]);
ok(Object.keys(F.stars(sch.slice(0, 4))).length === 0, 'fewer than five schemes: no stars');

/* overlap */
const A = [{ name: 'HDFC Bank Ltd', isin: 'INE040A01034', weight: 9 }, { name: 'ICICI Bank Limited', weight: 7 }, { name: 'TEST One', weight: 5 }];
const B = [{ name: 'HDFC Bank', isin: 'INE040A01034', weight: 6 }, { name: 'ICICI Bank', weight: 8 }, { name: 'TEST Two', weight: 4 }];
const o = F.overlap(A, B);
ok(o.pct === 13 && o.common.length === 2 && o.common[0].name === 'ICICI Bank Limited' && o.common[0].min === 7, 'overlap: the smaller weight of each common holding (6 + 7 = 13%)', o);
ok(F.overlapMatrix([{ name: 'A', holdings: A }, { name: 'B', holdings: B }, { name: 'C', holdings: [] }]).length === 1, 'pairs only for funds with holdings');

/* fund rule backtest on TEST NAVs: scheme quality persists, so the rule beats the median */
const ts = Array.from({ length: 12 }, (_, k) => ({ code: 'S' + k, plan: 'direct', name: 'S' + k, m: { monthly: Array.from({ length: 61 }, (_, i) => 10 * Math.pow(1 + 0.002 * k + 0.004 * Math.sin(i + k), i)) } }));
let bt = F.fundRuleBacktest(ts, { rule: 'momentum', top: 3 });
ok(bt.n === 37 && bt.enough && bt.avgExcess > 0 && bt.beatPct > 90, 'persistent winners: the rule beats the median in most of 37 tests', [bt.n, bt.avgExcess, bt.beatPct]);
ok(F.fundRuleBacktest(ts.slice(0, 4), { top: 3 }).enough === false, 'too few schemes: no test');
/* the real flexi-cap study */
const fc = JSON.parse(fs.readFileSync(new URL('../data/funds/flexi-cap.json', import.meta.url), 'utf8'));
for (const rule of Object.keys(F.FUND_RULES)) {
  bt = F.fundRuleBacktest(fc.schemes, { rule });
  ok(bt.n > 20 && bt.avgPick != null && bt.avgMedian != null && bt.beatPct >= 0 && bt.beatPct <= 100, 'flexi cap, ' + F.FUND_RULES[rule] + ': ' + bt.n + ' tests, picks ' + bt.avgPick + '% vs median ' + bt.avgMedian + '%, beat ' + bt.beatPct + '%');
}

/* score backtest */
const snaps = Array.from({ length: 6 }, (_, w) => ({ date: '2027-01-0' + (w + 1), rows: Array.from({ length: 30 }, (_, i) => ({ s: 'X' + i, score: i, px: 100 * (1 + w * i / 1000) })) }));
const sb = F.scoreBacktest(snaps, { gap: 1 });
ok(sb.n === 5 && sb.avgTop > sb.avgAll && sb.avgAll > sb.avgBottom && sb.beatPct === 100, 'the score backtest: top fifth, all, bottom fifth', sb);
ok(F.scoreBacktest(snaps.slice(0, 1)).enough === false && F.scoreBacktest(snaps.slice(0, 1)).needed === 5, 'one snapshot: not enough yet, five needed for a four-week gap');
ok(F.xirr([{ t: 0, amount: -100 }, { t: 365 * 864e5, amount: 110 }]) === 10, 'XIRR: 100 to 110 in a year is 10%');

console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
