import { NextRequest } from 'next/server';
import { findTrending } from '@/lib/trending';

export const runtime = 'nodejs';
export const maxDuration = 120; // Reddit + Tavily + HN + Trends + LLM cluster ≈ 30-60s

export async function POST(req: NextRequest) {
  try {
    const { industryId } = await req.json();
    if (!industryId?.trim()) {
      return Response.json({ error: 'industryId is required' }, { status: 400 });
    }
    const result = await findTrending(industryId.trim());
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
