/* Mutual Fund Research (build 53): the scheme-type screen and the fund-house
 * comparison, from AMFI NAVs.
 *
 * The weekly job (tools/funds.mjs) reads AMFI's NAVAll.txt for every open-ended
 * scheme and its SEBI category, fetches about five years of each scheme's NAVs
 * from mfapi.in, and keeps only what this module computes: returns over 6
 * months, 1, 3 and 5 years; risk and risk-adjusted return; rolling-return
 * consistency; falls; beta, alpha and capture against the scheme type's own
 * average; and monthly NAVs for the charts. The app ranks the scheme types,
 * picks the Top 5 and compares each type's funds across fund houses, Direct and
 * Regular side by side. What NAVs cannot tell (fund size, expense ratio, the
 * manager, the portfolio, the outlook) comes from the research tool's reply.
 *
 * Every figure here is computed from published NAVs; none is a forecast.
 */

export const RF = 6.5;            // % a year: the risk-free rate used for Sharpe and Sortino (about the 91-day T-bill)
export const DAY = 864e5;
export const PERIODS = [['r6m', '6 Months', 6], ['r1y', '1 Year', 12], ['r3y', '3 Years', 36], ['r5y', '5 Years', 60]];
export const GROUPS = [['equity', 'Equity'], ['hybrid', 'Hybrid'], ['index', 'Index Funds & ETFs'], ['debt', 'Debt']];

/* ---------------- AMFI's NAVAll.txt ---------------- */

/* AMFI's headings, old and new (SEBI's re-naming of categories is under way,
   so most types appear under both), mapped to one scheme type each. Order
   matters: the first match wins. [pattern on "kind - sub", name, group] */
export const TYPE_MAP = [
  // Equity
  [/equity.*\blarge\s*&\s*mid\s*cap/i, 'Large & Mid Cap', 'equity'],
  [/equity.*\blarge\s*cap/i, 'Large Cap', 'equity'],
  [/equity.*\bmid\s*cap/i, 'Mid Cap', 'equity'],
  [/equity.*\bsmall\s*cap/i, 'Small Cap', 'equity'],
  [/equity.*\bmulti\s*cap/i, 'Multi Cap', 'equity'],
  [/equity.*\bflexi\s*cap/i, 'Flexi Cap', 'equity'],
  [/equity.*\bfocused/i, 'Focused', 'equity'],
  [/equity.*\bvalue\b/i, 'Value', 'equity'],
  [/equity.*\bcontra\b/i, 'Contra', 'equity'],
  [/equity.*\bdividend yield/i, 'Dividend Yield', 'equity'],
  [/equity.*\belss\b|^elss$/i, 'ELSS (Tax Saver)', 'equity'],
  [/equity.*\b(sectoral|thematic)/i, 'Sectoral / Thematic', 'equity'],
  [/fof overseas|fund of funds investing overseas|etfs investing overseas/i, 'International (Overseas FoF & ETFs)', 'equity'],
  // Hybrid
  [/hybrid.*\baggressive hybrid/i, 'Aggressive Hybrid', 'hybrid'],
  [/hybrid.*\bconservative hybrid/i, 'Conservative Hybrid', 'hybrid'],
  [/hybrid.*\bbalanced hybrid/i, 'Balanced Hybrid', 'hybrid'],
  [/hybrid.*(balanced advantage|dynamic asset allocation)/i, 'Balanced Advantage / Dynamic Asset Allocation', 'hybrid'],
  [/hybrid.*\bequity savings/i, 'Equity Savings', 'hybrid'],
  [/hybrid.*\bmulti asset/i, 'Multi Asset Allocation', 'hybrid'],
  [/hybrid.*\barbitrage/i, 'Arbitrage', 'hybrid'],
  [/retirement/i, 'Retirement (Solution Oriented)', 'hybrid'],
  [/children/i, 'Children’s (Solution Oriented)', 'hybrid'],
  [/life cycle/i, 'Life Cycle', 'hybrid'],
  // Debt
  [/debt.*\bovernight/i, 'Overnight', 'debt'],
  [/debt.*\bliquid/i, 'Liquid', 'debt'],
  [/debt.*\bmoney market/i, 'Money Market', 'debt'],
  [/debt.*\bultra short to short term/i, 'Low Duration', 'debt'],
  [/debt.*\bultra short/i, 'Ultra Short Duration', 'debt'],
  [/debt.*\blow duration/i, 'Low Duration', 'debt'],
  [/debt.*\bmedium to long/i, 'Medium to Long Duration', 'debt'],
  [/debt.*\bshort (duration|term)/i, 'Short Duration', 'debt'],
  [/debt.*\bmedium (duration|term)/i, 'Medium Duration', 'debt'],
  [/debt.*\blong (duration|term)/i, 'Long Duration', 'debt'],
  [/debt.*\bdynamic (bond|term)/i, 'Dynamic Bond', 'debt'],
  [/debt.*\bcorporate bond/i, 'Corporate Bond', 'debt'],
  [/debt.*\bcredit risk/i, 'Credit Risk', 'debt'],
  [/debt.*\bbanking and psu/i, 'Banking & PSU', 'debt'],
  [/debt.*constant maturity/i, 'Gilt with 10-Year Constant Maturity', 'debt'],
  [/debt.*\bgilt|^gilt$/i, 'Gilt', 'debt'],
  [/debt.*\b(floater|floating)/i, 'Floater', 'debt'],
  // Index funds and ETFs (the old combined headings are sorted by the fund's name)
  [/^index funds?\s*-\s*equity/i, 'Index Funds · Equity', 'index'],
  [/^index funds?\s*-\s*debt/i, 'Index Funds · Debt & Target Maturity', 'index'],
  [/^index funds?\s*-\s*hybrid/i, null, null],
  [/^other scheme\s*-\s*index funds/i, '*index', 'index'],
  [/\(?etfs?\)?\s*-\s*equity etf/i, 'ETFs · Equity', 'index'],
  [/\(?etfs?\)?\s*-\s*debt etf/i, 'ETFs · Debt', 'index'],
  [/(gold|silver) etf/i, 'ETFs · Gold & Silver', 'index'],
  [/other\s+etfs?|exchange traded funds.*other etf/i, '*etf', 'index'],
];
const DEBT_NAME = /\b(sdl|gilt|g-?sec|bond|crisil|ibx|psu|debt|liquid|t-?bill|treasury|money market|target maturity|aaa|bharat bond|corporate|overnight|1d rate|tri-?party)\b/i;
/* The scheme type of a scheme: its heading, and for the old combined index and ETF headings, its name. */
export function typeOf(cat, schemeName) {
  if (!cat || cat.name == null || cat.name[0] !== '*') return cat;
  const n = String(schemeName || '');
  const name = cat.name === '*index' ? (DEBT_NAME.test(n) ? 'Index Funds · Debt & Target Maturity' : 'Index Funds · Equity')
    : (/gold|silver/i.test(n) ? 'ETFs · Gold & Silver' : DEBT_NAME.test(n) ? 'ETFs · Debt' : 'ETFs · Equity');
  return { ...cat, name, key: slug(name) };
}
/* "Open Ended Schemes(Equity Scheme - Small Cap Fund)" -> category. */
export function categoryOf(head) {
  const m = /^\s*(Open Ended|Close Ended|Interval Fund)\s+Schemes?\s*\(\s*(.+?)\s*\)\s*$/i.exec(head || '');
  if (!m) return null;
  const open = /^open/i.test(m[1]);
  const full = m[2].replace(/\s+/g, ' ').trim();
  const hit = TYPE_MAP.find(([rx]) => rx.test(full));
  if (!hit || !hit[1]) return { open, amfi: full, group: null, name: full, key: slug(full) };
  return { open, amfi: full, group: hit[2], name: hit[1], key: hit[1][0] === '*' ? hit[1] : slug(hit[1]) };
}
export const slug = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* The plan and option a scheme name states. */
export function planOf(name) { return /\bdirect\b/i.test(name) ? 'direct' : 'regular'; }
export function isGrowth(name, group) {
  const n = String(name || '');
  if (/segregated|idcw|dividend|bonus|payout|re-?invest|\bweekly\b|\bdaily\b|\bmonthly\b|\bquarterly\b|\bannual\b|half[- ]?yearly|fortnightly/i.test(n)) return false;
  if (group === 'index' && /\bETF\b|exchange traded/i.test(n)) return true;
  return /growth/i.test(n) || /\bG\b$/.test(n);
}
/* Direct and Regular of the same scheme share this key. */
export function pairKey(name) {
  return String(name || '').toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(direct|regular|plan|option|growth|gr|fund|scheme)\b/g, ' ')
    .replace(/[^a-z0-9&]+/g, ' ').replace(/\s+/g, ' ').trim();
}
export function amcShort(amc) {
  return String(amc || '').replace(/\s*Mutual Fund\s*$/i, '').replace(/\s+Asset Management.*$/i, '').trim();
}

