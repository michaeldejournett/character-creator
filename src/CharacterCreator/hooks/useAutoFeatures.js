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

  // One token per category. Changing race twice quickly starts two fetches with
  // no guaranteed completion order, so each run claims a token and discards its
  // own result if a later run has already claimed the same category.
  const runTokens = useRef({ race: 0, class: 0, subclass: 0 });
  const firstRunRef = useRef(true);

  useEffect(() => {
    const firstRun = firstRunRef.current;
    firstRunRef.current = false;

    // A restored save can carry a race or class whose features never arrived —
    // the autosave lands as soon as the selection is made, which is before the
    // fetch behind it finishes. Nothing has "changed" on that mount, so without
    // filling the gap here the sheet exports an empty Features box for the rest
    // of the session.
    const isEmpty = (list) => !Array.isArray(list) || list.length === 0;
    const raceUnfilled = firstRun && !!character.race && isEmpty(character.raceTraits);
    const classUnfilled = firstRun && !!character.class && isEmpty(character.classFeatures);
    const subclassUnfilled =
      firstRun && !!character.subclass && isEmpty(character.subclassFeatures);

    // Only run if race, class, subclass, or level actually changed
    if (
      !raceUnfilled &&
      !classUnfilled &&
      !subclassUnfilled &&
      prevRaceRef.current === character.race &&
      prevClassRef.current === character.class &&
      prevSubclassRef.current === character.subclass &&
      prevLevelRef.current === character.level
    ) {
      return;
    }

    const raceChanged = prevRaceRef.current !== character.race || raceUnfilled;
    const classChanged = prevClassRef.current !== character.class || classUnfilled;
    const subclassChanged = prevSubclassRef.current !== character.subclass || subclassUnfilled;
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

      const claimed = {
        race: needsRace ? ++runTokens.current.race : null,
        class: needsClass ? ++runTokens.current.class : null,
        subclass: needsSubclass ? ++runTokens.current.subclass : null,
      };
      const stillCurrent = (category) =>
        claimed[category] === null || claimed[category] === runTokens.current[category];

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
        : // Not re-fetched this run. Resolving to the captured character's
          // traits would write a stale value: picking a race and then a class
          // starts two runs, and the class run would put back the empty list it
          // captured before the race run finished, wiping the race traits. null
          // means "leave whatever is in state alone".
          Promise.resolve(raceChanged && !character.race ? [] : null);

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
        : Promise.resolve(classChanged && !character.class ? [] : null);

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
        : Promise.resolve(character.subclass ? null : []);

      const [raceTraitsRaw, classFeaturesRaw, subclassFeaturesRaw] = await Promise.all([
        racePromise,
        classPromise,
        subclassPromise,
      ]);

      // Deduplicate by name (e.g. Ability Score Improvement only once).
      // null is carried through: it means this run did not fetch that category.
      // Summarization happens at PDF export only.
      const dedupeOrKeep = (raw, category) =>
        raw === null || !stillCurrent(category) ? null : deduplicateFeaturesByName(raw ?? []);
      const raceTraits = dedupeOrKeep(raceTraitsRaw, 'race');
      const classFeatures = dedupeOrKeep(classFeaturesRaw, 'class');
      const subclassFeatures = dedupeOrKeep(subclassFeaturesRaw, 'subclass');

      // Only update state if something actually changed. Each category is
      // compared against live state rather than the character captured when
      // this run started, so two overlapping runs cannot undo each other.
      setCharacter((prev) => {
        const safeStringify = (arr) => {
          try {
            return JSON.stringify(arr);
          } catch {
            return '';
          }
        };
        const resolve = (next, previous) => {
          if (next === null) return { value: previous, changed: false };
          const before = Array.isArray(previous) ? previous : [];
          return {
            value: next,
            changed: before.length !== next.length || safeStringify(before) !== safeStringify(next),
          };
        };

        const race = resolve(raceTraits, prev.raceTraits);
        const cls = resolve(classFeatures, prev.classFeatures);
        const subclass = resolve(subclassFeatures, prev.subclassFeatures);

        if (race.changed || cls.changed || subclass.changed) {
          return {
            ...prev,
            raceTraits: race.value,
            classFeatures: cls.value,
            subclassFeatures: subclass.value,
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
