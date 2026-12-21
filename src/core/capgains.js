/* Build 60 (21-12-2026): capital gains for the income tax return.
 *
 * Indian rules, as they stand for sales up to FY 2025-26:
 *  - Lots are matched first in, first out (FIFO), as for demat holdings.
 *  - Listed shares and equity-oriented funds: long term when held for more than
 *    12 months. Long term gains go to Schedule 112A, short term to 111A.
 *    Rates: sold before 23-07-2024, 15% short and 10% long above ₹1 lakh;
 *    sold on or after 23-07-2024, 20% short and 12.5% long above ₹1.25 lakh.
 *  - Bought on or before 31-01-2018: the cost is the higher of the actual cost
 *    and the lower of the 31-01-2018 market value and the sale value
 *    (section 55(2)(ac), "grandfathering").
 *  - Debt funds bought on or after 01-04-2023 (section 50AA): always short
 *    term, taxed at the slab rate.
 *  - Other funds (debt bought earlier, hybrid, gold, international): sold on
 *    or after 23-07-2024, long term after 24 months at 12.5% without
 *    indexation; sold earlier, long term after 36 months at 20% with
 *    indexation (the cost inflation index is applied here).
 *  - Bonus shares cost nothing and are acquired on the allotment date; a
 *    split keeps the purchase dates and spreads the cost over more shares.
 *
 * This prepares the working; the return itself is the taxpayer's to check. */

import { makeXlsx } from './xlsx.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => Math.round(v * 100) / 100;
const arr = (v) => (Array.isArray(v) ? v : []);
const S = (v) => (v == null ? '' : String(v)).trim();

export const CUT_2018 = '2018-01-31';
export const NEW_RATES_FROM = '2024-07-23';
export const SEC_50AA_FROM = '2023-04-01';

/* Cost inflation index, base 2001-02 = 100. */
export const CII = { 2001: 100, 2002: 105, 2003: 109, 2004: 113, 2005: 117, 2006: 122, 2007: 129, 2008: 137, 2009: 148, 2010: 167, 2011: 184, 2012: 200, 2013: 220, 2014: 240, 2015: 254, 2016: 264, 2017: 272, 2018: 280, 2019: 289, 2020: 301, 2021: 317, 2022: 331, 2023: 348, 2024: 363, 2025: 376 };

/* The financial year a date falls in: '2025-26' for 10-05-2025. */
export function fyOf(d) {
  const s = S(d); if (!/^\d{4}-\d{2}/.test(s)) return null;
  const y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7));
  const start = m >= 4 ? y : y - 1;
  return start + '-' + String((start + 1) % 100).padStart(2, '0');
}
const fyStart = (d) => { const s = S(d), y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)); return m >= 4 ? y : y - 1; };

/* More than n months: the sale date is after the purchase date plus n months. */
export function heldMoreThan(buy, sell, months) {
  const b = new Date(buy + 'T00:00:00Z');
  const lim = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + months, b.getUTCDate()));
  if (lim.getUTCDate() !== b.getUTCDate()) lim.setUTCDate(0); /* 31-08 + 6 months → end of February */
  return new Date(sell + 'T00:00:00Z') > lim;
}

/* Schedule CG asks for gains by the period in which they arose, for the
 * interest on advance tax: up to 15-06, 16-06 to 15-09, 16-09 to 15-12,
 * 16-12 to 15-03, 16-03 to 31-03. */
export const PERIODS = ['Up to 15-06', '16-06 to 15-09', '16-09 to 15-12', '16-12 to 15-03', '16-03 to 31-03'];
export function periodOf(d) {
  const md = S(d).slice(5, 10);
  if (md >= '04-01' && md <= '06-15') return 0;
  if (md >= '06-16' && md <= '09-15') return 1;
  if (md >= '09-16' && md <= '12-15') return 2;
  if (md >= '12-16' || md <= '03-15') return 3;
  return 4;
}

/* kind: 'equity' (shares, equity funds), 'debt' (debt funds), 'other'
 * (hybrid, gold, international). */
