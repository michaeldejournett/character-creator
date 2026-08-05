// D&D 5e PDF Export Utilities

import { PDFDocument } from 'pdf-lib';
import { truncateForPDF, splitForOverflow } from './sampleCharacter.js';
import { summarizeSection } from './summarizeFeatures.js';
import { deduplicateFeaturesByName } from './apiDataTransformers.js';
import { getModifier } from './calculations.js';
import { getProficiencyBonus } from './calculations.js';
import { getSpellSlots } from './calculations.js';
import { calculateAttackBonus, calculateDamage } from './weaponHelpers.js';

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

  // Set fixed font size on all text fields so text doesn't auto-shrink
  const FIXED_FONT_SIZE = 9;
  fields.forEach((field) => {
    if (typeof field.setFontSize === 'function') {
      try {
        field.setFontSize(FIXED_FONT_SIZE);
      } catch (e) {
        // Template field may lack default appearance - skip
      }
    }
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
    if (Array.isArray(character.equipment) && character.equipment.length > 0) {
      const equipmentList = character.equipment
        .map((item) => {
          if (item.quantity > 1) {
            return `${item.name} (x${item.quantity})`;
          }
          return item.name;
        })
        .join(', ');
      const { primary, overflow } = splitForOverflow(equipmentList, 500);
      equipmentField.setText(primary);
      if (overflow && treasureField) {
        treasureField.setText(overflow);
      } else {
      }
    } else if (typeof character.equipment === 'string' && character.equipment.trim()) {
      const { primary, overflow } = splitForOverflow(character.equipment, 500);
      equipmentField.setText(primary);
      if (overflow && treasureField) {
        treasureField.setText(overflow);
      }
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

    // Find all spell name fields (pattern: "Spells 10XX")
    const allSpellFields = [];
    for (const [fieldName, field] of fieldMap.entries()) {
      if (fieldName.startsWith('Spells 10') && fieldName.length >= 11) {
        const fieldNum = parseInt(fieldName.replace('Spells 10', ''));
        if (!isNaN(fieldNum)) {
          allSpellFields.push({ name: fieldName, field, num: fieldNum });
        }
      }
    }

    // Sort spell fields by their number
    allSpellFields.sort((a, b) => a.num - b.num);

    // Checkboxes for prepared spells: Check Box 3010-3019 = cantrips, 3020-3029 = 1st, etc.
    // Spell field nums (14-23, 24-33...) are offset by +4 from checkbox nums (10-19, 20-29...)
    const allCheckboxFields = [];
    for (const [fieldName, field] of fieldMap.entries()) {
      if (fieldName.startsWith('Check Box 30') && fieldName.length >= 13) {
        const fieldNum = parseInt(fieldName.replace('Check Box 30', ''));
        if (!isNaN(fieldNum) && fieldNum >= 10) {
          allCheckboxFields.push({ name: fieldName, field, num: fieldNum });
        }
      }
    }
    allCheckboxFields.sort((a, b) => a.num - b.num);

    // Map spell fields by level - "Spells 1014"-1023 = cantrips, 1024-1033 = 1st, etc.
    const spellsPerLevel = 10;
    const cantripStartFieldNum = 14;
    const checkboxOffsetFromSpell = 4; // checkbox num 10 aligns with spell num 14

    let filledCount = 0;

    // Fill spells level by level (0=cantrips, then 1-9)
    for (let level = 0; level <= 9; level++) {
      const levelSpells = spellsByLevel[level] || [];
      if (levelSpells.length === 0) continue;

      // Cantrips at 14-23, 1st at 24-33, 2nd at 34-43, etc.
      const levelStartFieldNum = cantripStartFieldNum + level * spellsPerLevel;
      const levelEndFieldNum = levelStartFieldNum + spellsPerLevel - 1;
      const checkboxStartNum = levelStartFieldNum - checkboxOffsetFromSpell;
      const checkboxEndNum = levelEndFieldNum - checkboxOffsetFromSpell;

      const levelSpellFields = allSpellFields.filter(
        (f) => f.num >= levelStartFieldNum && f.num <= levelEndFieldNum
      );
      const levelCheckboxFields = allCheckboxFields.filter(
        (f) => f.num >= checkboxStartNum && f.num <= checkboxEndNum
      );

      // Fill spells for this level
      const maxSpellsForLevel = Math.min(levelSpells.length, levelSpellFields.length);
      for (let i = 0; i < maxSpellsForLevel; i++) {
        const spellField = levelSpellFields[i];
        const spell = levelSpells[i];

        if (spellField && spell && spell.name) {
          try {
            spellField.field.setText(spell.name);
            filledCount++;

            // If there's a corresponding checkbox and the spell is prepared, check it
            if (i < levelCheckboxFields.length) {
              const checkboxField = levelCheckboxFields[i];
              const isPrepared = spell.prepared || spell.alwaysPrepared;
              if (isPrepared && checkboxField) {
                try {
                  // Try to check the checkbox
                  if (checkboxField.field.check) {
                    checkboxField.field.check();
                  } else if (
                    checkboxField.field.setValue &&
                    typeof checkboxField.field.setValue === 'function'
                  ) {
                    checkboxField.field.setValue('Yes');
                  }
                } catch (e) {
                  console.debug(
                    `Could not check prepared box for spell ${spell.name}: ${e.message}`
                  );
                }
              }
            }
          } catch (e) {
            console.warn(`⚠️  Could not fill spell field ${spellField.name}: ${e.message}`);
          }
        }
      }

      if (levelSpells.length > levelSpellFields.length) {
        console.warn(
          `⚠️  Level ${level === 0 ? 'Cantrips' : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'}`}: ${levelSpellFields.length} fields available but ${levelSpells.length} spells`
        );
      }
    }

    const totalFieldsAvailable = allSpellFields.length;
    if (sortedSpells.length > totalFieldsAvailable) {
      console.warn(
        `⚠️  Only ${totalFieldsAvailable} spell fields available, but ${sortedSpells.length} spells to fill`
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

  if (summarizedRaceTraits.length > 0) {
    featuresTraitsParts.push('RACE TRAITS:');
    summarizedRaceTraits.forEach((trait) => {
      if (trait?.name) {
        let traitText = trait.name;
        if (trait.description) {
          traitText += `: ${trait.description}`;
        }
        featuresTraitsParts.push(traitText);
      }
    });
    featuresTraitsParts.push('');
  }

  if (summarizedClassFeatures.length > 0) {
    featuresTraitsParts.push('CLASS FEATURES:');
    summarizedClassFeatures.forEach((feature) => {
      if (feature?.name) {
        let featureText = feature.name;
        if (feature.level) featureText += ` (Level ${feature.level})`;
        if (feature.description) featureText += `: ${feature.description}`;
        featuresTraitsParts.push(featureText);
      }
    });
    featuresTraitsParts.push('');
  }

  if (summarizedSubclassFeatures.length > 0) {
    featuresTraitsParts.push('SUBCLASS FEATURES:');
    summarizedSubclassFeatures.forEach((feature) => {
      if (feature?.name) {
        let featureText = feature.name;
        if (feature.level) featureText += ` (Level ${feature.level})`;
        if (feature.description) featureText += `: ${feature.description}`;
        featuresTraitsParts.push(featureText);
      }
    });
    featuresTraitsParts.push('');
  }

  if (summarizedFeats.length > 0) {
    featuresTraitsParts.push('FEATS:');
    summarizedFeats.forEach((feat) => {
      if (feat?.name) {
        let featText = feat.name;
        if (feat.description) featText += `: ${feat.description}`;
        featuresTraitsParts.push(featText);
      }
    });
    featuresTraitsParts.push('');
  }

  if (character.featuresAndTraits && character.featuresAndTraits.trim()) {
    featuresTraitsParts.push('CUSTOM FEATURES & TRAITS:');
    const customSummary = (
      await summarizeForPdf([{ description: character.featuresAndTraits }])
    )[0];
    const customText = customSummary?.description ?? character.featuresAndTraits;
    featuresTraitsParts.push(customText);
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
    const featuresFullText = featuresTraitsParts.join('\n');
    const { primary, overflow } = splitForOverflow(featuresFullText, 2000);
    try {
      featuresField.setText(primary);
      if (overflow && featTraitsField) {
        featTraitsField.setText(overflow);
      } else {
      }
    } catch (e) {
      console.error(`❌ Could not fill Features/Traits: ${e.message}`);
      console.error(`   Field type: ${featuresField.constructor.name}`);
      console.error(`   Field name: "${foundFieldName}"`);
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