/* AMFI's layout since 2026: Code;ISIN;ISIN;Scheme Name;Plan;Option;NAV;Date.
   Earlier: Code;ISIN;ISIN;Scheme Name;NAV;Date, with plan and option in the
   name. The header line says which. */
export function parseNavAll(text) {
  const out = []; let cat = null, amc = '', cols = { name: 3, plan: -1, option: -1, nav: 4, date: 5 };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    if (/^Scheme Code;/i.test(line)) {
      const h = line.split(';').map((x) => x.trim().toLowerCase());
      const at = (rx) => h.findIndex((x) => rx.test(x));
      cols = { name: at(/^scheme name/), plan: at(/^plan$/), option: at(/^option$/), nav: at(/net asset value/), date: at(/^date$/) };
      continue;
    }
    if (!line.includes(';')) {
      const c = categoryOf(line);
      if (c) { cat = c; amc = ''; } else amc = line;
      continue;
    }
    const f = line.split(';');
    if (f.length < 6 || !cat) continue;
    const nav = parseFloat(f[cols.nav]), name = (f[cols.name] || '').trim();
    const plan = cols.plan >= 0 ? (f[cols.plan] || '').trim() : '', option = cols.option >= 0 ? (f[cols.option] || '').trim() : '';
    const ty = typeOf(cat, name);
    out.push({ code: f[0].trim(), isin: (f[1] || '').trim(), name: [name, plan, option].filter(Boolean).join(' - '), base: name, planText: plan, option,
      nav: isFinite(nav) ? nav : null, date: (f[cols.date] || '').trim(),
      amc: amc, house: amcShort(amc), cat: ty.key, catName: ty.name, group: ty.group, open: ty.open, amfi: ty.amfi });
  }
  return out;
}
/* The schemes the study covers: open-ended, growth option, in a group. */
export function studySchemes(rows) {
  return rows.filter((r) => r.open && r.group && (r.option ? isGrowth(r.option, r.group) || (r.group === 'index' && !r.option.trim()) : isGrowth(r.name, r.group)))
    .map((r) => ({ ...r, plan: r.planText ? planOf(r.planText) : (r.group === 'index' && /\bETF\b|exchange traded/i.test(r.name) && !/regular/i.test(r.name) ? 'direct' : planOf(r.name)), pair: pairKey(r.base || r.name) }));
}
/* One scheme listed under two codes in the same plan (a lock-in or segregated
   variant): keep the one with the longest history. */
export function dedupe(list) {
  const by = new Map();
  for (const s of list) { const k = s.house + '|' + s.pair + '|' + s.plan; const o = by.get(k);
    if (!o || (s.m && (!o.m || s.m.first < o.m.first))) by.set(k, s); }
  return [...by.values()];
}
export function categoriesOf(rows) {
  const m = new Map();
  for (const r of rows) if (r.group && r.open) {
    if (!m.has(r.cat)) m.set(r.cat, { key: r.cat, name: r.catName, group: r.group, amfi: r.amfi, headings: [] });
    const h = m.get(r.cat).headings; if (!h.includes(r.amfi)) h.push(r.amfi);
  }
  return [...m.values()];
}

/* ---------------- one scheme's NAVs ---------------- */

