#!/usr/bin/env python3
"""Build 52: bring the IPO Analyst v4.6 into Investment Analyst as ipo/.

Reads the unpacked package (argv[1]) and writes ipo/index.html, render.js,
docs.js, protocol.md and README.md into the repo (argv[2]). The page keeps
every feature of the IPO app; what changes is the frame around it: the
app's header with a back button, the lavender IPO colour, the bottom bar,
the shared App Lock, the shared service worker, icons and PDF libraries,
and links from the main app (#analyse, #report, #score, #setup, #rec=<id>,
#doc=<kind>&id=<id>&lang=en|gu). Run again from the package to rebuild."""
import sys, os, re, shutil

SRC, DST = sys.argv[1], os.path.join(sys.argv[2], 'ipo')
BUILD = sys.argv[3]
os.makedirs(DST, exist_ok=True)

def rep(s, old, new, count=1):
    assert old in s, 'missing: ' + old[:70]
    return s.replace(old, new, count)

for f in ['render.js', 'docs.js', 'protocol.md']:
    shutil.copy(os.path.join(SRC, f), os.path.join(DST, f))
shutil.copy(os.path.join(SRC, 'README.md'), os.path.join(DST, 'README-IPO-Analyst-v4.6.md'))

r = open(os.path.join(DST, 'render.js'), encoding='utf-8').read()
r = rep(r, 'IPO Analyst — document renderer', 'Investment Analyst, IPO Research — document renderer (from IPO Analyst v4.6)')
open(os.path.join(DST, 'render.js'), 'w', encoding='utf-8').write(r)

s = open(os.path.join(SRC, 'index.html'), encoding='utf-8').read()

# ---- head ---------------------------------------------------------------
s = rep(s, '<title>IPO Analyst — Institutional Research</title>', '<title>IPO Research — Investment Analyst</title>')
s = rep(s, '<meta name="apple-mobile-web-app-title" content="IPO Analyst">', '<meta name="apple-mobile-web-app-title" content="Investment Analyst">')
s = rep(s, '<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="../manifest.webmanifest">')
s = rep(s, '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">', '<link rel="apple-touch-icon" href="../icons/apple-touch-icon.png">')
s = rep(s, '<link rel="icon" href="icons/icon-192.png">', '<link rel="icon" href="../icons/favicon.png">')
LOCK_HEAD = r'''<script>
/* Investment Analyst: App Lock. The lock screen lives on the main page; this
   page sends you there when the lock is on and this visit has not been
   unlocked, or after 5 minutes away, and you come back here once unlocked. */
(function(){
  try{
    if(navigator.webdriver && localStorage.getItem('eq.lockTest') !== 'on') return;
    if(!localStorage.getItem('eq.lock')) return;
    var AFTER = 5 * 60 * 1000;
    function need(){
      var u = +sessionStorage.getItem('ia.unlockedAt') || 0, h = +sessionStorage.getItem('ia.hiddenAt') || 0;
      return !u || (h && Date.now() - h >= AFTER);
    }
    function go(){ document.documentElement.style.visibility = 'hidden';
      location.replace('../index.html?next=' + encodeURIComponent('ipo/index.html' + location.hash)); }
    if(need()){ go(); return; }
    sessionStorage.removeItem('ia.hiddenAt');
    document.addEventListener('visibilitychange', function(){
      if(document.visibilityState === 'hidden') sessionStorage.setItem('ia.hiddenAt', String(Date.now()));
      else if(need()) go(); else sessionStorage.removeItem('ia.hiddenAt');
    });
  }catch(e){}
})();
</script>
'''
s = rep(s, '<style>\n/* ── Navy & gold design system', LOCK_HEAD + '<style>\n/* ── Navy & gold design system')
s = rep(s, '<script>window.APP_BUILD="2026.11.19.1";</script>', '<script>window.APP_BUILD="' + BUILD + '";</script>')

