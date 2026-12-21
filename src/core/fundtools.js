/* Build 61 (21-12-2026): mutual fund tools from the weekly study's monthly NAVs
 * and the research reply — SIP returns, the fund against its type's quartiles,
 * the app's star rating, portfolio overlap — and the backtests of our rules.
 *
 * The monthly NAVs (m.monthly) hold 61 points: index i is the NAV 60 − i
 * months before the study's date, null where the scheme had no NAV yet. */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);
const arr = (v) => (Array.isArray(v) ? v : []);
const DAY = 864e5;

function monthsBack(t, m) { const d = new Date(t); const y = d.getUTCFullYear(), mo = d.getUTCMonth() - m, day = d.getUTCDate();
  const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate(); return Date.UTC(y, mo, Math.min(day, last)); }

/* XIRR of dated flows (negative paid in, positive taken out), as % a year. */
export function xirr(flows) {
  const f = arr(flows).filter((x) => isNum(x.amount) && x.amount !== 0);
  if (f.length < 2 || !f.some((x) => x.amount < 0) || !f.some((x) => x.amount > 0)) return null;
  const t0 = Math.min(...f.map((x) => x.t));
  const npv = (r) => f.reduce((s, x) => s + x.amount / Math.pow(1 + r, (x.t - t0) / (365 * DAY)), 0);
  let lo = -0.99, hi = 10, a = npv(lo), b = npv(hi);
  if (a * b > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2, v = npv(mid); if (Math.abs(v) < 1e-7) { lo = hi = mid; break; } if (a * v < 0) { hi = mid; b = v; } else { lo = mid; a = v; } }
  return r2(((lo + hi) / 2) * 100);
}

/* A monthly SIP of `amount` for the last `months` months, bought at each
 * month's NAV, valued at the latest NAV. */
export function sip(monthly, asOf, months, amount = 10000) {
  const m = arr(monthly), n = m.length; if (n < 2 || !(months > 0) || months > n - 1) return null;
  const end = Date.parse(asOf + 'T00:00:00Z'), last = m[n - 1]; if (!isNum(last) || !Number.isFinite(end)) return null;
  let units = 0, paid = 0; const flows = [];
  for (let k = months; k >= 1; k--) {
    const v = m[n - 1 - k]; if (!isNum(v) || v <= 0) return null;
    units += amount / v; paid += amount; flows.push({ t: monthsBack(end, k), amount: -amount });
  }
  const value = units * last; flows.push({ t: end, amount: value });
  return { months, invested: r2(paid), value: r2(value), gain: r2(value - paid), xirr: xirr(flows) };
}
export function sips(m, asOf, amount = 10000) {
  return [12, 36, 60].map((k) => ({ label: k === 12 ? '1 Year' : (k / 12) + ' Years', ...(sip(m && m.monthly, asOf || (m && m.asOf), k, amount) || { months: k, invested: null, value: null, xirr: null }) }));
}

/* Where a fund's return sits in its type: Top Quartile, Above Median, Below
 * Median, Bottom Quartile (q1 is the upper quartile in the study). */
export function quartile(v, st) {
  if (!isNum(v) || !st || !isNum(st.median)) return null;
  if (isNum(st.q1) && v >= st.q1) return 'Top Quartile';
  if (v >= st.median) return 'Above Median';
  if (isNum(st.q3) && v < st.q3) return 'Bottom Quartile';
  return 'Below Median';
}
export function versusType(m, stats) {
  return [['r6m', '6 Months'], ['r1y', '1 Year'], ['r3y', '3 Years'], ['r5y', '5 Years']].map(([k, label]) => {
    const st = stats && stats[k], v = m && m[k];
    return { key: k, label, fund: isNum(v) ? v : null, median: st && isNum(st.median) ? st.median : null, q1: st ? st.q1 : null, q3: st ? st.q3 : null,
      diff: isNum(v) && st && isNum(st.median) ? r2(v - st.median) : null, band: quartile(v, st) };
  });
}

/* The app's stars, within one scheme type and plan: schemes with three years
 * of NAVs ranked on the three-year return per unit of downside (return less
 * the risk-free rate, over downside deviation). Top 10% five stars, next
 * 22.5% four, middle 35% three, next 22.5% two, bottom 10% one; fewer than
 * five schemes, no stars. */
