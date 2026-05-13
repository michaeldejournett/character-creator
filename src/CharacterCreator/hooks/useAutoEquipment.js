// Custom hook for auto-populating equipment based on class and background

import { useEffect, useRef } from 'react';
import {
  getClassStartingEquipment,
  getBackgroundStartingEquipment,
} from '../utils/equipmentHelpers';

// Hook to auto-populate equipment when class or background changes
export const useAutoEquipment = (
  character,
  setCharacter,
  fetchClassDetails = null,
  fetchBackgroundDetails = null
) => {
  // Use refs to track previous values and avoid unnecessary updates
  const prevClassRef = useRef(character.class);
  const prevBackgroundRef = useRef(character.background);

  useEffect(() => {
    // Only run if class or background actually changed
    if (
      prevClassRef.current === character.class &&
      prevBackgroundRef.current === character.background
    ) {
      return;
    }

    // Store current values immediately to prevent re-triggering
    const currentClass = character.class;
    const currentBackground = character.background;
    prevClassRef.current = currentClass;
    prevBackgroundRef.current = currentBackground;

    // Make async function to handle equipment fetching
    async function updateEquipment() {
      // Fetch new equipment first, then update state once with both removal and addition
      // Use stored values instead of character.class/background to avoid stale closures
      const promises = [];

      if (currentClass && fetchClassDetails) {
        promises.push(
          fetchClassDetails(currentClass)
            .then((classDetails) => {
              if (classDetails) {
                return getClassStartingEquipment(currentClass, classDetails);
              }
              return [];
            })
            .catch((err) => {
              console.error(`Error fetching class equipment for ${currentClass}:`, err);
              return [];
            })
        );
      } else if (currentClass) {
        promises.push(Promise.resolve(getClassStartingEquipment(currentClass)).catch(() => []));
      } else {
        promises.push(Promise.resolve([]));
      }

      if (currentBackground && fetchBackgroundDetails) {
        promises.push(
          fetchBackgroundDetails(currentBackground)
            .then((backgroundDetails) => {
              if (backgroundDetails) {
                return getBackgroundStartingEquipment(currentBackground, backgroundDetails);
              }
              return [];
            })
            .catch((err) => {
              console.error(`Error fetching background equipment for ${currentBackground}:`, err);
              return [];
            })
        );
      } else if (currentBackground) {
        promises.push(
          Promise.resolve(getBackgroundStartingEquipment(currentBackground)).catch(() => [])
        );
      } else {
        promises.push(Promise.resolve([]));
      }

      const [classEquip = [], backgroundEquip = []] = await Promise.all(promises);

      // Single state update: remove old equipment and add new equipment
      setCharacter((prev) => {
        let hasChanges = false;
        const newEquipment = [...prev.equipment];
        let goldDelta = 0;

        // First, remove old class equipment
        const classEquipmentIndices = newEquipment
          .map((item, index) => (item.source === 'class' ? index : -1))
          .filter((index) => index !== -1)
          .reverse();

        if (classEquipmentIndices.length > 0) {
          classEquipmentIndices.forEach((index) => {
            const item = newEquipment[index];
            if (item.name === 'Gold Pieces') {
              goldDelta -= item.quantity || 0;
            }
            newEquipment.splice(index, 1);
          });
          hasChanges = true;
        }

        // Remove old background equipment
        const backgroundEquipmentIndices = newEquipment
          .map((item, index) => (item.source === 'background' ? index : -1))
          .filter((index) => index !== -1)
          .reverse();

        if (backgroundEquipmentIndices.length > 0) {
          backgroundEquipmentIndices.forEach((index) => {
            const item = newEquipment[index];
            if (item.name === 'Gold Pieces') {
              goldDelta -= item.quantity || 0;
            }
            newEquipment.splice(index, 1);
          });
          hasChanges = true;
        }

        // Now add new class equipment
        if (classEquip && classEquip.length > 0) {
          classEquip.forEach((item) => {
            if (item.name === 'Gold Pieces') {
              goldDelta += item.quantity || 0;
              hasChanges = true;
            } else {
              const existingIndex = item.id
                ? newEquipment.findIndex((eq) => eq.id === item.id)
                : newEquipment.findIndex((eq) => eq.name === item.name && eq.source === 'class');

              if (existingIndex < 0) {
                newEquipment.push({ ...item });
                hasChanges = true;
              }
            }
          });
        }

        // Add new background equipment
        if (backgroundEquip && backgroundEquip.length > 0) {
          backgroundEquip.forEach((item) => {
            if (item.name === 'Gold Pieces') {
              goldDelta += item.quantity || 0;
              hasChanges = true;
            } else {
              const existingIndex = item.id
                ? newEquipment.findIndex((eq) => eq.id === item.id)
                : newEquipment.findIndex(
                    (eq) => eq.name === item.name && eq.source === 'background'
                  );

              if (existingIndex < 0) {
                newEquipment.push({ ...item });
                hasChanges = true;
              }
            }
          });
        }

        // Update character with new equipment and currency
        if (hasChanges || goldDelta !== 0) {
          const newCurrency = { ...prev.currency };
          if (goldDelta !== 0) {
            newCurrency.gp = Math.max(0, (prev.currency.gp || 0) + goldDelta);
          }
          return { ...prev, equipment: newEquipment, currency: newCurrency };
        }

        return prev;
      });
    }

    // Wrap in try-catch to prevent crashes
    try {
      updateEquipment();
    } catch (error) {
      console.error('Error in useAutoEquipment:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.class, character.background]); // Removed setCharacter and fetch functions from deps to prevent unnecessary re-runs
};
