import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useCharacter, createEmptyCharacter, normalizeCharacter } from './useCharacter';
import { readStoredCharacter, toFileText, writeStoredCharacter } from '../utils/characterStorage';

beforeEach(() => localStorage.clear());

describe('createEmptyCharacter', () => {
  it('starts at level 1 with every ability score at 10', () => {
    const character = createEmptyCharacter();
    expect(character.level).toBe(1);
    expect(character.stats).toEqual({
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    });
  });

  it('gives each call its own nested objects', () => {
    const a = createEmptyCharacter();
    const b = createEmptyCharacter();

    a.stats.strength = 18;
    a.equipment.push({ name: 'Torch' });

    expect(b.stats.strength).toBe(10);
    expect(b.equipment).toEqual([]);
  });
});

describe('useCharacter', () => {
  it('exposes a blank character', () => {
    const { result } = renderHook(() => useCharacter());
    expect(result.current.character).toEqual(createEmptyCharacter());
  });

  it('updateField replaces a single field and leaves the rest alone', () => {
    const { result } = renderHook(() => useCharacter());

    act(() => result.current.updateField('name', 'Vex'));

    expect(result.current.character.name).toBe('Vex');
    expect(result.current.character.level).toBe(1);
    expect(result.current.character.alignment).toBe('');
  });

  it('updateField keeps the same object when the value is unchanged', () => {
    const { result } = renderHook(() => useCharacter());
    const before = result.current.character;

    act(() => result.current.updateField('name', ''));

    expect(result.current.character).toBe(before);
  });

  it('updateField is stable across renders', () => {
    const { result, rerender } = renderHook(() => useCharacter());
    const first = result.current.updateField;

    act(() => result.current.updateField('name', 'Vex'));
    rerender();

    expect(result.current.updateField).toBe(first);
  });

  it('setCharacter still supports functional updates against live state', () => {
    const { result } = renderHook(() => useCharacter());

    act(() => {
      result.current.setCharacter((prev) => ({ ...prev, level: prev.level + 1 }));
      result.current.setCharacter((prev) => ({ ...prev, level: prev.level + 1 }));
    });

    expect(result.current.character.level).toBe(3);
  });

  it('resetCharacter clears edits back to a blank sheet', () => {
    const { result } = renderHook(() => useCharacter());

    act(() => result.current.updateField('name', 'Vex'));
    act(() => result.current.updateField('race', 'Elf'));
    act(() => result.current.resetCharacter());

    expect(result.current.character).toEqual(createEmptyCharacter());
  });
});

describe('normalizeCharacter', () => {
  it('fills in everything a partial save is missing', () => {
    const character = normalizeCharacter({ name: 'Vex', level: 5 });
    expect(character.name).toBe('Vex');
    expect(character.level).toBe(5);
    expect(character.stats.strength).toBe(10);
    expect(character.equipment).toEqual([]);
  });

  it('drops keys that are not part of the sheet', () => {
    const character = normalizeCharacter({ name: 'Vex', gold: 9999, __proto__mischief: true });
    expect(character.gold).toBeUndefined();
    expect(Object.keys(character)).toEqual(Object.keys(createEmptyCharacter()));
  });

  it('merges nested groups per key', () => {
    const character = normalizeCharacter({ stats: { strength: 18 }, hp: { max: 42 } });
    expect(character.stats.strength).toBe(18);
    expect(character.stats.dexterity).toBe(10);
    expect(character.hp).toEqual({ max: 42, current: 0, temp: 0 });
  });

  it('ignores fields of the wrong kind', () => {
    const character = normalizeCharacter({
      name: { nope: true },
      equipment: 'a torch',
      stats: 'strong',
    });
    expect(character.name).toBe('');
    expect(character.equipment).toEqual([]);
    expect(character.stats).toEqual(createEmptyCharacter().stats);
  });

  it('accepts numbers written as strings', () => {
    expect(normalizeCharacter({ level: '7', xp: '2300' })).toMatchObject({ level: 7, xp: 2300 });
  });

  it('returns a blank sheet for junk input', () => {
    expect(normalizeCharacter(null)).toEqual(createEmptyCharacter());
    expect(normalizeCharacter('nope')).toEqual(createEmptyCharacter());
    expect(normalizeCharacter([1, 2, 3])).toEqual(createEmptyCharacter());
  });
});

describe('useCharacter persistence', () => {
  it('restores a saved character on the first render', () => {
    writeStoredCharacter({ name: 'Vex', level: 4 });

    const { result } = renderHook(() => useCharacter());

    expect(result.current.character.name).toBe('Vex');
    expect(result.current.character.level).toBe(4);
    expect(result.current.wasRestored).toBe(true);
  });

  it('starts blank and reports no restore when nothing is saved', () => {
    const { result } = renderHook(() => useCharacter());
    expect(result.current.character).toEqual(createEmptyCharacter());
    expect(result.current.wasRestored).toBe(false);
  });

  it('does not save a blank sheet just because the app was opened', async () => {
    vi.useFakeTimers();
    try {
      renderHook(() => useCharacter());
      await act(async () => vi.advanceTimersByTime(2000));
      expect(readStoredCharacter()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('autosaves after an edit', async () => {
    const { result } = renderHook(() => useCharacter());

    act(() => result.current.updateField('name', 'Vex'));

    await waitFor(() => expect(readStoredCharacter()?.name).toBe('Vex'));
  });

  it('resetCharacter also clears the save', async () => {
    const { result } = renderHook(() => useCharacter());

    act(() => result.current.updateField('name', 'Vex'));
    await waitFor(() => expect(readStoredCharacter()?.name).toBe('Vex'));

    act(() => result.current.resetCharacter());

    expect(readStoredCharacter()).toBeNull();
  });

  it('importCharacter loads an exported file', () => {
    const { result } = renderHook(() => useCharacter());
    const file = toFileText({ ...createEmptyCharacter(), name: 'Grog', level: 6 });

    act(() => result.current.importCharacter(file));

    expect(result.current.character.name).toBe('Grog');
    expect(result.current.character.level).toBe(6);
  });

  it('importCharacter throws a readable error and leaves the sheet alone', () => {
    const { result } = renderHook(() => useCharacter());
    act(() => result.current.updateField('name', 'Vex'));

    expect(() => result.current.importCharacter('{not json')).toThrow(/valid JSON/i);
    expect(result.current.character.name).toBe('Vex');
  });
});
