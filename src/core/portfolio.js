/* Build 50: the reader's own portfolio. Holdings are recorded as dated buys
 * and sells (quantity and price), kept on the device. The app works out for
 * each holding and the whole: quantity, average cost, value at the latest
 * price, gain (realised and unrealised), the money-weighted annual return
 * (XIRR), the weight, and where it sits against the model portfolio and the
 * research's call. Not advice: a record of the reader's own decisions. */

const S = (v) => (v == null ? '' : String(v).trim());
const arr = (v) => (Array.isArray(v) ? v : []);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => Math.round(v * 100) / 100;
const sym = (s) => S(s).toUpperCase().replace(/\.(NS|BO)$/, '').replace(/[^A-Z0-9&_-]/g, '');
const day = (d) => { const t = d instanceof Date ? d : new Date(/^\d{4}-\d{2}-\d{2}$/.test(S(d)) ? S(d) + 'T00:00:00Z' : d); return isNaN(t) ? null : t; };

/* A transaction as typed: symbol, side, quantity, price, date. Returns the
 * cleaned record, or a reason it cannot be kept. */
export function cleanTxn(t) {
  const s = sym(t && t.symbol), side = /^s/i.test(S(t && t.side)) ? 'sell' : 'buy';
  const qty = Number(t && t.qty), price = Number(t && t.price), d = day(t && t.date);
  if (!s) return { ok: false, why: 'Type an NSE symbol.' };
  if (!(qty > 0) || !Number.isFinite(qty)) return { ok: false, why: 'The quantity must be more than zero.' };
  if (!(price > 0) || !Number.isFinite(price)) return { ok: false, why: 'The price must be more than zero.' };
  if (!d) return { ok: false, why: 'The date is not a date.' };
  if (d > new Date(Date.now() + 864e5)) return { ok: false, why: 'The date is in the future.' };
  return { ok: true, txn: { id: S(t.id) || 't' + d.getTime() + '-' + Math.random().toString(36).slice(2, 7), symbol: s, side, qty, price, date: d.toISOString().slice(0, 10), charges: isNum(Number(t.charges)) && Number(t.charges) > 0 ? Number(t.charges) : 0 } };
}

/* Average cost: a buy adds its cost (with charges); a sell takes shares out at
 * the average cost, and the difference is the realised gain. A sell of more
 * than is held is flagged, never allowed to go short. */
export function positions(txns) {
  const by = {};
  const list = arr(txns).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const t of list) {
    const p = by[t.symbol] || (by[t.symbol] = { symbol: t.symbol, qty: 0, cost: 0, realised: 0, flows: [], oversold: false, first: t.date, txns: 0 });
    p.txns++;
    if (t.side === 'buy') {
      const amt = t.qty * t.price + (t.charges || 0);
      p.qty += t.qty; p.cost += amt; p.flows.push({ date: t.date, amount: -amt });
    } else {
      const q = Math.min(t.qty, p.qty);
      if (t.qty > p.qty + 1e-9) p.oversold = true;
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      const proceeds = q * t.price - (t.charges || 0);
      p.realised += proceeds - q * avg; p.cost -= q * avg; p.qty -= q;
      p.flows.push({ date: t.date, amount: proceeds });
    }
  }
  return Object.values(by).map((p) => ({ ...p, qty: r2(p.qty), cost: r2(p.cost), avgCost: p.qty > 0 ? r2(p.cost / p.qty) : null, realised: r2(p.realised) }));
}

/* XIRR: the annual rate r at which the dated flows sum to zero
 * (Σ amount / (1 + r)^(days/365) = 0). Bisection, which always converges
 * when the flows change sign; null when they do not, or the span is too
 * short to annualise honestly (under 30 days). */
