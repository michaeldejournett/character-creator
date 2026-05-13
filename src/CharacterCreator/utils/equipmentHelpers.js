// D&D 5e Equipment Helper Utilities

import { extractClassStartingEquipment } from './apiDataTransformers';
import { fetchClassDetails } from '../../services/dnd5eApi';
import { extractBackgroundStartingEquipment } from './apiDataTransformers';
import { fetchBackgroundDetails } from '../../services/dnd5eApi';

// Cache for class equipment
const classEquipmentCache = new Map();

// Get class starting equipment from API
export const getClassStartingEquipment = async (className, classDetails = null) => {
  if (!className) return [];

  // Check cache
  if (classEquipmentCache.has(className)) {
    return classEquipmentCache.get(className);
  }

  try {
    let details = classDetails;
    if (!details) {
      // Fetch class details if not provided
      // This will be called from the hook which has the data already
      details = await fetchClassDetails(className.toLowerCase().replace(/\s+/g, '-'));
    }

    if (!details) return [];

    const equipment = extractClassStartingEquipment(details);
    classEquipmentCache.set(className, equipment);
    return equipment;
  } catch (error) {
    console.error(`Error fetching class starting equipment for ${className}:`, error);
    return [];
  }
};

// Cache for background equipment
const backgroundEquipmentCache = new Map();

// Get background starting equipment from API
export const getBackgroundStartingEquipment = async (backgroundName, backgroundDetails = null) => {
  if (!backgroundName) return [];

  // Check cache
  if (backgroundEquipmentCache.has(backgroundName)) {
    return backgroundEquipmentCache.get(backgroundName);
  }

  try {
    let details = backgroundDetails;
    if (!details) {
      // Fetch background details if not provided
      details = await fetchBackgroundDetails(backgroundName.toLowerCase().replace(/\s+/g, '-'));
    }

    if (!details) return [];

    const equipment = extractBackgroundStartingEquipment(details);
    backgroundEquipmentCache.set(backgroundName, equipment);
    return equipment;
  } catch (error) {
    console.error(`Error fetching background starting equipment for ${backgroundName}:`, error);
    return [];
  }
};

// Create empty equipment item
export const createEmptyEquipmentItem = () => ({
  id: '',
  name: '',
  quantity: 1,
  source: 'custom',
  custom: true,
});
