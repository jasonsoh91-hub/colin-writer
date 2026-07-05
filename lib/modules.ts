// The eight interconnected modules of the Top 30 Media editorial platform.
//
// Design principle (from the product brief): ONE source of truth, MANY
// editorial voices. A story flows Radar → Research Desk → Story Studio →
// Editor → (Visual Desk / Distribution), tracked on the Calendar and
// archived in the Library. Each of the four voices (Palate, Nomad, Kulture,
// Politik Today) is a rendering of the same approved master story.

export type ModuleStatus = 'live' | 'partial' | 'planned';

export interface PlatformModule {
  id: string;
  n: number;
  name: string;
  href: string;
  status: ModuleStatus;
  tagline: string;
  description: string;
}

export const MODULES: PlatformModule[] = [
  {
    id: 'radar', n: 1, name: 'Radar', href: '/research', status: 'partial',
    tagline: 'Discover stories across every vertical',
    description: 'Discovers potential stories across all editorial verticals. Filter by publication, geography, topic, urgency and relevance.',
  },
  {
    id: 'research-desk', n: 2, name: 'Research Desk', href: '/research-desk', status: 'planned',
    tagline: 'Assemble the source pack',
    description: 'Takes a potential story and assembles source material, background, previous coverage, key people, timelines, data and possible angles.',
  },
  {
    id: 'story-studio', n: 3, name: 'Story Studio', href: '/', status: 'live',
    tagline: 'The main writing workspace',
    description: "Choose the publication, article format, angle, length and objective. The engine drafts according to that publication's editorial brain.",
  },
  {
    id: 'editor', n: 4, name: 'Editor', href: '/editor', status: 'partial',
    tagline: 'Improve, verify, prepare for approval',
    description: 'Improves structure, checks consistency, flags unsupported claims, checks names and numbers, identifies weak sourcing and prepares the story for human approval.',
  },
  {
    id: 'visual-desk', n: 5, name: 'Visual Desk', href: '/visual-desk', status: 'planned',
    tagline: 'Photography, art direction & social cards',
    description: 'Generates photography briefs, art-direction concepts, social-card copy, carousel structures, infographic briefs and image-generation prompts. Especially useful for Kulture and Palate.',
  },
  {
    id: 'distribution', n: 6, name: 'Distribution', href: '/distribution', status: 'planned',
    tagline: 'One master story, every channel',
    description: 'Transforms the approved master story into Instagram, TikTok, Reels, LinkedIn, newsletters, push notifications and other channel-specific formats.',
  },
  {
    id: 'calendar', n: 7, name: 'Calendar', href: '/calendar', status: 'planned',
    tagline: 'Group-wide editorial calendar',
    description: 'A group-wide editorial calendar. Editors see what Palate, Nomad, Kulture and Politik Today are publishing and identify cross-publication opportunities.',
  },
  {
    id: 'library', n: 8, name: 'Library', href: '/library', status: 'planned',
    tagline: 'Institutional memory of the group',
    description: 'The institutional memory of the publishing group: every article, interview transcript, press release, media kit, research document, contact, brand guideline and previous source pack.',
  },
];

export function getModule(id: string): PlatformModule | undefined {
  return MODULES.find(m => m.id === id);
}