export function xirr(flows) {
  const f = arr(flows).filter((x) => isNum(x.amount) && x.amount !== 0 && day(x.date)).map((x) => ({ t: day(x.date).getTime(), a: x.amount }));
  if (f.length < 2 || !f.some((x) => x.a < 0) || !f.some((x) => x.a > 0)) return null;
  const t0 = Math.min(...f.map((x) => x.t)), span = (Math.max(...f.map((x) => x.t)) - t0) / 864e5;
  if (span < 30) return null;
  const npv = (r) => f.reduce((s, x) => s + x.a / Math.pow(1 + r, (x.t - t0) / 864e5 / 365), 0);
  let lo = -0.9999, hi = 10, vlo = npv(lo), vhi = npv(hi);
  if (vlo * vhi > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2, v = npv(mid);
    if (Math.abs(v) < 1e-7) { lo = hi = mid; break; }
    if (vlo * v < 0) { hi = mid; vhi = v; } else { lo = mid; vlo = v; }
  }
  return r2(((lo + hi) / 2) * 100);
}

/* The whole: each holding at its latest price, and the portfolio. prices:
 * { SYMBOL: { price, asOf } }. calls: { SYMBOL: { rating, target, bear } }
 * from the research. model: { SYMBOL: weightPct } from the model portfolio. */
