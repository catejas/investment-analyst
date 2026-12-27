/* Build 60 (21-12-2026): Capital Gains for the return, and Splits and Bonuses,
 * on the Portfolio page. The working is the app's; the return is the
 * taxpayer's to check against the broker's and the registrar's statements.
 * Classic script: EQ arrives later, so nothing here touches it at load. */
(function(){
  var g = function(k, d){ try{ var v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
  var s = function(k, v){ try{ localStorage.setItem(k, v); }catch(e){} };
  var J = function(k, d){ try{ var v = JSON.parse(g(k, 'null')); return v == null ? d : v; }catch(e){ return d; } };
  var esc = function(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var inr = function(v){ if(typeof v !== 'number' || !isFinite(v)) return '\u2014'; var n = Math.round(v); return (n < 0 ? '\u2212\u20b9' : '\u20b9') + Math.abs(n).toLocaleString('en-IN'); };
  var dmy = function(d){ d = String(d || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(8, 10) + '-' + d.slice(5, 7) + '-' + d.slice(0, 4) : d; };

  var ACTIONS = J('eq.actions', []), FMV = J('eq.fmv2018', {}), KINDS = J('eq.fundKinds', {}), DIVS = J('eq.dividends', []);
  var CG_FY = g('eq.cgFy', '');
  function save(){ s('eq.actions', JSON.stringify(ACTIONS)); s('eq.fmv2018', JSON.stringify(FMV)); s('eq.fundKinds', JSON.stringify(KINDS)); s('eq.dividends', JSON.stringify(DIVS)); }
  window.cgActions = function(){ return ACTIONS; };

  function stocks(){ return Array.isArray(window.PORT) ? window.PORT : (typeof PORT !== 'undefined' ? PORT : []); }
  function casH(){ return typeof CAS_H !== 'undefined' ? CAS_H : null; }
  function names(){
    var n = {}, isins = {}, h = casH();
    ((h && h.stocks) || []).forEach(function(x){ if(x.symbol){ n[x.symbol] = x.name || x.symbol; isins[x.symbol] = x.isin; } });
    ((h && h.funds) || []).forEach(function(x){ n[x.isin] = x.scheme || x.isin; });
    return { names: n, isins: isins };
  }
  function kinds(){
    var k = {}, h = casH();
    ((h && h.funds) || []).forEach(function(x){ var gk = window.EQ && EQ.capgains.fundKind(x.scheme); if(gk) k[x.isin] = gk; });
    Object.keys(KINDS).forEach(function(i){ k[i] = KINDS[i]; });
    return k;
  }
  function build(){
    var nm = names(), h = casH();
    return EQ.capgains.report(stocks(), (h && h.fundTxns) || [], { actions: ACTIONS, fmv: FMV, names: nm.names, isins: nm.isins, kinds: kinds(), dividends: DIVS });
  }
  window.cgReport = build;

  function curFy(){ return EQ.capgains.fyOf(new Date().toISOString().slice(0, 10)); }

  /* statement quantities that are a clean multiple of the entries */
  function suggestions(){
    var h = casH(); if(!h || !window.EQ || !EQ.portfolio) return [];
    var pos = EQ.portfolio.positions(EQ.capgains.applyActions(stocks(), ACTIONS)), out = [];
    (h.stocks || []).forEach(function(x){
      var p = pos.find(function(q){ return q.symbol === x.symbol; }); if(!p) return;
      var sg = EQ.capgains.suggestAction(p.qty, x.qty); if(sg) out.push({ symbol: x.symbol, mine: p.qty, theirs: x.qty, sg: sg });
    });
    return out;
  }
  window.cgSuggestions = suggestions;

  function renderCg(){
    var box = document.getElementById('cgBox'); if(!box) return;
    if(!window.EQ || !EQ.capgains){ box.innerHTML = '<h2><span>Capital Gains and Dividends</span></h2><div class="fold-sum">Loading\u2026</div>'; return; }
    var rep = build(), fys = rep.years.map(function(y){ return y.fy; });
    var now = curFy(); if(fys.indexOf(now) < 0) fys.unshift(now);
    Object.keys(rep.dividends).forEach(function(f){ if(fys.indexOf(f) < 0) fys.push(f); });
    fys.sort().reverse();
    if(fys.indexOf(CG_FY) < 0) CG_FY = fys[0];
    var y = rep.years.find(function(x){ return x.fy === CG_FY; }), d = rep.dividends[CG_FY];
    var st = y ? y.st111a.before + y.st111a.after : 0, lt = y ? y.lt112aTotal : 0;
    var sum = 'FY ' + CG_FY + ': short term ' + inr(st) + ' \u00b7 long term ' + inr(lt) + (d ? ' \u00b7 dividends ' + inr(d.total) : '');
    var h = '<h2><span>Capital Gains and Dividends</span></h2><div class="fold-sum" id="cgSum">' + esc(sum) + '</div><div class="cg-body">';
    h += '<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;"><label class="hint" for="cgFy" style="margin:0;">Financial Year</label><select id="cgFy" class="dd">' + fys.map(function(f){ return '<option' + (f === CG_FY ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select>'
      + '<button type="button" class="btn xs" id="btnCgXlsx">Download for the Return (Excel)</button></div>';
    if(y){
      var line = function(a, b, c){ return '<tr><td>' + a + '</td><td class="num">' + inr(b) + '</td>' + (c ? '<td class="hint">' + c + '</td>' : '<td></td>') + '</tr>'; };
      h += '<table class="tbl cgtbl"><tbody>'
        + (y.st111a.before ? line('Short Term, 111A, before 23-07-2024', y.st111a.before, '15%') : '')
        + line('Short Term, 111A' + (y.st111a.before ? ', from 23-07-2024' : ''), y.st111a.after, '20%')
        + (y.lt112a.before ? line('Long Term, 112A, before 23-07-2024', y.lt112a.before, '10%') : '')
        + line('Long Term, 112A' + (y.lt112a.before ? ', from 23-07-2024' : ''), y.lt112a.after, '12.5%')
        + line('112A After the ' + inr(y.exemption) + ' Exemption', y.lt112aTaxable, '')
        + (y.stSlab ? line('Short Term at the Slab Rate (Funds)', y.stSlab, 'Slab') : '')
        + (y.lt112.indexed ? line('Long Term, 112, Indexed (Funds)', y.lt112.indexed, '20%') : '')
        + (y.lt112.plain ? line('Long Term, 112 (Funds)', y.lt112.plain, '12.5%') : '')
        + '<tr class="cgtot"><td>Tax at These Rates, before Surcharge and Cess</td><td class="num">' + inr(y.tax) + '</td><td></td></tr>'
        + '</tbody></table>';
      h += '<details class="fold-mini"><summary>Sales Matched to Purchases (' + y.lots.length + ')</summary><div class="tblwrap"><table class="tbl"><thead><tr><th>Name</th><th>Bought</th><th>Sold</th><th class="num">Qty</th><th class="num">Gain</th><th>Term</th></tr></thead><tbody>'
        + y.lots.map(function(l){ return '<tr><td>' + esc(l.name) + (l.bonus ? ' <span class="tag">Bonus</span>' : '') + (l.needsFmv ? ' <span class="tag warn">2018 Value Needed</span>' : '') + '</td><td>' + dmy(l.buyDate) + '</td><td>' + dmy(l.sellDate) + '</td><td class="num">' + l.qty + '</td><td class="num ' + (l.gain < 0 ? 'neg' : 'pos') + '">' + inr(l.gain) + '</td><td>' + l.term + ' ' + l.section + '</td></tr>'; }).join('')
        + '</tbody></table></div></details>';
      var need = {}; y.lots.forEach(function(l){ if(l.grandfathered || l.needsFmv) need[l.key] = l.name; });
      var nk = Object.keys(need);
      if(nk.length) h += '<details class="fold-mini"' + (y.needsFmv ? ' open' : '') + '><summary>Market Value on 31-01-2018 (' + nk.length + ')</summary><div class="hint">For shares and equity funds bought on or before 31-01-2018: the highest price that day on the exchange (the NAV for a fund). The cost is then the higher of the actual cost and the lower of this value and the sale value.</div>'
        + nk.map(function(k){ return '<div class="row" style="gap:8px;align-items:center;margin:4px 0;"><span style="flex:1;">' + esc(need[k]) + '</span><input type="number" step="0.01" min="0" class="cg-fmv" data-k="' + esc(k) + '" value="' + (FMV[k] != null ? FMV[k] : '') + '" placeholder="\u20b9 per unit" style="width:120px;"></div>'; }).join('') + '</details>';
    } else {
      h += '<div class="hint">No sales in FY ' + esc(CG_FY) + '.</div>';
    }
    if(rep.guessedKinds.length || Object.keys(kinds()).length){
      var hh = casH(), funds = (hh && hh.funds) || [], kk = kinds();
      var fl = {}; funds.forEach(function(f){ fl[f.isin] = f.scheme; }); rep.guessedKinds.forEach(function(i){ if(!fl[i] && !/^[A-Z]{2,}$/.test(i)) fl[i] = i; });
      var keys = Object.keys(fl);
      if(keys.length) h += '<details class="fold-mini"><summary>Fund Types for Tax (' + keys.length + ')</summary><div class="hint">Taken from the scheme name. Equity: long term after 12 months. Debt bought from 01-04-2023: always the slab rate. Other (gold, international, older debt): long term after 24 months.</div>'
        + keys.map(function(i){ var v = kk[i] || 'equity'; return '<div class="row" style="gap:8px;align-items:center;margin:4px 0;"><span style="flex:1;">' + esc(fl[i]) + '</span><select class="dd cg-kind" data-i="' + esc(i) + '">' + [['equity', 'Equity'], ['debt', 'Debt'], ['other', 'Other']].map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'; }).join('') + '</details>';
    }
    h += '<details class="fold-mini"><summary>Dividends (' + (d ? d.rows.length : 0) + (d ? ', ' + inr(d.total) : '') + ')</summary>'
      + (d ? '<div class="tblwrap"><table class="tbl"><tbody>' + d.rows.map(function(r){ var ix = DIVS.indexOf(r); return '<tr><td>' + dmy(r.date) + '</td><td>' + esc(r.symbol) + '</td><td class="num">' + inr(Number(r.amount)) + '</td><td class="num hint">' + (r.tds ? 'TDS ' + inr(Number(r.tds)) : '') + '</td><td><button type="button" class="btn xs ghost cg-div-del" data-ix="' + ix + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>' : '')
      + '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px;"><input type="date" id="cgDivDate" style="width:150px;"><input id="cgDivSym" placeholder="Company" style="width:110px;"><input type="number" id="cgDivAmt" placeholder="Amount \u20b9" style="width:110px;"><input type="number" id="cgDivTds" placeholder="TDS \u20b9" style="width:90px;"><button type="button" class="btn xs" id="btnCgDiv">Add</button></div>'
      + '<div class="hint">From the bank statement or Form 26AS / AIS. Reported by period in Schedule OS.</div></details>';
    h += '</div>';
    box.innerHTML = h;
    if(typeof applyFolds === 'function') applyFolds(box.parentNode || box);
  }
  window.renderCg = renderCg;

  function renderActs(){
    var box = document.getElementById('actBox'); if(!box) return;
    if(!window.EQ || !EQ.capgains){ box.innerHTML = '<h2><span>Splits and Bonuses</span></h2><div class="fold-sum">Loading\u2026</div>'; return; }
    var sg = suggestions();
    var h = '<h2><span>Splits and Bonuses</span>' + (sg.length ? ' <span class="tag warn">' + sg.length + '</span>' : '') + '</h2><div class="fold-sum" id="actSum">' + (ACTIONS.length ? ACTIONS.length + ' recorded' : 'None recorded') + (sg.length ? ' \u00b7 ' + sg.length + ' to check against the statement' : '') + '</div><div>';
    h += sg.map(function(x){ return '<div class="hint act-sg">The statement holds <b>' + x.theirs + '</b> ' + esc(x.symbol) + ', your entries <b>' + x.mine + '</b>: a bonus of ' + x.sg.bonus.to + ':' + x.sg.bonus.from + ' or a split of ' + x.sg.split.from + ':' + x.sg.split.to + '? <button type="button" class="btn xs act-fill" data-s="' + esc(x.symbol) + '" data-bf="' + x.sg.bonus.from + '" data-bt="' + x.sg.bonus.to + '">Record It</button></div>'; }).join('');
    if(ACTIONS.length) h += '<div class="tblwrap"><table class="tbl"><tbody>' + ACTIONS.map(function(a, i){ return '<tr><td>' + esc(a.symbol) + '</td><td>' + (a.type === 'bonus' ? 'Bonus ' + a.to + ':' + a.from : 'Split ' + a.from + ':' + a.to) + '</td><td>' + dmy(a.date) + '</td><td><button type="button" class="btn xs ghost act-del" data-ix="' + i + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px;"><input id="actSym" placeholder="Symbol" style="width:100px;"><select id="actType" class="dd"><option value="bonus">Bonus</option><option value="split">Split</option></select>'
      + '<input type="number" id="actA" min="1" placeholder="New" style="width:64px;"><span>:</span><input type="number" id="actB" min="1" placeholder="Held" style="width:64px;"><input type="date" id="actDate" style="width:150px;"><button type="button" class="btn xs" id="btnActAdd">Add</button></div>'
      + '<div class="hint">Bonus 1:2 = one new share for every two held, at nil cost, acquired on the allotment date. Split 10:1 = face value ₹10 to ₹1, each share becomes ten, purchase dates kept. The quantities, average cost and capital gains all follow.</div></div>';
    box.innerHTML = h;
    if(typeof applyFolds === 'function') applyFolds(box.parentNode || box);
  }
  window.renderActs = renderActs;

  window.cgItems = function(){
    try{ var n = suggestions().length; return n ? [{ lvl: 'amber', go: 'portfolio', html: '<b>Splits and Bonuses</b> \u00b7 ' + n + ' holding' + (n === 1 ? '' : 's') + ' in the statement ' + (n === 1 ? 'is' : 'are') + ' a clean multiple of your entries.' }] : []; }catch(e){ return []; }
  };

  function refresh(){ save(); renderCg(); renderActs(); if(typeof renderPortfolio === 'function') try{ renderPortfolio(); }catch(e){} }

  document.addEventListener('change', function(ev){
    var t = ev.target;
    if(t.id === 'cgFy'){ CG_FY = t.value; s('eq.cgFy', CG_FY); renderCg(); }
    else if(t.classList && t.classList.contains('cg-fmv')){ var v = Number(t.value); if(v > 0) FMV[t.dataset.k] = v; else delete FMV[t.dataset.k]; save(); renderCg(); }
    else if(t.classList && t.classList.contains('cg-kind')){ KINDS[t.dataset.i] = t.value; save(); renderCg(); }
  });
  document.addEventListener('click', function(ev){
    var t = ev.target;
    if(t.closest('#btnCgXlsx')){
      var rep = build(), bytes = EQ.capgains.workbookBytes(rep, CG_FY);
      var nm = 'capital-gains-FY' + CG_FY + '.xlsx', type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      var blob = new Blob([bytes], { type: type }), file = null; try{ file = new File([blob], nm, { type: type }); }catch(e){}
      window.__cgLast = { name: nm, size: bytes.length };
      if(file && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: nm }).catch(function(){});
      else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nm; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
      return;
    }
    if(t.closest('#btnCgDiv')){
      var dd = document.getElementById('cgDivDate').value, sy = document.getElementById('cgDivSym').value.trim().toUpperCase(), am = Number(document.getElementById('cgDivAmt').value), td = Number(document.getElementById('cgDivTds').value) || 0;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(dd) || !sy || !(am > 0)){ alert('Give the date, the company and the amount.'); return; }
      DIVS.push({ date: dd, symbol: sy, amount: am, tds: td }); CG_FY = EQ.capgains.fyOf(dd); s('eq.cgFy', CG_FY); refresh(); return;
    }
    var dv = t.closest('.cg-div-del'); if(dv){ DIVS.splice(Number(dv.dataset.ix), 1); refresh(); return; }
    var fl = t.closest('.act-fill'); if(fl){ document.getElementById('actSym').value = fl.dataset.s; document.getElementById('actType').value = 'bonus'; document.getElementById('actA').value = fl.dataset.bt; document.getElementById('actB').value = fl.dataset.bf; document.getElementById('actDate').focus(); return; }
    var ad = t.closest('.act-del'); if(ad){ ACTIONS.splice(Number(ad.dataset.ix), 1); refresh(); return; }
    if(t.closest('#btnActAdd')){
      var sym = document.getElementById('actSym').value.trim().toUpperCase(), ty = document.getElementById('actType').value, A = Number(document.getElementById('actA').value), B = Number(document.getElementById('actB').value), dt = document.getElementById('actDate').value;
      if(!sym || !(A > 0) || !(B > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(dt)){ alert('Give the symbol, both numbers of the ratio and the date.'); return; }
      /* bonus A:B = A new for every B held → {to: A, from: B}; split A:B = old face value A to new B → {from: A, to: B} */
      ACTIONS.push(ty === 'bonus' ? { symbol: sym, type: 'bonus', to: A, from: B, date: dt } : { symbol: sym, type: 'split', from: A, to: B, date: dt });
      refresh(); return;
    }
  });
  /* build 63: drawn once the engine is ready, also when the app opens on Portfolio */
  (function wait(){ if(window.EQ && EQ.capgains && EQ.portfolio){ try{ renderCg(); renderActs(); }catch(e){} } else setTimeout(wait, 200); })();
})();
