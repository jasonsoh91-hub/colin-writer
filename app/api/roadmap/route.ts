import { NextRequest } from 'next/server';
import { getChecks, setCheck } from '@/lib/roadmap-store';

export const runtime = 'nodejs';

// GET  -> { synced: boolean, checks: { [taskId]: true } }
//   synced=false means Supabase unavailable (no creds / missing table); the
//   page then relies on localStorage only.
export async function GET() {
  const checks = await getChecks();
  if (checks === null) return Response.json({ synced: false, checks: {} });
  // Only ship the checked ids to keep the payload small.
  const on: Record<string, boolean> = {};
  for (const [id, v] of Object.entries(checks)) if (v) on[id] = true;
  return Response.json({ synced: true, checks: on });
}

// POST { taskId, checked } -> { ok: boolean }
export async function POST(req: NextRequest) {
  const { taskId, checked } = await req.json();
  if (typeof taskId !== 'string' || typeof checked !== 'boolean') {
    return new Response(JSON.stringify({ error: 'taskId (string) + checked (bool) required' }), { status: 400 });
  }
  const ok = await setCheck(taskId, checked);
  return Response.json({ ok });
}
