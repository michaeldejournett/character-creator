import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearStoredCharacter,
  downloadCharacter,
  fromFileText,
  readStoredCharacter,
  writeStoredCharacter,
} from '../utils/characterStorage';

// How long editing has to pause before the sheet is written to storage. Typing
// a backstory should not mean a JSON serialization of the whole sheet per
// keystroke.
const AUTOSAVE_DELAY_MS = 500;

/**
 * The full character sheet in its blank state.
 *
 * This is a factory rather than a shared constant so no two callers can ever
 * hold the same nested objects (stats, hp, currency) and mutate each other's
 * character. It is exported because it defines the sheet's shape: tests build
 * from it, and anything that loads or resets a character starts here.
 */
export function createEmptyCharacter() {
  return {
    name: '',
    race: '',
    class: '',
    subclass: '',
    level: 1,
    stats: {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    background: '',
    // { id, name, quantity, source: 'class' | 'background' | 'custom', custom }
    equipment: [],
    // { id, name, level, school, prepared, source: 'class' | 'subclass' | 'custom', alwaysPrepared }
    spells: [],
    skillProficiencies: {
      Athletics: false,
      Acrobatics: false,
      SleightofHand: false,
      Stealth: false,
      Arcana: false,
      History: false,
      Investigation: false,
      Nature: false,
      Religion: false,
      Animal: false,
      Insight: false,
      Medicine: false,
      Perception: false,
      Survival: false,
      Deception: false,
      Intimidation: false,
      Performance: false,
      Persuasion: false,
    },
    savingThrowProficiencies: {
      Strength: false,
      Dexterity: false,
      Constitution: false,
      Intelligence: false,
      Wisdom: false,
      Charisma: false,
    },
    // Combat stats
    hp: {
      max: 0,
      current: 0,
      temp: 0,
    },
    hpRolls: [], // Per-level HP rolls: [{ level, roll, conMod, total }]
    ac: 10,
    speed: 30,
    armor: '',
    shield: false,
    weapons: [],
    currency: {
      cp: 0,
      sp: 0,
      ep: 0,
      gp: 0,
      pp: 0,
    },
    // Personality
    personalityTraits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    // Physical characteristics
    age: '',
    height: '',
    weight: '',
    eyes: '',
    skin: '',
    hair: '',
    // Other
    alignment: '',
    languages: '',
    featuresAndTraits: '', // Manual/custom traits and features
    raceTraits: [], // Auto-populated from race: [{ name, description, level }]
    classFeatures: [], // Auto-populated from class: [{ name, description, level }]
    subclassFeatures: [], // Auto-populated from subclass: [{ name, description, level }]
    // { id, name, description, prerequisites: { race, classFeatures, abilities } }
    feats: [],
    backstory: '',
    xp: 0,
    inspiration: false,
  };
}

/**
 * Rebuild a valid character from an arbitrary parsed object — a save written by
 * an older version, or a file someone edited by hand.
 *
 * Every field starts at its default and is only overwritten by a stored value
 * of the same kind, so unknown keys are dropped, missing keys keep their
 * default, and a malformed field can't propagate into the sheet or the PDF.
 * @param {unknown} raw
 * @returns {object} a complete character
 */
export function normalizeCharacter(raw) {
  const character = createEmptyCharacter();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return character;

  for (const key of Object.keys(character)) {
    const value = raw[key];
    if (value === undefined || value === null) continue;
    const fallback = character[key];

    if (Array.isArray(fallback)) {
      if (Array.isArray(value)) character[key] = value;
    } else if (typeof fallback === 'object') {
      // Nested groups (stats, hp, currency, the proficiency maps) are merged
      // per-key so a save missing one ability score keeps the default for it.
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const sub of Object.keys(fallback)) {
          if (typeof value[sub] === typeof fallback[sub]) fallback[sub] = value[sub];
        }
      }
    } else if (typeof value === typeof fallback) {
      character[key] = value;
    } else if (typeof fallback === 'number' && value !== '' && Number.isFinite(Number(value))) {
      // Numbers arriving as strings are common in hand-written JSON.
      character[key] = Number(value);
    }
  }

  return character;
}

/**
 * Owns the character sheet state, and persists it to this browser.
 *
 * `setCharacter` is handed out unchanged so the auto-population hooks can keep
 * doing their functional updates against live state. `updateField` covers the
 * common case — a single top-level field coming off one form control — and is
 * stable across renders, so passing it to inputs does not defeat memoization.
 */
export function useCharacter() {
  // Read the save during the first render rather than in an effect, so the form
  // never paints blank and then jumps to the restored values. Whether a save
  // was found is rendered (the header says so), so it is state, not a ref.
  const [initial] = useState(() => {
    const stored = readStoredCharacter();
    return stored
      ? { character: normalizeCharacter(stored), restored: true }
      : { character: createEmptyCharacter(), restored: false };
  });
  const [character, setCharacter] = useState(initial.character);

  // Autosave. The character object is replaced on every edit, so this runs on
  // each change and the cleanup collapses a burst of edits into one write.
  const pristineRef = useRef(true);
  useEffect(() => {
    // Don't write on mount. Otherwise merely opening the app would store a
    // blank sheet, and the next visit would announce it had restored one.
    if (pristineRef.current) {
      pristineRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => writeStoredCharacter(character), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [character]);

  const updateField = useCallback((field, value) => {
    // Bail out when nothing moved: React would re-render the whole sheet for a
    // state object that is a copy of the old one.
    setCharacter((prev) => (prev[field] === value ? prev : { ...prev, [field]: value }));
  }, []);

  const resetCharacter = useCallback(() => {
    // Clear the save too, so a reload doesn't bring back what was just cleared
    // before the next autosave lands.
    clearStoredCharacter();
    setCharacter(createEmptyCharacter());
  }, []);

  const exportCharacter = useCallback(() => downloadCharacter(character), [character]);

  /**
   * Load a character from the text of an import file.
   * @param {string} text
   * @throws {Error} with a message suitable for showing to the user
   */
  const importCharacter = useCallback((text) => {
    setCharacter(normalizeCharacter(fromFileText(text)));
  }, []);

  return {
    character,
    setCharacter,
    updateField,
    resetCharacter,
    exportCharacter,
    importCharacter,
    wasRestored: initial.restored,
  };
}
