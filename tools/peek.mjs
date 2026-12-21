#!/usr/bin/env node
/* Temporary helper (builds 58, 61): prints parts of a page so a reader can be
 * written against the real layout. Polite: few pages, honest UA, robots.txt.
 * Argument: an NSE symbol (Screener page parts) or a URL (head and the
 * links and scripts it names). */
import { politeClient } from './sources.mjs';
const arg = process.argv[2] || 'BEL';
const client = politeClient({ log: console.log });
if (/^https?:/.test(arg)) {
  for (const u of arg.split(/\s+/)) {
    const r = await client.get(u);
    const h = r.text || '';
    console.log('\n######## ' + u + '\nstatus', r.status, r.why || '', h.length, (r.headers && r.headers['content-type']) || '');
    console.log('--- head ---\n' + h.replace(/\s+/g, ' ').slice(0, 2500));
    const urls = [...new Set((h.match(/(?:https?:)?\/\/[^"' <>)]+|\/[A-Za-z0-9_\-\/]+\.(?:aspx|php|json|xls|xlsx|csv|txt)[^"' <>]*|\/api\/[^"' <>]+/g) || []))].filter((x) => /ter|expense|portfolio|api|xls|csv|json|download/i.test(x)).slice(0, 80);
    console.log('--- links of interest ---\n' + urls.join('\n'));
    const hits = []; const re = /(api[A-Za-z0-9_\-\/\.]{0,80}|Total Expense|TER[A-Za-z ]{0,30}|\.xlsx?|NEXT_DATA)/g; let m;
    while ((m = re.exec(h)) && hits.length < 40) hits.push(h.slice(Math.max(0, m.index - 120), m.index + 160).replace(/\s+/g, ' '));
    console.log('--- around api/TER ---\n' + hits.join('\n...\n'));
    const js = [...new Set((h.match(/\/_next\/static\/chunks\/[^"' ]+\.js/g) || []))];
    console.log('--- chunks ---\n' + js.join('\n'));
    if (process.env.PEEK_JS) for (const c of js.slice(0, 20)) {
      const jr = await client.get(new URL(c, u).href, '*/*'); const t = jr.text || '';
      const ap = []; const rx = /(TER|[Tt]er[A-Z]|getTer|portfolio|baseURL|NEXT_PUBLIC_[A-Z_]+|\/api\/)/g; let mm;
      while ((mm = rx.exec(t)) && ap.length < 25) ap.push(t.slice(Math.max(0, mm.index - 100), mm.index + 140).replace(/\s+/g, ' '));
      if (ap.length) console.log('chunk ' + c + ' ' + t.length + ':\n  ' + ap.join('\n  '));
    }
  }
} else {
  const r = await client.get(`https://www.screener.in/company/${arg}/consolidated/`);
  console.log('status', r.status, r.why || '', (r.text || '').length);
  const h = r.text || '';
  const cut = (re, n = 3500) => { const m = re.exec(h); return m ? m[0].replace(/\s+/g, ' ').slice(0, n) : '(not found)'; };
  console.log('\n=== TOP RATIOS ===\n' + cut(/<ul[^>]*id="top-ratios"[\s\S]*?<\/ul>/));
  console.log('\n=== PEERS HEAD ===\n' + cut(/<section[^>]*id="peers"[\s\S]{0,2500}/));
  console.log('\n=== SHAREHOLDING ===\n' + cut(/<section[^>]*id="shareholding"[\s\S]*?<\/section>/, 5000));
  console.log('\n=== RATIOS ===\n' + cut(/<section[^>]*id="ratios"[\s\S]*?<\/section>/, 3000));
}
