// Formatting for model-generated feature summaries.
// Kept separate from the summarizer so the cache layer can clean entries on
// read without a circular import.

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
 * Strip leading bullet markers. Each marker must be followed by whitespace so
 * a negative number keeps its sign ("• -5 to hit" stays "-5 to hit"), and
 * repeats are removed so a doubled "• •" does not survive into the output.
 */
function stripBulletMarkers(line) {
  return line
    .replace(/^(?:[-*•]\s+)+/, '')
    .replace(/^[-*•]$/, '')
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
  return kept.join(' ').trim();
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
    .map(stripBulletMarkers)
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
