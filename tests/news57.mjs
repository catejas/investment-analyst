/* Build 57: Market News. The feed parser, matching to companies and sectors,
 * the prompt block, and the page, Needs Attention item and prompts in the app.
 * TEST headlines only (example.com links). */
import { chromium } from 'playwright-core';
import * as N from '../src/core/news.js';
let fail = 0, ran = 0;
const ok = (l, c, d) => { ran++; if (!c) fail++; console.log(`  ${c ? 'ok  ' : 'FAIL'}  ${l}${d != null && !c ? '  — ' + d : ''}`); };

console.log('\nFeeds');
const rss = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[TEST: Punjab National Bank Q3 net profit jumps 40%]]></title><link>https://example.com/mint/1</link><pubDate>Sat, 19 Dec 2026 10:00:00 +0530</pubDate><description>&lt;p&gt;The lender&amp;#39;s results&lt;/p&gt;</description></item>
<item><title>TEST: SEBI tightens disclosure norms for listed companies</title><link>https://example.com/mint/2</link><pubDate>Fri, 18 Dec 2026 09:00:00 GMT</pubDate></item>
<item><title>No link item</title></item></channel></rss>`;
const a = N.parseFeed(rss, { source: 'mint', section: 'markets' });
ok('RSS items read: title, link, date, summary without HTML; an item without a link dropped', a.length === 2 && a[0].date === '2026-12-19T04:30:00.000Z' && a[0].summary === 'The lender’s results', JSON.stringify(a[0]));
ok('topics: results, and policy as framework', a[0].topics.includes('results') && a[1].topics.includes('framework'), a.map((x) => x.topics.join('/')).join(' | '));
const atom = `<feed><entry><title>TEST atom</title><link href="https://example.com/a"/><updated>2026-12-17T08:00:00Z</updated><summary>s</summary></entry></feed>`;
ok('Atom read', N.parseFeed(atom, { source: 'rbi', regulator: true })[0].topics.includes('framework'));
ok('NSE dates (19-Dec-2026 18:45:00, IST) read', N.isoDate('19-Dec-2026 18:45:00') === '2026-12-19T13:15:00.000Z', N.isoDate('19-Dec-2026 18:45:00'));
const now = new Date('2026-12-20T00:00:00Z');
const m = N.mergeNews([{ link: 'https://example.com/old', title: 'old', date: '2026-10-01T00:00:00Z' }, a[1]], [...a, a[0]], { now });
ok('merge: one per link, newest first, older than 30 days dropped', m.length === 2 && m[0].link.endsWith('/1'), m.map((x) => x.link).join());

console.log('\nMatching');
const P = N.companyPatterns({ symbol: 'GRSE', name: 'Garden Reach Shipbuilders & Engineers Ltd' });
ok('a company by symbol or the first words of its name', N.matches({ title: 'GRSE bags order' }, P) && N.matches({ title: 'Garden Reach wins navy deal' }, P) && !N.matches({ title: 'Reach for the stars' }, P));
ok('a one-word name whole; an everyday symbol ignored', N.matches({ title: 'Infosys results' }, N.companyPatterns({ symbol: 'INFY', name: 'Infosys Ltd' })) && N.companyPatterns({ symbol: 'NEW', name: '' }).length === 0);
const S = N.sectorPatterns('Shipping and marine — Ship repair and building');
ok('a sector by its own phrases, not broad words', N.matches({ title: 'Ship repair yards see record orders' }, S) && N.matches({ title: 'Shipping rates climb' }, S) && !N.matches({ title: 'Building permits rise' }, S), S.map(String).join(' '));
const hits = N.newsFor(m, { symbol: 'PNB', name: 'Punjab National Bank', now });
ok('newsFor finds PNB', hits.length === 1);
const brief = N.newsBrief(hits, { what: 'Punjab National Bank', framework: N.frameworkNews(m, { now }) });
ok('the prompt block lists the headline with source, date and link, and the policy item apart', /RECENT NEWS TO CHECK/.test(brief) && /19-12-2026 · Mint: TEST: Punjab National Bank Q3.*<https:\/\/example.com\/mint\/1>/.test(brief) && /Regulation, policy and tax[\s\S]*SEBI tightens/.test(brief), brief);
ok('nothing to say, no block', N.newsBrief([], {}) === '');

console.log('\nThe app');
const ITEMS = [
  { source: 'bl', section: 'companies', title: 'TEST: Punjab National Bank raises deposit rates', link: 'https://example.com/bl/1', date: new Date(Date.now() - 864e5).toISOString(), summary: 'TEST summary', topics: [] },
  { source: 'sebi', section: 'regulation', title: 'TEST: SEBI circular on research analyst rules', link: 'https://example.com/sebi/1', date: new Date(Date.now() - 2 * 864e5).toISOString(), summary: '', topics: ['framework'], regulator: true },
  { source: 'nse', section: 'filings', title: 'TEST: Bharat Electronics Ltd - Outcome of Board Meeting', link: 'https://example.com/nse/1', date: new Date(Date.now() - 3 * 864e5).toISOString(), summary: '', topics: ['filing'], filing: true },
  { source: 'bs', section: 'markets', title: 'TEST: Sensex closes higher', link: 'https://example.com/bs/1', date: new Date(Date.now() - 4 * 864e5).toISOString(), summary: '', topics: [] } ];
const b = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await ctx.addInitScript(() => { try { localStorage.setItem('eq.navTest', 'on'); } catch (e) {} });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(e.message.split('\n')[0])); p.on('dialog', (d) => d.accept());
await p.route('**/api.upstox.com/**', (r) => r.abort('failed'));
await p.route('**/data/news/index.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ asOf: new Date().toISOString(), sources: [{ source: 'mint', status: 200, items: 0 }, { source: 'bl', status: 200, items: 1 }], items: ITEMS }) }));
await p.goto('http://127.0.0.1:8848/index.html'); await p.waitForTimeout(2500);
await p.waitForFunction(() => window.EQ && window.go && window.NEWS !== undefined);
await p.evaluate(() => newsLoad());
/* a TEST researched company: Punjab National Bank, researched a week ago */
await p.evaluate(() => { const base = window.companyRecords; window.companyRecords = () => base().concat([{ id: 'tst', kind: 'company', line: 'C|PNB', ts: Date.now() - 7 * 864e5, data: { run: {}, companies: [{ name: 'Punjab National Bank', symbol: 'PNB' }] } }]); NEWS_TAGS = null; });
await p.evaluate(() => go('news')); await p.waitForTimeout(500);
const txt = await p.evaluate(() => document.getElementById('newsBox').innerText);
ok('Market News opens on what is followed: the PNB headline, tagged', /Punjab National Bank raises deposit rates/.test(txt) && /PNB/.test(txt) && !/Sensex closes higher/.test(txt), txt.slice(0, 300));
await p.click('#newsBox .news-f[data-nf="all"]'); await p.waitForTimeout(200);
ok('All shows every headline, with its source and link to the publisher', (await p.evaluate(() => document.querySelectorAll('#newsBox .nitem').length)) === 4 && await p.evaluate(() => [...document.querySelectorAll('#newsBox .nitem')].every((a) => a.target === '_blank' && /^https:\/\/example\.com\//.test(a.href))));
await p.click('#newsBox .news-f[data-nf="framework"]'); await p.waitForTimeout(200);
ok('Policy & Framework: the SEBI circular', await p.evaluate(() => [...document.querySelectorAll('#newsBox .nitem b')].map((x) => x.textContent).join('|')) === 'TEST: SEBI circular on research analyst rules');
await p.click('#newsBox .news-f[data-nf="filing"]'); await p.waitForTimeout(200);
ok('Exchange Filings: the NSE filing', /Outcome of Board Meeting/.test(await p.evaluate(() => document.getElementById('newsBox').innerText)));
ok('the sources that answered are shown', /Sources this run: Mint \(no answer\) · BusinessLine ✓/.test(await p.evaluate(() => document.getElementById('newsBox').innerText)));
ok('Needs Attention: news since the research', await p.evaluate(() => homeItems().some((x) => /Punjab National Bank<\/b> · 1 news item since the research/.test(x.html))));
const pr = await p.evaluate(() => newsForPrompt({ company: 'Punjab National Bank', symbol: 'PNB' }));
ok('a research prompt for PNB carries its headline and the SEBI circular', /About Punjab National Bank:\n- .*BusinessLine: TEST: Punjab National Bank raises deposit rates/.test(pr) && /SEBI: TEST: SEBI circular/.test(pr), pr.slice(0, 400));
const up = await p.evaluate(() => newsForPrompt({ company: 'Punjab National Bank', symbol: 'PNB' }, Date.now()));
ok('an update prompt keeps only news from about the research on', !/deposit rates/.test(up) && /SEBI circular/.test(up));
await p.evaluate(() => go('equity')); await p.waitForTimeout(400);
ok('Equity Research has a Market News tile with a count', /4 headlines, last 30 days · 1 about what you follow/.test(await p.evaluate(() => document.getElementById('eqNewsSum').textContent)), await p.evaluate(() => document.getElementById('eqNewsSum').textContent));
ok('no page errors', !errs.length, errs.join(' | '));
await b.close();
console.log(`\n${ran - fail}/${ran} passed`);
process.exit(fail ? 1 : 0);
