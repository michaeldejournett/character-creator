// Data Transformation Utilities for Open5e API
// Converts API response formats to internal application formats

/**
 * Transform API weapon data to internal weapon format
 * @param {Object} apiWeapon - Weapon object from API
 * @returns {Object} Internal weapon format
 */
export function transformWeapon(apiWeapon) {
  if (!apiWeapon) return null;

  // Open5e uses properties as array of strings, not objects
  const properties = apiWeapon.properties || [];
  const propertiesLower = properties.map((p) => p.toLowerCase());

  // Determine ability modifier based on properties
  let abilityMod = 'STR';
  const hasFinesse = propertiesLower.some((p) => p.includes('finesse'));
  const hasRanged =
    apiWeapon.category?.includes('Ranged') || propertiesLower.some((p) => p.includes('ranged'));

  if (hasFinesse) {
    abilityMod = 'either';
  } else if (hasRanged) {
    abilityMod = 'DEX';
  }

  // Extract damage dice and type (Open5e has these directly on the object)
  const damageDice = apiWeapon.damage_dice || '';
  const damageType = (apiWeapon.damage_type || '').toLowerCase();

  // Map weapon category (Open5e format: "Simple Melee Weapons", "Martial Ranged Weapons", etc.)
  const category = apiWeapon.category?.includes('Simple') ? 'simple' : 'martial';

  // Extract properties as boolean flags (Open5e uses string descriptions like "versatile (1d10)")
  const weaponProperties = {
    finesse: hasFinesse,
    ranged: hasRanged,
    thrown: propertiesLower.some((p) => p.includes('thrown')),
    versatile: propertiesLower.some((p) => p.includes('versatile')),
    light: propertiesLower.some((p) => p.includes('light')),
    heavy: propertiesLower.some((p) => p.includes('heavy')),
    twoHanded: propertiesLower.some((p) => p.includes('two-handed')),
  };

  // Extract versatile damage from property string (e.g., "versatile (1d10)")
  const versatileProp = properties.find((p) => p.toLowerCase().includes('versatile'));
  const versatileDamage = versatileProp ? versatileProp.match(/\((\d+d\d+)\)/)?.[1] || null : null;

  return {
    id: apiWeapon.slug || apiWeapon.name.toLowerCase().replace(/\s+/g, '-'),
    name: apiWeapon.name,
    category: category,
    damageDice: damageDice,
    damageType: damageType,
    properties: weaponProperties,
    abilityMod: abilityMod,
    versatileDamage: versatileDamage || undefined,
  };
}

/**
 * Transform API armor data to internal armor format
 * @param {Object} apiArmor - Armor object from API
 * @returns {Object} Internal armor format
 */
export function transformArmor(apiArmor) {
  if (!apiArmor) return null;

  // Handle both SRD and Open5e formats
  // SRD format: armor_class.base, armor_category as string ("Heavy"/"Medium"/"Light"), str_minimum
  // Open5e format: base_ac, category string, strength_requirement

  let baseAC = 10;
  if (apiArmor.armor_class && typeof apiArmor.armor_class === 'object') {
    // SRD format: armor_class.base
    baseAC = apiArmor.armor_class.base || 10;
  } else if (apiArmor.base_ac) {
    // Open5e format
    baseAC = apiArmor.base_ac;
  } else if (apiArmor.ac_string) {
    baseAC = parseInt(apiArmor.ac_string) || 10;
  }

  // Format label with AC value
  const label = `${apiArmor.name} (${baseAC})`;

  // Map armor category to type
  // SRD format: armor_category as string ("Heavy", "Medium", "Light")
  // Open5e format: category string (e.g., "Heavy Armor")
  let armorCategory = '';
  if (apiArmor.armor_category) {
    if (typeof apiArmor.armor_category === 'object') {
      armorCategory = apiArmor.armor_category.name || '';
    } else {
      // SRD uses simple strings: "Heavy", "Medium", "Light"
      armorCategory = apiArmor.armor_category;
    }
  } else if (apiArmor.category) {
    armorCategory = apiArmor.category;
  }

  let type = 'light';
  const categoryLower = armorCategory.toLowerCase();
  if (categoryLower.includes('medium') || categoryLower === 'medium') {
    type = 'medium';
  } else if (categoryLower.includes('heavy') || categoryLower === 'heavy') {
    type = 'heavy';
  }

  // Extract strength requirement
  // SRD format: str_minimum directly on object (not in armor_class)
  // Open5e format: strength_requirement
  let strengthReq = null;
  if (apiArmor.str_minimum !== undefined && apiArmor.str_minimum !== null) {
    // SRD has str_minimum directly on the armor object
    strengthReq = apiArmor.str_minimum > 0 ? apiArmor.str_minimum : null;
  } else if (
    apiArmor.armor_class &&
    typeof apiArmor.armor_class === 'object' &&
    apiArmor.armor_class.str_minimum
  ) {
    // Alternative SRD format (some armors might have it here)
    strengthReq = apiArmor.armor_class.str_minimum > 0 ? apiArmor.armor_class.str_minimum : null;
  } else if (apiArmor.strength_requirement) {
    // Open5e format
    strengthReq = apiArmor.strength_requirement > 0 ? apiArmor.strength_requirement : null;
  }

  return {
    value: label,
    label: label,
    type: type,
    strengthReq: strengthReq,
  };
}

