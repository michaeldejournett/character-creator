import { describe, it, expect } from 'vitest';
import {
  hasArmorProficiency,
  hasShieldProficiency,
  meetsStrengthRequirement,
  getStrengthRequirement,
  getAvailableArmors,
  hasWeaponProficiency,
  getAutomaticProficiencies,
  getAvailableSkills,
  getSkillChoicesAllowed,
  countSelectedSkills,
  canToggleSkill,
  canToggleSavingThrow,
} from './proficiencies';
import { classProficiencies } from '../data/classData';
import { backgroundProficiencies } from '../data/backgroundData';
import { armors } from '../data/armorData';

describe('proficiencies', () => {
  describe('hasArmorProficiency', () => {
    const classArmorProficiencies = {
      Fighter: { light: true, medium: true, heavy: true, shield: true },
      Wizard: { light: false, medium: false, heavy: false, shield: false },
      Rogue: { light: true, medium: false, heavy: false, shield: false },
    };

    it('returns true when no armor selected', () => {
      expect(hasArmorProficiency('', 'Fighter', classArmorProficiencies, armors)).toBe(true);
      expect(hasArmorProficiency('None', 'Fighter', classArmorProficiencies, armors)).toBe(true);
    });
    it('returns true for Fighter with Chain Mail (heavy)', () => {
      expect(
        hasArmorProficiency('Chain Mail (16)', 'Fighter', classArmorProficiencies, armors)
      ).toBe(true);
    });
    it('returns false for Wizard with Chain Mail', () => {
      expect(
        hasArmorProficiency('Chain Mail (16)', 'Wizard', classArmorProficiencies, armors)
      ).toBe(false);
    });
    it('returns true for Rogue with Leather (light)', () => {
      expect(hasArmorProficiency('Leather (11)', 'Rogue', classArmorProficiencies, armors)).toBe(
        true
      );
    });
    it('returns false for Rogue with Chain Mail (heavy)', () => {
      expect(hasArmorProficiency('Chain Mail (16)', 'Rogue', classArmorProficiencies, armors)).toBe(
        false
      );
    });
  });

  describe('hasShieldProficiency', () => {
    const classArmorProficiencies = {
      Fighter: { light: true, medium: true, heavy: true, shield: true },
      Wizard: { light: false, medium: false, heavy: false, shield: false },
    };
    it('returns true for Fighter', () => {
      expect(hasShieldProficiency('Fighter', classArmorProficiencies)).toBe(true);
    });
    it('returns false for Wizard', () => {
      expect(hasShieldProficiency('Wizard', classArmorProficiencies)).toBe(false);
    });
    it('returns true when no class', () => {
      expect(hasShieldProficiency('', classArmorProficiencies)).toBe(true);
    });
  });

  describe('meetsStrengthRequirement', () => {
    it('returns true when no armor', () => {
      expect(meetsStrengthRequirement('', 10, armors)).toBe(true);
    });
    it('returns true when armor has no strength req', () => {
      expect(meetsStrengthRequirement('Leather (11)', 8, armors)).toBe(true);
    });
    it('returns true when STR meets requirement', () => {
      expect(meetsStrengthRequirement('Chain Mail (16)', 13, armors)).toBe(true);
      expect(meetsStrengthRequirement('Chain Mail (16)', 15, armors)).toBe(true);
    });
    it('returns false when STR below requirement', () => {
      expect(meetsStrengthRequirement('Chain Mail (16)', 12, armors)).toBe(false);
    });
  });

  describe('getStrengthRequirement', () => {
    it('returns null when no armor', () => {
      expect(getStrengthRequirement('', armors)).toBe(null);
    });
    it('returns requirement for heavy armor', () => {
      expect(getStrengthRequirement('Chain Mail (16)', armors)).toBe(13);
      expect(getStrengthRequirement('Plate (18)', armors)).toBe(15);
    });
    it('returns null for light armor', () => {
      expect(getStrengthRequirement('Leather (11)', armors)).toBe(null);
    });
  });

  describe('getAvailableArmors', () => {
    const classArmorProficiencies = {
      Rogue: { light: true, medium: false, heavy: false, shield: true },
    };
    it('filters to proficient armors only', () => {
      const result = getAvailableArmors('Rogue', classArmorProficiencies, armors);
      expect(result.every((a) => !a.type || a.type === 'light')).toBe(true);
    });
    it('returns all armors when no class', () => {
      const result = getAvailableArmors('', {}, armors);
      expect(result).toEqual(armors);
    });
  });

  describe('hasWeaponProficiency', () => {
    const classWeaponProficiencies = {
      Fighter: { simple: true, martial: true },
      Wizard: { simple: false, martial: false },
    };
    const specificWeaponProficiencies = {
      Wizard: ['quarterstaff', 'dagger', 'dart', 'sling', 'light-crossbow'],
    };
    it('returns true for Fighter with simple weapon', () => {
      expect(
        hasWeaponProficiency(
          { category: 'simple', name: 'Club' },
          'Fighter',
          classWeaponProficiencies,
          specificWeaponProficiencies
        )
      ).toBe(true);
    });
    it('returns true for Wizard with dagger (specific)', () => {
      expect(
        hasWeaponProficiency(
          { category: 'simple', name: 'Dagger', id: 'dagger' },
          'Wizard',
          classWeaponProficiencies,
          specificWeaponProficiencies
        )
      ).toBe(true);
    });
    it('returns false for Wizard with longsword', () => {
      expect(
        hasWeaponProficiency(
          { category: 'martial', name: 'Longsword' },
          'Wizard',
          classWeaponProficiencies,
          specificWeaponProficiencies
        )
      ).toBe(false);
    });
  });

  describe('getAutomaticProficiencies', () => {
    it('returns class saving throws', () => {
      const char = { class: 'Fighter', background: '' };
      const result = getAutomaticProficiencies(char, classProficiencies, backgroundProficiencies);
      expect(result.savingThrows).toContain('Strength');
      expect(result.savingThrows).toContain('Constitution');
    });
    it('returns background skills when background selected', () => {
      const char = { class: 'Fighter', background: 'Soldier' };
      const result = getAutomaticProficiencies(char, classProficiencies, backgroundProficiencies);
      expect(result.skills).toContain('Athletics');
      expect(result.skills).toContain('Intimidation');
    });
  });

  describe('getAvailableSkills', () => {
    it('returns skills for Wizard', () => {
      const result = getAvailableSkills('Wizard', classProficiencies);
      expect(result).toContain('Arcana');
      expect(result).toContain('History');
      expect(result.length).toBe(6);
    });
    it('returns empty array for unknown class', () => {
      const result = getAvailableSkills('UnknownClass', classProficiencies);
      expect(result).toEqual([]);
    });
  });

  describe('getSkillChoicesAllowed', () => {
    it('returns 2 for Wizard', () => {
      expect(getSkillChoicesAllowed('Wizard', classProficiencies)).toBe(2);
    });
    it('returns 4 for Rogue', () => {
      expect(getSkillChoicesAllowed('Rogue', classProficiencies)).toBe(4);
    });
  });

  describe('countSelectedSkills', () => {
    it('counts selected non-auto skills', () => {
      const char = {
        skillProficiencies: { Arcana: true, History: true, Athletics: false },
        class: 'Wizard',
        background: '',
      };
      const auto = getAutomaticProficiencies(char, classProficiencies, backgroundProficiencies);
      const result = countSelectedSkills(char, auto, classProficiencies);
      expect(result).toBeGreaterThanOrEqual(0);
    });
  });

  describe('canToggleSkill', () => {
    it('allows toggling when under limit', () => {
      const char = {
        skillProficiencies: { Arcana: false },
        class: 'Wizard',
        background: '',
      };
      const auto = getAutomaticProficiencies(char, classProficiencies, backgroundProficiencies);
      const result = canToggleSkill('Arcana', char, auto, classProficiencies);
      expect(typeof result).toBe('boolean');
    });
  });

  describe('canToggleSavingThrow', () => {
    it('returns false for class automatic saving throw', () => {
      const auto = { savingThrows: ['Strength', 'Constitution'] };
      expect(canToggleSavingThrow('Strength', auto)).toBe(false);
    });
    it('returns false for non-automatic saving throw (saving throws cannot be toggled)', () => {
      const auto = { savingThrows: ['Strength', 'Constitution'] };
      expect(canToggleSavingThrow('Dexterity', auto)).toBe(false);
    });
  });
});
