-- Master-story spine: one source of truth, many editorial voices.
-- A story flows radar → research → draft → editor → approved → published.
-- Each voice (colin/Palate, cnn-travel/Nomad, kulture, politik) is a render
-- of the same story; each channel (instagram, tiktok, …) is another render.
--
-- Run this once in the Supabase SQL editor for Colin's project
-- (project ref jonleevqitklxzzdhoye — not MCP-accessible).
-- Until it exists, /api/stories returns { synced:false } and the UI degrades.

create table if not exists stories (
  id              uuid primary key default gen_random_uuid(),
  title           text,
  topic           text not null,
  origin_module   text default 'studio',       -- radar | research | studio | manual
  status          text not null default 'draft',-- radar|research|draft|editor|approved|published
  assigned_voice  text,                          -- persona id: colin | cnn-travel | kulture | politik
  source_pack     jsonb,                         -- from Research Desk
  master_text     text,                          -- approved voice-agnostic core
  voice_renders   jsonb not null default '{}'::jsonb,   -- { colin: "...", cnn-travel: "..." }
  channel_renders jsonb not null default '{}'::jsonb,   -- { instagram: "...", tiktok: "..." }
  publish_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists stories_status_idx on stories (status);
create index if not exists stories_voice_idx  on stories (assigned_voice);
create index if not exists stories_updated_idx on stories (updated_at desc);

alter table stories enable row level security;

-- Internal tool: anon may read + write (matches colin_feedback / training_runs / roadmap_checks).
drop policy if exists stories_select on stories;
create policy stories_select on stories for select using (true);

drop policy if exists stories_insert on stories;
create policy stories_insert on stories for insert with check (true);

drop policy if exists stories_update on stories;
create policy stories_update on stories for update using (true) with check (true);