/* mfapi.in data [{date:'dd-mm-yyyy', nav:'123.45'}] (newest first) -> [[t, nav]] oldest first. */
export function seriesOf(data) {
  const s = [];
  for (const d of data || []) {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(d.date || ''); const v = parseFloat(d.nav);
    if (m && isFinite(v) && v > 0) s.push([Date.UTC(+m[3], +m[2] - 1, +m[1]), v]);
  }
  s.sort((a, b) => a[0] - b[0]);
  const u = []; for (const p of s) { if (u.length && u[u.length - 1][0] === p[0]) u[u.length - 1] = p; else u.push(p); }
  return u;
}
export function monthsBack(t, m) { const d = new Date(t); const y = d.getUTCFullYear(), mo = d.getUTCMonth() - m, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(); return Date.UTC(y, mo, Math.min(day, last)); }
/* The NAV on t, or the last before it, if it is no more than 7 days older. */
export function navAt(s, t) {
  let lo = 0, hi = s.length - 1, k = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (s[mid][0] <= t) { k = mid; lo = mid + 1; } else hi = mid - 1; }
  if (k < 0 || t - s[k][0] > 7 * DAY) return null;
  return s[k][1];
}
const r2 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
/* Return over m months, in %: absolute up to a year, a year's rate (CAGR) beyond. */
export function periodReturn(s, m, end) {
  if (!s.length) return null;
  const t1 = end || s[s.length - 1][0], v1 = navAt(s, t1), v0 = navAt(s, monthsBack(t1, m));
  if (v0 == null || v1 == null) return null;
  const g = v1 / v0;
  return r2(m <= 12 ? (g - 1) * 100 : (Math.pow(g, 12 / m) - 1) * 100);
}
/* Weekly points (Fridays or the last NAV before), from `from` to the last NAV. */
export function weekly(s, from) {
  const out = []; if (!s.length) return out;
  const end = s[s.length - 1][0];
  for (let t = end; t >= from; t -= 7 * DAY) { const v = navAt(s, t); if (v != null) out.push([t, v]); }
  return out.reverse();
}
export function monthly(s, months) {
  const out = []; if (!s.length) return out;
  const end = s[s.length - 1][0];
  for (let m = months; m >= 0; m--) { const t = monthsBack(end, m); const v = navAt(s, t); out.push(v == null ? null : +v.toFixed(4)); }
  return out;
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const sd = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / (a.length - 1)); };
export function maxFall(s, from) {
  let peak = -Infinity, dd = 0;
  for (const [t, v] of s) { if (t < from) continue; if (v > peak) peak = v; dd = Math.min(dd, v / peak - 1); }
  return peak === -Infinity ? null : r2(dd * 100);
}
/* Rolling returns: every week, the return over `m` months ending then, for the last `span` months. */
export function rolling(s, m, span) {
  if (!s.length) return [];
  const end = s[s.length - 1][0], out = [];
  for (let t = monthsBack(end, span); t <= end; t += 7 * DAY) { const r = periodReturn(s, m, t); if (r != null) out.push(r); }
  return out;
}
export function rollStats(a, hurdle) {
  if (!a.length) return null;
  return { n: a.length, avg: r2(mean(a)), min: r2(Math.min(...a)), max: r2(Math.max(...a)),
    pos: r2(100 * a.filter((x) => x > 0).length / a.length), beatRf: hurdle == null ? null : r2(100 * a.filter((x) => x > hurdle).length / a.length) };
}

/* Everything the study keeps for one scheme. */
export function schemeMetrics(data, opts = {}) {
  const s = Array.isArray(data) && data.length && Array.isArray(data[0]) ? data : seriesOf(data);
  if (s.length < 20) return null;
  const end = s[s.length - 1][0], rf = opts.rf ?? RF;
  const m = { asOf: new Date(end).toISOString().slice(0, 10), first: new Date(s[0][0]).toISOString().slice(0, 10), nav: s[s.length - 1][1] };
  for (const [k, , mo] of PERIODS) m[k] = periodReturn(s, mo);
  m.r1m = periodReturn(s, 1); m.r3m = periodReturn(s, 3);
  /* Risk, falls and consistency need the full three years, so a young fund's
     short, often kinder, history is not set beside older funds' figures. */
  const has3 = s[0][0] <= monthsBack(end, 36) + 7 * DAY, has5 = s[0][0] <= monthsBack(end, 60) + 7 * DAY;
  const w3 = weekly(s, monthsBack(end, 36));
  const wr = []; for (let i = 1; i < w3.length; i++) wr.push(Math.log(w3[i][1] / w3[i - 1][1]));
  if (has3 && wr.length >= 52) {
    const v = sd(wr) * Math.sqrt(52) * 100, dn = wr.filter((x) => x < 0), dd = Math.sqrt(dn.reduce((x, y) => x + y * y, 0) / wr.length) * Math.sqrt(52) * 100;
    const ann = m.r3y != null ? m.r3y : (Math.exp(mean(wr) * 52) - 1) * 100;
    m.vol = r2(v); m.downDev = r2(dd);
    m.sharpe = v > 0 ? r2((ann - rf) / v) : null; m.sortino = dd > 0 ? r2((ann - rf) / dd) : null;
  }
  m.fall3y = has3 ? maxFall(s, monthsBack(end, 36)) : null; m.fall5y = has5 ? maxFall(s, monthsBack(end, 60)) : null;
  m.roll1y = has3 ? rollStats(rolling(s, 12, 36), rf) : null;
  m.roll3y = has5 ? rollStats(rolling(s, 36, 24), rf) : null;
  m.monthly = monthly(s, 60);
  m.weekly = w3.map((p) => +p[1].toFixed(4));   // kept only while the job works; see stripWorking
  m.weekEnd = end;
  return m;
}

/* ---------------- a scheme type: its own average, and each fund against it ---------------- */

/* The scheme type's average: the mean weekly return of its Direct schemes.
   Every weekly series ends on the same last NAV, so they are aligned on the
   most recent week; a young scheme counts from its first week. */
