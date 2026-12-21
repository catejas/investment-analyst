/* Build 62 (21-12-2026): fewer steps per research.
 *
 * After research is saved, the app looks for what is still thin and offers the
 * follow-up at once — no hunting for the record. With "Run Follow-Ups Through
 * the API" on (Setup, needs his own key), the follow-up is sent straight to
 * the model with web search, the reply is read into the import box, and only
 * the review and one tap on Save are left. The first research itself stays
 * copy-and-paste (his decision): the API is used for follow-ups only.
 * Classic script: nothing here touches EQ at load. */
(function(){
  var g = function(k, d){ try{ var v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
  var s = function(k, v){ try{ localStorage.setItem(k, v); }catch(e){} };
  var ROUNDS = {};                      /* follow-up rounds offered per record, this session */
  var MAX_ROUNDS = 2;

  function apiOn(){ return g('eq.apiFollow', 'off') === 'on' && !!g('eq.key', ''); }
  window.flowApiOn = apiOn;

  /* the text of a reply: every text block, in order */
  function replyText(j){ return ((j && j.content) || []).filter(function(b){ return b && b.type === 'text'; }).map(function(b){ return b.text; }).join('\n'); }
  window.flowReplyText = replyText;

  function runApi(prompt){
    var key = g('eq.key', ''), model = g('eq.model', '') || 'claude-sonnet-5-5';
    var searches = parseInt(g('eq.searches', '8'), 10) || 8;
    return fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: model, max_tokens: 16000, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: Math.min(15, searches) }],
        messages: [{ role: 'user', content: prompt }] })
    }).then(function(r){ return r.json().then(function(j){ if(!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status)); return j; }); });
  }
  window.flowRunApi = runApi;

  function toImport(text){
    var card = document.getElementById('importCard'), ta = document.getElementById('importText');
    if(!card || !ta) return false;
    card.classList.remove('hidden'); ta.value = text; ta.classList.add('armed');
    var go = document.getElementById('btnDoImport'); if(go) go.click();
    try{ card.scrollIntoView({ block: 'start' }); }catch(e){}
    return true;
  }

  function status(msg){
    var el = document.getElementById('flowStatus');
    if(!el){ el = document.createElement('div'); el.id = 'flowStatus'; el.className = 'flow-status'; document.body.appendChild(el); }
    el.textContent = msg; el.hidden = !msg;
  }
  window.flowStatus = status;

  /* rec: the saved record ({ id, kind, company, sector, data }) */
  function offerGaps(rec){
    if(!rec || !rec.data || !window.EQ || !EQ.completeness) return null;
    var text = null; try{ text = EQ.completeness.topUpPrompt(rec.data); }catch(e){ text = null; }
    if(!text) return null;
    var id = rec.id || 'x'; ROUNDS[id] = (ROUNDS[id] || 0) + 1;
    if(ROUNDS[id] > MAX_ROUNDS) return null;
    var what = rec.kind === 'company' ? (rec.company || 'this company') : ('the ' + (rec.sector || 'sector') + ' study');
    var thin = 0; try{ var c = EQ.completeness.completeness(rec.data); thin = (c && (c.thin || c.missing || [])).length || 0; }catch(e){}
    var gaps = thin ? thin + ' item' + (thin === 1 ? '' : 's') : 'Some items';
    if(apiOn()){
      if(!window.confirm(gaps + ' in ' + what + ' are still thin.\n\nRun the follow-up now through your API key? The reply comes back to the import box for you to review and save.')) return 'declined';
      status('Follow-up for ' + what + ': asking the model\u2026');
      runApi(text).then(function(j){
        var t = replyText(j); status('');
        if(!t || t.indexOf('{') < 0){ alert('The follow-up came back without a data block. Copy the prompt instead (Copy Follow-Up Prompt).'); return; }
        toImport(t);
      }, function(e){ status(''); alert('The follow-up could not be run: ' + e.message + '\n\nThe prompt is still available: Copy Follow-Up Prompt.'); });
      return 'api';
    }
    if(!window.confirm(gaps + ' in ' + what + ' are still thin.\n\nCopy the follow-up prompt now? Paste it into the same chat as the research, and bring the reply back with Import.')) return 'declined';
    if(typeof copyTopUp === 'function') copyTopUp(rec.data, what);
    return 'copied';
  }
  window.flowOfferGaps = offerGaps;
  /* under browser tests only when asked (eq.flowTest=on), like the app's other background offers */
  window.flowAfterSave = function(rec){
    if(navigator.webdriver && g('eq.flowTest', 'off') !== 'on') return;
    setTimeout(function(){ try{ offerGaps(rec); }catch(e){} }, 60);
  };

  /* the Setup switch, placed after the key fields */
  function placeSwitch(){
    var key = document.getElementById('key'); if(!key || document.getElementById('apiFollow')) return;
    var wrap = document.createElement('div'); wrap.className = 'flow-switch';
    wrap.innerHTML = '<label style="display:flex;gap:8px;align-items:center;margin-top:12px;"><input type="checkbox" id="apiFollow"' + (g('eq.apiFollow', 'off') === 'on' ? ' checked' : '') + '> <span>Run Follow-Ups Through the API</span></label>'
      + '<p class="note" style="margin-top:4px;">After research is saved, its follow-up for the thin items goes straight to the model with web search, and the reply comes back to the import box. The first research stays copy-and-paste.</p>';
    var after = document.getElementById('model'); (after || key).insertAdjacentElement('afterend', wrap);
    document.getElementById('apiFollow').addEventListener('change', function(){ s('eq.apiFollow', this.checked ? 'on' : 'off'); });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', placeSwitch); else placeSwitch();
})();
