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

/**
 * Custom hook to fetch all D&D 5e data from the SRD API
 * @returns {Object} { loading, error, data }
 */
export function useDnd5eData() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({
    races: [],
    classes: [],
    backgrounds: [],
    weapons: [],
    armor: [],
    spells: [],
    feats: [],
    classDetails: {}, // Cache for class details by index
    backgroundDetails: {}, // Cache for background details by index
    raceDetails: {}, // Cache for race details by index
    subclassDetails: {}, // Cache for subclass details by index
  });

  useEffect(() => {
    async function fetchAllData() {
      try {
        setLoading(true);
        setError(null);

        // Fetch ALL data in parallel - no dependencies between these fetches
        // Also preload spellHelpers module so it's ready when we need transformSpell
        const [
          classesRes,
          racesRes,
          backgroundsRes,
          weaponsRes,
          armorsRes,
          spellsRes,
          featsRes,
          spellHelpersModule,
        ] = await Promise.all([
          fetchClasses(),
          fetchRaces(),
          fetchBackgrounds(),
          fetchAllWeaponDetails(),
          fetchAllArmorDetails(),
          fetchSpells(),
          fetchFeats(),
          import('../utils/spellHelpers'),
        ]);
        const { transformSpell } = spellHelpersModule;

        // Transform basic lists to simple name arrays for dropdowns
        const classes = (Array.isArray(classesRes) ? classesRes : classesRes.results || []).map(
          (c) => normalizeClassName(c)
        );
        const races = (Array.isArray(racesRes) ? racesRes : racesRes.results || []).map((r) =>
          normalizeRaceName(r)
        );
        const backgrounds = (
          Array.isArray(backgroundsRes) ? backgroundsRes : backgroundsRes.results || []
        ).map((b) => normalizeBackgroundName(b));

        // Transform weapons, armor, and spells to internal formats
        const weapons = weaponsRes.map(transformWeapon).filter(Boolean);
        const armor = armorsRes.map(transformArmor).filter(Boolean);
        const spells = spellsRes.map(transformSpell).filter(Boolean);

        setData({
          races,
          classes,
          backgrounds,
          weapons,
          armor,
          spells,
          feats: featsRes || [],
          classDetails: {},
          backgroundDetails: {},
          // Store raw API responses for detailed lookups
          _rawClasses: Array.isArray(classesRes) ? classesRes : classesRes.results || [],
          _rawRaces: Array.isArray(racesRes) ? racesRes : racesRes.results || [],
          _rawBackgrounds: Array.isArray(backgroundsRes)
            ? backgroundsRes
            : backgroundsRes.results || [],
        });

        setLoading(false);
      } catch (err) {
        console.error('Error fetching D&D 5e data:', err);
        setError(err);
        setLoading(false);
      }
    }

    fetchAllData();
  }, []);

  /**
   * Fetch detailed class information (proficiencies, starting equipment)
   * Results are cached in data.classDetails
   */
  const fetchClassDetails = useCallback(
    async (className) => {
      if (!className) return null;

      // Check cache first
      const normalizedName = className.toLowerCase().replace(/\s+/g, '-');
      if (data.classDetails && data.classDetails[normalizedName]) {
        return data.classDetails[normalizedName];
      }

      try {
        // Find class slug from raw data (Open5e uses slug instead of index)
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );

        if (!rawClass) return null;

        // Fetch class details using slug
        const { fetchClassDetails } = await import('../../services/dnd5eApi');
        const classSlug = rawClass.slug || rawClass.name.toLowerCase().replace(/\s+/g, '-');
        const classDetails = await fetchClassDetails(classSlug);

        // Update cache
        setData((prev) => ({
          ...prev,
          classDetails: {
            ...(prev.classDetails || {}),
            [normalizedName]: classDetails,
          },
        }));

        return classDetails;
      } catch (err) {
        console.error(`Error fetching class details for ${className}:`, err);
        return null;
      }
    },
    [data._rawClasses]
  );

  /**
   * Fetch detailed background information (proficiencies, starting equipment)
   * Results are cached in data.backgroundDetails
   */
  const fetchBackgroundDetails = useCallback(
    async (backgroundName) => {
      if (!backgroundName) return null;

      // Check cache first
      const normalizedName = backgroundName.toLowerCase().replace(/\s+/g, '-');
      if (data.backgroundDetails && data.backgroundDetails[normalizedName]) {
        return data.backgroundDetails[normalizedName];
      }

      try {
        // Find background slug from raw data (Open5e uses slug instead of index)
        const rawBackground = data._rawBackgrounds?.find(
          (b) => normalizeBackgroundName(b).toLowerCase() === backgroundName.toLowerCase()
        );

        if (!rawBackground) return null;

        // Fetch background details using slug
        const { fetchBackgroundDetails } = await import('../../services/dnd5eApi');
        const backgroundSlug =
          rawBackground.slug || rawBackground.name.toLowerCase().replace(/\s+/g, '-');
        const backgroundDetails = await fetchBackgroundDetails(backgroundSlug);

        // Update cache
        setData((prev) => ({
          ...prev,
          backgroundDetails: {
            ...(prev.backgroundDetails || {}),
            [normalizedName]: backgroundDetails,
          },
        }));

        return backgroundDetails;
      } catch (err) {
        console.error(`Error fetching background details for ${backgroundName}:`, err);
        return null;
      }
    },
    [data._rawBackgrounds]
  );

  /**
   * Fetch detailed race information (traits, abilities)
   * Results are cached in data.raceDetails
   */
  const fetchRaceDetails = useCallback(
    async (raceName) => {
      if (!raceName) return null;

      // Check cache first
      const normalizedName = raceName.toLowerCase().replace(/\s+/g, '-');
      if (data.raceDetails && data.raceDetails[normalizedName]) {
        return data.raceDetails[normalizedName];
      }

      try {
        // Find race slug from raw data (Open5e uses slug instead of index)
        const rawRace = data._rawRaces?.find(
          (r) => normalizeRaceName(r).toLowerCase() === raceName.toLowerCase()
        );

        if (!rawRace) return null;

        // Fetch race details using slug
        const { fetchRaceDetails: fetchRaceDetailsApi } =
          await import('../../services/dnd5eApi');
        const raceSlug = rawRace.slug || rawRace.name.toLowerCase().replace(/\s+/g, '-');
        const raceDetails = await fetchRaceDetailsApi(raceSlug);

        // Update cache
        setData((prev) => ({
          ...prev,
          raceDetails: {
            ...(prev.raceDetails || {}),
            [normalizedName]: raceDetails,
          },
        }));

        return raceDetails;
      } catch (err) {
        console.error(`Error fetching race details for ${raceName}:`, err);
        return null;
      }
    },
    [data._rawRaces]
  );

  /**
   * Get available subclasses for a class
   * Uses cached class details if available, otherwise fetches
   */
  const getClassSubclasses = useCallback(
    async (className) => {
      if (!className) return [];

      try {
        // Find class slug from raw data
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );
        if (!rawClass) {
          console.warn(`Could not find raw class data for ${className}`);
          return [];
        }

        // Fetch class details using the hook's fetchClassDetails (which handles slug conversion)
        const classDetails = await fetchClassDetails(className);
        if (!classDetails) {
          console.warn(`Could not fetch class details for ${className}`);
          return [];
        }

        // Open5e has archetypes embedded in class object
        if (!classDetails.archetypes || !Array.isArray(classDetails.archetypes)) {
          console.warn(`No archetypes found for ${className}`, classDetails);
          return [];
        }

        // Return the archetypes array (Open5e uses 'archetypes' instead of 'subclasses')
        return classDetails.archetypes || [];
      } catch (err) {
        console.error(`Error getting subclasses for ${className}:`, err);
        return [];
      }
    },
    [fetchClassDetails, data._rawClasses]
  );

  /**
   * Fetch detailed subclass information (features, levels)
   * Results are cached in data.subclassDetails
   */
  const fetchSubclassDetails = useCallback(
    async (className, subclassName) => {
      if (!className || !subclassName) return null;

      // Create composite key for cache
      const cacheKey = `${className.toLowerCase()}-${subclassName.toLowerCase().replace(/\s+/g, '-')}`;
      if (data.subclassDetails && data.subclassDetails[cacheKey]) {
        return data.subclassDetails[cacheKey];
      }

      try {
        // Open5e has archetypes embedded in class, so fetch class details
        const rawClass = data._rawClasses?.find(
          (c) => normalizeClassName(c).toLowerCase() === className.toLowerCase()
        );
        if (!rawClass) return null;

        const classSlug = rawClass.slug || rawClass.name.toLowerCase().replace(/\s+/g, '-');
        const { fetchSubclassDetails: fetchSubclassDetailsApi } =
          await import('../../services/dnd5eApi');
        const subclassDetails = await fetchSubclassDetailsApi(
          classSlug,
          subclassName.toLowerCase().replace(/\s+/g, '-')
        );

        // Update cache
        setData((prev) => ({
          ...prev,
          subclassDetails: {
            ...(prev.subclassDetails || {}),
            [cacheKey]: subclassDetails,
          },
        }));

        return subclassDetails;
      } catch (err) {
        console.error(`Error fetching subclass details for ${className} ${subclassName}:`, err);
        return null;
      }
    },
    [data._rawClasses]
  );

  return {
    loading,
    error,
    data,
    fetchClassDetails,
    fetchBackgroundDetails,
    fetchRaceDetails,
    getClassSubclasses,
    fetchSubclassDetails,
  };
}
