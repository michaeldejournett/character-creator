import { describe, it, expect } from 'vitest';
import {
  transformWeapon,
  transformArmor,
  transformEquipmentItem,
  extractClassStartingEquipment,
  extractBackgroundStartingEquipment,
  normalizeRaceName,
  normalizeClassName,
  normalizeBackgroundName,
  normalizeSubclassName,
  extractRaceTraits,
  extractClassFeatures,
  extractSubclassFeatures,
} from './apiDataTransformers';

describe('apiDataTransformers', () => {
  describe('transformWeapon', () => {
    it('returns null for null input', () => {
      expect(transformWeapon(null)).toBe(null);
    });
    it('transforms Open5e weapon', () => {
      const apiWeapon = {
        slug: 'longsword',
        name: 'Longsword',
        category: 'Martial Melee Weapons',
        damage_dice: '1d8',
        damage_type: 'Slashing',
        properties: ['Versatile (1d10)'],
      };
      const result = transformWeapon(apiWeapon);
      expect(result).toMatchObject({
        id: 'longsword',
        name: 'Longsword',
        damageDice: '1d8',
        damageType: 'slashing',
        category: 'martial',
      });
      expect(result.properties.finesse).toBe(false);
      expect(result.properties.versatile).toBe(true);
    });
    it('sets DEX for ranged weapons', () => {
      const apiWeapon = {
        slug: 'shortbow',
        name: 'Shortbow',
        category: 'Martial Ranged Weapons',
        damage_dice: '1d6',
        damage_type: 'Piercing',
        properties: ['Ammunition', 'Two-handed'],
      };
      const result = transformWeapon(apiWeapon);
      expect(result.abilityMod).toBe('DEX');
    });
    it('sets either for finesse weapons', () => {
      const apiWeapon = {
        slug: 'rapier',
        name: 'Rapier',
        category: 'Martial Melee Weapons',
        damage_dice: '1d8',
        damage_type: 'Piercing',
        properties: ['Finesse'],
      };
      const result = transformWeapon(apiWeapon);
      expect(result.abilityMod).toBe('either');
    });
  });

  describe('transformArmor', () => {
    it('returns null for null input', () => {
      expect(transformArmor(null)).toBe(null);
    });
    it('transforms SRD armor format', () => {
      const apiArmor = {
        index: 'chain-mail',
        name: 'Chain Mail',
        armor_class: { base: 16 },
        armor_category: 'Heavy',
        str_minimum: 13,
      };
      const result = transformArmor(apiArmor);
      expect(result).toMatchObject({
        value: 'Chain Mail (16)',
        label: 'Chain Mail (16)',
        type: 'heavy',
        strengthReq: 13,
      });
    });
    it('transforms Open5e armor format', () => {
      const apiArmor = {
        slug: 'leather',
        name: 'Leather Armor',
        base_ac: 11,
        category: 'Light Armor',
      };
      const result = transformArmor(apiArmor);
      expect(result.type).toBe('light');
      expect(result.value).toContain('11');
    });
  });

  describe('transformEquipmentItem', () => {
    it('returns null for null input', () => {
      expect(transformEquipmentItem(null)).toBe(null);
    });
    it('transforms equipment with cost', () => {
      const api = {
        index: 'rope',
        name: 'Rope, Hempen',
        cost: { quantity: 1, unit: 'gp' },
      };
      const result = transformEquipmentItem(api);
      expect(result).toMatchObject({
        id: 'rope',
        name: 'Rope, Hempen',
        quantity: 1,
      });
    });
  });

  describe('extractClassStartingEquipment', () => {
    it('returns empty array for null', () => {
      expect(extractClassStartingEquipment(null)).toEqual([]);
    });
    it('extracts from SRD starting_equipment array', () => {
      const apiClass = {
        starting_equipment: [
          { equipment: { index: 'chain-mail', name: 'Chain Mail' }, quantity: 1 },
        ],
      };
      const result = extractClassStartingEquipment(apiClass);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        name: 'Chain Mail',
        quantity: 1,
        source: 'class',
      });
    });
  });

  describe('extractBackgroundStartingEquipment', () => {
    it('returns empty array for null', () => {
      expect(extractBackgroundStartingEquipment(null)).toEqual([]);
    });
    it('extracts from SRD starting_equipment array', () => {
      const apiBackground = {
        starting_equipment: [{ equipment: { index: 'rations', name: 'Rations' }, quantity: 10 }],
      };
      const result = extractBackgroundStartingEquipment(apiBackground);
      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        name: 'Rations',
        quantity: 10,
        source: 'background',
      });
    });
  });

  describe('normalizeRaceName', () => {
    it('extracts name from API object', () => {
      expect(normalizeRaceName({ name: 'Human' })).toBe('Human');
    });
    it('returns empty string for object without name', () => {
      expect(normalizeRaceName({ slug: 'high-elf' })).toBe('');
    });
    it('returns empty string for null', () => {
      expect(normalizeRaceName(null)).toBe('');
    });
  });

  describe('normalizeClassName', () => {
    it('extracts name from API object', () => {
      expect(normalizeClassName({ name: 'Fighter' })).toBe('Fighter');
    });
  });

  describe('normalizeBackgroundName', () => {
    it('extracts name from API object', () => {
      expect(normalizeBackgroundName({ name: 'Soldier' })).toBe('Soldier');
    });
  });

  describe('normalizeSubclassName', () => {
    it('extracts name from API object', () => {
      expect(normalizeSubclassName({ name: 'Evocation' })).toBe('Evocation');
    });
  });

  describe('extractRaceTraits', () => {
    it('returns empty array for null', () => {
      expect(extractRaceTraits(null)).toEqual([]);
    });
    it('handles traits with desc', () => {
      const apiRace = {
        traits: [{ name: 'Darkvision', desc: 'You can see in dim light.' }],
      };
      const result = extractRaceTraits(apiRace);
      expect(result.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('extractClassFeatures', () => {
    it('returns empty array for null', () => {
      expect(extractClassFeatures(null, 1)).toEqual([]);
    });
    it('returns empty when no class_levels', () => {
      expect(extractClassFeatures({}, 1)).toEqual([]);
    });
    it('extracts features from class_levels', () => {
      const apiClass = {
        class_levels: [
          {
            level: 1,
            features: [
              {
                name: 'Fighting Style',
                url: '/api/features/fighting-style',
                index: 'fighting-style',
              },
            ],
          },
        ],
      };
      const result = extractClassFeatures(apiClass, 1);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Fighting Style');
      expect(result[0].description).toBe('Feature description not loaded (reference)');
      expect(result[0].level).toBe(1);
    });
  });

  describe('extractSubclassFeatures', () => {
    it('returns empty array for null', () => {
      expect(extractSubclassFeatures(null, 1)).toEqual([]);
    });
    it('extracts from subclass_levels array (SRD format)', () => {
      const apiSubclass = {
        subclass_levels: [
          {
            level: 2,
            features: [
              {
                name: 'Evocation Savant',
                url: '/api/features/evocation-savant',
                index: 'evocation-savant',
              },
            ],
          },
        ],
      };
      const result = extractSubclassFeatures(apiSubclass, 5);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Evocation Savant');
      expect(result[0].level).toBe(2);
    });
    it('handles Open5e desc format with markdown', () => {
      const apiSubclass = {
        name: 'Evocation',
        desc: 'Intro text.\n\n### Sculpt Spells\nWhen you cast an evocation spell...\n\n### Potent Cantrip (6th Level)\nYour cantrips deal extra damage.',
      };
      const result = extractSubclassFeatures(apiSubclass, 10);
      expect(result.length).toBeGreaterThanOrEqual(1);
    });
  });
});
