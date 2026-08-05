/**
 * Summarization utility for D&D 5e traits, features, and feats.
 * Standalone version: extractive-only (no LLM dependency).
 */

const MIN_CHARS_TO_SUMMARIZE = 50;
const MAX_WORDS_INPUT = 450;

/**
 * The SRD and Open5e spell trait headings several different ways
 * (***Name.***, **_Name._**, ___Name.___). Rewrite them all to one canonical
 * form so the trait-aware parsing below sees every heading, not just one style.
 * @param {string} text
 * @returns {string}
 */
export function normalizeTraitHeadings(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\*\*_([^_*]+?)_\*\*/g, '***$1***')
    .replace(/_\*\*([^_*]+?)\*\*_/g, '***$1***')
    .replace(/___([^_]+?)___/g, '***$1***');
}

/**
 * Remove markdown emphasis markers. PDF form fields render literal text, so
 * leftover asterisks and underscores would print as-is on the sheet.
 * @param {string} text
 * @returns {string}
 */
export function stripMarkdown(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/\*\*\*([^*]+?)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+?)\*\*/g, '$1')
    .replace(/\*([^*]+?)\*/g, '$1')
    .replace(/___([^_]+?)___/g, '$1')
    .replace(/__([^_]+?)__/g, '$1')
    .replace(/(^|\s)_([^_]+?)_(?=\s|$|[.,;:!?])/g, '$1$2')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Drop a description's leading restatement of its own feature name, which the
 * SRD includes as a heading. Without this the sheet reads
 * "Dwarven Resilience: Dwarven Resilience. You have advantage...".
 * Only strips when the name is followed by heading punctuation, so prose that
 * happens to open with the name ("Darkvision lets you...") is left alone.
 * @param {string} name
 * @param {string} description
 * @returns {string}
 */
export function dropLeadingNameRestatement(name, description) {
  const body = stripMarkdown(description);
  const plainName = stripMarkdown(name).replace(/\s+/g, ' ').replace(/[.:]+$/, '').trim();
  if (!plainName || !body) return body;

  const escaped = plainName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const heading = new RegExp(`^${escaped}\\s*[.:\\u2013\\u2014-](?:\\s+|$)`, 'i');
  return body.replace(heading, '').trim();
}

/**
 * Drop repeated sentences while preserving order. Feature lists routinely
 * restate boilerplate (for example the same "you regain all expended uses on a
 * long rest" clause) once per level a feature was granted at.
 * @param {string} text
 * @returns {string}
 */
export function dedupeSentences(text) {
  if (!text || typeof text !== 'string') return '';
  const sentences = text.split(/(?<=[.!?])\s+/);
  const seen = new Set();
  const kept = [];
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '');
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    kept.push(trimmed);
  }
  return kept.join(' ');
}

/**
 * Build the single line the character sheet shows for one feature:
 * "Name (Level N): description", with the name printed exactly once.
 * @param {{name?: string, description?: string, level?: number|string}} feature
 * @param {{ includeLevel?: boolean }} [options]
 * @returns {string}
 */
export function composeFeatureLine(feature, { includeLevel = false } = {}) {
  if (!feature?.name) return '';
  const name = stripMarkdown(feature.name).trim();
  let line = name;
  if (includeLevel && feature.level) line += ` (Level ${feature.level})`;

  const body = dedupeSentences(dropLeadingNameRestatement(name, feature.description || ''));
  return body ? `${line}: ${body}` : line;
}


/**
 * Split D&D text into chunks, preferring trait boundaries (***Trait Name.***).
 * Each trait is a complete unit; long traits are split by sentences.
 * @param {string} text
 * @param {number} maxWordsPerChunk
 * @returns {string[]}
 */
function splitIntoChunks(text, maxWordsPerChunk = MAX_WORDS_INPUT) {
  if (!text || typeof text !== 'string') return [];
  const trimmed = normalizeTraitHeadings(text).trim();
  if (!trimmed) return [];

  // D&D format: ***Trait A.*** desc A. ***Trait B.*** desc B. -> chunk each trait
  const traitRegex = /\*\*\*([^*]+)\*\*\*([^*]*?)(?=\*\*\*[^*]+\*\*\*|$)/gs;
  const traitMatches = trimmed.matchAll(traitRegex);
  const traitBlocks = [];
  for (const m of traitMatches) {
    const name = m[1]?.trim() || '';
    const desc = (m[2] || '').trim();
    const block = name ? `***${name}*** ${desc}`.trim() : desc;
    if (block) traitBlocks.push(block);
  }

  if (traitBlocks.length >= 1) {
    const firstStar = trimmed.indexOf('***');
    if (firstStar > 0) {
      const preamble = trimmed.slice(0, firstStar).trim();
      if (preamble) traitBlocks[0] = preamble + ' ' + (traitBlocks[0] || '').trim();
    }
    const chunks = [];
    for (const block of traitBlocks) {
      const wordCount = block.split(/\s+/).filter(Boolean).length;
      if (wordCount <= maxWordsPerChunk) {
        chunks.push(block);
      } else {
        chunks.push(...splitIntoSentenceChunks(block, maxWordsPerChunk));
      }
    }
    return chunks.filter(Boolean);
  }

  return splitIntoSentenceChunks(trimmed, maxWordsPerChunk);
}

/**
 * Split text into chunks at sentence boundaries, each chunk up to ~maxWords words.
 * @param {string} text
 * @param {number} maxWordsPerChunk
 * @returns {string[]}
 */