export function termOf(kind, buy, sell) {
  const newRates = sell >= NEW_RATES_FROM;
  if (kind === 'equity') {
    const lt = heldMoreThan(buy, sell, 12);
    return lt ? { term: 'LT', section: '112A', rate: newRates ? 12.5 : 10, indexed: false }
      : { term: 'ST', section: '111A', rate: newRates ? 20 : 15, indexed: false };
  }
  if (kind === 'debt' && buy >= SEC_50AA_FROM) return { term: 'ST', section: '50AA', rate: null, indexed: false, slab: true };
  const months = newRates ? 24 : 36;
  const lt = heldMoreThan(buy, sell, months);
  if (!lt) return { term: 'ST', section: 'Slab', rate: null, indexed: false, slab: true };
  return newRates ? { term: 'LT', section: '112', rate: 12.5, indexed: false } : { term: 'LT', section: '112', rate: 20, indexed: true };
}

/* Splits and bonuses applied to transactions, in date order.
 * action: { symbol, date, type: 'split'|'bonus', from, to }
 *   split from:to = old face value : new face value (10:1 makes each share ten)
 *   bonus to:from = 'to' new shares for every 'from' held (1:1 doubles them)
 * Returns the transactions with each buy before the date carried forward. */
export function applyActions(txns, actions) {
  const out = arr(txns).map((t) => ({ ...t }));
  const acts = arr(actions).filter((a) => a && S(a.symbol) && /^\d{4}-\d{2}-\d{2}$/.test(S(a.date)) && Number(a.from) > 0 && Number(a.to) > 0)
    .slice().sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const a of acts) {
    const sym = S(a.symbol).toUpperCase();
    if (a.type === 'split') {
      const f = Number(a.from) / Number(a.to);
      for (const t of out) if (t.symbol === sym && t.date < a.date) { t.qty = r2(t.qty * f * 1e4) / 1e4; t.price = t.price / f; t.split = (t.split || 1) * f; }
    } else if (a.type === 'bonus') {
      /* the holding on the day, from the transactions before it */
      let held = 0;
      for (const t of out.slice().sort((x, y) => (x.date < y.date ? -1 : 1))) if (t.symbol === sym && t.date < a.date) held += t.side === 'buy' ? t.qty : -t.qty;
      const add = Math.floor(held * Number(a.to) / Number(a.from) + 1e-9);
      if (add > 0) out.push({ id: 'bonus-' + sym + '-' + a.date, symbol: sym, side: 'buy', qty: add, price: 0, date: a.date, charges: 0, bonus: true });
    }
  }
  return out;
}

/* Matching, first in first out.
 * items: [{ key, name, isin, kind, side, qty, price, date, charges }]
 * fmv: { key or isin: market value per share on 31-01-2018 }
 * Returns { lots, open, oversold } — one lot line per sale matched to a buy. */
export function matchFifo(items, { fmv = {} } = {}) {
  const by = {};
  const list = arr(items).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.side === 'buy' ? -1 : 1)));
  const lots = [], oversold = [];
  for (const t of list) {
    const q0 = Number(t.qty); if (!(q0 > 0)) continue;
    const b = by[t.key] || (by[t.key] = { queue: [], name: t.name, isin: t.isin, kind: t.kind });
    if (t.side === 'buy') { b.queue.push({ date: t.date, qty: q0, unit: (q0 * Number(t.price) + (Number(t.charges) || 0)) / q0, bonus: !!t.bonus }); continue; }
    let left = q0; const saleUnit = Number(t.price), saleCost = (Number(t.charges) || 0) / q0;
    while (left > 1e-9 && b.queue.length) {
      const lot = b.queue[0], q = Math.min(left, lot.qty);
      const sale = q * saleUnit, cost = q * lot.unit, exp = q * saleCost;
      const kind = t.kind || b.kind || 'equity';
      const tm = termOf(kind, lot.date, t.date);
      const f = isNum(Number(fmv[t.key])) && Number(fmv[t.key]) > 0 ? Number(fmv[t.key]) : isNum(Number(fmv[t.isin])) && Number(fmv[t.isin]) > 0 ? Number(fmv[t.isin]) : null;
      let costUsed = cost, fmvTotal = null, needsFmv = false;
      const old = kind === 'equity' && lot.date <= CUT_2018 && tm.term === 'LT';
      if (old) {
        if (f != null) { fmvTotal = q * f; costUsed = Math.max(cost, Math.min(fmvTotal, sale)); } else needsFmv = true;
      }
      let indexedCost = null;
      if (tm.indexed) {
        const ci = CII[fyStart(lot.date)], cs = CII[fyStart(t.date)];
        if (ci && cs) { indexedCost = cost * cs / ci; costUsed = indexedCost; }
      }
      lots.push({ key: t.key, name: t.name || b.name || t.key, isin: t.isin || b.isin || '', kind, buyDate: lot.date, sellDate: t.date, qty: r2(q * 1e4) / 1e4,
        buyUnit: r2(lot.unit), saleUnit: r2(saleUnit), sale: r2(sale), cost: r2(cost), fmvUnit: old ? f : null, fmvTotal: fmvTotal != null ? r2(fmvTotal) : null,
        indexedCost: indexedCost != null ? r2(indexedCost) : null, costUsed: r2(costUsed), expenses: r2(exp), gain: r2(sale - costUsed - exp),
        term: tm.term, section: tm.section, rate: tm.rate, slab: !!tm.slab, fy: fyOf(t.date), period: periodOf(t.date), newRates: t.date >= NEW_RATES_FROM,
        grandfathered: old, needsFmv, bonus: lot.bonus });
      lot.qty -= q; left -= q;
      if (lot.qty <= 1e-9) b.queue.shift();
    }
    if (left > 1e-6) oversold.push({ key: t.key, name: t.name || t.key, date: t.date, qty: r2(left * 1e4) / 1e4 });
  }
  const open = Object.entries(by).map(([key, b]) => ({ key, name: b.name, isin: b.isin, kind: b.kind, qty: r2(b.queue.reduce((s, l) => s + l.qty, 0) * 1e4) / 1e4, lots: b.queue.map((l) => ({ ...l })) })).filter((o) => o.qty > 0);
  return { lots, open, oversold };
}

