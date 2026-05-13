// Custom hook for auto-populating subclass spells and required cantrips

import { useEffect, useRef } from 'react';
import { extractSubclassSpells, getRequiredCantrips } from '../utils/spellHelpers';

// Hook to auto-populate subclass spells when subclass or level changes
export const useAutoSpells = (character, setCharacter, fetchSubclassDetails) => {
  const prevSubclassRef = useRef(character.subclass);
  const prevLevelRef = useRef(character.level);
  const prevClassRef = useRef(character.class);

  useEffect(() => {
    // Only run if class, subclass, or level actually changed
    if (
      prevClassRef.current === character.class &&
      prevSubclassRef.current === character.subclass &&
      prevLevelRef.current === character.level
    ) {
      return;
    }

    const classChanged = prevClassRef.current !== character.class;
    const subclassChanged = prevSubclassRef.current !== character.subclass;
    const levelChanged = prevLevelRef.current !== character.level;

    prevClassRef.current = character.class;
    prevSubclassRef.current = character.subclass;
    prevLevelRef.current = character.level;

    async function updateSubclassSpells() {
      if (!character.class || !character.subclass || !fetchSubclassDetails) {
        return;
      }

      // Remove old subclass spells when subclass changes
      if (subclassChanged) {
        setCharacter((prev) => ({
          ...prev,
          spells: prev.spells ? prev.spells.filter((s) => s.source !== 'subclass') : [],
        }));
      }

      // Fetch subclass details and extract spells
      if (typeof fetchSubclassDetails === 'function') {
        try {
          const subclassDetails = await fetchSubclassDetails(character.class, character.subclass);
          if (subclassDetails) {
            const subclassSpells = extractSubclassSpells(subclassDetails);

            // Filter by character level (some subclass spells have level prerequisites)
            const availableSubclassSpells = subclassSpells.filter((spell) => {
              const reqLevel = spell.prerequisiteLevel || 1;
              return (character.level || 1) >= reqLevel;
            });

            if (availableSubclassSpells.length > 0) {
              setCharacter((prev) => {
                const currentSpells = prev.spells || [];
                // Remove existing subclass spells and add new ones
                const otherSpells = currentSpells.filter((s) => s.source !== 'subclass');
                const newSpells = [...otherSpells, ...availableSubclassSpells];

                // Only update if spells actually changed
                const spellsChanged = JSON.stringify(currentSpells) !== JSON.stringify(newSpells);
                if (spellsChanged) {
                  return { ...prev, spells: newSpells };
                }
                return prev;
              });
            }
          }
        } catch (error) {
          console.error(
            `Failed to fetch subclass spells for ${character.class} ${character.subclass}:`,
            error
          );
        }
      }
    }

    try {
      updateSubclassSpells();
    } catch (error) {
      console.error('Error in useAutoSpells:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.class, character.subclass, character.level]);
};
