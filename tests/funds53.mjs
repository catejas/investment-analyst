/* Build 53: the mutual fund engine (src/core/funds.js) on invented NAVs whose
 * answers are known exactly. */
import * as F from '../src/core/funds.js';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const near = (a, b, e = 0.02) => a != null && Math.abs(a - b) <= e;

console.log('\nReading AMFI’s NAVAll.txt');
const NAVALL = `Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date

Open Ended Schemes(Equity Scheme - Small Cap Fund)

TEST Alpha Mutual Fund

900001;INF000A01001;-;TEST Alpha Small Cap Fund - Direct Plan - Growth;150.1234;12-Dec-2026
900002;INF000A01002;-;TEST Alpha Small Cap Fund - Regular Plan - Growth;140.5000;12-Dec-2026
900003;INF000A01003;INF000A01004;TEST Alpha Small Cap Fund - Direct Plan - IDCW;40.0000;12-Dec-2026

TEST Beta Mutual Fund

900004;INF000B01001;-;TEST Beta Small Cap Fund Direct Growth;88.0000;12-Dec-2026

Open Ended Schemes(Hybrid Scheme - Balanced Advantage Fund)

TEST Alpha Mutual Fund

900010;INF000A02001;-;TEST Alpha Balanced Advantage Fund - Direct Plan - Growth Option;30.0000;12-Dec-2026

Open Ended Schemes(Other Scheme - Other  ETFs)

TEST Beta Mutual Fund

900020;INF000B03001;-;TEST Beta Nifty 50 ETF;250.0000;12-Dec-2026

Close Ended Schemes(Equity Scheme - ELSS)

TEST Alpha Mutual Fund

900030;INF000A04001;-;TEST Alpha Tax Plan Series 1 - Direct Plan - Growth;20.0000;12-Dec-2026
`;
const rows = F.parseNavAll(NAVALL), study = F.studySchemes(rows);
ok('every scheme line read, with its fund house and SEBI category', rows.length === 7 && rows[0].house === 'TEST Alpha' && rows[0].catName === 'Small Cap' && rows[0].group === 'equity');
ok('the study keeps open-ended growth options only: no IDCW, no close-ended', study.map((s) => s.code).join(',') === '900001,900002,900004,900010,900020' && study[4].plan === 'direct');
ok('Direct and Regular told apart, and paired', study[0].plan === 'direct' && study[1].plan === 'regular' && study[0].pair === study[1].pair);
ok('scheme types grouped: Small Cap (equity), Balanced Advantage (hybrid), ETFs (index)', F.categoriesOf(study).map((t) => t.name + ':' + t.group).join('|') === 'Small Cap:equity|Balanced Advantage / Dynamic Asset Allocation:hybrid|ETFs · Equity:index', F.categoriesOf(study).map((t) => t.name + ':' + t.group).join('|'));
const NEW = `Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date
Open Ended Schemes(Equity Scheme - Small Cap Fund)
TEST Gamma Mutual Fund
910001;INF000G01001;-;TEST Gamma Small Cap Fund;Direct Plan;Growth;12.3310;11-Dec-2026
910002;INF000G01002;-;TEST Gamma Small Cap Fund;Regular Plan;GROWTH;12.2100;11-Dec-2026
910003;INF000G01003;-;TEST Gamma Small Cap Fund;Direct Plan;IDCW;10.0000;11-Dec-2026
Open Ended Schemes(Other Scheme - Other  ETFs)
TEST Gamma Mutual Fund
910010;INF000G02001;-;TEST Gamma Nifty 50 ETF;;;250.0000;11-Dec-2026`;
const ns = F.studySchemes(F.parseNavAll(NEW));
ok('AMFI\u2019s 8-column layout (Plan and Option in columns) read too; an ETF counts as Direct', ns.map((s) => s.code + ':' + s.plan).join(',') === '910001:direct,910002:regular,910010:direct' && ns[0].pair === ns[1].pair && ns[0].pair === 'test gamma small cap' && ns[0].nav === 12.331, JSON.stringify(ns.map((s) => [s.code, s.plan, s.pair])));
const dup = F.dedupe([{ house: 'H', pair: 'p', plan: 'direct', code: '1', m: { first: '2020-01-01' } }, { house: 'H', pair: 'p', plan: 'direct', code: '2', m: { first: '2015-01-01' } }]);
ok('a scheme under two codes in one plan is kept once, the longer history', dup.length === 1 && dup[0].code === '2');
const T = (h) => { const c = F.categoryOf('Open Ended Schemes(' + h + ')'); return c && c.name + ':' + c.group; };
ok('AMFI\u2019s old and new headings meet in one scheme type', T('Debt Scheme - Short Duration Fund') === T('Income/Debt Oriented Schemes - Short Term Fund') && T('Hybrid Scheme - Dynamic Asset Allocation or Balanced Advantage') === T('Hybrid Schemes - Balanced Advantage Fund/ Dynamic Asset Allocation')
  && T('Equity Scheme - Sectoral/ Thematic') === T('Equity Schemes - Thematic Fund') && T('Equity Schemes - Sectoral Fund') === 'Sectoral / Thematic:equity' && T('Equity Schemes - ELSS- Tax Saver Fund') === 'ELSS (Tax Saver):equity' && T('Debt Scheme - Banking and PSU Fund') === T('Income/Debt Oriented Schemes - Banking and PSU Debt Fund')
  && T('Other Scheme - FoF Overseas') === T('Overseas Fund of Funds - Fund of Funds investing overseas') && T('Equity Scheme - Large & Mid Cap Fund') === 'Large & Mid Cap:equity');
