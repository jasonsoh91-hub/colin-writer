import PlatformNav from '@/components/PlatformNav';
import { listStories, STORY_STATUSES, STATUS_LABEL, type Story } from '@/lib/stories';
import { getPersona } from '@/lib/personas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic'; // always reflect the latest saved stories

const STATUS_ACCENT: Record<string, string> = {
  radar: '#5b8fb9', research: '#8b7fd4', draft: '#d4af37',
  editor: '#fbbf24', approved: '#4ade80', published: '#4ade80',
};

function StoryCard({ s }: { s: Story }) {
  const voice = s.assigned_voice ? getPersona(s.assigned_voice) : null;
  const voices = Object.keys(s.voice_renders ?? {});
  return (
    <div className="rounded-lg border border-[#1e1e1e] bg-[#111] p-3 hover:border-[#333] transition-colors">
      <p className="text-sm text-white leading-snug line-clamp-2">{s.title || s.topic}</p>
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        {voice && (
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/30">
            {voice.label}
          </span>
        )}
        {voices.length > 1 && (
          <span className="text-[10px] text-[#555]">{voices.length} voices</span>
        )}
      </div>
    </div>
  );
}

export default async function CalendarPage() {
  const { stories, synced } = await listStories({ limit: 200 });

  const byStatus: Record<string, Story[]> = {};
  for (const st of STORY_STATUSES) byStatus[st] = [];
  for (const s of stories) (byStatus[s.status] ??= []).push(s);

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white font-sans">
      <PlatformNav current="calendar" />
      <div className="max-w-7xl mx-auto px-6 py-10">
        <p className="text-[10px] uppercase tracking-widest text-[#555] mb-2">Module 7 · Editorial pipeline</p>
        <h1 className="text-3xl font-semibold mb-1">Calendar</h1>
        <p className="text-[#888] text-sm mb-8">
          Group-wide pipeline across all four voices. Every story saved in Story Studio lands here.
        </p>

        {!synced && (
          <div className="rounded-lg border border-[#d4af37]/30 bg-[#d4af37]/5 p-4 mb-6 text-sm text-[#d4af37]">
            Supabase not connected. Run <span className="font-mono">supabase/migrations/stories.sql</span> in the
            dashboard SQL editor to activate the master-story pipeline.
          </div>
        )}

        {synced && stories.length === 0 && (
          <div className="text-center py-24 text-[#444]">
            <p className="text-3xl mb-3">✦</p>
            <p>No stories yet. Generate one in Story Studio and hit <span className="text-[#d4af37]">Save as Story</span>.</p>
          </div>
        )}

        {stories.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {STORY_STATUSES.map(st => (
              <div key={st} className="min-w-0">
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-2 h-2 rounded-full" style={{ background: STATUS_ACCENT[st] }} />
                  <span className="text-xs font-medium uppercase tracking-wider text-[#aaa]">{STATUS_LABEL[st]}</span>
                  <span className="text-[10px] text-[#555]">{byStatus[st].length}</span>
                </div>
                <div className="space-y-2">
                  {byStatus[st].map(s => <StoryCard key={s.id} s={s} />)}
                  {byStatus[st].length === 0 && <div className="text-[11px] text-[#333] py-2">—</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
