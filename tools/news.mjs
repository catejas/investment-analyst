#!/usr/bin/env node
/* Build 57: read the news feeds (src/core/news.js SOURCES) and keep the last 30
 * days in data/news/index.json. Requests say who they are (tools/sources.mjs
 * UA), follow each site's robots.txt, pause between requests to one site and
 * give up on a site that stops answering. Only the headline, a short summary
 * from the feed, the date and the link are kept.
 *
 *   node tools/news.mjs            fetch and save
 *   PROBE=1 node tools/news.mjs    only report which feeds answer */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { politeClient } from './sources.mjs';
import { SOURCES, parseFeed, mergeNews } from '../src/core/news.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data', 'news', 'index.json');
const probe = !!process.env.PROBE;
const client = politeClient({ timeoutMs: 20000, pauseMs: 1200, failLimit: 3, log: (s) => console.log(s) });

let kept = [];
try { kept = JSON.parse(fs.readFileSync(OUT, 'utf8')).items || []; } catch {}
const fresh = [], status = [];
for (const src of SOURCES) {
  for (const [url, section] of src.feeds) {
    const r = await client.get(url, 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5');
    const items = r.status === 200 ? parseFeed(r.text, { source: src.id, section, filing: src.filing, regulator: src.regulator }) : [];
    status.push({ source: src.id, section, url, status: r.status, items: items.length, why: r.why || (r.status === 200 && !items.length ? 'answered, but no items read' : null) });
    console.log(`${src.name.padEnd(18)} ${section.padEnd(11)} ${String(r.status).padEnd(8)} ${String(items.length).padStart(3)} items${r.why ? '  ' + r.why : ''}`);
    if (probe && r.status === 200 && process.env.PROBE_DUMP) console.log(r.text.slice(0, 600));
    fresh.push(...items);
  }
}
if (probe) process.exit(0);
const items = mergeNews(kept, fresh);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
const body = { asOf: new Date().toISOString(), sources: status, items };
/* Only write when there is news the file does not hold, so a quiet run commits nothing. */
const known = new Set(kept.map((it) => it.link));
const added = items.filter((it) => !known.has(it.link)).length;
if (!prev || added || items.length !== kept.length) { fs.writeFileSync(OUT, JSON.stringify(body)); console.log(`\n${added} new, ${items.length} kept.`); }
else console.log('\nNo new items.');
