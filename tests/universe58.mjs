/* Build 58: the Screener page's extra parts, every company as one row, the
 * scores, red flags and the screener's query language. The BEL page parts
 * are real (fetched on GitHub, 21-12-2026); other rows are TEST. */
import fs from 'node:fs';
import { screenerTop, screenerShareholding, screenerEfficiency } from '../tools/sources.mjs';
import * as U from '../src/core/universe.js';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };
const html = fs.readFileSync(new URL('./fixtures/sources/screener-BEL-parts-21-12-2026.html', import.meta.url), 'utf8');

console.log('\nThe page parts (real BEL page, 21-12-2026)');
const top = screenerTop(html);
ok('top ratios: market cap, price, high/low, P/E, book value, yield, ROCE, ROE', top.marketCapCr === 311397 && top.price === 426 && top.high52 === 473 && top.low52 === 355 && top.pe === 48.7 && top.bookValue === 35.9 && top.divYieldPct === 0.59 && top.rocePct === 36.4 && top.roePct === 27.5, JSON.stringify(top));
const sh = screenerShareholding(html);
ok('shareholding by quarter, newest first', sh.length === 12 && sh[0].date === '2026-09-30' && sh[0].promoters === 51.14 && sh[0].fii === 16.99 && sh[0].shareholders === 2645635 && sh[11].date === '2023-12-31', JSON.stringify(sh[0]));
const eff = screenerEfficiency(html + '</section>');
ok('working-capital days by year, newest first', eff[0].period === 'FY26' && eff[0].debtorDays === 170 && eff[0].ccc === 342 && eff[3].period === 'FY23' && eff[3].debtorDays === 145, JSON.stringify(eff[0]));

console.log('\nOne company, one row');
const file = JSON.parse(fs.readFileSync(new URL('./fixtures/sources/universe-BEL-21-12-2026.json', import.meta.url), 'utf8'));
const r = U.metricsOf(file);
ok('price, market cap, P/E, P/B from the page', r.px === 426 && r.mc === 311397 && r.pe === 48.7 && r.pb === 11.87, JSON.stringify({ px: r.px, mc: r.mc, pe: r.pe, pb: r.pb }));
ok('growth from the statements: sales 1 and 3 years', r.sg1 === 16.2 && r.sg3 === 15.9, r.sg1 + ' ' + r.sg3);
ok('debt to equity, cover, cash conversion', r.de === 0 && r.ic > 100 && r.cfoPat === 0.44, JSON.stringify({ de: r.de, ic: r.ic, c: r.cfoPat }));
ok('holdings: promoters 51.14, FIIs down 1.15 points on a year ago', r.prom === 51.14 && r.fiiChg === -1.15, r.prom + ' ' + r.fiiChg);
ok('debtor days 170, up 25 in three years', r.dd === 170 && r.ddChg === 25);
ok('sector and industry', r.sec === 'Industrials' && r.ind === 'Aerospace & Defense');
ok('9.9% below the 52-week high', r.offHigh === 9.9, r.offHigh);

console.log('\nScores and flags');
const mk = (s, o) => Object.assign({ s, n: s + ' TEST', lender: false, up: new Date().toISOString() }, o);
const rows = [r];
for (let i = 0; i < 20; i++) rows.push(mk('T' + i, { roe: 5 + i, roce: 6 + i, opm: 10 + i, cfoPat: 0.5 + i / 20, de: 2 - i / 10, ic: 2 + i, pg5: i, pe: 60 - 2 * i, pb: 8 - i / 4, dy: i / 10, px: 100, h52: 120, l52: 80 + i, qpg: i * 3, qsg: i, promChg: 0, fiiChg: 0, pg1: i, pg3: 5 + i }));
const S = U.scoreUniverse(rows), best = S.find((x) => x.s === 'T19'), worst = S.find((x) => x.s === 'T0');
ok('scores run 0-100: the best TEST company above the worst on every part', best.quality > worst.quality && best.valuation > worst.valuation && best.momentum > worst.momentum && best.score > 80 && worst.score < 25, JSON.stringify([best.score, worst.score]));
ok('lenders are scored among lenders only', U.scoreUniverse([mk('B1', { lender: true, roe: 15, pg5: 10 })])[0].quality === null);
const fl = U.redFlags({ promChg: -4, de: 3, ic: 1.2, cfoPat: 0.3, ddChg: 40, nw: -5, loss: true, sg3: -2, fiiChg: -6, up: '2026-01-01' }, { now: Date.parse('2026-12-21') }).map((f) => f.code);
ok('every red flag fires on figures that show it', ['promoterDown', 'highDebt', 'lowCover', 'weakCash', 'slowCollect', 'negWorth', 'loss', 'shrinking', 'fiiExit', 'stale'].every((c) => fl.includes(c)), fl.join());
ok('a lender is not flagged for debt', !U.redFlags({ lender: true, de: 12 }).some((f) => f.code === 'highDebt'));

console.log('\nThe screener');
const q = (s) => U.runQuery(S, s);
ok('ROE > 15 AND P/E < 40', q('ROE > 15 AND P/E < 40').rows.every((x) => x.roe > 15 && x.pe < 40) && q('ROE > 15 AND P/E < 40').total === 9, q('ROE > 15 AND P/E < 40').total);
ok('words as Screener writes them: Return on equity, Price to earning, Market Capitalization', q('Return on equity > 15 and Price to earning < 40').total === 9 && q('Market Capitalization > 300000').rows[0].s === 'BEL');
ok('OR, NOT and brackets', q('(ROE > 22 OR ROE < 6) AND NOT P/E > 55').rows.map((x) => x.s).sort().join() === 'BEL,T18,T19', q('(ROE > 22 OR ROE < 6) AND NOT P/E > 55').rows.map((x) => x.s).join());
ok('a sector by name', q('Sector = industrials AND ROE > 20').rows.map((x) => x.s).join() === 'BEL');
ok('a measure against another: ROE > ROCE', q('ROE > ROCE').total === 0 && q('ROCE > ROE').total === 21);
ok('results sorted by the overall score, with the measures used as columns', q('ROE > 0').rows[0].score >= q('ROE > 0').rows[1].score && q('ROE > 15 AND P/E < 40').fields.join() === 'roe,pe');
ok('a mistake is explained', (() => { try { U.parseQuery('ROE >'); return false; } catch (e) { return /Expected a number after ROE/.test(e.message); } })());
ok('every sample screen parses', U.SAMPLE_SCREENS.every(([, s]) => { try { U.parseQuery(s); return true; } catch (e) { console.log(e.message); return false; } }));

{ const { execFileSync } = await import('node:child_process');
  const out = execFileSync(process.execPath, [new URL('../tools/fetch-filings.mjs', import.meta.url).pathname], { env: { ...process.env, FILINGS_DRY: 'yes', SYMBOLS: '' }, encoding: 'utf8' });
  const n = Number((/(\d+) companies known/.exec(out) || [])[1]);
  ok('the job covers every listed company and names none (build 62 fix)', n > 1800 && /\d+ due this run/.test(out) && !/BEL|PNB/.test(out), out); }
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
