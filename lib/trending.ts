// Trending-topics orchestrator for the research agent.
//
// findTrending(industryId):
//   1. load industry config
//   2. run every available source adapter IN PARALLEL (allSettled — one source
//      failing never kills the run; record ran vs skipped)
//   3. cap items to bound LLM cost
//   4. LLM-cluster raw items into distinct topics (OpenRouter, cheap model)
//   5. score + rank clusters (Σ engagement × cross-source diversity, light recency)
//
// Reuses the OpenRouter client pattern from lib/generator.ts. This is a NEW
// third concern — it does not touch generate/humanize (see colin-writer-architecture).

import OpenAI from 'openai';
import { getIndustry } from './industries';
import type { SourceAdapter, SourceItem, SourceName } from './sources/types';
import { redditAdapter } from './sources/reddit';
import { hnAdapter } from './sources/hn';
import { webAdapter } from './sources/web';
import { trendsAdapter } from './sources/trends';
import { xAdapter, tiktokAdapter, instagramAdapter } from './sources/social';

const ADAPTERS: SourceAdapter[] = [
  redditAdapter, hnAdapter, webAdapter, trendsAdapter, xAdapter, tiktokAdapter, instagramAdapter,
];

const MAX_ITEMS = 120;         // cap fed to the clustering LLM
const CLUSTER_MODEL = 'anthropic/claude-sonnet-4-5';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1h — protects the Tavily monthly quota

export interface TrendingTopic {
  topic: string;
  summary: string;
  score: number;
  sources: SourceItem[];
  sourceCounts: Partial<Record<SourceName, number>>;
}

export interface TrendingResult {
  industryId: string;
  generatedAt: number;
  ranTools: SourceName[];
  skipped: SourceName[];
  topics: TrendingTopic[];
}

function getClient() {
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY,
  });
}

// Module-level cache. app-runtime Date.now() is fine (only the workflow sandbox
// forbids it). Keyed by industry.
const cache = new Map<string, { at: number; result: TrendingResult }>();

interface ClusterResponse {
  clusters: { topic: string; summary: string; itemIndexes: number[] }[];
}

async function clusterItems(industryName: string, items: SourceItem[]): Promise<ClusterResponse> {
  const indexed = items
    .map((it, i) => `${i}. [${it.source}] ${it.title}${it.snippet ? ` — ${it.snippet}` : ''}`)
    .join('\n');

  const system =
    `You are a trend analyst for the ${industryName} industry. You are given a numbered list ` +
    `of items scraped from Reddit, the web, Hacker News, Google Trends and social media. ` +
    `Group them into 6-10 DISTINCT trending topics. Merge near-duplicates and different ` +
    `phrasings of the same story into one topic. Ignore off-industry noise. For each topic give ` +
    `a short punchy title (<=8 words) and a one-sentence summary of why it's being discussed. ` +
    `Return ONLY JSON: {"clusters":[{"topic":string,"summary":string,"itemIndexes":number[]}]} ` +
    `where itemIndexes are the list numbers that belong to that topic.`;

  const res = await getClient().chat.completions.create({
    model: CLUSTER_MODEL,
    max_tokens: 2000,
    temperature: 0.3,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: `Items:\n${indexed}` },
    ],
  });

  const raw = res.choices[0]?.message?.content ?? '{"clusters":[]}';
  // Models often wrap JSON in ```json fences despite response_format — strip
  // fences and fall back to the outermost {...} block.
  const cleaned = raw.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
  const jsonText = cleaned.startsWith('{')
    ? cleaned
    : cleaned.slice(cleaned.indexOf('{'), cleaned.lastIndexOf('}') + 1);
  try {
    const parsed = JSON.parse(jsonText) as ClusterResponse;
    return { clusters: parsed.clusters ?? [] };
  } catch {
    console.warn('[trending] cluster JSON parse failed:', raw.slice(0, 120));
    return { clusters: [] };
  }
}

function scoreCluster(sources: SourceItem[]): number {
  const totalEngagement = sources.reduce((s, it) => s + it.engagement, 0);
  const distinctSources = new Set(sources.map(s => s.source)).size;
  const diversityBonus = 1 + 0.3 * (distinctSources - 1);
  // Light recency: fraction of items from the last 3 days nudges score up.
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const recent = sources.filter(s => s.createdAt && s.createdAt > cutoff).length;
  const recencyBonus = 1 + 0.15 * (sources.length ? recent / sources.length : 0);
  return Math.round(totalEngagement * diversityBonus * recencyBonus);
}

export async function findTrending(industryId: string): Promise<TrendingResult> {
  const cached = cache.get(industryId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;

  const industry = getIndustry(industryId);
  const active = ADAPTERS.filter(a => a.available());
  // skipped = unavailable (no key/API) + attempted-but-contributed-nothing
  // (e.g. Reddit blocked without OAuth). ranTools = actually contributed data.
  // Keeps the UI honest — a source only counts as "used" if it returned items.
  const skipped: SourceName[] = ADAPTERS.filter(a => !a.available()).map(a => a.name);

  // Run every active adapter in parallel; a rejection just yields no items.
  const settled = await Promise.allSettled(active.map(a => a.fetchItems(industry)));
  const ranTools: SourceName[] = [];
  let items: SourceItem[] = [];
  settled.forEach((r, i) => {
    const adapter = active[i];
    if (r.status === 'fulfilled' && r.value.length > 0) {
      ranTools.push(adapter.name);
      items.push(...r.value);
    } else {
      skipped.push(adapter.name);
      if (r.status === 'rejected') console.warn(`[trending] ${adapter.name} rejected: ${r.reason}`);
    }
  });

  // Cap to the highest-engagement items before the LLM call.
  items = items.sort((a, b) => b.engagement - a.engagement).slice(0, MAX_ITEMS);

  let topics: TrendingTopic[] = [];
  if (items.length > 0) {
    const { clusters } = await clusterItems(industry.name, items);
    topics = clusters
      .map(c => {
        const backing = (c.itemIndexes ?? [])
          .filter(i => i >= 0 && i < items.length)
          .map(i => items[i]);
        if (backing.length === 0) return null;
        const sourceCounts: Partial<Record<SourceName, number>> = {};
        for (const it of backing) sourceCounts[it.source] = (sourceCounts[it.source] ?? 0) + 1;
        return {
          topic: c.topic,
          summary: c.summary,
          score: scoreCluster(backing),
          sources: backing.sort((a, b) => b.engagement - a.engagement),
          sourceCounts,
        } as TrendingTopic;
      })
      .filter((t): t is TrendingTopic => t !== null)
      .sort((a, b) => b.score - a.score);
  }

  const result: TrendingResult = {
    industryId: industry.id,
    generatedAt: Date.now(),
    ranTools,
    skipped,
    topics,
  };
  cache.set(industryId, { at: Date.now(), result });
  return result;
}