export function typeIndex(list) {
  const W = list.map((x) => x.m && x.m.weekly).filter((w) => w && w.length > 1);
  const n = Math.max(0, ...W.map((w) => w.length));
  if (n < 2) return null;
  const rets = [];
  for (let i = 1; i < n; i++) {
    const r = [];
    for (const w of W) { const off = n - w.length; if (i - 1 >= off) r.push(w[i - off] / w[i - off - 1] - 1); }
    rets.push(r.length ? mean(r) : 0);
  }
  return rets;
}
export function versusType(weeklyNav, idxAll, rf = RF) {
  if (!weeklyNav || !idxAll || weeklyNav.length < 53 || weeklyNav.length - 1 > idxAll.length) return null;
  const idx = idxAll.slice(idxAll.length - (weeklyNav.length - 1));
  const f = []; for (let i = 1; i < weeklyNav.length; i++) f.push(weeklyNav[i] / weeklyNav[i - 1] - 1);
  const mf = mean(f), mi = mean(idx);
  let cov = 0, vi = 0; for (let i = 0; i < f.length; i++) { cov += (f[i] - mf) * (idx[i] - mi); vi += (idx[i] - mi) * (idx[i] - mi); }
  const beta = vi > 0 ? cov / vi : null;
  const rfw = Math.pow(1 + rf / 100, 1 / 52) - 1;
  const alpha = beta == null ? null : ((mf - rfw) - beta * (mi - rfw)) * 52 * 100;
  const up = [], dn = []; for (let i = 0; i < f.length; i++) (idx[i] >= 0 ? up : dn).push(i);
  const cap = (ix) => { if (!ix.length) return null; const a = mean(ix.map((i) => f[i])), b = mean(ix.map((i) => idx[i])); return b ? 100 * a / b : null; };
  /* rolling 1-year windows (52 weeks) in which the fund beat the type's average */
  let win = 0, tot = 0;
  for (let i = 52; i <= f.length; i++) { let a = 1, b = 1; for (let k = i - 52; k < i; k++) { a *= 1 + f[k]; b *= 1 + idx[k]; } tot++; if (a > b) win++; }
  /* Build 63: R-squared (how closely the fund moves with its type: near 100 with a
     high fee marks a closet index fund), tracking error and the information ratio */
  let sf = 0, si = 0; for (let i = 0; i < f.length; i++) { sf += (f[i] - mf) * (f[i] - mf); }
  si = vi; const rsq = sf > 0 && si > 0 ? (cov * cov) / (sf * si) * 100 : null;
  const d = f.map((v, i) => v - idx[i]), md = mean(d), te = Math.sqrt(d.reduce((a, v) => a + (v - md) * (v - md), 0) / Math.max(1, d.length - 1)) * Math.sqrt(52) * 100;
  const ir = te > 0 ? (md * 52 * 100) / te : null;
  return { beta: r2(beta), alpha: r2(alpha), upCapture: r2(cap(up)), downCapture: r2(cap(dn)), beatType: tot ? r2(100 * win / tot) : null,
    rsq: r2(rsq), trackErr: r2(te), infoRatio: r2(ir) };
}
/* Build 63: measures worked out from what the study already holds.
   Treynor: the 3-year return above the risk-free rate per unit of beta.
   Calmar: the 3-year return a year over the depth of the worst fall. */
export function extraMetrics(m, rf = RF) {
  if (!m) return {};
  const b = m.vs && m.vs.beta, fall = m.fall3y;
  return { treynor: m.r3y != null && b ? r2((m.r3y - rf) / b) : null, calmar: m.r3y != null && fall ? r2(m.r3y / Math.abs(fall)) : null };
}
export function stripWorking(m) { if (m) { delete m.weekly; delete m.weekEnd; } return m; }

export function quantile(a, q) { const s = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); if (!s.length) return null;
  const p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return r2(s[lo] + (s[hi] - s[lo]) * (p - lo)); }
const med = (a) => quantile(a, 0.5);

/* The type's figures for one plan: medians, quartiles, best and worst, and its average's own returns. */
export function typeStats(schemes, plan) {
  const L = schemes.filter((x) => x.plan === plan && x.m);
  if (!L.length) return null;
  const pick = (f) => L.map(f).filter((x) => x != null);
  const st = { schemes: L.length, houses: new Set(L.map((x) => x.house)).size };
  for (const [k] of PERIODS) {
    const v = pick((x) => x.m[k]);
    st[k] = { n: v.length, median: med(v), q1: quantile(v, 0.75), q3: quantile(v, 0.25), best: v.length ? r2(Math.max(...v)) : null, worst: v.length ? r2(Math.min(...v)) : null };
  }
  st.vol = med(pick((x) => x.m.vol)); st.sharpe = med(pick((x) => x.m.sharpe)); st.sortino = med(pick((x) => x.m.sortino));
  st.fall3y = med(pick((x) => x.m.fall3y)); st.fall5y = med(pick((x) => x.m.fall5y));
  st.roll1yPos = med(pick((x) => x.m.roll1y && x.m.roll1y.pos)); st.roll1yMin = med(pick((x) => x.m.roll1y && x.m.roll1y.min));
  st.roll3yMin = med(pick((x) => x.m.roll3y && x.m.roll3y.min)); st.roll3yAvg = med(pick((x) => x.m.roll3y && x.m.roll3y.avg));
  st.spread3y = st.r3y.q1 != null && st.r3y.q3 != null ? r2(st.r3y.q1 - st.r3y.q3) : null;
  /* the type's own growth: the median monthly path, rebased to 10,000 */
  const paths = L.map((x) => x.m.monthly).filter((a) => a && a.length);
  if (paths.length) {
    const n = Math.max(...paths.map((a) => a.length)), g = [];
    for (let i = 0; i < n; i++) {
      const rel = paths.filter((a) => a[0] != null && a[i] != null).map((a) => a[i] / a[0]);
      g.push(rel.length ? +(10000 * med(rel)).toFixed(0) : null);
    }
    st.growth = g;
  }
  return st;
}
/* Direct and Regular paired: the yearly return the Regular plan gives up. */
export function planGap(schemes) {
  const by = new Map(); for (const x of schemes) { if (!x.m) continue; const k = x.house + '|' + x.pair; if (!by.has(k)) by.set(k, {}); by.get(k)[x.plan] = x; }
  const gaps = { r1y: [], r3y: [], r5y: [] }; let pairs = 0;
  for (const v of by.values()) if (v.direct && v.regular) { pairs++; for (const k of Object.keys(gaps)) if (v.direct.m[k] != null && v.regular.m[k] != null) gaps[k].push(v.direct.m[k] - v.regular.m[k]); }
  return { pairs, r1y: med(gaps.r1y), r3y: med(gaps.r3y), r5y: med(gaps.r5y) };
}

/* ---------------- ranking the scheme types (the Top 5) ---------------- */

/* Build 54 (Tejas, 13-12-2026): default weights 40, 15, 15, 15, 15. */
export const TYPE_PILLARS = [['returns', 'Returns', 40], ['riskAdj', 'Risk-Adjusted Return', 15], ['consistency', 'Consistency', 15], ['downside', 'Downside Protection', 15], ['outlook', 'Outlook', 15]];
export const RET_W = { r6m: 0.1, r1y: 0.2, r3y: 0.3, r5y: 0.4 };   // longer periods count more
/* Percentile of each value among the others (0 to 100); missing -> null. */
export function pct(vals, higherBetter = true) {
  const v = vals.map((x) => (x == null || !isFinite(x) ? null : x)), ok = v.filter((x) => x != null);
  return v.map((x) => { if (x == null || ok.length < 2) return x == null ? null : 50;
    const below = ok.filter((y) => (higherBetter ? y < x : y > x)).length, eq = ok.filter((y) => y === x).length - 1;
    return Math.round(100 * (below + eq / 2) / (ok.length - 1)); });
}
const wavg = (pairs) => { let s = 0, w = 0; for (const [v, k] of pairs) if (v != null) { s += v * k; w += k; } return w ? s / w : null; };
export function normWeights(w) {
  const base = Object.fromEntries(TYPE_PILLARS.map(([k, , d]) => [k, d]));
  const x = { ...base, ...(w || {}) }; const t = Object.values(x).reduce((a, b) => a + (+b || 0), 0) || 1;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, (+v || 0) * 100 / t]));
}
/* types: [{key, name, group, stats:{direct, regular}, outlook?}] -> ranked, with pillar scores 0-100.
   The screen uses the Direct plan's medians. A type needs 3-year figures to be ranked. */