export const STAR_CUTS = [0.10, 0.325, 0.675, 0.90];
export function riskAdjusted(m, rf = 6.5) { return m && isNum(m.r3y) && isNum(m.downDev) && m.downDev > 0 ? (m.r3y - rf) / m.downDev : null; }
export function stars(schemes, { plan = null, rf = 6.5 } = {}) {
  const L = arr(schemes).filter((s) => (!plan || s.plan === plan) && riskAdjusted(s.m, rf) != null)
    .map((s) => ({ code: s.code, v: riskAdjusted(s.m, rf) })).sort((a, b) => b.v - a.v);
  const out = {}; if (L.length < 5) return out;
  L.forEach((x, i) => { const p = (i + 0.5) / L.length; out[x.code] = p <= STAR_CUTS[0] ? 5 : p <= STAR_CUTS[1] ? 4 : p <= STAR_CUTS[2] ? 3 : p <= STAR_CUTS[3] ? 2 : 1; });
  return out;
}

/* Overlap of two portfolios: the sum over common holdings of the smaller
 * weight (%). Holdings are matched by ISIN, else by a cleaned name. */
const clean = (s) => String(s || '').toLowerCase().replace(/\b(ltd|limited|corporation|corp|inc|co|company|the)\b\.?/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function holdingKey(h) { return h && h.isin && /^IN[EF][A-Z0-9]{9}$/.test(String(h.isin).trim()) ? String(h.isin).trim() : 'n:' + clean(h && h.name); }
export function overlap(a, b) {
  const A = {}, B = {};
  for (const h of arr(a)) if (h && isNum(Number(h.weight))) A[holdingKey(h)] = { name: h.name, w: (A[holdingKey(h)] ? A[holdingKey(h)].w : 0) + Number(h.weight) };
  for (const h of arr(b)) if (h && isNum(Number(h.weight))) B[holdingKey(h)] = { name: h.name, w: (B[holdingKey(h)] ? B[holdingKey(h)].w : 0) + Number(h.weight) };
  const common = Object.keys(A).filter((k) => B[k]).map((k) => ({ name: A[k].name || B[k].name, a: r2(A[k].w), b: r2(B[k].w), min: r2(Math.min(A[k].w, B[k].w)) })).sort((x, y) => y.min - x.min);
  return { pct: r2(common.reduce((s, c) => s + c.min, 0)), common, countA: Object.keys(A).length, countB: Object.keys(B).length };
}
export function overlapMatrix(funds) {
  const L = arr(funds).filter((f) => arr(f.holdings).length);
  const pairs = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const o = overlap(L[i].holdings, L[j].holdings); pairs.push({ a: L[i].name, b: L[j].name, pct: o.pct, common: o.common.length, top: o.common.slice(0, 5) }); }
  return pairs.sort((x, y) => y.pct - x.pct);
}

/* ---- Backtests ---------------------------------------------------------- */

/* Our fund-picking rule, tested on the past: at each month, with only the
 * NAVs known then, rank a type's schemes and take the top `top`; their return
 * over the next `hold` months against the median of all the type's schemes.
 * rule: 'momentum' (the past `look` months' return), 'riskAdjusted' (that
 * return over the volatility of monthly returns), 'consistency' (the share of
 * positive months). */
