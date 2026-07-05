// Master-story store — the spine that connects the eight modules.
// One source of truth (a `stories` row), many editorial voices + channels
// (rendered into voice_renders / channel_renders).
//
// Table: supabase/migrations/stories.sql (run in the dashboard SQL editor —
// Colin's project is not MCP-accessible). Every call degrades gracefully:
// no creds or missing table -> null / [] / false, and the UI falls back.

import { createClient } from '@supabase/supabase-js';

function client() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export type StoryStatus = 'radar' | 'research' | 'draft' | 'editor' | 'approved' | 'published';

export const STORY_STATUSES: StoryStatus[] = [
  'radar', 'research', 'draft', 'editor', 'approved', 'published',
];

export const STATUS_LABEL: Record<StoryStatus, string> = {
  radar: 'Radar', research: 'Research', draft: 'Draft',
  editor: 'Editor', approved: 'Approved', published: 'Published',
};

export interface Story {
  id: string;
  title: string | null;
  topic: string;
  origin_module: string | null;
  status: StoryStatus;
  assigned_voice: string | null;
  source_pack: unknown | null;
  master_text: string | null;
  voice_renders: Record<string, string>;
  channel_renders: Record<string, string>;
  publish_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateStoryInput {
  topic: string;
  title?: string | null;
  originModule?: string;
  status?: StoryStatus;
  assignedVoice?: string | null;
  sourcePack?: unknown;
  masterText?: string | null;
  voiceRenders?: Record<string, string>;
}

export async function createStory(input: CreateStoryInput): Promise<Story | null> {
  const sb = client();
  if (!sb) return null;
  const { data, error } = await sb
    .from('stories')
    .insert({
      topic: input.topic,
      title: input.title ?? null,
      origin_module: input.originModule ?? 'studio',
      status: input.status ?? 'draft',
      assigned_voice: input.assignedVoice ?? null,
      source_pack: input.sourcePack ?? null,
      master_text: input.masterText ?? null,
      voice_renders: input.voiceRenders ?? {},
    })
    .select('*')
    .single();
  if (error) { console.warn('[stories] create:', error.message); return null; }
  return data as Story;
}

export interface UpdateStoryInput {
  title?: string | null;
  status?: StoryStatus;
  assignedVoice?: string | null;
  sourcePack?: unknown;
  masterText?: string | null;
  voiceRenders?: Record<string, string>;
  channelRenders?: Record<string, string>;
  publishAt?: string | null;
}

export async function updateStory(id: string, patch: UpdateStoryInput): Promise<Story | null> {
  const sb = client();
  if (!sb) return null;
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title !== undefined) row.title = patch.title;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.assignedVoice !== undefined) row.assigned_voice = patch.assignedVoice;
  if (patch.sourcePack !== undefined) row.source_pack = patch.sourcePack;
  if (patch.masterText !== undefined) row.master_text = patch.masterText;
  if (patch.voiceRenders !== undefined) row.voice_renders = patch.voiceRenders;
  if (patch.channelRenders !== undefined) row.channel_renders = patch.channelRenders;
  if (patch.publishAt !== undefined) row.publish_at = patch.publishAt;
  const { data, error } = await sb.from('stories').update(row).eq('id', id).select('*').single();
  if (error) { console.warn('[stories] update:', error.message); return null; }
  return data as Story;
}

// Merge a single voice's render into a story without clobbering other voices.
// Creates the story if id is not given. Used by Story Studio on save.
export async function saveVoiceRender(args: {
  storyId?: string | null;
  topic: string;
  voice: string;
  text: string;
}): Promise<Story | null> {
  const { storyId, topic, voice, text } = args;
  if (storyId) {
    const existing = await getStory(storyId);
    const renders = { ...(existing?.voice_renders ?? {}), [voice]: text };
    return updateStory(storyId, { voiceRenders: renders, assignedVoice: voice });
  }
  return createStory({
    topic,
    assignedVoice: voice,
    status: 'draft',
    originModule: 'studio',
    voiceRenders: { [voice]: text },
  });
}

export async function getStory(id: string): Promise<Story | null> {
  const sb = client();
  if (!sb) return null;
  const { data, error } = await sb.from('stories').select('*').eq('id', id).single();
  if (error) { console.warn('[stories] getStory:', error.message); return null; }
  return data as Story;
}

export interface ListStoriesFilter {
  status?: StoryStatus;
  voice?: string;
  limit?: number;
}

// Returns { stories, synced }. synced=false means no creds / missing table so
// the caller can show a "connect Supabase" hint instead of an empty state.
export async function listStories(filter: ListStoriesFilter = {}): Promise<{ stories: Story[]; synced: boolean }> {
  const sb = client();
  if (!sb) return { stories: [], synced: false };
  let q = sb.from('stories').select('*').order('updated_at', { ascending: false }).limit(filter.limit ?? 100);
  if (filter.status) q = q.eq('status', filter.status);
  if (filter.voice) q = q.eq('assigned_voice', filter.voice);
  const { data, error } = await q;
  if (error) { console.warn('[stories] list:', error.message); return { stories: [], synced: false }; }
  return { stories: (data ?? []) as Story[], synced: true };
}
