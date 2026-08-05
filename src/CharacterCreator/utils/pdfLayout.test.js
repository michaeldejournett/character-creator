import { describe, expect, it, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { groupSlotsIntoBlocks, splitUnitsAcrossBoxes } from './pdfExport.js';
import { truncateAtWord } from './summarizeFeatures.js';

const TEMPLATE = path.resolve(process.cwd(), 'public/docs/5E_CharacterSheet_Fillable.pdf');

describe('groupSlotsIntoBlocks', () => {
  it('reads down each column before moving right', () => {
    const slots = [
      { name: 'b1', page: 0, x: 40, y: 300 },
      { name: 'a1', page: 0, x: 40, y: 600 },
      { name: 'a2', page: 0, x: 41, y: 586 },
      { name: 'c1', page: 0, x: 230, y: 600 },
    ];
    const blocks = groupSlotsIntoBlocks(slots);
    expect(blocks.map((b) => b.map((s) => s.name))).toEqual([['a1', 'a2'], ['b1'], ['c1']]);
  });

  it('treats a column whose x wobbles by a point as one column', () => {
    const slots = [
      { name: 'a', page: 0, x: 40, y: 600 },
      { name: 'b', page: 0, x: 41, y: 586 },
      { name: 'c', page: 0, x: 40, y: 572 },
    ];
    expect(groupSlotsIntoBlocks(slots)).toHaveLength(1);
  });

  it('keeps blocks on different pages apart', () => {
    const slots = [
      { name: 'p1', page: 0, x: 40, y: 600 },
      { name: 'p2', page: 1, x: 40, y: 600 },
    ];
    const blocks = groupSlotsIntoBlocks(slots);
    expect(blocks).toHaveLength(2);
    expect(blocks[0][0].name).toBe('p1');
  });

  it('returns an empty list for no slots', () => {
    expect(groupSlotsIntoBlocks([])).toEqual([]);
    expect(groupSlotsIntoBlocks(null)).toEqual([]);
  });
});

describe('groupSlotsIntoBlocks on the real sheet', () => {
  let blocks;

  beforeAll(async () => {
    // A Node Buffer is not an instanceof the jsdom realm's Uint8Array, which
    // pdf-lib's type check rejects; re-wrap it in this realm's constructor.
    const doc = await PDFDocument.load(new Uint8Array(readFileSync(TEMPLATE)));
    const pageRefs = doc.getPages().map((p) => p.ref);
    const slots = [];
    for (const field of doc.getForm().getFields()) {
      const name = field.getName();
      if (!name.startsWith('Spells 10')) continue;
      const widget = field.acroField.getWidgets()[0];
      if (!widget) continue;
      const r = widget.getRectangle();
      const ref = typeof widget.P === 'function' ? widget.P() : null;
      slots.push({ name, x: r.x, y: r.y, page: ref ? pageRefs.indexOf(ref) : 0 });
    }
    blocks = groupSlotsIntoBlocks(slots);
  });

  it('finds exactly one block per spell level', () => {
    expect(blocks).toHaveLength(10);
  });

  // The whole reason this is geometric: the sheet does not give every level the
  // same number of lines, so a fixed ten-per-level split is wrong everywhere.
  it('matches the sheet: cantrips get 8 slots, not 10', () => {
    expect(blocks.map((b) => b.length)).toEqual([8, 12, 13, 13, 13, 9, 9, 9, 7, 7]);
  });

  it('puts "Spells 1015" in the 1st-level block despite its number', () => {
    const cantrips = blocks[0].map((s) => s.name);
    expect(cantrips).toContain('Spells 1014');
    expect(cantrips).not.toContain('Spells 1015');
    expect(blocks[1].map((s) => s.name)).toContain('Spells 1015');
  });

  it('covers every slot exactly once', () => {
    const all = blocks.flat().map((s) => s.name);
    expect(all).toHaveLength(100);
    expect(new Set(all).size).toBe(100);
  });
});

describe('splitUnitsAcrossBoxes', () => {
  let font;

  beforeAll(async () => {
    const doc = await PDFDocument.create();
    font = await doc.embedFont(StandardFonts.Helvetica);
  });

  const tall = { width: 200, height: 400 };
  const small = { width: 200, height: 30 };

  it('keeps everything in the first box when it fits', () => {
    const { texts, dropped } = splitUnitsAcrossBoxes(['Alpha', 'Beta'], font, [tall, tall]);
    expect(texts[0]).toBe('Alpha\nBeta');
    expect(texts[1]).toBe('');
    expect(dropped).toBe(0);
  });

  it('spills to the continuation box only between whole units', () => {
    const units = Array.from({ length: 12 }, (_, i) => `Feature number ${i + 1}`);
    const { texts, dropped } = splitUnitsAcrossBoxes(units, font, [small, tall]);
    expect(dropped).toBe(0);
    // Every unit lands intact in one box or the other, never split across them.
    for (const unit of units) {
      const inFirst = texts[0].split('\n').includes(unit);
      const inSecond = texts[1].split('\n').includes(unit);
      expect(inFirst || inSecond).toBe(true);
    }
  });

  it('gives both boxes the same size so a split list reads as one list', () => {
    const units = Array.from({ length: 40 }, (_, i) => `Feature number ${i + 1}`);
    const { size } = splitUnitsAcrossBoxes(units, font, [small, tall]);
    expect(size).toBeGreaterThanOrEqual(5);
    expect(size).toBeLessThanOrEqual(9);
  });

  it('does not orphan a heading at the foot of a box', () => {
    const units = ['Body line one', 'Body line two', 'CLASS FEATURES:', 'Body line three'];
    // A box with room for exactly three lines would otherwise end on the heading.
    const threeLines = { width: 200, height: 3 * 9 * 1.15 + 2 };
    const { texts } = splitUnitsAcrossBoxes(units, font, [threeLines, tall]);
    expect(texts[0].split('\n').pop()).not.toBe('CLASS FEATURES:');
    expect(texts[1].split('\n')[0]).toBe('CLASS FEATURES:');
  });

  it('joins with the separator it is given', () => {
    const { texts } = splitUnitsAcrossBoxes(['Rope', 'Torch'], font, [tall], {
      separator: ', ',
    });
    expect(texts[0]).toBe('Rope, Torch');
  });

  it('marks the loss when the text cannot fit even at the floor', () => {
    const units = Array.from({ length: 200 }, (_, i) => `Feature number ${i + 1}`);
    const { texts, dropped } = splitUnitsAcrossBoxes(units, font, [small]);
    expect(dropped).toBeGreaterThan(0);
    expect(texts[0].endsWith('…')).toBe(true);
  });

  it('keeps part of a single unit too tall for the whole box', () => {
    const { texts } = splitUnitsAcrossBoxes(['word '.repeat(400).trim()], font, [small]);
    expect(texts[0].length).toBeGreaterThan(0);
  });

  it('returns empty text for no units', () => {
    const { texts, dropped } = splitUnitsAcrossBoxes([], font, [tall, tall]);
    expect(texts).toEqual(['', '']);
    expect(dropped).toBe(0);
  });
});

describe('truncateAtWord', () => {
  it('cuts between words rather than through one', () => {
    // The real failure: "...and you can use th" on an exported sheet.
    const text = 'you can perform additional tasks with it and you can use thieves tools';
    const out = truncateAtWord(text, 52);
    expect(out.endsWith('…')).toBe(true);
    expect(out).not.toMatch(/\bth…$/);
    expect(text.startsWith(out.slice(0, -1))).toBe(true);
  });

  it('leaves text shorter than the limit alone', () => {
    expect(truncateAtWord('Short enough', 50)).toBe('Short enough');
  });

  it('falls back to a hard cut when one word fills the whole allowance', () => {
    // No word boundary to honour, so it cuts and stays within the limit.
    const out = truncateAtWord('antidisestablishmentarianism', 10);
    expect(out).toBe('antidises…');
    expect(out).toHaveLength(10);
  });

  it('drops a dangling comma before the ellipsis', () => {
    expect(truncateAtWord('Rope, Torch, Lantern, Rations', 14)).toBe('Rope, Torch…');
  });

  it('handles empty and non-string input', () => {
    expect(truncateAtWord('', 10)).toBe('');
    expect(truncateAtWord(null, 10)).toBe('');
  });
});
