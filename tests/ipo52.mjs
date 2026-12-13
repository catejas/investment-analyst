/* Build 52: IPO Research's files are part of the release. */
import fs from 'node:fs';
import { ROOT } from './_paths.mjs';
let fail = 0, ran = 0;
const ok = (l, p, d) => { ran++; if (!p) fail++; console.log(`  ${p ? 'ok  ' : 'FAIL'}  ${l}${d ? '  — ' + d : ''}`); };
const sw = fs.readFileSync(ROOT + '/sw.js', 'utf8'), main = fs.readFileSync(ROOT + '/index.html', 'utf8'), ipo = fs.readFileSync(ROOT + '/ipo/index.html', 'utf8');
const B = /var BUILD = '([^']+)'/.exec(sw)[1];
ok('IPO Research carries the same build as the app', /window\.APP_BUILD="([^"]+)"/.exec(ipo)[1] === B && /window\.APP_BUILD="([^"]+)"/.exec(main)[1] === B, B);
ok('the service worker caches IPO Research', ['./ipo/index.html', './ipo/render.js', './ipo/docs.js'].every((f) => sw.includes("'" + f + "'")));
ok('every file IPO Research loads is in the repo', ['../vendor/html2canvas.min.js', '../vendor/jspdf.umd.min.js', '../icons/icon-192.png', '../icons/favicon.png', '../icons/apple-touch-icon.png', '../manifest.webmanifest'].every((f) => ipo.includes(f) && fs.existsSync(ROOT + '/ipo/' + f))
  && ['render.js', 'docs.js', 'protocol.md'].every((f) => fs.existsSync(ROOT + '/ipo/' + f)));
ok('it registers no service worker of its own', !/serviceWorker\.register/.test(ipo));
ok('it keeps the IPO Analyst’s own storage (ipo.*) and the app keeps eq.model and eq.report', /var LIB = 'ipo\.library'/.test(ipo) && /model:'eq\.model'/.test(main) && /report:'eq\.report'/.test(main));
ok('the IPO footnote keeps his wording: not SEBI-registered, academic study and private circulation', /not a SEBI-registered investment adviser\. Prepared solely for academic purposes and private circ/.test(fs.readFileSync(ROOT + '/ipo/render.js', 'utf8')));
ok('no TEST analysis was left in the IPO page', !/TEST Precision/.test(ipo));
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
