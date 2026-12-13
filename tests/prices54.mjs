/* Build 54: the latest price of a holding: NSE, then BSE, then the last day it
 * traded. A stand-in price source; no network. */
import { lastPrice } from '../src/core/prices.js';

let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d != null && d !== '' ? '  — ' + d : ''}`); };
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const MAP = { SPICEJET: 'INE285B01017', HAL: 'INE066F01020' };
function source(book) { const asked = []; const f = async (key, o) => { asked.push(key + ' ' + o.unit + ' ' + o.years); const b = book(key, o); if (b instanceof Error) throw b; return b || []; }; f.asked = asked; return f; }

const nse = source((k) => (k === 'NSE_EQ|INE066F01020' ? [{ date: day(2), c: 4000 }, { date: day(1), c: 4100.5 }] : []));
const a = await lastPrice('HAL', { map: MAP, fetcher: nse });
ok('a share trading on NSE: today’s last close, daily candles', a && a.price === 4100.5 && a.exchange === 'NSE' && !a.stale && /days 1 ?$|days 0\.08/.test(nse.asked[0]), JSON.stringify(a) + ' ' + nse.asked[0]);

const bse = source((k) => (k === 'BSE_EQ|INE285B01017' ? [{ date: day(1), c: 31.2 }] : new Error('Upstox returned no candles')));
const b2 = await lastPrice('SPICEJET', { map: MAP, fetcher: bse });
ok('no NSE price: BSE, by the ISIN', b2 && b2.price === 31.2 && b2.exchange === 'BSE', JSON.stringify(b2) + ' asked ' + bse.asked.join(', '));

const susp = source((k, o) => (o.years >= 2 && k === 'BSE_EQ|INE285B01017' ? [{ date: '2026-09-01', c: 28.4 }, { date: '2026-10-03', c: 27.15 }] : []));
const c = await lastPrice('SPICEJET', { map: MAP, fetcher: susp });
ok('suspended (nothing for a month on either exchange): the last day it traded, marked old', c && c.price === 27.15 && c.date === '2026-10-03' && c.stale, JSON.stringify(c));
ok('the order tried: NSE, then BSE, for a month; then both over two years', susp.asked.map((x) => x.split(' ')[0] + ' ' + x.split(' ')[2]).join(', ') === 'NSE_EQ|INE285B01017 0.08, BSE_EQ|INE285B01017 0.08, NSE_EQ|INE285B01017 2, BSE_EQ|INE285B01017 2', susp.asked.join(', '));

const isinOnly = source((k) => (k === 'NSE_EQ|INE999X01011' ? [{ date: day(0), c: 12 }] : []));
ok('a statement holding known only by its ISIN is priced too', (await lastPrice('INE999X01011', { isin: 'INE999X01011', map: MAP, fetcher: isinOnly })).price === 12);
ok('nothing anywhere: no price, and no guess', (await lastPrice('NOSUCH', { map: MAP, fetcher: source(() => []) })) === null);

console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