ok('fund-of-funds at home, and old catch-alls, stay out', F.categoryOf('Open Ended Schemes(Other Scheme - FoF Domestic)').group === null && F.categoryOf('Open Ended Schemes(Income)').group === null && F.categoryOf('Open Ended Schemes(Growth)').group === null);
const mix = F.studySchemes(F.parseNavAll(`Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date
Open Ended Schemes(Other Scheme - Index Funds)
TEST Delta Mutual Fund
920001;X;-;TEST Delta Nifty 50 Index Fund;Direct Plan;Growth;10;11-Dec-2026
920002;X;-;TEST Delta CRISIL IBX Gilt Index - April 2029 Fund;Direct Plan;Growth;10;11-Dec-2026
Open Ended Schemes(Other Scheme - Other  ETFs)
TEST Delta Mutual Fund
920003;X;-;TEST Delta Silver ETF;;;90;11-Dec-2026`));
ok('the old combined index and ETF headings sorted by name: equity, debt, gold & silver', mix.map((x) => x.catName).join('|') === 'Index Funds · Equity|Index Funds · Debt & Target Maturity|ETFs · Gold & Silver', mix.map((x) => x.catName).join('|'));

console.log('\nOne scheme’s figures');
/* A NAV that grows exactly 1% a month, every day in between on the same curve. */
const end = Date.UTC(2026, 11, 11), start = F.monthsBack(end, 66), g = Math.pow(1.01, 12 / 365.25);
const steady = []; for (let t = start; t <= end; t += F.DAY) steady.push([t, 100 * Math.pow(g, (t - start) / F.DAY)]);
const m = F.schemeMetrics(steady);
ok('6 months: +6.2%, as 1% a month compounds', near(m.r6m, (Math.pow(1.01, 6) - 1) * 100, 0.1), m.r6m);
ok('1, 3 and 5 years: +12.7% a year each', near(m.r1y, 12.68, 0.1) && near(m.r3y, 12.68, 0.1) && near(m.r5y, 12.68, 0.1), [m.r1y, m.r3y, m.r5y].join(', '));
ok('a NAV that never falls has no fall and every rolling year is a gain', m.fall3y === 0 && m.roll1y.pos === 100 && m.roll1y.min > 12);
ok('monthly NAVs for the charts: 61 points over five years', m.monthly.length === 61 && near(m.monthly[60] / m.monthly[0], Math.pow(1.01, 60), 0.01));
/* A fall of 30% then a recovery */
const dip = steady.map(([t, v]) => [t, t > end - 400 * F.DAY && t < end - 200 * F.DAY ? v * 0.7 : v]);
ok('a 30% fall is seen as -30%', near(F.schemeMetrics(dip).fall3y, -30, 0.5), F.schemeMetrics(dip).fall3y);
const young = steady.filter(([t]) => t > end - 500 * F.DAY);
const my = F.schemeMetrics(young);
ok('a scheme under three years old has no 3- or 5-year return, and no risk or fall figures set beside older funds', my.r1y != null && my.r3y == null && my.r5y == null && my.roll3y == null && my.vol == null && my.fall3y == null && my.roll1y == null);
ok('mfapi.in’s newest-first dd-mm-yyyy NAVs read', F.seriesOf([{ date: '11-12-2026', nav: '110.0' }, { date: '10-12-2026', nav: '100.0' }]).map((p) => p[1]).join(',') === '100,110');

