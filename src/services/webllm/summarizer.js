import { getEngine } from './engine';
import { makeCacheKey, getCached, setCached } from './summaryCache';
import { cleanSummary } from './summaryFormat';

export { cleanSummary };

const SYSTEM_PROMPT =
  'You extract mechanical details from D&D 5e feature descriptions into terse bullet points. ' +
  'Output 1–3 bullet points (using "•" as the bullet character), each at most 15 words. ' +
  'ONLY include values explicitly stated in the text: dice expressions, save DCs, ranges, durations, action economy, conditions, level-scaling. ' +
  'NEVER invent, infer, or add any numbers, DCs, dice, or mechanics not literally present in the source text. ' +
  'If the feature has no mechanical effect, output exactly one bullet: "• No mechanical effect."';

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
export async function summarizeMechanically(
  featureName,
  text,
  modelKey = '3b',
  signal,
  characterContext
) {
  const engine = await getEngine(modelKey);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const cacheKey = makeCacheKey(modelKey, featureName, text);
  const cached = getCached(cacheKey);
  // getCached already normalizes, including entries written before this
  // formatting existed.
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
