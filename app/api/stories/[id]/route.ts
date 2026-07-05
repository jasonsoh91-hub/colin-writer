import { NextRequest } from 'next/server';
import { getStory, updateStory, type UpdateStoryInput } from '@/lib/stories';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const story = await getStory(id);
  if (!story) return new Response('Not found', { status: 404 });
  return Response.json(story);
}

// PATCH /api/stories/[id] with any subset of UpdateStoryInput fields.
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const patch = (await req.json()) as UpdateStoryInput;
  const story = await updateStory(id, patch);
  if (!story) return Response.json({ synced: false, story: null });
  return Response.json({ synced: true, story });
}
