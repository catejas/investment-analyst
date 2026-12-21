/* Build 59 (Tejas, 21-12-2026; doc 67 items 3–5 and 9): every listed company
 * in the app, without waiting for AI research.
 *
 *   Equity -> Screener: write a condition ("ROE > 15 AND P/E < 20"), or start
 *     from a ready-made one; results ranked by the app's own score; screens
 *     saved, and Needs Attention says when a saved screen gains companies.
 *   Equity -> any company -> its own page: price chart with our target, bear
 *     and bull lines; ratios; the app's quality, valuation and momentum scores
 *     against its sector; red flags; statements; shareholding; peers; news;
 *     our research and calls; Research it, watch it.
 *   One search box (Equity page): companies, sectors, scheme types, IPOs.
 *
 * Figures come from data/universe/index.json and data/filings/<SYMBOL>.json,
 * which the daily job builds from the published statements (a cross-check
 * source; the research and the filings win where they exist). Loaded after
 * the page script; it uses its globals. */
(function(){
  'use strict';
  var UNI = null, UNI_LOADING = null, UNI_BY = {};
  var BASES = ['./data/universe/', 'https://raw.githubusercontent.com/' + GH_REPO + '/main/data/universe/'];
  var isNum = function(v){ return typeof v === 'number' && isFinite(v); };
  var f1 = function(v, d){ return isNum(v) ? v.toLocaleString('en-IN', { maximumFractionDigits: d == null ? 1 : d, minimumFractionDigits: 0 }) : '\u2014'; };
  var crs = function(v){ return isNum(v) ? '\u20B9' + Math.round(v).toLocaleString('en-IN') + ' Crs' : '\u2014'; };

  function uniLoad(){
    if(UNI) return Promise.resolve(UNI);
    if(UNI_LOADING) return UNI_LOADING;
    var i = 0;
    function next(){ if(i >= BASES.length) return Promise.reject(new Error('The company figures could not be loaded.'));
      return fetch(BASES[i++] + 'index.json', { cache: 'no-cache' }).then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(function(){ return next(); }); }
    UNI_LOADING = next().then(function(j){ UNI = j && Array.isArray(j.rows) ? j : { rows: [] }; UNI_BY = {}; UNI.rows.forEach(function(r){ UNI_BY[r.s] = r; }); UNI_LOADING = null; return UNI; },
      function(e){ UNI_LOADING = null; throw e; });
    return UNI_LOADING;
  }
  window.uniLoad = uniLoad; window.uniRow = function(s){ return UNI_BY[String(s || '').toUpperCase()] || null; };

  /* ===================== the screener ===================== */
  var SCREENS = []; try{ SCREENS = JSON.parse(get('eq.screens', '[]')) || []; }catch(e){ SCREENS = []; }
  var saveScreens = function(){ set('eq.screens', JSON.stringify(SCREENS)); };
  var SCR_Q = get('eq.screenQ', '') || '', SCR_SORT = 'score', SCR_N = 50;
  var colFmt = function(k, v){
    if(k === 'mc') return isNum(v) ? Math.round(v).toLocaleString('en-IN') : '\u2014';
    if(k === 'flagCount') return v;
    if(typeof v === 'string') return esc(v);
    return f1(v, k === 'de' || k === 'pb' || k === 'peg' || k === 'cfoPat' ? 2 : 1);
  };
  function renderScreener(){
    var box = $('#screenerBox'); if(!box) return;
    if(!window.EQ || !EQ.universe){ setTimeout(renderScreener, 300); return; }
    if(!SCR_Q) SCR_Q = EQ.universe.SAMPLE_SCREENS[0][1];
    if(!UNI){ box.innerHTML = '<h2>Screener</h2><p class="hint">Loading every company\u2019s figures\u2026</p>'; uniLoad().then(renderScreener, function(e){ box.innerHTML = '<h2>Screener</h2><p class="note">' + esc(e.message) + '</p>'; }); return; }
    var res = null, err = '';
    try{ res = EQ.universe.runQuery(UNI.rows, SCR_Q, { sort: SCR_SORT, limit: 1e6 }); }catch(e){ err = e.message; }
    var cols = res ? res.fields.filter(function(k){ return k !== 'sec' && k !== 'ind'; }).slice(0, 4) : [];
    var L = EQ.universe.FIELD_LABEL;
    var th = function(k, lab){ return '<th class="n"><button type="button" class="scr-sort' + (SCR_SORT === k ? ' on' : '') + '" data-k="' + k + '">' + esc(lab) + '</button></th>'; };
    box.innerHTML = '<h2>Screener</h2>'
      + '<p class="hint" style="margin-top:0;">Every listed company, from the published statements the daily job reads (' + UNI.count + ' companies, figures to ' + esc(dmyTs(Date.parse(UNI.asOf))) + '). Write a condition with AND, OR, NOT and brackets; tap a company for its page.</p>'
      + '<textarea id="scrQ" rows="3" style="width:100%;font-size:15px;" spellcheck="false" autocapitalize="off">' + esc(SCR_Q) + '</textarea>'
      + '<div class="grid2" style="margin-top:6px;"><button class="btn sm pri" id="btnScrRun" style="margin:0;">Run</button><button class="btn sm" id="btnScrSave" style="margin:0;">Save This Screen</button></div>'
      + '<details class="fold" data-fold="scr:samples" style="margin-top:10px;"><summary>Ready-Made Screens</summary><div class="fold-body">'
        + EQ.universe.SAMPLE_SCREENS.map(function(x, i){ return '<button type="button" class="lrow scr-sample" data-i="' + i + '" style="width:100%;text-align:left;"><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></button>'; }).join('') + '</div></details>'
      + '<details class="fold" data-fold="scr:fields"><summary>Measures You Can Use</summary><div class="fold-body"><p class="hint" style="margin:0;">'
        + EQ.universe.FIELDS.map(function(f){ return '<b>' + esc(f[2][0].replace(/\b\w/g, function(c){ return c.toUpperCase(); })) + '</b> ' + esc(f[1]); }).join(' · ') + '</p></div></details>'
      + (SCREENS.length ? '<details class="fold" data-fold="scr:saved"><summary>My Screens<span class="fs-r">' + SCREENS.length + '</span></summary><div class="fold-body">'
        + SCREENS.map(function(x, i){ var n = 0, nw = 0; try{ var r = EQ.universe.runQuery(UNI.rows, x.q, { limit: 1e6 }); n = r.total; nw = r.rows.filter(function(y){ return (x.seen || []).indexOf(y.s) < 0; }).length; }catch(e){}
          return '<div class="lrow" style="display:flex;gap:8px;align-items:center;"><button type="button" class="lrow scr-open" data-i="' + i + '" style="flex:1;text-align:left;border:0;padding:0;background:none;"><b>' + esc(x.name) + '</b><small>' + n + ' compan' + (n === 1 ? 'y' : 'ies') + (nw ? ' · <b>' + nw + ' new</b>' : '') + ' · ' + esc(x.q) + '</small></button><button class="btn xs dang scr-del" data-i="' + i + '" style="margin:0;">Delete</button></div>'; }).join('')
        + '</div></details>' : '')
      + (err ? '<p class="note">' + esc(err) + '</p>'
        : '<p class="hint" style="margin:10px 0 4px;"><b>' + res.total + '</b> compan' + (res.total === 1 ? 'y' : 'ies') + ' match' + (res.total === 1 ? 'es' : '') + (res.total > SCR_N ? '; the first ' + SCR_N + ' by ' + esc((L[SCR_SORT] || SCR_SORT).toLowerCase()) : '') + '.</p>'
          + (res.total ? '<div class="tblwrap"><table class="ftbl covtbl scrtbl"><thead><tr><th>Company</th>' + th('score', 'Score') + cols.map(function(k){ return th(k, (L[k] || k).replace(/ \(.*\)$/, '').replace(/, year on year/, '').replace(/\s*%$/, '').trim()); }).join('') + '</tr></thead><tbody>'
            + res.rows.slice(0, SCR_N).map(function(r){ return '<tr><td><button type="button" class="stock-link" data-s="' + esc(r.s) + '"><b>' + esc(r.s) + '</b></button><span class="sub3">' + esc((r.n || '').slice(0, 28)) + ((r.flags || []).length ? ' · \u26A0 ' + r.flags.length : '') + '</span></td>'
              + '<td class="n">' + (isNum(r.score) ? r.score : '\u2014') + '</td>' + cols.map(function(k){ return '<td class="n">' + colFmt(k, k === 'flagCount' ? (r.flags || []).length : r[k]) + '</td>'; }).join('') + '</tr>'; }).join('')
            + '</tbody></table></div>' + (res.total > SCR_N ? '<button class="btn sm" id="btnScrMore" style="width:100%;">Show more</button>' : '') : ''))
      + '<p class="hint" style="margin-top:10px;">The score is the app\u2019s own, from the figures: quality 40, valuation 30, momentum 30, each a percentile among the listed companies (banks and lenders among themselves). Not advice; a starting point for research.</p>';
    try{ applyFolds(box); }catch(e){}
  }
  window.renderScreener = renderScreener;
  /* Needs Attention: a saved screen with companies not seen before. */
  window.screenItems = function(){
    if(!UNI || !window.EQ || !EQ.universe) return [];
    var out = [];
    SCREENS.forEach(function(x, i){ try{ var r = EQ.universe.runQuery(UNI.rows, x.q, { limit: 1e6 }); var nw = r.rows.filter(function(y){ return (x.seen || []).indexOf(y.s) < 0; });
      if(nw.length && (x.seen || []).length) out.push({ lvl: 'blue', html: '<b>' + esc(x.name) + '</b> · ' + nw.length + ' new compan' + (nw.length === 1 ? 'y' : 'ies') + ' in your screen: ' + esc(nw.slice(0, 4).map(function(y){ return y.s; }).join(', ')), go: 'screener', screen: i }); }catch(e){} });
    return out;
  };

  /* ===================== one company's page ===================== */
  var STOCK = null, STOCK_FILE = {}, STOCK_PX = {};
  window.openStock = function(sym){ STOCK = String(sym || '').toUpperCase(); go('stock'); };
  function sectorRank(r, key){
    var peers = UNI.rows.filter(function(x){ return x.sec && x.sec === r.sec && isNum(x[key]); });
    if(peers.length < 3 || !isNum(r[key])) return '';
    peers.sort(function(a, b){ return b[key] - a[key]; });
    return ' · ' + (peers.indexOf(r) + 1) + ' of ' + peers.length + ' in ' + esc(r.sec);
  }
  function chartSvg(bars, lines){
    if(!bars || bars.length < 5) return '';
    var W = 340, H = 150, P = 4, ys = bars.map(function(b){ return b.c; }).concat(lines.map(function(l){ return l.v; }).filter(isNum));
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys); if(hi === lo) hi = lo + 1;
    var x = function(i){ return P + i / (bars.length - 1) * (W - 2 * P); }, y = function(v){ return H - P - (v - lo) / (hi - lo) * (H - 2 * P); };
    var d = bars.map(function(b, i){ return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(b.c).toFixed(1); }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Price over the last year" style="display:block;margin:6px 0;">'
      + lines.filter(function(l){ return isNum(l.v); }).map(function(l){ return '<line x1="0" x2="' + W + '" y1="' + y(l.v).toFixed(1) + '" y2="' + y(l.v).toFixed(1) + '" stroke="' + l.c + '" stroke-dasharray="4 3" stroke-width="1"/><text x="' + (W - 2) + '" y="' + (y(l.v) - 3).toFixed(1) + '" text-anchor="end" font-size="9" fill="' + l.c + '">' + esc(l.t) + ' \u20B9' + f1(l.v) + '</text>'; }).join('')
      + '<path d="' + d + '" fill="none" stroke="var(--seg-ink,#335)" stroke-width="1.6"/></svg>'
      + '<p class="hint" style="margin:0;">' + esc(bars[0].date.split('-').reverse().join('-')) + ' to ' + esc(bars[bars.length - 1].date.split('-').reverse().join('-')) + ', daily closes' + (lines.length ? '; dashed lines from our research' : '') + '.</p>';
  }
  /* Build 62: what management promised against what it delivered, and the
     street's estimates beside our call, from the latest research. */
  function guideHtml(recs, call){
    var c = null; try{ c = recs.length ? recCo(recs[0]) : null; }catch(e){}
    if(!c) return '';
    var rows = [];
    ((c.management && c.management.guidanceRecord) || []).forEach(function(g){ if(g && (g.promised || g.delivered)) rows.push({ when: g.period, said: g.promised, got: g.delivered, status: /miss|below|short|not met/i.test(g.delivered || '') ? 'missed' : /met|achiev|deliver|beat|ahead/i.test(g.delivered || '') ? 'met' : '' }); });
    (c.guidance || []).forEach(function(g){ if(g && g.item) rows.push({ when: g.said, said: g.item + (g.target ? ': ' + g.target : ''), got: g.outcome, status: String(g.status || '').toLowerCase() }); });
    var met = rows.filter(function(x){ return /^met/.test(x.status); }).length, missed = rows.filter(function(x){ return /^miss/.test(x.status); }).length;
    var h = '';
    if(rows.length) h += '<details class="fold" data-fold="stock:guide"><summary>Guidance Record' + (met + missed ? ' \u00b7 ' + met + ' met, ' + missed + ' missed' : '') + '</summary><div class="fold-body"><table class="ftbl covtbl"><thead><tr><th>When</th><th>Promised</th><th>Delivered</th></tr></thead><tbody>'
      + rows.slice(0, 10).map(function(x){ return '<tr><td>' + esc(x.when || '') + '</td><td>' + esc(x.said || '') + '</td><td>' + esc(x.got || 'pending') + (x.status ? ' <span class="tag' + (/^met/.test(x.status) ? ' good' : /^miss/.test(x.status) ? ' warn' : '') + '">' + esc(x.status) + '</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></details>';
    var k = c.consensus, v = c.valuation || {};
    var num = function(o, y){ return o && isNum(o[y]) && o[y] !== 0 ? o[y] : null; };
    if(k && (num(k.eps, 'y1') != null || num(k.revenue, 'y1') != null)){
      var cell = function(x, d){ return x == null ? '\u2014' : Number(x).toLocaleString('en-IN', { maximumFractionDigits: d == null ? 0 : d }); };
      h += '<details class="fold" data-fold="stock:consensus"><summary>Consensus Beside Ours</summary><div class="fold-body"><table class="ftbl covtbl"><thead><tr><th></th><th class="n">Street</th><th class="n">Ours</th></tr></thead><tbody>'
        + '<tr><td>EPS, This Year</td><td class="n">' + cell(num(k.eps, 'y1'), 2) + '</td><td class="n">\u2014</td></tr>'
        + '<tr><td>EPS, Next Year</td><td class="n">' + cell(num(k.eps, 'y2'), 2) + '</td><td class="n">\u2014</td></tr>'
        + '<tr><td>Revenue, This Year</td><td class="n">' + cell(num(k.revenue, 'y1')) + '</td><td class="n">\u2014</td></tr>'
        + '<tr><td>Fair Value (Base)</td><td class="n">' + (k.target ? cell(k.target) : '\u2014') + '</td><td class="n">' + (v.base && isNum(v.base.fairValue) ? '\u20b9' + cell(v.base.fairValue) : call && isNum(call.target) ? '\u20b9' + cell(call.target) : '\u2014') + '</td></tr>'
        + '<tr><td>Bear / Bull</td><td class="n">\u2014</td><td class="n">' + (v.bear && isNum(v.bear.fairValue) ? '\u20b9' + cell(v.bear.fairValue) : '\u2014') + ' / ' + (v.bull && isNum(v.bull.fairValue) ? '\u20b9' + cell(v.bull.fairValue) : '\u2014') + '</td></tr>'
        + '</tbody></table><p class="hint" style="margin:4px 0 0;">Street: ' + esc(k.source || 'not named') + (k.asOf ? ', ' + esc(k.asOf) : '') + (k.estimateCount ? ', ' + k.estimateCount + ' estimates' : '') + (k.revisionDirection ? ', revisions ' + esc(k.revisionDirection) : '') + '. Our EPS is in the full report\u2019s model.</p></div></details>';
    }
    return h;
  }
  window.stockGuideHtml = function(recs, call){ return guideHtml(recs, call); };
  function ourResearch(sym){
    var recs = []; try{ recs = latestOnly(companyRecords()).filter(function(r){ var c = recCo(r); return c && String(c.symbol || '').toUpperCase() === sym; }); }catch(e){}
    var hist = []; try{ hist = window.callsFor ? callsFor(sym) : []; }catch(e){}
    var c = hist.length ? hist[hist.length - 1] : null;
    return { recs: recs, call: c };
  }
  function renderStock(){
    var box = $('#stockBox'); if(!box) return;
    if(!window.EQ || !EQ.universe){ setTimeout(renderStock, 300); return; }
    var sym = STOCK;
    if(!sym){ box.innerHTML = '<h2>Company</h2><p class="hint">Search for a company on the Equity page.</p>'; return; }
    if(!UNI){ box.innerHTML = '<h2>' + esc(sym) + '</h2><p class="hint">Loading\u2026</p>'; uniLoad().then(renderStock, function(){ renderStock(); UNI = UNI || { rows: [] }; }); return; }
    var r = UNI_BY[sym] || null, names = {};
    try{ names = (window.NSE_NAMES || {}); }catch(e){}
    var name = (r && r.n) || names[sym] || sym;
    var mine = ourResearch(sym), call = mine.call, live = (window.LIVE || {})[sym];
    var price = live && isNum(live.price) ? live.price : r && r.px;
    var flags = r ? EQ.universe.redFlags(r) : [];
    var tile = function(lab, v, sub){ return '<div class="stile"><small>' + esc(lab) + '</small><b>' + (isNum(v) || (typeof v === 'string' && v) ? v : '\u2014') + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
    var kv = function(lab, v){ return '<tr><td>' + esc(lab) + '</td><td class="n">' + v + '</td></tr>'; };
    var file = STOCK_FILE[sym];
    if(file === undefined){ STOCK_FILE[sym] = null; filingsFile(sym).then(function(f){ STOCK_FILE[sym] = f; if(STOCK === sym) renderStock(); }, function(){ STOCK_FILE[sym] = false; if(STOCK === sym) renderStock(); }); }
    var bars = STOCK_PX[sym];
    if(bars === undefined){ STOCK_PX[sym] = null;
      (function(){ var key = null; try{ key = EQ.prices.instrumentKeyFor(sym, window.INSTRUMENTS || null); }catch(e){}
        var p = key ? EQ.prices.fetchUpstox(key, { unit: 'days', years: 1 }) : (EQ.prices.loadInstrumentMap ? EQ.prices.loadInstrumentMap().then(function(m){ window.INSTRUMENTS = m; var k = EQ.prices.instrumentKeyFor(sym, m); if(!k) throw new Error('no key'); return EQ.prices.fetchUpstox(k, { unit: 'days', years: 1 }); }) : Promise.reject(new Error('no prices')));
        p.then(function(b){ STOCK_PX[sym] = b; if(STOCK === sym) renderStock(); }, function(){ STOCK_PX[sym] = false; if(STOCK === sym) renderStock(); }); })(); }
    var sc = file && file.sources && file.sources.screener, A = sc ? (sc.annual || []).slice(0, 5) : [], Q = sc ? (sc.quarterly || []).slice(0, 5) : [], SH = sc ? (sc.shareholding || []).slice(0, 5) : [];
    var stmt = function(rows, cols){ return '<div class="tblwrap"><table class="ftbl covtbl"><thead><tr><th></th>' + rows.map(function(x){ return '<th class="n">' + esc(x.period || '') + '</th>'; }).join('') + '</tr></thead><tbody>'
      + cols.map(function(c){ return '<tr><td>' + esc(c[1]) + '</td>' + rows.map(function(x){ return '<td class="n">' + (isNum(x[c[0]]) ? Math.round(x[c[0]]).toLocaleString('en-IN') : '\u2014') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'; };
    var peers = r && r.sec ? UNI.rows.filter(function(x){ return x !== r && x.sec === r.sec && (r.ind ? x.ind === r.ind : true); }).sort(function(a, b){ return (b.mc || 0) - (a.mc || 0); }).slice(0, 8) : [];
    var news = []; try{ if(window.NEWS && EQ.news) news = EQ.news.newsFor(NEWS.items, { symbol: sym, name: name, limit: 6 }); }catch(e){}
    var lines = call ? [{ v: call.target, t: 'Target', c: '#2e7d32' }, { v: call.bear, t: 'Bear', c: '#c62828' }, { v: call.bull, t: 'Bull', c: '#1565c0' }] : [];
    box.innerHTML = '<h2>' + esc(name) + '</h2>'
      + '<p class="hint" style="margin-top:0;">' + esc(sym) + (r && r.sec ? ' · ' + esc(r.sec) + (r.ind ? ' \u203A ' + esc(r.ind) : '') : '') + (r && r.up ? ' · figures to ' + esc(dmyTs(Date.parse(r.up))) : '') + '</p>'
      + '<div class="stiles"><div class="stile"><small>Price</small><b>' + (isNum(price) ? '\u20B9' + f1(price, 2) : '\u2014') + '</b><small>' + (live && live.asOf ? esc(isoDmy(live.asOf)) : (r && isNum(r.h52) ? '52 weeks \u20B9' + f1(r.l52) + '\u2013' + f1(r.h52) : '')) + '</small></div>'
        + tile('Market Cap (\u20B9 Crs)', r && isNum(r.mc) ? Math.round(r.mc).toLocaleString('en-IN') : null) + tile('P/E', r && r.pe) + tile('P/B', r && r.pb) + '</div>'
      + (bars ? chartSvg(bars, lines) : bars === false ? '<p class="hint">No price history for the chart (the price feed did not answer).</p>' : '<p class="hint">Loading the year\u2019s prices\u2026</p>')
      + (call ? '<p style="margin:8px 0;"><b>Our call:</b> ' + esc(call.rating || '') + (isNum(call.target) ? ', target \u20B9' + f1(call.target) : '') + (call.at ? ' (' + esc(dmyTs(Date.parse(call.at))) + ')' : '') + (isNum(price) && isNum(call.target) ? ' · ' + (call.target >= price ? '+' : '') + f1((call.target / price - 1) * 100) + '% from here' : '') + '</p>' : '')
      + '<div class="btnrow" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0;"><button class="btn sm pri stock-research" data-s="' + esc(sym) + '" style="margin:0;">' + (mine.recs.length ? 'Update the Research' : 'Research This Company') + '</button><button class="btn sm stock-watch" data-s="' + esc(sym) + '" style="margin:0;">Add to Watchlist</button></div>'
      + (r ? '<h3 class="stockh">The App\u2019s Scores</h3><div class="stiles">' + tile('Overall', r.score, 'of 100') + tile('Quality', r.quality, sectorRank(r, 'quality')) + tile('Valuation', r.valuation, sectorRank(r, 'valuation')) + tile('Momentum', r.momentum, sectorRank(r, 'momentum')) + '</div>'
        + '<p class="hint" style="margin:4px 0;">Percentiles among all listed companies' + (r.lender ? ' (lenders among lenders)' : '') + ', from the published figures. 100 is the best.</p>' : '<p class="hint">This company is not in the daily figures yet; the job covers every listed company within a week.</p>')
      + guideHtml(mine.recs, call)
      + (flags.length ? '<h3 class="stockh">Red Flags</h3><ul class="covalerts" style="margin:0;">' + flags.map(function(f){ return '<li class="amber">' + esc(f.text) + '</li>'; }).join('') + '</ul>' : (r ? '<p class="hint">No red flags in the figures.</p>' : ''))
      + (r ? '<details class="fold" data-fold="stock:ratios" open><summary>Key Ratios</summary><div class="fold-body"><table class="ftbl covtbl"><tbody>'
        + kv('ROE / ROCE', f1(r.roe) + '% / ' + f1(r.roce) + '%') + kv('Operating margin', r.lender ? 'not for a lender' : f1(r.opm) + '%') + kv('Sales growth 1 / 3 / 5 years', f1(r.sg1) + '% / ' + f1(r.sg3) + '% / ' + f1(r.sg5) + '%')
        + kv('Profit growth 1 / 3 / 5 years', f1(r.pg1) + '% / ' + f1(r.pg3) + '% / ' + f1(r.pg5) + '%') + kv('Latest quarter, year on year' + (r.qp ? ' (' + esc(r.qp) + ')' : ''), 'sales ' + f1(r.qsg) + '%, profit ' + f1(r.qpg) + '%')
        + kv('Debt to equity', r.lender ? 'not for a lender' : f1(r.de, 2)) + kv('Interest cover', r.lender ? '\u2014' : f1(r.ic) + '\u00D7') + kv('Cash from operations \u00F7 profit, 3 years', f1(r.cfoPat, 2))
        + kv('Dividend yield', f1(r.dy, 2) + '%') + kv('Debtor days', f1(r.dd, 0) + (isNum(r.ddChg) ? ' (' + (r.ddChg >= 0 ? '+' : '') + r.ddChg + ' in 3 years)' : '')) + '</tbody></table></div></details>' : '')
      + (A.length ? '<details class="fold" data-fold="stock:annual"><summary>Statements, Last 5 Years (\u20B9 Crs)</summary><div class="fold-body">' + stmt(A, [['revenue', 'Sales'], ['ebitda', 'Operating profit'], ['netProfit', 'Net profit'], ['epsDiluted', 'EPS (\u20B9)'], ['totalDebt', 'Borrowings'], ['cashFromOperations', 'Cash from operations']]) + '</div></details>' : '')
      + (Q.length ? '<details class="fold" data-fold="stock:quarters"><summary>Last 5 Quarters (\u20B9 Crs)</summary><div class="fold-body">' + stmt(Q, [['revenue', 'Sales'], ['ebitda', 'Operating profit'], ['netProfit', 'Net profit']]) + '</div></details>' : '')
      + (SH.length ? '<details class="fold" data-fold="stock:holding"><summary>Shareholding (%)</summary><div class="fold-body">' + stmt(SH.map(function(x){ return Object.assign({ period: x.date.slice(5, 7) + '/' + x.date.slice(2, 4) }, x); }), [['promoters', 'Promoters'], ['fii', 'FIIs'], ['dii', 'DIIs'], ['public', 'Public']]).replace(/(\d+)<\/td>/g, '$1</td>') + '</div></details>' : '')
      + (peers.length ? '<details class="fold" data-fold="stock:peers"><summary>Peers' + (r.ind ? ' in ' + esc(r.ind) : '') + '<span class="fs-r">' + peers.length + '</span></summary><div class="fold-body"><div class="tblwrap"><table class="ftbl covtbl"><thead><tr><th>Company</th><th class="n">Score</th><th class="n">P/E</th><th class="n">ROE</th><th class="n">Mcap</th></tr></thead><tbody>'
        + peers.map(function(x){ return '<tr><td><button type="button" class="stock-link" data-s="' + esc(x.s) + '"><b>' + esc(x.s) + '</b></button></td><td class="n">' + (isNum(x.score) ? x.score : '\u2014') + '</td><td class="n">' + f1(x.pe) + '</td><td class="n">' + f1(x.roe) + '</td><td class="n">' + (isNum(x.mc) ? Math.round(x.mc).toLocaleString('en-IN') : '\u2014') + '</td></tr>'; }).join('') + '</tbody></table></div></div></details>' : '')
      + (news.length ? '<details class="fold" data-fold="stock:news" open><summary>News<span class="fs-r">' + news.length + '</span></summary><div class="fold-body newslist">' + news.map(function(it){ return '<a class="nitem" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(it.title) + '</b><small>' + esc(EQ.news.SOURCE_NAMES[it.source] || it.source) + ' · ' + esc(dmyTs(Date.parse(it.date || it.firstSeen))) + '</small></a>'; }).join('') + '</div></details>' : '')
      + (mine.recs.length ? '<p class="hint" style="margin-top:10px;">Our research: ' + mine.recs.length + ' saved, latest ' + esc(dmyTs(mine.recs[0].ts)) + '. Its reports are in Research Reports.</p><button class="btn sm" data-go="reports" style="width:100%;">Open Research Reports</button>' : '')
      + '<p class="hint" style="margin-top:10px;">Published figures, read daily from Screener.in pages; a cross-check source, not the company\u2019s filing. Not advice.</p>';
    try{ applyFolds(box); }catch(e){}
  }
  window.renderStock = renderStock;

  /* ===================== one search box ===================== */
  function searchHits(q){
    q = String(q || '').trim().toLowerCase(); if(q.length < 2) return [];
    var out = [], seen = {};
    var add = function(kind, key, label, sub){ if(seen[kind + key] || out.length >= 12) return; seen[kind + key] = 1; out.push({ kind: kind, key: key, label: label, sub: sub }); };
    (UNI ? UNI.rows : []).forEach(function(r){ if(r.s.toLowerCase().indexOf(q) === 0 || (r.n || '').toLowerCase().indexOf(q) >= 0) add('stock', r.s, r.n || r.s, r.s + (r.sec ? ' · ' + r.sec : '')); });
    var nm = window.NSE_NAMES || {}; Object.keys(nm).forEach(function(s){ if(out.length < 12 && (s.toLowerCase().indexOf(q) === 0 || String(nm[s]).toLowerCase().indexOf(q) >= 0)) add('stock', s, nm[s], s); });
    try{ ((window.EQ && EQ.finder && EQ.finder.FINDER_SECTORS) || []).forEach(function(x){ if(String(x).toLowerCase().indexOf(q) >= 0) add('sector', x, x, 'Sector'); }); }catch(e){}
    try{ (window.FUND_INDEX && FUND_INDEX.types || []).forEach(function(t){ if(String(t.name).toLowerCase().indexOf(q) >= 0) add('fund', t.key, t.name, 'Mutual fund scheme type'); }); }catch(e){}
    try{ (window.ipoLib ? ipoLib() : []).forEach(function(x){ if(String(x.company || '').toLowerCase().indexOf(q) >= 0) add('ipo', x.id, x.company, 'IPO'); }); }catch(e){}
    return out;
  }
  window.searchHits = searchHits;
  function paintSearch(){
    var box = $('#eqSearchHits'), inp = $('#eqSearch'); if(!box || !inp) return;
    var h = searchHits(inp.value);
    box.innerHTML = h.map(function(x){ return '<button type="button" class="lrow srch-hit" data-kind="' + x.kind + '" data-key="' + esc(x.key) + '"><b>' + esc(x.label) + '</b><small>' + esc(x.sub) + '</small></button>'; }).join('')
      || (inp.value.trim().length >= 2 ? '<p class="hint" style="margin:6px 4px;">Nothing found.</p>' : '');
  }

  document.addEventListener('input', function(ev){
    if(ev.target && ev.target.id === 'eqSearch'){ if(!UNI) uniLoad().then(paintSearch, function(){}); if(!window.NSE_NAMES) loadNames(); paintSearch(); }
    if(ev.target && ev.target.id === 'scrQ'){ SCR_Q = ev.target.value; }
  });
  function loadNames(){ window.NSE_NAMES = {}; fetch('data/nse-instruments.json').then(function(r){ return r.json(); }).then(function(j){ window.NSE_NAMES = j.names || {}; paintSearch(); }).catch(function(){}); }
  document.addEventListener('click', function(ev){
    var t = ev.target; if(!t || !t.closest) return;
    var sl = t.closest('.stock-link'); if(sl){ window.openStock(sl.getAttribute('data-s')); return; }
    var sh = t.closest('.srch-hit');
    if(sh){ var k = sh.getAttribute('data-kind'), key = sh.getAttribute('data-key');
      if(k === 'stock') window.openStock(key);
      else if(k === 'sector'){ go('solosector'); var i = $('#segSel'); if(i){ i.value = key; try{ i.dispatchEvent(new Event('change', { bubbles: true })); }catch(e){} } }
      else if(k === 'fund'){ try{ FUND_SEL = key; }catch(e){} go('fundcompare'); }
      else if(k === 'ipo') openIpo('analyse');
      return; }
    if(t.closest('#btnScrRun')){ SCR_Q = ($('#scrQ').value || '').trim(); set('eq.screenQ', SCR_Q); SCR_N = 50; renderScreener(); return; }
    if(t.closest('#btnScrMore')){ SCR_N += 50; renderScreener(); return; }
    var ss = t.closest('.scr-sort'); if(ss){ SCR_SORT = ss.getAttribute('data-k'); renderScreener(); return; }
    var sp = t.closest('.scr-sample'); if(sp){ SCR_Q = EQ.universe.SAMPLE_SCREENS[+sp.getAttribute('data-i')][1]; set('eq.screenQ', SCR_Q); renderScreener(); return; }
    var so = t.closest('.scr-open'); if(so){ var x = SCREENS[+so.getAttribute('data-i')]; if(!x) return; SCR_Q = x.q; set('eq.screenQ', SCR_Q);
      try{ x.seen = EQ.universe.runQuery(UNI.rows, x.q, { limit: 1e6 }).rows.map(function(y){ return y.s; }); saveScreens(); }catch(e){} renderScreener(); return; }
    var sd = t.closest('.scr-del'); if(sd){ if(!confirm('Delete this saved screen?')) return; SCREENS.splice(+sd.getAttribute('data-i'), 1); saveScreens(); renderScreener(); return; }
    if(t.closest('#btnScrSave')){ var q = ($('#scrQ').value || '').trim(); try{ EQ.universe.parseQuery(q); }catch(e){ alert(e.message); return; }
      var nm = window.prompt('A name for this screen:', ''); if(!nm) return;
      var seen = []; try{ seen = EQ.universe.runQuery(UNI.rows, q, { limit: 1e6 }).rows.map(function(y){ return y.s; }); }catch(e){}
      SCREENS.push({ name: nm, q: q, seen: seen, at: Date.now() }); saveScreens(); renderScreener(); return; }
    var sr = t.closest('.stock-research'); if(sr){ var s = sr.getAttribute('data-s'), r = UNI_BY[s]; go('solocompany'); if($('#soloCo')) $('#soloCo').value = (r && r.n) || s; return; }
    var sw = t.closest('.stock-watch'); if(sw){ try{ watchAdd(sw.getAttribute('data-s')); alert('Added to your watchlist on My Portfolio.'); }catch(e){} return; }
  });
  /* Load early so search, Needs Attention and the hub count are ready. */
  setTimeout(function(){ uniLoad().then(function(){ try{ renderHome(); }catch(e){} var el = $('#eqScrSum'); if(el) el.textContent = UNI.count + ' companies, ranked by the app\u2019s own score'; }, function(){}); }, 2000);
})();
