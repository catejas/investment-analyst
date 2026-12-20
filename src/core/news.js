/* Build 57 (Tejas, 21-12-2026): news for sector and company research, and for
 * changes to the research framework, from Mint, BusinessLine, Business
 * Standard, exchange filings (NSE), SEBI and RBI.
 *
 * The GitHub job (tools/news.mjs) reads each source's own RSS feed, which the
 * publishers offer for syndication, and keeps the headline, a short summary
 * from the feed, the date and the link. Nothing else from an article is kept;
 * the app shows the headline and opens the publisher's page.
 *
 * The app then matches the headlines to what Tejas follows (researched
 * companies, holdings, watchlist, the Top 3 sectors) and puts the matching
 * ones in front of the research tool in every research and update prompt. */

export const SOURCES = [
  { id: 'mint', name: 'Mint', feeds: [
    ['https://www.livemint.com/rss/markets', 'markets'],
    ['https://www.livemint.com/rss/companies', 'companies'],
    ['https://www.livemint.com/rss/economy', 'economy'],
    ['https://www.livemint.com/rss/industry', 'industry'] ] },
  { id: 'bl', name: 'BusinessLine', feeds: [
    ['https://www.thehindubusinessline.com/markets/feeder/default.rss', 'markets'],
    ['https://www.thehindubusinessline.com/companies/feeder/default.rss', 'companies'],
    ['https://www.thehindubusinessline.com/economy/feeder/default.rss', 'economy'] ] },
  { id: 'bs', name: 'Business Standard', feeds: [
    ['https://www.business-standard.com/rss/markets-106.rss', 'markets'],
    ['https://www.business-standard.com/rss/companies-101.rss', 'companies'],
    ['https://www.business-standard.com/rss/economy-102.rss', 'economy'] ] },
  { id: 'nse', name: 'NSE filings', filing: true, feeds: [
    ['https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml', 'filings'],
    ['https://nsearchives.nseindia.com/content/RSS/Financial_Results.xml', 'results'] ] },
  { id: 'sebi', name: 'SEBI', regulator: true, feeds: [
    ['https://www.sebi.gov.in/sebirss.xml', 'regulation'] ] },
  { id: 'rbi', name: 'RBI', regulator: true, feeds: [
    ['https://www.rbi.org.in/pressreleases_rss.xml', 'regulation'],
    ['https://www.rbi.org.in/notifications_rss.xml', 'regulation'] ] },
];
export const SOURCE_NAMES = Object.fromEntries(SOURCES.map((s) => [s.id, s.name]));
export const KEEP_DAYS = 30, KEEP_MAX = 1500, SUMMARY_MAX = 220;

/* Topics, read from the headline and summary. "framework" is news that may
 * change how research is done: regulation, policy, tax, Budget, accounting. */
export const TOPICS = [
  ['framework', /\b(sebi|rbi|monetary policy|repo rate|crr|slr|budget|gst|tax(ation)?|tds|ltcg|stcg|ind ?as|accounting standard|icai|listing (rules|regulations)|lodr|circular|regulation|regulatory|framework|guideline|amendment|disclosure norms|mutual fund (rules|regulations)|amfi|pli scheme|policy)\b/i],
  ['results', /\b(q[1-4](fy)?\d{0,2}|quarter(ly)? results?|net profit|revenue|ebitda|earnings|financial results|profit (rises|falls|jumps|drops|up|down))\b/i],
  ['deal', /\b(acqui(re|res|red|sition)|merger|demerger|stake (sale|buy)|buyback|open offer|order (win|worth|book)|bags order|contract (worth|win)|ipo|qip|rights issue|ofs|block deal)\b/i],
  ['rating', /\b(upgrade|downgrade|target price|brokerage|rating|initiates coverage|buy call|sell call)\b/i],
  ['macro', /\b(inflation|cpi|wpi|gdp|iip|pmi|rupee|crude|fii|fpi|dii|interest rate|fiscal deficit|current account|exports?|imports?)\b/i],
];

