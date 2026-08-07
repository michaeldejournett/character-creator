// D&D 5e Calculation Utilities

// Calculate ability modifier from ability score
export const getModifier = (value) => {
  return Math.floor((value - 10) / 2);
};

// Format modifier as string (+X or -X)
export const getModifierString = (value) => {
  const mod = getModifier(value);
  return mod >= 0 ? `+${mod}` : `${mod}`;
};

// Calculate proficiency bonus based on level
export const getProficiencyBonus = (level) => {
  // D&D 5e: Proficiency bonus = floor((level - 1) / 4) + 2
  return Math.floor((level - 1) / 4) + 2;
};

// Calculate AC based on armor and DEX modifier.
// Proficiency is deliberately not an input: in 5e, wearing armor you lack
// proficiency with does not change AC, it imposes disadvantage. CombatStatsSection
// surfaces that separately when the character selects such armor.
export const calculateAC = (character, armors) => {
  // Monks have Unarmored Defense: 10 + DEX modifier + WIS modifier (when unarmored)
  if (
    character.class === 'Monk' &&
    (!character.armor || character.armor === '' || character.armor === 'None')
  ) {
    const dexMod = getModifier(character.stats.dexterity);
    const wisMod = getModifier(character.stats.wisdom);
    return 10 + dexMod + wisMod;
  }

  // Barbarians have Unarmored Defense: 10 + DEX modifier + CON modifier (when unarmored)
  if (
    character.class === 'Barbarian' &&
    (!character.armor || character.armor === '' || character.armor === 'None')
  ) {
    const dexMod = getModifier(character.stats.dexterity);
    const conMod = getModifier(character.stats.constitution);
    return 10 + dexMod + conMod;
  }

  // Default unarmored AC
  let baseAC = 10 + getModifier(character.stats.dexterity);

  // If wearing armor, calculate based on armor type
  if (character.armor && character.armor !== '' && character.armor !== 'None') {
    const armorData = armors.find((a) => a.value === character.armor);
    if (armorData && armorData.value.includes('(')) {
      const armorMatch = armorData.value.match(/\((\d+)\)/);
      if (armorMatch) {
        const armorAC = parseInt(armorMatch[1]);
        if (armorData.type === 'heavy') {
          // Heavy armor - no DEX modifier
          baseAC = armorAC;
        } else if (armorData.type === 'medium') {
          // Medium armor - max +2 DEX modifier
          const dexMod = Math.min(getModifier(character.stats.dexterity), 2);
          baseAC = armorAC + dexMod;
        } else if (armorData.type === 'light') {
          // Light armor - full DEX modifier
          baseAC = armorAC + getModifier(character.stats.dexterity);
        }
      }
    }
  }

  // Shield adds +2 AC (in addition to armor)
  if (character.shield) {
    baseAC = baseAC + 2;
  }

  return baseAC;
};

// Get spell slots for a spellcasting class at a given level
export const getSpellSlots = (className, level) => {
  if (!className || level < 1) return null;

  // Full casters: Bard, Cleric, Druid, Sorcerer, Wizard
  // Half casters: Paladin, Ranger
  // Warlock uses pact magic (different system)

  const fullCasterSlots = {
    1: [2, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [3, 0, 0, 0, 0, 0, 0, 0, 0],
    3: [4, 2, 0, 0, 0, 0, 0, 0, 0],
    4: [4, 3, 0, 0, 0, 0, 0, 0, 0],
    5: [4, 3, 2, 0, 0, 0, 0, 0, 0],
    6: [4, 3, 3, 0, 0, 0, 0, 0, 0],
    7: [4, 3, 3, 1, 0, 0, 0, 0, 0],
    8: [4, 3, 3, 2, 0, 0, 0, 0, 0],
    9: [4, 3, 3, 3, 1, 0, 0, 0, 0],
    10: [4, 3, 3, 3, 2, 0, 0, 0, 0],
    11: [4, 3, 3, 3, 2, 1, 0, 0, 0],
    12: [4, 3, 3, 3, 2, 1, 0, 0, 0],
    13: [4, 3, 3, 3, 2, 1, 1, 0, 0],
    14: [4, 3, 3, 3, 2, 1, 1, 0, 0],
    15: [4, 3, 3, 3, 2, 1, 1, 1, 0],
    16: [4, 3, 3, 3, 2, 1, 1, 1, 0],
    17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
    18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
    19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
    20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
  };

  const halfCasterSlots = {
    1: [0, 0, 0, 0, 0],
    2: [2, 0, 0, 0, 0],
    3: [3, 0, 0, 0, 0],
    4: [3, 0, 0, 0, 0],
    5: [4, 2, 0, 0, 0],
    6: [4, 2, 0, 0, 0],
    7: [4, 3, 0, 0, 0],
    8: [4, 3, 0, 0, 0],
    9: [4, 3, 2, 0, 0],
    10: [4, 3, 2, 0, 0],
    11: [4, 3, 3, 0, 0],
    12: [4, 3, 3, 0, 0],
    13: [4, 3, 3, 1, 0],
    14: [4, 3, 3, 1, 0],
    15: [4, 3, 3, 2, 0],
    16: [4, 3, 3, 2, 0],
    17: [4, 3, 3, 3, 1],
    18: [4, 3, 3, 3, 1],
    19: [4, 3, 3, 3, 2],
    20: [4, 3, 3, 3, 2],
  };

  const warlockSlots = {
    1: [1],
    2: [2],
    3: [2],
    4: [2],
    5: [2],
    6: [2],
    7: [2],
    8: [2],
    9: [2],
    10: [2],
    11: [3],
    12: [3],
    13: [3],
    14: [3],
    15: [3],
    16: [3],
    17: [4],
    18: [4],
    19: [4],
    20: [4],
  };

  const fullCasters = ['Bard', 'Cleric', 'Druid', 'Sorcerer', 'Wizard'];
  const halfCasters = ['Paladin', 'Ranger'];

  if (fullCasters.includes(className)) {
    return fullCasterSlots[Math.min(level, 20)] || null;
  } else if (halfCasters.includes(className)) {
    return halfCasterSlots[Math.min(level, 20)] || null;
  } else if (className === 'Warlock') {
    return warlockSlots[Math.min(level, 20)] || null;
  }

  return null;
};
