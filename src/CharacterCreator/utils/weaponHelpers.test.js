import { describe, it, expect } from 'vitest';
import {
  getWeaponAbilityMod,
  calculateAttackBonus,
  calculateDamage,
  createEmptyWeapon,
} from './weaponHelpers';

describe('weaponHelpers', () => {
  const baseStats = {
    strength: 14,
    dexterity: 12,
    constitution: 10,
    intelligence: 10,
    wisdom: 10,
    charisma: 10,
  };

  describe('getWeaponAbilityMod', () => {
    it('uses STR for melee weapons', () => {
      const weapon = { abilityMod: 'STR', properties: {} };
      expect(getWeaponAbilityMod(weapon, baseStats)).toBe(2); // STR 14 = +2
    });
    it('uses DEX for ranged weapons', () => {
      const weapon = { abilityMod: 'DEX', properties: { ranged: true } };
      expect(getWeaponAbilityMod(weapon, baseStats)).toBe(1); // DEX 12 = +1
    });
    it('uses higher of STR or DEX for finesse', () => {
      const weapon = { abilityMod: 'either', properties: { finesse: true } };
      expect(getWeaponAbilityMod(weapon, baseStats)).toBe(2); // max(2, 1)
    });
    it('uses DEX when STR is higher for finesse if DEX would be better in different scenario', () => {
      const highDexStats = { ...baseStats, dexterity: 18, strength: 10 };
      const weapon = { abilityMod: 'either', properties: { finesse: true } };
      expect(getWeaponAbilityMod(weapon, highDexStats)).toBe(4); // DEX 18 = +4
    });
    it('returns 0 for null weapon', () => {
      expect(getWeaponAbilityMod(null, baseStats)).toBe(0);
    });
  });

  describe('calculateAttackBonus', () => {
    it('adds proficiency for proficient character', () => {
      const weapon = { abilityMod: 'STR', category: 'simple', name: 'Club' };
      const character = {
        stats: baseStats,
        class: 'Fighter',
        level: 1,
      };
      const bonus = calculateAttackBonus(weapon, character);
      expect(bonus).toBe(4); // +2 STR + 2 proficiency
    });
    it('returns 0 for null weapon or character', () => {
      expect(calculateAttackBonus(null, { stats: baseStats })).toBe(0);
      expect(calculateAttackBonus({}, null)).toBe(0);
    });
  });

  describe('calculateDamage', () => {
    it('formats damage with positive modifier', () => {
      const weapon = {
        damageDice: '1d8',
        abilityMod: 'STR',
        properties: {},
      };
      const character = { stats: baseStats };
      expect(calculateDamage(weapon, character)).toBe('1d8+2');
    });
    it('formats damage with negative modifier', () => {
      const weapon = {
        damageDice: '1d6',
        abilityMod: 'STR',
        properties: {},
      };
      const character = { stats: { ...baseStats, strength: 6 } };
      expect(calculateDamage(weapon, character)).toBe('1d6-2');
    });
    it('returns dice only when modifier is 0', () => {
      const weapon = {
        damageDice: '1d4',
        abilityMod: 'STR',
        properties: {},
      };
      const character = { stats: { ...baseStats, strength: 10 } };
      expect(calculateDamage(weapon, character)).toBe('1d4');
    });
    it('returns empty string for empty damage dice', () => {
      const weapon = { damageDice: '', abilityMod: 'STR' };
      expect(calculateDamage(weapon, { stats: baseStats })).toBe('');
    });
    it('returns empty string for null weapon', () => {
      expect(calculateDamage(null, { stats: baseStats })).toBe('');
    });
  });

  describe('createEmptyWeapon', () => {
    it('returns object with expected shape', () => {
      const weapon = createEmptyWeapon();
      expect(weapon).toHaveProperty('weaponId', '');
      expect(weapon).toHaveProperty('name', '');
      expect(weapon).toHaveProperty('isCustom', false);
      expect(weapon).toHaveProperty('damageDice', '');
      expect(weapon).toHaveProperty('abilityMod', 'STR');
      expect(weapon).toHaveProperty('properties');
      expect(weapon.properties).toEqual({});
    });
  });
});
