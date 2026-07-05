'use client';

import { useState } from 'react';
import Link from 'next/link';
import { INDUSTRIES, DEFAULT_INDUSTRY_ID } from '@/lib/industries';
import { PERSONAS } from '@/lib/personas';
import PlatformNav from '@/components/PlatformNav';

// Mirror of the server-side TrendingResult shape (lib/trending.ts).
type SourceName = 'reddit' | 'web' | 'hn' | 'trends' | 'x' | 'tiktok' | 'instagram';
interface SourceItem { title: string; url: string; source: SourceName; engagement: number; snippet?: string }
interface TrendingTopic {
  topic: string; summary: string; score: number;
  sources: SourceItem[]; sourceCounts: Partial<Record<SourceName, number>>;
}
interface TrendingResult {
  industryId: string; generatedAt: number;
  ranTools: SourceName[]; skipped: SourceName[];
  topics: TrendingTopic[];
}

const SOURCE_LABEL: Record<SourceName, string> = {
  reddit: 'Reddit', web: 'Web', hn: 'HN', trends: 'Trends', x: 'X', tiktok: 'TikTok', instagram: 'Instagram',
};

const activePersonas = PERSONAS.filter(p => p.active);

export default function ResearchPage() {
  const [industryId, setIndustryId] = useState(DEFAULT_INDUSTRY_ID);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrendingResult | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [personaByTopic, setPersonaByTopic] = useState<Record<number, string>>({});

  async function run() {
    setLoading(true);
    setError('');
    setResult(null);
    setExpanded(null);
    try {
      const res = await fetch('/api/trending', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ industryId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      setResult(data as TrendingResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Handoff to the writer: stash topic + persona, then navigate. app/page.tsx
  // reads these on mount and pre-fills.
  function writeWith(topic: string, personaId: string) {
    try {
      localStorage.setItem('pending-topic', topic);
      localStorage.setItem('pending-persona', personaId);
    } catch {}
    window.location.href = '/';
  }

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white font-sans">
      <PlatformNav current="radar" />
      {/* ── Header ── */}
      <header className="border-b border-[#1a1a1a] bg-[#0d0d0d] sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-[#d4af37] font-bold text-lg tracking-widest uppercase">Top30Media</span>
            <span className="text-[#2a2a2a]">|</span>
            <span className="text-white font-medium">Research Agent</span>
            <span className="text-[10px] text-[#444] uppercase tracking-widest ml-1">Trending Topics</span>
          </div>
          <Link
            href="/"
            className="px-3 py-1.5 text-xs border border-[#333] rounded-md text-[#aaa] hover:border-[#d4af37]/60 hover:text-white transition"
          >
            ← Writer
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-white">What's being talked about?</h1>
          <p className="text-sm text-[#666] mt-1">
            Pick an industry. We scan Reddit, the web, Hacker News and Google Trends, then cluster the
            chatter into ranked topics you can hand straight to a writer.
          </p>
        </div>

        {/* Industry selector */}
        <p className="text-[10px] font-medium text-[#666] uppercase tracking-widest mb-2">Industry</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-5">
          {INDUSTRIES.map(ind => (
            <button
              key={ind.id}
              onClick={() => setIndustryId(ind.id)}
              className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-all ${
                industryId === ind.id
                  ? 'border-[#d4af37]/60 bg-[#d4af37]/8 text-[#d4af37] font-medium'
                  : 'border-[#222] bg-[#0d0d0d] text-[#666] hover:border-[#333] hover:text-[#aaa]'
              }`}
            >
              {ind.name}
            </button>
          ))}
        </div>

        <button
          onClick={run}
          disabled={loading}
          className="px-5 py-2.5 rounded-lg bg-[#d4af37] text-[#0d0d0d] text-sm font-semibold hover:bg-[#d8b85b] disabled:opacity-40 transition-colors"
        >
          {loading ? 'Scanning Reddit, web, HN…' : 'Find Trending Topics'}
        </button>

        {error && (
          <div className="mt-5 rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-8">
            {/* Honesty line — which sources actually ran */}
            <div className="text-[11px] text-[#555] mb-4 flex flex-wrap gap-x-4 gap-y-1">
              <span>Sources used: <span className="text-[#8a8a8a]">{result.ranTools.map(s => SOURCE_LABEL[s]).join(', ') || 'none'}</span></span>
              {result.skipped.length > 0 && (
                <span>Skipped (no key/API): <span className="text-[#8a8a8a]">{result.skipped.map(s => SOURCE_LABEL[s]).join(', ')}</span></span>
              )}
            </div>

            {result.topics.length === 0 && (
              <div className="text-[#666] text-sm">No topics found — try another industry or run again.</div>
            )}

            <div className="space-y-3">
              {result.topics.map((t, i) => (
                <div key={i} className="rounded-xl border border-[#1e1e1e] bg-[#111] p-4">
                  <div className="flex items-start gap-3">
                    <span className="text-[#d4af37] font-bold text-lg leading-none mt-0.5 w-6 shrink-0">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-white font-medium">{t.topic}</h3>
                      <p className="text-sm text-[#888] mt-1">{t.summary}</p>

                      {/* Signal badges */}
                      <div className="flex flex-wrap items-center gap-2 mt-2.5">
                        <span className="text-[11px] text-[#d4af37]">🔥 {t.score.toLocaleString()}</span>
                        {(Object.entries(t.sourceCounts) as [SourceName, number][]).map(([s, n]) => (
                          <span key={s} className="text-[10px] px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[#888] border border-[#222]">
                            {SOURCE_LABEL[s]} {n}
                          </span>
                        ))}
                        <button
                          onClick={() => setExpanded(expanded === i ? null : i)}
                          className="text-[10px] text-[#555] hover:text-[#aaa] underline"
                        >
                          {expanded === i ? 'hide sources' : `${t.sources.length} sources`}
                        </button>
                      </div>

                      {/* Source links */}
                      {expanded === i && (
                        <ul className="mt-3 space-y-1.5 border-l border-[#222] pl-3">
                          {t.sources.map((s, j) => (
                            <li key={j} className="text-[12px] text-[#777]">
                              <span className="text-[#555] mr-1.5">[{SOURCE_LABEL[s.source]}]</span>
                              <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">
                                {s.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Handoff to writer */}
                      <div className="flex items-center gap-2 mt-3">
                        <select
                          value={personaByTopic[i] ?? activePersonas[0].id}
                          onChange={e => setPersonaByTopic(prev => ({ ...prev, [i]: e.target.value }))}
                          className="text-[12px] bg-[#0d0d0d] border border-[#222] rounded px-2 py-1.5 text-[#aaa] focus:border-[#d4af37]/60 outline-none"
                        >
                          {activePersonas.map(p => (
                            <option key={p.id} value={p.id}>{p.label}</option>
                          ))}
                        </select>
                        <button
                          onClick={() => writeWith(t.topic, personaByTopic[i] ?? activePersonas[0].id)}
                          className="text-[12px] px-3 py-1.5 rounded border border-[#d4af37]/40 text-[#d4af37] hover:bg-[#d4af37]/10 hover:border-[#d4af37]/70 transition-colors"
                        >
                          Write this →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
