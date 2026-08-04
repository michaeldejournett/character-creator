import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRaces } from './dnd5eApi';

describe('Open5e pagination', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests an absolute next-page URL without duplicating the API version', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: [{ name: 'Human' }],
          next: 'https://api.open5e.com/v1/races/?limit=200&page=2',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          results: [{ name: 'Elf' }],
          next: null,
        }),
      });

    await expect(fetchRaces()).resolves.toEqual([{ name: 'Human' }, { name: 'Elf' }]);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://api.open5e.com/v1/races/?limit=200');
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://api.open5e.com/v1/races/?limit=200&page=2'
    );
  });
});
