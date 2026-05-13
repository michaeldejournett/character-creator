// Custom hook for auto-applying proficiencies based on class and background

import { useEffect, useRef } from 'react';
import { getAutomaticProficiencies, getAvailableSkills } from '../utils/proficiencies';

// Hook to auto-apply proficiencies when class or background changes
export const useAutoProficiencies = (
  character,
  setCharacter,
  classProficiencies = {},
  backgroundProficiencies = {}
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

    // Store current values to prevent re-triggering
    const currentClass = character.class;
    const currentBackground = character.background;
    prevClassRef.current = currentClass;
    prevBackgroundRef.current = currentBackground;

    if (!currentClass && !currentBackground) {
      return;
    }

    const auto = getAutomaticProficiencies(character, classProficiencies, backgroundProficiencies);
    const availableSkills = getAvailableSkills(currentClass, classProficiencies);

    setCharacter((prev) => {
      const newSavingThrows = { ...prev.savingThrowProficiencies };
      const newSkills = { ...prev.skillProficiencies };
      let hasChanges = false;

      // Auto-set saving throw proficiencies from class
      auto.savingThrows.forEach((st) => {
        if (!newSavingThrows[st]) {
          newSavingThrows[st] = true;
          hasChanges = true;
        }
      });

      // Auto-set skill proficiencies from background
      auto.skills.forEach((skill) => {
        if (!newSkills[skill]) {
          newSkills[skill] = true;
          hasChanges = true;
        }
      });

      // Reset non-available skills (skills not in the new class's available list)
      Object.keys(newSkills).forEach((skill) => {
        if (
          !auto.skills.includes(skill) &&
          availableSkills.length > 0 &&
          !availableSkills.includes(skill)
        ) {
          // Only reset if it's not an automatic skill (from background)
          if (newSkills[skill] && !auto.skills.includes(skill)) {
            newSkills[skill] = false;
            hasChanges = true;
          }
        }
      });

      if (hasChanges) {
        return {
          ...prev,
          savingThrowProficiencies: newSavingThrows,
          skillProficiencies: newSkills,
        };
      }

      return prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.class, character.background]); // Removed setCharacter from deps to prevent unnecessary re-runs
};
