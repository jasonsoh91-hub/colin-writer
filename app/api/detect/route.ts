import { NextRequest } from 'next/server';
import { detectAI, isConfigured } from '@/lib/gptzero';

export const runtime = 'nodejs';
export const maxDuration = 60;

// POST { text } → real GPTZero human/ai/mixed score.
// Returns { configured:false } when GPTZERO_API_KEY is unset so the UI can show
// a "add key to enable" hint instead of an error.
export async function POST(req: NextRequest) {
  const { text } = await req.json();
  if (!text?.trim()) {
    return new Response(JSON.stringify({ error: 'text is required' }), { status: 400 });
  }
  if (!isConfigured()) {
    return Response.json({ configured: false });
  }
  const result = await detectAI(text.trim());
  if (!result) {
    return new Response(JSON.stringify({ error: 'detection failed' }), { status: 502 });
  }
  return Response.json(result);
}
