import { describe, it, expect } from 'vitest';
import {
  meetsFeatPrerequisites,
  getAvailableFeats,
  getASIOpportunities,
  canSelectFeat,
  getFeatUnavailableReason,
} from './featHelpers';

describe('featHelpers', () => {
  const baseCharacter = {
    name: 'Test',
    race: 'Human',
    class: 'Fighter',
    level: 4,
    stats: {
      strength: 14,
      dexterity: 12,
      constitution: 14,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    feats: [],
    classFeatures: [],
    subclassFeatures: [],
    armor: '',
  };

  describe('meetsFeatPrerequisites', () => {
    it('returns true when feat has no prerequisites', () => {
      const feat = { name: 'Lucky', prerequisites: null };
      expect(meetsFeatPrerequisites(baseCharacter, feat)).toBe(true);
    });
    it('returns true when feat has empty prerequisites', () => {
      const feat = { name: 'Alert', prerequisites: {} };
      expect(meetsFeatPrerequisites(baseCharacter, feat)).toBe(true);
    });
    it('checks race prerequisite', () => {
      const feat = {
        name: 'Dwarven Fortitude',
        prerequisites: { race: ['Dwarf'] },
      };
      expect(meetsFeatPrerequisites(baseCharacter, feat)).toBe(false);
      expect(meetsFeatPrerequisites({ ...baseCharacter, race: 'Dwarf' }, feat)).toBe(true);
    });
    it('checks ability score prerequisites', () => {
      const feat = {
        name: 'Heavily Armored',
        prerequisites: { abilities: { strength: 13 } },
      };
      expect(meetsFeatPrerequisites(baseCharacter, feat)).toBe(true);
      expect(
        meetsFeatPrerequisites(
          { ...baseCharacter, stats: { ...baseCharacter.stats, strength: 10 } },
          feat
        )
      ).toBe(false);
    });
    it('checks class feature prerequisite', () => {
      const feat = {
        name: 'Spell Sniper',
        prerequisites: { classFeatures: ['Spellcasting'] },
      };
      const casterChar = {
        ...baseCharacter,
        class: 'Wizard',
        classFeatures: [{ name: 'Spellcasting' }],
      };
      expect(meetsFeatPrerequisites(casterChar, feat)).toBe(true);
      expect(meetsFeatPrerequisites(baseCharacter, feat)).toBe(false);
    });
  });

  describe('getAvailableFeats', () => {
    it('filters feats by prerequisites', () => {
      const allFeats = [
        { name: 'Lucky', prerequisites: null },
        { name: 'Dwarven Fortitude', prerequisites: { race: ['Dwarf'] } },
      ];
      const result = getAvailableFeats(baseCharacter, allFeats);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Lucky');
    });
    it('returns empty array for null input', () => {
      expect(getAvailableFeats(baseCharacter, null)).toEqual([]);
      expect(getAvailableFeats(baseCharacter, undefined)).toEqual([]);
    });
  });

  describe('getASIOpportunities', () => {
    it('returns 1 for level 4 Fighter', () => {
      expect(getASIOpportunities({ class: 'Fighter', level: 4 })).toBe(1);
    });
    it('returns 3 for level 8 Fighter (2 standard + 1 fighter extra)', () => {
      expect(getASIOpportunities({ class: 'Fighter', level: 8 })).toBe(3);
    });
    it('returns 8 for level 19 Fighter (5 standard + 3 fighter extra)', () => {
      expect(getASIOpportunities({ class: 'Fighter', level: 19 })).toBe(8);
    });
    it('returns 5 for level 19 Wizard', () => {
      expect(getASIOpportunities({ class: 'Wizard', level: 19 })).toBe(5);
    });
    it('returns 0 for no class', () => {
      expect(getASIOpportunities({ class: '', level: 4 })).toBe(0);
    });
  });

  describe('canSelectFeat', () => {
    it('returns true when under ASI limit', () => {
      const char = { ...baseCharacter, feats: [] };
      expect(canSelectFeat(char)).toBe(true);
    });
    it('returns false when at ASI limit', () => {
      const char = { ...baseCharacter, level: 4, feats: [{ name: 'Lucky' }] };
      expect(canSelectFeat(char)).toBe(false);
    });
    it('returns false when no class', () => {
      expect(canSelectFeat({ class: '' })).toBe(false);
    });
  });

  describe('getFeatUnavailableReason', () => {
    it('returns null when feat has no prerequisites', () => {
      const feat = { name: 'Lucky', prerequisites: null };
      expect(getFeatUnavailableReason(baseCharacter, feat)).toBe(null);
    });
    it('returns reason for race prerequisite', () => {
      const feat = { name: 'Dwarven', prerequisites: { race: ['Dwarf'] } };
      const reason = getFeatUnavailableReason(baseCharacter, feat);
      expect(reason).toContain('race');
      expect(reason).toContain('Dwarf');
    });
    it('returns reason for ability prerequisite', () => {
      const feat = {
        name: 'Heavily Armored',
        prerequisites: { abilities: { strength: 15 } },
      };
      const reason = getFeatUnavailableReason(baseCharacter, feat);
      expect(reason).toContain('Strength');
      expect(reason).toContain('15');
      expect(reason).toContain('14');
    });
  });
});
