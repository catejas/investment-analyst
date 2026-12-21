#!/usr/bin/env node
/* Prints parts of one Screener page (top ratios, shareholding, peers header,
 * ratios) so the reader can be written against the real layout. Polite: one
 * page, honest UA, robots.txt. Temporary helper (build 58). */
import { politeClient } from './sources.mjs';
const sym = process.argv[2] || 'BEL';
const client = politeClient({ log: console.log });
const r = await client.get(`https://www.screener.in/company/${sym}/consolidated/`);
console.log('status', r.status, r.why || '', (r.text || '').length);
const h = r.text || '';
const cut = (re, n = 3500) => { const m = re.exec(h); return m ? m[0].replace(/\s+/g, ' ').slice(0, n) : '(not found)'; };
console.log('\n=== TOP RATIOS ===\n' + cut(/<ul[^>]*id="top-ratios"[\s\S]*?<\/ul>/));
console.log('\n=== PEERS HEAD ===\n' + cut(/<section[^>]*id="peers"[\s\S]{0,2500}/));
console.log('\n=== SHAREHOLDING ===\n' + cut(/<section[^>]*id="shareholding"[\s\S]*?<\/section>/, 5000));
console.log('\n=== RATIOS ===\n' + cut(/<section[^>]*id="ratios"[\s\S]*?<\/section>/, 3000));
console.log('\n=== ABOUT ===\n' + cut(/<div[^>]*class="[^"]*company-profile[\s\S]{0,1500}/, 1500));
