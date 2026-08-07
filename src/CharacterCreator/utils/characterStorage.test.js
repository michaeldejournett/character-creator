import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SCHEMA_VERSION,
  clearStoredCharacter,
  fromFileText,
  readStoredCharacter,
  toFileName,
  toFileText,
  writeStoredCharacter,
} from './characterStorage';

describe('browser storage', () => {
  beforeEach(() => localStorage.clear());

  it('returns null when nothing has been saved', () => {
    expect(readStoredCharacter()).toBeNull();
  });

  it('round-trips a character', () => {
    writeStoredCharacter({ name: 'Vex', level: 3 });
    expect(readStoredCharacter()).toEqual({ name: 'Vex', level: 3 });
  });

  it('overwrites the previous save rather than accumulating', () => {
    writeStoredCharacter({ name: 'Vex' });
    writeStoredCharacter({ name: 'Grog' });
    expect(readStoredCharacter()).toEqual({ name: 'Grog' });
  });

  it('clears the save', () => {
    writeStoredCharacter({ name: 'Vex' });
    clearStoredCharacter();
    expect(readStoredCharacter()).toBeNull();
  });

  it('treats corrupted storage as no save at all', () => {
    localStorage.setItem('dnd5e_character', '{not json');
    expect(readStoredCharacter()).toBeNull();
  });

  it('reports failure instead of throwing when storage rejects the write', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      expect(writeStoredCharacter({ name: 'Vex' })).toBe(false);
    } finally {
      setItem.mockRestore();
    }
  });
});

describe('export file text', () => {
  it('wraps the character with a schema version', () => {
    const parsed = JSON.parse(toFileText({ name: 'Vex' }));
    expect(parsed.version).toBe(SCHEMA_VERSION);
    expect(parsed.character).toEqual({ name: 'Vex' });
  });

  it('reads back a file it wrote', () => {
    expect(fromFileText(toFileText({ name: 'Vex', level: 3 }))).toEqual({ name: 'Vex', level: 3 });
  });

  it('accepts a bare character object with no wrapper', () => {
    expect(fromFileText('{"name":"Vex"}')).toEqual({ name: 'Vex' });
  });

  it('rejects invalid JSON with a readable message', () => {
    expect(() => fromFileText('{not json')).toThrow(/valid JSON/i);
  });

  it('rejects JSON that is not a character', () => {
    expect(() => fromFileText('[1,2,3]')).toThrow(/character/i);
    expect(() => fromFileText('"hello"')).toThrow(/character/i);
  });
});

describe('toFileName', () => {
  it('slugifies the character name', () => {
    expect(toFileName('Vex Ildoodle')).toBe('vex-ildoodle-dnd5e.json');
  });

  it('strips punctuation and collapses separators', () => {
    expect(toFileName('  Grog?! Strongjaw  ')).toBe('grog-strongjaw-dnd5e.json');
  });

  it('falls back when the character is unnamed', () => {
    expect(toFileName('')).toBe('character-dnd5e.json');
    expect(toFileName(undefined)).toBe('character-dnd5e.json');
    expect(toFileName('???')).toBe('character-dnd5e.json');
  });
});
