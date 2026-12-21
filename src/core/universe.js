/* Builds 58–59 (doc 67, items 3–5): every listed company as one row of
 * figures, scored and screened by the app itself, without the AI.
 *
 * The rows come from the published statements the daily job reads (Screener
 * pages: twelve years, thirteen quarters, the price and ratios, shareholding,
 * working-capital days, sector). They are a cross-check source, not a filing:
 * the research and the filings still win wherever they exist.
 *
 *   metricsOf(file)       one company's file -> one row
 *   scoreUniverse(rows)   adds quality, valuation, momentum and overall, 0-100,
 *                         as percentiles among the companies (lenders apart)
 *   redFlags(row)         warning signs read from the figures
 *   parseQuery / runQuery the screener: "ROE > 15 AND P/E < 20 AND Debt to equity < 0.5"
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const r1 = (v) => (isNum(v) ? Math.round(v * 10) / 10 : null);
const r2 = (v) => (isNum(v) ? Math.round(v * 100) / 100 : null);
const cagr = (a, b, years) => (isNum(a) && isNum(b) && a > 0 && b > 0 && years > 0 ? (Math.pow(a / b, 1 / years) - 1) * 100 : null);
const pct = (a, b) => (isNum(a) && isNum(b) && b !== 0 ? (a / Math.abs(b) - 1) * 100 : null);
const fyNum = (p) => { const m = /^FY(\d{2})$/.exec(String(p || '')); return m ? Number(m[1]) : null; };
const qNum = (p) => { const m = /^Q([1-4])FY(\d{2})$/.exec(String(p || '')); return m ? Number(m[2]) * 4 + Number(m[1]) : null; };

/* ---------- one company ---------- */
export function metricsOf(file) {
  const sc = file && file.sources && file.sources.screener;
  if (!sc) return null;
  const A = (sc.annual || []).filter((r) => fyNum(r.period) != null).sort((a, b) => fyNum(b.period) - fyNum(a.period));
  const Q = (sc.quarterly || []).filter((r) => qNum(r.period) != null).sort((a, b) => qNum(b.period) - qNum(a.period));
  const top = sc.top || {}, sh = sc.shareholding || [], eff = sc.efficiency || [], cl = sc.classification || {};
  const lender = !!sc.lender;
  const a0 = A[0] || {}, at = (n) => A.find((r) => fyNum(r.period) === fyNum(a0.period) - n) || null;
  const a1 = at(1), a3 = at(3), a5 = at(5);
  const q0 = Q[0] || null, q4 = q0 ? Q.find((r) => qNum(r.period) === qNum(q0.period) - 4) : null;
  const eq0 = a0.shareholdersEquity ?? (isNum(a0.shareCapital) && isNum(a0.reserves) ? a0.shareCapital + a0.reserves : null);
  const last3 = A.slice(0, 3);
  const sumCfo = last3.every((r) => isNum(r.cashFromOperations)) ? last3.reduce((s, r) => s + r.cashFromOperations, 0) : null;
  const sumPat = last3.every((r) => isNum(r.netProfit)) ? last3.reduce((s, r) => s + r.netProfit, 0) : null;
  const ebit = isNum(a0.profitBeforeTax) && isNum(a0.interestExpense) ? a0.profitBeforeTax + a0.interestExpense : null;
  const shNow = sh[0] || {}, shYear = sh[4] || sh[sh.length - 1] || {};
  const e0 = eff[0] || {}, e3 = eff[3] || null;
  const price = top.price ?? null;
  const row = {
    s: file.symbol, n: file.name || sc.name || file.symbol,
    sec: cl.sector || null, ind: cl.industry || cl.industryGroup || null,
    lender,
    px: price, mc: top.marketCapCr ?? null, pe: top.pe ?? null,
    pb: isNum(price) && isNum(top.bookValue) && top.bookValue > 0 ? r2(price / top.bookValue) : null,
    dy: top.divYieldPct ?? null, roe: top.roePct ?? (isNum(a0.netProfit) && isNum(eq0) && eq0 > 0 ? r1(a0.netProfit / eq0 * 100) : null),
    roce: top.rocePct ?? (e0.rocePct ?? null),
    h52: top.high52 ?? null, l52: top.low52 ?? null,
    offHigh: isNum(price) && isNum(top.high52) && top.high52 > 0 ? r1((1 - price / top.high52) * 100) : null,
    sg1: r1(pct(a0.revenue, a1 && a1.revenue)), pg1: r1(pct(a0.netProfit, a1 && a1.netProfit)),
    sg3: r1(cagr(a0.revenue, a3 && a3.revenue, 3)), pg3: r1(cagr(a0.netProfit, a3 && a3.netProfit, 3)),
    sg5: r1(cagr(a0.revenue, a5 && a5.revenue, 5)), pg5: r1(cagr(a0.netProfit, a5 && a5.netProfit, 5)),
    opm: lender ? null : (isNum(a0.ebitda) && isNum(a0.revenue) && a0.revenue > 0 ? r1(a0.ebitda / a0.revenue * 100) : null),
    npm: isNum(a0.netProfit) && isNum(a0.revenue) && a0.revenue > 0 ? r1(a0.netProfit / a0.revenue * 100) : null,
    de: lender ? null : (isNum(a0.totalDebt) && isNum(eq0) && eq0 > 0 ? r2(a0.totalDebt / eq0) : null),
    ic: lender ? null : (isNum(ebit) && isNum(a0.interestExpense) && a0.interestExpense > 0 ? r1(ebit / a0.interestExpense) : null),
    cfoPat: lender ? null : (isNum(sumCfo) && isNum(sumPat) && sumPat > 0 ? r2(sumCfo / sumPat) : null),
    qsg: q0 && q4 ? r1(pct(q0.revenue, q4.revenue)) : null, qpg: q0 && q4 ? r1(pct(q0.netProfit, q4.netProfit)) : null,
    qp: q0 ? q0.period : null,
    prom: shNow.promoters ?? null, promChg: isNum(shNow.promoters) && isNum(shYear.promoters) ? r2(shNow.promoters - shYear.promoters) : null,
    fii: shNow.fii ?? null, fiiChg: isNum(shNow.fii) && isNum(shYear.fii) ? r2(shNow.fii - shYear.fii) : null,
    dii: shNow.dii ?? null, holders: shNow.shareholders ?? null,
    dd: e0.debtorDays ?? null, ddChg: isNum(e0.debtorDays) && e3 && isNum(e3.debtorDays) ? e0.debtorDays - e3.debtorDays : null,
    ccc: e0.ccc ?? null,
    eps: a0.epsDiluted ?? null, fy: a0.period || null,
    loss: isNum(a0.netProfit) ? a0.netProfit < 0 : null,
    nw: isNum(eq0) ? r1(eq0) : null,
    up: file.updatedAt || null,
  };
  return row;
}