FRAME_CSS = r'''
/* ===== Investment Analyst frame (build 52): the app's header, the IPO
   colour (lavender), sub-page chips and the bottom bar. ===== */
:root{ --ia-bg:#2E2452; --ia-ink:#E2D6FF; --ia-soft:#261F45; --ia-line:#5A4A93; --ia-acc:#B79CF7; --ia-on:#0B1F3B; }
@media (prefers-color-scheme: light){ :root{ --ia-bg:#EEE7FD; --ia-ink:#5B21B6; --ia-soft:#F7F3FE; --ia-line:#D6C6F7; --ia-acc:#7C4BDD; --ia-on:#FFFFFF; } }
header.ia-top{background:var(--ia-bg)!important;color:var(--ia-ink);border-bottom:1px solid var(--ia-line);}
header.ia-top .in{display:block;}
.ia-row{display:flex;align-items:center;gap:10px;}
.ia-back{flex:0 0 auto;width:38px;height:38px;border-radius:12px;border:1px solid var(--ia-line);background:var(--ia-soft);color:var(--ia-ink);font-size:22px;line-height:1;cursor:pointer;}
.ia-logo{width:34px;height:34px;border-radius:9px;flex:0 0 auto;}
.ia-t{min-width:0;flex:1;}
.ia-crumb{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ia-ink);opacity:.8;}
.ia-t h1{margin:0;font-size:19px;line-height:1.2;color:var(--ia-ink);}
.ia-t .sub{font-size:11.5px;color:var(--ia-ink);opacity:.75;}
header.ia-top nav{display:flex;gap:6px;margin-top:10px;overflow-x:auto;}
header.ia-top nav button{flex:1 0 auto;border-radius:999px;border:1px solid var(--ia-line);background:var(--ia-soft);color:var(--ia-ink);font-size:13px;font-weight:600;padding:7px 12px;}
header.ia-top nav button.on{background:var(--ia-acc);border-color:var(--ia-acc);color:var(--ia-on);}
.wrap{padding-bottom:calc(84px + env(safe-area-inset-bottom));}
.ia-bottom{position:fixed;left:0;right:0;bottom:0;z-index:40;display:flex;justify-content:space-around;background:var(--bg2);border-top:1px solid var(--line);padding:6px 6px calc(6px + env(safe-area-inset-bottom));}
.ia-bottom a{flex:1;text-align:center;font-size:11.5px;font-weight:600;color:var(--ink2);text-decoration:none;padding:6px 2px;border-radius:10px;}
.ia-bottom a b{display:block;font-size:18px;line-height:1.1;}
#preview{z-index:60;}
'''
s = rep(s, '.footer{font-size:11.5px;', FRAME_CSS + '.footer{font-size:11.5px;')

# ---- header ---------------------------------------------------------------
old_head = s[s.index('<header>'):s.index('</header>') + len('</header>')]
new_head = '''<header class="ia-top">
 <div class="in">
  <div class="ia-row">
    <button type="button" class="ia-back" id="iaBack" aria-label="Back">&#8249;</button>
    <img class="ia-logo" src="../icons/icon-192.png" alt="">
    <div class="ia-t">
      <div class="ia-crumb">IPO Research</div>
      <h1 id="iaTitle">Find &amp; Analyse IPOs</h1>
      <div class="sub">IPO company research &middot; EN / ગુજરાતી</div>
    </div>
  </div>
  <nav>
    <button class="on" data-tab="analyse">Analyse</button>
    <button data-tab="report">Reports</button>
    <button data-tab="score">Score Card</button>
    <button data-tab="setup">Settings</button>
  </nav>
 </div>
</header>'''
s = s.replace(old_head, new_head, 1)

# ---- footer and bottom bar ---------------------------------------------------
s = rep(s, '    IPO Analyst <span id="verApp">v4.6</span> &middot; Framework <span id="verFw">v4.6</span> &middot; Build <span id="verBuild">-</span><br>',
        '    Investment Analyst &middot; IPO Research (IPO Analyst <span id="verApp">v4.6</span>) &middot; Framework <span id="verFw">v4.6</span> &middot; Build <span id="verBuild">-</span><br>')
s = rep(s, "+'<h1>'+esc(formVals().company||'IPO Report')+'</h1><small>Generated by IPO Analyst · '",
        "+'<h1>'+esc(formVals().company||'IPO Report')+'</h1><small>Generated by Investment Analyst · '")
s = rep(s, '> The IPO Analyst app turns that block', '> The Investment Analyst app turns that block')

BOTTOM = '''
<nav class="ia-bottom" aria-label="Investment Analyst">
  <a href="../index.html#home" data-ia="home"><b>&#8962;</b>Home</a>
  <a href="../index.html#reports" data-ia="reports"><b>&#9636;</b>Reports</a>
  <a href="../index.html#portfolio" data-ia="portfolio"><b>&#9673;</b>Portfolio</a>
  <a href="../index.html#setup" data-ia="setup"><b>&#9881;</b>Setup</a>
</nav>
'''
s = rep(s, '<div id="preview" class="hidden" role="dialog"', BOTTOM + '<div id="preview" class="hidden" role="dialog"')

