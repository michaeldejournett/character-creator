import { describe, it, expect } from 'vitest';
import {
  getModifier,
  getModifierString,
  getProficiencyBonus,
  calculateAC,
  getSpellSlots,
} from './calculations';

describe('calculations', () => {
  describe('getModifier', () => {
    it('returns 0 for 10-11', () => {
      expect(getModifier(10)).toBe(0);
      expect(getModifier(11)).toBe(0);
    });
    it('returns positive modifier for high scores', () => {
      expect(getModifier(12)).toBe(1);
      expect(getModifier(14)).toBe(2);
      expect(getModifier(20)).toBe(5);
    });
    it('returns negative modifier for low scores', () => {
      expect(getModifier(8)).toBe(-1);
      expect(getModifier(6)).toBe(-2);
      expect(getModifier(1)).toBe(-5);
    });
  });

  describe('getModifierString', () => {
    it('formats positive modifiers with +', () => {
      expect(getModifierString(14)).toBe('+2');
      expect(getModifierString(12)).toBe('+1');
    });
    it('formats negative modifiers without +', () => {
      expect(getModifierString(8)).toBe('-1');
      expect(getModifierString(6)).toBe('-2');
    });
    it('formats zero correctly', () => {
      expect(getModifierString(10)).toBe('+0');
    });
  });

  describe('getProficiencyBonus', () => {
    it('returns +2 for levels 1-4', () => {
      expect(getProficiencyBonus(1)).toBe(2);
      expect(getProficiencyBonus(4)).toBe(2);
    });
    it('returns +3 for levels 5-8', () => {
      expect(getProficiencyBonus(5)).toBe(3);
      expect(getProficiencyBonus(8)).toBe(3);
    });
    it('returns +4 for levels 9-12', () => {
      expect(getProficiencyBonus(9)).toBe(4);
      expect(getProficiencyBonus(12)).toBe(4);
    });
    it('returns +5 for levels 13-16', () => {
      expect(getProficiencyBonus(13)).toBe(5);
      expect(getProficiencyBonus(16)).toBe(5);
    });
    it('returns +6 for levels 17-20', () => {
      expect(getProficiencyBonus(17)).toBe(6);
      expect(getProficiencyBonus(20)).toBe(6);
    });
  });

  describe('calculateAC', () => {
    const armors = [
      { value: 'Leather (11)', type: 'light' },
      { value: 'Chain Mail (16)', type: 'heavy' },
      { value: 'Breastplate (14)', type: 'medium' },
    ];

    it('returns 10 + DEX for unarmored character', () => {
      const char = { stats: { dexterity: 14 }, armor: '', shield: false };
      expect(calculateAC(char, armors, {})).toBe(12); // 10 + 2 DEX
    });

    it('uses Monk unarmored defense when Monk with no armor', () => {
      const char = {
        class: 'Monk',
        stats: { dexterity: 14, wisdom: 16 },
        armor: '',
        shield: false,
      };
      expect(calculateAC(char, armors, {})).toBe(15); // 10 + 2 DEX + 3 WIS
    });

    it('uses Barbarian unarmored defense when Barbarian with no armor', () => {
      const char = {
        class: 'Barbarian',
        stats: { dexterity: 14, constitution: 16 },
        armor: '',
        shield: false,
      };
      expect(calculateAC(char, armors, {})).toBe(15); // 10 + 2 DEX + 3 CON
    });

    it('adds +2 for shield', () => {
      const char = { stats: { dexterity: 10 }, armor: '', shield: true };
      expect(calculateAC(char, armors, {})).toBe(12); // 10 + 2 shield
    });

    it('calculates heavy armor AC without DEX', () => {
      const char = {
        stats: { dexterity: 20 },
        armor: 'Chain Mail (16)',
        shield: false,
      };
      const armorsWithType = [
        ...armors,
        { value: 'Chain Mail (16)', type: 'heavy', label: 'Chain Mail (16)' },
      ];
      expect(calculateAC(char, armorsWithType, {})).toBe(16);
    });

    it('caps DEX at +2 for medium armor', () => {
      const char = {
        stats: { dexterity: 20 }, // +5 DEX
        armor: 'Breastplate (14)',
        shield: false,
      };
      const armorsWithType = [
        ...armors,
        { value: 'Breastplate (14)', type: 'medium', label: 'Breastplate (14)' },
      ];
      expect(calculateAC(char, armorsWithType, {})).toBe(16); // 14 + 2 (capped)
    });
  });

  describe('getSpellSlots', () => {
    it('returns null for non-caster', () => {
      expect(getSpellSlots('Fighter', 5)).toBe(null);
    });
    it('returns null for invalid input', () => {
      expect(getSpellSlots('', 5)).toBe(null);
      expect(getSpellSlots('Wizard', 0)).toBe(null);
    });
    it('returns full caster slots for Wizard', () => {
      expect(getSpellSlots('Wizard', 1)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(getSpellSlots('Wizard', 5)).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
    });
    it('returns full caster slots for Bard, Cleric, Druid, Sorcerer', () => {
      expect(getSpellSlots('Cleric', 1)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(getSpellSlots('Bard', 3)).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
    });
    it('returns half caster slots for Paladin, Ranger', () => {
      expect(getSpellSlots('Paladin', 2)).toEqual([2, 0, 0, 0, 0]);
      expect(getSpellSlots('Ranger', 5)).toEqual([4, 2, 0, 0, 0]);
    });
    it('returns warlock slots (different progression)', () => {
      expect(getSpellSlots('Warlock', 1)).toEqual([1]);
      expect(getSpellSlots('Warlock', 11)).toEqual([3]);
    });
    it('caps at level 20', () => {
      expect(getSpellSlots('Wizard', 25)).toEqual(getSpellSlots('Wizard', 20));
    });
  });
});