/* ---------- scores ---------- */
/* Each measure as a percentile among the companies that have it (100 = best).
 * A part needs at least two of its measures; the overall needs two parts.
 * Lenders are scored among lenders: debt, margins and cash conversion mean
 * something else for a bank. */
export const PARTS = {
  quality:   [['roe', +1], ['roce', +1], ['opm', +1], ['cfoPat', +1], ['de', -1], ['ic', +1], ['pg5', +1]],
  valuation: [['pe', -1, (v) => v > 0], ['pb', -1, (v) => v > 0], ['dy', +1], ['peg', -1, (v) => v > 0]],
  momentum:  [['pos52', +1], ['qpg', +1], ['qsg', +1], ['promChg', +1], ['fiiChg', +1], ['pg1', +1]],
};
export const PART_WEIGHTS = { quality: 0.4, valuation: 0.3, momentum: 0.3 };

function percentiles(rows, key, sign, ok) {
  const vals = rows.map((r) => r[key]).filter((v) => isNum(v) && (!ok || ok(v))).sort((a, b) => a - b);
  const out = new Map();
  if (vals.length < 5) return out;
  for (const r of rows) {
    const v = r[key]; if (!isNum(v) || (ok && !ok(v))) continue;
    /* share of companies the value beats; ties count half */
    let lo = 0, hi = vals.length; while (lo < hi) { const m = (lo + hi) >> 1; if (vals[m] < v) lo = m + 1; else hi = m; }
    let eq = lo; while (eq < vals.length && vals[eq] === v) eq++;
    const p = (lo + (eq - lo) / 2) / vals.length * 100;
    out.set(r, sign > 0 ? p : 100 - p);
  }
  return out;
}