const decode = (s) => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#8217;|&rsquo;/g, '\u2019').replace(/&#8216;|&lsquo;/g, '\u2018')
  .replace(/&#8220;|&ldquo;/g, '\u201C').replace(/&#8221;|&rdquo;/g, '\u201D').replace(/&#8211;|&ndash;/g, '\u2013').replace(/&#8212;|&mdash;/g, '\u2014')
  .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
  .replace(/<[^>]+>/g, ' ')   /* feeds that escape their HTML: strip it once decoded */
  .replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>', 'i')); return m ? m[1] : ''; };
const attr = (xml, name, a) => { const m = xml.match(new RegExp('<' + name + '\\s[^>]*' + a + '="([^"]+)"', 'i')); return m ? m[1] : ''; };

export function isoDate(s) {
  /* NSE writes "19-Dec-2026 18:45:00", in India time, with no zone */
  const m = String(s || '').match(/^\s*(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/);
  if (m) { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3;
    if (mo >= 0) return new Date(Date.UTC(+m[3], mo, +m[1], +(m[4] || 0) - 5, +(m[5] || 0) - 30, +(m[6] || 0))).toISOString(); }
  const t = Date.parse(String(s || '').trim()); if (isFinite(t)) return new Date(t).toISOString();
  return null;
}

/* One feed's XML (RSS 2.0, RSS 1.0 or Atom) into items. */
export function parseFeed(xml, { source, section, filing = false, regulator = false } = {}) {
  const text = String(xml || ''), out = [];
  const blocks = text.match(/<item[\s>][\s\S]*?<\/item>/gi) || text.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = decode(tag(b, 'title'));
    let link = decode(tag(b, 'link')) || attr(b, 'link', 'href') || decode(tag(b, 'guid'));
    const date = isoDate(tag(b, 'pubDate') || tag(b, 'dc:date') || tag(b, 'published') || tag(b, 'updated'));
    let summary = decode(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content'));
    if (summary && summary.toLowerCase() === title.toLowerCase()) summary = '';
    if (summary.length > SUMMARY_MAX) summary = summary.slice(0, SUMMARY_MAX).replace(/\s+\S*$/, '') + '\u2026';
    if (!title || !/^https?:\/\//.test(link)) continue;
    out.push(tagItem({ source, section, title, link, date, summary, filing: !!filing, regulator: !!regulator }));
  }
  return out;
}

export function tagItem(it) {
  const t = it.title + ' ' + (it.summary || '');
  const topics = TOPICS.filter(([, rx]) => rx.test(t)).map(([k]) => k);
  if (it.regulator && !topics.includes('framework')) topics.unshift('framework');
  if (it.filing && !topics.includes('filing')) topics.push('filing');
  return { ...it, topics };
}

/* New items into the kept list: one per link, newest first, last 30 days. */
export function mergeNews(kept, fresh, { now = new Date() } = {}) {
  const by = new Map();
  for (const it of [...(kept || []), ...(fresh || [])]) {
    if (!it || !it.link) continue;
    const k = it.link.replace(/[?#].*$/, '');
    const had = by.get(k);
    by.set(k, had ? { ...had, ...it, date: had.date || it.date, firstSeen: had.firstSeen || it.firstSeen } : { ...it, firstSeen: it.firstSeen || new Date(now).toISOString() });
  }
  const cut = new Date(now).getTime() - KEEP_DAYS * 864e5;
  return [...by.values()]
    .filter((it) => Date.parse(it.date || it.firstSeen) >= cut)
    .sort((a, b) => Date.parse(b.date || b.firstSeen) - Date.parse(a.date || a.firstSeen))
    .slice(0, KEEP_MAX);
}

/* ---------- matching to what is followed ---------- */

const SUFFIX = /\b(limited|ltd|ltd\.|pvt|private|plc|inc|corp(oration)?|company|co|the|and|&|of|india|indian)\b/gi;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* What to look for: the symbol as a word (if it is not an everyday word), and
 * the company's name without Ltd, India and the like. A short name ("Bharat
 * Electronics") must appear whole; a longer one by its first two words. */
export function companyPatterns({ symbol, name } = {}) {
  const pats = [];
  const sym = String(symbol || '').toUpperCase();
  if (sym.length >= 3 && !/^(THE|AND|FOR|NEW|ALL|ONE|TOP|BIG|BUY|NOW|LTD|IND|ITC)$/.test(sym)) pats.push(new RegExp('\\b' + esc(sym) + '\\b'));
  if (sym === 'ITC') pats.push(/\bITC\b/);
  const core = String(name || '').replace(/[()]/g, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
  const words = core.split(' ').filter(Boolean);
  if (words.length === 1 && words[0].length >= 4) pats.push(new RegExp('\\b' + esc(words[0]) + '\\b', 'i'));
  else if (words.length >= 2) pats.push(new RegExp('\\b' + esc(words.slice(0, Math.min(words.length, 2)).join(' ')) + '\\b', 'i'));
  return pats;
}

/* A sector's words: the phrases of its name and sub-sector ("Shipping and
 * marine — Ship repair and building" gives Shipping, marine, Ship repair),
 * less the ones too broad to mean the sector on their own. */
const BROAD = /^(and|the|of|other|others|services?|products?|industry|industries|sector|general|related|equipment|manufacturing|goods|companies|private|public|building|repair|power|finance|financial|trading|retail|consumer|capital|materials?|infrastructure|technology|solutions?|systems?|marine)$/i;
export function sectorPatterns(sector) {
  const phrases = String(sector || '').split(/\u2014|—|\s-\s|\/|,|&|\band\b/i).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  const pats = [];
  for (const p of phrases) {
    const w = p.split(' ');
    if (w.length === 1 && (BROAD.test(w[0]) || w[0].length < 5)) continue;
    if (w.every((x) => BROAD.test(x))) continue;
    pats.push(new RegExp('\\b' + esc(p).replace(/s$/, '') + 's?\\b', 'i'));
  }
  return pats;
}

export function matches(item, pats) { const t = item.title + ' ' + (item.summary || ''); return pats.some((rx) => rx.test(t)); }

/* Headlines for a company or a sector, newest first. */
export function newsFor(items, { symbol, name, sector, days = 30, limit = 8, now = new Date() } = {}) {
  const pats = [...(symbol || name ? companyPatterns({ symbol, name }) : []), ...(sector ? sectorPatterns(sector) : [])];
  if (!pats.length) return [];
  const cut = new Date(now).getTime() - days * 864e5;
  return (items || []).filter((it) => Date.parse(it.date || it.firstSeen) >= cut && matches(it, pats)).slice(0, limit);
}
export function frameworkNews(items, { days = 14, limit = 10, now = new Date() } = {}) {
  const cut = new Date(now).getTime() - days * 864e5;
  return (items || []).filter((it) => (it.topics || []).includes('framework') && Date.parse(it.date || it.firstSeen) >= cut).slice(0, limit);
}

const dmy = (iso) => { const d = new Date(iso); return isFinite(d) ? String(d.getUTCDate()).padStart(2, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + d.getUTCFullYear() : ''; };

/* The block a research or update prompt carries. */
export function newsBrief(list, { what = 'this research', framework = [] } = {}) {
  const rows = (list || []).map((it) => '- ' + dmy(it.date || it.firstSeen) + ' · ' + (SOURCE_NAMES[it.source] || it.source) + ': ' + it.title + ' <' + it.link + '>');
  const fw = (framework || []).filter((it) => !(list || []).includes(it)).map((it) => '- ' + dmy(it.date || it.firstSeen) + ' · ' + (SOURCE_NAMES[it.source] || it.source) + ': ' + it.title + ' <' + it.link + '>');
  if (!rows.length && !fw.length) return '';
  return '\n\nRECENT NEWS TO CHECK (from Mint, BusinessLine, Business Standard, NSE filings, SEBI and RBI; headlines only, read the source before using it)\n'
    + (rows.length ? 'About ' + what + ':\n' + rows.join('\n') + '\n' : '')
    + (fw.length ? 'Regulation, policy and tax that may change the analysis:\n' + fw.join('\n') + '\n' : '')
    + 'For each item that bears on the figures, the outlook, the risks or the rating, say what it changes and cite it in sources. Ignore any that do not.';
}
