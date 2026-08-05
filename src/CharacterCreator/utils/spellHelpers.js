// D&D 5e Spell Helper Utilities

/**
 * Transform API spell data to internal spell format
 * @param {Object} apiSpell - Spell object from Open5e or SRD API
 * @returns {Object} Internal spell format
 */
export function transformSpell(apiSpell) {
  if (!apiSpell) return null;

  // Handle level - Open5e: "1st-level", SRD: numeric (0-9)
  let level = 0;
  if (typeof apiSpell.level === 'number') {
    level = apiSpell.level;
  } else if (typeof apiSpell.level === 'string') {
    // Open5e format: "1st-level", "Cantrip"
    if (apiSpell.level.toLowerCase() === 'cantrip') {
      level = 0;
    } else {
      const match = apiSpell.level.match(/(\d+)/);
      level = match ? parseInt(match[1]) : 0;
    }
  }

  // Extract school
  let school = '';
  if (typeof apiSpell.school === 'string') {
    school = apiSpell.school;
  } else if (apiSpell.school && typeof apiSpell.school === 'object') {
    school = apiSpell.school.name || '';
  }

  // Extract classes - Open5e: "Sorcerer, Wizard" string, SRD: array of objects
  let classes = [];
  if (apiSpell.dnd_class) {
    // Open5e format
    classes = apiSpell.dnd_class.split(',').map((c) => c.trim());
  } else if (apiSpell.classes && Array.isArray(apiSpell.classes)) {
    // SRD format
    classes = apiSpell.classes.map((c) => (typeof c === 'string' ? c : c.name || ''));
  }

  return {
    id: apiSpell.index || apiSpell.slug || apiSpell.name?.toLowerCase().replace(/\s+/g, '-'),
    name: apiSpell.name || 'Unknown Spell',
    level: level,
    school: school,
    classes: classes,
    description: apiSpell.desc || apiSpell.description || '',
    castingTime: apiSpell.casting_time || apiSpell.casting_time_string || '',
    range: apiSpell.range || apiSpell.range_string || '',
    components: apiSpell.components || apiSpell.components_string || '',
    duration: apiSpell.duration || apiSpell.duration_string || '',
    ritual: apiSpell.ritual || false,
    concentration: apiSpell.concentration || false,
    source: 'class', // Default, will be overridden if from subclass
  };
}

/**
 * Filter spells by class - checks if spell is in class spell list
 * @param {Array} spells - Array of spell objects
 * @param {string} className - Class name to filter by
 * @returns {Array} Filtered spells
 */
export function filterSpellsByClass(spells, className) {
  if (!spells || !className) return [];

  const classNameLower = className.toLowerCase();
  return spells.filter((spell) => {
    if (!spell || !spell.classes) return false;
    return spell.classes.some((cls) => cls.toLowerCase() === classNameLower);
  });
}

/**
 * Get spells known limit for known spellcasters (Bard, Sorcerer, Ranger, Warlock)
 * @param {string} className - Class name
 * @param {number} level - Character level
 * @returns {number|null} Spells known limit, or null if not a known caster
 */
export function getSpellsKnownLimit(className, level) {
  if (!className || level < 1) return null;

  // Wizard: Start with 6 + 2 per level = 6 + (level * 2)
  // This represents spells in spellbook (they can add more through copying)
  if (className === 'Wizard') {
    return 6 + level * 2; // 8 at level 1, 46 at level 20
  }

  // Bard: 4 at level 1, +1 per level (22 at 20)
  if (className === 'Bard') {
    return 3 + level;
  }

  // Sorcerer: 2 at level 1, +1 per level (15 at 20)
  if (className === 'Sorcerer') {
    return 1 + level;
  }

  // Warlock: Special progression (uses spells_known from class levels)
  // Level 1: 2, Level 2-10: +1 each (11 at 10), Level 11-20: +1 each (15 at 20)
  if (className === 'Warlock') {
    if (level <= 10) {
      return 1 + level;
    } else {
      return 10 + Math.floor((level - 10) / 2);
    }
  }

  // Ranger: Uses half-caster progression
  if (className === 'Ranger') {
    // Rangers start at level 2, but this is just the limit formula
    // Actual spells known varies by level - would need class_levels data
    return null; // Will need to calculate from class_levels
  }

  return null; // Not a known caster
}

/**
 * Get spells prepared limit for prepared spellcasters (Cleric, Wizard, Druid, Paladin)
 * @param {string} className - Class name
 * @param {number} level - Character level
 * @param {number} abilityMod - Spellcasting ability modifier
 * @returns {number|null} Prepared spells limit, or null if not a prepared caster
 */
export function getSpellsPreparedLimit(className, level, abilityMod) {
  if (!className || level < 1) return null;

  const preparedCasters = ['Cleric', 'Wizard', 'Druid', 'Paladin'];
  if (!preparedCasters.includes(className)) {
    return null;
  }

  // Prepared casters: level + spellcasting ability modifier
  return level + (abilityMod || 0);
}

/**
 * Get cantrips known limit per class
 * @param {string} className - Class name
 * @param {number} level - Character level
 * @returns {number} Cantrips known limit
 */