/**
 * Transform API equipment data to internal equipment item format
 * @param {Object} apiEquipment - Equipment object from API
 * @returns {Object} Internal equipment format
 */
export function transformEquipmentItem(apiEquipment) {
  if (!apiEquipment) return null;

  // Extract cost/quantity if available
  const cost = apiEquipment.cost || {};
  const quantity = cost.quantity || 1;
  const costUnit = cost.unit || '';

  return {
    id: apiEquipment.index || apiEquipment.item?.index || '',
    name: apiEquipment.name || apiEquipment.item?.name || '',
    quantity: quantity,
    source: apiEquipment.source || 'custom',
    custom: false,
  };
}

/**
 * Extract starting equipment from API class response
 * @param {Object} apiClass - Full class object from API
 * @returns {Array} Array of starting equipment items
 */
export function extractClassStartingEquipment(apiClass) {
  if (!apiClass) return [];

  const equipment = [];

  // Open5e stores equipment as a string description, not structured data
  // Check if it's an array (SRD format) or string (Open5e format)
  if (Array.isArray(apiClass.starting_equipment)) {
    // Handle SRD format - array of equipment objects
    apiClass.starting_equipment.forEach((item) => {
      if (item.equipment) {
        equipment.push({
          id: `class-${item.equipment.index || item.equipment.slug || item.equipment.name}`,
          name: item.equipment.name,
          quantity: item.quantity || 1,
          source: 'class',
          custom: false,
        });
      }
    });
  }

  // Handle starting equipment options (e.g., "Chain Mail OR Leather Armor")
  if (apiClass.starting_equipment_options && Array.isArray(apiClass.starting_equipment_options)) {
    apiClass.starting_equipment_options.forEach((option) => {
      if (option.from && option.from.length > 0) {
        // Take first item from each option set
        const firstItem = option.from[0];
        if (firstItem.equipment) {
          equipment.push({
            id: `class-${firstItem.equipment.index || firstItem.equipment.slug || firstItem.equipment.name}`,
            name: firstItem.equipment.name,
            quantity: option.choose || 1,
            source: 'class',
            custom: false,
          });
        }
      }
    });
  }

  // Note: Open5e stores equipment as a text description in apiClass.equipment
  // This would require parsing text, which is complex. For now, we return what we can parse.
  // Users can manually add equipment if needed.

  return equipment;
}

/**
 * Extract starting equipment from API background response
 * @param {Object} apiBackground - Full background object from API
 * @returns {Array} Array of starting equipment items
 */
export function extractBackgroundStartingEquipment(apiBackground) {
  if (!apiBackground) return [];

  const equipment = [];

  // Open5e stores equipment as a string description, not structured data
  // Check if it's an array (SRD format) or string (Open5e format)
  if (Array.isArray(apiBackground.starting_equipment)) {
    // Handle SRD format - array of equipment objects
    apiBackground.starting_equipment.forEach((item) => {
      if (item.equipment) {
        equipment.push({
          id: `background-${item.equipment.index || item.equipment.slug || item.equipment.name}`,
          name: item.equipment.name,
          quantity: item.quantity || 1,
          source: 'background',
          custom: false,
        });
      }
    });
  }

  // Check for gold in starting_equipment_options or wealth field
  // Some backgrounds have gold as an option or in a wealth field
  // D&D 5e standard: backgrounds typically give 10-25 gp
  // For now, we'll let the user manually add gold, or we could add a default
  // based on background name if needed

  // Note: Open5e stores equipment as a text description in apiBackground.equipment
  // This would require parsing text, which is complex. For now, we return what we can.
  // Users can manually add equipment and gold if needed.

  return equipment;
}

