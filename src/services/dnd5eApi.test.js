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
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.open5e.com/v1/races/?limit=200');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.open5e.com/v1/races/?limit=200&page=2');
    // Every request carries an abort signal so a hung API can't stall the app
    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  it('fetches remaining pages in parallel using the cursor style from next', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const page = new URL(url).searchParams.get('page') || '1';
      return Promise.resolve({
        ok: true,
        json: async () => ({
          count: 5,
          next: page === '3' ? null : `https://api.open5e.com/v1/races/?limit=2&page=${+page + 1}`,
          results:
            page === '3' ? [{ name: `r${page}` }] : [{ name: `r${page}` }, { name: `r${page}b` }],
        }),
      });
    });

    const races = await fetchRaces();
    expect(races).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Pages 2 and 3 are derived rather than followed one at a time
    const requested = fetchMock.mock.calls.map((call) => new URL(call[0]).searchParams.get('page'));
    expect(requested).toEqual([null, '2', '3']);
  });

  it('stops following next links if the API points back at a page already read', async () => {
    const selfReferencingPage = {
      ok: true,
      json: async () => ({
        results: [{ name: 'Human' }],
        next: 'https://api.open5e.com/v1/races/?limit=200',
      }),
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(selfReferencingPage);

    await expect(fetchRaces()).resolves.toEqual([{ name: 'Human' }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('request fault tolerance', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('retries once when the API fails with a server error', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ results: [{ name: 'Elf' }], next: null }),
      });

    await expect(fetchRaces()).resolves.toEqual([{ name: 'Elf' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('surfaces the failure when both attempts fail and nothing is cached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchRaces()).rejects.toThrow('Failed to fetch');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 404, which is an authoritative answer', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue({ ok: false, status: 404, statusText: 'Not Found' });

    await expect(fetchRaces()).rejects.toThrow(/404/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
