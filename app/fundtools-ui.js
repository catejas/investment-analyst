/* Build 61 (21-12-2026): the Fund Card (stars, the fund against its type,
 * rolling returns, SIP returns, expense ratio, holdings and overlap) on the
 * Mutual Fund page, and Backtests on the Reports page.
 * Classic script: it uses the page's fund loaders and EQ only when drawn. */
(function(){
  var esc = function(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var pc = function(v, plus){ return typeof v === 'number' && isFinite(v) ? '<span class="' + (v < 0 ? 'neg' : 'pos') + '">' + (plus && v > 0 ? '+' : '') + v.toFixed(1) + '%</span>' : '\u2014'; };
  var inr = function(v){ return typeof v === 'number' && isFinite(v) ? '\u20b9' + Math.round(v).toLocaleString('en-IN') : '\u2014'; };
  var starTxt = function(n){ return n ? '\u2605\u2605\u2605\u2605\u2605'.slice(0, n) + '<span class="star-off">' + '\u2605\u2605\u2605\u2605\u2605'.slice(n) + '</span>' : '<span class="hint">Under 3 years</span>'; };
  var g = function(k, d){ try{ var v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
  var s = function(k, v){ try{ localStorage.setItem(k, v); }catch(e){} };

  var FC_TYPE = g('eq.fcType', ''), FC_CODE = g('eq.fcCode', ''), BT_TYPE = g('eq.btType', ''), BT_RULE = g('eq.btRule', 'riskAdjusted');

  function ready(box, title, again){
    if(!window.EQ || !EQ.fundtools || typeof fundsLoad !== 'function'){ box.innerHTML = '<h2>' + title + '</h2><p class="hint">Loading\u2026</p>'; setTimeout(again, 150); return false; }
    if(!FUND_INDEX){ box.innerHTML = '<h2>' + title + '</h2><p class="hint">Loading the fund study\u2026</p>'; fundsLoad().then(again, function(){ box.innerHTML = '<h2>' + title + '</h2><p class="hint">The fund study could not be loaded.</p>'; }); return false; }
    return true;
  }
  function typeSelect(id, sel){
    return '<select id="' + id + '" class="dd">' + FUND_INDEX.types.map(function(t){ return '<option value="' + esc(t.key) + '"' + (t.key === sel ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>';
  }
  function heldIsins(){ try{ return ((CAS_H && CAS_H.funds) || []).map(function(f){ return f.isin; }); }catch(e){ return []; } }

  /* ---------------- The Fund Card ---------------- */
  function renderFundCard(){
    var box = document.getElementById('fundCardBox'); if(!box) return;
    if(!ready(box, 'Fund Card', renderFundCard)) return;
    if(!FC_TYPE || !FUND_INDEX.types.some(function(t){ return t.key === FC_TYPE; })) FC_TYPE = (typeof FUND_SEL !== 'undefined' && FUND_SEL) || FUND_INDEX.types[0].key;
    var T = FUND_TYPES[FC_TYPE];
    var h = '<h2>Fund Card</h2><div class="row" style="gap:8px;flex-wrap:wrap;">' + typeSelect('fcType', FC_TYPE);
    if(!T){ box.innerHTML = h + '</div><p class="hint">Loading this scheme type\u2026</p>'; fundType(FC_TYPE).then(renderFundCard, function(){ box.innerHTML = h + '</div><p class="hint">This scheme type could not be loaded.</p>'; }); return; }
    var stD = EQ.fundtools.stars(T.schemes, { plan: 'direct', rf: T.rf }), stR = EQ.fundtools.stars(T.schemes, { plan: 'regular', rf: T.rf });
    var STARS = Object.assign({}, stD, stR);
    var held = heldIsins();
    var list = T.schemes.slice().sort(function(a, b){ var ha = held.indexOf(a.isin) >= 0 ? 1 : 0, hb = held.indexOf(b.isin) >= 0 ? 1 : 0; if(ha !== hb) return hb - ha; return (STARS[b.code] || 0) - (STARS[a.code] || 0) || String(a.name).localeCompare(b.name); });
    if(!list.some(function(x){ return x.code === FC_CODE; })) FC_CODE = list[0] && list[0].code;
    h += '<select id="fcCode" class="dd" style="max-width:100%;">' + list.map(function(x){ return '<option value="' + esc(x.code) + '"' + (x.code === FC_CODE ? ' selected' : '') + '>' + (held.indexOf(x.isin) >= 0 ? '\u25cf ' : '') + esc(x.name) + '</option>'; }).join('') + '</select></div>';
    var f = list.find(function(x){ return x.code === FC_CODE; });
    if(!f){ box.innerHTML = h + '<p class="hint">No schemes in this type.</p>'; return; }
    var m = f.m || {}, st = (T.stats && T.stats[f.plan]) || {}, res = (typeof fundResearch === 'function' && fundResearch(FC_TYPE)) || null, rs = res && res.schemes && res.schemes[f.code];
    h += '<div class="stiles">'
      + '<div class="stile"><small>App Stars</small><b class="stars">' + starTxt(STARS[f.code]) + '</b></div>'
      + '<div class="stile"><small>NAV</small><b>' + (m.nav != null ? '\u20b9' + m.nav.toFixed(2) : '\u2014') + '</b><small>' + esc(m.asOf ? m.asOf.split('-').reverse().join('-') : '') + '</small></div>'
      + '<div class="stile"><small>Expense Ratio</small><b>' + (rs && (f.plan === 'direct' ? rs.terDirect : rs.terRegular) != null ? (f.plan === 'direct' ? rs.terDirect : rs.terRegular).toFixed(2) + '%' : '\u2014') + '</b><small>' + (rs ? 'from the research' : 'research the type') + '</small></div>'
      + '<div class="stile"><small>Fund Size</small><b>' + (rs && rs.aumCr != null ? '\u20b9' + Math.round(rs.aumCr).toLocaleString('en-IN') + ' Cr' : '\u2014') + '</b></div></div>';
    h += '<div class="hint">Stars: the app\u2019s own, within ' + esc(T.name) + ' (' + (f.plan === 'direct' ? 'Direct' : 'Regular') + '), on three years\u2019 return for the downside risk taken. Top 10% five stars, bottom 10% one.</div>';
    var vt = EQ.fundtools.versusType(m, st);
    h += '<h3 class="mini-h">Against Its Type</h3><table class="tbl"><thead><tr><th>Period</th><th class="num">Fund</th><th class="num">Type Median</th><th>Where It Sits</th></tr></thead><tbody>'
      + vt.map(function(r){ return '<tr><td>' + r.label + '</td><td class="num">' + pc(r.fund) + '</td><td class="num">' + pc(r.median) + '</td><td>' + (r.band ? '<span class="tag' + (/Top|Above/.test(r.band) ? ' good' : ' warn') + '">' + r.band + '</span>' : '\u2014') + '</td></tr>'; }).join('') + '</tbody></table>';
    var rr = function(k, lab){ var x = m[k], ty = k === 'roll1y' ? st.roll1yMin : st.roll3yMin; return x ? '<tr><td>' + lab + '</td><td class="num">' + pc(x.avg) + '</td><td class="num">' + pc(x.min) + '</td><td class="num">' + pc(x.max) + '</td><td class="num">' + (x.pos != null ? x.pos.toFixed(0) + '%' : '\u2014') + '</td><td class="num">' + pc(ty) + '</td></tr>' : ''; };
    h += '<h3 class="mini-h">Rolling Returns</h3><table class="tbl"><thead><tr><th></th><th class="num">Average</th><th class="num">Worst</th><th class="num">Best</th><th class="num">In Profit</th><th class="num">Type Worst</th></tr></thead><tbody>' + rr('roll1y', '1-Year Holds') + rr('roll3y', '3-Year Holds') + '</tbody></table>';
    var sp = EQ.fundtools.sips(m, m.asOf, 10000);
    h += '<h3 class="mini-h">SIP of \u20b910,000 a Month</h3><table class="tbl"><thead><tr><th>For</th><th class="num">Paid In</th><th class="num">Worth Now</th><th class="num">XIRR</th></tr></thead><tbody>'
      + sp.map(function(x){ return '<tr><td>' + x.label + '</td><td class="num">' + inr(x.invested) + '</td><td class="num">' + inr(x.value) + '</td><td class="num">' + pc(x.xirr) + '</td></tr>'; }).join('') + '</tbody></table>';
    /* build 63: the risk and risk-adjusted measures, and portfolio hygiene */
    var v = m.vs || {}, ex = EQ.funds.extraMetrics ? EQ.funds.extraMetrics(m, T.rf) : {}, nn = function(x, d){ return typeof x === 'number' && isFinite(x) ? x.toFixed(d == null ? 2 : d) : '\u2014'; };
    var RM = [['Standard Deviation', nn(m.vol, 1) + (m.vol != null ? '%' : ''), 'Swing of yearly returns; lower is steadier'], ['Sharpe', nn(m.sharpe), 'Return above risk-free per unit of swing'], ['Sortino', nn(m.sortino), 'The same, counting only downside swing'],
      ['Alpha vs Type', v.alpha != null ? (v.alpha > 0 ? '+' : '') + nn(v.alpha, 1) + '%' : '\u2014', 'Above zero: the manager added value over the type'], ['Beta', nn(v.beta), 'Below 1: calmer than its type'], ['Treynor', nn(ex.treynor), 'Return above risk-free per unit of beta'],
      ['R\u00b2', nn(v.rsq, 0), 'Near 100 with a high fee: a closet index fund'], ['Up / Down Capture', (v.upCapture != null ? nn(v.upCapture, 0) + '%' : '\u2014') + ' / ' + (v.downCapture != null ? nn(v.downCapture, 0) + '%' : '\u2014'), 'Look for up above 100, down below 100'],
      ['Worst Fall, 3 Y', m.fall3y != null ? nn(m.fall3y, 0) + '%' : '\u2014', 'The deepest drop from a peak'], ['Calmar', nn(ex.calmar), 'Return a year over the worst fall'], ['Information Ratio', nn(v.infoRatio), 'How well straying from the type paid']];
    if(rs){ var t10 = (rs.top10 || []).reduce(function(a, x){ return a + (x.weight || 0); }, 0);
      if(rs.turnover != null) RM.push(['Portfolio Turnover', nn(rs.turnover, 0) + '%', 'Above 100%: frequent trading, hidden cost']);
      if(t10) RM.push(['Top 10 Holdings', nn(t10, 0) + '%', 'Above 60%: a concentrated fund']);
      if(rs.topSectors && rs.topSectors.length) RM.push(['Largest Sector', esc(rs.topSectors[0].name) + ' ' + nn(rs.topSectors[0].weight, 0) + '%', 'One sector above 35% carries the fund']);
      if(rs.ytm != null) RM.push(['YTM \u00b7 Duration', nn(rs.ytm) + '% \u00b7 ' + nn(rs.modDuration, 1) + ' yrs', 'Indicative yield; higher duration swings more with rates']);
      if(rs.aaaPct != null) RM.push(['AAA & Sovereign', nn(rs.aaaPct, 0) + '%', 'The rest carries credit risk']); }
    h += '<h3 class="mini-h">Risk and Portfolio</h3><table class="tbl"><tbody>' + RM.map(function(r){ return '<tr><td>' + r[0] + '<br><small class="hint">' + r[2] + '</small></td><td class="num"><b>' + r[1] + '</b></td></tr>'; }).join('') + '</tbody></table>'
      + '<div class="hint">Alpha, beta, capture and R\u00b2 are measured against the type\u2019s average of Direct plans, the app\u2019s benchmark.</div>';
    if(rs && rs.top10 && rs.top10.length) h += '<details class="fold-mini"><summary>Top Holdings' + (rs.portfolioDate ? ' (' + esc(rs.portfolioDate) + ')' : '') + '</summary><table class="tbl"><tbody>' + rs.top10.map(function(x){ return '<tr><td>' + esc(x.name) + '</td><td class="num">' + x.weight.toFixed(1) + '%</td></tr>'; }).join('') + '</tbody></table></details>';
    /* overlap among the funds with holdings from the research: the ones you hold first */
    var withH = [];
    Object.keys((FUNDS.research && FUNDS.research.types) || {}).forEach(function(tk){
      var r = FUNDS.research.types[tk], TT = FUND_TYPES[tk];
      Object.keys(r.schemes || {}).forEach(function(code){ var x = r.schemes[code]; if(!x.top10 || !x.top10.length) return;
        var sc = TT && TT.schemes.find(function(y){ return y.code === code; });
        withH.push({ code: code, name: sc ? sc.name.replace(/ - (Direct|Regular) Plan.*$/i, '') : code, isin: sc && sc.isin, held: sc && held.indexOf(sc.isin) >= 0, holdings: x.top10 }); });
    });
    withH.sort(function(a, b){ return (b.held ? 1 : 0) - (a.held ? 1 : 0) || (b.code === FC_CODE ? 1 : 0) - (a.code === FC_CODE ? 1 : 0); });
    var pairs = EQ.fundtools.overlapMatrix(withH.slice(0, 8));
    h += '<details class="fold-mini"' + (pairs.length ? '' : '') + '><summary>Portfolio Overlap (' + pairs.length + ' pair' + (pairs.length === 1 ? '' : 's') + ')</summary>'
      + (pairs.length ? '<table class="tbl"><thead><tr><th>Funds</th><th class="num">Overlap</th></tr></thead><tbody>' + pairs.map(function(p){ return '<tr><td>' + esc(p.a) + ' \u00b7 ' + esc(p.b) + (p.top.length ? '<br><small class="hint">' + p.top.slice(0, 3).map(function(c){ return esc(c.name); }).join(', ') + '</small>' : '') + '</td><td class="num"><span class="tag' + (p.pct >= 30 ? ' warn' : '') + '">' + p.pct.toFixed(0) + '%</span></td></tr>'; }).join('') + '</tbody></table><div class="hint">The share of the top holdings two funds have in common (the smaller weight of each). Above 30%, the second fund adds little spread.</div>'
        : '<p class="hint">Overlap needs each fund\u2019s top holdings: research its scheme type (Top 5 Scheme Types \u2192 Copy Prompt); the reply now carries the top 10.</p>') + '</details>';
    box.innerHTML = h;
  }
  window.renderFundCard = renderFundCard;

  /* ---------------- Backtests ---------------- */
  var SNAPS = null, SNAP_LOADING = null;
  function snapsLoad(){
    if(SNAPS) return Promise.resolve(SNAPS);
    if(SNAP_LOADING) return SNAP_LOADING;
    var bases = ['./data/universe/history/', 'https://raw.githubusercontent.com/' + (typeof GH_REPO !== 'undefined' ? GH_REPO : 'catejas/investment-analyst') + '/main/data/universe/history/'];
    var get = function(f){ var i = 0; var next = function(){ if(i >= bases.length) return Promise.reject(new Error('no')); var u = bases[i++] + f; return fetch(u, { cache: 'no-cache' }).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).catch(next); }; return next(); };
    SNAP_LOADING = get('list.json').then(function(l){ var d = (l.dates || []).slice(-30); return Promise.all(d.map(function(x){ return get(x + '.json').then(function(j){ return { date: x, rows: j.rows || [] }; }, function(){ return null; }); })); })
      .then(function(a){ SNAPS = a.filter(Boolean); SNAP_LOADING = null; return SNAPS; }, function(){ SNAPS = []; SNAP_LOADING = null; return SNAPS; });
    return SNAP_LOADING;
  }
  window.snapsLoad = snapsLoad;

  function bars(tests){
    if(!tests.length) return '';
    var W = 320, H = 70, n = tests.length, mx = Math.max.apply(null, tests.map(function(t){ return Math.abs(t.excess); }).concat([1])), bw = W / n;
    return '<svg class="bt-bars" viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Each test: the picks against the median"><line x1="0" x2="' + W + '" y1="' + H / 2 + '" y2="' + H / 2 + '" stroke="currentColor" stroke-opacity=".25"/>'
      + tests.slice().reverse().map(function(t, i){ var hgt = Math.abs(t.excess) / mx * (H / 2 - 2), y = t.excess >= 0 ? H / 2 - hgt : H / 2; return '<rect x="' + (i * bw + 0.5).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + Math.max(0.5, hgt).toFixed(1) + '" fill="' + (t.excess >= 0 ? 'var(--good, #2e7d32)' : 'var(--bad, #c62828)') + '"/>'; }).join('') + '</svg>';
  }

  function renderBacktest(){
    var box = document.getElementById('backtestBox'); if(!box) return;
    if(!ready(box, 'Backtests', renderBacktest)) return;
    if(!BT_TYPE || !FUND_INDEX.types.some(function(t){ return t.key === BT_TYPE; })) BT_TYPE = (typeof FUND_SEL !== 'undefined' && FUND_SEL) || FUND_INDEX.types[0].key;
    var T = FUND_TYPES[BT_TYPE];
    var h = '<h2>Backtests</h2><p class="hint" style="margin-top:0">Our rules run on the past, with only what was known at each date, against what followed. Past results do not promise future ones.</p>';
    h += '<h3 class="mini-h">Fund Picking</h3><div class="row" style="gap:8px;flex-wrap:wrap;">' + typeSelect('btType', BT_TYPE)
      + '<select id="btRule" class="dd">' + Object.keys(EQ.fundtools.FUND_RULES).map(function(k){ return '<option value="' + k + '"' + (k === BT_RULE ? ' selected' : '') + '>' + EQ.fundtools.FUND_RULES[k] + '</option>'; }).join('') + '</select></div>';
    if(!T){ box.innerHTML = h + '<p class="hint">Loading this scheme type\u2026</p>'; fundType(BT_TYPE).then(renderBacktest, function(){ box.innerHTML = h + '<p class="hint">This scheme type could not be loaded.</p>'; }); return; }
    var bt = EQ.fundtools.fundRuleBacktest(T.schemes, { rule: BT_RULE, plan: 'direct' });
    if(!bt.enough) h += '<p class="hint">Too few schemes with five years of NAVs in ' + esc(T.name) + ' to test (' + bt.schemes + ').</p>';
    else h += '<div class="stiles"><div class="stile"><small>Top 5 Picks, Next 12 Months</small><b>' + pc(bt.avgPick) + '</b></div><div class="stile"><small>Type Median</small><b>' + pc(bt.avgMedian) + '</b></div><div class="stile"><small>Picks Ahead By</small><b>' + pc(bt.avgExcess, true) + '</b></div><div class="stile"><small>Months the Picks Won</small><b>' + bt.beatPct.toFixed(0) + '%</b><small>of ' + bt.n + '</small></div></div>'
      + bars(bt.tests) + '<div class="hint">Each bar a start month, oldest first: the Top 5 by \u201c' + esc(EQ.fundtools.FUND_RULES[BT_RULE]) + '\u201d over the past 12 months, held 12 months, against the median of all ' + bt.schemes + ' Direct schemes. ' + esc(bt.overlapNote || '') + ' Schemes that closed or merged are not in the study, which flatters every result a little.</div>';
    /* the company score */
    h += '<h3 class="mini-h">The Company Score</h3><div id="btScore"><p class="hint">Loading the weekly snapshots\u2026</p></div>';
    /* the research calls */
    try{
      var tr = EQ.calls.trackRecord(typeof CALLS !== 'undefined' ? CALLS : [], typeof LIVE !== 'undefined' ? LIVE : {});
      h += '<h3 class="mini-h">Our Research Calls</h3>' + (tr.calls ? '<div class="stiles"><div class="stile"><small>Calls</small><b>' + tr.calls + '</b></div><div class="stile"><small>Right</small><b>' + tr.hitRatePct.toFixed(0) + '%</b></div><div class="stile"><small>Targets Reached</small><b>' + tr.reached + '</b></div><div class="stile"><small>Average Buy Return</small><b>' + pc(tr.avgBuyReturnPct, true) + '</b></div></div><div class="btnrow"><button type="button" class="btn xs" data-go="coverage">Every Call</button></div>' : '<p class="hint">No research calls yet. Each company report records its call and target; they are judged here on the price since.</p>');
    }catch(e){}
    h += '<div id="ipoRecord" hidden></div>';
    box.innerHTML = h;
    if(window.paintIpoRecord) paintIpoRecord();
    snapsLoad().then(function(S){
      var el = document.getElementById('btScore'); if(!el) return;
      var sb = EQ.fundtools.scoreBacktest(S, { gap: 4 });
      el.innerHTML = !sb.enough ? '<p class="hint">Building: ' + S.length + ' weekly snapshot' + (S.length === 1 ? '' : 's') + ' of the scores so far. The test of the top fifth against all companies, four weeks on, starts once ' + (sb.needed + 3) + ' weeks are kept.</p>'
        : '<div class="stiles"><div class="stile"><small>Top Fifth by Score</small><b>' + pc(sb.avgTop) + '</b></div><div class="stile"><small>All Companies</small><b>' + pc(sb.avgAll) + '</b></div><div class="stile"><small>Bottom Fifth</small><b>' + pc(sb.avgBottom) + '</b></div><div class="stile"><small>Top Fifth Won</small><b>' + sb.beatPct.toFixed(0) + '%</b><small>of ' + sb.n + '</small></div></div><div class="hint">Price change over four weeks from each weekly snapshot.</div>';
    });
  }
  window.renderBacktest = renderBacktest;

  document.addEventListener('change', function(ev){
    var t = ev.target;
    if(t.id === 'fcType'){ FC_TYPE = t.value; FC_CODE = ''; s('eq.fcType', FC_TYPE); renderFundCard(); }
    else if(t.id === 'fcCode'){ FC_CODE = t.value; s('eq.fcCode', FC_CODE); renderFundCard(); }
    else if(t.id === 'btType'){ BT_TYPE = t.value; s('eq.btType', BT_TYPE); renderBacktest(); }
    else if(t.id === 'btRule'){ BT_RULE = t.value; s('eq.btRule', BT_RULE); renderBacktest(); }
  });
  /* build 63: when the app opens straight on one of these pages */
  setTimeout(function(){ try{ var r = typeof ROUTE !== 'undefined' ? ROUTE : ''; if(r === 'fundcard') renderFundCard(); if(r === 'backtest') renderBacktest(); }catch(e){} }, 0);
})();
