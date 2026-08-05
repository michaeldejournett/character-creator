import { getEngine } from './engine';
import { makeCacheKey, getCached, setCached } from './summaryCache';

const SYSTEM_PROMPT =
  'You extract mechanical details from D&D 5e feature descriptions into terse bullet points. ' +
  'Output 1–3 bullet points (using "•" as the bullet character), each at most 15 words. ' +
  'ONLY include values explicitly stated in the text: dice expressions, save DCs, ranges, durations, action economy, conditions, level-scaling. ' +
  'NEVER invent, infer, or add any numbers, DCs, dice, or mechanics not literally present in the source text. ' +
  'If the feature has no mechanical effect, output exactly one bullet: "• No mechanical effect."';

const MAX_BULLETS = 3;

/** Normalized form used to compare two bullets for equivalence. */
function bulletKey(line) {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Collapse a phrase repeated back-to-back within one line, which is how these
 * small models most often degenerate ("Range 30 feet. Range 30 feet.").
 */
function collapseRepeatedPhrases(line) {
  let out = line.replace(/\b(.{6,60}?)(?:\s*\1\b)+/gi, '$1');
  const sentences = out.split(/(?<=[.!?])\s+/);
  const seen = new Set();
  const kept = [];
  for (const sentence of sentences) {
    const key = bulletKey(sentence);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    kept.push(sentence.trim());
  }
  out = kept.join(' ').trim();
  return out;
}

/**
 * Clean up a raw model summary: one bullet per distinct point, no repeats.
 * Small quantized models restate the same mechanic several times, and a
 * near-duplicate bullet reads as a bug on the sheet even when it is harmless.
 * @param {string} raw
 * @returns {string}
 */
export function cleanSummary(raw) {
  if (!raw || typeof raw !== 'string') return '';

  const lines = raw
    .split(/\r?\n|(?=•)/)
    .map((line) => line.replace(/^\s*[-*••]\s*/, '').trim())
    .filter(Boolean)
    .map(collapseRepeatedPhrases)
    .filter(Boolean);

  const kept = [];
  const seen = new Set();
  for (const line of lines) {
    const key = bulletKey(line);
    if (!key || seen.has(key)) continue;
    // Skip a bullet already contained in one we kept, and replace a kept bullet
    // that is merely a prefix of this fuller one.
    const containedIndex = kept.findIndex((existing) => bulletKey(existing).includes(key));
    if (containedIndex !== -1) continue;
    const supersedes = kept.findIndex((existing) => key.includes(bulletKey(existing)));
    if (supersedes !== -1) {
      kept[supersedes] = line;
      seen.add(key);
      continue;
    }
    seen.add(key);
    kept.push(line);
    if (kept.length === MAX_BULLETS) break;
  }

  return kept.map((line) => `• ${line}`).join('\n');
}

/**
 * Summarize a D&D 5e feature/trait description into mechanical bullet points.
 * Checks the localStorage cache first; on miss, calls the WebLLM engine.
 *
 * @param {string} featureName - e.g. "Darkvision"
 * @param {string} text - the original full description
 * @param {string} modelKey - '3b' | '1.5b'
 * @param {AbortSignal} [signal] - cancel the request when user navigates away
 * @param {string} [characterContext] - optional character stat context line
 * @returns {Promise<string>} bullet-point summary
 */
export async function summarizeMechanically(featureName, text, modelKey = '3b', signal, characterContext) {
  const engine = await getEngine(modelKey);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const cacheKey = makeCacheKey(modelKey, featureName, text);
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const userContent = characterContext
    ? `Character: ${characterContext}\n\nFeature: ${featureName}\n\n${text}`
    : `Feature: ${featureName}\n\n${text}`;

  const response = await engine.chat.completions.create({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userContent },
    ],
    temperature: 0.2,
    max_tokens: 150,
    stop: ['\n\n'],
    // Discourage the model from restating the same mechanic in every bullet.
    frequency_penalty: 0.5,
    presence_penalty: 0.3,
  });

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const summary = cleanSummary(response.choices[0]?.message?.content || '');
  if (summary) setCached(cacheKey, summary);
  return summary;
}
