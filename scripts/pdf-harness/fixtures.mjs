/**
 * Character fixtures for the PDF harness.
 *
 * These exist to push the sheet's form fields past their limits on purpose.
 * The app's own sample character is deliberately written to fit, so it proves
 * almost nothing about layout; the fixtures below are the ones that catch
 * overflow, and each documents which part of the sheet it stresses.
 */

const ALL_SKILLS = [
  'Athletics',
  'Acrobatics',
  'SleightofHand',
  'Stealth',
  'Arcana',
  'History',
  'Investigation',
  'Nature',
  'Religion',
  'Animal',
  'Insight',
  'Medicine',
  'Perception',
  'Survival',
  'Deception',
  'Intimidation',
  'Performance',
  'Persuasion',
];

const ABILITIES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];

function skills(proficient = []) {
  return Object.fromEntries(ALL_SKILLS.map((s) => [s, proficient.includes(s)]));
}

function saves(proficient = []) {
  return Object.fromEntries(ABILITIES.map((a) => [a, proficient.includes(a)]));
}

/** Minimum shape every code path in pdfExport assumes exists. */
function baseCharacter(overrides = {}) {
  return {
    name: '',
    race: '',
    class: '',
    subclass: '',
    level: 1,
    background: '',
    alignment: '',
    stats: {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    equipment: [],
    spells: [],
    weapons: [],
    skillProficiencies: skills(),
    savingThrowProficiencies: saves(),
    hp: { max: 0, current: 0, temp: 0 },
    ac: 10,
    speed: 30,
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    raceTraits: [],
    classFeatures: [],
    subclassFeatures: [],
    feats: [],
    featuresAndTraits: '',
    personalityTraits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    ...overrides,
  };
}

// Verbatim Open5e/SRD prose, markdown and all. The heading styles are mixed on
// purpose: the API really does return ***Name.***, **_Name._** and ___Name.___
// for different entries, and only the first was ever handled.
const SRD_RACE_TRAITS = [
  {
    name: 'Darkvision',
    description:
      'Darkvision. Accustomed to life underground, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light. You can’t discern color in darkness, only shades of gray.',
  },
  {
    name: 'Dwarven Resilience',
    description:
      '**_Dwarven Resilience._** You have advantage on saving throws against poison, and you have resistance against poison damage.',
  },
  {
    name: 'Dwarven Combat Training',
    description:
      '___Dwarven Combat Training.___ You have proficiency with the battleaxe, handaxe, light hammer, and warhammer.',
  },
  {
    name: 'Stonecunning',
    description:
      '***Stonecunning.*** Whenever you make an Intelligence (History) check related to the origin of stonework, you are considered proficient in the History skill and add double your proficiency bonus to the check, instead of your normal proficiency bonus.',
  },
  {
    name: 'Dwarven Toughness',
    description:
      'Your hit point maximum increases by 1, and it increases by 1 every time you gain a level.',
  },
];

const SRD_ROGUE_FEATURES = [
  {
    name: 'Sneak Attack',
    level: 1,
    description:
      'Sneak Attack. Beginning at 1st level, you know how to strike subtly and exploit a foe’s distraction. Once per turn, you can deal an extra 1d6 damage to one creature you hit with an attack if you have advantage on the attack roll. The attack must use a finesse or a ranged weapon. You don’t need advantage on the attack roll if another enemy of the target is within 5 feet of it, that enemy isn’t incapacitated, and you don’t have disadvantage on the attack roll.',
  },
  {
    name: 'Thieves’ Cant',
    level: 1,
    description:
      'During your rogue training you learned thieves’ cant, a secret mix of dialect, jargon, and code that allows you to hide messages in seemingly normal conversation. Only another creature that knows thieves’ cant understands such messages. It takes four times longer to convey such a message than it does to speak the same idea plainly.',
  },
  {
    name: 'Cunning Action',
    level: 2,
    description:
      'Starting at 2nd level, your quick thinking and agility allow you to move and act quickly. You can take a bonus action on each of your turns in combat. This action can be used only to take the Dash, Disengage, or Hide action.',
  },
  {
    name: 'Uncanny Dodge',
    level: 5,
    description:
      'Starting at 5th level, when an attacker that you can see hits you with an attack, you can use your reaction to halve the attack’s damage against you.',
  },
  {
    name: 'Evasion',
    level: 7,
    description:
      'Beginning at 7th level, you can nimbly dodge out of the way of certain area effects, such as a red dragon’s fiery breath or an ice storm spell. When you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you instead take no damage if you succeed on the saving throw, and only half damage if you fail.',
  },
  {
    name: 'Reliable Talent',
    level: 11,
    description:
      'By 11th level, you have refined your chosen skills until they approach perfection. Whenever you make an ability check that lets you add your proficiency bonus, you can treat a d20 roll of 9 or lower as a 10.',
  },
  {
    name: 'Blindsense',
    level: 14,
    description:
      'Starting at 14th level, if you are able to hear, you are aware of the location of any hidden or invisible creature within 10 feet of you.',
  },
  {
    name: 'Slippery Mind',
    level: 15,
    description:
      'By 15th level, you have acquired greater mental strength. You gain proficiency in Wisdom saving throws.',
  },
  {
    name: 'Elusive',
    level: 18,
    description:
      'Beginning at 18th level, you are so evasive that attackers rarely gain the upper hand against you. No attack roll has advantage against you while you aren’t incapacitated.',
  },
  {
    name: 'Stroke of Luck',
    level: 20,
    description:
      'At 20th level, you have an uncanny knack for succeeding when you need to. If your attack misses a target within range, you can turn the miss into a hit. Alternatively, if you fail an ability check, you can treat the d20 roll as a 20. Once you use this feature, you can’t use it again until you finish a short or long rest.',
  },
];

const SRD_ARCANE_TRICKSTER = [
  {
    name: 'Spellcasting',
    level: 3,
    description:
      'When you reach 3rd level, you gain the ability to cast spells. You learn three cantrips: mage hand and two other cantrips of your choice from the wizard spell list. You learn an additional wizard cantrip of your choice at 10th level.',
  },
  {
    name: 'Mage Hand Legerdemain',
    level: 3,
    description:
      'Starting at 3rd level, when you cast mage hand, you can make the spectral hand invisible, and you can perform additional tasks with it: you can stow one object the hand is holding in a container worn or carried by another creature, and you can use thieves’ tools to pick locks and disarm traps at range.',
  },
  {
    name: 'Magical Ambush',
    level: 9,
    description:
      'Starting at 9th level, if you are hidden from a creature when you cast a spell on it, the creature has disadvantage on any saving throw it makes against the spell this turn.',
  },
  {
    name: 'Versatile Trickster',
    level: 13,
    description:
      'At 13th level, you gain the ability to distract targets with your mage hand. As a bonus action on your turn, you can designate a creature within 5 feet of the spectral hand created by the spell. Doing so gives you advantage on attack rolls against that creature until the end of the turn.',
  },
  {
    name: 'Spell Thief',
    level: 17,
    description:
      'At 17th level, you gain the ability to magically steal the knowledge of how to cast a spell from another spellcaster. Immediately after a creature casts a spell that targets you or includes you in its area of effect, you can use your reaction to force the creature to make a saving throw with its spellcasting ability modifier.',
  },
];

function spellList() {
  const cantrips = ['Mage Hand', 'Minor Illusion', 'Prestidigitation', 'Fire Bolt'];
  const first = ['Shield', 'Disguise Self', 'Charm Person', 'Sleep', 'Magic Missile'];
  const second = ['Invisibility', 'Misty Step', 'Suggestion', 'Hold Person'];
  const third = ['Fireball', 'Counterspell', 'Fly'];
  const fourth = ['Greater Invisibility', 'Dimension Door'];
  return [
    ...cantrips.map((name) => ({ name, level: 0, prepared: true })),
    ...first.map((name, i) => ({ name, level: 1, prepared: i < 3 })),
    ...second.map((name, i) => ({ name, level: 2, prepared: i < 2 })),
    ...third.map((name) => ({ name, level: 3, prepared: true })),
    ...fourth.map((name) => ({ name, level: 4, prepared: false })),
  ];
}

/**
 * The realistic case: a character built from the live API rather than typed in.
 * Every long text field is real SRD prose, so this is what actually ships.
 */
const srdRogue = baseCharacter({
  name: 'Thessaly Underbough',
  race: 'Hill Dwarf',
  class: 'Rogue',
  subclass: 'Arcane Trickster',
  level: 20,
  background: 'Charlatan',
  alignment: 'Chaotic Neutral',
  stats: {
    strength: 10,
    dexterity: 20,
    constitution: 16,
    intelligence: 18,
    wisdom: 12,
    charisma: 14,
  },
  skillProficiencies: skills([
    'Acrobatics',
    'Stealth',
    'SleightofHand',
    'Investigation',
    'Perception',
    'Deception',
  ]),
  savingThrowProficiencies: saves(['Dexterity', 'Intelligence', 'Wisdom']),
  hp: { max: 164, current: 131, temp: 12 },
  ac: 18,
  speed: 25,
  equipment: [
    { id: '1', name: 'Studded Leather Armor', quantity: 1 },
    { id: '2', name: 'Rapier', quantity: 1 },
    { id: '3', name: 'Shortbow', quantity: 1 },
    { id: '4', name: 'Arrows', quantity: 40 },
    { id: '5', name: "Thieves' Tools", quantity: 1 },
    { id: '6', name: "Burglar's Pack", quantity: 1 },
    { id: '7', name: 'Dagger', quantity: 2 },
    { id: '8', name: 'Potion of Greater Healing', quantity: 4 },
    { id: '9', name: 'Cloak of Elvenkind', quantity: 1 },
    { id: '10', name: 'Fine Clothes', quantity: 1 },
    { id: '11', name: 'Disguise Kit', quantity: 1 },
    { id: '12', name: 'Signet Ring of a Duke Who Does Not Exist', quantity: 1 },
  ],
  weapons: [
    {
      weaponId: 'rapier',
      name: 'Rapier',
      damageDice: '1d8',
      damageType: 'piercing',
      properties: { finesse: true },
      category: 'martial',
      abilityMod: 'DEX',
    },
    {
      weaponId: 'shortbow',
      name: 'Shortbow',
      damageDice: '1d6',
      damageType: 'piercing',
      properties: { ranged: true },
      category: 'simple',
      abilityMod: 'DEX',
    },
    {
      weaponId: 'dagger',
      name: 'Dagger',
      damageDice: '1d4',
      damageType: 'piercing',
      properties: { finesse: true, thrown: true },
      category: 'simple',
      abilityMod: 'DEX',
    },
  ],
  spells: spellList(),
  currency: { cp: 88, sp: 240, ep: 12, gp: 1450, pp: 33 },
  raceTraits: SRD_RACE_TRAITS,
  classFeatures: SRD_ROGUE_FEATURES,
  subclassFeatures: SRD_ARCANE_TRICKSTER,
  feats: [
    {
      name: 'Lucky',
      description:
        'You have 3 luck points. Whenever you make an attack roll, an ability check, or a saving throw, you can spend one luck point to roll an additional d20. You can choose to spend one of your luck points after you roll the die, but before the outcome is determined.',
    },
    {
      name: 'Alert',
      description:
        'You gain a +5 bonus to initiative. You can’t be surprised while you are conscious. Other creatures don’t gain advantage on attack rolls against you as a result of being unseen by you.',
    },
  ],
  personalityTraits:
    'I always have a plan for what to do when things go wrong. I am incredibly slow to trust; those who seem the fairest often have the most to hide.',
  ideals:
    'Freedom. Chains are meant to be broken, as are those who would forge them. Everyone should be free to pursue their own livelihood.',
  bonds:
    'I owe everything to my mentor, a horrible person who is probably rotting in a cell somewhere. Someone I loved died because of a mistake I made.',
  flaws:
    'I can’t resist swindling people who are more powerful than me. I am too greedy for my own good; I can’t resist taking a risk if there is money involved.',
});

/**
 * The pathological case. Nothing here is realistic, and that is the point:
 * every field gets more than it can hold, so the fitter's failure mode is
 * visible rather than theoretical.
 */
const overflow = baseCharacter({
  name: 'Archmagister Bartholomew Q. Featherstonehaugh III, Warden of the Eastern Reach',
  race: 'Variant Aasimar (Scourge)',
  class: 'Wizard',
  subclass: 'School of Conjuration and Extradimensional Studies',
  level: 20,
  background: 'Cloistered Scholar of the Grand Athenaeum',
  alignment: 'Neutral Good',
  stats: {
    strength: 8,
    dexterity: 14,
    constitution: 20,
    intelligence: 30,
    wisdom: 18,
    charisma: 16,
  },
  skillProficiencies: skills(ALL_SKILLS),
  savingThrowProficiencies: saves(ABILITIES),
  hp: { max: 1284, current: 1284, temp: 999 },
  ac: 28,
  speed: 120,
  equipment: Array.from({ length: 45 }, (_, i) => ({
    id: String(i),
    name: `Meticulously Catalogued Reagent Number ${i + 1}`,
    quantity: (i % 9) + 1,
  })),
  weapons: [
    {
      weaponId: 'quarterstaff',
      name: 'Quarterstaff of the Ninefold Conflagration +3',
      damageDice: '1d8',
      damageType: 'bludgeoning',
      properties: { versatile: true },
      category: 'simple',
      abilityMod: 'STR',
    },
  ],
  spells: Array.from({ length: 120 }, (_, i) => ({
    name: `Exceedingly Verbose Incantation of the ${i + 1}th Degree`,
    level: i % 10,
    prepared: i % 2 === 0,
  })),
  currency: { cp: 999999, sp: 999999, ep: 999999, gp: 999999, pp: 999999 },
  raceTraits: SRD_RACE_TRAITS,
  classFeatures: SRD_ROGUE_FEATURES,
  subclassFeatures: SRD_ARCANE_TRICKSTER,
  feats: Array.from({ length: 8 }, (_, i) => ({
    name: `Elaborately Named Feat Number ${i + 1}`,
    description:
      'This feat description exists solely to consume vertical space in the Features and Traits box so that the fitting pass has to make a real decision about what to do when the content cannot possibly fit.',
  })),
  featuresAndTraits:
    'Custom notes: ' +
    'The character keeps an extensive journal of every extraplanar contract signed. '.repeat(12),
  personalityTraits:
    'I use polysyllabic words that convey the impression of great erudition. '.repeat(8),
  ideals: 'Knowledge. The path to power and self-improvement is through knowledge. '.repeat(8),
  bonds:
    'I have an ancient text that holds terrible secrets that must not fall into the wrong hands. '.repeat(
      6
    ),
  flaws: 'I speak without really thinking through my words, invariably insulting others. '.repeat(
    8
  ),
});

/** Robustness: an untouched character should still export without throwing. */
const empty = baseCharacter({ name: 'Unnamed' });

/** A plain low-level character, the most common real export. */
const level1 = baseCharacter({
  name: 'Pip',
  race: 'Lightfoot Halfling',
  class: 'Bard',
  level: 1,
  background: 'Entertainer',
  alignment: 'Chaotic Good',
  stats: {
    strength: 8,
    dexterity: 16,
    constitution: 14,
    intelligence: 12,
    wisdom: 10,
    charisma: 17,
  },
  skillProficiencies: skills(['Performance', 'Persuasion', 'Acrobatics']),
  savingThrowProficiencies: saves(['Dexterity', 'Charisma']),
  hp: { max: 10, current: 10, temp: 0 },
  ac: 14,
  speed: 25,
  equipment: [
    { id: '1', name: 'Leather Armor', quantity: 1 },
    { id: '2', name: 'Lute', quantity: 1 },
    { id: '3', name: 'Dagger', quantity: 1 },
  ],
  weapons: [
    {
      weaponId: 'dagger',
      name: 'Dagger',
      damageDice: '1d4',
      damageType: 'piercing',
      properties: { finesse: true },
      category: 'simple',
      abilityMod: 'DEX',
    },
  ],
  spells: [
    { name: 'Vicious Mockery', level: 0, prepared: true },
    { name: 'Healing Word', level: 1, prepared: true },
  ],
  currency: { cp: 0, sp: 15, ep: 0, gp: 8, pp: 0 },
  raceTraits: [SRD_RACE_TRAITS[0]],
  classFeatures: [SRD_ROGUE_FEATURES[0]],
  personalityTraits: 'I know a story relevant to almost every situation.',
  ideals: 'Beauty. When I perform, I make the world better than it was.',
  bonds: 'My instrument is my most treasured possession.',
  flaws: 'I cannot keep a secret to save my life.',
});

export const fixtures = {
  'srd-rogue': { character: srdRogue, ac: 18, label: 'Level 20 rogue built from SRD text' },
  overflow: { character: overflow, ac: 28, label: 'Every field deliberately overfilled' },
  level1: { character: level1, ac: 14, label: 'Level 1 bard, the common case' },
  empty: { character: empty, ac: 10, label: 'Untouched character' },
};

export const fixtureNames = Object.keys(fixtures);
