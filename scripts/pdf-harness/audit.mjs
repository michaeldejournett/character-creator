/**
 * Independent measurement of a produced sheet.
 *
 * This deliberately does NOT reuse pdfExport's wrapping code. The point is to
 * check the fitter's output with a separate implementation, so a bug in the
 * fitter cannot hide itself by also being present in the check.
 */

import { PDFDocument, StandardFonts } from 'pdf-lib';

// Below this, text on a printed sheet stops being readable.
const READABLE_FLOOR = 5;

/** Wrap to a width the way a PDF viewer lays out a multiline field. */
function wrap(text, font, size, width) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && font.widthOfTextAtSize(candidate, size) > width) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }
  return lines;
}

function readDefaultAppearanceSize(field) {
  try {
    const da = field.acroField.getDefaultAppearance() || '';
    const match = da.match(/\/\S+\s+([\d.]+)\s+Tf/);
    return match ? parseFloat(match[1]) : null;
  } catch {
    return null;
  }
}

/**
 * Inspect every filled text field of a produced PDF.
 * @param {Uint8Array} pdfBytes
 * @returns {Promise<{fields: Array, problems: Array}>}
 */
export async function auditPdf(pdfBytes) {
  const doc = await PDFDocument.load(pdfBytes);
  const form = doc.getForm();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const fields = [];
  const problems = [];

  for (const field of form.getFields()) {
    if (typeof field.getText !== 'function') continue;

    let text;
    try {
      text = field.getText();
    } catch {
      continue;
    }
    if (!text || !text.trim()) continue;

    const widget = field.acroField.getWidgets()[0];
    if (!widget) continue;

    let rect;
    try {
      rect = widget.getRectangle();
    } catch {
      continue;
    }

    const name = field.getName();
    const size = readDefaultAppearanceSize(field);
    const multiline = typeof field.isMultiline === 'function' && field.isMultiline();
    // Mirror the padding pdfExport reserves so the two agree on the usable box.
    const availableWidth = Math.max(1, rect.width - 4);
    const availableHeight = Math.max(1, rect.height - 2);

    const record = {
      name,
      text,
      size,
      multiline,
      box: { width: round(rect.width), height: round(rect.height) },
      truncated: text.endsWith('…') || text.endsWith('...'),
    };

    if (size === null) {
      record.status = 'no-appearance';
      problems.push({
        name,
        kind: 'no-appearance',
        detail: 'field has no /Tf font size; the viewer picks its own',
      });
    } else if (size === 0) {
      record.status = 'auto-size';
      problems.push({
        name,
        kind: 'auto-size',
        detail: 'left on auto-size, so the viewer decides — not the fitter',
      });
    } else {
      const lines = multiline ? wrap(text, font, size, availableWidth) : [text];
      const neededHeight = lines.length * size * 1.15;
      const widestLine = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, size)));

      record.lines = lines.length;
      record.neededHeight = round(neededHeight);
      record.widest = round(widestLine);

      const overWidth = widestLine - availableWidth;
      const overHeight = neededHeight - availableHeight;

      if (!multiline && overWidth > 0.5) {
        record.status = 'overflow-width';
        problems.push({
          name,
          kind: 'overflow-width',
          detail: `needs ${round(widestLine)}pt in a ${round(availableWidth)}pt box at ${size}pt`,
        });
      } else if (multiline && overHeight > 0.5) {
        const fitLines = Math.floor(availableHeight / (size * 1.15));
        record.status = 'overflow-height';
        problems.push({
          name,
          kind: 'overflow-height',
          detail: `${lines.length} lines at ${size}pt but only ${fitLines} fit`,
        });
      } else if (multiline && overWidth > 0.5) {
        record.status = 'overflow-width';
        problems.push({
          name,
          kind: 'overflow-width',
          detail: `a wrapped line still runs ${round(overWidth)}pt past the box`,
        });
      } else if (size < READABLE_FLOOR) {
        record.status = 'too-small';
        problems.push({ name, kind: 'too-small', detail: `${size}pt is below the readable floor` });
      } else {
        record.status = 'ok';
      }
    }

    if (record.truncated) {
      problems.push({
        name,
        kind: 'truncated',
        detail: `content was cut: …${text.slice(-60).replace(/\n/g, ' ⏎ ')}`,
      });
    }

    fields.push(record);
  }

  return { fields, problems };
}