/* Fund type from the scheme's category text. */
export function fundKind(category) {
  const c = S(category).toLowerCase();
  if (!c) return null;
  if (/fund of funds|fof|international|overseas|global|gold|silver/.test(c)) return 'other';
  if (/arbitrage|equity savings|elss|tax saver|equity|large|mid|small|flexi|multi cap|multicap|focused|value|contra|dividend yield|sectoral|thematic|index|etf|aggressive hybrid|balanced advantage|dynamic asset/.test(c) && !/debt|gilt|bond|liquid|money market|overnight|duration|credit|banking and psu|floater|corporate|conservative hybrid/.test(c)) return 'equity';
  if (/debt|gilt|bond|liquid|money market|overnight|duration|credit|banking and psu|floater|corporate|target maturity|conservative hybrid/.test(c)) return 'debt';
  return 'other';
}

/* Everything gathered for one return.
 * stocks: manual transactions { symbol, side, qty, price, date, charges }
 * funds: statement fund transactions { isin, side, units, amount, nav, date }
 * opts: { actions, fmv, names: {isin: name}, kinds: {isin: kind}, isins: {symbol: isin}, dividends: [{date, symbol, amount, tds}] } */
export function gather(stocks, funds, opts = {}) {
  const { actions = [], names = {}, kinds = {}, isins = {} } = opts;
  const st = applyActions(stocks, actions).map((t) => ({ key: t.symbol, name: names[t.symbol] || t.symbol, isin: isins[t.symbol] || '', kind: 'equity', side: t.side, qty: t.qty, price: t.price, date: t.date, charges: t.charges || 0, bonus: !!t.bonus }));
  const fd = arr(funds).map((t) => {
    const units = Number(t.units), price = isNum(Number(t.price)) && Number(t.price) > 0 ? Number(t.price) : isNum(Number(t.nav)) && Number(t.nav) > 0 ? Number(t.nav) : units > 0 ? Number(t.amount) / units : 0;
    return { key: t.isin, name: names[t.isin] || t.isin, isin: t.isin, kind: kinds[t.isin] || 'equity', kindGuessed: !kinds[t.isin], side: t.side, qty: units, price,
      date: t.date, charges: t.side === 'buy' ? (Number(t.stamp) || 0) : 0 };
  });
  return st.concat(fd);
}