/**
 * Extract proficiencies from API class response
 * @param {Object} apiClass - Full class object from API
 * @returns {Object} Proficiencies object with armor, weapon, saving throws, skills
 */
export function extractClassProficiencies(apiClass) {
  if (!apiClass) return null;

  // Open5e uses string fields like prof_armor, prof_weapons, prof_saving_throws, prof_skills
  // SRD API uses structured objects. Handle both formats.

  const armorProficiencies = { light: false, medium: false, heavy: false, shield: false };
  const weaponProficiencies = { simple: false, martial: false };
  const specificWeaponProfs = [];
  const savingThrows = [];
  const skills = [];
  let skillChoices = 0;

  // Handle Open5e string format
  if (apiClass.prof_armor) {
    const profArmor = apiClass.prof_armor.toLowerCase();
    if (profArmor.includes('light') || profArmor.includes('all')) armorProficiencies.light = true;
    if (profArmor.includes('medium') || profArmor.includes('all')) armorProficiencies.medium = true;
    if (profArmor.includes('heavy') || profArmor.includes('all')) armorProficiencies.heavy = true;
    if (profArmor.includes('shield')) armorProficiencies.shield = true;
  }

  if (apiClass.prof_weapons) {
    const profWeapons = apiClass.prof_weapons.toLowerCase();
    if (profWeapons.includes('simple')) weaponProficiencies.simple = true;
    if (profWeapons.includes('martial')) weaponProficiencies.martial = true;
  }

  if (apiClass.prof_saving_throws) {
    const saves = apiClass.prof_saving_throws.split(',').map((s) => s.trim());
    saves.forEach((save) => {
      // Map to standard format
      const saveMap = {
        strength: 'Strength',
        dexterity: 'Dexterity',
        constitution: 'Constitution',
        intelligence: 'Intelligence',
        wisdom: 'Wisdom',
        charisma: 'Charisma',
      };
      const key = save.toLowerCase();
      if (saveMap[key]) savingThrows.push(saveMap[key]);
    });
  }

  if (apiClass.prof_skills) {
    // Parse "Choose two skills from..." format
    const skillText = apiClass.prof_skills;
    const chooseMatch = skillText.match(/choose\s+(\d+)/i);
    if (chooseMatch) {
      skillChoices = parseInt(chooseMatch[1]) || 0;
    }
    // Extract skill names from the text
    const skillNames = [
      'Acrobatics',
      'Animal',
      'Handling',
      'Athletics',
      'History',
      'Insight',
      'Intimidation',
      'Perception',
      'Survival',
    ];
    skillNames.forEach((skill) => {
      if (skillText.includes(skill)) {
        // Handle "Animal Handling" as one skill
        if (skill === 'Animal' && skillText.includes('Handling')) {
          if (!skills.includes('Animal Handling')) skills.push('Animal Handling');
        } else if (skill !== 'Handling') {
          skills.push(skill);
        }
      }
    });
  }

  // Handle SRD API structured format (fallback)
  if (apiClass.proficiencies && Array.isArray(apiClass.proficiencies)) {
    apiClass.proficiencies.forEach((prof) => {
      if (prof.proficiency && prof.proficiency.index) {
        const profIndex = prof.proficiency.index;
        if (profIndex.includes('light-armor')) armorProficiencies.light = true;
        if (profIndex.includes('medium-armor')) armorProficiencies.medium = true;
        if (profIndex.includes('heavy-armor')) armorProficiencies.heavy = true;
        if (profIndex.includes('shields')) armorProficiencies.shield = true;
        if (profIndex === 'simple-weapons') weaponProficiencies.simple = true;
        if (profIndex === 'martial-weapons') weaponProficiencies.martial = true;
      }
    });
  }

  if (apiClass.saving_throws && Array.isArray(apiClass.saving_throws)) {
    apiClass.saving_throws.forEach((st) => {
      if (st.name && !savingThrows.includes(st.name)) {
        savingThrows.push(st.name);
      }
    });
  }

  if (apiClass.proficiency_choices && Array.isArray(apiClass.proficiency_choices)) {
    apiClass.proficiency_choices.forEach((choice) => {
      if (choice.type === 'proficiencies') {
        skillChoices = choice.choose || skillChoices || 0;
        choice.from?.options?.forEach((option) => {
          if (option.item && option.item.name) {
            const skillName = option.item.name.replace(/Skill: /i, '').replace(/\s/g, '');
            if (skillName && !skills.includes(skillName)) {
              skills.push(skillName);
            }
          }
        });
      }
    });
  }

  return {
    armor: armorProficiencies,
    weapon: weaponProficiencies,
    specificWeapons: specificWeaponProfs,
    savingThrows: savingThrows,
    skills: skills,
    skillChoices: skillChoices,
  };
}

