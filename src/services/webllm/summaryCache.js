/**
 * localStorage-backed LRU cache for LLM-generated mechanical summaries.
 * Key: sha1-ish hash of (modelId + featureName + originalText).
 * Bounded to MAX_ENTRIES entries; evicts oldest on overflow.
 */

import { cleanSummary } from './summaryFormat';

const STORAGE_KEY = 'dnd5e_llm_summary_cache_v1';
const MAX_ENTRIES = 500;

// Simple non-crypto hash (djb2) — good enough for cache keys
function hashKey(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    hash >>>= 0; // keep unsigned 32-bit
  }
  return hash.toString(36);
}

export function makeCacheKey(modelId, featureName, originalText) {
  return hashKey(`${modelId}::${featureName}::${originalText}`);
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { entries: {}, order: [] };
  } catch {
    return { entries: {}, order: [] };
  }
}

function save(store) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota exceeded or private-mode restriction — degrade silently
  }
}

export function getCached(key) {
  const store = load();
  const entry = store.entries[key];
  if (!entry) return null;

  // Move to end (most-recently-used)
  store.order = store.order.filter((k) => k !== key);
  store.order.push(key);
  save(store);

  // Clean on read, not just on write: entries cached before this formatting
  // existed still hold the model's raw repeated bullets, and callers read this
  // cache directly rather than always going through the summarizer.
  return cleanSummary(entry.summary);
}

export function setCached(key, summary) {
  const store = load();

  if (!store.entries[key]) {
    store.order.push(key);
  }
  store.entries[key] = { summary, ts: Date.now() };

  // Evict oldest entries if over limit
  while (store.order.length > MAX_ENTRIES) {
    const evict = store.order.shift();
    delete store.entries[evict];
  }

  save(store);
}

export function clearCache() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
