// Shared roadmap checklist state, persisted to Supabase so ticks sync across
// devices/team (localStorage in roadmap.html is only a per-browser fallback).
//
// Table (run supabase/migrations/roadmap_checks.sql in the dashboard SQL editor
// for Colin's project — that project is not MCP-accessible):
//   roadmap_checks(task_id text primary key, checked bool, updated_at timestamptz)
//
// Every call degrades gracefully: no creds or missing table -> returns null /
// no-op, and the page falls back to localStorage. Reuses the server-side
// SUPABASE_URL + SUPABASE_ANON_KEY (never exposed to the static page).

import { createClient } from '@supabase/supabase-js';

function client() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function getChecks(): Promise<Record<string, boolean> | null> {
  const sb = client();
  if (!sb) return null;
  const { data, error } = await sb.from('roadmap_checks').select('task_id, checked');
  if (error) {
    console.warn('[roadmap] getChecks:', error.message);
    return null;
  }
  const out: Record<string, boolean> = {};
  for (const row of data ?? []) out[row.task_id as string] = !!row.checked;
  return out;
}

export async function setCheck(taskId: string, checked: boolean): Promise<boolean> {
  const sb = client();
  if (!sb) return false;
  const { error } = await sb
    .from('roadmap_checks')
    .upsert({ task_id: taskId, checked, updated_at: new Date().toISOString() }, { onConflict: 'task_id' });
  if (error) {
    console.warn('[roadmap] setCheck:', error.message);
    return false;
  }
  return true;
}