function splitIntoSentenceChunks(text, maxWordsPerChunk = MAX_WORDS_INPUT) {
  if (!text || typeof text !== 'string') return [];
  const trimmed = text.trim();
  if (!trimmed) return [];

  const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length === 0) return [trimmed];

  const chunks = [];
  let currentChunk = [];
  let currentWordCount = 0;

  for (const sent of sentences) {
    const words = sent.trim().split(/\s+/).filter(Boolean);
    const sentWordCount = words.length;

    if (sentWordCount > maxWordsPerChunk) {
      if (currentChunk.length > 0) {
        chunks.push(currentChunk.join(' '));
        currentChunk = [];
        currentWordCount = 0;
      }
      const wordChunks = words.reduce((acc, w, i) => {
        if (i % maxWordsPerChunk === 0) acc.push([]);
        acc[acc.length - 1].push(w);
        return acc;
      }, []);
      chunks.push(...wordChunks.map((wc) => wc.join(' ')));
      continue;
    }

    if (currentWordCount + sentWordCount > maxWordsPerChunk && currentChunk.length > 0) {
      chunks.push(currentChunk.join(' '));
      currentChunk = [];
      currentWordCount = 0;
    }
    currentChunk.push(sent.trim());
    currentWordCount += sentWordCount;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk.join(' '));
  }
  return chunks;
}

/**
 * Cut to a length without slicing a word in half. A hard slice leaves the sheet
 * reading "and you can use th", which looks like data loss rather than a
 * summary. Falls back to a hard cut when the last word boundary is so early
 * that honouring it would throw most of the allowance away.
 * @param {string} text
 * @param {number} maxChars
 * @returns {string}
 */
export function truncateAtWord(text, maxChars) {
  if (!text || typeof text !== 'string') return '';
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;

  const room = Math.max(1, maxChars - 1); // leave space for the ellipsis
  const head = trimmed.slice(0, room);
  const lastBreak = head.search(/\s\S*$/);
  const body = lastBreak > room * 0.5 ? head.slice(0, lastBreak) : head;
  return `${body.replace(/[\s,;:]+$/, '')}…`;
}

/**
 * Extractive summary tuned for D&D 5e traits/features.
 * D&D text often uses ***Trait Name.*** Description. We preserve trait headings
 * and take the first sentence of each, or first N sentences for plain text.
 * Used as a synchronous fallback when WebLLM is unavailable or not yet loaded.
 * @param {string} text
 * @param {number} maxChars - Max length (default 300)
 * @returns {string}
 */
export function extractiveSummary(text, maxChars = 300) {
  if (!text || typeof text !== 'string') return '';
  const trimmed = normalizeTraitHeadings(text).trim();
  if (trimmed.length <= maxChars) return trimmed;

  // D&D format: ***Trait Name.*** Description. Split yields [preamble, name1, desc1, name2, desc2, ...]
  const sections = trimmed.split(/\*\*\*([^*]+)\*\*\*/);
  if (sections.length >= 3) {
    const parts = [];
    for (let i = 1; i < sections.length - 1; i += 2) {
      const name = sections[i]?.trim() || '';
      const desc = (sections[i + 1] || '').trim();
      if (!name) continue;
      const firstSent = desc ? desc.split(/(?<=[.!?])\s+/)[0]?.trim() || desc.slice(0, 120) : '';
      const part = firstSent ? `***${name}*** ${firstSent}` : `***${name}***`;
      parts.push(part);
      if (parts.join(' ').length >= maxChars) break;
    }
    const result = parts.join(' ').trim();
    return result.length <= maxChars ? result : truncateAtWord(result, maxChars);
  }

  // Plain text: first 2-3 sentences
  const sentences = trimmed.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 2) return truncateAtWord(trimmed, maxChars);
  let result = '';
  for (const s of sentences) {
    if ((result + ' ' + s).trim().length <= maxChars) {
      result = (result + ' ' + s).trim();
    } else break;
  }
  return result || truncateAtWord(trimmed, maxChars);
}

export async function summarizeText(text) {
  if (!text || typeof text !== 'string') return text || '';
  const trimmed = text.trim();
  if (trimmed.length < MIN_CHARS_TO_SUMMARIZE) return trimmed;
  return extractiveSummary(trimmed, 250);
}

/**
 * Summarize each item's description in an array.
 * @param {Array<{ [key: string]: unknown }>} items - Array of objects with a description key
 * @param {string} [descriptionKey='description'] - Key containing the text to summarize
 * @param {{ useExtractiveOnly?: boolean, maxDescChars?: number }} [options]
 *   - useExtractiveOnly: Use fast extractive summary (no AI model). Prevents hangs.
 *   - maxDescChars: Use extractive when description exceeds this length (default 400).
 * @returns {Promise<Array<{ [key: string]: unknown }>>}
 */
export async function summarizeSection(items, descriptionKey = 'description', options = {}) {
  if (!Array.isArray(items) || items.length === 0) return items;

  const { useExtractiveOnly = false, maxDescChars = 400 } = options;
  const results = [];

  for (const item of items) {
    if (item == null || typeof item !== 'object') {
      results.push(item);
      continue;
    }
    const desc = item[descriptionKey];
    if (desc && typeof desc === 'string' && desc.trim().length >= MIN_CHARS_TO_SUMMARIZE) {
      const trimmed = desc.trim();
      if (useExtractiveOnly || trimmed.length > maxDescChars) {
        results.push({ ...item, [descriptionKey]: extractiveSummary(trimmed, 250) });
      } else {
        try {
          const summary = await summarizeText(trimmed);
          results.push({ ...item, [descriptionKey]: summary });
        } catch {
          results.push({ ...item, [descriptionKey]: extractiveSummary(trimmed, 250) });
        }
      }
    } else {
      const safeDesc = desc != null && typeof desc !== 'string' ? String(desc) : (desc ?? '');
      results.push(safeDesc !== desc ? { ...item, [descriptionKey]: safeDesc } : item);
    }
  }
  return results;
}
