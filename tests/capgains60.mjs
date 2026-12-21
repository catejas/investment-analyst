/* Build 60: capital gains for the return — FIFO, the 12-month line, the
 * 23-07-2024 rates, grandfathering, section 50AA, indexation, bonus and split,
 * Schedule 112A and the workbook. TEST data only. */
import * as C from '../src/core/capgains.js';
import { makeXlsx } from '../src/core/xlsx.js';
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? '  — ' + JSON.stringify(x) : '')); } };
const T = (symbol, side, qty, price, date, charges = 0) => ({ symbol, side, qty, price, date, charges });

ok(C.fyOf('2025-05-10') === '2025-26' && C.fyOf('2026-03-31') === '2025-26' && C.fyOf('2026-04-01') === '2026-27', 'the financial year of a date');
ok(!C.heldMoreThan('2024-05-10', '2025-05-10', 12) && C.heldMoreThan('2024-05-10', '2025-05-11', 12), 'more than 12 months means after the same day a year on');
ok(C.periodOf('2025-06-15') === 0 && C.periodOf('2025-06-16') === 1 && C.periodOf('2025-12-16') === 3 && C.periodOf('2026-03-16') === 4 && C.periodOf('2026-02-01') === 3, 'the advance-tax periods of Schedule CG');

/* FIFO: two buys, one sale takes the older lot first */
let r = C.report([T('TSTA', 'buy', 10, 100, '2023-01-10'), T('TSTA', 'buy', 10, 200, '2024-06-01'), T('TSTA', 'sell', 15, 300, '2025-01-20')], []);
let y = r.years[0];
ok(y.fy === '2024-25' && y.lots.length === 2, 'one sale matched to two lots', y.lots.length);
ok(y.lots[0].term === 'LT' && y.lots[0].gain === 2000 && y.lots[1].term === 'ST' && y.lots[1].gain === 500, 'the older lot long term (+2,000), the newer short term (+500)', y.lots.map((l) => [l.term, l.gain]));
ok(y.lt112a.after === 2000 && y.st111a.after === 500 && y.lots[0].rate === 12.5 && y.lots[1].rate === 20, 'sold after 23-07-2024: 12.5% and 20%');
ok(y.exemption === 125000 && y.lt112aTaxable === 0 && y.tax === 100, 'the ₹1.25 lakh exemption leaves only the 20% short-term tax', [y.lt112aTaxable, y.tax]);
ok(r.open.length === 1 && r.open[0].qty === 5 && r.open[0].lots[0].unit === 200, 'five shares left from the second lot');

/* old rates before 23-07-2024 */
r = C.report([T('TSTB', 'buy', 100, 1000, '2022-01-10'), T('TSTB', 'sell', 100, 3000, '2024-07-22')], []);
y = r.years[0];
ok(y.lots[0].rate === 10 && y.lt112a.before === 200000 && y.lt112aTaxable === 75000, 'sold on 22-07-2024: the 10% rate, ₹2 lakh gain, ₹75,000 taxable after the ₹1.25 lakh', [y.lt112a, y.lt112aTaxable]);
ok(y.tax === 7500, 'the exemption set against the older-rate gain: tax ₹7,500', y.tax);

/* grandfathering */
const gf = (sale) => C.report([T('TSTC', 'buy', 10, 100, '2016-05-01'), T('TSTC', 'sell', 10, sale, '2025-02-01')], [], { fmv: { TSTC: 400 } }).years[0].lots[0];
let l = gf(500);
ok(l.grandfathered && l.costUsed === 4000 && l.gain === 1000, 'sold above the 2018 value: cost is the 2018 value (gain 1,000)', [l.costUsed, l.gain]);
l = gf(300);
ok(l.costUsed === 3000 && l.gain === 0, 'sold between cost and the 2018 value: no gain and no loss', [l.costUsed, l.gain]);
l = gf(50);
ok(l.costUsed === 1000 && l.gain === -500, 'sold below the actual cost: the actual cost and a real loss', [l.costUsed, l.gain]);
l = C.report([T('TSTC', 'buy', 10, 100, '2016-05-01'), T('TSTC', 'sell', 10, 500, '2025-02-01')], []).years[0].lots[0];
ok(l.needsFmv && l.costUsed === 1000, 'no 2018 value given: flagged, the actual cost meanwhile');

/* charges: buy charges into the cost, sale charges as expenses */
l = C.report([T('TSTD', 'buy', 10, 100, '2025-04-10', 20), T('TSTD', 'sell', 10, 150, '2025-06-10', 15)], []).years[0].lots[0];
ok(l.cost === 1020 && l.expenses === 15 && l.gain === 465 && l.term === 'ST' && l.period === 0, 'charges in the cost and the expenses: gain 465, up to 15-06', l);

