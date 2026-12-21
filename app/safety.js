/* Build 58 (Tejas, 21-12-2026, item 2 of doc 67): data safety.
 *
 * Everything lives on the phone, so a lost or reset phone loses it. This file
 * adds, beside the manual Back Up & Restore that was already there:
 *   - the storage status (whether the browser has promised to keep it);
 *   - backups encrypted with a passphrase (AES-GCM, key from PBKDF2-SHA-256,
 *     250,000 rounds), so a backup file or copy is unreadable without it;
 *   - an automatic weekly backup, encrypted, to a secret GitHub gist of
 *     Tejas's own (needs his GitHub token with "Gists: write"), and restore
 *     from it on a new phone;
 *   - a Needs Attention reminder when the last backup is more than 14 days old.
 *
 * Loaded after the page script; it uses its globals (get, set, $, esc,
 * backupObject, restoreObject, dmyTs, ghToken). The passphrase and the gist id
 * stay on the device and are never put in a backup. */
(function(){
  'use strict';
  var KDF_ROUNDS = 250000, GIST_FILE = 'investment-analyst-backup.json', GIST_DESC = 'Investment Analyst encrypted backup';
  var AUTO_EVERY = 7 * 864e5, REMIND_AFTER = 14 * 864e5;
  var enc = new TextEncoder(), dec = new TextDecoder();
  var b64 = function(u8){ var s = ''; for(var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  var unb64 = function(s){ var b = atob(s), u = new Uint8Array(b.length); for(var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

  function keyFrom(pass, salt){
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function(k){
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: KDF_ROUNDS, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); });
  }
  function encryptBackup(obj, pass){
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return keyFrom(pass, salt).then(function(k){ return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc.encode(JSON.stringify(obj))); })
      .then(function(ct){ return { kind: 'investment-analyst-backup-enc', v: 1, at: new Date().toISOString(), kdf: 'PBKDF2-SHA256', rounds: KDF_ROUNDS,
        salt: b64(salt), iv: b64(iv), data: b64(new Uint8Array(ct)) }; });
  }
  function decryptBackup(o, pass){
    if(!o || o.kind !== 'investment-analyst-backup-enc') return Promise.reject(new Error('not an encrypted backup'));
    return keyFrom(pass, unb64(o.salt)).then(function(k){ return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, k, unb64(o.data)); })
      .then(function(pt){ return JSON.parse(dec.decode(pt)); }, function(){ throw new Error('The passphrase does not open this backup.'); });
  }
  window.encryptBackup = encryptBackup; window.decryptBackup = decryptBackup;

  var pass = function(){ return get('eq.backupPass', '') || ''; };
  var lastBackup = function(){ return Number(get('eq.lastBackup', '0')) || 0; };
  var noteBackup = function(how){ set('eq.lastBackup', String(Date.now())); set('eq.lastBackupHow', how); paint(); };
  window.noteBackup = noteBackup;

  /* ---------- the gist ---------- */
  function gh(path, opts){
    var t = ghToken(); if(!t) return Promise.reject(new Error('Add your GitHub token on Setup first (with "Gists: read and write").'));
    opts = opts || {}; opts.headers = Object.assign({ 'Authorization': 'Bearer ' + t, 'Accept': 'application/vnd.github+json' }, opts.headers || {});
    return fetch('https://api.github.com' + path, opts).then(function(r){
      if(r.status === 401 || r.status === 403) throw new Error('GitHub refused (' + r.status + '): the token needs "Gists: read and write".');
      if(!r.ok) throw new Error('GitHub said ' + r.status);
      return r.status === 204 ? null : r.json(); });
  }
  function findGist(){
    var id = get('eq.gistId', ''); if(id) return Promise.resolve(id);
    return gh('/gists?per_page=100').then(function(list){ var g = (list || []).filter(function(x){ return x.description === GIST_DESC && x.files && x.files[GIST_FILE]; })[0];
      if(g){ set('eq.gistId', g.id); return g.id; } return null; });
  }
  function backupToGist(){
    if(!pass()) return Promise.reject(new Error('Set a backup passphrase first: the copy on GitHub is always encrypted.'));
    var body;
    return encryptBackup(backupObject(), pass()).then(function(e){ body = JSON.stringify(e); return findGist(); }).then(function(id){
      var files = {}; files[GIST_FILE] = { content: body };
      return id ? gh('/gists/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files: files }) })
        : gh('/gists', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: GIST_DESC, public: false, files: files }) })
          .then(function(g){ set('eq.gistId', g.id); return g; });
    }).then(function(){ set('eq.lastAutoBackup', String(Date.now())); noteBackup('GitHub'); return true; });
  }
  function restoreFromGist(){
    var p = pass() || window.prompt('The passphrase of your GitHub backup:') || '';
    if(!p) return Promise.reject(new Error('No passphrase given.'));
    return findGist().then(function(id){ if(!id) throw new Error('No Investment Analyst backup was found in your GitHub gists.'); return gh('/gists/' + id); })
      .then(function(g){ var f = g.files[GIST_FILE]; if(!f) throw new Error('The backup file is missing from the gist.');
        return f.truncated ? fetch(f.raw_url).then(function(r){ return r.json(); }) : JSON.parse(f.content); })
      .then(function(o){ return decryptBackup(o, p); })
      .then(function(obj){ var r = restoreObject(obj); if(!r.ok) throw new Error(r.why); if(!pass()) set('eq.backupPass', p); return r; });
  }
  window.backupToGist = backupToGist; window.restoreFromGist = restoreFromGist;

  /* Weekly, on opening the app, when switched on. Never under browser tests unless asked. */
  function autoBackup(){
    if(get('eq.autoBackup', '') !== 'on' || !ghToken() || !pass()) return;
    if(navigator.webdriver && get('eq.safetyTest', '') !== 'on') return;
    if(Date.now() - (Number(get('eq.lastAutoBackup', '0')) || 0) < AUTO_EVERY) return;
    backupToGist().catch(function(e){ set('eq.autoBackupError', String(e.message || e)); paint(); });
  }

  /* ---------- Needs Attention ---------- */
  window.safetyItems = function(){
    var n = 0; try{ n = window.EQLib ? EQLib.all().length : 0; }catch(e){}
    if(!n) return [];
    var last = lastBackup(), age = last ? Date.now() - last : Infinity;
    if(age < REMIND_AFTER) return [];
    return [{ lvl: 'amber', html: '<b>Back up</b> · ' + (last ? 'the last backup was ' + Math.floor(age / 864e5) + ' days ago' : 'nothing has been backed up yet')
      + '. Everything lives on this phone; a backup keeps it if the phone is lost or reset.', go: 'setup' }];
  };

  /* ---------- Setup ---------- */
  function paint(){
    var box = $('#safetyBox'); if(!box) return;
    var last = lastBackup(), err = get('eq.autoBackupError', '');
    box.innerHTML = '<h3 style="margin:14px 0 4px;font-size:14px;">Keep It Safe</h3>'
      + '<p class="hint" id="safetyStorage" style="margin-top:0">Checking whether the phone keeps this app\u2019s data\u2026</p>'
      + '<p class="hint">Last backup: <b>' + (last ? esc(dmyTs(last)) + ' (' + esc(get('eq.lastBackupHow', 'file')) + ')' : 'never') + '</b>.</p>'
      + '<label class="hint" for="bkPass" style="display:block;margin:6px 0 2px;">Backup passphrase (kept on this phone, never in a backup; you need it to restore on another phone)</label>'
      + '<div class="grid2" style="grid-template-columns:1fr auto;"><input type="password" id="bkPass" placeholder="' + (pass() ? 'Set (type to change)' : 'Choose a passphrase') + '" autocomplete="new-password" style="margin:0;">'
      + '<button class="btn sm" id="btnBkPass" style="margin:0;">Save</button></div>'
      + '<label class="hint" style="display:flex;gap:8px;align-items:center;margin:10px 0 4px;"><input type="checkbox" id="bkAuto"' + (get('eq.autoBackup', '') === 'on' ? ' checked' : '') + ' style="width:auto;margin:0;"> Back up automatically every week to a secret gist on my GitHub, encrypted</label>'
      + '<div class="grid2"><button class="btn sm" id="btnBkGist" style="margin:0;">Back up to GitHub now</button><button class="btn sm" id="btnBkGistRestore" style="margin:0;">Restore from GitHub</button></div>'
      + '<p class="hint" style="margin-top:6px;">Backing up to a file uses the passphrase too, when one is set. The GitHub copy needs your token (Setup \u2192 Market Data) with \u201CGists: read and write\u201D.</p>'
      + (err ? '<p class="note">The last automatic backup failed: ' + esc(err) + '</p>' : '')
      + '<div class="hint" id="safetyMsg"></div>';
    try{ if(navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(function(p){
      var el = $('#safetyStorage'); if(!el) return;
      (navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve({})).then(function(e){
        el.innerHTML = p ? 'The phone has promised to keep this app\u2019s data' + (e.usage ? ' (' + (e.usage / 1048576).toFixed(1) + ' MB)' : '') + '.'
          : 'The phone has <b>not</b> promised to keep this app\u2019s data. Add the app to the Home Screen and back up regularly.'; }); }); }catch(e){}
  }
  window.paintSafety = paint;
  var msg = function(t){ var m = $('#safetyMsg'); if(m) m.textContent = t; };

  document.addEventListener('click', function(ev){
    var t = ev.target; if(!t || !t.closest) return;
    if(t.closest('#btnBkPass')){ var v = ($('#bkPass').value || ''); if(v.length < 8){ alert('Use at least 8 characters.'); return; }
      set('eq.backupPass', v); $('#bkPass').value = ''; paint(); msg('Passphrase saved on this phone. Write it down: a backup cannot be opened without it.'); return; }
    if(t.closest('#btnBkGist')){ msg('Backing up to GitHub\u2026'); backupToGist().then(function(){ set('eq.autoBackupError', ''); paint(); msg('Backed up, encrypted, to your secret gist.'); }, function(e){ msg(e.message || String(e)); }); return; }
    if(t.closest('#btnBkGistRestore')){ msg('Restoring from GitHub\u2026'); restoreFromGist().then(function(r){ msg('Restored: ' + r.added + ' records added, ' + r.kept + ' already here.'); try{ renderReportPage(); }catch(e){} }, function(e){ msg(e.message || String(e)); }); return; }
  }, true);
  document.addEventListener('change', function(ev){
    if(ev.target && ev.target.id === 'bkAuto'){ set('eq.autoBackup', ev.target.checked ? 'on' : ''); if(ev.target.checked && !pass()) msg('Set a passphrase too: the automatic copy is always encrypted.'); }
  });

  /* The file backup: encrypted when a passphrase is set; remembered either way.
     Runs before the page script's own handler, which then shares the file. */
  document.addEventListener('click', function(ev){
    var t = ev.target; if(!t || !t.closest || !t.closest('#btnBackup')) return;
    noteBackup('file');
    if(!pass() || window.__plainBackup) return;
    ev.stopImmediatePropagation(); ev.preventDefault();
    var nm = 'investment-analyst-backup-' + dmyTs(Date.now()).replace(/[^0-9-]/g, '').slice(0, 10) + '.enc.json';
    encryptBackup(backupObject(), pass()).then(function(o){
      var blob = new Blob([JSON.stringify(o)], { type: 'application/json' }), file = null;
      try{ file = new File([blob], nm, { type: 'application/json' }); }catch(e){}
      if(file && navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: nm }).catch(function(){});
      else { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nm; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
      if($('#backupMsg')) $('#backupMsg').textContent = 'Encrypted backup saved to ' + nm + '. Keep the passphrase: it is needed to restore.';
    });
  }, true);

  /* Restoring a file: an encrypted one asks for its passphrase. */
  var rf = $('#restoreFile');
  if(rf) rf.addEventListener('change', function(ev){
    var f = this.files && this.files[0]; if(!f) return;
    var input = this;
    f.text().then(function(txt){
      var o; try{ o = JSON.parse(txt); }catch(e){ return; }
      if(!o || o.kind !== 'investment-analyst-backup-enc') return;   /* a plain file: the page script restores it */
      var p = pass() || window.prompt('The passphrase of this backup:') || '';
      decryptBackup(o, p).then(function(obj){ var r = restoreObject(obj);
        if($('#backupMsg')) $('#backupMsg').textContent = r.ok ? 'Restored: ' + r.added + ' records added, ' + r.kept + ' already here, ' + r.settings + ' settings.' : r.why;
        if(r.ok){ try{ renderReportPage(); }catch(e){} } }, function(e){ if($('#backupMsg')) $('#backupMsg').textContent = e.message; });
    });
    void input; void ev;
  });

  paint();
  setTimeout(autoBackup, 4000);
})();
