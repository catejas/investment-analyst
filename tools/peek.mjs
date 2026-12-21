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
