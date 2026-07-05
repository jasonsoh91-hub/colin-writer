import { NextRequest } from 'next/server';
import { createStory, listStories, saveVoiceRender, type StoryStatus } from '@/lib/stories';

export const runtime = 'nodejs';

// GET /api/stories?status=&voice=&limit=  -> { synced, stories }
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const status = (url.searchParams.get('status') as StoryStatus | null) ?? undefined;
  const voice = url.searchParams.get('voice') ?? undefined;
  const limit = url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined;
  const { stories, synced } = await listStories({ status, voice, limit });
  return Response.json({ synced, stories });
}

// POST /api/stories
//   Save a voice render:  { topic, voice, text, storyId? } -> upserts the render
//   Or create a story:    { topic, ...fields }
export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body?.topic?.trim()) {
    return new Response(JSON.stringify({ error: 'topic is required' }), { status: 400 });
  }

  // Studio save path: merge one voice's text into a story (create if no id).
  if (body.voice && typeof body.text === 'string') {
    const story = await saveVoiceRender({
      storyId: body.storyId ?? null,
      topic: body.topic.trim(),
      voice: body.voice,
      text: body.text,
    });
    if (!story) return Response.json({ synced: false, story: null });
    return Response.json({ synced: true, story });
  }

  // Generic create path.
  const story = await createStory({
    topic: body.topic.trim(),
    title: body.title ?? null,
    originModule: body.originModule,
    status: body.status,
    assignedVoice: body.assignedVoice ?? null,
    masterText: body.masterText ?? null,
  });
  if (!story) return Response.json({ synced: false, story: null });
  return Response.json({ synced: true, story });
}
