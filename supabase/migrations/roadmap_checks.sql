-- Shared roadmap checklist state for /roadmap.html.
-- Run this once in the Supabase SQL editor for Colin's project
-- (project ref jonleevqitklxzzdhoye — not MCP-accessible).
-- Until it exists, /api/roadmap returns { synced:false } and the page falls
-- back to per-browser localStorage.

create table if not exists roadmap_checks (
  task_id    text primary key,
  checked    boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table roadmap_checks enable row level security;

-- Internal tool: anon may read + upsert (matches colin_feedback / training_runs).
drop policy if exists roadmap_checks_select on roadmap_checks;
create policy roadmap_checks_select on roadmap_checks for select using (true);

drop policy if exists roadmap_checks_insert on roadmap_checks;
create policy roadmap_checks_insert on roadmap_checks for insert with check (true);

drop policy if exists roadmap_checks_update on roadmap_checks;
create policy roadmap_checks_update on roadmap_checks for update using (true) with check (true);
