// Normalized item shape + adapter contract for the research/trending agent.
//
// Every data source (Reddit, web/Tavily, HN, Google Trends, X/social) maps its
// raw payload into a SourceItem so lib/trending.ts can cluster + rank them
// uniformly. Adding a new source = implement SourceAdapter, register it in
// lib/trending.ts. Nothing else needs to change.

import type { Industry } from '../industries';

export type SourceName = 'reddit' | 'web' | 'hn' | 'trends' | 'x' | 'tiktok' | 'instagram';

export interface SourceItem {
  title: string;
  url: string;
  source: SourceName;
  engagement: number;   // normalized: upvotes+comments, points, or a flat weight
  createdAt?: number;    // epoch ms — used for light recency weighting
  snippet?: string;      // optional context for the clustering LLM
}

export interface SourceAdapter {
  name: SourceName;
  // Cheap synchronous gate — key present / source usable. Adapters that need a
  // key return false when it's absent so findTrending records them as skipped.
  available(): boolean;
  // Must never throw for expected failures — return [] and log. findTrending
  // wraps this in allSettled anyway, but returning [] keeps ran/skipped honest.
  fetchItems(ind: Industry): Promise<SourceItem[]>;
}

// Shared browser UA — Reddit + others 429/403 the default node-fetch UA.
export const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