console.log('\nA fund against its scheme type');
const wk = (rate, n, noise) => { const a = [100]; for (let i = 1; i < n; i++) a.push(a[i - 1] * (1 + rate + (noise ? noise(i) : 0))); return a; };
const wave = (i) => 0.01 * Math.sin(i / 3);
const A = { plan: 'direct', m: { weekly: wk(0.002, 157, wave) } }, B = { plan: 'direct', m: { weekly: wk(0.002, 157, wave) } };
const idx = F.typeIndex([A, B]);
const same = F.versusType(A.m.weekly, idx), lev = F.versusType(wk(0.002, 157, (i) => 1.5 * wave(i)), idx);
ok('a fund that moves exactly with its type: beta 1, alpha 0, captures 100%', near(same.beta, 1) && near(same.alpha, 0, 0.05) && near(same.upCapture, 100, 0.5) && near(same.downCapture, 100, 0.5), JSON.stringify(same));
ok('one that moves half as much again: beta 1.5', near(lev.beta, 1.5, 0.02), lev.beta);
const ahead = F.versusType(wk(0.003, 157, wave), idx);
ok('one that adds 0.1% a week: positive alpha, ahead of its type in every rolling year', ahead.alpha > 4 && ahead.beatType === 100, JSON.stringify(ahead));

const youngAgainst = F.versusType(wk(0.003, 80, wave), idx);
ok('a fund younger than its type is still measured against it, on the weeks it has', youngAgainst && youngAgainst.beta != null && youngAgainst.alpha > 0, JSON.stringify(youngAgainst));
console.log('\nRanking the scheme types');
const mk = (key, group, r, sharpe, fall, pos) => ({ key, name: key, group, stats: { direct: { schemes: 10, r6m: { median: r / 2 }, r1y: { median: r }, r3y: { median: r }, r5y: { median: r }, sharpe, sortino: sharpe, fall3y: fall, vol: -fall / 2, roll1yPos: pos, roll1yMin: r - 20, roll3yMin: r - 5 } } });
const types = [mk('small-cap', 'equity', 24, 1.1, -25, 80), mk('mid-cap', 'equity', 22, 1.2, -20, 85), mk('large-cap', 'equity', 14, 0.9, -15, 90), mk('liquid', 'debt', 7, 0.3, 0, 100), mk('gilt', 'debt', 8, 0.2, -3, 95), mk('value', 'equity', 20, 1.0, -22, 82)];
const rk = F.scoreTypes(types);
ok('every type scored on the five pillars; the default weights 40/15/15/15/15 (build 54)', rk.every((r) => r.score != null && Object.keys(r.pillars).join() === 'returns,riskAdj,consistency,downside,outlook') && JSON.stringify(F.normWeights()) === JSON.stringify({ returns: 40, riskAdj: 15, consistency: 15, downside: 15, outlook: 15 }));
ok('the Top 5 come from the ranking', F.topTypes(rk, 5).length === 5 && rk[0].rank === 1);
ok('a type can be held back to a group: the Top 2 of debt', F.topTypes(rk, 2, ['debt']).map((r) => r.key).sort().join() === 'gilt,liquid');
const heavy = F.scoreTypes(types, { weights: { returns: 0, riskAdj: 0, consistency: 0, downside: 100, outlook: 0 } });
ok('weights the reader sets change the order: downside only puts large cap first among equity', F.topTypes(heavy, 1, ['equity'])[0].key === 'large-cap' && F.topTypes(F.scoreTypes(types), 1, ['equity'])[0].key !== 'large-cap', heavy.map((r) => r.key).join());
const cross = F.scoreTypes(types, { within: false });
ok('scored within its own group: liquid no longer "beats" equity on risk; each group has its own ranking', F.topTypes(rk, 1, ['equity'])[0].group === 'equity' && rk.every((r) => r.groupRank >= 1) && rk.filter((r) => r.group === 'debt').map((r) => r.groupRank).sort().join() === '1,2' && cross.length === rk.length);
const youngType = F.scoreTypes([...types, { key: 'new', name: 'new', group: 'equity', stats: { direct: { schemes: 5, r6m: { median: 30 }, r1y: { median: 40 }, r3y: { median: null }, r5y: { median: null } } } }]);
ok('a type without three years of NAVs is shown but not ranked', youngType[youngType.length - 1].key === 'new' && !youngType[youngType.length - 1].eligible && /three years/.test(youngType[youngType.length - 1].why));

