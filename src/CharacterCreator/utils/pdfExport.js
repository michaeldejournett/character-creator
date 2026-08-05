// D&D 5e PDF Export Utilities

import { PDFDocument, StandardFonts } from 'pdf-lib';
import { truncateForPDF } from './sampleCharacter.js';
import { summarizeSection, composeFeatureLine, stripMarkdown } from './summarizeFeatures.js';
import { deduplicateFeaturesByName } from './apiDataTransformers.js';
import { getModifier } from './calculations.js';
import { getProficiencyBonus } from './calculations.js';
import { getSpellSlots } from './calculations.js';
import { calculateAttackBonus, calculateDamage } from './weaponHelpers.js';

// Text sizing bounds for form fields. A single global size can't serve both
// the 14pt-wide modifier boxes and the full-page Features area.
const MAX_FIELD_FONT_SIZE = 9;
const MIN_FIELD_FONT_SIZE = 5;
const FIELD_PADDING_X = 2;
const FIELD_PADDING_Y = 2;
const LINE_HEIGHT_RATIO = 1.15;

/** Wrap text to a pixel width the way the PDF viewer will. */
function wrapLines(text, font, size, availableWidth) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && font.widthOfTextAtSize(candidate, size) > availableWidth) {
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

/**
 * Read the font size the template asked for, or 0 when the field is set to
 * auto-size. The template deliberately uses large type in the ability-score
 * and hit-point boxes, so that intent is the ceiling rather than one global
 * size for the whole sheet.
 */
export function readTemplateFontSize(field) {
  try {
    const da = field.acroField.getDefaultAppearance() || '';
    const match = da.match(/\/\S+\s+([\d.]+)\s+Tf/);
    const size = match ? parseFloat(match[1]) : 0;
    return Number.isFinite(size) && size > 0 ? size : 0;
  } catch (e) {
    return 0;
  }
}

/**
 * Find the largest font size at which the text fits inside the field's box,
 * starting from the template's own size. If it will not fit even at the
 * smallest readable size, the text is trimmed — overflowing text is drawn
 * outside the field and is invisible when printed, so a visible ellipsis is
 * the better failure.
 * @returns {{ size: number, text: string }}
 */
export function fitFieldText(text, font, { width, height, multiline, maxSize }) {
  const availableWidth = Math.max(1, width - FIELD_PADDING_X * 2);
  const availableHeight = Math.max(1, height - FIELD_PADDING_Y);

  // Auto-sized single-line boxes take their ceiling from the box height, which
  // is what makes the big "20" in a STRENGTH box stay big.
  const ceiling =
    maxSize > 0
      ? maxSize
      : multiline
        ? MAX_FIELD_FONT_SIZE
        : Math.max(MIN_FIELD_FONT_SIZE, Math.min(28, availableHeight / LINE_HEIGHT_RATIO));

  for (let size = ceiling; size >= MIN_FIELD_FONT_SIZE; size -= 0.5) {
    if (!multiline) {
      if (font.widthOfTextAtSize(text, size) <= availableWidth) return { size, text };
      continue;
    }
    const lines = wrapLines(text, font, size, availableWidth);
    if (lines.length * size * LINE_HEIGHT_RATIO <= availableHeight) return { size, text };
  }

  const size = MIN_FIELD_FONT_SIZE;
  if (!multiline) {
    let truncated = text;
    while (
      truncated.length > 1 &&
      font.widthOfTextAtSize(`${truncated}…`, size) > availableWidth
    ) {
      truncated = truncated.slice(0, -1);
    }
    return { size, text: truncated.length < text.length ? `${truncated}…` : text };
  }

  const maxLines = Math.max(1, Math.floor(availableHeight / (size * LINE_HEIGHT_RATIO)));
  const lines = wrapLines(text, font, size, availableWidth);
  if (lines.length <= maxLines) return { size, text };
  return { size, text: `${lines.slice(0, maxLines).join('\n')}…` };
}

/** How many wrapped lines of `size` fit in a box. */
function lineCapacity(box, size) {
  return Math.floor(Math.max(1, box.height - FIELD_PADDING_Y) / (size * LINE_HEIGHT_RATIO));
}

function isHeading(line) {
  return /^[A-Z][A-Z '&+]*:$/.test(String(line).trim());
}

function trimBlankEdges(units) {
  const out = [...units];
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

/**
 * How many leading units fit in the box when joined and wrapped. Measures the
 * joined block rather than each unit alone, so a comma-run list is packed by
 * how it actually reflows, not by a per-item estimate.
 */
function countUnitsThatFit(units, font, size, box, separator) {
  const width = Math.max(1, box.width - FIELD_PADDING_X * 2);
  const capacity = lineCapacity(box, size);
  let fits = 0;
  for (let i = 1; i <= units.length; i++) {
    if (wrapLines(units.slice(0, i).join(separator), font, size, width).length > capacity) break;
    fits = i;
  }
  // A heading with nothing under it reads as a mistake; let it start the next box.
  while (fits > 0 && separator === '\n' && isHeading(units[fits - 1])) fits--;
  return fits;
}

/**
 * Spread a list of units across a primary box and an optional continuation box,
 * at the largest size where the whole list fits in both.
 *
 * Splitting on a character count instead produces two visible faults: the first
 * box is cut before it is full, and the continuation opens mid-word. Both boxes
 * share one size so a list that spans pages reads as one list.
 *
 * @param {string[]} units - the smallest pieces that may be separated
 * @param {import('pdf-lib').PDFFont} font
 * @param {{width: number, height: number}[]} boxes - primary first
 * @param {{ maxSize?: number, separator?: string }} [options]
 * @returns {{ size: number, texts: string[], dropped: number }}
 */
export function splitUnitsAcrossBoxes(
  units,
  font,
  boxes,
  { maxSize = MAX_FIELD_FONT_SIZE, separator = '\n' } = {}
) {
  const usable = trimBlankEdges((units || []).filter((u) => typeof u === 'string'));
  if (usable.length === 0 || boxes.length === 0) {
    return { size: maxSize, texts: boxes.map(() => ''), dropped: usable.length };
  }

  const distribute = (size) => {
    let remaining = usable;
    const texts = [];
    for (const box of boxes) {
      const fits = countUnitsThatFit(remaining, font, size, box, separator);
      texts.push(trimBlankEdges(remaining.slice(0, fits)).join(separator));
      remaining = remaining.slice(fits);
    }
    return { texts, remaining };
  };

  for (let size = maxSize; size >= MIN_FIELD_FONT_SIZE; size -= 0.5) {
    const { texts, remaining } = distribute(size);
    if (remaining.length === 0) return { size, texts, dropped: 0 };
  }

  // Past the readable floor. Fill both boxes and mark the loss rather than
  // drawing text outside the box, where it is invisible when printed.
  const size = MIN_FIELD_FONT_SIZE;
  const { texts, remaining } = distribute(size);
  if (!texts[0] && usable.length > 0) {
    // A single unit taller than the whole first box: keep the part that fits.
    const width = Math.max(1, boxes[0].width - FIELD_PADDING_X * 2);
    const wrapped = wrapLines(usable[0], font, size, width);
    texts[0] = wrapped.slice(0, lineCapacity(boxes[0], size)).join(' ');
  }
  if (remaining.length > 0) {
    const last = texts.length - 1;
    texts[last] = `${texts[last] || ''}…`.trim();
  }
  return { size, texts, dropped: remaining.length };
}

/**
 * Group the sheet's spell-name slots into one block per spell level, reading
 * the template's own geometry.
 *
 * The field names cannot be trusted for this. On the stock sheet the cantrip
 * block is "Spells 1014, 1016..1022" while "Spells 1015" sits in the 1st-level
 * block, and the levels hold 8/12/13/13/13/9/9/9/7/7 slots rather than a
 * uniform ten. Numbering the slots therefore files spells under the wrong
 * level — a cantrip printed as a 1st-level spell.
 *
 * Blocks are returned in reading order: down each column, columns left to
 * right, so index 0 is cantrips and index 9 is 9th level.
 *
 * @param {{name: string, field: object, x: number, y: number, page: number}[]} slots
 * @param {{ columnTolerance?: number, blockGap?: number }} [options]
 * @returns {Array<Array<object>>}
 */
export function groupSlotsIntoBlocks(slots, { columnTolerance = 20, blockGap = 20 } = {}) {
  if (!Array.isArray(slots) || slots.length === 0) return [];

  // Cluster into columns; widget x values wobble by a point between rows.
  const columns = [];
  for (const slot of [...slots].sort((a, b) => a.page - b.page || a.x - b.x)) {
    const column = columns.find(
      (c) => c.page === slot.page && Math.abs(c.x - slot.x) <= columnTolerance
    );
    if (column) {
      column.slots.push(slot);
    } else {
      columns.push({ page: slot.page, x: slot.x, slots: [slot] });
    }
  }

  const blocks = [];
  for (const column of columns) {
    column.slots.sort((a, b) => b.y - a.y); // top of the page first
    let current = [];
    let previousY = null;
    for (const slot of column.slots) {
      if (previousY !== null && previousY - slot.y > blockGap) {
        blocks.push(current);
        current = [];
      }
      current.push(slot);
      previousY = slot.y;
    }
    if (current.length) blocks.push(current);
  }

  // Reading order across the page: each column top-to-bottom, left to right.
  return blocks.sort((a, b) => a[0].page - b[0].page || a[0].x - b[0].x || b[0].y - a[0].y);
}

/** Position of a field's first widget, or null. */
function widgetPosition(field, pageRefs) {
  try {
    const widget = field?.acroField?.getWidgets()[0];
    if (!widget) return null;
    const { x, y, width, height } = widget.getRectangle();
    const pageRef = typeof widget.P === 'function' ? widget.P() : null;
    const page = pageRef ? pageRefs.findIndex((ref) => ref === pageRef) : 0;
    return { x, y, width, height, page: page === -1 ? 0 : page };
  } catch (e) {
    return null;
  }
}

/**
 * Find the "prepared" checkbox sitting on the same row as a spell slot.
 * Cantrips have no checkbox on the stock sheet, so a miss is normal and the
 * caller simply skips it rather than guessing by field number.
 */
function checkboxForRow(slot, checkboxes) {
  let best = null;
  for (const box of checkboxes) {
    if (box.page !== slot.page) continue;
    const dy = Math.abs(box.y - slot.y);
    const dx = slot.x - box.x;
    if (dy > 6 || dx <= 0 || dx > 40) continue;
    if (!best || dy < best.dy) best = { box, dy };
  }
  return best?.box ?? null;
}

/** The widget box of a field, or null when it has none. */
function fieldBox(field) {
  try {
    const widget = field?.acroField?.getWidgets()[0];
    if (!widget) return null;
    const { width, height } = widget.getRectangle();
    return { width, height };
  } catch (e) {
    return null;
  }
}

/**
 * Fill a primary field and its continuation field with one list, sized as a
 * unit. Fields without a usable box are skipped so a template variant that
 * lacks the continuation still gets everything the primary can hold.
 */
function fillPairedBoxes(candidateFields, units, font, preSizedFields, options = {}) {
  const usable = candidateFields
    .map((field) => ({ field, box: field ? fieldBox(field) : null }))
    .filter((entry) => entry.field && entry.box);
  if (usable.length === 0) return { size: 0, dropped: units.length };

  const { size, texts, dropped } = splitUnitsAcrossBoxes(
    units,
    font,
    usable.map((entry) => entry.box),
    options
  );

  usable.forEach(({ field }, index) => {
    const text = texts[index];
    if (!text) return;
    try {
      field.setText(text);
      try {
        field.setFontSize(size);
      } catch (e) {
        // Some template fields carry no default appearance for setFontSize to
        // edit; give them one so they size with everything else.
        field.acroField.setDefaultAppearance(`/Helv ${size} Tf 0 g`);
      }
      preSizedFields.add(field.getName());
    } catch (e) {
      console.warn(`Could not fill "${field.getName()}": ${e.message}`);
    }
  });

  return { size, dropped };
}

// Core: fill character sheet and return PDF bytes. Pass template bytes for Node/standalone use.
export const fillCharacterSheetAndSave = async (
  character,
  currentAC,
  pdfTemplateBytes,
  getModifierFn = getModifier,
  getProficiencyBonusFn = getProficiencyBonus,
  getSpellSlotsFn = getSpellSlots,
  calculateAttackBonusFn = calculateAttackBonus,
  calculateDamageFn = calculateDamage,
  weaponsData = []
) => {
  const pdfDoc = await PDFDocument.load(pdfTemplateBytes);
  const form = pdfDoc.getForm();

  // Needed up front: the long-text fields below are split by what actually fits
  // their box, which cannot be worked out without measuring the font.
  const appearanceFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Fields the paired-box splitting already sized. The per-field pass at the
  // end must leave these alone or it would re-fit each half on its own and the
  // continuation would end up at a different size from the text it continues.
  const preSizedFields = new Set();

  // Get all form fields
  const fields = form.getFields();

  // Log all field names for debugging
  fields.forEach((field, index) => {});
  const fieldNamesList = fields.map((f) => `"${f.getName()}"`).join(',\n');

  // Create a map of fields by name for quick lookup
  const fieldMap = new Map();
  fields.forEach((field) => {
    fieldMap.set(field.getName(), field);
  });

  // Record what size the template asked for before anything is written, so the
  // fitting pass at the end can shrink from that size rather than override it.
  const templateFontSizes = new Map();
  fields.forEach((field) => {
    templateFontSizes.set(field.getName(), readTemplateFontSize(field));
  });

  // Clear all weapon/spell name fields first
  fields.forEach((field) => {
    const fieldName = field.getName().toLowerCase().trim();
    if (
      (fieldName.includes('wpn') && fieldName.includes('name')) ||
      (fieldName.includes('weapon') && fieldName.includes('name')) ||
      (fieldName.includes('spell') && fieldName.includes('name'))
    ) {
      try {
        field.setText('');
      } catch (e) {
        // Ignore errors
      }
    }
  });

  // Fill CharacterName field
  const characterNameField = fieldMap.get('CharacterName');
  if (characterNameField) {
    characterNameField.setText(character.name || 'Unnamed Character');
  }

  // Fill ClassLevel field (Class + Level, e.g., "Wizard 5")
  const classLevelField = fieldMap.get('ClassLevel');
  if (classLevelField && character.class) {
    const classLevelText = `${character.class} ${character.level}`;
    classLevelField.setText(classLevelText);
  }

  // Fill Background field
  const backgroundField = fieldMap.get('Background');
  if (backgroundField && character.background) {
    backgroundField.setText(character.background);
  }

  // Fill Race field (note: has trailing space)
  const raceField = fieldMap.get('Race ');
  if (raceField && character.race) {
    raceField.setText(character.race);
  }

  // Fill ProfBonus field
  const profBonusField = fieldMap.get('ProfBonus');
  if (profBonusField) {
    const profBonus = getProficiencyBonusFn(character.level);
    const profBonusString = profBonus >= 0 ? `+${profBonus}` : `${profBonus}`;
    profBonusField.setText(profBonusString);
  }

  // Fill ability scores - using exact field names
  const abilityScoreFields = [
    { fieldName: 'STR', value: character.stats.strength },
    { fieldName: 'DEX', value: character.stats.dexterity },
    { fieldName: 'CON', value: character.stats.constitution },
    { fieldName: 'INT', value: character.stats.intelligence },
    { fieldName: 'WIS', value: character.stats.wisdom },
    { fieldName: 'CHA', value: character.stats.charisma },
  ];

  abilityScoreFields.forEach(({ fieldName, value }) => {
    const field = fieldMap.get(fieldName);
    if (field) {
      try {
        field.setText(value.toString());
      } catch (e) {}
    } else {
    }
  });

  // Fill ability score modifiers - using exact field names
  const modifierFields = [
    { fieldName: 'STRmod', value: getModifierFn(character.stats.strength) },
    { fieldName: 'DEXmod ', value: getModifierFn(character.stats.dexterity) },
    { fieldName: 'CONmod', value: getModifierFn(character.stats.constitution) },
    { fieldName: 'INTmod', value: getModifierFn(character.stats.intelligence) },
    { fieldName: 'WISmod', value: getModifierFn(character.stats.wisdom) },
    { fieldName: 'CHamod', value: getModifierFn(character.stats.charisma) },
  ];

  modifierFields.forEach(({ fieldName, value }) => {
    const field = fieldMap.get(fieldName);
    if (field) {
      try {
        // Format modifier with + or - sign
        const modifierString = value >= 0 ? `+${value}` : `${value}`;
        field.setText(modifierString);
      } catch (e) {}
    } else {
    }
  });

  // Fill saving throw modifiers - using exact field names
  const proficiencyBonus = getProficiencyBonusFn(character.level);
  const savingThrowFields = [
    {
      fieldName: 'ST Strength',
      abilityMod: getModifierFn(character.stats.strength),
      proficient: character.savingThrowProficiencies.Strength,
    },
    {
      fieldName: 'ST Dexterity',
      abilityMod: getModifierFn(character.stats.dexterity),
      proficient: character.savingThrowProficiencies.Dexterity,
    },
    {
      fieldName: 'ST Constitution',
      abilityMod: getModifierFn(character.stats.constitution),
      proficient: character.savingThrowProficiencies.Constitution,
    },
    {
      fieldName: 'ST Intelligence',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.savingThrowProficiencies.Intelligence,
    },
    {
      fieldName: 'ST Wisdom',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.savingThrowProficiencies.Wisdom,
    },
    {
      fieldName: 'ST Charisma',
      abilityMod: getModifierFn(character.stats.charisma),
      proficient: character.savingThrowProficiencies.Charisma,
    },
  ];

  savingThrowFields.forEach(({ fieldName, abilityMod, proficient }) => {
    const field = fieldMap.get(fieldName);
    if (field) {
      try {
        const totalMod = abilityMod + (proficient ? proficiencyBonus : 0);
        const modifierString = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
        field.setText(modifierString);
      } catch (e) {}
    } else {
    }
  });

  // Fill skill modifiers - using exact field names
  const skillFields = [
    // Strength skills
    {
      fieldName: 'Athletics',
      abilityMod: getModifierFn(character.stats.strength),
      proficient: character.skillProficiencies.Athletics,
    },

    // Dexterity skills
    {
      fieldName: 'Acrobatics',
      abilityMod: getModifierFn(character.stats.dexterity),
      proficient: character.skillProficiencies.Acrobatics,
    },
    {
      fieldName: 'SleightofHand',
      abilityMod: getModifierFn(character.stats.dexterity),
      proficient: character.skillProficiencies.SleightofHand,
    },
    {
      fieldName: 'Stealth ',
      abilityMod: getModifierFn(character.stats.dexterity),
      proficient: character.skillProficiencies.Stealth,
    },

    // Intelligence skills
    {
      fieldName: 'Arcana',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.skillProficiencies.Arcana,
    },
    {
      fieldName: 'History ',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.skillProficiencies.History,
    },
    {
      fieldName: 'Investigation ',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.skillProficiencies.Investigation,
    },
    {
      fieldName: 'Nature',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.skillProficiencies.Nature,
    },
    {
      fieldName: 'Religion',
      abilityMod: getModifierFn(character.stats.intelligence),
      proficient: character.skillProficiencies.Religion,
    },

    // Wisdom skills
    {
      fieldName: 'Animal',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.skillProficiencies.Animal,
    },
    {
      fieldName: 'Insight',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.skillProficiencies.Insight,
    },
    {
      fieldName: 'Medicine',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.skillProficiencies.Medicine,
    },
    {
      fieldName: 'Perception ',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.skillProficiencies.Perception,
    },
    {
      fieldName: 'Survival',
      abilityMod: getModifierFn(character.stats.wisdom),
      proficient: character.skillProficiencies.Survival,
    },

    // Charisma skills
    {
      fieldName: 'Deception ',
      abilityMod: getModifierFn(character.stats.charisma),
      proficient: character.skillProficiencies.Deception,
    },
    {
      fieldName: 'Intimidation',
      abilityMod: getModifierFn(character.stats.charisma),
      proficient: character.skillProficiencies.Intimidation,
    },
    {
      fieldName: 'Performance',
      abilityMod: getModifierFn(character.stats.charisma),
      proficient: character.skillProficiencies.Performance,
    },
    {
      fieldName: 'Persuasion',
      abilityMod: getModifierFn(character.stats.charisma),
      proficient: character.skillProficiencies.Persuasion,
    },
  ];

  skillFields.forEach(({ fieldName, abilityMod, proficient }) => {
    const field = fieldMap.get(fieldName);
    if (field) {
      try {
        const totalMod = abilityMod + (proficient ? proficiencyBonus : 0);
        const modifierString = totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
        field.setText(modifierString);
      } catch (e) {}
    } else {
    }
  });

  // Fill spell slots for spellcasting classes - using exact field names
  // Field names: "SlotsTotal 19" through "SlotsTotal 27" (levels 1-9)
  const spellSlots = getSpellSlotsFn(character.class, character.level);
  if (spellSlots) {
    // Map spell level to field number: 1st level = 19, 2nd = 20, etc.
    const spellSlotFieldMap = {
      1: 'SlotsTotal 19',
      2: 'SlotsTotal 20',
      3: 'SlotsTotal 21',
      4: 'SlotsTotal 22',
      5: 'SlotsTotal 23',
      6: 'SlotsTotal 24',
      7: 'SlotsTotal 25',
      8: 'SlotsTotal 26',
      9: 'SlotsTotal 27',
    };

    // Warlock uses Pact Magic - all slots are at the same level based on Warlock level
    if (character.class === 'Warlock') {
      // Warlock spell slot level progression: 1-4 = 1st, 5-8 = 2nd, 9-12 = 3rd, 13-16 = 4th, 17-20 = 5th
      const warlockSlotLevel = Math.min(Math.floor((character.level - 1) / 4) + 1, 5);
      const slotCount = spellSlots[0] || 0;

      if (warlockSlotLevel >= 1 && warlockSlotLevel <= 5 && slotCount > 0) {
        const fieldName = spellSlotFieldMap[warlockSlotLevel];
        const field = fieldMap.get(fieldName);
        if (field) {
          try {
            field.setText(slotCount.toString());
          } catch (e) {}
        } else {
        }
      }
    } else {
      // Regular spellcasters - fill each spell level
      spellSlots.forEach((slots, index) => {
        const spellLevel = index + 1;
        if (spellLevel <= 9 && slots > 0) {
          const fieldName = spellSlotFieldMap[spellLevel];
          const field = fieldMap.get(fieldName);
          if (field) {
            try {
              field.setText(slots.toString());
            } catch (e) {}
          } else {
          }
        }
      });
    }
  } else if (
    character.class &&
    !['Fighter', 'Barbarian', 'Rogue', 'Monk'].includes(character.class)
  ) {
  }

  // Fill Equipment field; overflow goes to Treasure
  const equipmentField = fieldMap.get('Equipment');
  const treasureField = fieldMap.get('Treasure');
  if (equipmentField) {
    // Kept as a comma run, which reflows into the box far more tightly than one
    // item per line, but split between items so a long pack list never runs on
    // to the Treasure box mid-name.
    let equipmentLines = [];
    if (Array.isArray(character.equipment) && character.equipment.length > 0) {
      equipmentLines = character.equipment.map((item) =>
        item.quantity > 1 ? `${item.name} (x${item.quantity})` : item.name
      );
    } else if (typeof character.equipment === 'string' && character.equipment.trim()) {
      equipmentLines = character.equipment.split(/\r?\n|,\s*/).filter((s) => s.trim());
    }

    if (equipmentLines.length > 0) {
      fillPairedBoxes(
        [equipmentField, treasureField],
        equipmentLines,
        appearanceFont,
        preSizedFields,
        { separator: ', ' }
      );
    }
  }

  // Fill Combat Stats
  const acField = fieldMap.get('AC');
  if (acField && currentAC !== undefined && currentAC !== null) {
    acField.setText(currentAC.toString());
  }

  const hpMaxField = fieldMap.get('HPMax');
  if (hpMaxField && character.hp.max > 0) {
    hpMaxField.setText(character.hp.max.toString());
  }

  const hpCurrentField = fieldMap.get('HPCurrent');
  if (hpCurrentField) {
    hpCurrentField.setText(character.hp.current.toString());
  }

  const hpTempField = fieldMap.get('HPTemp');
  if (hpTempField && character.hp.temp > 0) {
    hpTempField.setText(character.hp.temp.toString());
  }

  const speedField = fieldMap.get('Speed');
  if (speedField) {
    speedField.setText(character.speed.toString());
  }

  // Fill Weapons
  const weaponFields = [
    { name: 'Wpn Name', atkBonus: 'Wpn1 AtkBonus', damage: 'Wpn1 Damage' },
    { name: 'Wpn Name 2', atkBonus: 'Wpn2 AtkBonus ', damage: 'Wpn2 Damage ' },
    { name: 'Wpn Name 3', atkBonus: 'Wpn3 AtkBonus  ', damage: 'Wpn3 Damage ' },
  ];

  weaponFields.forEach((fields, index) => {
    if (character.weapons[index] && character.weapons[index].name) {
      const weapon = character.weapons[index];

      // Use the weapon directly - it should already have all necessary properties
      // weaponsData parameter is optional and may be empty (API-loaded weapons don't use this)
      const weaponData =
        weaponsData && weapon.weaponId && weapon.weaponId !== 'custom'
          ? weaponsData.find((w) => w.id === weapon.weaponId)
          : null;
      const effectiveWeapon = weaponData || weapon;

      // Calculate attack bonus and damage
      const attackBonus = calculateAttackBonusFn(effectiveWeapon, character);
      const damage = calculateDamageFn(effectiveWeapon, character);
      const weaponName = weapon.name || effectiveWeapon.name || '';

      const nameField = fieldMap.get(fields.name);
      if (nameField && weaponName) {
        nameField.setText(weaponName);
      }

      const atkField = fieldMap.get(fields.atkBonus);
      if (atkField) {
        const atkBonusString = attackBonus >= 0 ? `+${attackBonus}` : `${attackBonus}`;
        atkField.setText(atkBonusString);
      }

      const dmgField = fieldMap.get(fields.damage);
      if (dmgField && damage) {
        dmgField.setText(damage);
      }
    }
  });

  // Fill Currency
  const currencyFields = {
    CP: character.currency.cp,
    SP: character.currency.sp,
    EP: character.currency.ep,
    GP: character.currency.gp,
    PP: character.currency.pp,
  };

  Object.entries(currencyFields).forEach(([fieldName, value]) => {
    const field = fieldMap.get(fieldName);
    if (field && value > 0) {
      field.setText(value.toString());
    }
  });

  // Fill Personality
  const personalityTraitsField = fieldMap.get('PersonalityTraits ');
  if (personalityTraitsField && character.personalityTraits) {
    personalityTraitsField.setText(truncateForPDF(character.personalityTraits, 300));
  }

  const idealsField = fieldMap.get('Ideals');
  if (idealsField && character.ideals) {
    idealsField.setText(truncateForPDF(character.ideals, 300));
  }

  const bondsField = fieldMap.get('Bonds');
  if (bondsField && character.bonds) {
    bondsField.setText(truncateForPDF(character.bonds, 300));
  }

  const flawsField = fieldMap.get('Flaws');
  if (flawsField && character.flaws) {
    flawsField.setText(truncateForPDF(character.flaws, 300));
  }

  // Fill Alignment field
  const alignmentField = fieldMap.get('Alignment');
  if (alignmentField && character.alignment) {
    alignmentField.setText(character.alignment);
  }

  // Fill Physical Description
  const ageField = fieldMap.get('Age');
  if (ageField && character.age) {
    ageField.setText(character.age.toString());
  }

  const heightField = fieldMap.get('Height');
  if (heightField && character.height) {
    heightField.setText(character.height);
  }

  const weightField = fieldMap.get('Weight');
  if (weightField && character.weight) {
    weightField.setText(character.weight);
  }

  const eyesField = fieldMap.get('Eyes');
  if (eyesField && character.eyes) {
    eyesField.setText(character.eyes);
  }

  const skinField = fieldMap.get('Skin');
  if (skinField && character.skin) {
    skinField.setText(character.skin);
  }

  const hairField = fieldMap.get('Hair');
  if (hairField && character.hair) {
    hairField.setText(character.hair);
  }

  // Fill Spells fields - individual spell name fields on the back of the PDF
  // Field pattern: "Spells 1014" through "Spells 101013" (and potentially more)
  // These are individual spell slots that can be filled with spell names
  if (Array.isArray(character.spells) && character.spells.length > 0) {
    // Include ALL known spells - prepared status will be indicated by checkboxes
    // Sort spells by level, then by name
    const sortedSpells = [...character.spells].sort((a, b) => {
      if ((a.level || 0) !== (b.level || 0)) {
        return (a.level || 0) - (b.level || 0);
      }
      return (a.name || '').localeCompare(b.name || '');
    });

    // Group spells by level first
    const spellsByLevel = {};
    sortedSpells.forEach((spell) => {
      const level = spell.level || 0;
      if (!spellsByLevel[level]) {
        spellsByLevel[level] = [];
      }
      spellsByLevel[level].push(spell);
    });

    // Locate the spell slots and prepared checkboxes by where they sit on the
    // page. Their names are not in visual order, so grouping them by number
    // files spells under the wrong level.
    const pageRefs = pdfDoc.getPages().map((page) => page.ref);
    const spellSlots = [];
    const preparedCheckboxes = [];
    for (const [fieldName, field] of fieldMap.entries()) {
      const isSlot = fieldName.startsWith('Spells 10') && fieldName.length >= 11;
      // By type, not by name: the sheet's prepared boxes are named across three
      // unrelated runs ("Check Box 251", "Check Box 30xx", "Check Box 31xx"),
      // so any name pattern silently drops rows. Pairing is by position below,
      // which also keeps checkboxes from other pages out of it.
      const isCheckbox = !isSlot && typeof field.check === 'function';
      if (!isSlot && !isCheckbox) continue;
      const position = widgetPosition(field, pageRefs);
      if (!position) continue;
      (isSlot ? spellSlots : preparedCheckboxes).push({ name: fieldName, field, ...position });
    }

    const levelBlocks = groupSlotsIntoBlocks(spellSlots);
    const levelName = (level) =>
      level === 0
        ? 'Cantrips'
        : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'}`;

    for (let level = 0; level <= 9; level++) {
      const levelSpells = spellsByLevel[level] || [];
      const slots = levelBlocks[level] || [];
      if (levelSpells.length === 0) continue;

      for (let i = 0; i < Math.min(levelSpells.length, slots.length); i++) {
        const slot = slots[i];
        const spell = levelSpells[i];
        if (!spell?.name) continue;

        try {
          slot.field.setText(spell.name);
        } catch (e) {
          console.warn(`⚠️  Could not fill spell field ${slot.name}: ${e.message}`);
          continue;
        }

        // Cantrips are always available and have no checkbox on the sheet.
        if (!(spell.prepared || spell.alwaysPrepared)) continue;
        const checkbox = checkboxForRow(slot, preparedCheckboxes);
        if (!checkbox) continue;
        try {
          if (typeof checkbox.field.check === 'function') {
            checkbox.field.check();
          } else if (typeof checkbox.field.setValue === 'function') {
            checkbox.field.setValue('Yes');
          }
        } catch (e) {
          console.debug(`Could not check prepared box for spell ${spell.name}: ${e.message}`);
        }
      }

      if (levelSpells.length > slots.length) {
        console.warn(
          `⚠️  ${levelName(level)}: ${slots.length} slots on the sheet but ${levelSpells.length} spells`
        );
      }
    }

    if (sortedSpells.length > spellSlots.length) {
      console.warn(
        `⚠️  Only ${spellSlots.length} spell slots available, but ${sortedSpells.length} spells to fill`
      );
    }

    // Also try to fill a single "Spells" text field if it exists (legacy/backup)
    const spellsField = fieldMap.get('Spells');
    if (spellsField) {
      // Group spells by level for text display (reuse the existing grouping)
      const spellsByLevelText = {};
      sortedSpells.forEach((spell) => {
        const level = spell.level || 0;
        const levelLabel =
          level === 0
            ? 'Cantrips'
            : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'} Level`;
        if (!spellsByLevelText[levelLabel]) {
          spellsByLevelText[levelLabel] = [];
        }
        spellsByLevelText[levelLabel].push(spell.name);
      });

      const spellsText = Object.entries(spellsByLevelText)
        .sort(([a], [b]) => {
          const aLevel = a === 'Cantrips' ? 0 : parseInt(a.match(/\d+/)?.[0] || '0');
          const bLevel = b === 'Cantrips' ? 0 : parseInt(b.match(/\d+/)?.[0] || '0');
          return aLevel - bLevel;
        })
        .map(([level, spellNames]) => `${level}: ${spellNames.join(', ')}`)
        .join('\n');

      try {
        spellsField.setText(truncateForPDF(spellsText, 1500));
      } catch (e) {
        console.warn(`⚠️  Could not fill "Spells" text field: ${e.message}`);
      }
    }
  } else if (typeof character.spells === 'string' && character.spells.trim()) {
    // Legacy string format support - try both individual fields and text field
    const spellsField = fieldMap.get('Spells');
    if (spellsField) {
      try {
        spellsField.setText(character.spells);
      } catch (e) {
        console.warn(`⚠️  Could not fill "Spells" field: ${e.message}`);
      }
    }
  } else {
  }

  // Fill Features and Traits field - summarize all traits/features for PDF (fits limited space)
  const featuresTraitsParts = [];

  const summarizeForPdf = (items, key = 'description') => {
    if (!Array.isArray(items) || items.length === 0) return [];
    return summarizeSection(items, key, { useExtractiveOnly: false, maxDescChars: 10000 });
  };

  let summarizedRaceTraits = [];
  let summarizedClassFeatures = [];
  let summarizedSubclassFeatures = [];
  let summarizedFeats = [];

  const dedup = (arr) => deduplicateFeaturesByName(Array.isArray(arr) ? arr : []);
  try {
    [summarizedRaceTraits, summarizedClassFeatures, summarizedSubclassFeatures, summarizedFeats] =
      await Promise.all([
        summarizeForPdf(dedup(character.raceTraits)),
        summarizeForPdf(dedup(character.classFeatures)),
        summarizeForPdf(dedup(character.subclassFeatures)),
        summarizeForPdf(dedup(character.feats)),
      ]);
  } catch (err) {
    console.warn('Summarization for PDF failed, using full text:', err);
    summarizedRaceTraits = dedup(character.raceTraits);
    summarizedClassFeatures = dedup(character.classFeatures);
    summarizedSubclassFeatures = dedup(character.subclassFeatures);
    summarizedFeats = dedup(character.feats);
  }

  const pushFeatureGroup = (heading, items, { includeLevel = false } = {}) => {
    if (!items || items.length === 0) return;
    const lines = items.map((item) => composeFeatureLine(item, { includeLevel })).filter(Boolean);
    if (lines.length === 0) return;
    featuresTraitsParts.push(heading);
    featuresTraitsParts.push(...lines);
    featuresTraitsParts.push('');
  };

  pushFeatureGroup('RACE TRAITS:', summarizedRaceTraits);
  pushFeatureGroup('CLASS FEATURES:', summarizedClassFeatures, { includeLevel: true });
  pushFeatureGroup('SUBCLASS FEATURES:', summarizedSubclassFeatures, { includeLevel: true });
  pushFeatureGroup('FEATS:', summarizedFeats);

  if (character.featuresAndTraits && character.featuresAndTraits.trim()) {
    featuresTraitsParts.push('CUSTOM FEATURES & TRAITS:');
    const customSummary = (
      await summarizeForPdf([{ description: character.featuresAndTraits }])
    )[0];
    const customText = customSummary?.description ?? character.featuresAndTraits;
    featuresTraitsParts.push(stripMarkdown(customText));
  }

  // Try common field names for features/traits
  const featuresFieldNames = [
    'Features',
    'FeaturesTraits',
    'Features and Traits',
    'Traits',
    'Features & Traits',
  ];
  let featuresField = null;
  let foundFieldName = null;

  for (const fieldName of featuresFieldNames) {
    featuresField = fieldMap.get(fieldName);
    if (featuresField) {
      foundFieldName = fieldName;
      break;
    }
  }

  // If no specific field found, try searching for fields containing "feature" or "trait"
  if (!featuresField) {
    const candidateFields = [];
    for (const [fieldName, field] of fieldMap.entries()) {
      const lowerName = fieldName.toLowerCase();
      if (
        (lowerName.includes('feature') || lowerName.includes('trait')) &&
        !lowerName.includes('personality')
      ) {
        candidateFields.push(fieldName);
        if (!featuresField) {
          featuresField = field;
          foundFieldName = fieldName;
        }
      }
    }
    if (candidateFields.length > 0) {
    }
  } else {
  }

  const featTraitsField = fieldMap.get('Feat+Traits');
  if (featuresField && featuresTraitsParts.length > 0) {
    const { dropped } = fillPairedBoxes(
      [featuresField, featTraitsField],
      featuresTraitsParts,
      appearanceFont,
      preSizedFields
    );
    if (dropped > 0) {
      console.warn(
        `⚠️  ${dropped} feature line(s) did not fit the sheet even at the smallest readable size`
      );
    }
  } else if (featuresTraitsParts.length > 0) {
    console.warn(
      `⚠️  Features/Traits field not found in PDF. Tried: ${featuresFieldNames.join(', ')}`
    );
    console.warn(`📋 Available fields containing 'feature' or 'trait':`);
    for (const [fieldName] of fieldMap.entries()) {
      const lowerName = fieldName.toLowerCase();
      if (lowerName.includes('feature') || lowerName.includes('trait')) {
        console.warn(`   - "${fieldName}"`);
      }
    }
  } else {
  }

  // Size every filled field to its own box. Done in one pass at the end so it
  // covers every field above, whichever branch happened to fill it.
  for (const field of fields) {
    if (typeof field.getText !== 'function' || typeof field.setFontSize !== 'function') continue;
    if (preSizedFields.has(field.getName())) continue;

    let text;
    try {
      text = field.getText();
    } catch (e) {
      continue;
    }
    if (!text || !text.trim()) continue;

    const widget = field.acroField.getWidgets()[0];
    if (!widget) continue;

    try {
      const { width, height } = widget.getRectangle();
      const multiline = typeof field.isMultiline === 'function' && field.isMultiline();
      const fitted = fitFieldText(text, appearanceFont, {
        width,
        height,
        multiline,
        maxSize: templateFontSizes.get(field.getName()) || 0,
      });
      if (fitted.text !== text) field.setText(fitted.text);
      try {
        field.setFontSize(fitted.size);
      } catch (e) {
        // Some template fields carry no default appearance for setFontSize to
        // edit; give them one so they size with everything else instead of
        // falling back to pdf-lib's auto-fit, which reads far too large here.
        field.acroField.setDefaultAppearance(`/Helv ${fitted.size} Tf 0 g`);
      }
    } catch (e) {
      // Field without a usable widget rectangle
    }
  }

  try {
    form.updateFieldAppearances(appearanceFont);
  } catch (e) {
    // Fall back to pdf-lib's own appearance pass during save
  }

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
};

// Browser: fetch template and trigger download
export const generatePDF = async (
  character,
  currentAC,
  getModifierFn = getModifier,
  getProficiencyBonusFn = getProficiencyBonus,
  getSpellSlotsFn = getSpellSlots,
  calculateAttackBonusFn = calculateAttackBonus,
  calculateDamageFn = calculateDamage,
  weaponsData = []
) => {
  try {
    const templateUrl = `${import.meta.env.BASE_URL}docs/5E_CharacterSheet_Fillable.pdf`;
    const existingPdfBytes = await fetch(templateUrl).then((res) => {
      // Without this, an error page's HTML would reach pdf-lib as "PDF bytes"
      if (!res.ok) {
        throw new Error(`could not load the sheet template (${res.status} ${res.statusText})`);
      }
      return res.arrayBuffer();
    });
    const pdfBytes = await fillCharacterSheetAndSave(
      character,
      currentAC,
      existingPdfBytes,
      getModifierFn,
      getProficiencyBonusFn,
      getSpellSlotsFn,
      calculateAttackBonusFn,
      calculateDamageFn,
      weaponsData
    );
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${character.name || 'character'}_sheet.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Error generating PDF:', error);
    alert(`Error generating PDF: ${error.message}`);
  }
};
