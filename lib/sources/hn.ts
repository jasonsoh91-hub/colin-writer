// Hacker News source adapter — free, no auth, strongest for tech/business.
//
// Uses the Algolia HN Search API. Restricts to stories from the last 7 days.
// engagement = points + num_comments. Skipped when an industry has no hnQuery.

import type { Industry } from '../industries';
import type { SourceAdapter, SourceItem } from './types';

interface HnHit {
  objectID: string;
  title?: string;
  url?: string;
  points?: number;
  num_comments?: number;
  created_at_i?: number;
}

export const hnAdapter: SourceAdapter = {
  name: 'hn',
  available: () => true, // per-industry gate handled in fetchItems (needs hnQuery)
  async fetchItems(ind: Industry): Promise<SourceItem[]> {
    if (!ind.hnQuery) return [];
    // NOTE: no absolute created_at time filter. The runtime clock can be ahead
    // of HN Algolia's live index, which zeroes out any "last N days" window.
    // Algolia's default /search ranks by relevance+popularity, so we take the
    // top stories and let recency weighting happen downstream via createdAt.
    const url =
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(ind.hnQuery)}` +
      `&tags=story&hitsPerPage=50`;

    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      console.warn(`[hn] search → ${res.status}`);
      return [];
    }
    const json = (await res.json()) as { hits?: HnHit[] };
    const items: SourceItem[] = [];
    for (const h of json.hits ?? []) {
      if (!h.title) continue;
      items.push({
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        source: 'hn',
        engagement: (h.points ?? 0) + (h.num_comments ?? 0),
        createdAt: h.created_at_i ? h.created_at_i * 1000 : undefined,
        snippet: 'Hacker News',
      });
    }
    return items;
  },
};
