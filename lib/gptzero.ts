// GPTZero detector client — real external AI-detection score.
//
// Removes the manual copy-paste-into-GPTZero loop: call detectAI(text) and get
// back the human/ai/mixed probability split GPTZero returns for a document.
//
// Gated on GPTZERO_API_KEY. Without the key, detectAI() returns null and the
// caller shows a "not configured" state — nothing breaks (same pattern as the
// research source adapters). This is a NEW concern; it does not touch the
// generate or humanize pipelines.
//
// API: POST https://api.gptzero.me/v2/predict/text
//   headers: x-api-key, Content-Type: application/json
//   body:    { document: "<text>" }
//   returns: { documents: [{ class_probabilities: {human,ai,mixed}, predicted_class, ... }] }
// Key: https://gptzero.me → dashboard → API.

const GPTZERO_ENDPOINT = 'https://api.gptzero.me/v2/predict/text';

export interface DetectResult {
  configured: boolean;                  // false = no API key set
  humanPct: number;                     // 0-100
  aiPct: number;                        // 0-100
  mixedPct: number;                     // 0-100
  predictedClass: 'human' | 'ai' | 'mixed';
}

interface GptzeroDoc {
  class_probabilities?: { human?: number; ai?: number; mixed?: number };
  predicted_class?: string;
  completely_generated_prob?: number;
}
interface GptzeroResponse { documents?: GptzeroDoc[] }

export function isConfigured(): boolean {
  return !!process.env.GPTZERO_API_KEY;
}

export async function detectAI(text: string): Promise<DetectResult | null> {
  const key = process.env.GPTZERO_API_KEY;
  if (!key) return { configured: false, humanPct: 0, aiPct: 0, mixedPct: 0, predictedClass: 'human' };
  if (!text?.trim()) return null;

  try {
    const res = await fetch(GPTZERO_ENDPOINT, {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ document: text }),
    });
    if (!res.ok) {
      console.warn(`[gptzero] ${res.status}: ${(await res.text()).slice(0, 160)}`);
      return null;
    }
    const data = (await res.json()) as GptzeroResponse;
    const doc = data.documents?.[0];
    if (!doc) return null;

    const cp = doc.class_probabilities ?? {};
    // Fall back to completely_generated_prob if class_probabilities absent.
    const ai = cp.ai ?? doc.completely_generated_prob ?? 0;
    const human = cp.human ?? (1 - ai);
    const mixed = cp.mixed ?? 0;
    const pc = (doc.predicted_class as DetectResult['predictedClass']) ??
      (ai >= human && ai >= mixed ? 'ai' : mixed >= human ? 'mixed' : 'human');

    return {
      configured: true,
      humanPct: Math.round(human * 100),
      aiPct: Math.round(ai * 100),
      mixedPct: Math.round(mixed * 100),
      predictedClass: pc,
    };
  } catch (err) {
    console.error('[gptzero] error:', err instanceof Error ? err.message : err);
    return null;
  }
}
