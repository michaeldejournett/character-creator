import { describe, expect, it } from 'vitest';
import { cleanSummary } from './summarizer.js';

describe('cleanSummary', () => {
  it('drops bullets that repeat an earlier one', () => {
    const raw = '• Deals 2d6 fire damage.\n• Deals 2d6 fire damage.\n• Range 30 feet.';
    expect(cleanSummary(raw)).toBe('• Deals 2d6 fire damage.\n• Range 30 feet.');
  });

  it('ignores punctuation and case when comparing bullets', () => {
    const raw = '• Regain 1d10 HP\n• regain 1d10 hp.';
    expect(cleanSummary(raw)).toBe('• Regain 1d10 HP');
  });

  it('collapses a phrase the model repeated inside one bullet', () => {
    const raw = '• Range 30 feet. Range 30 feet. Range 30 feet.';
    expect(cleanSummary(raw)).toBe('• Range 30 feet.');
  });

  it('keeps the fuller bullet when one is a prefix of another', () => {
    const raw = '• Advantage on saves\n• Advantage on saves against poison damage.';
    expect(cleanSummary(raw)).toBe('• Advantage on saves against poison damage.');
  });

  it('caps output at three bullets', () => {
    const raw = ['• One.', '• Two.', '• Three.', '• Four.', '• Five.'].join('\n');
    expect(cleanSummary(raw).split('\n')).toHaveLength(3);
  });

  it('normalizes hyphen and asterisk bullets to the bullet character', () => {
    expect(cleanSummary('- Deals 1d4 damage.\n* Range 20 feet.')).toBe(
      '• Deals 1d4 damage.\n• Range 20 feet.'
    );
  });

  it('handles bullets run together on one line', () => {
    expect(cleanSummary('• Deals 1d4 damage. • Range 20 feet.')).toBe(
      '• Deals 1d4 damage.\n• Range 20 feet.'
    );
  });

  it('returns an empty string for empty or non-string input', () => {
    expect(cleanSummary('')).toBe('');
    expect(cleanSummary(null)).toBe('');
  });

  it('leaves genuinely distinct bullets untouched', () => {
    const raw = '• Bonus action to activate.\n• Lasts 1 minute.\n• DC 15 Dexterity save.';
    expect(cleanSummary(raw)).toBe(raw);
  });
});
