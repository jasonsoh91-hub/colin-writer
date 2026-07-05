// Reddit source adapter.
//
// Reddit now hard-403s unauthenticated .json requests from datacenter IPs
// (incl. Vercel), so anon access is unreliable. Preferred path is app-only
// OAuth: set REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET (free — create a "script"
// app at https://www.reddit.com/prefs/apps). We then mint an application-only
// bearer token and hit oauth.reddit.com. If no creds are set we fall back to
// anon www.reddit.com (works from some residential IPs, 403s from most hosts).
//
// engagement = ups + comments.

import type { Industry } from '../industries';
import { type SourceAdapter, type SourceItem, BROWSER_UA } from './types';

// Reddit asks for a descriptive UA of the form platform:appid:version (by /u/x).
const REDDIT_UA = 'web:colin-writer-research:v1.0 (trend discovery)';

interface RedditChild {
  data: {
    title: string;
    permalink: string;
    ups?: number;
    num_comments?: number;
    created_utc?: number;
    stickied?: boolean;
    over_18?: boolean;
  };
}

// ── App-only OAuth token (cached in-module until ~expiry) ──────────────────────
let tokenCache: { token: string; exp: number } | null = null;

async function getAppToken(): Promise<string | null> {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (tokenCache && Date.now() < tokenCache.exp) return tokenCache.token;

  const basic = Buffer.from(`${id}:${secret}`).toString('base64');
  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': REDDIT_UA,
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    console.warn(`[reddit] OAuth token → ${res.status}`);
    return null;
  }
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  tokenCache = {
    token: json.access_token,
    exp: Date.now() + (json.expires_in ?? 3600) * 1000 - 60_000, // 1min safety margin
  };
  return tokenCache.token;
}

async function fetchSubreddit(sub: string, token: string | null): Promise<SourceItem[]> {
  const base = token ? 'https://oauth.reddit.com' : 'https://www.reddit.com';
  const endpoint = `${base}/r/${encodeURIComponent(sub)}/top.json?t=week&limit=50`;
  const headers: Record<string, string> = {
    'User-Agent': token ? REDDIT_UA : BROWSER_UA,
    Accept: 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(endpoint, { headers });
  if (!res.ok) {
    console.warn(`[reddit] r/${sub} → ${res.status}${!token ? ' (no OAuth creds — set REDDIT_CLIENT_ID/SECRET)' : ''}`);
    return [];
  }
  const json = (await res.json()) as { data?: { children?: RedditChild[] } };
  const items: SourceItem[] = [];
  for (const c of json.data?.children ?? []) {
    const d = c.data;
    if (d.stickied || d.over_18 || !d.title) continue;
    items.push({
      title: d.title,
      url: `https://www.reddit.com${d.permalink}`,
      source: 'reddit',
      engagement: (d.ups ?? 0) + (d.num_comments ?? 0),
      createdAt: d.created_utc ? d.created_utc * 1000 : undefined,
      snippet: `r/${sub}`,
    });
  }
  return items;
}

export const redditAdapter: SourceAdapter = {
  name: 'reddit',
  available: () => true, // always attempts; OAuth when creds exist, else anon best-effort
  async fetchItems(ind: Industry): Promise<SourceItem[]> {
    const token = await getAppToken();
    const results = await Promise.allSettled(ind.subreddits.map(s => fetchSubreddit(s, token)));
    const items: SourceItem[] = [];
    for (const r of results) {
      if (r.status === 'fulfilled') items.push(...r.value);
      else console.warn(`[reddit] subreddit fetch rejected: ${r.reason}`);
    }
    return items;
  },
};
