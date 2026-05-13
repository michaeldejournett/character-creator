// D&D 5e Proficiency Utilities

import {
  classArmorProficiencies,
  classProficiencies,
  classWeaponProficiencies,
  specificWeaponProficiencies,
} from '../data/classData.js';
import { backgroundProficiencies } from '../data/backgroundData.js';
import { armors } from '../data/armorData.js';

// Check if character has armor proficiency
export const hasArmorProficiency = (armorValue, className, classArmorProficiencies, armors) => {
  if (!className || !armorValue || armorValue === '' || armorValue === 'None') {
    return true; // No armor or no class selected - always allowed
  }

  const armor = armors.find((a) => a.value === armorValue);
  if (!armor || !armor.type) return true;

  const profs = classArmorProficiencies[className];
  if (!profs) return true;

  return profs[armor.type] === true;
};

// Check if character has shield proficiency
export const hasShieldProficiency = (className, classArmorProficiencies) => {
  if (!className) return true;
  const profs = classArmorProficiencies[className];
  return profs ? profs.shield === true : true;
};

// Check if character meets strength requirement for armor
export const meetsStrengthRequirement = (armorValue, characterStrength, armors) => {
  if (!armorValue || armorValue === '' || armorValue === 'None') return true;

  const armor = armors.find((a) => a.value === armorValue);
  if (!armor || !armor.strengthReq) return true; // No strength requirement

  return characterStrength >= armor.strengthReq;
};

// Get strength requirement for armor
export const getStrengthRequirement = (armorValue, armors) => {
  if (!armorValue || armorValue === '' || armorValue === 'None') return null;

  const armor = armors.find((a) => a.value === armorValue);
  return armor ? armor.strengthReq : null;
};

// Get available armor options for current class
export const getAvailableArmors = (className, classArmorProficiencies, armors) => {
  if (!className || !classArmorProficiencies[className]) {
    return armors;
  }

  const profs = classArmorProficiencies[className];
  return armors.filter((armor) => {
    if (!armor.type) return true; // Always show "Select Armor" and "None"
    return profs[armor.type] === true;
  });
};

// Check if character has weapon proficiency
export const hasWeaponProficiency = (
  weapon,
  className,
  classWeaponProficiencies,
  specificWeaponProficiencies
) => {
  if (!className || !weapon || !weapon.category) return false;

  const profs = classWeaponProficiencies[className];
  if (!profs) return false;

  // Check specific weapon exceptions first
  const specificWeapons = specificWeaponProficiencies[className] || [];
  if (
    weapon.name &&
    specificWeapons.some((w) => weapon.name.toLowerCase().includes(w.toLowerCase()))
  ) {
    return true;
  }
  if (weapon.id && specificWeapons.includes(weapon.id)) {
    return true;
  }

  // Check category proficiency
  if (weapon.category === 'simple' && profs.simple) {
    return true;
  }
  if (weapon.category === 'martial' && profs.martial) {
    return true;
  }

  return false;
};

// Get all automatic proficiencies from class and background
export const getAutomaticProficiencies = (
  character,
  classProficiencies,
  backgroundProficiencies
) => {
  const autoSkills = new Set();
  const autoSavingThrows = new Set();

  // Class proficiencies
  if (character.class && classProficiencies[character.class]) {
    const classProf = classProficiencies[character.class];
    classProf.savingThrows.forEach((st) => autoSavingThrows.add(st));
    // Class skills are available to choose from, not automatic
  }

  // Background proficiencies
  if (character.background && backgroundProficiencies[character.background]) {
    backgroundProficiencies[character.background].skills.forEach((skill) => autoSkills.add(skill));
  }

  return {
    skills: Array.from(autoSkills),
    savingThrows: Array.from(autoSavingThrows),
  };
};

// Get available skill choices
export const getAvailableSkills = (className, classProficiencies) => {
  if (!className || !classProficiencies[className]) {
    return [];
  }
  return classProficiencies[className].skills;
};

// Get number of skill choices allowed
export const getSkillChoicesAllowed = (className, classProficiencies) => {
  if (!className || !classProficiencies[className]) {
    return 0;
  }
  return classProficiencies[className].skillChoices;
};

// Count selected skill proficiencies (excluding automatic ones)
export const countSelectedSkills = (character, autoProficiencies, classProficiencies) => {
  const selected = Object.entries(character.skillProficiencies).filter(([skill, selected]) => {
    // Count if selected AND not automatic
    return selected && !autoProficiencies.skills.includes(skill);
  }).length;
  return selected;
};

// Check if a skill can be toggled
export const canToggleSkill = (skillName, character, autoProficiencies, classProficiencies) => {
  // Auto-proficient skills are always enabled (background skills)
  if (autoProficiencies.skills.includes(skillName)) {
    return true;
  }

  // If not available for class, can't select
  const availableSkills = getAvailableSkills(character.class, classProficiencies);
  if (!availableSkills.includes(skillName)) {
    return false;
  }

  // If already selected, can always uncheck
  if (character.skillProficiencies[skillName]) {
    return true;
  }

  // If not selected, can only check if under the limit
  const choicesAllowed = getSkillChoicesAllowed(character.class, classProficiencies);
  const selected = countSelectedSkills(character, autoProficiencies, classProficiencies);
  return selected < choicesAllowed;
};

// Check if a saving throw can be toggled
// In D&D 5e, saving throws are automatically granted by class and cannot be chosen
export const canToggleSavingThrow = (savingThrowName, autoProficiencies) => {
  // Class saving throws are auto-set and should be disabled (can't be changed)
  if (autoProficiencies.savingThrows.includes(savingThrowName)) {
    return false; // Always disabled - they're automatic from class
  }

  // Non-class saving throws cannot be selected
  return false;
};
