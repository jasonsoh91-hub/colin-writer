// Social source adapters — X / TikTok / Instagram.
//
// REALITY CHECK (2026):
//  - X (Twitter): recent-search requires the paid Basic tier (~$200/mo). The
//    free tier CANNOT search. So the X adapter is REAL-BUT-GATED: it only runs
//    when X_BEARER_TOKEN is set, otherwise it reports itself unavailable and is
//    listed under `skipped` in the result.
//  - TikTok / Instagram: no public read API. Any data path is fragile scraping
//    that violates ToS. Shipped as honest stubs that always return [] and are
//    always skipped — so the UI never implies coverage we don't have.
//
// When a viable key/path appears, only these adapters change; orchestrator + UI
// already handle them via the SourceAdapter contract.

import type { Industry } from '../industries';
import type { SourceAdapter, SourceItem } from './types';

interface XTweet {
  id: string;
  text: string;
  public_metrics?: { like_count?: number; retweet_count?: number; reply_count?: number };
  created_at?: string;
}

export const xAdapter: SourceAdapter = {
  name: 'x',
  available: () => !!process.env.X_BEARER_TOKEN,
  async fetchItems(ind: Industry): Promise<SourceItem[]> {
    const token = process.env.X_BEARER_TOKEN;
    if (!token) return [];
    try {
      // Build a recent-search query from the industry's trend keywords.
      const terms = (ind.trendsKeywords.length ? ind.trendsKeywords : [ind.name])
        .slice(0, 5).join(' OR ');
      const q = encodeURIComponent(`(${terms}) -is:retweet lang:en`);
      const url =
        `https://api.twitter.com/2/tweets/search/recent?query=${q}` +
        `&max_results=50&tweet.fields=public_metrics,created_at`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) {
        console.warn(`[x] search → ${res.status}`);
        return [];
      }
      const json = (await res.json()) as { data?: XTweet[] };
      return (json.data ?? []).map(t => {
        const m = t.public_metrics ?? {};
        return {
          title: t.text.replace(/\s+/g, ' ').trim().slice(0, 200),
          url: `https://x.com/i/web/status/${t.id}`,
          source: 'x' as const,
          engagement: (m.like_count ?? 0) + (m.retweet_count ?? 0) + (m.reply_count ?? 0),
          createdAt: t.created_at ? Date.parse(t.created_at) : undefined,
          snippet: 'X',
        };
      });
    } catch (err) {
      console.warn(`[x] failed: ${err instanceof Error ? err.message : err}`);
      return [];
    }
  },
};

// No public API — always unavailable, always skipped. Documented, not silent.
export const tiktokAdapter: SourceAdapter = {
  name: 'tiktok',
  available: () => false,
  async fetchItems(): Promise<SourceItem[]> {
    console.warn('[tiktok] no public read API — skipped');
    return [];
  },
};

export const instagramAdapter: SourceAdapter = {
  name: 'instagram',
  available: () => false,
  async fetchItems(): Promise<SourceItem[]> {
    console.warn('[instagram] no public read API — skipped');
    return [];
  },
};
