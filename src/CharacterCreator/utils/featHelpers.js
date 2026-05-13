// D&D 5e Feat Validation Utilities

/**
 * Check if character meets all prerequisites for a feat
 * @param {Object} character - Character object
 * @param {Object} feat - Feat object with prerequisites
 * @returns {boolean} - True if all prerequisites are met
 */
export function meetsFeatPrerequisites(character, feat) {
  if (!feat || !feat.prerequisites) return true;

  const prereqs = feat.prerequisites;

  // Race prerequisite
  if (prereqs.race && Array.isArray(prereqs.race) && prereqs.race.length > 0) {
    const raceMatch = prereqs.race.some((r) => {
      const raceLower = character.race?.toLowerCase() || '';
      const reqLower = r.toLowerCase();
      return raceLower.includes(reqLower) || raceLower === reqLower;
    });
    if (!raceMatch) return false;
  }

  // Class feature prerequisite (check for spellcasting, pact magic, etc.)
  if (
    prereqs.classFeatures &&
    Array.isArray(prereqs.classFeatures) &&
    prereqs.classFeatures.length > 0
  ) {
    const hasFeature = prereqs.classFeatures.some((featureName) => {
      const featureLower = featureName.toLowerCase();
      // Check class features
      const inClassFeatures =
        character.classFeatures?.some((cf) => cf.name?.toLowerCase().includes(featureLower)) ||
        false;
      // Check subclass features
      const inSubclassFeatures =
        character.subclassFeatures?.some((sf) => sf.name?.toLowerCase().includes(featureLower)) ||
        false;
      // Check class name itself (some feats require specific classes)
      const inClassName = character.class?.toLowerCase().includes(featureLower);

      return inClassFeatures || inSubclassFeatures || inClassName;
    });
    if (!hasFeature) return false;
  }

  // Ability score prerequisites
  if (prereqs.abilities && typeof prereqs.abilities === 'object') {
    for (const [ability, min] of Object.entries(prereqs.abilities)) {
      const abilityKey = ability.toLowerCase();
      if (character.stats && character.stats[abilityKey]) {
        if (character.stats[abilityKey] < min) return false;
      }
    }
  }

  // Armor prerequisite (for feats like Heavily Armored, Medium Armor Master)
  if (prereqs.armor && Array.isArray(prereqs.armor) && prereqs.armor.length > 0) {
    const armorType = character.armor?.toLowerCase() || '';
    // This is a simplified check - actual armor type should be checked against armor data
    // For now, we'll check if character has any armor selected (this is a limitation)
    if (prereqs.armor.some((req) => armorType.includes(req.toLowerCase()))) {
      // This might need more sophisticated checking based on actual armor data
      // For now, we'll allow it if armor is selected
    } else if (character.armor && character.armor !== '' && character.armor !== 'None') {
      // If armor is required but not the right type, might need stricter checking
      // This is a simplified implementation
    }
  }

  return true;
}

/**
 * Get available feats that character meets prerequisites for
 * @param {Object} character - Character object
 * @param {Array} allFeats - Array of all available feats
 * @returns {Array} - Filtered array of available feats
 */
export function getAvailableFeats(character, allFeats) {
  if (!allFeats || !Array.isArray(allFeats)) return [];

  return allFeats.filter((feat) => meetsFeatPrerequisites(character, feat));
}

/**
 * Calculate ASI/feat opportunities available based on class and level
 * Most classes get ASI at levels 4, 8, 12, 16, 19
 * Fighter and Rogue get extra ASI at 6, 10, 14 (Fighter) and 10 (Rogue)
 * @param {Object} character - Character object with class and level
 * @returns {number} - Number of ASI opportunities available
 */
export function getASIOpportunities(character) {
  if (!character.class || !character.level) return 0;

  const level = character.level;
  let opportunities = 0;

  // Standard ASI levels for most classes: 4, 8, 12, 16, 19
  const standardASILevels = [4, 8, 12, 16, 19];
  opportunities += standardASILevels.filter((l) => level >= l).length;

  // Fighter gets additional ASI at levels 6, 10, 14
  if (character.class === 'Fighter') {
    const fighterASILevels = [6, 10, 14];
    opportunities += fighterASILevels.filter((l) => level >= l).length;
  }

  // Rogue gets additional ASI at level 10
  if (character.class === 'Rogue') {
    if (level >= 10) {
      opportunities += 1;
    }
  }

  return opportunities;
}

/**
 * Check if character can select a feat (based on ASI opportunities)
 * @param {Object} character - Character object
 * @returns {boolean} - True if character can select another feat
 */
export function canSelectFeat(character) {
  if (!character.class) return false;

  const asiopportunities = getASIOpportunities(character);
  const selectedFeats = character.feats?.length || 0;

  return selectedFeats < asiopportunities;
}

/**
 * Get reason why a feat is unavailable (for display purposes)
 * @param {Object} character - Character object
 * @param {Object} feat - Feat object
 * @returns {string|null} - Reason string or null if available
 */
export function getFeatUnavailableReason(character, feat) {
  if (!feat || !feat.prerequisites) return null;

  const prereqs = feat.prerequisites;
  const reasons = [];

  // Race prerequisite
  if (prereqs.race && Array.isArray(prereqs.race) && prereqs.race.length > 0) {
    const raceMatch = prereqs.race.some((r) => {
      const raceLower = character.race?.toLowerCase() || '';
      const reqLower = r.toLowerCase();
      return raceLower.includes(reqLower) || raceLower === reqLower;
    });
    if (!raceMatch) {
      reasons.push(`Requires race: ${prereqs.race.join(' or ')}`);
    }
  }

  // Class feature prerequisite
  if (
    prereqs.classFeatures &&
    Array.isArray(prereqs.classFeatures) &&
    prereqs.classFeatures.length > 0
  ) {
    const hasFeature = prereqs.classFeatures.some((featureName) => {
      const featureLower = featureName.toLowerCase();
      const inClassFeatures =
        character.classFeatures?.some((cf) => cf.name?.toLowerCase().includes(featureLower)) ||
        false;
      const inSubclassFeatures =
        character.subclassFeatures?.some((sf) => sf.name?.toLowerCase().includes(featureLower)) ||
        false;
      const inClassName = character.class?.toLowerCase().includes(featureLower);

      return inClassFeatures || inSubclassFeatures || inClassName;
    });
    if (!hasFeature) {
      reasons.push(`Requires class feature: ${prereqs.classFeatures.join(' or ')}`);
    }
  }

  // Ability score prerequisites
  if (prereqs.abilities && typeof prereqs.abilities === 'object') {
    for (const [ability, min] of Object.entries(prereqs.abilities)) {
      const abilityKey = ability.toLowerCase();
      const abilityName = ability.charAt(0).toUpperCase() + ability.slice(1);
      if (character.stats && character.stats[abilityKey]) {
        if (character.stats[abilityKey] < min) {
          reasons.push(`Requires ${abilityName} ${min} (you have ${character.stats[abilityKey]})`);
        }
      }
    }
  }

  // Armor prerequisite
  if (prereqs.armor && Array.isArray(prereqs.armor) && prereqs.armor.length > 0) {
    reasons.push(`Requires proficiency with: ${prereqs.armor.join(' or ')} armor`);
  }

  return reasons.length > 0 ? reasons.join(', ') : null;
}
