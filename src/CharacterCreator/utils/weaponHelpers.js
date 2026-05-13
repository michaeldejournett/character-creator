// D&D 5e Weapon Helper Utilities

import { getModifier } from './calculations.js';
import { getProficiencyBonus } from './calculations.js';
import { hasWeaponProficiency } from './proficiencies.js';
import { classWeaponProficiencies, specificWeaponProficiencies } from '../data/classData.js';

// Get weapon ability modifier (STR, DEX, or higher of both for finesse)
export const getWeaponAbilityMod = (weapon, stats, getModifierFn = getModifier) => {
  if (!weapon) return 0;

  // If weapon has abilityMod specified, use it
  if (weapon.abilityMod === 'either' || (weapon.properties && weapon.properties.finesse)) {
    // Finesse weapons use higher of STR or DEX
    const strMod = getModifierFn(stats.strength);
    const dexMod = getModifierFn(stats.dexterity);
    return Math.max(strMod, dexMod);
  } else if (weapon.abilityMod === 'DEX' || (weapon.properties && weapon.properties.ranged)) {
    // Ranged weapons use DEX
    return getModifierFn(stats.dexterity);
  } else {
    // Melee weapons default to STR
    return getModifierFn(stats.strength);
  }
};

// Calculate attack bonus for a weapon
export const calculateAttackBonus = (
  weapon,
  character,
  hasWeaponProficiencyFn = hasWeaponProficiency,
  getProficiencyBonusFn = getProficiencyBonus,
  getWeaponAbilityModFn = getWeaponAbilityMod
) => {
  if (!weapon || !character) return 0;

  const abilityMod = getWeaponAbilityModFn(weapon, character.stats);
  const proficiency = hasWeaponProficiencyFn(
    weapon,
    character.class,
    classWeaponProficiencies,
    specificWeaponProficiencies
  )
    ? getProficiencyBonusFn(character.level)
    : 0;

  return abilityMod + proficiency;
};

// Calculate damage string for a weapon (e.g., "1d8+3")
export const calculateDamage = (weapon, character, getWeaponAbilityModFn = getWeaponAbilityMod) => {
  if (!weapon || !character) return '';

  const damageDice = weapon.damageDice || '';
  if (!damageDice || damageDice === '0') return damageDice;

  const abilityMod = getWeaponAbilityModFn(weapon, character.stats);

  if (abilityMod === 0) {
    return damageDice;
  } else if (abilityMod > 0) {
    return `${damageDice}+${abilityMod}`;
  } else {
    return `${damageDice}${abilityMod}`;
  }
};

// Create a new empty weapon object
export const createEmptyWeapon = () => ({
  weaponId: '',
  name: '',
  isCustom: false,
  damageDice: '',
  damageType: '',
  properties: {},
  category: '',
  abilityMod: 'STR',
  attackBonus: '',
  damage: '',
});
