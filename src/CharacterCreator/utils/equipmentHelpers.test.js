import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getClassStartingEquipment,
  getBackgroundStartingEquipment,
  createEmptyEquipmentItem,
} from './equipmentHelpers';

// Mock the dnd5eApi to avoid network calls
vi.mock('../../services/dnd5eApi', () => ({
  fetchClassDetails: vi.fn(),
  fetchBackgroundDetails: vi.fn(),
}));

// Need to reset modules to clear cache between tests
describe('equipmentHelpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getClassStartingEquipment', () => {
    it('returns empty array for no class', async () => {
      const result = await getClassStartingEquipment('');
      expect(result).toEqual([]);
    });
    it('returns extracted equipment when classDetails provided', async () => {
      const classDetails = {
        starting_equipment: [
          { equipment: { index: 'chain-mail', name: 'Chain Mail' }, quantity: 1 },
        ],
      };
      const result = await getClassStartingEquipment('Fighter', classDetails);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Chain Mail');
      expect(result[0].source).toBe('class');
    });
    it('uses cache on second call', async () => {
      const classDetails = {
        starting_equipment: [{ equipment: { index: 'dagger', name: 'Dagger' }, quantity: 1 }],
      };
      const result1 = await getClassStartingEquipment('Wizard', classDetails);
      const result2 = await getClassStartingEquipment('Wizard');
      expect(result2).toEqual(result1);
    });
  });

  describe('getBackgroundStartingEquipment', () => {
    it('returns empty array for no background', async () => {
      const result = await getBackgroundStartingEquipment('');
      expect(result).toEqual([]);
    });
    it('returns extracted equipment when backgroundDetails provided', async () => {
      const backgroundDetails = {
        starting_equipment: [{ equipment: { index: 'rations', name: 'Rations' }, quantity: 10 }],
      };
      const result = await getBackgroundStartingEquipment('Soldier', backgroundDetails);
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe('Rations');
      expect(result[0].source).toBe('background');
    });
  });

  describe('createEmptyEquipmentItem', () => {
    it('returns object with expected shape', () => {
      const item = createEmptyEquipmentItem();
      expect(item).toEqual({
        id: '',
        name: '',
        quantity: 1,
        source: 'custom',
        custom: true,
      });
    });
  });
});
