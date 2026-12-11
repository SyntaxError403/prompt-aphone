import { sanitizeSnapshotHtml } from './sanitizeSnapshot.ts';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent';

export interface TwistPayload {
  id: string;
  label?: string;
  description?: string;
  wildcardWord?: string;
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
  inlineData?: {
    mimeType?: string;
    data?: string;
  };
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  error?: {
    message?: string;
    code?: number;
  };
}

function getGeminiApiKey(): string {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) {
    throw new Error('GEMINI_API_KEY secret is not configured');
  }
  return key;
}

function stripMarkdownFences(raw: string): string {
  const text = raw.trim();
  const fenceMatch = text.match(/```(?:json|html|HTML|JSON)?\s*\n?([\s\S]*?)\n?```/);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  return text.replace(/^```(?:json|html|HTML|JSON)?\s*/i, '').replace(/\s*```$/i, '').trim();
}

function extractNonThoughtText(data: GeminiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textParts = parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text as string);
  return textParts.join('\n').trim();
}

function buildTwistInstruction(twist?: TwistPayload | null, medium?: string): string {
  if (!twist) return '';
  if (twist.id === 'nineties_infomercial') {
    return 'Style twist: Infuse everything with enthusiastic, over-the-top late-night 1990s TV infomercial energy ("But wait, there\'s more!", bold starbursts, retro hype)!';
  }
  if (twist.id === 'tiny_haiku' && medium === 'text') {
    return 'Format twist: Write your entire response strictly as a vivid 3-line 5-7-5 haiku.';
  }
  if (twist.id === 'plot_twist_word' && twist.wildcardWord) {
    return `Wildcard twist: Naturally weave a "${twist.wildcardWord}" into the scene as a playful surprise prop!`;
  }
  return '';
}

