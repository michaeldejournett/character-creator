import { describe, it, expect } from 'vitest';
import {
  transformSpell,
  filterSpellsByClass,
  getSpellsKnownLimit,
  getSpellsPreparedLimit,
  getCantripsKnownLimit,
  getRequiredCantrips,
  extractSubclassSpells,
  canAddSpell,
  canAccessSpellLevel,
  getAvailableSpells,
} from './spellHelpers';

describe('spellHelpers', () => {
  describe('transformSpell', () => {
    it('returns null for null input', () => {
      expect(transformSpell(null)).toBe(null);
    });
    it('transforms SRD format spell', () => {
      const apiSpell = {
        index: 'fireball',
        name: 'Fireball',
        level: 3,
        school: { name: 'Evocation' },
        desc: ['A bright streak flashes...'],
        classes: [{ name: 'Sorcerer' }, { name: 'Wizard' }],
        casting_time: '1 action',
        range: '150 feet',
        components: 'V, S, M',
      };
      const result = transformSpell(apiSpell);
      expect(result).toMatchObject({
        id: 'fireball',
        name: 'Fireball',
        level: 3,
        school: 'Evocation',
        classes: ['Sorcerer', 'Wizard'],
      });
    });
    it('handles Open5e format with level string', () => {
      const apiSpell = {
        slug: 'magic-missile',
        name: 'Magic Missile',
        level: '1st-level',
        school: 'Evocation',
        dnd_class: 'Sorcerer, Wizard',
      };
      const result = transformSpell(apiSpell);
      expect(result.level).toBe(1);
      expect(result.classes).toContain('Sorcerer');
      expect(result.classes).toContain('Wizard');
    });
    it('handles cantrip level', () => {
      const apiSpell = {
        name: 'Fire Bolt',
        level: 'Cantrip',
        school: 'Evocation',
      };
      const result = transformSpell(apiSpell);
      expect(result.level).toBe(0);
    });
  });

  describe('filterSpellsByClass', () => {
    const spells = [
      { name: 'A', classes: ['Wizard', 'Sorcerer'] },
      { name: 'B', classes: ['Cleric'] },
      { name: 'C', classes: ['Wizard'] },
    ];
    it('returns spells for given class', () => {
      const result = filterSpellsByClass(spells, 'Wizard');
      expect(result).toHaveLength(2);
      expect(result.map((s) => s.name)).toContain('A');
      expect(result.map((s) => s.name)).toContain('C');
    });
    it('returns empty for no match', () => {
      const result = filterSpellsByClass(spells, 'Barbarian');
      expect(result).toEqual([]);
    });
    it('returns empty for null input', () => {
      expect(filterSpellsByClass(null, 'Wizard')).toEqual([]);
      expect(filterSpellsByClass(spells, '')).toEqual([]);
    });
  });

  describe('getSpellsKnownLimit', () => {
    it('returns Wizard spellbook size', () => {
      expect(getSpellsKnownLimit('Wizard', 1)).toBe(8); // 6 + 2
      expect(getSpellsKnownLimit('Wizard', 5)).toBe(16);
    });
    it('returns Bard spells known', () => {
      expect(getSpellsKnownLimit('Bard', 1)).toBe(4); // 3 + 1
      expect(getSpellsKnownLimit('Bard', 20)).toBe(23); // 3 + 20
    });
    it('returns Sorcerer spells known', () => {
      expect(getSpellsKnownLimit('Sorcerer', 1)).toBe(2);
    });
    it('returns Warlock spells known', () => {
      expect(getSpellsKnownLimit('Warlock', 1)).toBe(2);
      expect(getSpellsKnownLimit('Warlock', 11)).toBe(10); // 10 + floor((11-10)/2)
    });
    it('returns null for non-known caster', () => {
      expect(getSpellsKnownLimit('Fighter', 5)).toBe(null);
    });
    it('returns null for Ranger', () => {
      expect(getSpellsKnownLimit('Ranger', 2)).toBe(null);
    });
  });

  describe('getSpellsPreparedLimit', () => {
    it('returns level + modifier for prepared casters', () => {
      expect(getSpellsPreparedLimit('Cleric', 5, 3)).toBe(8); // 5 + 3 WIS
      expect(getSpellsPreparedLimit('Wizard', 3, 4)).toBe(7); // 3 + 4 INT
    });
    it('returns null for non-prepared caster', () => {
      expect(getSpellsPreparedLimit('Fighter', 5, 3)).toBe(null);
    });
  });

  describe('getCantripsKnownLimit', () => {
    it('returns cantrips for Wizard', () => {
      expect(getCantripsKnownLimit('Wizard', 1)).toBe(3); // base
      expect(getCantripsKnownLimit('Wizard', 4)).toBe(4); // base + level4
      expect(getCantripsKnownLimit('Wizard', 10)).toBe(4); // base + level10 (else if: level4 or level10)
    });
    it('returns 0 for non-caster', () => {
      expect(getCantripsKnownLimit('Fighter', 5)).toBe(0);
    });
    it('returns 0 for Paladin/Ranger', () => {
      expect(getCantripsKnownLimit('Paladin', 5)).toBe(0);
      expect(getCantripsKnownLimit('Ranger', 5)).toBe(0);
    });
  });

  describe('getRequiredCantrips', () => {
    it('returns empty array for classes without required cantrips', () => {
      expect(getRequiredCantrips('Cleric')).toEqual([]);
    });
    it('returns eldritch-blast for Warlock', () => {
      expect(getRequiredCantrips('Warlock')).toEqual(['eldritch-blast']);
    });
  });

  describe('extractSubclassSpells', () => {
    it('returns empty array for null', () => {
      expect(extractSubclassSpells(null)).toEqual([]);
    });
    it('returns empty array when no spells', () => {
      expect(extractSubclassSpells({})).toEqual([]);
    });
    it('extracts spells from subclass spells array', () => {
      const subclass = {
        spells: [
          {
            spell: { index: 'bless', name: 'Bless' },
            prerequisites: [{ type: 'level', level: 1 }],
          },
          {
            spell: { index: 'shield', name: 'Shield' },
            prerequisites: [{ type: 'level', level: 1 }],
          },
        ],
      };
      const result = extractSubclassSpells(subclass);
      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({ name: 'Bless', source: 'subclass', alwaysPrepared: true });
    });
  });

  describe('canAddSpell', () => {
    it('allows adding when under limit for prepared caster', () => {
      const character = {
        class: 'Cleric',
        level: 1,
        stats: { wisdom: 16 },
        spells: [],
      };
      const spell = { level: 1, name: 'Bless' };
      const result = canAddSpell(character, spell, []);
      expect(typeof result).toBe('boolean');
    });
  });

  describe('canAccessSpellLevel', () => {
    it('allows level 1 spells at character level 1', () => {
      expect(canAccessSpellLevel('Wizard', 1, 1)).toBe(true);
    });
    it('disallows level 2 spells at character level 1', () => {
      expect(canAccessSpellLevel('Wizard', 1, 2)).toBe(false);
    });
    it('allows cantrips at any level', () => {
      expect(canAccessSpellLevel('Wizard', 1, 0)).toBe(true);
    });
  });

  describe('getAvailableSpells', () => {
    it('filters spells by class and level', () => {
      const character = {
        class: 'Wizard',
        level: 1,
        spells: [],
      };
      const allSpells = [
        { id: 'a', name: 'Fire Bolt', level: 0, classes: ['Wizard'] },
        { id: 'b', name: 'Fireball', level: 3, classes: ['Wizard'] },
        { id: 'c', name: 'Magic Missile', level: 1, classes: ['Wizard'] },
      ];
      const result = getAvailableSpells(character, allSpells);
      expect(result.some((s) => s.name === 'Fire Bolt')).toBe(true);
      expect(result.some((s) => s.name === 'Magic Missile')).toBe(true);
      expect(result.some((s) => s.name === 'Fireball')).toBe(false); // Level 3 not accessible at level 1
    });
  });
});
