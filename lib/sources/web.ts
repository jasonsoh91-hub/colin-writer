// Web source adapter — reuses the Tavily plumbing in lib/research.ts.
//
// Runs one basic-depth search per industry query for breadth. Tavily returns no
// engagement counts, so each hit gets a flat weight; cross-source diversity in
// the ranker is what lifts a web-only topic. Gated on TAVILY_API_KEY.

import type { Industry } from '../industries';
import type { SourceAdapter, SourceItem } from './types';
import { tavilySearchTitles } from '../research';

const FLAT_WEIGHT = 5; // web hits have no vote count; give a modest baseline

export const webAdapter: SourceAdapter = {
  name: 'web',
  available: () => !!process.env.TAVILY_API_KEY,
  async fetchItems(ind: Industry): Promise<SourceItem[]> {
    const results = await Promise.allSettled(
      ind.tavilyQueries.map(q => tavilySearchTitles(q, 10)),
    );
    const items: SourceItem[] = [];
    const seen = new Set<string>();
    for (const r of results) {
      if (r.status !== 'fulfilled') {
        console.warn(`[web] tavily query rejected: ${r.reason}`);
        continue;
      }
      for (const hit of r.value) {
        if (seen.has(hit.url)) continue;
        seen.add(hit.url);
        items.push({
          title: hit.title,
          url: hit.url,
          source: 'web',
          engagement: FLAT_WEIGHT,
          snippet: hit.snippet?.slice(0, 200),
        });
      }
    }
    return items;
  },
};