function mimeToExtension(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  return 'png';
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function callGemini(payload: Record<string, unknown>): Promise<GeminiResponse> {
  const apiKey = getGeminiApiKey();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const json = (await res.json()) as GeminiResponse;
    if (!res.ok) {
      throw new Error(json.error?.message || `Gemini HTTP ${res.status}`);
    }
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateImageWithGemini(
  prompt: string,
  twist?: TwistPayload | null,
): Promise<{ bytes: Uint8Array; mimeType: string; extension: string }> {
  const twistHint = buildTwistInstruction(twist, 'image');
  const styledPrompt = [
    'Create a charming, vibrant, hand-crafted editorial storybook illustration with playful ink outlines and warm color blocking.',
    'Do not include any text captions or watermarks inside the image.',
    twistHint,
    `Scene to illustrate: ${prompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const data = await callGemini({
    contents: [{ role: 'user', parts: [{ text: styledPrompt }] }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: '4:3' },
    },
  });

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new Error('Gemini returned no image inlineData');
  }

  const mimeType = imagePart.inlineData.mimeType || 'image/png';
  const extension = mimeToExtension(mimeType);
  const bytes = base64ToUint8Array(imagePart.inlineData.data);
  return { bytes, mimeType, extension };
}

export async function generateTextWithGemini(
  prompt: string,
  twist?: TwistPayload | null,
): Promise<string> {
  const twistHint = buildTwistInstruction(twist, 'text');
  const systemText = [
    'You are the whimsical storyteller inside Prompt Telephone.',
    'Transform the user prompt into a vivid 2 to 4 sentence micro-story, playful riddle, or quirky newspaper dispatch.',
    'CRITICAL: Never quote or copy the exact wording of the user prompt verbatim — depict the scene imaginatively through sensory clues so the next player can guess what the prompt was!',
    twistHint,
  ]
    .filter(Boolean)
    .join('\n');

  const userMessage = [
    'Do NOT generate an image. Reply with TEXT ONLY.',
    'Write 2 to 4 vivid sentences (or a 5-7-5 haiku if requested) depicting the scene without quoting the prompt verbatim.',
    twistHint,
    `Scene prompt: ${prompt}`,
  ]
    .filter(Boolean)
    .join('\n');

  const data = await callGemini({
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: 'user', parts: [{ text: userMessage }] }],
    generationConfig: {
      responseModalities: ['TEXT'],
      temperature: 0.9,
    },
  });

  const raw = stripMarkdownFences(extractNonThoughtText(data));
  if (!raw) {
    throw new Error('Gemini returned empty text artifact');
  }
  return raw;
}

export async function generateWebSnapshotWithGemini(
  prompt: string,
  twist?: TwistPayload | null,
): Promise<string> {
  const twistHint = buildTwistInstruction(twist, 'web_snapshot');
  const systemText = [
    'You are a creative front-end poster & mini-widget artist for Prompt Telephone.',
    'Output ONLY a concise, lightweight, self-contained HTML5 document (<!doctype html>..., approx. 35-80 lines total) with inline <style> (and at most 1-2 short CSS/JS micro-animations) that visually depicts the user prompt as a charming miniature postcard, ticket, or poster.',
    'Rules:',
    '- Keep markup & CSS compact and fast (approx. 35-80 lines total — avoid huge multi-hundred-line SVGs or repetitive styles).',
    '- Design for a 4:3 card viewport (body { margin: 0; min-height: 100vh; overflow: hidden; display: grid; place-items: center; }).',
    '- Use crisp CSS shapes, emojis, small inline SVG accents, and bold typography.',
    '- NEVER repeat the exact prompt sentence verbatim on screen — show it visually/playfully so another player can guess the prompt!',
    '- NEVER use external URLs, <link>, <script src=...>, fetch(), XMLHttpRequest, localStorage, or window.parent.',
    '- Return raw HTML only with no markdown commentary outside the HTML.',
    twistHint,
  ]
    .filter(Boolean)
    .join('\n');

  const userMessage = [
    'Do NOT generate an image. Reply with RAW HTML CODE ONLY (starting with <!doctype html>, concise 35-80 lines, no markdown fences or commentary).',
    twistHint,
    `Build a compact visual web snapshot for: ${prompt}`,
  ]
    .filter(Boolean)
    .join('\n');

  const data = await callGemini({
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: 'user', parts: [{ text: userMessage }] }],
    generationConfig: {
      responseModalities: ['TEXT'],
      temperature: 0.85,
    },
  });

  let raw = stripMarkdownFences(extractNonThoughtText(data));
  const docMatch = raw.match(/(<!doctype\s+html[\s\S]*|<html[\s\S]*<\/html>)/i);
  if (docMatch) {
    raw = docMatch[1].trim();
  } else if (raw.includes('<') && !/<html\b/i.test(raw)) {
    raw = `<!doctype html><html><head><meta charset="utf-8" /></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#FAF6EE;color:#1F2430;">${raw}</body></html>`;
  }

  if (!raw || !raw.includes('<')) {
    throw new Error('Gemini returned invalid web snapshot HTML');
  }
  return sanitizeSnapshotHtml(raw);
}

export async function generateJsonWithGemini<T>(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.6,
): Promise<T | null> {
  try {
    const data = await callGemini({
      systemInstruction: {
        parts: [{ text: `${systemPrompt}\nReply with raw valid JSON only. Do not include markdown fences or commentary.` }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Do NOT generate an image. Reply with RAW VALID JSON ONLY.\n\n${userPrompt}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['TEXT'],
        temperature,
      },
    });

    const stripped = stripMarkdownFences(extractNonThoughtText(data));
    const jsonMatch = stripped.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    return JSON.parse(jsonMatch[0]) as T;
  } catch (err) {
    console.warn('generateJsonWithGemini fallback triggered:', err);
    return null;
  }
}

export function computeDeterministicSimilarity(seedPrompt: string, guessPrompt: string): number {
  const stopWords = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
    'by', 'from', 'is', 'are', 'was', 'were', 'be', 'as', 'it', 'its', 'this', 'that',
  ]);
  const clean = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim().replace(/\s+/g, ' ');
  const cs = clean(seedPrompt);
  const cg = clean(guessPrompt);
  if (!cs || !cg) return 0;
  if (cs === cg) return 100;

  const tokenize = (s: string) => {
    const raw = s.split(' ').filter(Boolean);
    const filtered = raw.filter((w) => !stopWords.has(w));
    return new Set(filtered.length > 0 ? filtered : raw);
  };

  const st = tokenize(cs);
  const gt = tokenize(cg);
  let inter = 0;
  for (const t of st) if (gt.has(t)) inter += 1;
  const union = new Set([...st, ...gt]).size;
  const jaccard = union > 0 ? inter / union : 0;

  const bigrams = (s: string) => {
    const b = s.replace(/\s+/g, '');
    const set = new Set<string>();
    for (let i = 0; i < b.length - 1; i += 1) set.add(b.slice(i, i + 2));
    return set;
  };
  const sb = bigrams(cs);
  const gb = bigrams(cg);
  let biInter = 0;
  for (const bg of sb) if (gb.has(bg)) biInter += 1;
  const dice = sb.size + gb.size > 0 ? (2 * biInter) / (sb.size + gb.size) : 0;

  return Math.max(0, Math.min(100, Math.round((jaccard * 0.72 + dice * 0.28) * 100)));
}
