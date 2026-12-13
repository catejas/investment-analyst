/* Build 51: the holdings statement (CDSL CAS) parser, and the holdings it
 * brings into My Portfolio. The statement is the TEST one in
 * tests/fixtures/cas (made-up investor and holdings, the real layout). */
import fs from 'node:fs';
import { ROOT } from './_paths.mjs';
import * as C from '../src/core/cas.js';
import * as P from '../src/core/portfolio.js';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const items = JSON.parse(fs.readFileSync(ROOT + '/tests/fixtures/cas/test-cas-items.json', 'utf8'));

console.log('\nReading the statement');
ok('numbers as the statement prints them', C.num('1,86,87,500.00') === 18687500 && C.num('--') === 0 && C.num('INE713T01028') === null && C.num('4,402.50') === 4402.5);
ok('it is recognised as a CAS; an ordinary PDF is not', C.looksLikeCas(items) && !C.looksLikeCas([{ p: 1, x: 0, y: 0, s: 'Invoice 42' }]));
const r = C.parseCas(items);
ok('the date and the period', r.asOf === '2026-11-30' && r.period.from === '2026-11-01' && r.period.to === '2026-11-30');
ok('three shares across a CDSL and an NSDL account; a nil holding left out', r.stocks.length === 3 && !r.stocks.some((s) => s.isin === 'INE0BJO01010')
  && r.stocks.map((s) => s.account).join('|') === 'TEST BROKING LIMITED|TEST BANK LIMITED|TEST BANK LIMITED', r.stocks.map((s) => s.isin + ' ' + s.qty).join(', '));
const pnb = r.stocks.find((s) => s.isin === 'INE160A01022'), apo = r.stocks.find((s) => s.isin === 'INE713T01028');
ok('the two-line NSDL layout: quantity, price and value of PNB', pnb.qty === 500 && pnb.price === 149.5 && pnb.value === 74750 && pnb.name === 'PUNJAB NATIONAL BANK', JSON.stringify(pnb));
ok('the one-line CDSL layout, and a name across three lines', apo.qty === 10 && apo.price === 440.25 && apo.value === 4402.5 && apo.name === 'APOLLO MICRO SYSTEMS LIMITED', apo.name);
ok('transactions in the holdings account are not read as holdings', r.stocks.filter((s) => s.isin === 'INE0BJO01010').length === 0);
ok('two funds: units, NAV, amount invested, value, folio', r.funds.length === 2 && r.funds[0].isin === 'INF879O01019' && r.funds[0].units === 1000 && r.funds[0].nav === 88.9662
  && r.funds[0].invested === 80000 && r.funds[0].value === 88966.2 && r.funds[0].folio === '10000001' && /^Parag Parikh Flexi Cap Fund/.test(r.funds[0].scheme), r.funds[0].scheme);
ok('each month’s fund purchases, stamp duty in the cost', r.fundTxns.length === 2 && r.fundTxns[0].date === '2026-11-03' && r.fundTxns[0].cost === 5000 && r.fundTxns[0].units === 60.558
  && /SIP Purchase/.test(r.fundTxns[0].desc), JSON.stringify(r.fundTxns[0]));
ok('what was read adds up to the statement’s own total', r.statementTotal === 225755.3 && r.parsedTotal === 225755.3 && r.totalsAgree && r.warnings.length === 0);
const kept = JSON.stringify(r);
ok('the investor’s name and account numbers are not kept', !/TEST INVESTOR|1200000000000001|IN30000000000001/.test(kept));
const cut = items.filter((it) => !(it.p === 5 && it.s === 'INF179K01608'));
ok('a holding not read shows as a gap against the total', C.parseCas(cut).totalsAgree === false && /something was not read/.test(C.parseCas(cut).warnings.join(' ')));

console.log('\nIn My Portfolio');
const H = { asOf: r.asOf, stocks: r.stocks.map((s) => ({ ...s, symbol: { INE160A01022: 'PNB', INE713T01028: 'APOLLO', INE351F01018: 'JPPOWER' }[s.isin] })), funds: r.funds, fundTxns: r.fundTxns };
const now = new Date('2026-12-08T10:00:00Z');
const s0 = P.summary([], {}, { now, holdings: H });
ok('five holdings: three shares at the statement’s price, two funds at its NAV', s0.total.holdings === 5 && s0.total.stocks === 3 && s0.total.funds === 2 && s0.total.value === 225755.3);
ok('a fund’s gain from the amount invested; shares wait for a cost', s0.rows.find((x) => x.isin === 'INF879O01019').unrealised === 8966.2 && s0.rows.find((x) => x.symbol === 'PNB').needsCost && s0.total.uncosted === 3);
ok('no XIRR from one month of purchases that do not explain the units held', s0.rows.find((x) => x.isin === 'INF879O01019').xirrPct === null && s0.rows.find((x) => x.isin === 'INF879O01019').xirrNeedsHistory);
const s1 = P.summary([], { PNB: { price: 160, asOf: '2026-12-07' } }, { now, holdings: H, costs: { INE160A01022: 120 } });
const pr = s1.rows.find((x) => x.symbol === 'PNB');
ok('with an average cost and today’s price: PNB 500 at ₹120, now ₹160', pr.value === 80000 && pr.invested === 60000 && pr.unrealised === 20000 && pr.unrealisedPct === 33.33 && !pr.needsCost);
const full = { ...H, funds: [{ isin: 'INF000TEST01', scheme: 'TEST Fund', units: 100, nav: 12, invested: 1000, value: 1200 }],
  fundTxns: [{ isin: 'INF000TEST01', date: '2025-12-08', side: 'buy', amount: 999.95, cost: 1000, units: 100 }] };
const s2 = P.summary([], {}, { now, holdings: full });
ok('XIRR once the purchases explain every unit: ₹1,000 to ₹1,200 in a year is 20%', s2.rows.find((x) => x.isin === 'INF000TEST01').xirrPct === 20, String(s2.rows.find((x) => x.isin === 'INF000TEST01').xirrPct));
const man = [{ id: 't1', symbol: 'PNB', side: 'buy', qty: 400, price: 110, date: '2025-06-01', charges: 0 }];
const s3 = P.summary(man, { PNB: { price: 160 } }, { now, holdings: H });
const pm = s3.rows.filter((x) => x.symbol === 'PNB');
ok('a share also entered by hand keeps its transactions; the statement’s quantity is flagged', pm.length === 1 && pm[0].qty === 400 && pm[0].casQty.qty === 500 && s3.alerts.some((a) => /shows 500, your transactions 400/.test(a.what)));
ok('the 25% warning is for one company, not a fund', !s0.alerts.some((a) => /^INF/.test(a.symbol) && /25%/.test(a.what)));
const m1 = P.mergeFundTxns(r.fundTxns, r.fundTxns.concat([{ isin: 'INF879O01019', date: '2026-12-03', side: 'buy', amount: 4999.75, cost: 5000, units: 58.1 }]));
ok('the same purchase imported twice is counted once', m1.length === 3 && m1[2].date === '2026-12-03');
ok('cas.js is precached and pdf.js is in the app', fs.readFileSync(ROOT + '/sw.js', 'utf8').includes("'./src/core/cas.js'") && fs.existsSync(ROOT + '/vendor/pdfjs/pdf.min.js') && fs.existsSync(ROOT + '/vendor/pdfjs/pdf.worker.min.js'));

console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