export function getCantripsKnownLimit(className, level) {
  if (!className || level < 1) return 0;

  // Paladin and Ranger don't get cantrips
  if (['Paladin', 'Ranger'].includes(className)) {
    return 0;
  }

  // Base cantrips and level-based increases
  const cantripProgression = {
    Wizard: { base: 3, level4: 1, level10: 1 }, // 3, 4 at 4th, 5 at 10th
    Cleric: { base: 3, level4: 1, level10: 1 }, // 3, 4 at 4th, 5 at 10th
    Druid: { base: 2, level4: 1, level10: 1 }, // 2, 3 at 4th, 4 at 10th
    Sorcerer: { base: 4, level4: 1, level10: 1 }, // 4, 5 at 4th, 6 at 10th
    Warlock: { base: 2, level4: 1, level10: 1 }, // 2, 3 at 4th, 4 at 10th
    Bard: { base: 2, level4: 1, level10: 1 }, // 2, 3 at 4th, 4 at 10th
  };

  const progression = cantripProgression[className];
  if (!progression) return 0;

  let cantrips = progression.base;
  if (level >= 10) cantrips += progression.level10;
  else if (level >= 4) cantrips += progression.level4;

  return cantrips;
}

/**
 * Get required cantrips for a class (e.g., Eldritch Blast for Warlock)
 * @param {string} className - Class name
 * @returns {Array} Array of required cantrip IDs
 */
export function getRequiredCantrips(className) {
  const required = {
    Warlock: ['eldritch-blast'], // Eldritch Blast is required for Warlock
  };
  return required[className] || [];
}

/**
 * Extract subclass spells from subclass details
 * Returns spells that are always prepared (domain spells) or expanded spell list options
 * @param {Object} subclassDetails - Subclass object from SRD API
 * @returns {Array} Array of spell objects with source='subclass'
 */
export function extractSubclassSpells(subclassDetails) {
  if (!subclassDetails || !subclassDetails.spells) return [];

  const subclassSpells = [];

  if (Array.isArray(subclassDetails.spells)) {
    subclassDetails.spells.forEach((spellEntry) => {
      // SRD format: { prerequisites: [{ type: 'level', level: 1 }], spell: { index, name, url } }
      if (spellEntry.spell) {
        const spellObj = spellEntry.spell;
        const prerequisites = spellEntry.prerequisites || [];
        const levelPrereq = prerequisites.find((p) => p.type === 'level');

        subclassSpells.push({
          id: spellObj.index || spellObj.name?.toLowerCase().replace(/\s+/g, '-'),
          name: spellObj.name || 'Unknown Spell',
          level: levelPrereq ? levelPrereq.level : 1, // Will need to fetch spell details for actual level
          source: 'subclass',
          alwaysPrepared: true, // Domain spells are always prepared
          prerequisiteLevel: levelPrereq ? levelPrereq.level : 1,
        });
      }
    });
  }

  return subclassSpells;
}

/**
 * Check if a spell can be added to character's known spells
 * @param {Object} character - Character object
 * @param {Object} spell - Spell to check
 * @param {Array} currentSpells - Current spells array
 * @returns {boolean} True if spell can be added
 */
export function canAddSpell(character, spell, currentSpells) {
  if (!character || !spell || !character.class) return false;

  const knownCasters = ['Bard', 'Sorcerer', 'Warlock', 'Ranger'];
  if (!knownCasters.includes(character.class)) {
    // Prepared casters can "add" any spell from their list (they prepare it daily)
    return true;
  }

  // For known casters, check if we've reached the limit
  // This is simplified - would need level-by-level checking
  const spellLevel = spell.level || 0;
  const levelSpells = currentSpells.filter((s) => s.level === spellLevel);
  const limit = getSpellsKnownLimit(character.class, character.level);

  if (limit && levelSpells.length >= limit) {
    return false;
  }

  return true;
}

/**
 * Check if character level is high enough for spell level
 * @param {string} className - Class name
 * @param {number} characterLevel - Character level
 * @param {number} spellLevel - Spell level (0-9)
 * @returns {boolean} True if spell level is accessible
 */
export function canAccessSpellLevel(className, characterLevel, spellLevel) {
  if (spellLevel === 0) return true; // Cantrips are always available

  const fullCasters = ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Wizard'];
  const halfCasters = ['Paladin', 'Ranger'];

  if (fullCasters.includes(className)) {
    // Full casters get spell levels at: 1, 3, 5, 7, 9, 11, 13, 15, 17
    const fullCasterSpellLevels = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 9];
    const maxSpellLevel = fullCasterSpellLevels[Math.min(characterLevel - 1, 19)] || 0;
    return spellLevel <= maxSpellLevel;
  }

  if (halfCasters.includes(className)) {
    // Half casters: max spell level = (level + 1) / 2 (rounded up)
    const maxSpellLevel = Math.ceil((characterLevel + 1) / 2);
    return spellLevel <= maxSpellLevel;
  }

  if (className === 'Warlock') {
    // Warlock uses pact magic - spell slots are all same level
    // Max spell level: 1-4 = 1st, 5-8 = 2nd, 9-12 = 3rd, 13-16 = 4th, 17-20 = 5th
    const warlockMaxLevels = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5];
    const maxSpellLevel = warlockMaxLevels[Math.min(characterLevel - 1, 19)] || 1;
    return spellLevel <= maxSpellLevel;
  }

  return false;
}

/**
 * Get available spells for character based on class, subclass, and level
 * @param {Object} character - Character object
 * @param {Array} allSpells - All available spells
 * @returns {Array} Filtered spells available to character
 */
export function getAvailableSpells(character, allSpells) {
  if (!character || !character.class || !allSpells) return [];

  // Filter by class spell list
  let availableSpells = filterSpellsByClass(allSpells, character.class);

  // Filter by character level (can't select spells above accessible level)
  availableSpells = availableSpells.filter((spell) => {
    return canAccessSpellLevel(character.class, character.level || 1, spell.level || 0);
  });

  // Deduplicate by id — the API can return the same spell multiple times
  const seen = new Set();
  availableSpells = availableSpells.filter((spell) => {
    if (seen.has(spell.id)) return false;
    seen.add(spell.id);
    return true;
  });

  return availableSpells;
}