console.log('\nThe research tool’s part');
const pr = F.fundPrompt([{ name: 'Small Cap', group: 'equity', funds: [{ code: '900001', name: 'TEST Alpha Small Cap Fund - Direct Plan - Growth' }] }], '2026-12-11');
ok('the prompt asks only what NAVs cannot tell, in parts, and never for returns', /do NOT send returns/.test(pr) && /PART 1 of 1/.test(pr) && /900001/.test(pr) && /terDirect/.test(pr));
const rd = F.readFundResearch([{ fundResearch: { asOf: '2026-11', type: 'Small Cap Fund', outlook: { view: 'Cautious', why: 'TEST valuations', risks: ['TEST'] }, schemes: [{ code: 900001, aumCr: '12500', terDirect: 0.7, terRegular: 1.6 }] } }], ['small-cap']);
ok('"Mid Cap" is Mid Cap, not Large & Mid Cap', Object.keys(F.readFundResearch([{ fundResearch: { type: 'Mid Cap', schemes: [] } }], ['large-and-mid-cap', 'mid-cap']).types)[0] === 'mid-cap' && Object.keys(F.readFundResearch([{ fundResearch: { type: 'Mid Cap Fund', schemes: [] } }], ['large-and-mid-cap', 'mid-cap']).types)[0] === 'mid-cap');
ok('a reply read: type matched, numbers as numbers, outlook kept', rd.types['small-cap'] && rd.types['small-cap'].outlook.view === 'cautious' && rd.types['small-cap'].schemes['900001'].aumCr === 12500);

const paste = 'Part 1\n```json\n' + JSON.stringify({ fundResearch: { type: 'Small Cap', schemes: [{ code: 1 }] } }) + '\n```\nand part 2 {"fundResearch": {"type": "Mid Cap", "schemes": []}} done';
ok('the reply\u2019s parts found wherever they sit in a paste', F.fundBlocks(paste).map((o) => o.fundResearch.type).join() === 'Small Cap,Mid Cap');
/* Build 54: fund size across the type, managers and their records, the outlook's forces */
const rich = F.readFundResearch([{ fundResearch: { type: 'Small Cap', asOf: '2026-11',
  typeAum: { totalCr: 350000, asOf: '2026-11', folios: 2.1e7, netFlows12mCr: 42000, history: [{ period: '2026-11', aumCr: 350000 }, { period: '2025-11', aumCr: 280000 }] },
  aumAll: [{ code: '900001', aumCr: 61000 }, { code: '900009', aumCr: 900 }],
  outlook: { view: 'neutral', why: 'TEST', drivers: { global: 'TEST global', budget: 'TEST budget', other: 'dropped' }, marketNow: { date: '2026-12-11', benchmark: 'Nifty Smallcap 250', level: '17890.5', change1y: 4.2 }, forecast: { view: 'TEST', returnRange: [8, 14], basis: 'TEST' }, risks: ['TEST'] },
  schemes: [{ code: '900001', terDirect: 0.7 }],
  managers: [{ name: 'TEST Manager', schemes: ['900001'], experienceYears: 22, trackRecord: [{ fund: 'TEST Fund', from: '2008', to: 'now', cagr: 18.2, benchmarkCagr: 14.1 }] }] } }], ['small-cap']).types['small-cap'];
ok('fund size of the whole type, with its history in time order', rich.typeAum.totalCr === 350000 && rich.typeAum.history.map((h) => h.period).join() === '2025-11,2026-11');
ok('every scheme\u2019s size kept, and not lost when its full facts follow', rich.schemes['900001'].aumCr === 61000 && rich.schemes['900001'].terDirect === 0.7 && rich.schemes['900009'].aumCr === 900);
ok('the outlook\u2019s forces, the market now, a 12-month view; unknown keys dropped', rich.outlook.drivers.global === 'TEST global' && rich.outlook.drivers.budget === 'TEST budget' && !('other' in rich.outlook.drivers) && rich.outlook.marketNow.level === 17890.5 && rich.outlook.forecast.returnRange.join() === '8,14');
ok('managers with their career and track record', rich.managers[0].experienceYears === 22 && rich.managers[0].trackRecord[0].cagr === 18.2);
const pr2 = F.fundPrompt([{ name: 'Small Cap', group: 'equity', funds: [{ code: '900001', name: 'X' }], all: [{ code: '900001' }, { code: '900009' }] }], '2026-12-11');
ok('the prompt asks for the type\u2019s size, every scheme\u2019s size, managers\u2019 15-20 year records and the outlook\u2019s forces', /typeAum/.test(pr2) && /aumAll/.test(pr2) && /900001, 900009/.test(pr2) && /15-20 years/.test(pr2) && /"budget"/.test(pr2) && /marketNow/.test(pr2) && /forecast/.test(pr2));
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