export const FUND_RULES = { momentum: 'Best Past Return', riskAdjusted: 'Best Return for Its Risk', consistency: 'Most Consistent' };
function ruleValue(m, i, look, rule) {
  const v0 = m[i - look], v1 = m[i]; if (!isNum(v0) || !isNum(v1) || v0 <= 0) return null;
  const ret = v1 / v0 - 1; if (rule === 'momentum') return ret;
  const rs = []; for (let k = i - look + 1; k <= i; k++) { if (!isNum(m[k]) || !isNum(m[k - 1]) || m[k - 1] <= 0) return null; rs.push(m[k] / m[k - 1] - 1); }
  if (rule === 'consistency') return rs.filter((x) => x > 0).length / rs.length + ret / 100;
  const mu = rs.reduce((a, b) => a + b, 0) / rs.length, sdv = Math.sqrt(rs.reduce((a, b) => a + (b - mu) * (b - mu), 0) / Math.max(1, rs.length - 1));
  return sdv > 0 ? ret / sdv : null;
}
const median = (a) => { const s = a.filter(isNum).sort((x, y) => x - y); if (!s.length) return null; const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
export function fundRuleBacktest(schemes, { look = 12, hold = 12, top = 5, rule = 'riskAdjusted', plan = 'direct', step = 1 } = {}) {
  const L = arr(schemes).filter((s) => (!plan || s.plan === plan) && s.m && arr(s.m.monthly).length > look + hold);
  if (L.length < top + 3) return { rule, look, hold, top, tests: [], n: 0, schemes: L.length, enough: false };
  const N = Math.min(...L.map((s) => s.m.monthly.length));
  const tests = [];
  for (let i = look; i + hold <= N - 1; i += step) {
    const live = L.map((s) => ({ code: s.code, name: s.name, v: ruleValue(s.m.monthly, i, look, rule), fwd: isNum(s.m.monthly[i]) && isNum(s.m.monthly[i + hold]) && s.m.monthly[i] > 0 ? (s.m.monthly[i + hold] / s.m.monthly[i] - 1) * 100 : null }))
      .filter((x) => x.v != null && x.fwd != null);
    if (live.length < top + 3) continue;
    const picks = live.slice().sort((a, b) => b.v - a.v).slice(0, top);
    const pickRet = picks.reduce((s, x) => s + x.fwd, 0) / picks.length, med = median(live.map((x) => x.fwd));
    tests.push({ at: N - 1 - i, schemes: live.length, picks: picks.map((x) => x.code), pick: r2(pickRet), median: r2(med), excess: r2(pickRet - med), beat: pickRet > med });
  }
  const n = tests.length;
  return { rule, look, hold, top, n, schemes: L.length, enough: n >= 6, tests,
    avgPick: n ? r2(tests.reduce((s, t) => s + t.pick, 0) / n) : null, avgMedian: n ? r2(tests.reduce((s, t) => s + t.median, 0) / n) : null,
    avgExcess: n ? r2(tests.reduce((s, t) => s + t.excess, 0) / n) : null, beatPct: n ? r2(100 * tests.filter((t) => t.beat).length / n) : null,
    overlapNote: hold > step ? 'Tests overlap in time (a new start every ' + step + ' month' + (step > 1 ? 's' : '') + ', each held ' + hold + '), so they are not independent.' : null };
}

/* The app's company score, tested as the weekly snapshots build up: the top
 * fifth by score on one date against all companies, by the price change to a
 * later snapshot `gap` weeks on. snaps: [{ date, rows: [{ s, px, score }] }] */
export function scoreBacktest(snaps, { gap = 4, cut = 0.2 } = {}) {
  const S = arr(snaps).filter((x) => x && x.date && arr(x.rows).length).sort((a, b) => (a.date < b.date ? -1 : 1));
  const tests = [];
  for (let i = 0; i + gap < S.length; i++) {
    const a = S[i], b = S[i + gap], px = {};
    for (const r of b.rows) if (isNum(r.px) && r.px > 0) px[r.s] = r.px;
    const L = a.rows.filter((r) => isNum(r.score) && isNum(r.px) && r.px > 0 && px[r.s]).map((r) => ({ s: r.s, score: r.score, ret: (px[r.s] / r.px - 1) * 100 }));
    if (L.length < 20) continue;
    const k = Math.max(1, Math.floor(L.length * cut));
    const topL = L.slice().sort((x, y) => y.score - x.score).slice(0, k), botL = L.slice().sort((x, y) => x.score - y.score).slice(0, k);
    const avg = (q) => q.reduce((s, x) => s + x.ret, 0) / q.length;
    tests.push({ from: a.date, to: b.date, n: L.length, top: r2(avg(topL)), all: r2(avg(L)), bottom: r2(avg(botL)), excess: r2(avg(topL) - avg(L)) });
  }
  const n = tests.length;
  return { gap, n, snapshots: S.length, needed: gap + 1, enough: n >= 4, tests,
    avgTop: n ? r2(tests.reduce((s, t) => s + t.top, 0) / n) : null, avgAll: n ? r2(tests.reduce((s, t) => s + t.all, 0) / n) : null,
    avgBottom: n ? r2(tests.reduce((s, t) => s + t.bottom, 0) / n) : null, avgExcess: n ? r2(tests.reduce((s, t) => s + t.excess, 0) / n) : null,
    beatPct: n ? r2(100 * tests.filter((t) => t.excess > 0).length / n) : null };
}