# ---- shared libraries, no own service worker --------------------------------
s = rep(s, '<script src="vendor/html2canvas.min.js"></script>\n<script src="vendor/jspdf.umd.min.js"></script>',
        '<script src="../vendor/html2canvas.min.js"></script>\n<script src="../vendor/jspdf.umd.min.js"></script>')
i = s.index("/* ============================== service worker ================== */")
j = s.index("/* ---------- first draw, once every helper above exists ---------- */")
s = s[:i] + "/* service worker: the main app's sw.js (one level up) caches this page too */\n\n" + s[j:]
s = rep(s, "var mine = ks.filter(function(k){ return /^ipo-analyst-/.test(k); });",
        "var mine = ks.filter(function(k){ return /^equity-analyst-/.test(k); });")

# the hosted-protocol link: default to this page's own folder
s = rep(s, "var payload = buildPrompt(), mode = get('ipo.mode','full'), base = get('ipo.base','');",
        "var payload = buildPrompt(), mode = get('ipo.mode','full'), base = get('ipo.base','') || location.href.replace(/[#?].*$/, '').replace(/\\/[^\\/]*$/, '');")

# ---- routes from the main app -----------------------------------------------
ROUTER = r'''
/* ===== Investment Analyst: sub-pages and links from the main app (build 52) =====
   #analyse #report #score #setup open a sub-page; #rec=<id> opens a saved
   analysis on Reports; #doc=<inst|report|exec|score|visual|all>&id=<id>&lang=en|gu
   opens it and builds that document. */
var IA_TITLES = { analyse:'Find & Analyse IPOs', report:'IPO Research Reports', score:'IPO Score Card', setup:'IPO Settings' };
function iaTitle(t){ var h = document.getElementById('iaTitle'); if(h) h.textContent = IA_TITLES[t] || IA_TITLES.analyse; }
$$('header.ia-top nav button').forEach(function(b){
  b.addEventListener('click', function(){
    iaTitle(b.dataset.tab);
    try{ history.replaceState(null, '', '#' + b.dataset.tab); }catch(e){}
  });
});
function iaParams(h){ var o = {}; String(h || '').replace(/^#/, '').split('&').forEach(function(p){ var kv = p.split('='); if(kv[0]) o[decodeURIComponent(kv[0])] = kv.length > 1 ? decodeURIComponent(kv[1]) : ''; }); return o; }
function iaSelect(id){
  var sel = document.getElementById('libSel'); if(!sel) return false;
  var has = Array.prototype.some.call(sel.options, function(o){ return o.value === id; });
  if(!has) return false;
  sel.value = id; sel.dispatchEvent(new Event('change', { bubbles:true }));
  return true;
}
function iaRoute(){
  var p = iaParams(location.hash), tab = 'analyse';
  if('report' in p || 'rec' in p || 'doc' in p) tab = 'report';
  else if('score' in p) tab = 'score';
  else if('setup' in p) tab = 'setup';
  goTab(tab); iaTitle(tab);
  var id = p.rec || p.id;
  if(id && !iaSelect(id)){ var dm = document.getElementById('docMsg'); if(dm) dm.textContent = 'That analysis is not saved on this device.'; return; }
  if(p.doc && id){
    if(p.lang){ var lb = document.querySelector('[data-alllang="' + p.lang + '"]'); if(lb) lb.click(); }
    var btn = document.querySelector('#docTools [data-doc="' + p.doc + '"][data-act="' + (p.act || 'make') + '"]');
    if(btn) setTimeout(function(){ btn.click(); }, 150);
  }
}
window.iaRoute = iaRoute;
document.getElementById('iaBack').addEventListener('click', function(){
  var fromApp = false; try{ fromApp = document.referrer && new URL(document.referrer).origin === location.origin; }catch(e){}
  if(fromApp && history.length > 1) history.back(); else location.href = '../index.html#ipo';
});
window.addEventListener('hashchange', iaRoute);
'''
s = rep(s, "/* ---------- first draw, once every helper above exists ---------- */\ndrawLibrary();",
        ROUTER + "\n/* ---------- first draw, once every helper above exists ---------- */\ndrawLibrary();")
s = rep(s, "try{ scSelect(SC_ID); }catch(e){}\n", "try{ scSelect(SC_ID); }catch(e){}\nwindow.addEventListener('load', function(){ try{ iaRoute(); }catch(e){} });\n")

open(os.path.join(DST, 'index.html'), 'w', encoding='utf-8').write(s)
print('ipo/ written:', len(s), 'chars')
