import { describe, expect, it } from 'vitest';
import {
  composeFeatureLine,
  dedupeSentences,
  dropLeadingNameRestatement,
  extractiveSummary,
  normalizeTraitHeadings,
  stripMarkdown,
} from './summarizeFeatures.js';

describe('normalizeTraitHeadings', () => {
  it('canonicalizes the bold-italic headings Open5e actually returns', () => {
    const real = '**_Dwarven Resilience._** You have advantage on saving throws against poison.';
    expect(normalizeTraitHeadings(real)).toBe(
      '***Dwarven Resilience.*** You have advantage on saving throws against poison.'
    );
  });

  it('leaves already-canonical headings untouched', () => {
    const text = '***Darkvision.*** You can see in dim light.';
    expect(normalizeTraitHeadings(text)).toBe(text);
  });
});

describe('stripMarkdown', () => {
  it('removes emphasis markers that would otherwise print literally', () => {
    expect(stripMarkdown('**_Stonecunning._** You gain _double_ proficiency.')).toBe(
      'Stonecunning. You gain double proficiency.'
    );
  });

  it('keeps underscores that are part of a word', () => {
    expect(stripMarkdown('use the spell_slot table')).toBe('use the spell_slot table');
  });
});

describe('dropLeadingNameRestatement', () => {
  it('drops a heading that repeats the feature name', () => {
    expect(
      dropLeadingNameRestatement(
        'Dwarven Resilience',
        '**_Dwarven Resilience._** You have advantage.'
      )
    ).toBe('You have advantage.');
  });

  it('keeps prose that merely begins with the name', () => {
    expect(dropLeadingNameRestatement('Darkvision', 'Darkvision lets you see 60 feet.')).toBe(
      'Darkvision lets you see 60 feet.'
    );
  });

  it('returns nothing when the description is only the name', () => {
    expect(dropLeadingNameRestatement('Second Wind', '**_Second Wind._**')).toBe('');
  });
});

describe('dedupeSentences', () => {
  it('drops sentences repeated across levels of the same feature', () => {
    const text =
      'You regain all expended uses on a long rest. You gain an extra attack. You regain all expended uses on a long rest.';
    expect(dedupeSentences(text)).toBe(
      'You regain all expended uses on a long rest. You gain an extra attack.'
    );
  });

  it('leaves distinct sentences alone', () => {
    const text = 'You gain darkvision. Your speed is 25 feet.';
    expect(dedupeSentences(text)).toBe(text);
  });
});

describe('composeFeatureLine', () => {
  it('prints the feature name exactly once for real SRD text', () => {
    const line = composeFeatureLine({
      name: 'Dwarven Resilience',
      description: '**_Dwarven Resilience._** You have advantage on saves against poison.',
    });
    expect(line).toBe('Dwarven Resilience: You have advantage on saves against poison.');
    expect(line.match(/Dwarven Resilience/g)).toHaveLength(1);
  });

  it('includes the level when asked', () => {
    expect(
      composeFeatureLine(
        { name: 'Extra Attack', description: 'Attack twice.', level: 5 },
        { includeLevel: true }
      )
    ).toBe('Extra Attack (Level 5): Attack twice.');
  });

  it('falls back to just the name when there is no description left', () => {
    expect(composeFeatureLine({ name: 'Second Wind', description: '**_Second Wind._**' })).toBe(
      'Second Wind'
    );
  });

  it('returns empty string for a nameless feature', () => {
    expect(composeFeatureLine({ description: 'orphaned text' })).toBe('');
  });
});

describe('extractiveSummary with real heading styles', () => {
  it('splits on bold-italic headings instead of dumping raw markdown', () => {
    const traits =
      '**_Dwarven Resilience._** You have advantage on saving throws against poison, and you have resistance against poison damage. ' +
      '**_Dwarven Combat Training._** You have proficiency with the battleaxe, handaxe, light hammer, and warhammer. ' +
      '**_Tool Proficiency._** You gain proficiency with the artisan tools of your choice. ' +
      '**_Stonecunning._** Whenever you make an Intelligence History check related to stonework, you are considered proficient.';
    const summary = extractiveSummary(traits, 250);
    expect(summary).toContain('Dwarven Resilience');
    expect(summary).not.toContain('**_');
  });
});