/**
 * Extract proficiencies from API background response
 * @param {Object} apiBackground - Full background object from API
 * @returns {Object} Proficiencies object with skills
 */
export function extractBackgroundProficiencies(apiBackground) {
  if (!apiBackground) return { skills: [] };

  const skills = [];

  // Handle Open5e string format (e.g., "Insight, Religion")
  if (apiBackground.skill_proficiencies && typeof apiBackground.skill_proficiencies === 'string') {
    const skillList = apiBackground.skill_proficiencies.split(',').map((s) => s.trim());
    skillList.forEach((skill) => {
      // Map to standard format (handle variations)
      const skillMap = {
        'Sleight of Hand': 'SleightofHand',
        'Sleight Of Hand': 'SleightofHand',
        'Animal Handling': 'Animal Handling',
      };
      const normalizedSkill = skillMap[skill] || skill.replace(/\s/g, '');
      if (normalizedSkill && !skills.includes(normalizedSkill)) {
        skills.push(normalizedSkill);
      }
    });
  }

  // Handle SRD API structured format (fallback)
  if (apiBackground.starting_proficiencies && Array.isArray(apiBackground.starting_proficiencies)) {
    apiBackground.starting_proficiencies.forEach((prof) => {
      if (prof.index && prof.index.includes('skill-')) {
        // Extract skill name from index (e.g., 'skill-acrobatics' -> 'Acrobatics')
        const skillName = prof.index
          .replace('skill-', '')
          .split('-')
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join('');
        // Handle special cases
        if (skillName === 'Sleightofhand') skills.push('SleightofHand');
        else if (skillName && !skills.includes(skillName)) {
          skills.push(skillName);
        }
      } else if (prof.name) {
        // Alternative: use name directly
        const skillName = prof.name.replace(/Skill: /i, '').replace(/\s/g, '');
        if (skillName && !skills.includes(skillName)) {
          skills.push(skillName);
        }
      }
    });
  }

  return { skills };
}

/**
 * Normalize race name from API format to display format
 * @param {Object} apiRace - Race object from API
 * @returns {string} Display name
 */
export function normalizeRaceName(apiRace) {
  if (!apiRace || !apiRace.name) return '';
  // Open5e already provides display names
  return apiRace.name;
}

/**
 * Normalize class name from API format to display format
 * @param {Object} apiClass - Class object from API
 * @returns {string} Display name
 */
export function normalizeClassName(apiClass) {
  if (!apiClass || !apiClass.name) return '';
  return apiClass.name;
}

/**
 * Normalize background name from API format to display format
 * @param {Object} apiBackground - Background object from API
 * @returns {string} Display name
 */
export function normalizeBackgroundName(apiBackground) {
  if (!apiBackground || !apiBackground.name) return '';
  // Open5e already provides display names
  return apiBackground.name;
}

/**
 * Normalize subclass name from API format to display format
 * @param {Object} apiSubclass - Subclass object from API
 * @returns {string} Display name
 */
export function normalizeSubclassName(apiSubclass) {
  if (!apiSubclass || !apiSubclass.name) return '';
  return apiSubclass.name;
}

/**
 * Safely extract text from API description field (string, array of strings, or array of objects)
 * @param {*} desc - Description value from API
 * @returns {string}
 */
function extractDescText(desc) {
  if (desc == null) return '';
  if (typeof desc === 'string') return desc;
  if (Array.isArray(desc)) {
    return desc
      .map((d) => {
        if (d == null) return '';
        if (typeof d === 'string') return d;
        if (typeof d === 'object' && d !== null) {
          return d.content ?? d.text ?? (Array.isArray(d) ? d.join(' ') : '');
        }
        return String(d);
      })
      .filter(Boolean)
      .join(' ');
  }
  return String(desc);
}