export function report(stocks, funds, opts = {}) {
  const items = gather(stocks, funds, opts);
  const m = matchFifo(items, { fmv: opts.fmv || {} });
  const guessed = [...new Set(items.filter((i) => i.kindGuessed).map((i) => i.key))];
  const years = {};
  for (const l of m.lots) {
    const y = years[l.fy] || (years[l.fy] = { fy: l.fy, lots: [], st111a: { before: 0, after: 0 }, lt112a: { before: 0, after: 0 }, stSlab: 0, lt112: { indexed: 0, plain: 0 }, periods: { st111a: [0, 0, 0, 0, 0], lt112a: [0, 0, 0, 0, 0], stSlab: [0, 0, 0, 0, 0], lt112: [0, 0, 0, 0, 0] }, needsFmv: 0 });
    y.lots.push(l);
    const half = l.newRates ? 'after' : 'before';
    if (l.section === '111A') { y.st111a[half] += l.gain; y.periods.st111a[l.period] += l.gain; }
    else if (l.section === '112A') { y.lt112a[half] += l.gain; y.periods.lt112a[l.period] += l.gain; }
    else if (l.term === 'ST') { y.stSlab += l.gain; y.periods.stSlab[l.period] += l.gain; }
    else { y.lt112[l.indexedCost != null ? 'indexed' : 'plain'] += l.gain; y.periods.lt112[l.period] += l.gain; }
    if (l.needsFmv) y.needsFmv++;
  }
  for (const y of Object.values(years)) {
    const fyY = Number(y.fy.slice(0, 4));
    y.exemption = fyY >= 2024 ? 125000 : 100000;
    const lt = y.lt112a.before + y.lt112a.after;
    y.lt112aTotal = r2(lt);
    y.lt112aTaxable = r2(Math.max(0, lt - y.exemption));
    /* tax at the special rates, before cess and surcharge, with the exemption
       set first against the gains taxed at the lower old rate (FY 2024-25) */
    let ex = y.exemption, before = Math.max(0, y.lt112a.before), after = Math.max(0, y.lt112a.after);
    const useB = Math.min(ex, before); before -= useB; ex -= useB; after = Math.max(0, after - ex);
    y.tax = r2(Math.max(0, y.st111a.before) * 0.15 + Math.max(0, y.st111a.after) * 0.20 + before * 0.10 + after * 0.125 + Math.max(0, y.lt112.indexed) * 0.20 + Math.max(0, y.lt112.plain) * 0.125);
    for (const k of ['before', 'after']) { y.st111a[k] = r2(y.st111a[k]); y.lt112a[k] = r2(y.lt112a[k]); }
    y.stSlab = r2(y.stSlab); y.lt112.indexed = r2(y.lt112.indexed); y.lt112.plain = r2(y.lt112.plain);
    for (const k of Object.keys(y.periods)) y.periods[k] = y.periods[k].map(r2);
  }
  const div = {};
  for (const d of arr(opts.dividends)) {
    const fy = fyOf(d.date); if (!fy || !(Number(d.amount) > 0)) continue;
    const y = div[fy] || (div[fy] = { fy, total: 0, tds: 0, periods: [0, 0, 0, 0, 0], rows: [] });
    y.total = r2(y.total + Number(d.amount)); y.tds = r2(y.tds + (Number(d.tds) || 0)); y.periods[periodOf(d.date)] = r2(y.periods[periodOf(d.date)] + Number(d.amount)); y.rows.push(d);
  }
  return { years: Object.values(years).sort((a, b) => (a.fy < b.fy ? 1 : -1)), dividends: div, open: m.open, oversold: m.oversold, guessedKinds: guessed };
}

/* Schedule 112A rows for one year, in the return's column order. */
export const S112A_HEAD = ['Acquired', 'ISIN', 'Name', 'No. of Shares/Units', 'Sale Price per Unit', 'Full Value of Consideration', 'Cost of Acquisition (Higher of 8 and 9)', 'Cost of Acquisition without Indexation', 'If Acquired on or before 31-01-2018, Lower of 6 and 11', 'FMV per Unit on 31-01-2018', 'Total FMV on 31-01-2018', 'Expenditure on Transfer', 'Total Deductions (7 + 12)', 'Balance (6 - 13)'];
export function schedule112A(year) {
  return arr(year && year.lots).filter((l) => l.section === '112A').map((l) => {
    const low = l.grandfathered && l.fmvTotal != null ? r2(Math.min(l.sale, l.fmvTotal)) : 0;
    return [l.grandfathered ? 'On or before 31-01-2018' : 'After 31-01-2018', l.isin, l.name, l.qty, l.saleUnit, l.sale, l.costUsed, l.cost, low, l.fmvUnit != null ? l.fmvUnit : 0, l.fmvTotal != null ? l.fmvTotal : 0, l.expenses, r2(l.costUsed + l.expenses), l.gain];
  });
}

