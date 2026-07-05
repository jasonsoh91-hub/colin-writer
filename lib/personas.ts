// Persona registry — the editorial voices the platform can write in.
//
// One master story → many editorial voices. Each persona is a distinct
// publication brain. IDs are STABLE sentinels used across the codebase
// (corpus loading, feedback loop, history keys) — do NOT rename an id even
// when the display label changes. Rename `name`/`label`/`publication` freely.
//
//   colin       → Palate         (hospitality: chef, restaurant, cocktail) — fully wired
//   cnn-travel  → Nomad          (travel: architecture, location, rooms, experience) — wired
//   kulture     → Kulture        (design, music, art, culture) — stub
//   politik     → Politik Today  (policy, investment, public-interest) — stub

export interface Persona {
  id: string;
  name: string;       // display name e.g. "Palate"
  label: string;      // short tag shown in the header switcher
  publication?: string;
  relevance?: string; // editorial remit — what this voice covers
  active: boolean;    // false = stub (no corpus/profile yet)
}

export const PERSONAS: Persona[] = [
  { id: 'colin',      name: 'Palate',        label: 'Palate',        publication: 'Palate',        relevance: 'Hospitality: chef, restaurant concept, cocktail programme.',      active: true },
  { id: 'cnn-travel', name: 'Nomad',         label: 'Nomad',         publication: 'Nomad',         relevance: 'Travel feature: architecture, location, rooms and experience.',   active: true },
  { id: 'kulture',    name: 'Kulture',       label: 'Kulture',       publication: 'Kulture',       relevance: 'Design, music, art and cultural angles.',                          active: false },
  { id: 'politik',    name: 'Politik Today', label: 'Politik Today', publication: 'Politik Today', relevance: 'Policy, investment and public-interest dimensions.',               active: false },
];

export const DEFAULT_PERSONA_ID = 'colin';

export function getPersona(id: string): Persona {
  return PERSONAS.find(p => p.id === id) ?? PERSONAS[0];
}
