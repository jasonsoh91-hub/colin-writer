'use client';

import { useState, useRef, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { PERSONAS, DEFAULT_PERSONA_ID, getPersona } from '@/lib/personas';
import PlatformNav from '@/components/PlatformNav';

// Split article into paragraphs. Prefer blank-line separation; fall back to
// single newlines when the text isn't double-spaced. Mirrors server logic in
// /api/refine so hook/body/ending boundaries line up.
function splitParas(text: string): string[] {
  let paras = text.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
  if (paras.length < 3) paras = text.split(/\n/).map(s => s.trim()).filter(Boolean);
  return paras;
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface HistoryItem { topic: string; article: string; timestamp: number; options: GenerateOptions }
interface ReviewForm { rating: number; what_worked: string; what_to_improve: string; phrases_to_avoid: string; phrases_to_use_more: string }
interface GenerateOptions { genre?: string; tone?: string; historicalDepth?: string; witLevel?: string; culturalFraming?: string; pov?: string; openingHook?: string; sourceNotes?: string }
interface Taxonomy {
  genres: { id: string; name: string; description: string; depth: string; examples: string[] }[];
  tones: { id: string; name: string; description: string }[];
  style_options: {
    historical_depth: { id: string; label: string }[];
    wit_level: { id: string; label: string }[];
    cultural_framing: { id: string; label: string }[];
    pov: { id: string; label: string }[];
  };
  opening_hook_types: { id: string; label: string; description: string }[];
}
interface SimilarityReport {
  colinAvgWordCount: number; colinAvgSentenceLength: number;
  article: { wordCount: number; avgSentenceLength: number; paragraphCount: number; colinPhrasesFound: string[]; genericPhrasesFound: string[]; startsWithHook: boolean; hasHistoricalRef: boolean; hasCulturalRef: boolean };
  textStyleScore: number; avgRating: number;
  ratingTrend: { review: number; rating: number; label: string }[];
  totalReviews: number; overallSimilarity: number;
}

const emptyReview = (): ReviewForm => ({ rating: 7, what_worked: '', what_to_improve: '', phrases_to_avoid: '', phrases_to_use_more: '' });
const emptyOptions = (): GenerateOptions => ({});

// ── Micro components ──────────────────────────────────────────────────────────

function GoldDivider() {
  return <div className="h-px bg-gradient-to-r from-transparent via-[#d4af37] to-transparent opacity-30 my-1" />;
}

function SelectCard({ label, options, value, onChange }: { label: string; options: { id: string; label: string; description?: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <p className="text-[10px] font-medium text-[#666] uppercase tracking-widest mb-2">{label}</p>
      <div className="grid grid-cols-1 gap-1.5">
        {options.map(opt => (
          <button
            key={opt.id}
            onClick={() => onChange(value === opt.id ? '' : opt.id)}
            className={`text-left px-3 py-2 rounded-lg border text-sm transition-all ${
              value === opt.id
                ? 'border-[#d4af37]/60 bg-[#d4af37]/8 text-white'
                : 'border-[#222] bg-[#0d0d0d] text-[#666] hover:border-[#333] hover:text-[#aaa]'
            }`}
          >
            <span className={`font-medium ${value === opt.id ? 'text-[#d4af37]' : ''}`}>{opt.label}</span>
            {opt.description && <span className="block text-[11px] text-[#444] mt-0.5">{opt.description}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, highlight }: { label: string; value: string | number; sub?: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${highlight ? 'border-[#d4af37]/50 bg-[#d4af37]/5' : 'border-[#2a2a2a] bg-[#161616]'}`}>
      <p className="text-xs text-[#888] uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-2xl font-bold ${highlight ? 'text-[#d4af37]' : 'text-white'}`}>{value}</p>
      {sub && <p className="text-xs text-[#555] mt-1">{sub}</p>}
    </div>
  );
}

function SimilarityGauge({ score }: { score: number }) {
  const radius = 54; const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 75 ? '#4ade80' : score >= 50 ? '#d4af37' : '#f87171';
  return (
    <div className="flex flex-col items-center">
      <svg width="140" height="140" className="-rotate-90">
        <circle cx="70" cy="70" r={radius} fill="none" stroke="#2a2a2a" strokeWidth="10" />
        <circle cx="70" cy="70" r={radius} fill="none" stroke={color} strokeWidth="10" strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s ease' }} />
      </svg>
      <div className="-mt-20 flex flex-col items-center">
        <span className="text-3xl font-bold text-white">{score}%</span>
        <span className="text-xs text-[#888] mt-1">similarity</span>
      </div>
    </div>
  );
}

function StyleBar({ label, value, max = 100 }: { label: string; value: number; max?: number }) {
  const pct = Math.round((value / max) * 100);
  const color = pct >= 70 ? '#4ade80' : pct >= 40 ? '#d4af37' : '#f87171';
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs mb-1"><span className="text-[#aaa]">{label}</span><span className="text-[#888]">{value}/{max}</span></div>
      <div className="h-1.5 bg-[#2a2a2a] rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

// ── Clone Progress Banner ─────────────────────────────────────────────────────

function CloneProgress({ metrics }: { metrics: SimilarityReport }) {
  const score = metrics.overallSimilarity;
  const ratings = metrics.ratingTrend;
  const lastRating = ratings[ratings.length - 1]?.rating ?? null;
  const prevRating = ratings[ratings.length - 2]?.rating ?? null;
  const ratingDelta = lastRating !== null && prevRating !== null ? lastRating - prevRating : null;

  const phase =
    metrics.totalReviews === 0 ? 'Text analysis only — submit a review to start the learning loop' :
    score >= 85 ? 'Near clone — voice nearly identical' :
    score >= 70 ? 'Getting close — style clearly developing' :
    score >= 55 ? 'Learning — patterns emerging' :
    'Early stage — more reviews needed';

  const color = score >= 75 ? '#4ade80' : score >= 50 ? '#d4af37' : '#f87171';

  return (
    <div className="bg-[#111] border border-[#1a1a1a] rounded-xl px-6 py-4 mb-5 flex items-center gap-8">
      <div className="flex-shrink-0 text-center w-20">
        <p className="text-[9px] text-[#444] uppercase tracking-widest mb-1">Clone Progress</p>
        <span className="text-4xl font-bold leading-none" style={{ color }}>{score}%</span>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex justify-between text-[10px] mb-1.5">
          <span className="text-[#444]">{phase}</span>
          {ratingDelta !== null && (
            <span className={ratingDelta > 0 ? 'text-green-400' : ratingDelta < 0 ? 'text-red-400' : 'text-[#555]'}>
              {ratingDelta > 0 ? '↑' : ratingDelta < 0 ? '↓' : '→'} {Math.abs(ratingDelta)} pts last review
            </span>
          )}
        </div>
        <div className="h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${score}%`, backgroundColor: color }} />
        </div>
        {ratings.length > 0 && (
          <div className="flex gap-1.5 mt-2 items-center">
            <span className="text-[9px] text-[#333] uppercase tracking-widest mr-1">Rounds</span>
            {ratings.map((r, i) => (
              <div key={i} title={`Round ${i + 1}: ${r.rating}/10 — ${r.label}`}
                className="w-5 h-5 rounded flex items-center justify-center text-[9px] font-bold border"
                style={{
                  backgroundColor: r.rating >= 7 ? '#16653480' : r.rating >= 5 ? '#78350f80' : '#7f1d1d80',
                  borderColor: r.rating >= 7 ? '#4ade8044' : r.rating >= 5 ? '#d4af3744' : '#f8717144',
                  color: r.rating >= 7 ? '#4ade80' : r.rating >= 5 ? '#d4af37' : '#f87171',
                }}>
                {r.rating}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex-shrink-0 text-right space-y-1">
        <p className="text-[10px] text-[#555]"><span className="text-white font-medium">{metrics.totalReviews}</span> review{metrics.totalReviews !== 1 ? 's' : ''} logged</p>
        {metrics.avgRating > 0 && (
          <p className="text-[10px] text-[#555]">Colin avg <span className="font-medium" style={{ color }}>{metrics.avgRating.toFixed(1)}/10</span></p>
        )}
        <p className="text-[10px] text-[#555]">text score <span className="text-white font-medium">{metrics.textStyleScore}%</span></p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function Home() {
  const [topic, setTopic] = useState('');
  const [options, setOptions] = useState<GenerateOptions>(emptyOptions());
  const [article, setArticle] = useState('');
  const [generating, setGenerating] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [scraping, setScraping] = useState(false);
  const [scrapeStatus, setScrapeStatus] = useState('');
  const [activeTab, setActiveTab] = useState<'write' | 'metrics'>('write');
  const [showCustomize, setShowCustomize] = useState(false);

  const [taxonomy, setTaxonomy] = useState<Taxonomy | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [review, setReview] = useState<ReviewForm>(emptyReview());
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const [metrics, setMetrics] = useState<SimilarityReport | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [feedbackRound, setFeedbackRound] = useState(0);
  const [reviewError, setReviewError] = useState('');

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const [activePersonaId, setActivePersonaId] = useState(DEFAULT_PERSONA_ID);
  const [personaMenuOpen, setPersonaMenuOpen] = useState(false);
  const activePersona = getPersona(activePersonaId);

  const [researchSources, setResearchSources] = useState<{ url: string; title: string }[]>([]);
  const [researching, setResearching] = useState(false);

  const [humanized, setHumanized] = useState('');
  const [humanizing, setHumanizing] = useState(false);
  const [activeArticleView, setActiveArticleView] = useState<'original' | 'humanized'>('original');
  const [humanizeReport, setHumanizeReport] = useState<{
    finalScore: { score: number; label: string; reasons: string[] };
    passes: { pass: number; score: { score: number; label: string } }[];
    targetScore: number;
  } | null>(null);

  // GPTZero real-detector check on the currently-viewed article text.
  const [gptzero, setGptzero] = useState<
    { configured: boolean; humanPct: number; aiPct: number; mixedPct: number; predictedClass: string } | null
  >(null);
  const [detecting, setDetecting] = useState(false);

  // Master-story spine: the article can be saved as a `stories` row (Phase 1).
  const [storyId, setStoryId] = useState<string | null>(null);
  const [savingStory, setSavingStory] = useState(false);
  const [storyStatus, setStoryStatus] = useState('');

  // Section refine: pick hook / body / ending, fetch 3 in-voice alternatives, apply one.
  const [refineSection, setRefineSection] = useState<null | 'hook' | 'body' | 'ending'>(null);
  const [refineOptions, setRefineOptions] = useState<string[]>([]);
  const [refining, setRefining] = useState(false);

  const articleRef = useRef<string>('');

  useEffect(() => {
    fetch('/api/taxonomy').then(r => r.ok ? r.json() : null).then(d => d && setTaxonomy(d));
    try {
      // Handoff from the /research page: a picked trending topic stashes
      // pending-topic + pending-persona in localStorage, then routes here.
      const pendingTopic = localStorage.getItem('pending-topic');
      const pendingPersona = localStorage.getItem('pending-persona');
      if (pendingPersona && PERSONAS.some(p => p.id === pendingPersona)) {
        setActivePersonaId(pendingPersona);
      } else {
        const persona = localStorage.getItem('active-persona');
        if (persona && PERSONAS.some(p => p.id === persona)) setActivePersonaId(persona);
      }
      if (pendingTopic) setTopic(pendingTopic);
      localStorage.removeItem('pending-topic');
      localStorage.removeItem('pending-persona');
    } catch {}
  }, []);

  // Per-persona history load + reset when switching
  useEffect(() => {
    try {
      localStorage.setItem('active-persona', activePersonaId);
      const key = activePersonaId === 'colin' ? 'colin-history' : `history-${activePersonaId}`;
      const saved = localStorage.getItem(key);
      setHistory(saved ? JSON.parse(saved) : []);
    } catch {}
    // Clear in-flight article state so switching personas doesn't leak content across writers
    setArticle('');
    setHumanized('');
    setHumanizeReport(null);
    setMetrics(null);
    setShowReview(false);
    setReviewSubmitted(false);
    setResearchSources([]);
    setStoryId(null);
    setStoryStatus('');
    articleRef.current = '';
  }, [activePersonaId]);

  useEffect(() => {
    if (history.length > 0) {
      try {
        const key = activePersonaId === 'colin' ? 'colin-history' : `history-${activePersonaId}`;
        localStorage.setItem(key, JSON.stringify(history));
      } catch {}
    }
  }, [history, activePersonaId]);

  async function fetchMetrics(text: string) {
    setLoadingMetrics(true);
    try {
      const res = await fetch('/api/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ article: text }) });
      setMetrics(await res.json());
    } catch (_) { /* silent */ }
    finally { setLoadingMetrics(false); }
  }

  async function handleGenerate() {
    if (!topic.trim() || generating) return;
    setGenerating(true); setArticle(''); setShowReview(false); setReviewSubmitted(false); setReview(emptyReview()); setMetrics(null); setGptzero(null); setHumanized('');
    setResearchSources([]); setStoryId(null); setStoryStatus('');
    // Show "Researching..." for CNN personas (auto-research runs server-side before stream starts).
    const willResearch = activePersonaId !== 'colin' && !options.sourceNotes?.trim();
    if (willResearch) setResearching(true);
    articleRef.current = '';
    try {
      const res = await fetch('/api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, options, personaId: activePersonaId }) });
      setResearching(false);
      if (!res.ok || !res.body) throw new Error(`Error ${res.status}`);

      // Parse research source URLs from response header (if any)
      const rawHeader = res.headers.get('X-Research-Sources');
      if (rawHeader) {
        try { setResearchSources(JSON.parse(decodeURIComponent(rawHeader))); } catch {}
      }

      const reader = res.body.getReader(); const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        articleRef.current += decoder.decode(value, { stream: true });
        setArticle(articleRef.current);
      }
      setHistory(prev => [{ topic, article: articleRef.current, timestamp: Date.now(), options }, ...prev.slice(0, 9)]);
      // Similarity analyzer is Colin-corpus-specific; skip for other personas until they have their own analyzer.
      if (activePersonaId === 'colin') fetchMetrics(articleRef.current);
    } catch (err) { setArticle(`Error: ${err}`); }
    finally { setGenerating(false); setResearching(false); }
  }

  async function handleSubmitReview(regenerate = false) {
    if (submittingReview) return;
    setSubmittingReview(true);
    setReviewError('');
    try {
      const res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, article: articleRef.current, ...review }) });
      const data = await res.json();
      if (data.success) {
        setReviewSubmitted(true);
        setShowReview(false);
        setSubmittingReview(false);
        if (regenerate) {
          setFeedbackRound(r => r + 1);
          setActiveTab('write');
          handleGenerate();
        } else {
          fetchMetrics(articleRef.current);
        }
      } else {
        setReviewError(data.error ?? 'Failed to save review. Check Supabase connection.');
      }
    } catch (err) {
      setReviewError(`Network error: ${err}`);
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleScrape() {
    setScraping(true); setScrapeStatus("Re-scraping Colin's articles...");
    try {
      const res = await fetch('/api/scrape', { method: 'POST' });
      const data = await res.json();
      setScrapeStatus(data.error ? `Error: ${data.error}` : `✓ ${data.articlesCount} articles refreshed`);
    } catch (err) { setScrapeStatus(`Error: ${err}`); }
    finally { setScraping(false); }
  }

  async function handleHumanize() {
    if (!articleRef.current || humanizing) return;
    setHumanizing(true);
    setHumanized('');
    setHumanizeReport(null);
    setActiveArticleView('humanized');
    try {
      const res = await fetch('/api/humanize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ article: articleRef.current, personaId: activePersonaId }) });
      if (!res.ok) throw new Error(`Error ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setHumanized(data.article);
      setHumanizeReport({ finalScore: data.finalScore, passes: data.passes, targetScore: data.targetScore });
    } catch (err) { setHumanized(`Error: ${err}`); }
    finally { setHumanizing(false); }
  }

  async function handleDetect() {
    const text = activeArticleView === 'humanized' && humanized ? humanized : articleRef.current;
    if (!text?.trim() || detecting) return;
    setDetecting(true);
    setGptzero(null);
    try {
      const res = await fetch('/api/detect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const data = await res.json();
      setGptzero(data);
    } catch (_) { setGptzero(null); }
    finally { setDetecting(false); }
  }

  async function handleSaveStory() {
    const text = activeArticleView === 'humanized' && humanized ? humanized : articleRef.current;
    if (!text?.trim() || savingStory) return;
    setSavingStory(true);
    setStoryStatus('');
    try {
      const res = await fetch('/api/stories', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, voice: activePersonaId, text, storyId }),
      });
      const data = await res.json();
      if (data.synced && data.story) {
        setStoryId(data.story.id);
        setStoryStatus('saved');
      } else {
        setStoryStatus('unsynced'); // Supabase not configured / stories table missing
      }
    } catch { setStoryStatus('error'); }
    finally { setSavingStory(false); }
  }

  async function handleSuggest() {
    if (!topic.trim() || loadingSuggestions) return;
    setLoadingSuggestions(true);
    setSuggestions([]);
    try {
      const res = await fetch('/api/suggest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic, genre: options.genre }) });
      const data = await res.json();
      if (data.suggestions) setSuggestions(data.suggestions);
    } catch (_) { /* silent */ }
    finally { setLoadingSuggestions(false); }
  }

  async function handleRefine(section: 'hook' | 'body' | 'ending') {
    if (!articleRef.current || refining) return;
    // Toggle off if the same section's panel is already open.
    if (refineSection === section && refineOptions.length) {
      setRefineSection(null); setRefineOptions([]); return;
    }
    setRefining(true); setRefineSection(section); setRefineOptions([]);
    try {
      const res = await fetch('/api/refine', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ article: articleRef.current, section, personaId: activePersonaId, topic }),
      });
      const data = await res.json();
      if (data.options?.length) setRefineOptions(data.options);
      else setRefineOptions([]);
    } catch { setRefineOptions([]); }
    finally { setRefining(false); }
  }

  function applyRefine(choice: string) {
    if (!refineSection) return;
    const paras = splitParas(articleRef.current);
    if (paras.length === 0) return;
    if (refineSection === 'hook') {
      paras[0] = choice;
    } else if (refineSection === 'ending') {
      paras[paras.length - 1] = choice;
    } else {
      const head = paras[0];
      const tail = paras.length > 1 ? paras[paras.length - 1] : '';
      const newBody = splitParas(choice);
      paras.length = 0;
      paras.push(head, ...newBody);
      if (tail) paras.push(tail);
    }
    const next = paras.join('\n\n');
    articleRef.current = next;
    setArticle(next);
    setActiveArticleView('original');
    // Prior humanize/score/metrics are stale after an edit.
    setHumanized(''); setHumanizeReport(null); setGptzero(null);
    if (activePersonaId === 'colin') fetchMetrics(next);
    setRefineSection(null); setRefineOptions([]);
  }

  function setOpt<K extends keyof GenerateOptions>(key: K, val: string) {
    setOptions(prev => ({ ...prev, [key]: prev[key] === val ? undefined : val }));
  }

  const activeOptionCount = Object.values(options).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white font-sans">

      <PlatformNav current="story-studio" />

      {/* ── Header ── */}
      <header className="border-b border-[#1a1a1a] bg-[#0d0d0d] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/top30-logo-white.png" alt="Top 30 Media" className="h-8 w-auto" />
            <span className="text-[#2a2a2a]">|</span>
            <div className="relative">
              <button
                onClick={() => setPersonaMenuOpen(v => !v)}
                className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[#161616] transition-colors"
              >
                <span className="text-white font-medium">{activePersona.label}</span>
                {!activePersona.active && (
                  <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[#666] border border-[#222]">stub</span>
                )}
                <span className="text-[#444] text-xs">{personaMenuOpen ? '▲' : '▼'}</span>
              </button>
              {personaMenuOpen && (
                <div className="absolute top-full left-0 mt-2 w-60 bg-[#0d0d0d] border border-[#222] rounded-lg shadow-2xl z-50 overflow-hidden">
                  {PERSONAS.map(p => (
                    <button
                      key={p.id}
                      onClick={() => { setActivePersonaId(p.id); setPersonaMenuOpen(false); }}
                      className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 border-b border-[#1a1a1a] last:border-0 transition-colors ${
                        p.id === activePersonaId ? 'bg-[#d4af37]/8 text-[#d4af37]' : 'text-[#aaa] hover:bg-[#161616] hover:text-white'
                      }`}
                    >
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{p.label}</span>
                        {p.publication && <span className="text-[10px] text-[#555]">{p.publication}</span>}
                      </div>
                      {!p.active && <span className="text-[9px] uppercase tracking-widest text-[#555]">pending</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span className="text-[10px] text-[#444] uppercase tracking-widest ml-1">AI Style Engine</span>
          </div>
          <div className="flex items-center gap-3">
            {metrics && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#d4af37]/30 bg-[#d4af37]/5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#d4af37] animate-pulse" />
                <span className="text-[#d4af37] text-xs font-medium">{metrics.overallSimilarity}% match</span>
              </div>
            )}
            {metrics && metrics.totalReviews > 0 && (
              <span className="text-xs text-[#444]">{metrics.totalReviews} review{metrics.totalReviews > 1 ? 's' : ''} in loop</span>
            )}
            <a href="/research" className="text-xs px-3 py-1.5 border border-[#d4af37]/30 rounded text-[#d4af37] hover:bg-[#d4af37]/10 hover:border-[#d4af37]/60 transition-colors">
              Research
            </a>
            <a href="/roadmap.html" className="text-xs px-3 py-1.5 border border-[#d4af37]/30 rounded text-[#d4af37] hover:bg-[#d4af37]/10 hover:border-[#d4af37]/60 transition-colors">
              Roadmap
            </a>
            {activePersonaId === 'colin' && (
              <a href="/training" className="text-xs px-3 py-1.5 border border-[#d4af37]/30 rounded text-[#d4af37] hover:bg-[#d4af37]/10 hover:border-[#d4af37]/60 transition-colors">
                Training Dashboard
              </a>
            )}
            {activePersonaId === 'colin' && (
              <button onClick={handleScrape} disabled={scraping} className="text-xs px-3 py-1.5 border border-[#222] rounded text-[#555] hover:text-white hover:border-[#444] disabled:opacity-40 transition-colors">
                {scraping ? 'Refreshing…' : 'Refresh Articles'}
              </button>
            )}
          </div>
        </div>
        {scrapeStatus && <div className="max-w-7xl mx-auto px-6 pb-2 text-xs text-[#555]">{scrapeStatus}</div>}
        <GoldDivider />
      </header>

      {!activePersona.active && (
        <div className="max-w-3xl mx-auto px-6 py-24 text-center">
          <p className="text-[#d4af37] text-5xl mb-6">✦</p>
          <h1 className="text-white text-3xl font-semibold mb-3">{activePersona.label}</h1>
          <p className="text-[#666] text-sm mb-8">Profile not configured yet</p>
          <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-8 text-left space-y-3">
            <p className="text-[#aaa] text-sm leading-relaxed">
              This editor is a placeholder. Once a style profile, taxonomy, and article corpus are added,
              the full generator + humanizer + similarity pipeline will be wired in here — same UI as Colin Writer.
            </p>
            <p className="text-[10px] uppercase tracking-widest text-[#555] pt-2">Pending</p>
            <ul className="text-xs text-[#666] space-y-1.5 list-disc list-inside marker:text-[#333]">
              <li>Voice profile (writing style, banned phrases, signature moves)</li>
              <li>Taxonomy (genres, tones, framing options)</li>
              <li>Article corpus for similarity scoring</li>
              <li>Reviewer pass for feedback loop</li>
            </ul>
            <div className="pt-4">
              <button
                onClick={() => setActivePersonaId('colin')}
                className="text-xs px-4 py-2 border border-[#222] rounded text-[#888] hover:text-white hover:border-[#444] transition-colors"
              >
                ← Switch to Palate
              </button>
            </div>
          </div>
        </div>
      )}

      {activePersona.active && (
      <div className="max-w-7xl mx-auto px-6 py-8 flex gap-6">

        {/* ── History sidebar ── */}
        {history.length > 0 && (
          <aside className="w-44 flex-shrink-0">
            <p className="text-[10px] font-medium text-[#444] uppercase tracking-widest mb-3">History</p>
            <ul className="space-y-1">
              {history.map(item => (
                <li key={item.timestamp}>
                  <button onClick={() => { setTopic(item.topic); setArticle(item.article); articleRef.current = item.article; setOptions(item.options); setShowReview(false); setReviewSubmitted(false); fetchMetrics(item.article); }}
                    className="w-full text-left text-sm px-3 py-2 rounded text-[#666] hover:text-white hover:bg-[#161616] transition-colors truncate">
                    {item.topic}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}

        {/* ── Main ── */}
        <main className="flex-1 min-w-0">

          {/* Clone progress banner */}
          {metrics && <CloneProgress metrics={metrics} />}

          {/* Tab bar (shown after article). Metrics tab only available for Colin (uses Colin corpus analyzer). */}
          {article && (
            <div className="flex gap-1 mb-6 border-b border-[#1a1a1a]">
              {(activePersonaId === 'colin' ? (['write', 'metrics'] as const) : (['write'] as const)).map(tab => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className={`px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${activeTab === tab ? 'border-[#d4af37] text-[#d4af37]' : 'border-transparent text-[#555] hover:text-[#888]'}`}>
                  {tab === 'metrics' ? 'Similarity Report' : 'Article'}
                </button>
              ))}
            </div>
          )}

          {/* ── Input + customization ── */}
          <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-6 mb-6">
            <label className="block text-[10px] font-medium text-[#555] uppercase tracking-widest mb-3">Topic</label>
            <div className="flex gap-3 mb-4">
              <input type="text" value={topic} onChange={e => { setTopic(e.target.value); setSuggestions([]); }} onKeyDown={e => e.key === 'Enter' && handleGenerate()}
                placeholder="e.g. Durian, teh tarik, sourdough, kaya toast, capsaicin…"
                className="flex-1 px-4 py-3 bg-[#0d0d0d] border border-[#222] rounded-lg text-sm text-white placeholder-[#333] focus:outline-none focus:border-[#d4af37]/50 transition-colors" />
              {activePersonaId === 'colin' && (
                <button onClick={() => setShowCustomize(v => !v)}
                  className={`px-4 py-3 rounded-lg border text-sm transition-colors ${showCustomize || activeOptionCount > 0 ? 'border-[#d4af37]/50 text-[#d4af37] bg-[#d4af37]/5' : 'border-[#222] text-[#555] hover:border-[#333] hover:text-[#888]'}`}>
                  Style {activeOptionCount > 0 ? `(${activeOptionCount})` : '↓'}
                </button>
              )}
              {topic.trim() && (
                <button onClick={handleSuggest} disabled={loadingSuggestions}
                  className="px-4 py-3 rounded-lg border border-[#222] text-sm text-[#555] hover:border-[#333] hover:text-[#888] disabled:opacity-40 transition-colors whitespace-nowrap">
                  {loadingSuggestions ? 'Thinking…' : 'Suggest ✦'}
                </button>
              )}
              <button onClick={handleGenerate} disabled={generating || !topic.trim()}
                className="px-6 py-3 bg-[#d4af37] text-[#0d0d0d] text-sm rounded-lg font-semibold hover:bg-[#d4b45a] disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                {researching ? 'Researching…' : generating ? 'Writing…' : 'Generate'}
              </button>
            </div>

            {/* Topic suggestions */}
            {suggestions.length > 0 && (
              <div className="mb-4">
                <p className="text-[10px] font-medium text-[#555] uppercase tracking-widest mb-2">Similar topics — click to use</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s, i) => (
                    <button key={i} onClick={() => { setTopic(s); setSuggestions([]); }}
                      className="px-3 py-2 rounded-lg border border-[#222] bg-[#0d0d0d] text-sm text-[#888] hover:border-[#d4af37]/40 hover:text-white hover:bg-[#d4af37]/5 transition-all text-left">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Source notes — grounds AI in real facts, prevents hallucination */}
            <div className="mb-4">
              <label className="block text-[10px] font-medium text-[#555] uppercase tracking-widest mb-2">
                Source Notes <span className="text-[#333] normal-case tracking-normal">— interview quotes, key facts, venue details (optional but recommended)</span>
              </label>
              <textarea
                value={options.sourceNotes ?? ''}
                onChange={e => setOptions(prev => ({ ...prev, sourceNotes: e.target.value || undefined }))}
                placeholder="Paste real facts here: interview quotes, specific dishes, venue location, chef background, statistics, dates — anything you want the article to be grounded in. Leave empty to let AI infer from topic only."
                rows={3}
                className="w-full px-4 py-3 bg-[#0d0d0d] border border-[#1e1e1e] rounded-lg text-sm text-white placeholder-[#2a2a2a] focus:outline-none focus:border-[#d4af37]/30 resize-none transition-colors"
              />
            </div>

            {/* Customization panel */}
            {showCustomize && taxonomy && (
              <>
                <GoldDivider />
                <div className="mt-4 grid grid-cols-3 gap-6">

                  {/* Genre */}
                  <div className="col-span-1">
                    <p className="text-[10px] font-medium text-[#666] uppercase tracking-widest mb-2">Article Genre</p>
                    <div className="space-y-1.5">
                      {taxonomy.genres.map(g => (
                        <button key={g.id} onClick={() => setOpt('genre', g.id)}
                          className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-all ${options.genre === g.id ? 'border-[#d4af37]/60 bg-[#d4af37]/8 text-white' : 'border-[#1e1e1e] bg-[#0d0d0d] text-[#666] hover:border-[#2a2a2a] hover:text-[#aaa]'}`}>
                          <span className={`font-medium block ${options.genre === g.id ? 'text-[#d4af37]' : ''}`}>{g.name}</span>
                          <span className="text-[11px] text-[#444]">{g.examples.slice(0, 2).join(', ')}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tone + Depth */}
                  <div className="col-span-1 space-y-5">
                    <SelectCard label="Tone" value={options.tone ?? ''} onChange={v => setOpt('tone', v)}
                      options={taxonomy.tones.map(t => ({ id: t.id, label: t.name, description: t.description.slice(0, 60) }))} />
                    <SelectCard label="Historical Depth" value={options.historicalDepth ?? ''} onChange={v => setOpt('historicalDepth', v)}
                      options={taxonomy.style_options.historical_depth} />
                  </div>

                  {/* Wit + Framing + POV + Hook */}
                  <div className="col-span-1 space-y-5">
                    <SelectCard label="Wit Level" value={options.witLevel ?? ''} onChange={v => setOpt('witLevel', v)}
                      options={taxonomy.style_options.wit_level} />
                    <SelectCard label="Cultural Framing" value={options.culturalFraming ?? ''} onChange={v => setOpt('culturalFraming', v)}
                      options={taxonomy.style_options.cultural_framing} />
                    <SelectCard label="Point of View" value={options.pov ?? ''} onChange={v => setOpt('pov', v)}
                      options={taxonomy.style_options.pov} />
                  </div>

                </div>

                {/* Opening hook */}
                <div className="mt-5">
                  <p className="text-[10px] font-medium text-[#666] uppercase tracking-widest mb-2">Opening Hook Style</p>
                  <div className="flex flex-wrap gap-2">
                    {taxonomy.opening_hook_types.map(h => (
                      <button key={h.id} onClick={() => setOpt('openingHook', h.id)}
                        className={`px-3 py-1.5 rounded-full border text-xs transition-all ${options.openingHook === h.id ? 'border-[#d4af37]/60 text-[#d4af37] bg-[#d4af37]/8' : 'border-[#1e1e1e] text-[#555] hover:border-[#2a2a2a] hover:text-[#888]'}`}>
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeOptionCount > 0 && (
                  <div className="mt-4 flex justify-end">
                    <button onClick={() => setOptions(emptyOptions())} className="text-xs text-[#444] hover:text-[#888] transition-colors">Clear all options</button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ── WRITE TAB ── */}
          {activeTab === 'write' && (
            <>
              {researchSources.length > 0 && (
                <div className="bg-[#0a0a0a] border border-[#1a3a5c]/40 rounded-lg p-4 mb-4">
                  <p className="text-[10px] uppercase tracking-widest text-[#5b8fb9] mb-2">Researched Sources ({researchSources.length}) — grounded in real reporting</p>
                  <ul className="space-y-1.5">
                    {researchSources.map((s, i) => (
                      <li key={i} className="text-xs text-[#888] truncate">
                        <span className="text-[#5b8fb9] mr-2">›</span>
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:text-white hover:underline">
                          {s.title || s.url}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(article || generating) && (
                <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-8 mb-6">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <p className="text-[10px] text-[#555] uppercase tracking-widest">Generated Article</p>
                      <p className="text-[#888] text-sm mt-0.5 flex items-center gap-2 flex-wrap">
                        {topic}
                        {options.genre && taxonomy && (
                          <span className="text-[#d4af37] text-xs">· {taxonomy.genres.find(g => g.id === options.genre)?.name}</span>
                        )}
                        {feedbackRound > 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full border border-[#d4af37]/30 bg-[#d4af37]/8 text-[#d4af37]">
                            {generating ? `Applying ${feedbackRound} review${feedbackRound > 1 ? 's' : ''}…` : `Feedback round ${feedbackRound}`}
                          </span>
                        )}
                      </p>
                    </div>
                    {article && !generating && (
                      <div className="flex gap-2 flex-wrap">
                        <button onClick={handleHumanize} disabled={humanizing}
                          className="text-xs px-3 py-1.5 bg-purple-900/30 border border-purple-500/30 rounded text-purple-400 hover:bg-purple-900/50 disabled:opacity-40 transition-colors font-medium">
                          {humanizing ? 'Humanizing…' : 'Humanize ✦'}
                        </button>
                        <button onClick={handleDetect} disabled={detecting}
                          className="text-xs px-3 py-1.5 bg-[#5b8fb9]/15 border border-[#5b8fb9]/40 rounded text-[#5b8fb9] hover:bg-[#5b8fb9]/25 disabled:opacity-40 transition-colors font-medium">
                          {detecting ? 'Checking…' : 'Check AI Score ⌕'}
                        </button>
                        <button onClick={handleSaveStory} disabled={savingStory}
                          className="text-xs px-3 py-1.5 bg-[#d4af37]/10 border border-[#d4af37]/40 rounded text-[#d4af37] hover:bg-[#d4af37]/20 disabled:opacity-40 transition-colors font-medium">
                          {savingStory ? 'Saving…' : storyId ? 'Update Story ↺' : 'Save as Story ⇲'}
                        </button>
                        {storyStatus === 'saved' && (
                          <a href="/calendar" className="text-xs px-2 py-1.5 text-[#4ade80] hover:underline self-center">✓ in Calendar →</a>
                        )}
                        {storyStatus === 'unsynced' && (
                          <span className="text-xs px-2 py-1.5 text-[#888] self-center" title="Run supabase/migrations/stories.sql in the dashboard SQL editor">not saved — connect Supabase</span>
                        )}
                        {storyStatus === 'error' && (
                          <span className="text-xs px-2 py-1.5 text-red-400 self-center">save failed</span>
                        )}
                        <span className="w-px self-stretch bg-[#1e1e1e] mx-0.5" />
                        {([['hook', 'Improve Hook'], ['body', 'Improve Body'], ['ending', 'Improve Ending']] as const).map(([sec, label]) => (
                          <button key={sec} onClick={() => handleRefine(sec)} disabled={refining}
                            className={`text-xs px-3 py-1.5 rounded border transition-colors font-medium disabled:opacity-40 ${
                              refineSection === sec
                                ? 'bg-[#e07b53]/20 border-[#e07b53]/50 text-[#e07b53]'
                                : 'bg-[#e07b53]/8 border-[#e07b53]/25 text-[#e07b53]/90 hover:bg-[#e07b53]/15'
                            }`}>
                            {refining && refineSection === sec ? 'Thinking…' : label}
                          </button>
                        ))}
                        <span className="w-px self-stretch bg-[#1e1e1e] mx-0.5" />
                        <button onClick={() => { const text = activeArticleView === 'humanized' && humanized ? humanized : article; navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                          className="text-xs px-3 py-1.5 border border-[#222] rounded text-[#555] hover:text-white hover:border-[#333] transition-colors">
                          {copied ? 'Copied!' : 'Copy'}
                        </button>
                        {activePersonaId === 'colin' && !reviewSubmitted && (
                          <button onClick={() => setShowReview(v => !v)}
                            className="text-xs px-3 py-1.5 bg-[#d4af37]/8 border border-[#d4af37]/30 rounded text-[#d4af37] hover:bg-[#d4af37]/15 transition-colors font-medium">
                            {showReview ? 'Hide Review' : 'Colin Reviews ↓'}
                          </button>
                        )}
                        {activePersonaId === 'colin' && (
                          <button onClick={() => setActiveTab('metrics')} className="text-xs px-3 py-1.5 border border-[#1e1e1e] rounded text-[#555] hover:text-white transition-colors">
                            Report →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <GoldDivider />

                  {/* Section refine — pick one of 3 in-voice alternatives */}
                  {refineSection && (refining || refineOptions.length > 0) && (
                    <div className="mt-4 p-4 bg-[#0a0a0a] border border-[#e07b53]/25 rounded-lg">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-[10px] uppercase tracking-widest text-[#e07b53]">
                          {refineSection === 'hook' ? 'Improve Hook' : refineSection === 'body' ? 'Improve Body' : 'Improve Ending'} · pick one to apply
                        </p>
                        <button onClick={() => { setRefineSection(null); setRefineOptions([]); }}
                          className="text-xs text-[#555] hover:text-white transition-colors">✕ close</button>
                      </div>
                      {refining ? (
                        <div className="flex items-center gap-2 text-xs text-[#888] py-4">
                          <span className="inline-block w-0.5 h-3 bg-[#e07b53] animate-pulse" />
                          Drafting 3 alternatives…
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {refineOptions.map((opt, i) => (
                            <button key={i} onClick={() => applyRefine(opt)}
                              className="w-full text-left p-3 rounded-lg border border-[#222] bg-[#0d0d0d] hover:border-[#e07b53]/50 hover:bg-[#e07b53]/5 transition-colors group">
                              <div className="flex items-start gap-2">
                                <span className="text-[10px] font-mono text-[#e07b53] mt-0.5 shrink-0">{i + 1}</span>
                                <p className="text-[13px] text-[#bbb] leading-relaxed whitespace-pre-line group-hover:text-white">{opt}</p>
                              </div>
                              <span className="block mt-1.5 text-[10px] uppercase tracking-widest text-[#444] group-hover:text-[#e07b53]">Apply this →</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Article view toggle */}
                  {humanized && (
                    <div className="flex gap-1 mt-4">
                      {(['original', 'humanized'] as const).map(v => (
                        <button key={v} onClick={() => setActiveArticleView(v)}
                          className={`px-3 py-1 text-xs rounded-full border transition-all ${activeArticleView === v ? (v === 'humanized' ? 'border-purple-500/50 text-purple-400 bg-purple-900/20' : 'border-[#d4af37]/50 text-[#d4af37] bg-[#d4af37]/8') : 'border-[#222] text-[#444] hover:text-[#888]'}`}>
                          {v === 'humanized' ? 'Humanized ✦' : 'Original'}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* GPTZero real-detector result */}
                  {gptzero && (
                    <div className="mt-4 p-4 bg-[#0a0a0a] border border-[#5b8fb9]/25 rounded-lg">
                      {gptzero.configured === false ? (
                        <p className="text-xs text-[#888]">
                          <span className="text-[#5b8fb9] font-medium">GPTZero not configured.</span> Add <span className="font-mono text-[#aaa]">GPTZERO_API_KEY</span> to enable live AI-detection scoring.
                        </p>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-3">
                            <p className="text-[10px] uppercase tracking-widest text-[#666]">
                              GPTZero · {activeArticleView === 'humanized' && humanized ? 'Humanized' : 'Original'} text
                            </p>
                            <span className={`text-xs uppercase tracking-widest font-bold ${
                              gptzero.predictedClass === 'human' ? 'text-green-400' :
                              gptzero.predictedClass === 'mixed' ? 'text-yellow-400' : 'text-red-400'
                            }`}>{gptzero.predictedClass}</span>
                          </div>
                          <div className="flex gap-2">
                            {([
                              ['Human', gptzero.humanPct, 'text-green-400', 'bg-green-400'],
                              ['Mixed', gptzero.mixedPct, 'text-yellow-400', 'bg-yellow-400'],
                              ['AI', gptzero.aiPct, 'text-red-400', 'bg-red-400'],
                            ] as const).map(([label, pct, tc, bc]) => (
                              <div key={label} className="flex-1">
                                <div className="flex items-baseline justify-between mb-1">
                                  <span className="text-[10px] uppercase tracking-wider text-[#666]">{label}</span>
                                  <span className={`text-sm font-bold ${tc}`}>{pct}%</span>
                                </div>
                                <div className="h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
                                  <div className={`h-full ${bc} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* AI score report */}
                  {humanizeReport && activeArticleView === 'humanized' && (
                    <div className="mt-4 p-4 bg-[#0a0a0a] border border-[#222] rounded-lg">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-[10px] uppercase tracking-widest text-[#666]">
                          {activePersonaId === 'colin' ? 'AI Score (self-hosted)' : 'AI Detector Score (ModernBERT)'}
                        </p>
                        <div className="flex items-center gap-2">
                          <span className={`text-2xl font-bold ${
                            humanizeReport.finalScore.label === 'human' ? 'text-green-400' :
                            humanizeReport.finalScore.label === 'borderline' ? 'text-yellow-400' :
                            'text-red-400'
                          }`}>{humanizeReport.finalScore.score}</span>
                          <span className="text-xs text-[#666]">/ target &lt; {humanizeReport.targetScore}</span>
                        </div>
                      </div>
                      <div className="flex gap-1 mb-3">
                        {humanizeReport.passes.map(p => (
                          <div key={p.pass} className="flex-1 text-center">
                            <p className="text-[9px] text-[#444] uppercase">{p.pass === 0 ? 'Input' : `Pass ${p.pass}`}</p>
                            <p className={`text-sm font-mono ${
                              p.score.label === 'human' ? 'text-green-400' :
                              p.score.label === 'borderline' ? 'text-yellow-400' :
                              'text-red-400'
                            }`}>{p.score.score}</p>
                          </div>
                        ))}
                      </div>
                      {humanizeReport.finalScore.reasons.length > 0 && (
                        <div className="border-t border-[#1a1a1a] pt-2 mt-2">
                          <p className="text-[9px] uppercase tracking-widest text-[#444] mb-1">Remaining signals</p>
                          <ul className="text-xs text-[#888] space-y-0.5">
                            {humanizeReport.finalScore.reasons.map((r, i) => (
                              <li key={i}>• {r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-6 space-y-4">
                    {(activeArticleView === 'humanized' && humanized ? humanized : article).split('\n').map((para, i) => para.trim() ? (
                      <p key={i} className="text-[#ccc] leading-relaxed text-[15px]">{para}</p>
                    ) : null)}
                    {(generating || humanizing) && <span className="inline-block w-0.5 h-4 bg-[#d4af37] animate-pulse" />}
                  </div>
                  {reviewSubmitted && (
                    <div className="mt-6 p-4 bg-green-900/20 border border-green-500/20 rounded-lg">
                      <p className="text-sm text-green-400">✓ Review saved. Next article will apply this feedback.</p>
                    </div>
                  )}
                </div>
              )}

              {/* ── Review panel ── */}
              {showReview && article && !generating && (
                <div className="bg-[#111] border border-[#d4af37]/20 rounded-xl p-8">
                  <p className="text-[10px] text-[#d4af37] uppercase tracking-widest mb-1">Colin's Review</p>
                  <p className="text-white font-semibold text-lg mb-1">How close is this to your actual voice?</p>
                  <p className="text-[#444] text-sm mb-5">Feedback trains the next generation — be specific.</p>
                  <GoldDivider />
                  <div className="mt-5 space-y-5">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-sm text-[#aaa]">Similarity to my writing</label>
                        <span className="text-[#d4af37] font-bold text-lg">{review.rating}/10</span>
                      </div>
                      <input type="range" min={1} max={10} value={review.rating} onChange={e => setReview(r => ({ ...r, rating: Number(e.target.value) }))} className="w-full accent-[#d4af37]" />
                      <div className="flex justify-between text-xs text-[#333] mt-1"><span>1 — Nothing like me</span><span>10 — Could be my byline</span></div>
                    </div>
                    {[
                      { key: 'what_worked', label: 'What felt like me?', ph: 'e.g. The opening hook had the right tension. Colonial angle was natural.' },
                      { key: 'what_to_improve', label: "What didn't work? What would I rewrite?", ph: "e.g. Paragraph 3 reads like Wikipedia. I'd weave those facts into a story." },
                      { key: 'phrases_to_avoid', label: 'Phrases / patterns to never use again', ph: "e.g. In conclusion / It is worth noting / liquid sunrise" },
                      { key: 'phrases_to_use_more', label: 'Moves I want to see more of', ph: "e.g. Short punchy sentence after long one / Dry rhetorical observation" },
                    ].map(({ key, label, ph }) => (
                      <div key={key}>
                        <label className="block text-sm text-[#aaa] mb-1">{label}</label>
                        <textarea rows={2} value={review[key as keyof ReviewForm] as string} onChange={e => setReview(r => ({ ...r, [key]: e.target.value }))} placeholder={ph}
                          className="w-full px-3 py-2 bg-[#0d0d0d] border border-[#222] rounded-lg text-sm text-white placeholder-[#333] focus:outline-none focus:border-[#d4af37]/40 resize-none" />
                      </div>
                    ))}
                    {reviewError && (
                      <div className="p-3 bg-red-900/20 border border-red-500/30 rounded-lg text-xs text-red-400">{reviewError}</div>
                    )}
                    <div className="space-y-2">
                      <button onClick={() => handleSubmitReview(true)} disabled={submittingReview}
                        className="w-full py-3 bg-[#d4af37] text-[#0d0d0d] text-sm rounded-lg font-semibold hover:bg-[#d4b45a] disabled:opacity-40 transition-colors">
                        {submittingReview ? 'Saving…' : 'Save & Regenerate →'}
                      </button>
                      <button onClick={() => handleSubmitReview(false)} disabled={submittingReview}
                        className="w-full py-2 text-xs text-[#444] hover:text-[#888] transition-colors disabled:opacity-40">
                        Save only — no regeneration
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!article && !generating && (
                <div className="text-center py-24">
                  <p className="text-[#222] text-5xl mb-4">✦</p>
                  <p className="text-[#444] text-lg">Enter a topic and generate</p>
                  <p className="text-[#2a2a2a] text-sm mt-2">
                    Writing as <span className="text-[#d4af37]">{activePersona.name}</span>
                    {activePersona.publication && ` · ${activePersona.publication}`}
                  </p>
                </div>
              )}
            </>
          )}

          {/* ── METRICS TAB ── */}
          {activeTab === 'metrics' && (
            <div className="space-y-5">
              {loadingMetrics && <div className="text-center py-12 text-[#444]">Computing similarity report…</div>}
              {metrics && !loadingMetrics && (
                <>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="col-span-1 bg-[#111] border border-[#1a1a1a] rounded-xl p-6 flex flex-col items-center justify-center">
                      <p className="text-[10px] text-[#555] uppercase tracking-widest mb-4">Overall Similarity</p>
                      <SimilarityGauge score={metrics.overallSimilarity} />
                      <p className="text-xs text-[#444] mt-4 text-center">
                        {metrics.totalReviews > 0 ? `Text + ${metrics.totalReviews} review${metrics.totalReviews > 1 ? 's' : ''}` : 'Text analysis only'}
                      </p>
                    </div>
                    <div className="col-span-3 grid grid-cols-3 gap-4">
                      <StatCard label="Text Style Score" value={`${metrics.textStyleScore}%`} sub="Structural analysis" highlight />
                      <StatCard label="Word Count" value={metrics.article.wordCount} sub={`Colin avg: ${metrics.colinAvgWordCount}w`} />
                      <StatCard label="Avg Sentence" value={`${metrics.article.avgSentenceLength}w`} sub={`Colin avg: ${metrics.colinAvgSentenceLength}w`} />
                      <StatCard label="Colin Phrases" value={metrics.article.colinPhrasesFound.length} sub="Signature expressions matched" highlight={metrics.article.colinPhrasesFound.length > 0} />
                      <StatCard label="Generic Phrases" value={metrics.article.genericPhrasesFound.length} sub="Lower = better" />
                      <StatCard label="Avg Rating" value={metrics.totalReviews > 0 ? `${metrics.avgRating.toFixed(1)}/10` : '—'} sub={metrics.totalReviews > 0 ? `${metrics.totalReviews} reviews` : 'No reviews yet'} highlight={metrics.avgRating >= 7} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-6">
                      <p className="text-[10px] text-[#555] uppercase tracking-widest mb-5">Style DNA</p>
                      <StyleBar label="Opening Hook" value={metrics.article.startsWithHook ? 10 : 0} max={10} />
                      <StyleBar label="Historical References" value={metrics.article.hasHistoricalRef ? 10 : 0} max={10} />
                      <StyleBar label="Cultural Framing" value={metrics.article.hasCulturalRef ? 10 : 0} max={10} />
                      <StyleBar label="Word Count Match" value={Math.max(0, 10 - Math.round(Math.abs(metrics.article.wordCount - metrics.colinAvgWordCount) / 30))} max={10} />
                      <StyleBar label="Sentence Rhythm" value={Math.max(0, 10 - Math.round(Math.abs(metrics.article.avgSentenceLength - metrics.colinAvgSentenceLength) / 2))} max={10} />
                      <StyleBar label="Colin Signature Phrases" value={Math.min(metrics.article.colinPhrasesFound.length, 10)} max={10} />
                      <StyleBar label="No Generic Phrases" value={Math.max(0, 10 - metrics.article.genericPhrasesFound.length * 2)} max={10} />
                    </div>

                    <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-6">
                      <p className="text-[10px] text-[#555] uppercase tracking-widest mb-5">Colin's Rating Trend</p>
                      {metrics.ratingTrend.length === 0 ? (
                        <div className="h-48 flex items-center justify-center text-center">
                          <div><p className="text-[#2a2a2a] text-3xl mb-2">↑</p><p className="text-[#333] text-sm">Submit Colin's first review<br />to start tracking improvement</p></div>
                        </div>
                      ) : (
                        <ResponsiveContainer width="100%" height={200}>
                          <LineChart data={metrics.ratingTrend} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
                            <XAxis dataKey="review" stroke="#333" tick={{ fontSize: 11, fill: '#444' }} />
                            <YAxis domain={[0, 10]} stroke="#333" tick={{ fontSize: 11, fill: '#444' }} />
                            <Tooltip contentStyle={{ background: '#161616', border: '1px solid #2a2a2a', borderRadius: 8, fontSize: 12 }} labelStyle={{ color: '#888' }} itemStyle={{ color: '#d4af37' }} formatter={(v) => [`${v}/10`, 'Rating']} labelFormatter={(l) => `Review #${l}`} />
                            <ReferenceLine y={7} stroke="#d4af37" strokeDasharray="4 4" strokeOpacity={0.2} />
                            <Line type="monotone" dataKey="rating" stroke="#d4af37" strokeWidth={2} dot={{ fill: '#d4af37', strokeWidth: 0, r: 4 }} activeDot={{ r: 6, fill: '#d4b45a' }} />
                          </LineChart>
                        </ResponsiveContainer>
                      )}
                      {metrics.ratingTrend.length >= 2 && (
                        <p className="text-xs text-[#444] mt-3 text-center">
                          {metrics.ratingTrend[metrics.ratingTrend.length - 1].rating > metrics.ratingTrend[0].rating
                            ? `↑ +${(metrics.ratingTrend[metrics.ratingTrend.length - 1].rating - metrics.ratingTrend[0].rating).toFixed(0)} pts from first review`
                            : 'Keep reviewing — improvement compounds'}
                        </p>
                      )}
                    </div>
                  </div>

                  {(metrics.article.colinPhrasesFound.length > 0 || metrics.article.genericPhrasesFound.length > 0) && (
                    <div className="grid grid-cols-2 gap-4">
                      {metrics.article.colinPhrasesFound.length > 0 && (
                        <div className="bg-[#111] border border-green-500/10 rounded-xl p-5">
                          <p className="text-[10px] text-green-500/60 uppercase tracking-widest mb-3">Colin Phrases Detected ✓</p>
                          <div className="flex flex-wrap gap-2">
                            {metrics.article.colinPhrasesFound.map(p => <span key={p} className="px-2 py-1 bg-green-900/20 border border-green-500/20 rounded text-xs text-green-400">{p}</span>)}
                          </div>
                        </div>
                      )}
                      {metrics.article.genericPhrasesFound.length > 0 && (
                        <div className="bg-[#111] border border-red-500/10 rounded-xl p-5">
                          <p className="text-[10px] text-red-500/60 uppercase tracking-widest mb-3">Generic Phrases ✗ (to eliminate)</p>
                          <div className="flex flex-wrap gap-2">
                            {metrics.article.genericPhrasesFound.map(p => <span key={p} className="px-2 py-1 bg-red-900/20 border border-red-500/20 rounded text-xs text-red-400">{p}</span>)}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="text-center pb-4">
                    <p className="text-[#222] text-xs">Similarity improves as Colin submits more reviews · Feedback loop is cumulative and permanent</p>
                  </div>
                </>
              )}
              {!metrics && !loadingMetrics && <div className="text-center py-24 text-[#333]">Generate an article first to see the similarity report.</div>}
            </div>
          )}
        </main>
      </div>
      )}
    </div>
  );
}
