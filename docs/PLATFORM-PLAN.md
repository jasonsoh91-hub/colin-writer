# Top 30 Media — Editorial Platform Build Plan

**Design principle:** *one source of truth, many editorial voices.* A story is
drafted once as a master story, then rendered into each publication's voice and
each distribution channel's format.

## The four voices

| id (stable) | Voice | Remit | State |
|---|---|---|---|
| `colin` | **Palate** | Hospitality: chef, restaurant concept, cocktail programme | Fully wired (corpus, profile, feedback loop, humanize) |
| `cnn-travel` | **Nomad** | Travel: architecture, location, rooms, experience | Wired (corpus, profile, own humanize) |
| `kulture` | **Kulture** | Design, music, art, culture | Stub — needs publication pick + corpus + profile |
| `politik` | **Politik Today** | Policy, investment, public-interest | Stub — needs publication pick + corpus + profile |

> ⚠️ The `id` is a sentinel used across corpus loading, feedback, history keys,
> and generate/humanize routing. Change display labels freely; never rename an id.

## The eight modules

Registry: `lib/modules.ts`. Nav rail: `components/PlatformNav.tsx`.

1. **Radar** *(partial → `/research`)* — discover stories across verticals.
   Have: industry-based trending via HN/Reddit/web (`lib/trending`, `lib/sources/*`).
   Next: filter by publication, geography, topic, urgency, relevance.
2. **Research Desk** *(planned → `/research-desk`)* — assemble the source pack.
   Have: Tavily fact-fetch (`lib/research.ts`).
   Next: background, previous coverage, key people, timeline, data, scored angles;
   hand pack to Story Studio as grounded Source Notes.
3. **Story Studio** *(live → `/`)* — the writing workspace.
   Have: per-voice generation (`lib/generator.ts`), taxonomy, style options,
   source notes, history, per-voice humanize.
4. **Editor** *(partial → `/editor`)* — improve, verify, approve.
   Have (inside Studio): humanize, GPTZero score, colin-strip, similarity analyzer.
   Next: standalone pass — structure/consistency, unsupported-claim flags,
   name/number/date verification vs source pack, weak-sourcing flags, approval gate.
5. **Visual Desk** *(planned → `/visual-desk`)* — photo briefs, art direction,
   social-card copy, carousel structures, infographic briefs, image prompts.
6. **Distribution** *(planned → `/distribution`)* — master story → IG, TikTok,
   Reels, LinkedIn, newsletter, push.
7. **Calendar** *(planned → `/calendar`)* — group-wide editorial calendar,
   status lanes, cross-publication opportunities.
8. **Library** *(planned → `/library`)* — institutional memory: articles,
   transcripts, press releases, media kits, research docs, contacts, brand guides,
   previous source packs.

## The master-story data model (next big rock)

A Supabase `stories` entity is the spine that connects the modules:

```
stories
  id, title, topic
  origin_module        -- radar | manual
  status               -- radar → research → draft → editor → approved → published
  source_pack (jsonb)  -- from Research Desk
  master_text          -- the approved draft (voice-agnostic core)
  voice_renders (jsonb)-- { palate: "...", nomad: "...", ... }
  channel_renders(jsonb)-- { instagram: "...", tiktok: "...", ... }
  assigned_voice       -- colin | cnn-travel | kulture | politik
  publish_at
  created_at, updated_at
```

Each module reads/writes one slice; Calendar and Library are views over the table.

## Phasing

- **Phase 0 — Skeleton (DONE)**: rename voices to Palate/Nomad/Kulture/Politik,
  8-module nav rail, stub pages for the 6 unbuilt modules.
- **Phase 1 — Master Story model (DONE)**: `stories` table
  (`supabase/migrations/stories.sql`, run manually — project ref
  `jonleevqitklxzzdhoye` not MCP-accessible), store `lib/stories.ts`, API
  `/api/stories` + `/api/stories/[id]`. Studio "Save as Story" writes a voice
  render; Calendar reads the pipeline as status lanes. All best-effort: no
  Supabase creds/table → Save shows "connect Supabase", Calendar shows a hint.
  TODO next: migrate localStorage history onto stories; assign from Radar.
- **Phase 2 — Research Desk**: expand Tavily into a full source pack, hand to Studio.
- **Phase 3 — Editor module**: standalone verification pass + approval gate.
- **Phase 4 — Distribution**: channel renderers off the approved master.
- **Phase 5 — Visual Desk**: briefs + prompts.
- **Phase 6 — Calendar + Library**: views over the stories table + corpus.
- **Ongoing — Kulture & Politik voices**: pick source publications, scrape corpus,
  extract style profiles, wire humanize (same pipeline as Palate/Nomad).
