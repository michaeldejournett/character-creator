// React Hook for fetching and managing D&D 5e SRD API data

import { useState, useEffect, useCallback } from 'react';
import {
  fetchClasses,
  fetchRaces,
  fetchBackgrounds,
  fetchAllWeaponDetails,
  fetchAllArmorDetails,
  fetchSpells,
  fetchFeats,
} from '../../services/dnd5eApi';
import {
  transformWeapon,
  transformArmor,
  normalizeRaceName,
  normalizeClassName,
  normalizeBackgroundName,
} from '../utils/apiDataTransformers';

const INITIAL_LOADING = {
  classes: true,
  races: true,
  backgrounds: true,
  weapons: true,
  armor: true,
  spells: true,
  feats: true,
};

/**
 * Custom hook to fetch all D&D 5e data from the SRD API.
 * Each resource section updates state independently so the UI becomes
 * interactive as soon as the fast sections (classes/races/backgrounds) resolve,
 * without waiting for slow sections (spells, weapons) to finish.
 */
const NO_SECTION_ERRORS = {
  classes: false,
  races: false,
  backgrounds: false,
  weapons: false,
  armor: false,
  spells: false,
  feats: false,
};

export function useDnd5eData() {
  const [loading, setLoading] = useState(INITIAL_LOADING);
  const [sectionErrors, setSectionErrors] = useState(NO_SECTION_ERRORS);
  const [data, setData] = useState({
    races: [],
    classes: [],
    backgrounds: [],
    weapons: [],
    armor: [],
    spells: [],
    feats: [],
    classDetails: {},
    backgroundDetails: {},
    raceDetails: {},
    subclassDetails: {},
    _rawClasses: [],
    _rawRaces: [],
    _rawBackgrounds: [],
  });

  const setSection = useCallback((section, value) => {
    setData((prev) => ({ ...prev, ...value }));
    setLoading((prev) => ({ ...prev, [section]: false }));
  }, []);

  /**
   * Run one section's loader. Each section tracks its own loading and error
   * state so a failed section can be retried without reloading the rest.
   */
  const loadSection = useCallback(
    (section) => {
      setLoading((prev) => ({ ...prev, [section]: true }));
      setSectionErrors((prev) => ({ ...prev, [section]: false }));

      const fail = (err) => {
        console.error(`Loading ${section} failed:`, err);
        setSectionErrors((prev) => ({ ...prev, [section]: true }));
        setSection(section, {});
      };

      switch (section) {
        case 'classes':
          fetchClasses()
            .then((res) => {
              const raw = Array.isArray(res) ? res : res.results || [];
              setSection('classes', { classes: raw.map(normalizeClassName), _rawClasses: raw });
            })
            .catch(fail);
          break;
        case 'races':
          fetchRaces()
            .then((res) => {
              const raw = Array.isArray(res) ? res : res.results || [];
              const races = [...new Set(raw.map(normalizeRaceName).filter(Boolean))];
              setSection('races', { races, _rawRaces: raw });
            })
            .catch(fail);
          break;
        case 'backgrounds':
          fetchBackgrounds()
            .then((res) => {
              const raw = Array.isArray(res) ? res : res.results || [];
              setSection('backgrounds', {
                backgrounds: raw.map(normalizeBackgroundName),
                _rawBackgrounds: raw,
              });
            })
            .catch(fail);
          break;
        case 'weapons':
          fetchAllWeaponDetails()
            .then((res) =>
              setSection('weapons', { weapons: res.map(transformWeapon).filter(Boolean) })
            )
            .catch(fail);
          break;
        case 'armor':
          fetchAllArmorDetails()
            .then((res) => setSection('armor', { armor: res.map(transformArmor).filter(Boolean) }))
            .catch(fail);
          break;
        case 'spells':
          Promise.all([fetchSpells(), import('../utils/spellHelpers')])
            .then(([spellsRes, { transformSpell }]) =>
              setSection('spells', { spells: spellsRes.map(transformSpell).filter(Boolean) })
            )
            .catch(fail);
          break;
        case 'feats':
          fetchFeats()
            .then((featsRes) => setSection('feats', { feats: featsRes || [] }))
            .catch(fail);
          break;
        default:
          break;
      }
    },
    [setSection]
  );

  /** Retry every section currently marked as failed. */
  const retryFailedSections = useCallback(() => {
    Object.entries(sectionErrors)
      .filter(([, failed]) => failed)
      .forEach(([section]) => loadSection(section));
  }, [sectionErrors, loadSection]);

  useEffect(() => {
    Object.keys(INITIAL_LOADING).forEach(loadSection);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── On-demand detail fetchers with in-memory cache ──────────────────────────

  const fetchClassDetails = useCallback(
    async (className) => {
      if (!className) return null;
      const normalizedName = className.toLowerCase().replace(/\s+/g, '-');
      if (data.classDetails[normalizedName]) return data.classDetails[normalizedName];

      try {
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );
        if (!rawClass) return null;

        const { fetchClassDetails: api } = await import('../../services/dnd5eApi');
        const classSlug = rawClass.slug || rawClass.name.toLowerCase().replace(/\s+/g, '-');
        const classDetails = await api(classSlug);

        setData((prev) => ({
          ...prev,
          classDetails: { ...prev.classDetails, [normalizedName]: classDetails },
        }));
        return classDetails;
      } catch (err) {
        console.error(`Error fetching class details for ${className}:`, err);
        return null;
      }
    },
    [data._rawClasses, data.classDetails]
  );

  const fetchBackgroundDetails = useCallback(
    async (backgroundName) => {
      if (!backgroundName) return null;
      const normalizedName = backgroundName.toLowerCase().replace(/\s+/g, '-');
      if (data.backgroundDetails[normalizedName]) return data.backgroundDetails[normalizedName];

      try {
        const rawBackground = data._rawBackgrounds?.find(
          (b) => normalizeBackgroundName(b).toLowerCase() === backgroundName.toLowerCase()
        );
        if (!rawBackground) return null;

        const { fetchBackgroundDetails: api } = await import('../../services/dnd5eApi');
        const backgroundSlug =
          rawBackground.slug || rawBackground.name.toLowerCase().replace(/\s+/g, '-');
        const backgroundDetails = await api(backgroundSlug);

        setData((prev) => ({
          ...prev,
          backgroundDetails: { ...prev.backgroundDetails, [normalizedName]: backgroundDetails },
        }));
        return backgroundDetails;
      } catch (err) {
        console.error(`Error fetching background details for ${backgroundName}:`, err);
        return null;
      }
    },
    [data._rawBackgrounds, data.backgroundDetails]
  );

  const fetchRaceDetails = useCallback(
    async (raceName) => {
      if (!raceName) return null;
      const normalizedName = raceName.toLowerCase().replace(/\s+/g, '-');
      if (data.raceDetails[normalizedName]) return data.raceDetails[normalizedName];

      try {
        const rawRace = data._rawRaces?.find(
          (r) => normalizeRaceName(r).toLowerCase() === raceName.toLowerCase()
        );
        if (!rawRace) return null;

        const { fetchRaceDetails: api } = await import('../../services/dnd5eApi');
        const raceSlug = rawRace.slug || rawRace.name.toLowerCase().replace(/\s+/g, '-');
        const raceDetails = await api(raceSlug);

        setData((prev) => ({
          ...prev,
          raceDetails: { ...prev.raceDetails, [normalizedName]: raceDetails },
        }));
        return raceDetails;
      } catch (err) {
        console.error(`Error fetching race details for ${raceName}:`, err);
        return null;
      }
    },
    [data._rawRaces, data.raceDetails]
  );

  const getClassSubclasses = useCallback(
    async (className) => {
      if (!className) return [];
      try {
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );
        if (!rawClass) return [];

        const classDetails = await fetchClassDetails(className);
        if (!classDetails?.archetypes || !Array.isArray(classDetails.archetypes)) return [];
        return classDetails.archetypes;
      } catch (err) {
        console.error(`Error getting subclasses for ${className}:`, err);
        return [];
      }
    },
    [fetchClassDetails, data._rawClasses]
  );

  const fetchSubclassDetails = useCallback(
    async (className, subclassName) => {
      if (!className || !subclassName) return null;
      const cacheKey = `${className.toLowerCase()}-${subclassName.toLowerCase().replace(/\s+/g, '-')}`;
      if (data.subclassDetails[cacheKey]) return data.subclassDetails[cacheKey];

      try {
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );
        if (!rawClass) return null;

        const classSlug = rawClass.slug || rawClass.name.toLowerCase().replace(/\s+/g, '-');
        const { fetchSubclassDetails: api } = await import('../../services/dnd5eApi');
        const subclassDetails = await api(
          classSlug,
          subclassName.toLowerCase().replace(/\s+/g, '-')
        );

        setData((prev) => ({
          ...prev,
          subclassDetails: { ...prev.subclassDetails, [cacheKey]: subclassDetails },
        }));
        return subclassDetails;
      } catch (err) {
        console.error(`Error fetching subclass details for ${className} ${subclassName}:`, err);
        return null;
      }
    },
    [data._rawClasses, data.subclassDetails]
  );

  return {
    loading,
    sectionErrors,
    retryFailedSections,
    data,
    fetchClassDetails,
    fetchBackgroundDetails,
    fetchRaceDetails,
    getClassSubclasses,
    fetchSubclassDetails,
  };
}