/* Each type is scored against the other types of its own group: a money
   market fund's tiny swings would otherwise make it "better" than every
   equity type on risk, falls and consistency, which says nothing useful. */
export function scoreTypes(types, opts = {}) {
  if (opts.within !== false) {
    const groups = [...new Set(types.map((t) => t.group))];
    const all = groups.flatMap((g) => scoreTypes(types.filter((t) => t.group === g), { ...opts, within: false }));
    all.sort((a, b) => (b.eligible - a.eligible) || ((b.score ?? -1) - (a.score ?? -1)));
    all.forEach((r, i) => { r.rank = i + 1; });
    const by = {}; for (const r of all) (by[r.group] || (by[r.group] = [])).push(r);
    for (const g in by) by[g].forEach((r, i) => { r.groupRank = i + 1; });
    return all;
  }
  const W = normWeights(opts.weights), plan = opts.plan || 'direct';
  /* Build 64 (Tejas, 28-12-2026): opts.period ranks the types on that period's
     returns (6 M, 1 Y, 3 Y or 5 Y); the other pillars stay as they are. */
  const period = PERIODS.some(([k]) => k === opts.period) ? opts.period : null;
  const T = types.map((t) => ({ ...t, s: t.stats && t.stats[plan] })).filter((t) => t.s);
  const col = (f) => T.map((t) => { try { const v = f(t.s, t); return v == null || !isFinite(v) ? null : v; } catch (e) { return null; } });
  const P = {}; for (const [k] of PERIODS) P[k] = pct(col((s) => s[k].median));
  const sharpe = pct(col((s) => s.sharpe)), sortino = pct(col((s) => s.sortino));
  const pos = pct(col((s) => s.roll1yPos)), rmin = pct(col((s) => s.roll1yMin)), r3min = pct(col((s) => s.roll3yMin));
  const fall = pct(col((s) => s.fall3y)), vol = pct(col((s) => s.vol), false);
  const OUT = { positive: 85, neutral: 50, cautious: 20 };
  const rows = T.map((t, i) => {
    const ret = period ? P[period][i] : wavg(PERIODS.map(([k]) => [P[k][i] == null && k === 'r5y' && t.s.r3y && t.s.r3y.median != null ? 50 : P[k][i], RET_W[k]]));
    const p = {
      returns: ret == null ? null : Math.round(ret),
      riskAdj: wavg([[sharpe[i], 0.6], [sortino[i], 0.4]]),
      consistency: wavg([[pos[i], 0.4], [rmin[i], 0.3], [r3min[i], 0.3]]),
      downside: wavg([[fall[i], 0.6], [vol[i], 0.4]]),
      outlook: t.outlook && OUT[t.outlook.view] != null ? OUT[t.outlook.view] : 50,
    };
    if (period) for (const k of ['riskAdj', 'consistency', 'downside']) if (p[k] == null) p[k] = 50;
    for (const k in p) if (p[k] != null) p[k] = Math.round(p[k]);
    const has3y = t.s.r3y && t.s.r3y.median != null;
    const hasP = period ? !!(t.s[period] && t.s[period].median != null) : has3y;
    const score = hasP ? Math.round(wavg(TYPE_PILLARS.map(([k]) => [p[k], W[k]])) * 10) / 10 : null;
    const pl = { r6m: 'six months', r1y: 'a year', r3y: 'three years', r5y: 'five years' };
    return { key: t.key, name: t.name, group: t.group, pillars: p, score, period, eligible: hasP && t.s.schemes >= 3, why: !hasP ? 'Under ' + (period ? pl[period] : 'three years') + ' of NAVs' : t.s.schemes < 3 ? 'Fewer than three schemes' : '' };
  });
  rows.sort((a, b) => (b.eligible - a.eligible) || ((b.score ?? -1) - (a.score ?? -1)));
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}
export function topTypes(ranked, n = 5, groups) {
  return ranked.filter((r) => r.eligible && (!groups || !groups.length || groups.includes(r.group))).slice(0, n);
}

/* ---------------- comparing one type's funds across fund houses ---------------- */

