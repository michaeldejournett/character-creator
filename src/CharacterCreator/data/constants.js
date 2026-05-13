// D&D 5e Character Creator Constants

export const races = [
  'Human',
  'Elf',
  'Dwarf',
  'Halfling',
  'Gnome',
  'Half-Orc',
  'Tiefling',
  'Dragonborn',
];

export const classes = [
  'Fighter',
  'Wizard',
  'Cleric',
  'Rogue',
  'Ranger',
  'Paladin',
  'Barbarian',
  'Bard',
  'Druid',
  'Monk',
  'Warlock',
  'Sorcerer',
];

export const backgrounds = [
  'Acolyte',
  'Criminal',
  'Folk Hero',
  'Noble',
  'Sage',
  'Soldier',
  'Charlatan',
  'Entertainer',
  'Guild Artisan',
  'Hermit',
  'Outlander',
  'Sailor',
];

export const alignments = [
  '',
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'True Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
];

// Spellcasting class types
// Note: Wizard uses a spellbook (tracks known spells during character creation) rather than true prepared-casting
export const PREPARED_CASTERS = ['Cleric', 'Druid', 'Paladin'];
export const KNOWN_CASTERS = ['Bard', 'Sorcerer', 'Warlock', 'Ranger', 'Wizard'];