export function scoreUniverse(rows) {
  const R = (rows || []).filter(Boolean).map((r) => ({ ...r,
    pos52: isNum(r.px) && isNum(r.h52) && isNum(r.l52) && r.h52 > r.l52 ? r1((r.px - r.l52) / (r.h52 - r.l52) * 100) : null,
    peg: isNum(r.pe) && r.pe > 0 && isNum(r.pg3) && r.pg3 > 0 ? r2(r.pe / r.pg3) : null }));
  for (const group of [R.filter((r) => !r.lender), R.filter((r) => r.lender)]) {
    const cache = {};
    for (const [part, ms] of Object.entries(PARTS)) for (const [k, sg, ok] of ms) cache[part + k] = percentiles(group, k, sg, ok);
    for (const r of group) {
      let tot = 0, wsum = 0;
      for (const [part, ms] of Object.entries(PARTS)) {
        const ps = ms.map(([k]) => cache[part + k].get(r)).filter(isNum);
        r[part] = ps.length >= 2 ? Math.round(ps.reduce((s, x) => s + x, 0) / ps.length) : null;
        if (isNum(r[part])) { tot += r[part] * PART_WEIGHTS[part]; wsum += PART_WEIGHTS[part]; }
      }
      r.score = wsum >= 0.6 ? Math.round(tot / wsum) : null;
      r.flags = redFlags(r).map((f) => f.code);
    }
  }
  return R;
}

/* ---------- red flags ---------- */
export const FLAG_TEXT = {
  promoterDown: 'Promoters sold: their holding fell by more than 3 points in a year',
  highDebt: 'Debt more than twice the net worth',
  lowCover: 'Operating profit covers interest less than 1.5 times',
  weakCash: 'Cash from operations under half of the profit over three years',
  slowCollect: 'Customers paying more slowly: debtor days up by more than 30 in three years',
  negWorth: 'Net worth below zero',
  loss: 'A loss in the latest year',
  shrinking: 'Sales falling for three years',
  fiiExit: 'Foreign investors cut their holding by more than 5 points in a year',
  stale: 'Figures more than 10 days old',
};
export function redFlags(r, { now = Date.now() } = {}) {
  const out = [], add = (code) => out.push({ code, text: FLAG_TEXT[code] });
  if (!r) return out;
  if (isNum(r.promChg) && r.promChg < -3) add('promoterDown');
  if (!r.lender && isNum(r.de) && r.de > 2) add('highDebt');
  if (!r.lender && isNum(r.ic) && r.ic < 1.5) add('lowCover');
  if (!r.lender && isNum(r.cfoPat) && r.cfoPat < 0.5) add('weakCash');
  if (isNum(r.ddChg) && r.ddChg > 30) add('slowCollect');
  if (isNum(r.nw) && r.nw < 0) add('negWorth');
  if (r.loss === true) add('loss');
  if (isNum(r.sg3) && r.sg3 < 0) add('shrinking');
  if (isNum(r.fiiChg) && r.fiiChg < -5) add('fiiExit');
  if (r.up && now - Date.parse(r.up) > 10 * 864e5) add('stale');
  return out;
}