export const FUND_PILLARS = [['returns', 'Returns', 35], ['riskAdj', 'Risk-Adjusted Return', 20], ['consistency', 'Consistency vs Type', 20], ['downside', 'Downside Protection', 15], ['cost', 'Cost', 10]];
export function scoreFunds(schemes, opts = {}) {
  const plan = opts.plan || 'direct', extra = opts.extra || {};
  /* Build 63: opts.period ('r6m', 'r1y', 'r3y', 'r5y') scores the returns
     pillar on that one period, so a click on 1 Y ranks the fund houses on the
     year; a fund young for three years is scored once it has that period. */
  const period = PERIODS.some(([k]) => k === opts.period) ? opts.period : null;
  const L = schemes.filter((x) => x.plan === plan && x.m);
  const col = (f) => L.map((x) => { try { const v = f(x.m, x); return v == null || !isFinite(v) ? null : v; } catch (e) { return null; } });
  const P = {}; for (const [k] of PERIODS) P[k] = pct(col((m) => m[k]));
  const sharpe = pct(col((m) => m.sharpe)), sortino = pct(col((m) => m.sortino)), alpha = pct(col((m) => m.vs && m.vs.alpha));
  const beat = pct(col((m) => m.vs && m.vs.beatType)), pos = pct(col((m) => m.roll1y && m.roll1y.pos)), rmin = pct(col((m) => m.roll1y && m.roll1y.min));
  const fall = pct(col((m) => m.fall3y)), dcap = pct(col((m) => m.vs && m.vs.downCapture), false);
  const ter = pct(col((m, x) => { const e = extra[x.code] || extra[x.pair] || {}; return plan === 'direct' ? e.terDirect : e.terRegular; }), false);
  const W = Object.fromEntries(FUND_PILLARS.map(([k, , w]) => [k, w]));
  return L.map((x, i) => {
    const p = {
      /* a fund with three years but not five counts as average for the type over five, so a short record is not flattered */
      returns: period ? P[period][i] : wavg(PERIODS.map(([k]) => [P[k][i] == null && k === 'r5y' && x.m.r3y != null ? 50 : P[k][i], RET_W[k]])),
      riskAdj: wavg([[sharpe[i], 0.4], [sortino[i], 0.3], [alpha[i], 0.3]]),
      consistency: wavg([[beat[i], 0.5], [pos[i], 0.25], [rmin[i], 0.25]]),
      downside: wavg([[fall[i], 0.5], [dcap[i], 0.5]]),
      cost: ter[i] == null ? null : ter[i],
    };
    /* by one period, a fund too young for the three-year risk measures counts
       as average on them, so its short record is not judged on returns alone */
    if (period) for (const k of ['riskAdj', 'consistency', 'downside']) if (p[k] == null) p[k] = 50;
    for (const k in p) if (p[k] != null) p[k] = Math.round(p[k]);
    const score = (period ? x.m[period] == null : x.m.r3y == null) ? null : Math.round(wavg(FUND_PILLARS.map(([k]) => [p[k], W[k]])) * 10) / 10;
    const q = {}; for (const [k] of PERIODS) q[k] = P[k][i] == null ? null : P[k][i] >= 75 ? 1 : P[k][i] >= 50 ? 2 : P[k][i] >= 25 ? 3 : 4;
    return { code: x.code, name: x.name, house: x.house, pair: x.pair, plan: x.plan, m: x.m, pillars: p, score, quartile: q, young: x.m.r3y == null, period };
  }).sort((a, b) => ((a.score == null) - (b.score == null)) || ((b.score ?? -1) - (a.score ?? -1)) || ((b.m.r1y ?? -999) - (a.m.r1y ?? -999)))
    /* every row numbered, the unscored after the scored (build 63: rows past 28 had no number) */
    .map((r, i) => ({ ...r, rank: i + 1 }));
}
/* Direct beside Regular for each fund house's scheme. */
export function pairs(schemes) {
  const by = new Map();
  for (const x of schemes) { if (!x.m) continue; const k = x.house + '|' + x.pair; if (!by.has(k)) by.set(k, { house: x.house, pair: x.pair }); by.get(k)[x.plan] = x; }
  return [...by.values()];
}

/* ---------------- the research tool: what NAVs cannot tell ---------------- */

export function fundPrompt(types, asOf, opts = {}) {
  const lines = types.map((t, i) => {
    const lead = (t.funds || []).map((f) => `   - ${f.code} | ${f.name}`).join('\n');
    const all = (t.all || []).map((f) => f.code).join(', ');
    return `PART ${i + 1} of ${types.length} — ${t.name} (${t.group === 'debt' ? 'debt' : t.group === 'index' ? 'index fund / ETF' : t.group})\n  Leading schemes (full facts):\n${lead}`
      + (all ? `\n  Every Direct scheme of the type (fund size only, in "aumAll"): ${all}` : '');
  }).join('\n\n');
  return `You are a mutual fund research analyst for Indian funds. The app has already computed every return, risk and consistency figure from AMFI NAVs (as of ${asOf}); do NOT send returns of schemes. Find what NAVs cannot tell, from the latest factsheets, AMFI and SEBI disclosures, Value Research, Morningstar India, the RBI, the Union Budget and current market news, and give the month of every figure.

${opts.update ? `THIS IS AN UPDATE. The facts the app holds are as of ${opts.update.asOf || 'an earlier month'}. Send the full set again with the latest published figures, and list in "changes" every figure that moved (manager changes, expense ratio changes, fund size, outlook view).

` : ''}DELIVER THE WHOLE ANSWER AS ONE DOWNLOADABLE FILE named fund-research-${String(asOf).replace(/[^0-9]+/g, '-')}.json, holding ONE json object for all ${types.length} scheme type(s):
{ "fundResearchSet": { "asOf": "YYYY-MM", "types": [ <one fundResearch object per scheme type, in the order listed below> ]${opts.update ? ', "changes": [ { "type": "scheme type", "item": "what", "before": "old value", "now": "new value" } ]' : ''} } }
If you cannot create a file, send the same single object in ONE fenced json block. If it does not fit in one message, stop at the end of a line and carry on in the next message exactly where you stopped, repeating nothing; the app joins the pieces. Do not split it into separate objects, and do not ask whether to continue.
Fill every field for every scheme listed: search the factsheet, AMFI, Value Research and Morningstar India before giving null; use null only when no source publishes the figure, and never estimate one.

Each element of "types" has this shape:
{
 "fundResearch": {
  "part": "1 of ${types.length}",
  "asOf": "YYYY-MM",
  "type": "<scheme type exactly as named below>",
  "typeAum": { "totalCr": number, "asOf": "YYYY-MM", "schemes": number, "folios": number, "netFlows12mCr": number, "sipShare": number,
    "history": [ { "period": "YYYY-MM", "aumCr": number } ]  /* month-end, the last 12 months and each March of the last 5 years (AMFI monthly data) */ },
  "aumAll": [ { "code": "<AMFI code>", "aumCr": number } ],
  "outlook": {
    "view": "positive" | "neutral" | "cautious",
    "why": "<= 40 words",
    "drivers": {
      "global": "<= 30 words: world growth, US rates and dollar, commodity prices, foreign flows, as they bear on this type",
      "economy": "<= 30 words: India's GDP growth, inflation, RBI policy rate and liquidity",
      "policy": "<= 30 words: government and SEBI measures that touch this type (e.g. PLI, capex, sector rules, category rules)",
      "budget": "<= 30 words: Union Budget allocations and tax changes that bear on it",
      "flows": "<= 30 words: net inflows into the type, SIP flows, FII/DII buying or selling",
      "valuation": "<= 30 words: the benchmark index's P/E or yield against its 5- and 10-year average",
      "earnings": "<= 30 words: expected earnings growth of the type's companies (or for debt: the rate cycle and spreads)"
    },
    "marketNow": { "date": "YYYY-MM-DD", "benchmark": "index name", "level": number, "change1m": number, "change3m": number, "change1y": number, "note": "<= 30 words: the latest market news that matters for the type" },
    "forecast": { "horizon": "12 months", "view": "<= 30 words", "returnRange": [low, high], "basis": "<= 30 words: whose forecasts or which assumptions" },
    "risks": ["<= 12 words", "..."]
  },
  "schemes": [
   { "code": "<AMFI code as given>", "aumCr": number, "terDirect": number, "terRegular": number, "exitLoad": "string",
     "manager": "name", "managerSince": "YYYY", "benchmark": "string",
     "top5Weight": number, "holdings": number, "largeMidSmall": [number, number, number], "pe": number, "turnover": number,
     "ytm": number, "modDuration": number, "aaaPct": number,
     "top10": [{ "name": "company or security", "isin": "INE… if known", "weight": number }],
     "topSectors": [{ "name": "sector", "weight": number }],  /* the three largest sector weights, equity and hybrid */
     "cashPct": number, "creditBelowAA": number,  /* cash and equivalents %; debt: share rated below AA, % */
     "portfolioDate": "YYYY-MM-DD of the factsheet the holdings are from",
     "note": "<= 20 words: anything an investor must know (manager change, merger, style drift, credit event)" }
  ],
  "managers": [
   { "name": "string", "schemes": ["<AMFI code of each leading scheme listed above that this person manages>"],
     "qualification": "string", "experienceYears": number, "withHouseSince": "YYYY", "aumManagedCr": number, "fundsManaged": number,
     "career": "<= 40 words: roles and employers over the last 15-20 years",
     "trackRecord": [ { "fund": "string", "from": "YYYY", "to": "YYYY or now", "cagr": number, "benchmarkCagr": number } ],
     "summary": "<= 30 words: how the record compares with benchmark and peers across cycles" }
  ]
 }
}
largeMidSmall, pe and turnover for equity and hybrid schemes; ytm, modDuration and aaaPct (AAA and sovereign, %) for debt and hybrid. Percentages as numbers (1.25 means 1.25%). In "managers", one entry per person who manages any leading scheme, with a track record over the last 15-20 years (every fund run, with its yearly return and its benchmark's over the same years, where published).

${lines}`;
}
export function isFundResearch(o) { return !!(o && typeof o === 'object' && o.fundResearch && typeof o.fundResearch === 'object'); }
/* Build 63: one file for the whole Top 5. {"fundResearchSet":{"asOf","types":[{"fundResearch":…}|{…}],"changes":[…]}} */
export function isFundSet(o) { return !!(o && typeof o === 'object' && o.fundResearchSet && Array.isArray(o.fundResearchSet.types)); }
export function expandSet(o) {
  const S = o.fundResearchSet, asOf = S.asOf || null;
  const parts = S.types.filter((t) => t && typeof t === 'object').map((t) => (isFundResearch(t) ? t : { fundResearch: t }))
    .map((t) => ({ fundResearch: { asOf, ...t.fundResearch } }));
  if (Array.isArray(S.changes) && parts.length) parts[0].changes = S.changes;
  return parts;
}
/* Pieces of one object pasted one after another: fences dropped, joined, read
   when whole. Returns { blocks, pending } — pending is the text still waiting. */
