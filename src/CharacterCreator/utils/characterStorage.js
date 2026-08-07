/**
 * Persistence for the character sheet.
 *
 * There is no backend — the app is a static site — so "saving" means this
 * browser's localStorage, and "sharing a character" means downloading a JSON
 * file the user can keep or load somewhere else. Nothing here knows the shape
 * of a character; normalizing an arbitrary parsed object back into a valid
 * sheet is useCharacter's job.
 */

const STORAGE_KEY = 'dnd5e_character';

// Stamped into saved data and exported files so a future shape change can
// migrate old saves instead of guessing what it is looking at.
export const SCHEMA_VERSION = 1;

/**
 * Read the character saved in this browser.
 * @returns {object|null} the raw stored character, or null if there is none
 */
export function readStoredCharacter() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.character ?? null;
  } catch {
    // Unreadable, unparsable, or storage blocked (private mode, disabled
    // cookies). A missing save is not an error worth interrupting anyone over.
    return null;
  }
}

/**
 * Save the character to this browser. Best-effort: a full or blocked storage
 * must not break editing.
 * @param {object} character
 * @returns {boolean} whether the write succeeded
 */
export function writeStoredCharacter(character) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: SCHEMA_VERSION, savedAt: new Date().toISOString(), character })
    );
    return true;
  } catch {
    return false;
  }
}

/** Forget the character saved in this browser. */
export function clearStoredCharacter() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do — the save is already unreachable.
  }
}

/**
 * Serialize a character as the text of an export file.
 * @param {object} character
 * @returns {string}
 */
export function toFileText(character) {
  return JSON.stringify(
    { version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), character },
    null,
    2
  );
}

/**
 * Parse the text of an import file back into a raw character object.
 * Accepts both the wrapper this app writes and a bare character object, so a
 * hand-edited or hand-assembled file still loads.
 * @param {string} text
 * @returns {object} the raw character, to be normalized by the caller
 * @throws {Error} with a message suitable for showing to the user
 */
export function fromFileText(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }

  const character = parsed?.character ?? parsed;
  if (!character || typeof character !== 'object' || Array.isArray(character)) {
    throw new Error("That file doesn't contain a character.");
  }
  return character;
}

/**
 * Turn a character name into a safe, recognizable filename.
 * @param {string} name
 * @returns {string}
 */
export function toFileName(name) {
  const slug = String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${slug || 'character'}-dnd5e.json`;
}

/**
 * Download a character as a JSON file.
 * @param {object} character
 */
export function downloadCharacter(character) {
  const blob = new Blob([toFileText(character)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = toFileName(character?.name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking immediately can cancel the download in some browsers; one tick is
  // enough for the click to have been handed off.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
