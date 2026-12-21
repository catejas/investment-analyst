/* Build 62 (21-12-2026): alerts outside the app, as notifications on this
 * phone (web push; on an iPhone the app must be on the Home Screen).
 *
 * Privacy, since the repository is public: the list of companies to watch,
 * the targets and this phone's push address are sealed with the
 * repository's public key and kept as a GitHub Actions secret
 * (ALERTS_CONFIG), which only the alerts job can read. Nothing personal is
 * written to the repository or printed in its logs. The job runs twice a day
 * on the published figures and the news, and sends one notification when
 * something needs him. The signing key for the notifications (VAPID) is made
 * here, kept on this device and in the same secret. */
(function(){
  var g = function(k, d){ try{ var v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
  var s = function(k, v){ try{ localStorage.setItem(k, v); }catch(e){} };
  var esc = function(t){ return String(t == null ? '' : t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var b64u = function(buf){ var b = new Uint8Array(buf), t = ''; for(var i = 0; i < b.length; i++) t += String.fromCharCode(b[i]); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var unb64u = function(str){ str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while(str.length % 4) str += '='; var bin = atob(str), out = new Uint8Array(bin.length); for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  var b64 = function(u8){ var t = ''; for(var i = 0; i < u8.length; i++) t += String.fromCharCode(u8[i]); return btoa(t); };
  var repo = function(){ return typeof GH_REPO !== 'undefined' ? GH_REPO : 'catejas/investment-analyst'; };
  var token = function(){ return g('eq.ghToken', ''); };

  function gh(path, opts){
    opts = opts || {}; opts.headers = Object.assign({ Authorization: 'Bearer ' + token(), Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch('https://api.github.com' + path, opts).then(function(r){
      if(r.status === 204 || r.status === 201) return {};
      return r.json().catch(function(){ return {}; }).then(function(j){ if(!r.ok){ var e = new Error('GitHub said ' + r.status + (j && j.message ? ': ' + j.message : '')); e.status = r.status; throw e; } return j; });
    });
  }

  /* the signing key pair (P-256), made once on this device */
  function vapid(){
    var have = null; try{ have = JSON.parse(g('eq.alertVapid', 'null')); }catch(e){}
    if(have && have.publicKey && have.privateKey) return Promise.resolve(have);
    return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']).then(function(kp){
      return crypto.subtle.exportKey('jwk', kp.privateKey).then(function(j){
        var pub = new Uint8Array(65); pub[0] = 4; pub.set(unb64u(j.x), 1); pub.set(unb64u(j.y), 33);
        var v = { publicKey: b64u(pub), privateKey: j.d };
        s('eq.alertVapid', JSON.stringify(v)); return v;
      });
    });
  }
  window.alertVapid = vapid;

  /* what to watch: held, on the watchlist, and researched with a call */
  function items(){
    var by = {};
    var add = function(sym, kind, extra){ if(!sym) return; var x = by[sym] || (by[sym] = { s: sym, n: '', kinds: [] }); if(x.kinds.indexOf(kind) < 0) x.kinds.push(kind); Object.assign(x, extra || {}); };
    try{ (typeof PORT !== 'undefined' ? PORT : []).forEach(function(t){ add(t.symbol, 'held'); }); }catch(e){}
    try{ ((typeof CAS_H !== 'undefined' && CAS_H && CAS_H.stocks) || []).forEach(function(h){ if(h.symbol && h.qty > 0) add(h.symbol, 'held', { n: h.name || '' }); }); }catch(e){}
    try{ (typeof WATCH !== 'undefined' ? WATCH : []).forEach(function(w){ add(w.symbol, 'watch', { n: w.name || '' }); }); }catch(e){}
    try{ var c = typeof portCalls === 'function' ? portCalls() : {}; Object.keys(c).forEach(function(k){ add(k, 'call', { rating: c[k].rating, target: c[k].target, bear: c[k].bear }); }); }catch(e){}
    try{ var nm = window.__instNames || {}; Object.keys(by).forEach(function(k){ if(!by[k].n && nm[k]) by[k].n = nm[k]; }); }catch(e){}
    return Object.keys(by).sort().map(function(k){ return by[k]; });
  }
  window.alertItems = items;

  function config(sub, v){
    return { v: 1, made: new Date().toISOString(), sub: sub, vapid: { publicKey: v.publicKey, privateKey: v.privateKey, subject: 'https://catejas.github.io/investment-analyst/' },
      items: items(), want: { targets: true, news: true, flags: true } };
  }
  window.alertConfig = config;

  function putSecret(cfg){
    return gh('/repos/' + repo() + '/actions/secrets/public-key').then(function(pk){
      if(!window.sealBox) throw new Error('The sealing code did not load.');
      var sealed = window.sealBox(new TextEncoder().encode(JSON.stringify(cfg)), Uint8Array.from(atob(pk.key), function(c){ return c.charCodeAt(0); }));
      return gh('/repos/' + repo() + '/actions/secrets/ALERTS_CONFIG', { method: 'PUT', body: JSON.stringify({ encrypted_value: b64(sealed), key_id: pk.key_id }) });
    }).then(function(){ s('eq.alertsSent', String(Date.now())); s('eq.alertsCount', String(cfg.items.length)); });
  }
  window.alertPutSecret = putSecret;

  function why(e){
    if(e && (e.status === 403 || e.status === 404)) return 'The GitHub token on this device cannot set secrets. In GitHub \u2192 Settings \u2192 Developer settings \u2192 your token, give it \u201cSecrets: Read and write\u201d for the investment-analyst repository, then try again.';
    if(e && e.status === 401) return 'The GitHub token was refused. Save a fresh one under Fetched Data.';
    return (e && e.message) || String(e);
  }

  function standalone(){ try{ return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }catch(e){ return false; } }
  function canPush(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

  function turnOn(){
    var msg = document.getElementById('alertsMsg');
    var say = function(t){ if(msg) msg.textContent = t; };
    if(!token()){ say('Save your GitHub token first (Setup \u2192 Fetched Data): the alerts job is set up with it.'); return Promise.resolve(false); }
    if(!canPush()){ say(/iPhone|iPad/.test(navigator.userAgent) && !standalone() ? 'On an iPhone, open the app from its Home Screen icon (Share \u2192 Add to Home Screen) to allow notifications.' : 'This browser cannot receive notifications.'); return Promise.resolve(false); }
    say('Asking for permission\u2026');
    return Notification.requestPermission().then(function(p){
      if(p !== 'granted') throw Object.assign(new Error('Notifications were not allowed. Allow them for this app in the phone\u2019s Settings, then try again.'), { plain: true });
      return Promise.all([vapid(), navigator.serviceWorker.ready]);
    }).then(function(r){
      var v = r[0], reg = r[1];
      return reg.pushManager.getSubscription().then(function(old){
        if(old && old.options && old.options.applicationServerKey && b64u(old.options.applicationServerKey) !== v.publicKey) return old.unsubscribe().then(function(){ return null; });
        return old;
      }).then(function(old){ return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(v.publicKey) }); })
        .then(function(sub){ say('Sealing the list and saving it to GitHub\u2026'); return putSecret(config(sub.toJSON(), v)); });
    }).then(function(){ s('eq.alertsOn', 'on'); say('Alerts are on: ' + g('eq.alertsCount', '0') + ' companies, checked at about 9 am and 6 pm.'); paint(); return true; },
      function(e){ say(e.plain ? e.message : why(e)); return false; });
  }
  window.alertsTurnOn = turnOn;

  function update(){
    var msg = document.getElementById('alertsMsg');
    return Promise.all([vapid(), navigator.serviceWorker.ready.then(function(r){ return r.pushManager.getSubscription(); })]).then(function(r){
      if(!r[1]) return turnOn();
      return putSecret(config(r[1].toJSON(), r[0])).then(function(){ if(msg) msg.textContent = 'The alert list is updated: ' + g('eq.alertsCount', '0') + ' companies.'; paint(); });
    }).catch(function(e){ if(msg) msg.textContent = why(e); });
  }
  window.alertsUpdate = update;

  function test(){
    var msg = document.getElementById('alertsMsg');
    return gh('/repos/' + repo() + '/actions/workflows/alerts.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { test: 'yes' } }) })
      .then(function(){ if(msg) msg.textContent = 'A test notification is on its way (about a minute).'; }, function(e){ if(msg) msg.textContent = why(e); });
  }
  function off(){
    var msg = document.getElementById('alertsMsg');
    var p = navigator.serviceWorker && navigator.serviceWorker.ready ? navigator.serviceWorker.ready.then(function(r){ return r.pushManager.getSubscription(); }).then(function(sub){ return sub && sub.unsubscribe(); }).catch(function(){}) : Promise.resolve();
    return p.then(function(){ return token() ? gh('/repos/' + repo() + '/actions/secrets/ALERTS_CONFIG', { method: 'DELETE' }).catch(function(){}) : null; })
      .then(function(){ s('eq.alertsOn', 'off'); if(msg) msg.textContent = 'Alerts are off, and the sealed list is removed from GitHub.'; paint(); });
  }

  function paint(){
    var box = document.getElementById('alertsBox'); if(!box) return;
    var on = g('eq.alertsOn', 'off') === 'on', sent = Number(g('eq.alertsSent', '0')), n = items().length;
    box.innerHTML = '<h3 style="margin:14px 0 4px;font-size:14px;">Alerts on This Phone</h3>'
      + '<p class="hint" style="margin-top:0">A notification when a company you hold, watch or researched passes its target or bear case, shows a new red flag, or is in the news. Checked at about 9 am and 6 pm, even when the app is closed. The list is sealed and kept as a GitHub secret, never in the public repository.</p>'
      + '<div class="hint">' + (on ? 'On \u00b7 ' + esc(g('eq.alertsCount', '0')) + ' companies' + (sent ? ' \u00b7 list saved ' + new Date(sent).toLocaleDateString('en-GB').replace(/\//g, '-') : '') : 'Off') + ' \u00b7 ' + n + ' companies to watch now</div>'
      + '<div class="btnrow" style="flex-wrap:wrap;">' + (on ? '<button type="button" class="btn sm" id="btnAlertsUpdate">Update the List</button><button type="button" class="btn sm" id="btnAlertsTest">Send a Test</button><button type="button" class="btn sm ghost" id="btnAlertsOff">Turn Off</button>' : '<button type="button" class="btn sm pri" id="btnAlertsOn">Turn On Alerts</button>') + '</div>'
      + '<div class="hint" id="alertsMsg" style="margin-top:6px;"></div>';
  }
  window.paintAlerts = paint;

  /* the list follows the portfolio: re-sealed at most once a day when it changed */
  window.alertItemsNeedUpdate = function(){ return g('eq.alertsOn', 'off') === 'on' && String(items().length) !== g('eq.alertsCount', ''); };
  window.alertsItems = function(){
    try{ return window.alertItemsNeedUpdate() ? [{ lvl: 'blue', go: 'setup', html: '<b>Alerts</b> \u00b7 the companies you hold or watch changed: Setup \u2192 Alerts \u2192 Update the List.' }] : []; }catch(e){ return []; }
  };

  document.addEventListener('click', function(ev){
    var t = ev.target; if(!t || !t.closest) return;
    if(t.closest('#btnAlertsOn')){ turnOn(); return; }
    if(t.closest('#btnAlertsUpdate')){ update(); return; }
    if(t.closest('#btnAlertsTest')){ test(); return; }
    if(t.closest('#btnAlertsOff')){ if(window.confirm('Turn alerts off on this phone and remove the sealed list from GitHub?')) off(); return; }
  });
  function place(){ var sb = document.getElementById('safetyBox'); if(sb && !document.getElementById('alertsBox')){ var d = document.createElement('div'); d.id = 'alertsBox'; sb.insertAdjacentElement('afterend', d); } paint(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
})();
