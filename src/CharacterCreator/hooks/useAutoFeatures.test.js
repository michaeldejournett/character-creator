import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAutoFeatures } from './useAutoFeatures';

const baseCharacter = {
  race: '',
  class: '',
  subclass: '',
  level: 1,
  raceTraits: [],
  classFeatures: [],
  subclassFeatures: [],
};

/** Race payload in the shape extractRaceTraits expects (no url = no follow-up). */
const dwarfDetails = {
  traits: [
    { name: 'Darkvision', desc: 'You can see in dim light within 60 feet.' },
    { name: 'Dwarven Resilience', desc: 'You have advantage against poison.' },
  ],
};

const rogueDetails = {
  class_levels: [{ level: 1, features: [{ name: 'Sneak Attack', desc: 'Extra 1d6 damage.' }] }],
  features: [{ name: 'Sneak Attack', level: 1, desc: 'Extra 1d6 damage.' }],
};

/** Renders the hook against real component state, the way the app uses it. */
function renderWithState(fetchers, startingCharacter = baseCharacter) {
  return renderHook(() => {
    const [character, setCharacter] = useState(startingCharacter);
    useAutoFeatures(
      character,
      setCharacter,
      fetchers.race,
      fetchers.class,
      fetchers.subclass ?? (() => Promise.resolve(null))
    );
    return { character, setCharacter };
  });
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('useAutoFeatures', () => {
  it('populates race traits when a race is chosen', async () => {
    const { result } = renderWithState({
      race: vi.fn().mockResolvedValue(dwarfDetails),
      class: vi.fn().mockResolvedValue(null),
    });

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Dwarf' }));
    });

    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(2));
    expect(result.current.character.raceTraits[0].name).toBe('Darkvision');
  });

  // The bug this guards: choosing a race and then a class starts two runs. The
  // class run captured the character before the race run finished, so writing
  // that captured value back erased the race traits and the sheet exported an
  // empty Features box.
  it('keeps race traits when a class is chosen straight afterwards', async () => {
    const raceGate = deferred();
    const classGate = deferred();
    const { result } = renderWithState({
      race: vi.fn().mockReturnValue(raceGate.promise),
      class: vi.fn().mockReturnValue(classGate.promise),
    });

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Dwarf' }));
    });
    // Class chosen while the race fetch is still in flight, so this run captures
    // a character whose raceTraits are still empty.
    act(() => {
      result.current.setCharacter((c) => ({ ...c, class: 'Rogue' }));
    });

    // The race run lands first and fills the traits in.
    await act(async () => {
      raceGate.resolve(dwarfDetails);
      await raceGate.promise;
    });
    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(2));

    // The class run lands last. It must not put its captured empty list back.
    await act(async () => {
      classGate.resolve(rogueDetails);
      await classGate.promise;
    });

    await waitFor(() => expect(result.current.character.classFeatures.length).toBeGreaterThan(0));
    expect(result.current.character.raceTraits).toHaveLength(2);
  });

  it('ignores an earlier race fetch that lands after a later one', async () => {
    const slowFirst = deferred();
    const race = vi
      .fn()
      .mockReturnValueOnce(slowFirst.promise)
      .mockResolvedValue({ traits: [{ name: 'Fey Ancestry', desc: 'Advantage against charm.' }] });

    const { result } = renderWithState({ race, class: vi.fn().mockResolvedValue(null) });

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Dwarf' }));
    });
    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Elf' }));
    });

    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(1));
    expect(result.current.character.raceTraits[0].name).toBe('Fey Ancestry');

    // The stale Dwarf response arrives last and must not win.
    await act(async () => {
      slowFirst.resolve(dwarfDetails);
      await slowFirst.promise;
    });

    expect(result.current.character.raceTraits[0].name).toBe('Fey Ancestry');
  });

  it('clears race traits when the race is cleared', async () => {
    const { result } = renderWithState({
      race: vi.fn().mockResolvedValue(dwarfDetails),
      class: vi.fn().mockResolvedValue(null),
    });

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Dwarf' }));
    });
    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(2));

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: '' }));
    });
    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(0));
  });

  // A save can be written between choosing a race and the traits arriving, so a
  // restored character legitimately starts with a race and an empty trait list.
  // Nothing "changes" on that mount, so without an explicit backfill the sheet
  // would export an empty Features box for the rest of the session.
  it('backfills traits for a restored character that has a race but no traits', async () => {
    const race = vi.fn().mockResolvedValue(dwarfDetails);
    const { result } = renderWithState(
      { race, class: vi.fn().mockResolvedValue(null) },
      { ...baseCharacter, race: 'Dwarf', raceTraits: [] }
    );

    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(2));
    expect(race).toHaveBeenCalledWith('Dwarf');
  });

  it('does not refetch on mount when the restored character already has traits', async () => {
    const race = vi.fn().mockResolvedValue(dwarfDetails);
    const restored = {
      ...baseCharacter,
      race: 'Dwarf',
      raceTraits: [{ name: 'Darkvision', description: 'Sees in the dark.' }],
    };
    const { result } = renderWithState({ race, class: vi.fn().mockResolvedValue(null) }, restored);

    await new Promise((r) => setTimeout(r, 50));
    expect(race).not.toHaveBeenCalled();
    expect(result.current.character.raceTraits).toHaveLength(1);
  });

  it('leaves race traits alone when only the level changes', async () => {
    const race = vi.fn().mockResolvedValue(dwarfDetails);
    const { result } = renderWithState({ race, class: vi.fn().mockResolvedValue(null) });

    act(() => {
      result.current.setCharacter((c) => ({ ...c, race: 'Dwarf' }));
    });
    await waitFor(() => expect(result.current.character.raceTraits).toHaveLength(2));

    act(() => {
      result.current.setCharacter((c) => ({ ...c, level: 5 }));
    });
    await waitFor(() => expect(result.current.character.level).toBe(5));

    expect(result.current.character.raceTraits).toHaveLength(2);
    expect(race).toHaveBeenCalledTimes(1);
  });
});