/* funds: equity, debt after 01-04-2023, older debt with and without indexation */
const fund = (isin, side, units, nav, date) => ({ isin, side, units, nav, amount: units * nav, date });
r = C.report([], [fund('INF000TEST1', 'buy', 100, 10, '2023-05-01'), fund('INF000TEST1', 'sell', 100, 15, '2025-06-01')], { kinds: { INF000TEST1: 'debt' }, names: { INF000TEST1: 'Test Debt Fund' } });
l = r.years[0].lots[0];
ok(l.section === '50AA' && l.term === 'ST' && l.slab && r.years[0].stSlab === 500, 'a debt fund bought after 01-04-2023: short term at the slab rate', l.section);
r = C.report([], [fund('INF000TEST2', 'buy', 100, 10, '2019-05-01'), fund('INF000TEST2', 'sell', 100, 20, '2024-05-01')], { kinds: { INF000TEST2: 'debt' } });
l = r.years[0].lots[0];
ok(l.indexedCost === r2(1000 * 363 / 289) && l.rate === 20 && r.years[0].lt112.indexed === r2(2000 - 1000 * 363 / 289), 'older debt sold before 23-07-2024: indexed cost (363/289) at 20%', [l.indexedCost, l.gain]);
r = C.report([], [fund('INF000TEST2', 'buy', 100, 10, '2019-05-01'), fund('INF000TEST2', 'sell', 100, 20, '2024-09-01')], { kinds: { INF000TEST2: 'debt' } });
l = r.years[0].lots[0];
ok(l.indexedCost == null && l.rate === 12.5 && l.gain === 1000, 'older debt sold after 23-07-2024: 12.5% without indexation');
r = C.report([], [fund('INF000TEST3', 'buy', 50, 10, '2024-01-01'), fund('INF000TEST3', 'sell', 50, 12, '2025-02-01')]);
ok(r.years[0].lots[0].section === '112A' && r.guessedKinds.includes('INF000TEST3'), 'a fund of unknown type taken as equity and listed to check');
ok(C.fundKind('Equity: Flexi Cap') === 'equity' && C.fundKind('Debt: Liquid') === 'debt' && C.fundKind('Hybrid: Conservative Hybrid') === 'debt' && C.fundKind('Fund of Funds: International') === 'other' && C.fundKind('Hybrid: Aggressive Hybrid') === 'equity', 'fund types from the category');

/* bonus and split */
const withB = C.applyActions([T('TSTE', 'buy', 100, 300, '2022-01-01')], [{ symbol: 'TSTE', date: '2024-03-01', type: 'bonus', from: 1, to: 1 }]);
ok(withB.length === 2 && withB[1].qty === 100 && withB[1].price === 0 && withB[1].bonus, 'a 1:1 bonus adds 100 shares at nil cost on the allotment date');
r = C.report([T('TSTE', 'buy', 100, 300, '2022-01-01'), T('TSTE', 'sell', 150, 200, '2024-09-01')], [], { actions: [{ symbol: 'TSTE', date: '2024-03-01', type: 'bonus', from: 1, to: 1 }] });
y = r.years[0];
ok(y.lots.length === 2 && y.lots[0].term === 'LT' && y.lots[0].gain === -10000 && y.lots[1].term === 'ST' && y.lots[1].gain === 10000 && y.lots[1].bonus, 'after the bonus: the original lot long term at a loss, the bonus shares short term at full gain', y.lots.map((x) => [x.term, x.gain]));
const withS = C.applyActions([T('TSTF', 'buy', 10, 1000, '2023-01-01'), T('TSTF', 'buy', 5, 900, '2024-06-01')], [{ symbol: 'TSTF', date: '2024-01-15', type: 'split', from: 10, to: 1 }]);
ok(withS[0].qty === 100 && withS[0].price === 100 && withS[0].date === '2023-01-01' && withS[1].qty === 5, 'a 10:1 split makes 10 shares 100 at a tenth of the price, keeping the date; later buys untouched');
const sg = C.suggestAction(100, 200);
ok(sg && sg.bonus.from === 1 && sg.bonus.to === 1 && sg.split.from === 2 && C.suggestAction(100, 137) === null, 'a statement holding twice the transactions suggests a 1:1 bonus or a 2:1 split');

/* oversold */
r = C.report([T('TSTG', 'buy', 5, 10, '2025-01-01'), T('TSTG', 'sell', 8, 12, '2025-05-01')], []);
ok(r.oversold.length === 1 && r.oversold[0].qty === 3, 'selling more than bought is reported');

/* dividends */
r = C.report([], [], { dividends: [{ date: '2025-07-10', symbol: 'TSTA', amount: 1200, tds: 120 }, { date: '2026-03-20', symbol: 'TSTB', amount: 300 }] });
ok(r.dividends['2025-26'].total === 1500 && r.dividends['2025-26'].tds === 120 && r.dividends['2025-26'].periods[1] === 1200 && r.dividends['2025-26'].periods[4] === 300, 'dividends by year and by period, with tax deducted');

/* Schedule 112A and the workbook */
r = C.report([T('TSTC', 'buy', 10, 100, '2016-05-01'), T('TSTC', 'sell', 10, 500, '2025-02-01')], [], { fmv: { TSTC: 400 }, isins: { TSTC: 'INE000TEST9' } });
const row = C.schedule112A(r.years[0])[0];
ok(C.S112A_HEAD.length === 14 && row.length === 14 && row[0] === 'On or before 31-01-2018' && row[1] === 'INE000TEST9' && row[5] === 5000 && row[6] === 4000 && row[7] === 1000 && row[8] === 4000 && row[9] === 400 && row[10] === 4000 && row[13] === 1000, 'Schedule 112A columns 1 to 14', row);
const sheets = C.sheetsFor(r, '2024-25');
ok(sheets.map((s) => s.name).join() === 'Summary,Lots,Schedule 112A,Dividends' && sheets[0].rows[5][1] === 1000, 'the workbook: Summary, Lots, Schedule 112A, Dividends');
const bytes = makeXlsx(sheets);
ok(bytes && bytes.length > 2000 && bytes[0] === 0x50 && bytes[1] === 0x4b, 'the workbook builds as an Excel file', bytes && bytes.length);

function r2(v) { return Math.round(v * 100) / 100; }
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
