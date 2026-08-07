import { describe, expect, it } from 'vitest';
import { cleanSummary } from './summaryFormat.js';

describe('cleanSummary on real model output', () => {
  // Captured verbatim from a Qwen2.5-1.5B run cached on 2026-05-13, before
  // any cleaning existed: a doubled bullet marker and six bullets.
  const realThievesCant =
    "• • You can use thieves' cant to convey secret messages, taking four times longer than normal.  \n" +
    '• The range is 60 feet.  \n' +
    '• Duration: Concentration, up to 1 minute per character level.  \n' +
    '• Action economy: Uses a standard action.  \n' +
    '• Conditions inflicted: None.  \n' +
    '• Level-scaling: No mechanical effect.';

  it('removes the doubled bullet marker', () => {
    expect(cleanSummary(realThievesCant)).not.toContain('• •');
  });

  it('caps the six-bullet output at three', () => {
    expect(cleanSummary(realThievesCant).split('\n')).toHaveLength(3);
  });

  it('keeps the leading text intact', () => {
    expect(cleanSummary(realThievesCant).split('\n')[0]).toBe(
      "• You can use thieves' cant to convey secret messages, taking four times longer than normal."
    );
  });

  it('does not mistake a negative modifier for a bullet marker', () => {
    expect(cleanSummary('• -5 to hit, +10 damage with heavy weapons.')).toBe(
      '• -5 to hit, +10 damage with heavy weapons.'
    );
  });

  it('leaves a well-formed three-bullet summary unchanged', () => {
    const good =
      '• Once per turn, deal an extra 1d6 damage to a target with advantage.\n' +
      '• Requires finesse or ranged attack.\n' +
      '• Advantage on attack roll if another nearby enemy is within range.';
    expect(cleanSummary(good)).toBe(good);
  });
});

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

  it('keeps prose the model returned without bullet characters', () => {
    expect(
      cleanSummary('You can see in dim light within 60 feet as if it were bright light.')
    ).toBe('• You can see in dim light within 60 feet as if it were bright light.');
  });

  it('keeps a repeated word that is part of distinct clauses', () => {
    const raw = '• Deals 1d6 damage. On a success, half damage.';
    expect(cleanSummary(raw)).toBe(raw);
  });

  it('recovers a single bullet from a runaway repetition loop', () => {
    const out = cleanSummary(`• ${'Range 30 feet. '.repeat(40)}`);
    expect(out).toBe('• Range 30 feet.');
  });

  it('is idempotent, so cleaning a cached summary again is a no-op', () => {
    const once = cleanSummary(
      '• Deals 2d6 fire damage.\n• Deals 2d6 fire damage.\n• Range 30 feet.'
    );
    expect(cleanSummary(once)).toBe(once);
  });

  it('stays fast on pathological input rather than backtracking', () => {
    const inputs = [`• ${'a'.repeat(2000)}`, `• ${'ab '.repeat(500)}`, `• ${'word '.repeat(300)}`];
    const start = Date.now();
    for (const input of inputs) cleanSummary(input);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