/**
 * Extract traits from API race response
 * Handles Open5e (traits as string), SRD (traits as array), and mixed formats
 * @param {Object} apiRace - Full race object from API
 * @returns {Array<Object>} Array of trait objects with name and description
 */
export function extractRaceTraits(apiRace) {
  if (!apiRace) return [];

  // Open5e uses traits or racial_traits; SRD uses traits array
  const traitsSource = apiRace.traits ?? apiRace.racial_traits;
  if (!traitsSource) return [];

  // Handle string format (Open5e: "**_Trait Name._** Description...")
  if (typeof traitsSource === 'string' && traitsSource.trim()) {
    return [
      {
        name: 'Racial Traits',
        description: traitsSource.trim(),
        index: 'racial-traits',
      },
    ];
  }

  // Handle array format
  let traitsArray = [];
  if (Array.isArray(traitsSource)) {
    traitsArray = traitsSource.filter((t) => t != null);
  } else if (typeof traitsSource === 'object') {
    traitsArray = Object.entries(traitsSource)
      .filter(([, v]) => v != null)
      .map(([key, value]) => ({
        name: key,
        desc: typeof value === 'string' ? value : extractDescText(value),
      }));
  }

  return traitsArray
    .map((trait) => {
      // Trait might be a string in some APIs
      if (typeof trait === 'string') {
        return { name: 'Racial Trait', description: trait, index: 'trait' };
      }
      if (!trait || typeof trait !== 'object') {
        return { name: 'Unknown Trait', description: '', index: 'unknown' };
      }

      // Reference format (SRD: has url, needs fetch)
      if (trait.url) {
        return {
          name:
            trait.name ||
            trait.index?.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) ||
            'Unknown Trait',
          description: 'Trait description not loaded (reference)',
          index: trait.index ?? trait.slug,
        };
      }

      // Full object with description
      const description = extractDescText(trait.desc ?? trait.description ?? trait.desc_text);

      return {
        name: trait.name || 'Unknown Trait',
        description: description || '',
        index: trait.index ?? trait.slug ?? 'trait',
      };
    })
    .filter((t) => t && (t.name || t.description));
}

