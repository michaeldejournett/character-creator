// Custom hook for auto-populating features and traits based on race, class, and subclass

import { useEffect, useRef } from 'react';
import {
  extractRaceTraits,
  extractClassFeatures,
  extractSubclassFeatures,
  deduplicateFeaturesByName,
} from '../utils/apiDataTransformers';

// Import fetch functions dynamically to avoid circular dependencies
async function fetchFeatureDetails(featureIndex) {
  const { fetchFeatureDetails: fetchFn } = await import('../../services/dnd5eApi');
  return fetchFn(featureIndex);
}

async function fetchTraitDetails(traitIndex) {
  const { fetchTraitDetails: fetchFn } = await import('../../services/dnd5eApi');
  return fetchFn(traitIndex);
}

async function throttleBatch(items, fetchFn, batchSize = 5, delayMs = 200) {
  const { throttleBatch: batchFn } = await import('../../services/dnd5eApi');
  return batchFn(items, fetchFn, batchSize, delayMs);
}

// Hook to auto-populate features/traits when race, class, subclass, or level changes
export const useAutoFeatures = (
  character,
  setCharacter,
  fetchRaceDetails,
  fetchClassDetails,
  fetchSubclassDetails
) => {
  // Use refs to track previous values and avoid unnecessary updates
  const prevRaceRef = useRef(character.race);
  const prevClassRef = useRef(character.class);
  const prevSubclassRef = useRef(character.subclass);
  const prevLevelRef = useRef(character.level);

  useEffect(() => {
    // Only run if race, class, subclass, or level actually changed
    if (
      prevRaceRef.current === character.race &&
      prevClassRef.current === character.class &&
      prevSubclassRef.current === character.subclass &&
      prevLevelRef.current === character.level
    ) {
      return;
    }

    const raceChanged = prevRaceRef.current !== character.race;
    const classChanged = prevClassRef.current !== character.class;
    const subclassChanged = prevSubclassRef.current !== character.subclass;
    const levelChanged = prevLevelRef.current !== character.level;

    prevRaceRef.current = character.race;
    prevClassRef.current = character.class;
    prevSubclassRef.current = character.subclass;
    prevLevelRef.current = character.level;

    // Make async function to handle feature fetching
    // Run race, class, and subclass fetches in parallel when multiple need updating
    async function updateFeatures() {
      const needsRace =
        raceChanged && character.race && fetchRaceDetails && typeof fetchRaceDetails === 'function';
      const needsClass =
        (classChanged || levelChanged) &&
        character.class &&
        fetchClassDetails &&
        typeof fetchClassDetails === 'function';
      const needsSubclass =
        (subclassChanged || (levelChanged && character.subclass)) &&
        character.class &&
        character.subclass &&
        fetchSubclassDetails &&
        typeof fetchSubclassDetails === 'function';

      const racePromise = needsRace
        ? (async () => {
            try {
              const raceDetails = await fetchRaceDetails(character.race);
              if (!raceDetails) return [];
              const extracted = extractRaceTraits(raceDetails);
              let raceTraits = Array.isArray(extracted) ? extracted : [];
              const referencedTraits = raceTraits.filter(
                (t) => t.description === 'Trait description not loaded (reference)' && t.index
              );
              if (referencedTraits.length > 0) {
                const traitIndices = referencedTraits.map((t) => t.index).filter(Boolean);
                const traitDetails = await throttleBatch(traitIndices, fetchTraitDetails, 5, 200);
                raceTraits = raceTraits.map((trait) => {
                  if (
                    trait.description === 'Trait description not loaded (reference)' &&
                    trait.index
                  ) {
                    const details = traitDetails.find(
                      (td) =>
                        td &&
                        (td.index === trait.index ||
                          td.name?.toLowerCase() === trait.name?.toLowerCase())
                    );
                    if (details) {
                      const desc = details.desc
                        ? Array.isArray(details.desc)
                          ? details.desc.join(' ')
                          : details.desc
                        : '';
                      return { ...trait, description: desc || trait.description };
                    }
                  }
                  return trait;
                });
              }
              return raceTraits;
            } catch (error) {
              console.error(`Failed to fetch race traits for ${character.race}:`, error);
              return [];
            }
          })()
        : Promise.resolve(Array.isArray(character.raceTraits) ? character.raceTraits : []);

      const classPromise = needsClass
        ? (async () => {
            try {
              const classDetails = await fetchClassDetails(character.class);
              if (!classDetails) return [];
              const extracted = extractClassFeatures(classDetails, character.level || 1);
              let classFeatures = Array.isArray(extracted) ? extracted : [];
              const referencedFeatures = classFeatures.filter(
                (f) => f.description === 'Feature description not loaded (reference)' && f.index
              );
              if (referencedFeatures.length > 0) {
                const featureIndices = referencedFeatures.map((f) => f.index).filter(Boolean);
                const featureDetails = await throttleBatch(
                  featureIndices,
                  fetchFeatureDetails,
                  5,
                  200
                );
                classFeatures = classFeatures.map((feature) => {
                  if (
                    feature.description === 'Feature description not loaded (reference)' &&
                    feature.index
                  ) {
                    const details = featureDetails.find(
                      (fd) =>
                        fd &&
                        (fd.index === feature.index ||
                          fd.name?.toLowerCase() === feature.name?.toLowerCase())
                    );
                    if (details) {
                      const desc = details.desc
                        ? Array.isArray(details.desc)
                          ? details.desc.join(' ')
                          : details.desc
                        : '';
                      return { ...feature, description: desc || feature.description };
                    }
                  }
                  return feature;
                });
              }
              return classFeatures;
            } catch (error) {
              console.error(`Failed to fetch class features for ${character.class}:`, error);
              return [];
            }
          })()
        : Promise.resolve(Array.isArray(character.classFeatures) ? character.classFeatures : []);

      const subclassPromise = needsSubclass
        ? (async () => {
            try {
              const subclassDetails = await fetchSubclassDetails(
                character.class,
                character.subclass
              );
              if (!subclassDetails) return [];
              const extracted = extractSubclassFeatures(subclassDetails, character.level || 1);
              let subclassFeatures = Array.isArray(extracted) ? extracted : [];
              const referencedFeatures = subclassFeatures.filter(
                (f) => f.description === 'Feature description not loaded (reference)' && f.index
              );
              if (referencedFeatures.length > 0) {
                const featureIndices = referencedFeatures.map((f) => f.index).filter(Boolean);
                const featureDetails = await throttleBatch(
                  featureIndices,
                  fetchFeatureDetails,
                  5,
                  200
                );
                subclassFeatures = subclassFeatures.map((feature) => {
                  if (
                    feature.description === 'Feature description not loaded (reference)' &&
                    feature.index
                  ) {
                    const details = featureDetails.find(
                      (fd) =>
                        fd &&
                        (fd.index === feature.index ||
                          fd.name?.toLowerCase() === feature.name?.toLowerCase())
                    );
                    if (details) {
                      const desc = details.desc
                        ? Array.isArray(details.desc)
                          ? details.desc.join(' ')
                          : details.desc
                        : '';
                      return { ...feature, description: desc || feature.description };
                    }
                  }
                  return feature;
                });
              }
              return subclassFeatures;
            } catch (error) {
              console.error(
                `Failed to fetch subclass features for ${character.class} ${character.subclass}:`,
                error
              );
              return [];
            }
          })()
        : Promise.resolve(
            character.subclass
              ? Array.isArray(character.subclassFeatures)
                ? character.subclassFeatures
                : []
              : []
          );

      const [raceTraitsRaw, classFeaturesRaw, subclassFeaturesRaw] = await Promise.all([
        racePromise,
        classPromise,
        subclassPromise,
      ]);

      // Deduplicate by name (e.g. Ability Score Improvement only once) - summarization happens at PDF export only
      const raceTraits = deduplicateFeaturesByName(
        Array.isArray(raceTraitsRaw) ? raceTraitsRaw : []
      );
      const classFeatures = deduplicateFeaturesByName(
        Array.isArray(classFeaturesRaw) ? classFeaturesRaw : []
      );
      const subclassFeatures = deduplicateFeaturesByName(
        Array.isArray(subclassFeaturesRaw) ? subclassFeaturesRaw : []
      );

      // Only update state if something actually changed
      setCharacter((prev) => {
        const prevRaceTraits = Array.isArray(prev.raceTraits) ? prev.raceTraits : [];
        const prevClassFeatures = Array.isArray(prev.classFeatures) ? prev.classFeatures : [];
        const prevSubclassFeatures = Array.isArray(prev.subclassFeatures)
          ? prev.subclassFeatures
          : [];

        const safeStringify = (arr) => {
          try {
            return JSON.stringify(arr);
          } catch {
            return '';
          }
        };
        const raceTraitsChanged =
          prevRaceTraits.length !== raceTraits.length ||
          safeStringify(prevRaceTraits) !== safeStringify(raceTraits);
        const classFeaturesChanged =
          prevClassFeatures.length !== classFeatures.length ||
          safeStringify(prevClassFeatures) !== safeStringify(classFeatures);
        const subclassFeaturesChanged =
          prevSubclassFeatures.length !== subclassFeatures.length ||
          safeStringify(prevSubclassFeatures) !== safeStringify(subclassFeatures);

        if (raceTraitsChanged || classFeaturesChanged || subclassFeaturesChanged) {
          return {
            ...prev,
            raceTraits,
            classFeatures,
            subclassFeatures,
          };
        }
        return prev;
      });
    }

    // Wrap in try-catch to prevent crashes from propagating
    try {
      updateFeatures();
    } catch (error) {
      console.error('Error in useAutoFeatures updateFeatures:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.race, character.class, character.subclass, character.level]); // Removed setCharacter and fetch functions from deps
};
