import { NextRequest } from 'next/server';
import OpenAI from 'openai';
import { getPersona } from '@/lib/personas';

function getClient() {
  return new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY,
  });
}

export const runtime = 'nodejs';
export const maxDuration = 60;

type Section = 'hook' | 'body' | 'ending';

// Split an article into paragraphs. Prefer blank-line separation; fall back to
// single newlines when the article isn't double-spaced (matches client logic).
function splitParas(text: string): string[] {
  let paras = text.split(/\n{2,}/).map(s => s.trim()).filter(Boolean);
  if (paras.length < 3) paras = text.split(/\n/).map(s => s.trim()).filter(Boolean);
  return paras;
}

function extractSection(article: string, section: Section): string {
  const paras = splitParas(article);
  if (paras.length === 0) return article;
  if (section === 'hook') return paras[0];
  if (section === 'ending') return paras[paras.length - 1];
  // body = everything between the hook and the ending
  return paras.slice(1, -1).join('\n\n') || paras.join('\n\n');
}

const SECTION_DESC: Record<Section, string> = {
  hook: 'the OPENING — the first paragraph that pulls the reader in',
  body: 'the MAIN BODY — the middle paragraphs (everything except the opening and the closing paragraph)',
  ending: 'the CLOSING paragraph — how the article lands and leaves the reader',
};

const COLIN_NOTE = `This is Colin Gomez / Palate voice. Keep it dry, specific, warm. Never open with a physical scene. No markdown headings, no **bold**, no bullet lists. Banned phrases: "In conclusion", "It is worth noting", "delve into", "tapestry", "at the end of the day", "the truth is", "here's the thing", "at its core", "passionate", "vibrant", "bustling". Close quietly, never with a grand declaration.`;

export async function POST(req: NextRequest) {
  const { article, section, personaId, topic } = await req.json();

  if (!article?.trim()) {
    return Response.json({ error: 'Article required' }, { status: 400 });
  }
  if (!['hook', 'body', 'ending'].includes(section)) {
    return Response.json({ error: 'Invalid section' }, { status: 400 });
  }

  const persona = getPersona(personaId ?? 'colin');
  const sectionText = extractSection(article, section as Section);
  const voiceNote = (personaId ?? 'colin') === 'colin'
    ? COLIN_NOTE
    : `This is ${persona.publication ?? persona.name} voice — match the tone, rhythm, and register of the article exactly.`;

  const prompt = `You are an editor refining an article for ${persona.publication ?? persona.name}${topic ? ` (topic: "${topic}")` : ''}.

Here is the full article for context:
"""
${article.trim()}
"""

The CURRENT ${SECTION_DESC[section as Section]}:
"""
${sectionText}
"""

${voiceNote}

Rewrite ONLY that section. Produce 3 DISTINCT, stronger alternatives:
- Each must be genuinely different from the others (different angle / opening move / rhythm), not minor edits.
- Each must be stronger than the current version — sharper, more specific, better voice.
- Match the voice, tense, and point of view of the surrounding article exactly.
- Return ONLY the replacement text for that section — no labels, no preamble, no quotes around it.
${section === 'body' ? '- The body may span multiple paragraphs; separate paragraphs with a blank line.' : '- Keep it to a single paragraph.'}

Return ONLY a JSON array of exactly 3 strings. No markdown, no numbering, no explanation.
Example: ["alternative one", "alternative two", "alternative three"]`;

  try {
    const response = await getClient().chat.completions.create({
      model: 'anthropic/claude-sonnet-4-5',
      max_tokens: section === 'body' ? 3000 : 1200,
      temperature: 0.9,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = response.choices[0]?.message?.content?.trim() ?? '[]';
    const match = raw.match(/\[[\s\S]*\]/);
    let options: string[] = [];
    try {
      options = match ? JSON.parse(match[0]) : [];
    } catch {
      options = [];
    }
    options = options.filter(o => typeof o === 'string' && o.trim()).map(o => o.trim()).slice(0, 3);

    return Response.json({ options, current: sectionText });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