export function joinPieces(prev, text) {
  const clean = (t) => String(t || '').replace(/```(?:json)?/gi, '').trim();
  const joined = (prev ? clean(prev) : '') + clean(text);
  const blocks = fundBlocks(joined);
  if (blocks.length) return { blocks, pending: '' };
  return { blocks: [], pending: /\{\s*"fundResearch(Set)?"/.test(joined) ? joined : '' };
}
/* What the Top 5 research still lacks, for one follow-up file. leading: {typeKey: [codes]} */
export function fundGaps(research, leading, names = {}) {
  const T = (research && research.types) || {}, out = [];
  for (const k of Object.keys(leading || {})) {
    const t = T[k], miss = [];
    if (!t) { out.push({ key: k, name: names[k] || k, all: true, items: ['everything'] }); continue; }
    if (!t.outlook) miss.push('outlook');
    if (!t.typeAum) miss.push('typeAum');
    if (!(t.managers || []).length) miss.push('managers');
    const sch = [];
    for (const c of leading[k] || []) {
      const x = (t.schemes || {})[c] || {}, need = [];
      for (const f of ['aumCr', 'terDirect', 'terRegular', 'manager', 'turnover']) if (x[f] == null) need.push(f);
      if (!(x.top10 || []).length) need.push('top10');
      if (need.length) sch.push({ code: c, need });
    }
    if (miss.length || sch.length) out.push({ key: k, name: names[k] || k, items: miss, schemes: sch });
  }
  return out;
}
export function gapCount(gaps) { return (gaps || []).reduce((a, g) => a + (g.all ? 1 : g.items.length + (g.schemes || []).reduce((b, x) => b + x.need.length, 0)), 0); }
export function fundFollowUpPrompt(gaps, asOf) {
  const L = (gaps || []).map((g) => g.all ? `- ${g.name}: the full fundResearch object (nothing was received for this type)`
    : `- ${g.name}:` + (g.items.length ? ` ${g.items.join(', ')};` : '') + (g.schemes || []).map((x) => `\n    scheme ${x.code}: ${x.need.join(', ')}`).join('')).join('\n');
  return `FOLLOW-UP to the mutual fund research (NAVs as of ${asOf}). Only these items are still missing; search the latest factsheets, AMFI monthly data, Value Research and Morningstar India for each, and send null only where no source publishes it.

${L}

Send ONE downloadable file named fund-research-followup.json (or, if you cannot make a file, ONE fenced json block, carried on in the next message where it stops) with the same shape as before:
{ "fundResearchSet": { "asOf": "YYYY-MM", "types": [ { "fundResearch": { "type": "<scheme type>", "asOf": "YYYY-MM", "outlook": {…}, "typeAum": {…}, "managers": [ … ], "schemes": [ { "code": "<AMFI code>", "aumCr": …, "terDirect": …, "terRegular": …, "manager": "…", "turnover": …, "top10": [ { "name": "…", "isin": "…", "weight": … } ] } ] } } ] } }
Include only the types and fields listed; the app merges them into what it already holds.`;
}
/* Every {"fundResearch": …} object in a paste: fenced, bare, several at once. */
export function fundBlocks(text) {
  const t = String(text || ''), out = [];
  let i = 0;
  while (i < t.length) {
    const start = t.indexOf('{', i); if (start < 0) break;
    let depth = 0, inStr = false, esc = false, end = -1;
    for (let k = start; k < t.length; k++) {
      const ch = t[k];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end < 0) break;
    let o = null; try { o = JSON.parse(t.slice(start, end + 1)); } catch (e) { o = null; }
    if (isFundSet(o)) { for (const x of expandSet(o)) out.push(x); i = end + 1; }
    else if (isFundResearch(o)) { out.push(o); i = end + 1; } else i = start + 1;
  }
  return out;
}
/* Merge one or more parts into {types:{key:{outlook, schemes:{code:{...}}}}}. */
export function readFundResearch(parts, typeKeys) {
  const out = { asOf: null, types: {} }, keyOf = (name) => {
    const s = slug(String(name || '').replace(/\s*funds?$/i, '')), K = typeKeys || [];
    if (K.includes(s)) return s;
    /* otherwise the closest name that contains it, or that it contains */
    const near = K.filter((k) => s.includes(k) || k.includes(s)).sort((a, b) => Math.abs(a.length - s.length) - Math.abs(b.length - s.length));
    return near[0] || s; };
  for (const p of [].concat(parts || [])) {
    if (p && Array.isArray(p.changes)) out.changes = p.changes.filter((c) => c && c.item).slice(0, 60).map((c) => ({ type: String(c.type || ''), item: String(c.item), before: c.before == null ? null : String(c.before), now: c.now == null ? null : String(c.now) }));
    const r = p && p.fundResearch; if (!r) continue;
    out.asOf = r.asOf || out.asOf;
    const k = keyOf(r.type), t = out.types[k] || (out.types[k] = { outlook: null, schemes: {} });
    const n0 = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v), s0 = (v) => (v == null ? null : String(v).trim() || null);
    if (r.outlook && /^(positive|neutral|cautious)$/i.test(r.outlook.view || '')) {
      const o = r.outlook, d = o.drivers || {}, mn = o.marketNow || {}, fc = o.forecast || {};
      t.outlook = { view: o.view.toLowerCase(), why: String(o.why || ''), risks: [].concat(o.risks || []).map(String).slice(0, 6),
        drivers: Object.fromEntries(['global', 'economy', 'policy', 'budget', 'flows', 'valuation', 'earnings'].map((k) => [k, s0(d[k])]).filter((x) => x[1])),
        marketNow: o.marketNow ? { date: s0(mn.date), benchmark: s0(mn.benchmark), level: n0(mn.level), change1m: n0(mn.change1m), change3m: n0(mn.change3m), change1y: n0(mn.change1y), note: s0(mn.note) } : null,
        forecast: o.forecast ? { horizon: s0(fc.horizon) || '12 months', view: s0(fc.view), returnRange: Array.isArray(fc.returnRange) ? fc.returnRange.map(n0) : null, basis: s0(fc.basis) } : null };
    }
    if (r.typeAum) { const a = r.typeAum; t.typeAum = { totalCr: n0(a.totalCr), asOf: s0(a.asOf), schemes: n0(a.schemes), folios: n0(a.folios), netFlows12mCr: n0(a.netFlows12mCr), sipShare: n0(a.sipShare),
      history: [].concat(a.history || []).map((h) => ({ period: s0(h && h.period), aumCr: n0(h && h.aumCr) })).filter((h) => h.period && h.aumCr != null).sort((x, y) => (x.period < y.period ? -1 : 1)) }; }
    for (const a of [].concat(r.aumAll || [])) { if (!a || a.code == null || n0(a.aumCr) == null) continue; const k = String(a.code).trim(); t.schemes[k] = Object.assign(t.schemes[k] || {}, { aumCr: n0(a.aumCr) }); }
    if (Array.isArray(r.managers)) t.managers = r.managers.filter((m) => m && m.name).map((m) => ({ name: String(m.name), schemes: [].concat(m.schemes || []).map(String), qualification: s0(m.qualification),
      experienceYears: n0(m.experienceYears), withHouseSince: s0(m.withHouseSince), aumManagedCr: n0(m.aumManagedCr), fundsManaged: n0(m.fundsManaged), career: s0(m.career), summary: s0(m.summary),
      trackRecord: [].concat(m.trackRecord || []).filter((x) => x && x.fund).map((x) => ({ fund: String(x.fund), from: s0(x.from), to: s0(x.to), cagr: n0(x.cagr), benchmarkCagr: n0(x.benchmarkCagr) })) }));
    for (const s of [].concat(r.schemes || [])) {
      if (!s || s.code == null) continue;
      const n = (v) => (v == null || v === '' || !isFinite(+v) ? null : +v);
      t.schemes[String(s.code).trim()] = { ...(t.schemes[String(s.code).trim()] || {}), aumCr: n(s.aumCr) ?? (t.schemes[String(s.code).trim()] || {}).aumCr ?? null, terDirect: n(s.terDirect), terRegular: n(s.terRegular), exitLoad: s.exitLoad || null,
        manager: s.manager || null, managerSince: s.managerSince || null, benchmark: s.benchmark || null, top5Weight: n(s.top5Weight), holdings: n(s.holdings),
        largeMidSmall: Array.isArray(s.largeMidSmall) ? s.largeMidSmall.map(n) : null, pe: n(s.pe), turnover: n(s.turnover), ytm: n(s.ytm), modDuration: n(s.modDuration), aaaPct: n(s.aaaPct),
        top10: [].concat(s.top10 || []).filter((h) => h && h.name && n(h.weight) != null).slice(0, 15).map((h) => ({ name: String(h.name).slice(0, 80), isin: h.isin ? String(h.isin).trim().slice(0, 12) : null, weight: n(h.weight) })),
        topSectors: [].concat(s.topSectors || []).filter((h) => h && h.name && n(h.weight) != null).slice(0, 5).map((h) => ({ name: String(h.name).slice(0, 60), weight: n(h.weight) })),
        cashPct: n(s.cashPct), creditBelowAA: n(s.creditBelowAA),
        portfolioDate: s.portfolioDate || null, note: s.note || null };
    }
  }
  return out;
}

/* Plain-language readings used in the reports. */
export function readType(st) {
  if (!st) return '';
  const r = (x) => (x == null ? 'n/a' : (x > 0 ? '+' : '') + x.toFixed(1) + '%');
  const bits = [`The median ${st.r3y.median != null ? 'three-year return is ' + r(st.r3y.median) + ' a year' : 'scheme is under three years old'}`];
  if (st.spread3y != null) bits.push(`and the middle half of schemes sit within ${st.spread3y.toFixed(1)} points of each other, so ${st.spread3y > 4 ? 'the choice of fund house matters a great deal' : st.spread3y > 2 ? 'the choice of fund house matters' : 'most schemes deliver much the same'}`);
  if (st.fall3y != null) bits.push(`The worst fall in three years was ${r(st.fall3y)} for the median scheme`);
  if (st.roll1yPos != null) bits.push(`and a year's holding ended in profit ${st.roll1yPos.toFixed(0)}% of the time`);
  return bits.join(' ') + '.';
}