function round(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Check that every spell printed on the sheet sits in the block for its own
 * level. Grouped here from scratch rather than by calling the exporter's own
 * grouping, so a mistake in that grouping cannot pass its own check.
 *
 * @param {Uint8Array} pdfBytes
 * @param {{name: string, level: number}[]} expectedSpells
 */
export async function auditSpellPlacement(pdfBytes, expectedSpells) {
  if (!expectedSpells?.length) return { problems: [], blocks: [] };

  const doc = await PDFDocument.load(pdfBytes);
  const pageRefs = doc.getPages().map((p) => p.ref);
  const levelOf = new Map(expectedSpells.map((s) => [s.name, s.level ?? 0]));
  const preparedNames = new Set(
    expectedSpells.filter((s) => s.prepared || s.alwaysPrepared).map((s) => s.name)
  );

  const slots = [];
  const checkboxes = [];
  for (const field of doc.getForm().getFields()) {
    const name = field.getName();
    const widget = field.acroField.getWidgets()[0];
    if (!widget) continue;
    const r = widget.getRectangle();
    const ref = typeof widget.P === 'function' ? widget.P() : null;
    const page = ref ? pageRefs.indexOf(ref) : 0;

    if (typeof field.isChecked === 'function') {
      let checked = false;
      try {
        checked = field.isChecked();
      } catch {
        continue;
      }
      checkboxes.push({ x: r.x, y: r.y, page, checked });
      continue;
    }
    if (!name.startsWith('Spells 10')) continue;
    let text = '';
    try {
      text = field.getText() || '';
    } catch {
      continue;
    }
    slots.push({ text: text.trim(), x: r.x, y: r.y, page });
  }

  // Columns left to right, blocks down each column, split on the vertical gap
  // between one level's box and the next.
  const columns = new Map();
  for (const s of slots) {
    const key = `${s.page}:${Math.round(s.x / 25)}`;
    if (!columns.has(key)) columns.set(key, []);
    columns.get(key).push(s);
  }
  const blocks = [];
  for (const list of columns.values()) {
    list.sort((a, b) => b.y - a.y);
    let block = [];
    let prevY = null;
    for (const s of list) {
      if (prevY !== null && prevY - s.y > 20) {
        blocks.push(block);
        block = [];
      }
      block.push(s);
      prevY = s.y;
    }
    if (block.length) blocks.push(block);
  }
  blocks.sort((a, b) => a[0].page - b[0].page || a[0].x - b[0].x || b[0].y - a[0].y);

  const problems = [];
  const summary = blocks.map((block, index) => {
    const filled = block.filter((s) => s.text);
    for (const slot of filled) {
      const actual = levelOf.get(slot.text);
      if (actual === undefined) {
        problems.push({
          kind: 'unknown-spell',
          detail: `"${slot.text}" is on the sheet but not in the character`,
        });
      } else if (actual !== index) {
        problems.push({
          kind: 'wrong-level-block',
          detail: `"${slot.text}" is level ${actual} but printed in the level ${index} box`,
        });
      }

      // Cantrips are always available and have no box on the sheet, so only a
      // row that actually has one can be wrong.
      const box = checkboxes.find(
        (c) =>
          c.page === slot.page &&
          Math.abs(c.y - slot.y) < 6 &&
          slot.x - c.x > 0 &&
          slot.x - c.x < 40
      );
      if (!box || index === 0) continue;
      const shouldBeChecked = preparedNames.has(slot.text);
      if (box.checked !== shouldBeChecked) {
        problems.push({
          kind: 'wrong-prepared-state',
          detail: `"${slot.text}" is ${shouldBeChecked ? 'prepared' : 'not prepared'} but its box is ${box.checked ? 'ticked' : 'clear'}`,
        });
      }
    }
    return { level: index, slots: block.length, filled: filled.length };
  });

  const printed = new Set(blocks.flatMap((b) => b.filter((s) => s.text).map((s) => s.text)));
  for (const spell of expectedSpells) {
    if (!printed.has(spell.name)) {
      problems.push({ kind: 'spell-missing', detail: `"${spell.name}" never reached the sheet` });
    }
  }

  return { problems, blocks: summary };
}