/* ---------- the screener ---------- */
/* Names as Tejas would write them; several spellings each. */
export const FIELDS = [
  ['mc', 'Market cap (₹ Cr)', ['market capitalization', 'market capitalisation', 'market cap', 'mcap', 'mc']],
  ['px', 'Price (₹)', ['current price', 'price', 'cmp']],
  ['pe', 'P/E', ['price to earning', 'price to earnings', 'p/e', 'pe']],
  ['pb', 'P/B', ['price to book value', 'price to book', 'p/b', 'pb']],
  ['peg', 'PEG (P/E ÷ 3-year profit growth)', ['peg ratio', 'peg']],
  ['dy', 'Dividend yield %', ['dividend yield', 'dy']],
  ['roe', 'ROE %', ['return on equity', 'roe']],
  ['roce', 'ROCE %', ['return on capital employed', 'roce']],
  ['opm', 'Operating margin %', ['operating profit margin', 'operating margin', 'opm']],
  ['npm', 'Net margin %', ['net profit margin', 'net margin', 'npm']],
  ['sg1', 'Sales growth, 1 year %', ['sales growth 1 year', 'sales growth 1y', 'sales growth', 'revenue growth']],
  ['sg3', 'Sales growth, 3 years % a year', ['sales growth 3 years', 'sales growth 3y', 'sales cagr 3y']],
  ['sg5', 'Sales growth, 5 years % a year', ['sales growth 5 years', 'sales growth 5y', 'sales cagr 5y']],
  ['pg1', 'Profit growth, 1 year %', ['profit growth 1 year', 'profit growth 1y', 'profit growth']],
  ['pg3', 'Profit growth, 3 years % a year', ['profit growth 3 years', 'profit growth 3y', 'profit cagr 3y']],
  ['pg5', 'Profit growth, 5 years % a year', ['profit growth 5 years', 'profit growth 5y', 'profit cagr 5y']],
  ['qsg', 'Quarter sales growth, year on year %', ['quarter sales growth', 'qoq sales', 'yoy quarterly sales growth', 'qsg']],
  ['qpg', 'Quarter profit growth, year on year %', ['quarter profit growth', 'yoy quarterly profit growth', 'qpg']],
  ['de', 'Debt to equity', ['debt to equity', 'debt/equity', 'd/e', 'de']],
  ['ic', 'Interest coverage', ['interest coverage', 'ic']],
  ['cfoPat', 'Cash from operations ÷ profit, 3 years', ['cash conversion', 'cfo to pat', 'cfo/pat', 'cfopat']],
  ['prom', 'Promoter holding %', ['promoter holding', 'promoters', 'promoter']],
  ['promChg', 'Change in promoter holding, 1 year (points)', ['change in promoter holding', 'promoter change', 'promchg']],
  ['fii', 'FII holding %', ['fii holding', 'fii']],
  ['fiiChg', 'Change in FII holding, 1 year (points)', ['change in fii holding', 'fii change', 'fiichg']],
  ['dii', 'DII holding %', ['dii holding', 'dii']],
  ['dd', 'Debtor days', ['debtor days', 'dd']],
  ['offHigh', '% below the 52-week high', ['down from 52 week high', 'below high', 'from high', 'offhigh']],
  ['pos52', 'Place in the 52-week range %', ['52 week position', 'pos52']],
  ['quality', 'Quality score', ['quality score', 'quality']],
  ['valuation', 'Valuation score', ['valuation score', 'value score', 'valuation']],
  ['momentum', 'Momentum score', ['momentum score', 'momentum']],
  ['score', 'Overall score', ['overall score', 'score']],
  ['sec', 'Sector', ['sector']],
  ['ind', 'Industry', ['industry']],
  ['flagCount', 'Red flags', ['red flags', 'flags']],
];
const ALIASES = FIELDS.flatMap(([k, , al]) => al.map((a) => [a, k])).sort((a, b) => b[0].length - a[0].length);
export const FIELD_LABEL = Object.fromEntries(FIELDS.map(([k, l]) => [k, l]));

/* Tokens: ( ) AND OR NOT, a field (longest alias first), an operator, a number or a quoted text. */
function tokenize(q) {
  const s = String(q || ''), out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')') { out.push({ t: c }); i++; continue; }
    const op = /^(>=|<=|!=|<>|=|>|<)/.exec(s.slice(i)); if (op) { out.push({ t: 'op', v: op[1] === '<>' ? '!=' : op[1] }); i += op[1].length; continue; }
    const qm = /^(["'])(.*?)\1/.exec(s.slice(i)); if (qm) { out.push({ t: 'str', v: qm[2] }); i += qm[0].length; continue; }
    const nm = /^-?\d+(\.\d+)?(\s*%)?/.exec(s.slice(i)); if (nm && !/[a-z]/i.test(s[i + nm[0].length] || '')) { out.push({ t: 'num', v: Number(nm[0].replace(/[%\s]/g, '')) }); i += nm[0].length; continue; }
    const kw = /^(and|or|not|&&|\|\|)\b/i.exec(s.slice(i)) || /^(&&|\|\|)/.exec(s.slice(i));
    if (kw) { const k = kw[1].toLowerCase(); out.push({ t: k === '&&' ? 'and' : k === '||' ? 'or' : k }); i += kw[1].length; continue; }
    const rest = s.slice(i).toLowerCase();
    const al = ALIASES.find(([a]) => rest.startsWith(a) && !/[a-z0-9]/i.test(rest[a.length] || ''));
    if (al) { out.push({ t: 'field', v: al[1] }); i += al[0].length; continue; }
    /* a bare word after = is a text value (Sector = Banks) */
    const w = /^[A-Za-z][\w &.-]*/.exec(s.slice(i)); const prev = out[out.length - 1];
    if (w && prev && prev.t === 'op') { const word = w[0].replace(/\s+(and|or)\s*$/i, '').replace(/\s+(and|or)\s.*$/i, '').trim(); out.push({ t: 'str', v: word }); i += word.length; continue; }
    throw new Error('Not understood near "' + s.slice(i, i + 20) + '"');
  }
  return out;
}

