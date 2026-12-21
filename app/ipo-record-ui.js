/* Build 62 (21-12-2026): the IPO listing record on the Backtests page — each saved
 * analysis whose issue has closed, the call it made on listing gains, the
 * listing gain he records, and the hit rate. Shares the IPO Analyst's own
 * record (ipo.outcomes), so a figure typed in either place shows in both.
 * Calls: a listing-gain score of 60 or more is "gain", 40 or less "no gain",
 * the band between is undecided and not counted. */
(function(){
  var g = function(k, d){ try{ var v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
  var esc = function(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function lib(){ try{ var a = JSON.parse(g('ipo.library', '[]')); return Array.isArray(a) ? a : []; }catch(e){ return []; } }
  function outs(){ try{ var o = JSON.parse(g('ipo.outcomes', '{}')); return o && typeof o === 'object' ? o : {}; }catch(e){ return {}; } }
  function callOf(r){ var v = Number((((r.data || {}).verdict || {}).scores || {}).listing_gain); return isNaN(v) ? null : v >= 60 ? 'up' : v <= 40 ? 'down' : null; }
  function closed(r){ var d = ((r.data || {}).meta || {}).close_date; return d && String(d).slice(0, 10) < new Date().toISOString().slice(0, 10); }
  function rows(){
    var o = outs();
    return lib().filter(closed).map(function(r){ var m = (r.data || {}).meta || {}, c = callOf(r), x = o[r.id], pct = x && isFinite(x.listed_pct) ? Number(x.listed_pct) : null;
      return { id: r.id, name: r.company || m.company || 'Untitled', close: m.close_date, call: c, pct: pct, hit: c && pct != null ? (c === 'up' ? pct > 0 : pct <= 0) : null }; })
      .sort(function(a, b){ return String(b.close).localeCompare(String(a.close)); });
  }
  window.ipoRecordRows = rows;
  function paint(){
    var box = document.getElementById('ipoRecord'); if(!box) return;
    var R = rows(); if(!R.length){ box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    var judged = R.filter(function(x){ return x.hit != null; }), hits = judged.filter(function(x){ return x.hit; }).length;
    box.innerHTML = '<h3 class="mini-h">IPO Listing Calls</h3><p class="hint" style="margin-top:0">' + (judged.length ? 'Our listing-gain calls were right ' + hits + ' of ' + judged.length + ' times (' + Math.round(100 * hits / judged.length) + '%).' : 'Type each listing gain (%, the listing-day close against the issue price) to start the record.') + ' Undecided calls (scores 41 to 59) are not counted.</p>'
      + '<div class="tblwrap"><table class="tbl"><thead><tr><th>Issue</th><th>Our Call</th><th class="num">Listing Gain %</th><th></th></tr></thead><tbody>'
      + R.slice(0, 20).map(function(x){ return '<tr><td>' + esc(x.name) + '<br><small class="hint">closed ' + esc(String(x.close || '').slice(0, 10).split('-').reverse().join('-')) + '</small></td><td>' + (x.call === 'up' ? 'Gain' : x.call === 'down' ? 'No Gain' : '<span class="hint">Undecided</span>') + '</td>'
        + '<td class="num"><input type="number" step="0.1" class="ipo-out" data-id="' + esc(x.id) + '" value="' + (x.pct != null ? x.pct : '') + '" style="width:80px;"></td><td>' + (x.hit == null ? '' : x.hit ? '<span class="tag good">Right</span>' : '<span class="tag warn">Wrong</span>') + '</td></tr>'; }).join('')
      + '</tbody></table></div>';
  }
  window.paintIpoRecord = paint;
  document.addEventListener('change', function(ev){
    var t = ev.target; if(!t.classList || !t.classList.contains('ipo-out')) return;
    var o = outs(), v = t.value.trim();
    if(v === '' || !isFinite(Number(v))) delete o[t.dataset.id]; else o[t.dataset.id] = { listed_pct: Number(v), ts: Date.now() };
    try{ localStorage.setItem('ipo.outcomes', JSON.stringify(o)); }catch(e){}
    paint();
  });
})();
