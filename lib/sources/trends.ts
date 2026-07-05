// Google Trends source adapter — best-effort, free, FRAGILE.
//
// Google has no official Trends API. We parse the public daily trending-searches
// RSS feed and filter titles by the industry's trendsKeywords. Google can change
// or geo-block this feed at any time, so every failure returns [] — Trends must
// never break a run. engagement comes from <ht:approx_traffic> when present.

import * as cheerio from 'cheerio';
import type { Industry } from '../industries';
import { type SourceAdapter, type SourceItem, BROWSER_UA } from './types';

const FEED = 'https://trends.google.com/trending/rss?geo=US';

// "20,000+" / "1M+" → a rough numeric engagement weight.
function parseTraffic(raw: string): number {
  const s = raw.replace(/[+,\s]/g, '').toUpperCase();
  const m = s.match(/^([\d.]+)([KM]?)/);
  if (!m) return 10;
  let n = parseFloat(m[1]);
  if (m[2] === 'K') n *= 1_000;
  else if (m[2] === 'M') n *= 1_000_000;
  // Scale down so a 1M-traffic trend doesn't dwarf every reddit/HN signal.
  return Math.round(n / 1000) || 10;
}

export const trendsAdapter: SourceAdapter = {
  name: 'trends',
  available: () => true,
  async fetchItems(ind: Industry): Promise<SourceItem[]> {
    try {
      const res = await fetch(FEED, { headers: { 'User-Agent': BROWSER_UA } });
      if (!res.ok) {
        console.warn(`[trends] feed → ${res.status}`);
        return [];
      }
      const xml = await res.text();
      const $ = cheerio.load(xml, { xmlMode: true });
      const kw = ind.trendsKeywords.map(k => k.toLowerCase());

      const items: SourceItem[] = [];
      $('item').each((_, el) => {
        const $el = $(el);
        const title = $el.find('title').first().text().trim();
        if (!title) return;
        // Empty keyword list (e.g. 'general') = take everything.
        if (kw.length > 0 && !kw.some(k => title.toLowerCase().includes(k))) return;

        // Tags are namespaced (ht:approx_traffic, ht:news_item_url). cheerio
        // xmlMode keeps the prefix in the tag name, so escape the colon.
        const trafficRaw = $el.find('ht\\:approx_traffic').first().text().trim()
          || $el.find('approx_traffic').first().text().trim();
        // First news item link is more useful than the bare trends search URL.
        const newsLink = $el.find('ht\\:news_item_url').first().text().trim()
          || $el.find('news_item_url').first().text().trim();
        const link = newsLink || $el.find('link').first().text().trim() ||
          `https://trends.google.com/trends/explore?q=${encodeURIComponent(title)}`;

        items.push({
          title,
          url: link,
          source: 'trends',
          engagement: trafficRaw ? parseTraffic(trafficRaw) : 10,
          snippet: 'Google Trends',
        });
      });
      return items;
    } catch (err) {
      console.warn(`[trends] failed: ${err instanceof Error ? err.message : err}`);
      return [];
    }
  },
};
