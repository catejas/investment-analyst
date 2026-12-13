/* Build 51: import a holdings statement — the CDSL Consolidated Account
 * Statement (CAS), the monthly PDF covering every demat account (CDSL and
 * NSDL) and every mutual fund folio under one PAN.
 *
 * The app opens the PDF on the device with the password the reader types
 * (pdf.js); neither the file nor the password leaves the phone, and neither is
 * kept. What is read here is the list of text pieces with their position on
 * the page ({ p, x, y, s }: page, left, baseline, text), so this module never
 * sees the PDF itself and is tested under Node.
 *
 * Kept: holdings (ISIN, name, quantity, price, value, account), fund folios
 * (units, NAV, amount invested, value) and fund transactions (date, amount,
 * NAV, units). Not kept: the investor's name, address, PAN, e-mail, phone or
 * account numbers. */

const S = (v) => (v == null ? '' : String(v));
const ISIN = /^IN[EF][A-Z0-9]{9}$/;
const DATE = /^(\d{2})-(\d{2})-(\d{4})$/;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

/* "1,86,87,500.00" → 18687500; "--" → 0; anything else → null. */
export function num(s) {
  const t = S(s).trim();
  if (t === '--' || t === '-') return 0;
  if (!/^-?[\d,]+(\.\d+)?$/.test(t)) return null;
  const v = Number(t.replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
}
const isoDate = (s) => { const m = DATE.exec(S(s).trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/* Text pieces into lines: same page, baselines within 2.5 pt, read top to
 * bottom and left to right. */
export function toLines(items) {
  const byPage = {};
  for (const it of items || []) {
    if (!it || !S(it.s).trim()) continue;
    (byPage[it.p] = byPage[it.p] || []).push({ x: +it.x, y: +it.y, s: S(it.s).trim() });
  }
  const lines = [];
  for (const p of Object.keys(byPage).map(Number).sort((a, b) => a - b)) {
    const xs = byPage[p].sort((a, b) => b.y - a.y || a.x - b.x);
    let cur = null;
    for (const it of xs) {
      if (cur && Math.abs(cur.y - it.y) <= 2.5) cur.items.push(it);
      else { cur = { p, y: it.y, items: [it] }; lines.push(cur); }
    }
  }
  for (const l of lines) { l.items.sort((a, b) => a.x - b.x); l.text = l.items.map((i) => i.s).join(' '); }
  return lines;
}

/* Name pieces for a row: the column's text between the rows above and below. */
function nameFor(lines, i, rows, k, x0, x1) {
  const row = rows[k];
  const top = k > 0 && rows[k - 1].p === row.p ? (rows[k - 1].y + row.y) / 2 : row.y + 22;
  const bot = k + 1 < rows.length && rows[k + 1].p === row.p ? (rows[k + 1].y + row.y) / 2 : row.y - 22;
  const parts = [];
  for (const l of lines) {
    if (l.p !== row.p || l.y > top || l.y <= bot) continue;
    for (const it of l.items) if (it.x >= x0 && it.x < x1 && !ISIN.test(it.s) && num(it.s) == null && !/^[ab]\)$/.test(it.s)) parts.push(it.s);
  }
  return parts.join(' ').replace(/\s+/g, ' ').replace(/\s*#\s*/g, ' # ').trim();
}

/* A clean company name from a depository's security line. */
export function shortName(s) {
  return S(s).replace(/\s*#.*$/, '').replace(/-?\s*EQUITY(\s+SHARES)?\b.*$/i, '').replace(/\s+-\s*$/, '').replace(/LIMITED-$/i, 'LIMITED').trim();
}

export function parseCas(items) {
  const lines = toLines(items);
  const out = { source: 'CDSL CAS', asOf: null, period: null, stocks: [], funds: [], fundTxns: [], statementTotal: null, warnings: [] };
  let mode = null, account = null;
  const eqRows = [], mfRows = [];
  let mfIsin = null;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i], t = L.text;
    let m;
    if ((m = /FOR THE PERIOD FROM (\d{2}-\d{2}-\d{4}) TO (\d{2}-\d{2}-\d{4})/i.exec(t)) && !out.period) out.period = { from: isoDate(m[1]), to: isoDate(m[2]) };
    if ((m = /^Total Portfolio Value\s+([\d,]+\.\d+)/i.exec(t)) && out.statementTotal == null) out.statementTotal = num(m[1]);
    if ((m = /DP Name\s*:.*?:\s*([A-Z][A-Z &.()-]+?)\s+(?:\1\s+)?(?:BO ID|DPID)/i.exec(t))) { account = m[1].trim(); mode = null; continue; }
    if (/HOLDING STATEMENT AS ON (\d{2}-\d{2}-\d{4})/i.test(t)) { mode = 'eq'; out.asOf = out.asOf || isoDate(/(\d{2}-\d{2}-\d{4})/.exec(t)[1]); continue; }
    if (/MUTUAL FUND UNITS HELD AS ON (\d{2}-\d{2}-\d{4})/i.test(t)) { mode = 'mf'; out.asOf = out.asOf || isoDate(/(\d{2}-\d{2}-\d{4})/.exec(t)[1]); continue; }
    if (/MUTUAL FUND UNITS HELD WITH MF\/RTA/i.test(t)) { mode = 'mftx'; continue; }
    if (/STATEMENT OF TRANSACTIONS/i.test(t) && mode !== 'mftx') { mode = 'tx'; continue; }
    if (/^Portfolio Value\b/i.test(t) && mode === 'eq') { mode = null; continue; }
    if (/^Grand Total\b/i.test(t) && mode === 'mf') { mode = null; continue; }
    if (/^Load Structures/i.test(t)) { mode = null; continue; }
    const isinIt = L.items.find((it) => ISIN.test(it.s));
    if (mode === 'eq' && isinIt && isinIt.x < 60) {
      /* Numbers near the row, to the right of the name column. The free
         balance, price and value are on the ISIN's line; a current balance
         may sit a few points above it (NSDL's two-line layout). */
      const near = lines.filter((l) => l.p === L.p && Math.abs(l.y - L.y) <= 6);
      const nums = [];
      for (const l of near) for (const it of l.items) if (it.x > 180) { const v = num(it.s); if (v != null) nums.push({ x: it.x, y: l.y, v, same: l === L }); }
      const onLine = nums.filter((n) => n.same).sort((a, b) => a.x - b.x);
      if (onLine.length < 3) { out.warnings.push(`${isinIt.s}: its quantity, price and value could not be read.`); continue; }
      const [free, price, value] = onLine.slice(-3).map((n) => n.v);
      const cur = nums.filter((n) => n.x < 280).map((n) => n.v).find((v) => v > 0);
      let qty = cur != null ? cur : free;
      if (price > 0 && value > 0 && Math.abs(qty * price - value) > Math.max(1, value * 0.001)) qty = r3(value / price);
      eqRows.push({ p: L.p, y: L.y, idx: i, isin: isinIt.s, qty, free, price, value, account });
      continue;
    }
    if (mode === 'mf' && isinIt && isinIt.x > 90 && isinIt.x < 160) {
      const folio = L.items.find((it) => it.x > 170 && it.x < 240 && /^[\d/]+$/.test(it.s));
      const nums = L.items.filter((it) => it.x > 240).map((it) => num(it.s)).filter((v) => v != null);
      if (nums.length < 4) { out.warnings.push(`${isinIt.s}: its units, NAV and value could not be read.`); continue; }
      const [units, nav, invested, value] = nums;
      mfRows.push({ p: L.p, y: L.y, idx: i, isin: isinIt.s, folio: folio ? folio.s : null, units, nav, invested, value });
      continue;
    }
    if (mode === 'mftx') {
      if ((m = /ISIN\s*:\s*(IN[EF][A-Z0-9]{9})/.exec(t))) { mfIsin = m[1]; continue; }
      const d = L.items[0] && isoDate(L.items[0].s);
      if (d && mfIsin) {
        const nums = L.items.slice(1).filter((it) => it.x > 150).map((it) => num(it.s)).filter((v) => v != null);
        if (nums.length >= 4) {
          /* The description wraps above and below the date's line. */
          const desc = lines.filter((l) => l.p === L.p && l.y <= L.y + 16 && l.y >= L.y - 8 && !/Opening Balance|Closing Balance/i.test(l.text))
            .flatMap((l) => l.items.filter((it) => it.x > 60 && it.x <= 200 && num(it.s) == null).map((it) => it.s)).join(' ');
          const [amount, nav, price, units, stamp] = nums;
          const out_ = /redempt|switch[- ]?out|swp|withdraw/i.test(desc);
          out.fundTxns.push({ isin: mfIsin, date: d, desc: desc.replace(/\s+/g, ' ').trim(), side: out_ ? 'sell' : 'buy', amount: Math.abs(amount), stamp: stamp || 0, cost: r2(Math.abs(amount) + (out_ ? 0 : stamp || 0)), nav, price, units: Math.abs(units) });
        }
      }
    }
  }
  /* Names, now that every row's neighbours are known. */
  eqRows.forEach((r, k) => {
    const name = nameFor(lines, r.idx, eqRows, k, 95, 200);
    if (r.qty > 0) out.stocks.push({ isin: r.isin, name: shortName(name), security: name, qty: r.qty, price: r.price, value: r.value, account: r.account });
  });
  mfRows.forEach((r, k) => {
    const name = nameFor(lines, r.idx, mfRows, k, 15, 110);
    out.funds.push({ isin: r.isin, scheme: name.replace(/^[A-Z0-9]+\s+-\s+/, '').trim(), folio: r.folio, units: r.units, nav: r.nav, invested: r.invested, value: r.value });
  });
  const parsed = r2(out.stocks.reduce((s, x) => s + x.value, 0) + out.funds.reduce((s, x) => s + x.value, 0));
  out.parsedTotal = parsed;
  if (out.statementTotal != null) {
    out.totalsAgree = Math.abs(parsed - out.statementTotal) <= Math.max(1, out.statementTotal * 0.0005);
    if (!out.totalsAgree) out.warnings.push(`The holdings read add up to ₹${parsed.toLocaleString('en-IN')}, the statement's total is ₹${out.statementTotal.toLocaleString('en-IN')}: something was not read.`);
  }
  if (!out.stocks.length && !out.funds.length) out.warnings.push('No holdings were found. Is this a CDSL Consolidated Account Statement?');
  return out;
}

/* Is this a CAS at all? */
export function looksLikeCas(items) {
  const t = (items || []).slice(0, 400).map((i) => S(i.s)).join(' ');
  return /CONSOLIDATED ACCOUNT STATEMENT/i.test(t) && /(Central Depository Services|NSDL|CDSL)/i.test(t);
}
