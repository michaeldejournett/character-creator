/**
 * Generates a fully populated level 20 sample character.
 * Content is kept concise to avoid overflowing PDF form fields.
 * Use for testing, demos, or as a starting template.
 */

/**
 * Truncate text to max length with ellipsis. Helps prevent PDF field overflow.
 * @param {string} text
 * @param {number} [maxLen=400]
 * @returns {string}
 */
export function truncateForPDF(text, maxLen = 400) {
  if (!text || typeof text !== 'string') return '';
  if (text.length <= maxLen) return text;
  // Cut between words: "...invariably insulting oth..." reads as a broken
  // export, where a clean word boundary reads as an intentional trim.
  const head = text.substring(0, maxLen - 3);
  const lastBreak = head.search(/\s\S*$/);
  const body = lastBreak > (maxLen - 3) * 0.5 ? head.slice(0, lastBreak) : head;
  return body.replace(/[\s,;:]+$/, '') + '...';
}

/**
 * Split text at max length; returns primary (with ellipsis if truncated) and overflow.
 * @param {string} text
 * @param {number} maxLen
 * @returns {{ primary: string, overflow: string }}
 */
export function splitForOverflow(text, maxLen) {
  if (!text || typeof text !== 'string') return { primary: '', overflow: '' };
  if (text.length <= maxLen) return { primary: text, overflow: '' };
  const primary = text.substring(0, maxLen - 3) + '...';
  const overflow = text.substring(maxLen - 3);
  return { primary, overflow };
}

/**
 * Generate a populated level 20 character with fields sized for PDF export.
 * @returns {Object} Character object matching CharacterCreator state shape
 */
export function generateSampleCharacter() {
  return {
    name: 'Sample Hero',
    race: 'Human',
    class: 'Fighter',
    subclass: 'Champion',
    level: 20,
    stats: {
      strength: 20,
      dexterity: 14,
      constitution: 18,
      intelligence: 10,
      wisdom: 12,
      charisma: 8,
    },
    background: 'Soldier',
    equipment: [
      { id: 'eq-1', name: 'Plate Armor', quantity: 1, source: 'class', custom: false },
      { id: 'eq-2', name: 'Shield', quantity: 1, source: 'class', custom: false },
      { id: 'eq-3', name: 'Longsword', quantity: 1, source: 'class', custom: false },
      { id: 'eq-4', name: "Explorer's Pack", quantity: 1, source: 'class', custom: false },
      { id: 'eq-5', name: 'Longbow', quantity: 1, source: 'background', custom: false },
      { id: 'eq-6', name: 'Rations', quantity: 10, source: 'background', custom: false },
      { id: 'eq-7', name: 'Healing Potion', quantity: 3, source: 'custom', custom: true },
    ],
    spells: [],
    skillProficiencies: {
      Athletics: true,
      Acrobatics: false,
      SleightofHand: false,
      Stealth: false,
      Arcana: false,
      History: true,
      Investigation: false,
      Nature: false,
      Religion: false,
      Animal: false,
      Insight: false,
      Medicine: false,
      Perception: true,
      Survival: true,
      Deception: false,
      Intimidation: true,
      Performance: false,
      Persuasion: false,
    },
    savingThrowProficiencies: {
      Strength: true,
      Dexterity: false,
      Constitution: true,
      Intelligence: false,
      Wisdom: false,
      Charisma: false,
    },
    hp: { max: 224, current: 224, temp: 0 },
    ac: 21,
    speed: 30,
    armor: 'Plate (18)',
    shield: true,
    weapons: [
      {
        weaponId: 'longsword',
        name: 'Longsword',
        isCustom: false,
        damageDice: '1d8',
        damageType: 'slashing',
        properties: { versatile: true },
        category: 'martial',
        abilityMod: 'STR',
      },
      {
        weaponId: 'longbow',
        name: 'Longbow',
        isCustom: false,
        damageDice: '1d8',
        damageType: 'piercing',
        properties: { ranged: true },
        category: 'martial',
        abilityMod: 'DEX',
      },
    ],
    currency: { cp: 50, sp: 100, ep: 20, gp: 500, pp: 10 },
    personalityTraits: 'I face problems head-on. I am always polite and respectful.',
    ideals: 'Greater Good. Our lot is to lay down our lives in defense of others.',
    bonds: 'I would still lay down my life for the people I served with.',
    flaws: 'I have little respect for anyone who is not a proven warrior.',
    age: '35 years',
    height: '6 feet 2 inches',
    weight: '210 lbs',
    eyes: 'Brown',
    skin: 'Weathered',
    hair: 'Black',
    alignment: 'Lawful Good',
    languages: 'Common',
    featuresAndTraits: '',
    raceTraits: [
      { name: 'Ability Score Increase', description: '+1 to all ability scores', level: 1 },
      {
        name: 'Extra Language',
        description: 'You can speak, read, and write one additional language.',
        level: 1,
      },
    ],
    classFeatures: [
      { name: 'Fighting Style', description: 'Defense: +1 AC while wearing armor.', level: 1 },
      {
        name: 'Second Wind',
        description: 'Regain 1d10+20 HP as bonus action. Short rest recharge.',
        level: 1,
      },
      {
        name: 'Action Surge',
        description: 'One additional action. Two uses, short rest recharge.',
        level: 2,
      },
      {
        name: 'Extra Attack (3)',
        description: 'Attack four times when you take the Attack action.',
        level: 20,
      },
      {
        name: 'Indomitable (3)',
        description: 'Reroll failed saving throw. Three uses, long rest.',
        level: 9,
      },
    ],
    subclassFeatures: [
      { name: 'Improved Critical', description: 'Score a critical hit on 18-20.', level: 3 },
      {
        name: 'Remarkable Athlete',
        description: 'Add half proficiency to STR/DEX/CON checks.',
        level: 7,
      },
      {
        name: 'Additional Fighting Style',
        description: 'Choose a second fighting style.',
        level: 10,
      },
      {
        name: 'Superior Critical',
        description: 'Critical hit on 18-20, extra dice on 19-20.',
        level: 15,
      },
      {
        name: 'Survivor',
        description: 'Regain 5+CON HP at start of turn when below half HP.',
        level: 18,
      },
    ],
    feats: [
      {
        id: 'feat-1',
        name: 'Great Weapon Master',
        description: '-5 to hit, +10 damage with heavy weapons.',
        prerequisites: {},
      },
      {
        id: 'feat-2',
        name: 'Alert',
        description: '+5 initiative, no surprise while conscious.',
        prerequisites: {},
      },
      {
        id: 'feat-3',
        name: 'Lucky',
        description: 'Reroll d20 or force reroll. Three uses per long rest.',
        prerequisites: {},
      },
    ],
    backstory:
      'A seasoned veteran of many campaigns. Fought in the border wars and now seeks one final great challenge.',
    xp: 355000,
    inspiration: true,
  };
}