export function summary(txns, prices = {}, { now = new Date(), calls = {}, model = null, holdings = null, costs = {} } = {}) {
  const today = new Date(now).toISOString().slice(0, 10);
  const pos = positions(txns);
  const rows = pos.map((p) => {
    const lp = prices[p.symbol] && isNum(prices[p.symbol].price) ? prices[p.symbol].price : null;
    const value = p.qty > 0 && lp != null ? r2(p.qty * lp) : p.qty > 0 ? null : 0;
    const unrealised = value != null && p.qty > 0 ? r2(value - p.cost) : p.qty > 0 ? null : 0;
    const flows = p.flows.concat(value ? [{ date: today, amount: value }] : []);
    return { symbol: p.symbol, kind: 'stock', source: 'manual', qty: p.qty, avgCost: p.avgCost, invested: p.cost, price: lp, priceAsOf: lp != null ? (prices[p.symbol].asOf || null) : null,
      value, unrealised, unrealisedPct: unrealised != null && p.cost > 0 ? r2(unrealised / p.cost * 100) : null, realised: p.realised,
      xirrPct: value == null && p.qty > 0 ? null : xirr(flows), baseFlows: p.flows, oversold: p.oversold, open: p.qty > 0, call: calls[p.symbol] || null };
  });
  /* Build 51: holdings read from a statement (CDSL CAS). Quantities are the
     statement's; a holding also entered by hand keeps its own transactions,
     and a difference in quantity is flagged. */
  if (holdings) {
    const asOf = holdings.asOf || null;
    for (const h of arr(holdings.stocks)) {
      const key = h.symbol || h.isin;
      const mine = rows.find((r) => r.symbol === key);
      if (mine) {
        if (Math.abs(mine.qty - h.qty) > 1e-6) mine.casQty = { qty: h.qty, asOf }; mine.isin = h.isin; mine.name = h.name;
        /* Build 56: no price from the exchanges (SpiceJet): the statement's price, marked. */
        if (mine.price == null && isNum(h.price) && h.price > 0 && mine.qty > 0) {
          mine.price = h.price; mine.priceAsOf = asOf; mine.priceFrom = 'statement';
          mine.value = r2(mine.qty * h.price); mine.unrealised = r2(mine.value - mine.invested);
          mine.unrealisedPct = mine.invested > 0 ? r2(mine.unrealised / mine.invested * 100) : null;
          mine.xirrPct = xirr(mine.baseFlows.concat([{ date: today, amount: mine.value }]));
        }
        continue;
      }
      const lp = prices[key] && isNum(prices[key].price) ? prices[key].price : null;
      const price = lp != null ? lp : h.price, priceAsOf = lp != null ? (prices[key].asOf || null) : asOf, priceFrom = lp != null ? 'market' : 'statement';
      const c = costs && isNum(costs[h.isin]) && costs[h.isin] > 0 ? costs[h.isin] : null;
      const value = r2(h.qty * price), invested = c != null ? r2(c * h.qty) : null;
      const unrealised = invested != null ? r2(value - invested) : null;
      rows.push({ symbol: key, isin: h.isin, name: h.name, kind: 'stock', source: 'statement', account: h.account || null, qty: h.qty, avgCost: c, invested, price, priceAsOf, priceFrom, value, unrealised,
        unrealisedPct: unrealised != null && invested > 0 ? r2(unrealised / invested * 100) : null, realised: 0, xirrPct: null, baseFlows: null, needsCost: c == null, open: h.qty > 0, call: calls[key] || null });
    }
    const tx = arr(holdings.fundTxns);
    for (const f of arr(holdings.funds)) {
      const lp = prices[f.isin] && isNum(prices[f.isin].price) ? prices[f.isin].price : null;
      const nav = lp != null ? lp : f.nav, priceAsOf = lp != null ? (prices[f.isin].asOf || null) : asOf;
      const value = r2(f.units * nav);
      const mineTx = tx.filter((t) => t.isin === f.isin);
      const netUnits = mineTx.reduce((s2, t) => s2 + (t.side === 'sell' ? -t.units : t.units), 0);
      /* XIRR only when the purchases read so far explain every unit held. */
      const complete = mineTx.length && Math.abs(netUnits - f.units) <= Math.max(0.01, f.units * 0.0005);
      const base = complete ? mineTx.map((t) => ({ date: t.date, amount: t.side === 'sell' ? t.amount : -(t.cost || t.amount) })) : null;
      const unrealised = isNum(f.invested) ? r2(value - f.invested) : null;
      rows.push({ symbol: f.isin, isin: f.isin, name: f.scheme, kind: 'fund', source: 'statement', folio: f.folio || null, qty: f.units, avgCost: isNum(f.invested) && f.units > 0 ? r2(f.invested / f.units) : null,
        invested: isNum(f.invested) ? f.invested : null, price: nav, priceAsOf, value, unrealised, unrealisedPct: unrealised != null && f.invested > 0 ? r2(unrealised / f.invested * 100) : null,
        realised: 0, xirrPct: complete ? xirr(base.concat([{ date: today, amount: value }])) : null, baseFlows: base, xirrNeedsHistory: !complete, open: f.units > 0, call: null });
    }
  }
  const open = rows.filter((r) => r.open);
  const priced = open.filter((r) => r.value != null);
  const value = r2(priced.reduce((s, r) => s + r.value, 0));
  open.forEach((r) => { r.weightPct = r.value != null && value > 0 ? r2(r.value / value * 100) : null; r.modelPct = model && r.kind === 'stock' ? (isNum(model[r.symbol]) ? model[r.symbol] : 0) : null; });
  const costed = open.filter((r) => r.value != null && r.invested != null);
  const invested = r2(costed.reduce((s, r) => s + r.invested, 0));
  const allPriced = priced.length === open.length, allCosted = costed.length === open.length;
  /* The whole portfolio's XIRR needs every holding's dated money in and out. */
  const xirrAll = allPriced && rows.every((r) => Array.isArray(r.baseFlows))
    ? xirr(rows.flatMap((r) => r.baseFlows).concat([{ date: today, amount: value }])) : null;
  const tot = { value, invested, unrealised: allPriced && costed.length ? r2(costed.reduce((s, r) => s + r.value, 0) - invested) : null, realised: r2(rows.reduce((s, r) => s + (r.realised || 0), 0)),
    xirrPct: xirrAll, holdings: open.length, unpriced: open.length - priced.length, uncosted: open.length - costed.length,
    stocks: open.filter((r) => r.kind === 'stock').length, funds: open.filter((r) => r.kind === 'fund').length,
    stockValue: r2(priced.filter((r) => r.kind === 'stock').reduce((s, r) => s + r.value, 0)), fundValue: r2(priced.filter((r) => r.kind === 'fund').reduce((s, r) => s + r.value, 0)),
    complete: allPriced && allCosted };
  tot.unrealisedPct = tot.unrealised != null && invested > 0 ? r2(tot.unrealised / invested * 100) : null;
  return { rows: rows.sort((a, b) => (b.value || 0) - (a.value || 0)), total: tot, alerts: alertsOf(open, value) };
}