export function parseQuery(q) {
  const T = tokenize(q); let p = 0;
  const peek = () => T[p], take = (t) => (T[p] && T[p].t === t ? T[p++] : null);
  function expr() { let a = term(); while (take('or')) a = { or: [a, term()] }; return a; }
  function term() { let a = factor(); while (true) { if (take('and')) { a = { and: [a, factor()] }; continue; }
    const n = peek(); if (n && (n.t === 'field' || n.t === 'not' || n.t === '(')) { a = { and: [a, factor()] }; continue; } return a; } }
  function factor() {
    if (take('not')) return { not: factor() };
    if (take('(')) { const e = expr(); if (!take(')')) throw new Error('A bracket is not closed.'); return e; }
    const f = take('field'); if (!f) throw new Error('Expected a measure, such as ROE or P/E' + (peek() ? ', near "' + (peek().v ?? peek().t) + '"' : '') + '.');
    const op = take('op'); if (!op) throw new Error('Expected >, <, >=, <= or = after ' + FIELD_LABEL[f.v] + '.');
    const v = take('num') || take('str') || take('field'); if (!v) throw new Error('Expected a number after ' + FIELD_LABEL[f.v] + ' ' + op.v + '.');
    return { f: f.v, op: op.v, v: v.t === 'field' ? { field: v.v } : v.v };
  }
  if (!T.length) throw new Error('Write a condition, such as ROE > 15 AND P/E < 20.');
  const e = expr(); if (p < T.length) throw new Error('Not understood near "' + (T[p].v ?? T[p].t) + '".');
  return e;
}

function test(node, r) {
  if (node.and) return test(node.and[0], r) && test(node.and[1], r);
  if (node.or) return test(node.or[0], r) || test(node.or[1], r);
  if (node.not) return !test(node.not, r);
  const a = node.f === 'flagCount' ? (r.flags || []).length : r[node.f];
  const b = node.v && typeof node.v === 'object' ? r[node.v.field] : node.v;
  if (typeof b === 'string') {
    const A = String(a || '').toLowerCase(), B = b.toLowerCase();
    if (node.op === '=') return A === B || A.includes(B);
    if (node.op === '!=') return !(A === B || A.includes(B));
    return false;
  }
  if (!isNum(a) || !isNum(b)) return false;
  switch (node.op) { case '>': return a > b; case '<': return a < b; case '>=': return a >= b; case '<=': return a <= b; case '=': return a === b; case '!=': return a !== b; }
  return false;
}
/* The fields a query uses, to show them as columns. */
export function queryFields(node, out = []) {
  if (!node) return out;
  if (node.and || node.or) { queryFields((node.and || node.or)[0], out); queryFields((node.and || node.or)[1], out); return out; }
  if (node.not) return queryFields(node.not, out);
  if (!out.includes(node.f)) out.push(node.f);
  if (node.v && typeof node.v === 'object' && !out.includes(node.v.field)) out.push(node.v.field);
  return out;
}
export function runQuery(rows, q, { sort = 'score', limit = 500 } = {}) {
  const node = typeof q === 'string' ? parseQuery(q) : q;
  const hits = (rows || []).filter((r) => test(node, r));
  hits.sort((a, b) => (isNum(b[sort]) ? b[sort] : -1e18) - (isNum(a[sort]) ? a[sort] : -1e18));
  return { rows: hits.slice(0, limit), total: hits.length, fields: queryFields(node) };
}

/* Ready-made screens, to start from. */
export const SAMPLE_SCREENS = [
  ['Quality at a fair price', 'ROE > 15 AND ROCE > 15 AND Debt to equity < 0.5 AND P/E < 30 AND Market cap > 1000'],
  ['Steady compounders', 'Sales growth 5y > 12 AND Profit growth 5y > 15 AND ROE > 15 AND Cash conversion > 0.8'],
  ['Turnarounds this quarter', 'Quarter profit growth > 50 AND Quarter sales growth > 15 AND Market cap > 500'],
  ['Cheap on book', 'P/B < 1.5 AND ROE > 12 AND Dividend yield > 2'],
  ['Promoters buying', 'Change in promoter holding > 1 AND Profit growth > 0'],
  ['Near the 52-week high', 'Down from 52 week high < 5 AND Momentum > 70'],
];

/* The compact file the job writes and the app reads. */
export function universeFile(files, { now = new Date() } = {}) {
  const rows = scoreUniverse(files.map(metricsOf).filter(Boolean));
  return { asOf: new Date(now).toISOString(), count: rows.length, rows };
}