/* Workbook sheets for one year: Summary, Lots, Schedule 112A, Dividends. */
export function sheetsFor(rep, fy) {
  const y = arr(rep && rep.years).find((x) => x.fy === fy) || { fy, lots: [], st111a: { before: 0, after: 0 }, lt112a: { before: 0, after: 0 }, stSlab: 0, lt112: { indexed: 0, plain: 0 }, periods: { st111a: [0, 0, 0, 0, 0], lt112a: [0, 0, 0, 0, 0], stSlab: [0, 0, 0, 0, 0], lt112: [0, 0, 0, 0, 0] }, exemption: 125000, lt112aTotal: 0, lt112aTaxable: 0, tax: 0 };
  const d = (rep && rep.dividends && rep.dividends[fy]) || { total: 0, tds: 0, periods: [0, 0, 0, 0, 0], rows: [] };
  const summary = [
    ['Capital Gains for FY ' + fy, ''],
    ['', ''],
    ['Short Term, Section 111A (sold before 23-07-2024, 15%)', y.st111a.before],
    ['Short Term, Section 111A (sold on or after 23-07-2024, 20%)', y.st111a.after],
    ['Long Term, Section 112A (sold before 23-07-2024, 10%)', y.lt112a.before],
    ['Long Term, Section 112A (sold on or after 23-07-2024, 12.5%)', y.lt112a.after],
    ['Exemption on Section 112A Gains', y.exemption],
    ['Section 112A Gains After Exemption', y.lt112aTaxable],
    ['Short Term at the Slab Rate (Section 50AA and Other Funds)', y.stSlab],
    ['Long Term, Section 112, with Indexation (20%)', y.lt112.indexed],
    ['Long Term, Section 112, without Indexation (12.5%)', y.lt112.plain],
    ['Tax at the Special Rates, before Surcharge and Cess', y.tax],
    ['', ''],
    ['Dividends Received', d.total],
    ['Tax Deducted on Dividends', d.tds],
    ['', ''],
    ['By Period (Schedule CG and Schedule OS)'].concat(PERIODS),
    ['Section 111A'].concat(y.periods.st111a),
    ['Section 112A'].concat(y.periods.lt112a),
    ['Slab Rate'].concat(y.periods.stSlab),
    ['Section 112'].concat(y.periods.lt112),
    ['Dividends'].concat(d.periods),
    ['', ''],
    ['A working to check against the broker\u2019s and the registrar\u2019s statements; lots matched first in, first out.', ''],
  ];
  const lots = [['Name', 'ISIN', 'Kind', 'Bought', 'Sold', 'Quantity', 'Buy Price', 'Sale Price', 'Sale Value', 'Cost', 'FMV 31-01-2018', 'Indexed Cost', 'Cost Used', 'Expenses', 'Gain', 'Term', 'Section', 'Rate %', 'Note']]
    .concat(y.lots.map((l) => [l.name, l.isin, l.kind, l.buyDate, l.sellDate, l.qty, l.buyUnit, l.saleUnit, l.sale, l.cost, l.fmvTotal != null ? l.fmvTotal : '', l.indexedCost != null ? l.indexedCost : '', l.costUsed, l.expenses, l.gain, l.term, l.section, l.rate != null ? l.rate : 'Slab',
      (l.needsFmv ? 'Market value on 31-01-2018 needed. ' : '') + (l.bonus ? 'Bonus shares, nil cost. ' : '')]));
  const s112 = [S112A_HEAD].concat(schedule112A(y));
  const divs = [['Date', 'Company', 'Amount', 'Tax Deducted']].concat(arr(d.rows).map((r) => [r.date, r.symbol, Number(r.amount), Number(r.tds) || 0]));
  return [
    { name: 'Summary', rows: summary, widths: [62, 16, 16, 16, 16, 16] },
    { name: 'Lots', rows: lots },
    { name: 'Schedule 112A', rows: s112 },
    { name: 'Dividends', rows: divs },
  ];
}

/* A split or bonus suggested by a statement: the statement holds a clean
 * multiple of what the transactions hold. */
export function suggestAction(txnQty, statementQty) {
  if (!(txnQty > 0) || !(statementQty > txnQty)) return null;
  const r = statementQty / txnQty;
  for (const [to, from] of [[2, 1], [3, 1], [4, 1], [5, 1], [10, 1], [3, 2], [5, 4], [6, 5], [11, 10]]) {
    if (Math.abs(r - to / from) < 1e-6) return { ratio: r, split: { from: to, to: from }, bonus: { from, to: to - from } };
  }
  return null;
}

export function workbookBytes(rep, fy) { return makeXlsx(sheetsFor(rep, fy)); }