/* Fund transactions from successive statements, without counting one twice. */
export function mergeFundTxns(have, add) {
  const key = (t) => [t.isin, t.date, t.side, r2(t.units), r2(t.amount)].join('|');
  const seen = new Set(arr(have).map(key)), out = arr(have).slice();
  for (const t of arr(add)) if (!seen.has(key(t))) { seen.add(key(t)); out.push(t); }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/* What a holder would want to know today, from the research and the weights. */
function alertsOf(open, value) {
  const out = [];
  for (const r of open) {
    const c = r.call, lp = r.price;
    if (c && (c.rating === 'Reduce' || c.rating === 'Sell')) out.push({ symbol: r.symbol, level: 'red', what: `The research rates it ${c.rating}${isNum(c.target) ? ', target ₹' + c.target : ''}.` });
    if (c && lp != null && isNum(c.bear) && lp <= c.bear) out.push({ symbol: r.symbol, level: 'red', what: `At ₹${r2(lp)}, below the research's bear case of ₹${c.bear}.` });
    if (c && lp != null && isNum(c.target) && lp >= c.target) out.push({ symbol: r.symbol, level: 'amber', what: `At ₹${r2(lp)}, at or past the research's target of ₹${c.target}.` });
    if (r.kind !== 'fund' && isNum(r.weightPct) && r.weightPct > 25) out.push({ symbol: r.symbol, level: 'amber', what: `${r.weightPct}% of the portfolio in one company (the model portfolio caps one at 25%).` });
    if (!c && r.kind !== 'fund') out.push({ symbol: r.symbol, level: 'info', what: 'Held, but not researched in the app yet.' });
    if (r.casQty) out.push({ symbol: r.symbol, level: 'amber', what: `The statement of ${r.casQty.asOf || 'the last import'} shows ${r.casQty.qty}, your transactions ${r.qty}: check them.` });
    if (r.needsCost) out.push({ symbol: r.symbol, level: 'info', what: 'Imported from the statement, which gives no buying price: add your average cost to see the gain.' });
    if (r.oversold) out.push({ symbol: r.symbol, level: 'amber', what: 'More shares sold than were bought: check the transactions.' });
  }
  return out;
}

/* A CSV of the transactions, for the reader's own records. */
export function csvOf(txns) {
  const rows = [['Date', 'Symbol', 'Side', 'Quantity', 'Price', 'Charges']].concat(arr(txns).slice().sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((t) => [t.date, t.symbol, t.side, t.qty, t.price, t.charges || 0]));
  return rows.map((r) => r.map((x) => (/[",\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x))).join(',')).join('\r\n') + '\r\n';
}

/* Build 56: a sub-total of some holdings (Equity, Mutual Funds or all): value of
 * those priced, gain on those with a cost, and XIRR when every one has its dated
 * money in and out. Holdings without a price or cost are counted, not guessed. */
export function subtotal(rows, { now = new Date() } = {}) {
  const today = new Date(now).toISOString().slice(0, 10);
  const open = arr(rows).filter((r) => r && r.open);
  const priced = open.filter((r) => isNum(r.value));
  const costed = priced.filter((r) => isNum(r.invested));
  const value = r2(priced.reduce((s, r) => s + r.value, 0));
  const invested = r2(costed.reduce((s, r) => s + r.invested, 0));
  const unrealised = costed.length ? r2(costed.reduce((s, r) => s + r.value, 0) - invested) : null;
  const all = open.length && priced.length === open.length && open.every((r) => Array.isArray(r.baseFlows));
  return { count: open.length, value, invested, unrealised, unrealisedPct: unrealised != null && invested > 0 ? r2(unrealised / invested * 100) : null,
    unpriced: open.length - priced.length, uncosted: priced.length - costed.length,
    xirrPct: all ? xirr(open.flatMap((r) => r.baseFlows).concat([{ date: today, amount: value }])) : null };
}