/**
 * Generate sample character as Wizard (level 20) - for spellcaster testing
 */
export function generateSampleWizardCharacter() {
  const base = generateSampleCharacter();
  return {
    ...base,
    name: 'Archmage Sample',
    class: 'Wizard',
    subclass: 'Evocation',
    stats: {
      strength: 8,
      dexterity: 14,
      constitution: 14,
      intelligence: 20,
      wisdom: 12,
      charisma: 10,
    },
    armor: '',
    shield: false,
    ac: 12,
    hp: { max: 122, current: 122, temp: 0 },
    equipment: [
      { id: 'wiz-1', name: 'Spellbook', quantity: 1, source: 'class', custom: false },
      { id: 'wiz-2', name: 'Component Pouch', quantity: 1, source: 'class', custom: false },
      { id: 'wiz-3', name: "Scholar's Pack", quantity: 1, source: 'class', custom: false },
      { id: 'wiz-4', name: 'Dagger', quantity: 1, source: 'class', custom: false },
    ],
    weapons: [
      {
        weaponId: 'quarterstaff',
        name: 'Quarterstaff',
        isCustom: false,
        damageDice: '1d6',
        damageType: 'bludgeoning',
        properties: {},
        category: 'simple',
        abilityMod: 'STR',
      },
    ],
    skillProficiencies: {
      ...Object.fromEntries(Object.keys(base.skillProficiencies).map((k) => [k, false])),
      Arcana: true,
      History: true,
    },
    savingThrowProficiencies: {
      ...Object.fromEntries(Object.keys(base.savingThrowProficiencies).map((k) => [k, false])),
      Intelligence: true,
      Wisdom: true,
    },
    spells: [
      {
        id: 'fire-bolt',
        name: 'Fire Bolt',
        level: 0,
        school: 'Evocation',
        prepared: true,
        source: 'class',
      },
      {
        id: 'mage-armor',
        name: 'Mage Armor',
        level: 1,
        school: 'Abjuration',
        prepared: true,
        source: 'class',
      },
      {
        id: 'fireball',
        name: 'Fireball',
        level: 3,
        school: 'Evocation',
        prepared: true,
        source: 'class',
      },
      {
        id: 'shield',
        name: 'Shield',
        level: 1,
        school: 'Abjuration',
        prepared: true,
        source: 'class',
      },
    ],
    classFeatures: [
      { name: 'Spellcasting', description: 'You cast spells using Intelligence.', level: 1 },
      { name: 'Arcane Recovery', description: 'Recover spell slots on short rest.', level: 1 },
      { name: 'Spell Mastery', description: 'Cast shield and misty step at will.', level: 18 },
      { name: 'Signature Spells', description: 'Cast two 3rd-level spells at will.', level: 20 },
    ],
    subclassFeatures: [
      {
        name: 'Evocation Savant',
        description: 'Half gold and time to copy evocation spells.',
        level: 2,
      },
      {
        name: 'Sculpt Spells',
        description: 'Creatures you choose auto-succeed evocation saves, take no damage.',
        level: 2,
      },
      {
        name: 'Potent Cantrip',
        description: 'Evocation cantrips deal half damage on successful save.',
        level: 6,
      },
      {
        name: 'Empowered Evocation',
        description: 'Add INT modifier to one damage roll of evocation spells.',
        level: 10,
      },
      {
        name: 'Overchannel',
        description: 'Maximize evocation damage; risk 2d12 per spell level on repeat use.',
        level: 14,
      },
    ],
    feats: [
      {
        id: 'feat-1',
        name: 'War Caster',
        description: 'Advantage on concentration, cast as opportunity attack.',
        prerequisites: {},
      },
      { id: 'feat-2', name: 'Alert', description: '+5 initiative.', prerequisites: {} },
    ],
  };
}