/** Strip level qualifiers for dedup. "Mystic Arcanum (7th level) (Level 13)" -> "mystic arcanum" */
function normalizeFeatureKey(name) {
  return (name || '')
    .replace(/\s*\(\d+(?:st|nd|rd|th)\s+level\)/gi, '')
    .replace(/\s*\(Level\s+\d+\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Remove duplicate features by name, keeping the first occurrence.
 * E.g. "Ability Score Improvement" at levels 4, 8, 12, 16, 19 -> keep only one.
 * "Mystic Arcanum (7th level)", "Mystic Arcanum (8th level)" -> keep only one.
 * @param {Array<{ name?: string }>} features - Array of feature objects
 * @returns {Array<{ name?: string }>} Deduplicated array
 */
export function deduplicateFeaturesByName(features) {
  if (!Array.isArray(features)) return [];
  const seen = new Set();
  return features.filter((f) => {
    const name = (f?.name ?? '').trim();
    if (!name) return true;
    const key = normalizeFeatureKey(name);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Extract features from API class response, filtered by level
 * @param {Object} apiClass - Full class object from API
 * @param {number} level - Character level to filter features
 * @returns {Array<Object>} Array of feature objects with name, description, and level
 */
export function extractClassFeatures(apiClass, level = 1) {
  if (!apiClass) return [];

  // Handle case where class_levels might be a URL string (should be fetched separately)
  // or might not be an array yet
  if (!apiClass.class_levels || !Array.isArray(apiClass.class_levels)) {
    return [];
  }

  const features = [];
  const maxLevel = Math.min(level || 1, 20);

  // Iterate through class levels up to character level only
  // Optimize by only processing levels up to the character's level
  for (let i = 1; i <= maxLevel; i++) {
    const classLevel = apiClass.class_levels.find((cl) => cl.level === i);
    if (classLevel && classLevel.features && Array.isArray(classLevel.features)) {
      // Limit processing to avoid performance issues with many features
      classLevel.features.slice(0, 50).forEach((feature) => {
        // Some features are references, others are full objects
        if (feature.url) {
          features.push({
            name:
              feature.name ||
              feature.index?.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) ||
              'Unknown Feature',
            description: 'Feature description not loaded (reference)',
            level: i,
            index: feature.index,
          });
        } else {
          features.push({
            name: feature.name || 'Unknown Feature',
            description: feature.desc
              ? Array.isArray(feature.desc)
                ? feature.desc.join(' ')
                : feature.desc
              : '',
            level: i,
            index: feature.index,
          });
        }
      });
    }
  }

  return features;
}

/**
 * Extract features from API subclass response, filtered by level
 * Handles both SRD API format (subclass_levels array) and Open5e format (desc string/text)
 * @param {Object} apiSubclass - Full subclass object from API
 * @param {number} level - Character level to filter features
 * @returns {Array<Object>} Array of feature objects with name, description, and level
 */
export function extractSubclassFeatures(apiSubclass, level = 1) {
  if (!apiSubclass) return [];

  // Try SRD API format first (subclass_levels array)
  if (apiSubclass.subclass_levels && Array.isArray(apiSubclass.subclass_levels)) {
    const features = [];
    const maxLevel = Math.min(level || 1, 20);

    // Iterate through subclass levels up to character level only
    // Subclasses typically start at level 3, but some features might be at other levels
    for (let i = 1; i <= maxLevel; i++) {
      const subclassLevel = apiSubclass.subclass_levels.find((sl) => sl.level === i);
      if (subclassLevel && subclassLevel.features && Array.isArray(subclassLevel.features)) {
        // Limit processing to avoid performance issues with many features
        subclassLevel.features.slice(0, 50).forEach((feature) => {
          if (feature.url) {
            features.push({
              name:
                feature.name ||
                feature.index?.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) ||
                'Unknown Feature',
              description: 'Feature description not loaded (reference)',
              level: i,
              index: feature.index,
            });
          } else {
            features.push({
              name: feature.name || 'Unknown Feature',
              description: feature.desc
                ? Array.isArray(feature.desc)
                  ? feature.desc.join(' ')
                  : feature.desc
                : '',
              level: i,
              index: feature.index,
            });
          }
        });
      }
    }

    return features;
  }

  // Open5e format: features are described in the 'desc' field (string or array)
  // Try to parse feature names from markdown-like headers (### Feature Name)
  if (apiSubclass.desc) {
    const descText = Array.isArray(apiSubclass.desc)
      ? apiSubclass.desc.join('\n\n')
      : apiSubclass.desc;

    // Split by markdown headers (### or ##) to extract individual features
    const featureSections = descText.split(/\n\s*###?\s+/).filter((section) => section.trim());

    if (featureSections.length > 1) {
      // First section is usually intro text, skip it
      return featureSections
        .slice(1)
        .map((section) => {
          const lines = section.split('\n').filter((line) => line.trim());
          const name = lines[0]?.trim() || 'Unknown Feature';
          const description = lines.slice(1).join(' ').trim();

          // Try to extract level from feature name (e.g., "Sculpt Spells (2nd Level)")
          let featureLevel = 3; // Default to 3 (when subclasses start)
          const levelMatch =
            name.match(/\((\d+)(?:st|nd|rd|th)\s+level\)/i) || name.match(/level\s+(\d+)/i);
          if (levelMatch) {
            featureLevel = parseInt(levelMatch[1]);
          }

          return {
            name: name,
            description: description || descText, // Fallback to full desc if no description extracted
            level: featureLevel,
            index: name.toLowerCase().replace(/\s+/g, '-'),
          };
        })
        .filter((f) => level >= f.level); // Filter by character level
    } else {
      // No markdown headers - treat entire desc as a single feature
      // Try to extract feature name from start of text
      const lines = descText.split('\n').filter((line) => line.trim());
      const firstLine = lines[0] || '';

      return [
        {
          name: apiSubclass.name || 'Subclass Features',
          description: descText,
          level: 3, // Subclasses start at level 3
          index:
            apiSubclass.slug ||
            apiSubclass.name?.toLowerCase().replace(/\s+/g, '-') ||
            'subclass-features',
        },
      ];
    }
  }

  // Fallback: if subclass has a name but no desc or subclass_levels, return a basic feature
  if (apiSubclass.name) {
    return [
      {
        name: apiSubclass.name || 'Subclass Features',
        description: 'Features for this subclass are not available in structured format.',
        level: 3,
        index:
          apiSubclass.slug ||
          apiSubclass.name?.toLowerCase().replace(/\s+/g, '-') ||
          'subclass-features',
      },
    ];
  }

  return [];
}
