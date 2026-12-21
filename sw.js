/* Investment Analyst service worker — offline shell (equity, IPO Research in ipo/) */
/* One line to change per release, and the same line as APP_BUILD in
   index.html. The cache name carries the build, so a new build cannot be
   served out of an old cache. */
var BUILD = '21-12-2026.62';
var CACHE = 'equity-analyst-' + BUILD;
var ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png', './render.js', './charts.js', './sectors.js', './data/nse-instruments.json', './docs.js', './vecpdf.js', './vendor/html2canvas.min.js', './vendor/jspdf.umd.min.js', './vendor/fonts/eqfont.js',
  './src/engine-bridge.js',
  './src/data/store.js',
  './src/core/prices.js',
  './src/core/instruments.js',
  './src/core/commentary.js',
  /* The arithmetic audit and the industry intelligence engine. Both are
     imported by report.js, so a cache that holds report.js and not these
     serves a build that cannot start offline. */
  './src/core/audit.js',
  './src/core/industry.js',
  './src/core/completeness.js',
  './src/core/fx.js',
  './src/core/update.js',
  './src/core/finder.js',
  './src/core/sector-metrics.js',
  './src/core/parts.js',
  './src/core/filings.js',
  './src/core/xlsx.js',
  './src/core/workbook.js',
  './src/core/calls.js',
  './src/core/peers.js',
  './src/core/quant.js',
  './src/core/season.js',
  './src/core/fetched.js',
  './src/core/portfolio.js',
  './src/core/cas.js',
  './src/core/funds.js',
  './src/core/news.js',
  './app/safety.js',
  './app/universe-ui.js',
  './app/capgains-ui.js',
  './app/fundtools-ui.js',
  './app/flow-ui.js',
  './app/alerts-ui.js',
  './app/ipo-record-ui.js',
  './app/vendor/nacl-fast.min.js',
  './app/vendor/sealedbox.js',
  './src/core/fundtools.js',
  './src/core/capgains.js',
  './src/core/universe.js',
  /* Build 52: IPO Research */
  './ipo/index.html', './ipo/render.js', './ipo/docs.js', './icons/favicon.png',
  './src/core/readcheck.js',
  './src/core/known-keys.js',
  './src/core/dimensions.js',
  './src/core/scenario.js',
  './src/core/compare.js',
  './src/core/forensic.js',
  './src/core/integrity.js',
  './src/core/litigation.js',
  './src/core/metrics.js',
  './src/core/model.js',
  './src/core/multibagger.js',
  './src/core/payload-schema.js', './src/core/repair.js', './src/core/compose.js', './src/core/screen.js', './src/core/indicators.js', './src/core/models.js',
  './src/core/prompt-builder.js',
  './src/core/ranking.js',
  './src/core/report.js',
  './src/core/rubrics.js',
  './src/core/scoring.js',
  './src/core/technicals.js',
  './src/core/valuation.js'
];
self.addEventListener('install', function(e){
  self.skipWaiting();  /* take over on the first launch, not the second */
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(ASSETS).catch(function(){}); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k !== CACHE; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var url = new URL(e.request.url);
  /* never cache or intercept API traffic */
  if(url.hostname.indexOf('anthropic.com') !== -1) return;
  if(e.request.method !== 'GET') return;
  if(url.origin !== self.location.origin) return;

  /* The page itself is fetched network-first. Cache-first here meant a fresh
     upload kept showing the previous build until the app happened to be opened
     a second time — which is indistinguishable from "my deploy did not work". */
  var isPage = e.request.mode === 'navigate' ||
               /\.(html)$/.test(url.pathname) ||
               url.pathname.replace(/\/+$/, '') === self.location.pathname.replace(/\/[^\/]*$/, '');
  if(isPage){
    e.respondWith(
      fetch(e.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
        return res;
      }).catch(function(){
        return caches.match(e.request).then(function(hit){ return hit || caches.match('./index.html'); });
      })
    );
    return;
  }

  /* Scripts follow the page: network-first, cache as the fallback.
     They used to be cache-first, and that is what made a new build half-load.
     The page is network-first, so after an upload the browser ran the NEW
     index.html against the OLD cached modules — and when a build added a module
     the old cache had never heard of, the engine failed to assemble, EQ was
     never defined, and every control that needs it silently did nothing.
     That is also why closing and reopening twice "fixed" it: the second launch
     finally had both halves from the same build. A page and its code must come
     from one build or the other, never one of each. */
  /* Build 42: filed results change weekly; never serve them from the cache. */
  if(url.pathname.indexOf('/data/filings/') !== -1){ return; }
  /* Build 53: the weekly fund study. Network-first, with the last copy kept,
     so Mutual Fund Research still opens offline on last week's figures. */
  if(url.pathname.indexOf('/data/funds/') !== -1 || url.pathname.indexOf('/data/news/') !== -1 || url.pathname.indexOf('/data/universe/') !== -1){   /* build 57: the news too */
    e.respondWith(fetch(e.request).then(function(res){
      if(res.ok){ var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(e.request, copy); }); }
      return res;
    }).catch(function(){ return caches.match(e.request); }));
    return;
  }
  if(/\.(js|mjs)$/.test(url.pathname)){
    e.respondWith(
      fetch(e.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
        return res;
      }).catch(function(){ return caches.match(e.request); })
    );
    return;
  }

  /* Everything else — icons, fonts, the vendor bundles — is served from cache
     and refreshed behind the scenes. None of it changes between builds in a way
     that can break the other half. */
  e.respondWith(
    caches.match(e.request).then(function(hit){
      var net = fetch(e.request).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(e.request, copy); });
        return res;
      }).catch(function(){ return hit; });
      return hit || net;
    })
  );
});

/* Build 62: alerts outside the app. The alerts job sends one notification
   ({ title, body, url, tag }); a tap opens the app at the page it names. */
self.addEventListener('push', function(e){
  var d = {}; try{ d = e.data ? e.data.json() : {}; }catch(x){ d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'Investment Analyst';
  e.waitUntil(self.registration.showNotification(title, { body: d.body || '', tag: d.tag || 'ia-alerts', icon: './icons/icon-192.png', badge: './icons/icon-192.png', data: { url: d.url || './' } }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list){
    for(var i = 0; i < list.length; i++){ var c = list[i]; if('focus' in c){ try{ c.navigate(url); }catch(x){} return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
