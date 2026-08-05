import { describe, expect, it } from 'vitest';
import { fitFieldText } from './pdfExport.js';

// Stand-in for a PDF font: every glyph is half an em wide.
const font = { widthOfTextAtSize: (text, size) => text.length * size * 0.5 };

describe('fitFieldText', () => {
  it('keeps the template size when the text already fits', () => {
    const { size, text } = fitFieldText('20', font, {
      width: 41,
      height: 26,
      multiline: false,
      maxSize: 21,
    });
    expect(size).toBe(21);
    expect(text).toBe('20');
  });

  it('shrinks text that would overflow a narrow box instead of spilling out', () => {
    // "+11" at 9pt needs 13.5pt but only ~10pt is available inside a 14pt box
    const { size, text } = fitFieldText('+11', font, {
      width: 14,
      height: 9,
      multiline: false,
      maxSize: 9,
    });
    expect(size).toBeLessThan(9);
    expect(font.widthOfTextAtSize(text, size)).toBeLessThanOrEqual(14 - 4);
    expect(text).toBe('+11');
  });

  it('sizes an auto-sized box from its height so big number boxes stay big', () => {
    const { size } = fitFieldText('8', font, {
      width: 41,
      height: 26,
      multiline: false,
      maxSize: 0,
    });
    expect(size).toBeGreaterThan(9);
  });

  it('shrinks multiline text until the wrapped lines fit the box height', () => {
    const paragraph = 'word '.repeat(120).trim();
    const { size, text } = fitFieldText(paragraph, font, {
      width: 165,
      height: 370,
      multiline: true,
      maxSize: 9,
    });
    expect(size).toBeLessThanOrEqual(9);
    expect(text).toBe(paragraph);
  });

  it('truncates with an ellipsis when text cannot fit even at the smallest size', () => {
    const { size, text } = fitFieldText('an extremely long single line of text', font, {
      width: 20,
      height: 9,
      multiline: false,
      maxSize: 9,
    });
    expect(size).toBe(5);
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThan('an extremely long single line of text'.length);
  });

  it('truncates overflowing multiline text rather than drawing past the box', () => {
    const paragraph = 'word '.repeat(4000).trim();
    const { text } = fitFieldText(paragraph, font, {
      width: 100,
      height: 40,
      multiline: true,
      maxSize: 9,
    });
    expect(text.endsWith('…')).toBe(true);
    expect(text.length).toBeLessThan(paragraph.length);
  });
});
