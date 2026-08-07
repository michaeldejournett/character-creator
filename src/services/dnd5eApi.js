// D&D 5e Hybrid API Service
// Uses Open5e for more content (subclasses, backgrounds) and SRD API for structured data
// Open5e API: https://api.open5e.com/
// SRD API: https://www.dnd5eapi.co/api/

import { cacheGet, cacheSet } from './apiCache';

const OPEN5E_BASE_URL = 'https://api.open5e.com/v1';
// The SRD API moved its endpoints under /api/2014 — the bare /api path now
// costs a 301 redirect on every request.
const SRD_API_BASE_URL = 'https://www.dnd5eapi.co/api/2014';

const FETCH_TIMEOUT_MS = 25000;

// Browsers allow roughly six connections per host. Issuing more than that does
// not make anything arrive sooner — the extra requests queue inside the browser
// where this module cannot see them, and their abort timers run down while they
// wait. Holding the limit here means a request's timeout measures the request
// rather than the length of the queue in front of it.
const MAX_IN_FLIGHT = 6;

let inFlight = 0;
const waiting = { interactive: [], background: [] };

function pump() {
  while (inFlight < MAX_IN_FLIGHT) {
    // Whatever the user is waiting on goes ahead of bulk prefetching. Without
    // this, choosing a race queues behind a hundred background detail fetches
    // and is aborted by its own timeout before it is ever sent.
    const next = waiting.interactive.shift() || waiting.background.shift();
    if (!next) return;
    inFlight++;
    next();
  }
}

function acquireSlot(priority) {
  return new Promise((resolve) => {
    (waiting[priority] || waiting.background).push(resolve);
    pump();
  });
}

/**
 * fetch with an abort timeout so a hung API request can never block the app
 * indefinitely, and with a concurrency slot so it is not sitting in the
 * browser's own queue while that timeout runs down.
 */
async function fetchWithTimeout(url, { priority = 'background' } = {}) {
  await acquireSlot(priority);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Shared fault-tolerant request pipeline:
 * fresh cache → network (with timeout, one retry on transient failure) →
 * stale cache as a last resort. 4xx responses are treated as authoritative
 * (no retry, no stale fallback) so intentional 404 probes stay cheap.
 */
async function cachedFetch(url, { label, priority = 'background' }) {
  const cached = await cacheGet(url);
  if (cached) return cached;

  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetchWithTimeout(url, { priority });
      if (!response.ok) {
        const err = new Error(`${label} request failed: ${response.status} ${response.statusText}`);
        err.status = response.status;
        // Client errors are authoritative — don't retry or serve stale data
        if (response.status >= 400 && response.status < 500) throw err;
        lastError = err;
        continue;
      }
      // Read the body before giving the slot up: until it is drained the
      // connection is still busy, so releasing early would overshoot the limit.
      const json = await response.json();
      cacheSet(url, json);
      return json;
    } catch (error) {
      if (error.status >= 400 && error.status < 500) throw error;
      lastError = error;
    } finally {
      inFlight--;
      pump();
    }
  }

  // Network down, timed out, or 5xx twice — fall back to stale cache if we have one
  const stale = await cacheGet(url, { allowStale: true });
  if (stale) {
    console.warn(`${label}: serving stale cached data for ${url} after network failure`);
    return stale;
  }
  throw lastError;
}

/**
 * Generic fetch function for Open5e API with error handling
 * Open5e API returns paginated results with {count, next, previous, results: []}
 * Responses are cached in IndexedDB — Open5e list queries take multiple
 * seconds, but the content is static.
 */
async function fetchFromOpen5e(endpoint, { priority } = {}) {
  try {
    // Pagination follows absolute `next` URLs, which must not be re-prefixed
    const requestUrl = endpoint.startsWith('http') ? endpoint : `${OPEN5E_BASE_URL}${endpoint}`;
    return await cachedFetch(requestUrl, { label: 'Open5e API', priority });
  } catch (error) {
    if (error.status !== 404) console.error(`Error fetching from Open5e ${endpoint}:`, error);
    throw error;
  }
}

/**
 * Generic fetch function for SRD API with error handling
 */
async function fetchFromSRD(endpoint, { priority } = {}) {
  try {
    return await cachedFetch(`${SRD_API_BASE_URL}${endpoint}`, { label: 'SRD API', priority });
  } catch (error) {
    if (error.status !== 404) console.error(`Error fetching from SRD API ${endpoint}:`, error);
    throw error;
  }
}

// Requests a person is sitting and waiting for, as opposed to the bulk lists
// and detail sweeps the app prefetches in the background.
const INTERACTIVE = { priority: 'interactive' };

function toAbsoluteOpen5eUrl(url) {
  return url.startsWith('http') ? url : `${OPEN5E_BASE_URL}${url}`;
}

/**
 * Read which numeric cursor parameter a `next` link advances. Open5e v1 pages
 * by `page`, but the style is read from the response rather than assumed —
 * guessing wrong silently refetches page 1 instead of advancing.
 * Returns null for opaque cursors, whose URLs can't be predicted.
 */
function readPageCursorParam(nextUrl) {
  try {
    const params = new URL(toAbsoluteOpen5eUrl(nextUrl)).searchParams;
    if (params.has('page')) return 'page';
    if (params.has('offset')) return 'offset';
  } catch {
    // Unparseable next link — fall back to following it directly
  }
  return null;
}

/**
 * Fetch all results from a paginated Open5e endpoint.
 *
 * Page 1 establishes the total `count` and the pagination style, then the
 * remaining pages are requested in parallel — these lists run to thousands of
 * rows, so following links one at a time is noticeably slow on a first visit.
 * Opaque cursors fall back to sequential following. Each page URL is cached
 * independently, so retrying after a mid-run failure only re-requests the
 * pages that never arrived.
 */
async function fetchAllPagesOpen5e(endpoint, limit = 200) {
  const sep = endpoint.includes('?') ? '&' : '?';
  const firstUrl = `${endpoint}${sep}limit=${limit}`;
  const firstPage = await fetchFromOpen5e(firstUrl);
  const allResults = [...(firstPage.results || [])];

  if (!firstPage.next || allResults.length === 0) return allResults;

  const perPage = allResults.length;
  const remaining = (firstPage.count || 0) - perPage;
  const cursorParam = remaining > 0 ? readPageCursorParam(firstPage.next) : null;

  if (cursorParam) {
    const pageCount = Math.ceil(remaining / perPage);
    const urls = [];
    for (let i = 1; i <= pageCount; i++) {
      const value = cursorParam === 'page' ? i + 1 : i * perPage;
      urls.push(`${firstUrl}&${cursorParam}=${value}`);
    }
    const pages = await Promise.all(urls.map((pageUrl) => fetchFromOpen5e(pageUrl)));
    for (const page of pages) allResults.push(...(page.results || []));
    return allResults;
  }

  let url = firstPage.next;
  const seen = new Set([toAbsoluteOpen5eUrl(firstUrl)]);
  while (url) {
    // Guard against a malformed `next` that points back at a page already read
    const absoluteUrl = toAbsoluteOpen5eUrl(url);
    if (seen.has(absoluteUrl)) break;
    seen.add(absoluteUrl);

    const data = await fetchFromOpen5e(url);
    allResults.push(...(data.results || []));
    url = data.next || null;
  }

  return allResults;
}

/**
 * Fetch all classes from Open5e (more content)
 * Returns: Array of class objects with archetypes (subclasses) embedded
 */
export async function fetchClasses() {
  return fetchAllPagesOpen5e('/classes/');
}

/**
 * Fetch details for a specific class by slug
 * Uses Open5e for the class data, then supplements with SRD API for structured data if needed
 * @param {string} classSlug - The class slug (e.g., 'fighter', 'wizard')
 * Returns: Full class object with proficiencies, archetypes, etc.
 */
export async function fetchClassDetails(classSlug) {
  // Primary: Get from Open5e (has more subclasses)
  const open5eClass = await fetchFromOpen5e(`/classes/${classSlug}/`, INTERACTIVE);

  // Try to supplement with SRD API for better structured data (starting equipment, class levels)
  try {
    const srdClass = await fetchFromSRD(`/classes/${classSlug}`, INTERACTIVE);

    // Merge: Use Open5e archetypes (more content) but SRD structured data
    if (srdClass.starting_equipment && Array.isArray(srdClass.starting_equipment)) {
      open5eClass.starting_equipment = srdClass.starting_equipment;
    }
    if (srdClass.starting_equipment_options && Array.isArray(srdClass.starting_equipment_options)) {
      open5eClass.starting_equipment_options = srdClass.starting_equipment_options;
    }
    if (
      srdClass.class_levels &&
      (Array.isArray(srdClass.class_levels) || typeof srdClass.class_levels === 'string')
    ) {
      // Handle SRD class_levels (may be URL or array)
      if (typeof srdClass.class_levels === 'string') {
        // Fetch the levels if it's a URL
        try {
          let levelsUrl = srdClass.class_levels
            .replace(/^.*\/api\/\d+\//, '/')
            .replace(/^.*\/api\//, '/');
          if (!levelsUrl.startsWith('/')) levelsUrl = '/' + levelsUrl;
          open5eClass.class_levels = await fetchFromSRD(levelsUrl);
        } catch (err) {
          console.warn(`Could not fetch class levels: ${err}`);
        }
      } else {
        open5eClass.class_levels = srdClass.class_levels;
      }
    }
  } catch (srdError) {
    // SRD API doesn't have this class or failed - that's okay, use Open5e data
    console.debug(`SRD API supplement failed for ${classSlug}, using Open5e data only`);
  }

  return open5eClass;
}

/**
 * Fetch all races from Open5e (more content)
 * Returns: Array of race objects
 */
export async function fetchRaces() {
  return fetchAllPagesOpen5e('/races/');
}

/**
 * Fetch details for a specific race by slug
 * Tries Open5e first (has more races from extended content), supplements with SRD if available
 * @param {string} raceSlug - The race slug
 */
export async function fetchRaceDetails(raceSlug) {
  // Try Open5e first - has more races from extended content (Tome of Heroes, etc.)
  try {
    const open5eRace = await fetchFromOpen5e(`/races/${raceSlug}/`, INTERACTIVE);

    // Try to supplement with SRD API for better structured traits if race exists in SRD
    // Only try for common SRD races to avoid unnecessary 404s
    const commonSRDRaces = [
      'dragonborn',
      'dwarf',
      'elf',
      'gnome',
      'half-elf',
      'half-orc',
      'halfling',
      'human',
      'tiefling',
    ];
    if (commonSRDRaces.includes(raceSlug.toLowerCase())) {
      try {
        const srdRace = await fetchFromSRD(`/races/${raceSlug}`, INTERACTIVE);
        if (srdRace.traits && Array.isArray(srdRace.traits)) {
          // SRD has structured traits array, use it
          open5eRace.traits = srdRace.traits;
        }
      } catch (srdError) {
        // SRD doesn't have this race or failed - that's okay, use Open5e data
        // Don't log error for non-SRD races
      }
    }

    return open5eRace;
  } catch (open5eError) {
    // Open5e failed, try SRD as fallback
    return await fetchFromSRD(`/races/${raceSlug}`, INTERACTIVE);
  }
}

/**
 * Fetch all backgrounds from Open5e (more content - 42+ vs 1)
 * Returns: Array of background objects
 */
export async function fetchBackgrounds() {
  return fetchAllPagesOpen5e('/backgrounds/');
}

/**
 * Fetch all spells from Open5e (comprehensive - 1435+ spells vs SRD's 319)
 * Returns: Array of spell objects
 */
export async function fetchSpells() {
  return fetchAllPagesOpen5e('/spells/');
}

/**
 * Fetch details for a specific spell by slug/index
 * Tries Open5e first (more spells), falls back to SRD
 * @param {string} spellSlug - The spell slug/index
 */
export async function fetchSpellDetails(spellSlug) {
  try {
    // Try Open5e first - has more spells
    return await fetchFromOpen5e(`/spells/${spellSlug}/`);
  } catch (error) {
    // Fallback to SRD API
    try {
      return await fetchFromSRD(`/spells/${spellSlug}`);
    } catch (srdError) {
      console.warn(`Could not fetch spell details for ${spellSlug} from any API`);
      return null;
    }
  }
}

/**
 * Fetch details for a specific background by slug
 * Uses Open5e, supplements with SRD API for structured starting equipment if available
 * @param {string} backgroundSlug - The background slug
 */
export async function fetchBackgroundDetails(backgroundSlug) {
  // Try SRD API first for structured data (has starting_equipment array)
  try {
    const srdBackground = await fetchFromSRD(`/backgrounds/${backgroundSlug}`);
    // SRD has structured equipment, use it
    return srdBackground;
  } catch (srdError) {
    // SRD doesn't have this background (non-SRD backgrounds like Taldorei)
    // Fall back to Open5e
    const open5eBackground = await fetchFromOpen5e(`/backgrounds/${backgroundSlug}/`);
    return open5eBackground;
  }
}

/**
 * Fetch all equipment (including weapons, armor, and other items)
 * Uses SRD API - Open5e doesn't have a general /equipment/ endpoint
 * Returns: Array of equipment objects
 */
export async function fetchEquipment() {
  try {
    const srdEquipment = await fetchFromSRD('/equipment');
    return srdEquipment.results || [];
  } catch (error) {
    // Open5e doesn't have a general equipment endpoint
    console.error('SRD equipment fetch failed:', error);
    return [];
  }
}

/**
 * Fetch details for a specific equipment item by slug/index
 * Tries SRD API first (better structured), falls back to Open5e
 * @param {string} equipmentSlug - The equipment slug/index
 */
export async function fetchEquipmentDetails(equipmentSlug) {
  try {
    // Try SRD first for better structured data
    return await fetchFromSRD(`/equipment/${equipmentSlug}`);
  } catch (error) {
    // Fallback to Open5e
    return await fetchFromOpen5e(`/equipment/${equipmentSlug}/`);
  }
}

/**
 * Fetch all weapons
 * Tries Open5e /weapons/ first (has more content), falls back to SRD API
 * Returns: Array of weapon objects
 */
export async function fetchWeapons() {
  try {
    // Try Open5e first - it has a dedicated /weapons/ endpoint
    const open5eWeapons = await fetchAllPagesOpen5e('/weapons/');
    return open5eWeapons;
  } catch (error) {
    // Fallback to SRD API - filter from /equipment
    console.warn('Open5e weapons fetch failed, trying SRD:', error);
    try {
      const srdEquipment = await fetchFromSRD('/equipment');
      const weapons = (srdEquipment.results || []).filter((item) => {
        const url = item.url || '';
        const index = item.index || '';
        // Filter for weapons by checking URL or index contains 'weapon'
        return url.toLowerCase().includes('weapon') || index.toLowerCase().includes('weapon');
      });
      return weapons;
    } catch (srdError) {
      console.error('Both Open5e and SRD weapon fetches failed:', srdError);
      return [];
    }
  }
}

/**
 * Fetch details for a specific weapon by slug/index
 * Tries Open5e first (has more weapons from extended content), falls back to SRD
 * @param {string} weaponSlug - The weapon slug/index
 */
export async function fetchWeaponDetails(weaponSlug) {
  try {
    // Try Open5e first - many weapons only exist there (Tome of Heroes, etc.)
    return await fetchFromOpen5e(`/weapons/${weaponSlug}/`);
  } catch (error) {
    // Fallback to SRD API for core SRD weapons
    try {
      return await fetchFromSRD(`/equipment/${weaponSlug}`);
    } catch (srdError) {
      // If both fail, try Open5e equipment endpoint as last resort
      try {
        return await fetchFromOpen5e(`/equipment/${weaponSlug}/`);
      } catch (finalError) {
        console.warn(`Could not fetch weapon details for ${weaponSlug} from any API`);
        throw finalError;
      }
    }
  }
}

/**
 * Fetch all armor
 * Uses SRD API only for better structured armor data
 * Returns: Array of armor reference objects (with index/name/url)
 */
export async function fetchArmor() {
  try {
    // SRD API equipment list - filter by URL pattern since equipment_category
    // is only available after fetching individual item details
    const allEquipment = await fetchEquipment();
    return allEquipment.filter((item) => {
      const url = item.url || '';
      const index = item.index || '';
      // Filter for armor by checking URL or index contains 'armor'
      return url.toLowerCase().includes('armor') || index.toLowerCase().includes('armor');
    });
  } catch (error) {
    console.error('SRD armor fetch failed:', error);
    return [];
  }
}

/**
 * Fetch details for a specific armor by slug/index
 * Tries SRD API first (better structured), falls back to Open5e
 * @param {string} armorSlug - The armor slug/index
 */
export async function fetchArmorDetails(armorSlug) {
  try {
    // Try SRD first for better structured data
    return await fetchFromSRD(`/equipment/${armorSlug}`);
  } catch (error) {
    // Fallback to Open5e
    try {
      return await fetchFromOpen5e(`/armor/${armorSlug}/`);
    } catch (open5eError) {
      // If both fail, try Open5e equipment endpoint
      return await fetchFromOpen5e(`/equipment/${armorSlug}/`);
    }
  }
}

/**
 * Fetch all proficiencies
 * Uses SRD API for better structured proficiency data
 * Returns: Array of proficiency objects
 */
export async function fetchProficiencies() {
  try {
    const srdProfs = await fetchFromSRD('/proficiencies');
    return srdProfs.results || [];
  } catch (error) {
    // Fallback to Open5e
    return fetchAllPagesOpen5e('/proficiencies/');
  }
}

/**
 * Fetch details for a specific proficiency by slug/index
 * Tries SRD API first (better structured), falls back to Open5e
 * @param {string} proficiencySlug - The proficiency slug/index
 */
export async function fetchProficiencyDetails(proficiencySlug) {
  try {
    return await fetchFromSRD(`/proficiencies/${proficiencySlug}`);
  } catch (error) {
    return await fetchFromOpen5e(`/proficiencies/${proficiencySlug}/`);
  }
}

/**
 * Fetch details for a specific feature by index
 * Uses SRD API for feature details
 * @param {string} featureIndex - The feature index (e.g., 'pact-magic', 'eldritch-invocations')
 */
export async function fetchFeatureDetails(featureIndex) {
  try {
    return await fetchFromSRD(`/features/${featureIndex}`, INTERACTIVE);
  } catch (error) {
    // Features might not exist in SRD if they're subclass-specific
    // Return null if not found
    return null;
  }
}

/**
 * Fetch details for a specific trait by index
 * Uses SRD API for trait details
 * @param {string} traitIndex - The trait index
 */
export async function fetchTraitDetails(traitIndex) {
  try {
    return await fetchFromSRD(`/traits/${traitIndex}`, INTERACTIVE);
  } catch (error) {
    return null;
  }
}

/**
 * Get class spell list
 * SRD API doesn't have a direct class spell list endpoint - need to derive from spell.classes
 * This function returns the spellcasting info from class details (which contains spells_known info)
 * @param {string} classSlug - The class slug
 */
export async function fetchClassSpells(classSlug) {
  try {
    const classDetails = await fetchClassDetails(classSlug);
    return classDetails?.spellcasting || null;
  } catch (error) {
    console.warn(`Could not fetch class spellcasting info for ${classSlug}:`, error);
    return null;
  }
}

/**
 * Get subclasses (archetypes) for a specific class
 * Uses Open5e (has more subclasses) - archetypes are embedded in class objects
 * @param {string} classSlug - The class slug
 * Returns: Array of archetype objects from the class details
 */
export async function fetchClassSubclasses(classSlug) {
  const classDetails = await fetchClassDetails(classSlug);
  // Open5e embeds archetypes in the class object
  return classDetails?.archetypes || [];
}

/**
 * Fetch details for a specific subclass/archetype
 * Tries SRD API first for structured data (subclass_levels), falls back to Open5e (desc string)
 * @param {string} classSlug - The class slug
 * @param {string} subclassSlug - The subclass/archetype slug
 */
export async function fetchSubclassDetails(classSlug, subclassSlug) {
  // Try SRD API first for structured subclass data (has subclass_levels with features)
  const normalizedSlug = subclassSlug
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace('school-of-', '')
    .replace('school-', '');

  try {
    const srdSubclass = await fetchFromSRD(`/subclasses/${normalizedSlug}`);
    if (srdSubclass && (srdSubclass.subclass_levels || srdSubclass.spells)) {
      // SRD returns subclass_levels as a URL string - fetch it to get the feature array
      if (typeof srdSubclass.subclass_levels === 'string') {
        try {
          let levelsUrl = srdSubclass.subclass_levels
            .replace(/^.*\/api\/\d+\//, '/')
            .replace(/^.*\/api\//, '/');
          if (!levelsUrl.startsWith('/')) levelsUrl = '/' + levelsUrl;
          srdSubclass.subclass_levels = await fetchFromSRD(levelsUrl);
        } catch (err) {
          console.warn(`Could not fetch subclass levels for ${normalizedSlug}:`, err);
        }
      }
      return srdSubclass;
    }
  } catch (srdError) {
    // SRD doesn't have this subclass - fall through to Open5e
  }

  // Fallback to Open5e - archetypes are embedded in class object
  const classDetails = await fetchClassDetails(classSlug);
  const archetype = classDetails?.archetypes?.find(
    (a) =>
      a.slug === subclassSlug ||
      a.name.toLowerCase().replace(/\s+/g, '-') === subclassSlug.toLowerCase() ||
      a.slug === subclassSlug.replace('school-of-', '').replace('school-', '')
  );
  return archetype || null;
}

/**
 * Helper function to throttle API requests by batching them
 * @param {Array} items - Array of items to process
 * @param {Function} fetchFn - Async function to call for each item
 * @param {number} batchSize - Number of items to fetch in parallel (default: 5)
 * @param {number} delayMs - Delay between batches in milliseconds (default: 200)
 */
export async function throttleBatch(items, fetchFn, batchSize = 5, delayMs = 200) {
  const results = [];

  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map((item) =>
        fetchFn(item).catch((err) => {
          console.warn(`Failed to fetch ${item}:`, err);
          return null;
        })
      )
    );
    results.push(...batchResults);

    // Delay between batches to avoid rate limiting (except for last batch)
    if (i + batchSize < items.length) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  return results.filter((r) => r !== null);
}

/**
 * Fetch all weapon details in batches
 * If no slugs provided, fetches all weapons first, then their details
 */
export async function fetchAllWeaponDetails(weaponSlugs = []) {
  if (weaponSlugs.length === 0) {
    // Fetch weapon list first, then fetch details
    const weapons = await fetchWeapons();
    weaponSlugs = weapons
      .map((w) => w.index || w.slug || w.name?.toLowerCase().replace(/\s+/g, '-'))
      .filter(Boolean);
  }
  if (weaponSlugs.length === 0) return [];
  return throttleBatch(weaponSlugs, fetchWeaponDetails);
}

/**
 * Fetch all armor details in batches
 * If no slugs provided, fetches all armor first, then their details
 */
export async function fetchAllArmorDetails(armorSlugs = []) {
  if (armorSlugs.length === 0) {
    // Fetch armor list first, then fetch details
    const armors = await fetchArmor();
    armorSlugs = armors
      .map((a) => a.index || a.slug || a.name?.toLowerCase().replace(/\s+/g, '-'))
      .filter(Boolean);
  }
  if (armorSlugs.length === 0) return [];
  return throttleBatch(armorSlugs, fetchArmorDetails);
}

/**
 * Hardcoded fallback feat data (common SRD feats)
 * Used when API doesn't have feats or fails
 */
const HARDCODED_FEATS = [
  {
    id: 'alert',
    name: 'Alert',
    description:
      "Always on the lookout for danger, you gain the following benefits:\n- You gain a +5 bonus to initiative.\n- You can't be surprised while you are conscious.\n- Other creatures don't gain advantage on attack rolls against you as a result of being hidden from you.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'athlete',
    name: 'Athlete',
    description:
      "You have undergone extensive physical training to gain the following benefits:\n- When you are prone, standing up uses only 5 feet of your movement speed.\n- Climbing doesn't halve your speed.\n- You can make a running long jump or a running high jump after moving only 5 feet on foot, rather than 10 feet.",
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 } },
  },
  {
    id: 'actor',
    name: 'Actor',
    description:
      'Skilled at mimicry and dramatics, you gain the following benefits:\n- Increase your Charisma score by 1, to a maximum of 20.\n- You have advantage on Deception and Performance checks when trying to pass yourself off as a different person.\n- You can mimic the speech of another person or the sounds made by other creatures. You must have heard the person speaking, or heard the creature make the sound, for at least 1 minute. A successful Wisdom (Insight) check contested by your Charisma (Deception) check allows a listener to determine that the effect is faked.',
    prerequisites: { race: [], classFeatures: [], abilities: { charisma: 13 } },
  },
  {
    id: 'charger',
    name: 'Charger',
    description:
      "When you use your action to Dash, you can use a bonus action to make one melee weapon attack or to shove a creature. If you move at least 10 feet in a straight line immediately before taking this bonus action, you either gain a +5 bonus to the attack's damage roll (if you chose to make a melee attack and hit) or push the target up to 10 feet away from you (if you chose to shove and you succeed).",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'crossbow-expert',
    name: 'Crossbow Expert',
    description:
      "Thanks to extensive practice with the crossbow, you gain the following benefits:\n- You ignore the loading quality of crossbows with which you are proficient.\n- Being within 5 feet of a hostile creature doesn't impose disadvantage on your ranged attack rolls.\n- When you use the Attack action and attack with a one-handed weapon, you can use a bonus action to attack with a hand crossbow you are holding.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'defensive-duelist',
    name: 'Defensive Duelist',
    description:
      'When you are wielding a finesse weapon with which you are proficient and another creature hits you with a melee attack, you can use your reaction to add your proficiency bonus to your AC for that attack, potentially causing the attack to miss you.',
    prerequisites: { race: [], classFeatures: [], abilities: { dexterity: 13 } },
  },
  {
    id: 'dual-wielder',
    name: 'Dual Wielder',
    description:
      "You master fighting with two weapons, gaining the following benefits:\n- You gain a +1 bonus to AC while you are wielding a separate melee weapon in each hand.\n- You can use two-weapon fighting even when the one-handed melee weapons you are wielding aren't light.\n- You can draw or stow two one-handed weapons when you would normally be able to draw or stow only one.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'dungeon-delver',
    name: 'Dungeon Delver',
    description:
      "Alert to the hidden traps and secret doors found in many dungeons, you gain the following benefits:\n- You have advantage on Wisdom (Perception) and Intelligence (Investigation) checks made to detect the presence of secret doors.\n- You have advantage on saving throws made to avoid or resist traps.\n- You have resistance to the damage dealt by traps.\n- Traveling at a fast pace doesn't impose the normal -5 penalty on your passive Wisdom (Perception) score.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'durable',
    name: 'Durable',
    description:
      'Hardy and resilient, you gain the following benefits:\n- Increase your Constitution score by 1, to a maximum of 20.\n- When you roll a Hit Die to regain hit points, the minimum number of hit points you regain from the roll equals twice your Constitution modifier (minimum of 2).',
    prerequisites: { race: [], classFeatures: [], abilities: { constitution: 13 } },
  },
  {
    id: 'elemental-adept',
    name: 'Elemental Adept',
    description:
      'When you gain this feat, choose one of the following damage types: acid, cold, fire, lightning, or thunder. Spells you cast ignore resistance to damage of the chosen type. In addition, when you roll damage for a spell you cast that deals damage of that type, you can treat any 1 on a damage die as a 2.',
    prerequisites: { race: [], classFeatures: ['spellcasting'], abilities: {} },
  },
  {
    id: 'grappler',
    name: 'Grappler',
    description:
      "You've developed the skills necessary to hold your own in close-quarters grappling. You gain the following benefits:\n- You have advantage on attack rolls against a creature you are grappling.\n- You can use your action to try to pin a creature grappled by you. To do so, make another grapple check. If you succeed, you and the creature are both restrained until the grapple ends.\n- Creatures that are one size larger than you don't automatically succeed on checks to escape your grapple.",
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 } },
  },
  {
    id: 'great-weapon-master',
    name: 'Great Weapon Master',
    description:
      "You've learned to put the weight of a weapon to your advantage, letting its momentum empower your strikes. You gain the following benefits:\n- On your turn, when you score a critical hit with a melee weapon or reduce a creature to 0 hit points with one, you can make one melee weapon attack as a bonus action.\n- Before you make a melee attack with a heavy weapon that you are proficient with, you can choose to take a -5 penalty to the attack roll. If the attack hits, you add +10 to the attack's damage.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'healer',
    name: 'Healer',
    description:
      "You are an able physician, allowing you to mend wounds quickly and get your allies back in the fight. You gain the following benefits:\n- When you use a healer's kit to stabilize a dying creature, that creature also regains 1 hit point.\n- As an action, you can spend one use of a healer's kit to tend to a creature and restore 1d6 + 4 hit points to it, plus additional hit points equal to the creature's maximum number of Hit Dice. The creature can't regain hit points from this feat again until it finishes a short or long rest.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'heavily-armored',
    name: 'Heavily Armored',
    description:
      'You have trained to master the use of heavy armor, gaining the following benefits:\n- Increase your Strength score by 1, to a maximum of 20.\n- You gain proficiency with heavy armor.',
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 }, armor: ['medium'] },
  },
  {
    id: 'heavy-armor-master',
    name: 'Heavy Armor Master',
    description:
      'You can use your armor to deflect strikes that would kill others. You gain the following benefits:\n- Increase your Strength score by 1, to a maximum of 20.\n- While you are wearing heavy armor, bludgeoning, piercing, and slashing damage that you take from nonmagical weapons is reduced by 3.',
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 }, armor: ['heavy'] },
  },
  {
    id: 'inspiring-leader',
    name: 'Inspiring Leader',
    description:
      "You can spend 10 minutes inspiring your companions, shoring up their resolve to fight. When you do so, choose up to six friendly creatures (which can include yourself) within 30 feet of you who can see or hear you and who can understand you. Each creature can gain temporary hit points equal to your level + your Charisma modifier. A creature can't gain temporary hit points from this feat again until it has finished a short or long rest.",
    prerequisites: { race: [], classFeatures: [], abilities: { charisma: 13 } },
  },
  {
    id: 'keen-mind',
    name: 'Keen Mind',
    description:
      'You have a mind that can track time, direction, and detail with uncanny precision. You gain the following benefits:\n- Increase your Intelligence score by 1, to a maximum of 20.\n- You always know which way is north.\n- You always know the number of hours left before the next sunrise or sunset.\n- You can accurately recall anything you have seen or heard within the past month.',
    prerequisites: { race: [], classFeatures: [], abilities: { intelligence: 13 } },
  },
  {
    id: 'lightly-armored',
    name: 'Lightly Armored',
    description:
      'You have trained to master the use of light armor, gaining the following benefits:\n- Increase your Strength or Dexterity score by 1, to a maximum of 20.\n- You gain proficiency with light armor.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'linguist',
    name: 'Linguist',
    description:
      "You have studied languages and codes, gaining the following benefits:\n- Increase your Intelligence score by 1, to a maximum of 20.\n- You learn three languages of your choice.\n- You can ably create written ciphers. Others can't decipher a code you create unless you teach them, they succeed on an Intelligence check (DC equal to your Intelligence score + your proficiency bonus), or they use magic to decipher it.",
    prerequisites: { race: [], classFeatures: [], abilities: { intelligence: 13 } },
  },
  {
    id: 'lucky',
    name: 'Lucky',
    description:
      "You have inexplicable luck that seems to kick in at just the right moment. You have 3 luck points. Whenever you make an attack roll, an ability check, or a saving throw, you can spend one luck point to roll an additional d20. You can choose to spend one of your luck points after you roll the die, but before the outcome is determined. You choose which of the d20s is used for the attack roll, ability check, or saving throw. You can also spend one luck point when an attack roll is made against you. Roll a d20, and then choose whether the attack uses the attacker's roll or yours. If more than one creature spends a luck point to influence the outcome of a roll, the points cancel each other out; no additional dice are rolled. You regain your expended luck points when you finish a long rest.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'mage-slayer',
    name: 'Mage Slayer',
    description:
      'You have practiced techniques useful in melee combat against spellcasters, gaining the following benefits:\n- When a creature within 5 feet of you casts a spell, you can use your reaction to make a melee weapon attack against that creature.\n- When you damage a creature that is concentrating on a spell, that creature has disadvantage on the saving throw it makes to maintain its concentration.\n- You have advantage on saving throws against spells cast by creatures within 5 feet of you.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'magic-initiate',
    name: 'Magic Initiate',
    description:
      "Choose a class: bard, cleric, druid, sorcerer, warlock, or wizard. You learn two cantrips of your choice from that class's spell list. In addition, choose one 1st-level spell from that same list. You learn that spell and can cast it at its lowest level. Once you cast it, you must finish a long rest before you can cast it again using this feat. Your spellcasting ability for these spells depends on the class you chose: Charisma for bard, sorcerer, or warlock; Wisdom for cleric or druid; or Intelligence for wizard.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'martial-adept',
    name: 'Martial Adept',
    description:
      "You have martial training that allows you to perform special combat maneuvers. You gain the following benefits:\n- You learn two maneuvers of your choice from among those available to the Battle Master archetype in the fighter class. If a maneuver you use requires your target to make a saving throw to resist the maneuver's effects, the saving throw DC equals 8 + your proficiency bonus + your Strength or Dexterity modifier (your choice).\n- You gain one superiority die, which is a d6. This die is used to fuel your maneuvers. A superiority die is expended when you use it. You regain your expended superiority die when you finish a short or long rest.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'medium-armor-master',
    name: 'Medium Armor Master',
    description:
      "You have practiced moving in medium armor to gain the following benefits:\n- Wearing medium armor doesn't impose disadvantage on your Dexterity (Stealth) checks.\n- When you wear medium armor, you can add 3, rather than 2, to your AC if you have a Dexterity of 16 or higher.",
    prerequisites: { race: [], classFeatures: [], abilities: { dexterity: 13 }, armor: ['medium'] },
  },
  {
    id: 'mobile',
    name: 'Mobile',
    description:
      "You are exceptionally speedy and agile. You gain the following benefits:\n- Your speed increases by 10 feet.\n- When you use the Dash action, difficult terrain doesn't cost you extra movement on that turn.\n- When you make a melee attack against a creature, you don't provoke opportunity attacks from that creature for the rest of the turn, whether you hit or not.",
    prerequisites: { race: [], classFeatures: [], abilities: { dexterity: 13 } },
  },
  {
    id: 'moderately-armored',
    name: 'Moderately Armored',
    description:
      'You have trained to master the use of medium armor and shields, gaining the following benefits:\n- Increase your Strength or Dexterity score by 1, to a maximum of 20.\n- You gain proficiency with medium armor and shields.',
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 }, armor: ['light'] },
  },
  {
    id: 'mounted-combatant',
    name: 'Mounted Combatant',
    description:
      "You are a dangerous foe to face while mounted. While you are mounted and aren't incapacitated, you gain the following benefits:\n- You have advantage on melee attack rolls against any unmounted creature that is smaller than your mount.\n- You can force an attack targeted at your mount to target you instead.\n- If your mount is subjected to an effect that allows it to make a Dexterity saving throw to take only half damage, it instead takes no damage if it succeeds on the saving throw, and only half damage if it fails.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'observant',
    name: 'Observant',
    description:
      "Quick to notice details of your environment, you gain the following benefits:\n- If you can see a creature's mouth while it is speaking a language you understand, you can interpret what it's saying by reading its lips.\n- You have a +5 bonus to your passive Wisdom (Perception) and passive Intelligence (Investigation) scores.",
    prerequisites: { race: [], classFeatures: [], abilities: { wisdom: 13 } },
  },
  {
    id: 'polearm-master',
    name: 'Polearm Master',
    description:
      "You can keep your enemies at bay with reach weapons. You gain the following benefits:\n- When you take the Attack action and attack with only a glaive, halberd, quarterstaff, or spear, you can use a bonus action to make a melee attack with the opposite end of the weapon. This attack uses the same ability modifier as the primary attack. The weapon's damage die for this attack is a d4, and it deals bludgeoning damage.\n- While you are wielding a glaive, halberd, pike, quarterstaff, or spear, other creatures provoke an opportunity attack from you when they enter the reach you have with that weapon.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'resilient',
    name: 'Resilient',
    description:
      'Choose one ability score. You gain proficiency in saving throws using the chosen ability. If you already have proficiency in saving throws for that ability, you instead gain proficiency in another saving throw of your choice.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'ritual-caster',
    name: 'Ritual Caster',
    description:
      "You have learned a number of spells that you can cast as rituals. These spells are written in a ritual book, which you must have in hand while casting one of them. When you choose this feat, you acquire a ritual book holding two 1st-level spells of your choice. Choose one of the following classes: bard, cleric, druid, sorcerer, warlock, or wizard. You must choose your spells from that class's spell list, and the spells you choose must have the ritual tag. The class you choose also determines your spellcasting ability for these spells: Charisma for bard, sorcerer, or warlock; Wisdom for cleric or druid; or Intelligence for wizard.",
    prerequisites: { race: [], classFeatures: [], abilities: { intelligence: 13, wisdom: 13 } },
  },
  {
    id: 'savage-attacker',
    name: 'Savage Attacker',
    description:
      'Once per turn when you roll damage for a melee weapon attack, you can reroll the damage dice and use either total.',
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 } },
  },
  {
    id: 'sentinel',
    name: 'Sentinel',
    description:
      "You have mastered techniques to take advantage of every drop in any enemy's guard, gaining the following benefits:\n- When you hit a creature with an opportunity attack, the creature's speed becomes 0 for the rest of the turn.\n- Creatures within 5 feet of you provoke opportunity attacks from you even if they take the Disengage action before leaving your reach.\n- When a creature within 5 feet of you makes an attack against a target other than you (and that target doesn't have this feat), you can use your reaction to make a melee weapon attack against the attacking creature.",
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'sharpshooter',
    name: 'Sharpshooter',
    description:
      "You have mastered ranged weapons and can make shots that others find impossible. You gain the following benefits:\n- Attacking at long range doesn't impose disadvantage on your ranged weapon attack rolls.\n- Your ranged weapon attacks ignore half cover and three-quarters cover.\n- Before you make an attack with a ranged weapon that you are proficient with, you can choose to take a -5 penalty to the attack roll. If the attack hits, you add +10 to the attack's damage.",
    prerequisites: { race: [], classFeatures: [], abilities: { dexterity: 13 } },
  },
  {
    id: 'shield-master',
    name: 'Shield Master',
    description:
      "You use shields not just for protection but also for offense. You gain the following benefits:\n- If you take the Attack action on your turn, you can use a bonus action to try to shove a creature within 5 feet of you with your shield.\n- If you aren't incapacitated, you can add your shield's AC bonus to any Dexterity saving throw you make against a spell or other harmful effect that targets only you.\n- If you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you can use your reaction to take no damage if you succeed on the saving throw, interposing your shield between yourself and the source of the effect.",
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 } },
  },
  {
    id: 'skilled',
    name: 'Skilled',
    description: 'You gain proficiency in any combination of three skills or tools of your choice.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'skulker',
    name: 'Skulker',
    description:
      "You are expert at slinking through shadows. You gain the following benefits:\n- You can try to hide when you are lightly obscured from the creature from which you are hiding.\n- When you are hidden from a creature and miss it with a ranged weapon attack, making the attack doesn't reveal your position.\n- Dim light doesn't impose disadvantage on your Wisdom (Perception) checks relying on sight.",
    prerequisites: { race: [], classFeatures: [], abilities: { dexterity: 13 } },
  },
  {
    id: 'spell-sniper',
    name: 'Spell Sniper',
    description:
      "You have learned techniques to enhance your attacks with certain kinds of spells. You gain the following benefits:\n- When you cast a spell that requires you to make an attack roll, the spell's range is doubled.\n- Your ranged spell attacks ignore half cover and three-quarters cover.\n- You learn one cantrip that requires an attack roll. Choose the cantrip from the bard, cleric, druid, sorcerer, warlock, or wizard spell list. Your spellcasting ability for this cantrip depends on the spell list you chose from: Charisma for bard, sorcerer, or warlock; Wisdom for cleric or druid; or Intelligence for wizard.",
    prerequisites: { race: [], classFeatures: ['spellcasting'], abilities: {} },
  },
  {
    id: 'tavern-brawler',
    name: 'Tavern Brawler',
    description:
      'Accustomed to rough-and-tumble fighting using whatever weapons happen to be at hand, you gain the following benefits:\n- Increase your Strength or Constitution score by 1, to a maximum of 20.\n- You are proficient with improvised weapons.\n- Your unarmed strike uses a d4 for damage.\n- When you hit a creature with an unarmed strike or an improvised weapon on your turn, you can use a bonus action to attempt to grapple the target.',
    prerequisites: { race: [], classFeatures: [], abilities: { strength: 13 } },
  },
  {
    id: 'tough',
    name: 'Tough',
    description:
      'Your hit point maximum increases by an amount equal to twice your level when you gain this feat. Thereafter, whenever you gain a level, your hit point maximum increases by an additional 2 hit points.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
  {
    id: 'war-caster',
    name: 'War Caster',
    description:
      "You have practiced casting spells in the midst of combat, learning techniques that grant you the following benefits:\n- You have advantage on Constitution saving throws that you make to maintain your concentration on a spell when you take damage.\n- You can perform the somatic components of spells even when you have weapons or a shield in one or both hands.\n- When a hostile creature's movement provokes an opportunity attack from you, you can use your reaction to cast a spell at the creature, rather than making an opportunity attack. The spell must have a casting time of 1 action and must target only that creature.",
    prerequisites: { race: [], classFeatures: ['spellcasting'], abilities: {} },
  },
  {
    id: 'weapon-master',
    name: 'Weapon Master',
    description:
      'You have practiced extensively with a variety of weapons, gaining the following benefits:\n- Increase your Strength or Dexterity score by 1, to a maximum of 20.\n- You gain proficiency with four weapons of your choice.',
    prerequisites: { race: [], classFeatures: [], abilities: {} },
  },
];

/**
 * Fetch all feats
 * Prioritizes hardcoded SRD feats (complete descriptions), supplements with API feats not in hardcoded list
 * Tries Open5e and SRD API to find additional feats
 * Returns: Array of feat objects
 */
export async function fetchFeats() {
  // Start with hardcoded SRD feats - these have complete descriptions and are standard
  const featMap = new Map();
  HARDCODED_FEATS.forEach((feat) => {
    featMap.set(feat.id.toLowerCase(), feat);
  });

  // Fire Open5e and SRD feat list requests in parallel
  const [open5eFeatsResult, srdFeatsResult] = await Promise.allSettled([
    fetchAllPagesOpen5e('/feats/'),
    fetchFromSRD('/feats'),
  ]);

  const open5eFeats = open5eFeatsResult.status === 'fulfilled' ? open5eFeatsResult.value || [] : [];
  const srdFeatRefs =
    srdFeatsResult.status === 'fulfilled' ? (srdFeatsResult.value?.results || []).slice(0, 50) : [];

  // Collect slugs for new feats (not in hardcoded list) from both sources
  const newFeatSlugs = new Map(); // slug -> name (for display if detail fetch fails)

  for (const open5eFeat of open5eFeats) {
    const slug = open5eFeat.slug || open5eFeat.name?.toLowerCase().replace(/\s+/g, '-') || '';
    const id = slug.toLowerCase();
    if (!featMap.has(id) && open5eFeat.name) {
      newFeatSlugs.set(slug, {
        name: open5eFeat.name,
        desc: open5eFeat.desc || open5eFeat.description || '',
        source: 'open5e',
      });
    }
  }
  for (const featRef of srdFeatRefs) {
    const slug = featRef.index || featRef.slug || '';
    const id = slug.toLowerCase();
    if (!featMap.has(id) && !newFeatSlugs.has(slug)) {
      newFeatSlugs.set(slug, { name: featRef.name || slug, desc: '', source: 'srd' });
    }
  }

  // Feat details are fetched one batch at a time. Firing all of them at once —
  // which is what this did despite the comment — puts a hundred-odd requests
  // ahead of whatever the user does next.
  const slugEntries = Array.from(newFeatSlugs.entries());
  const detailResults = [];
  const FEAT_BATCH = 6;
  for (let i = 0; i < slugEntries.length; i += FEAT_BATCH) {
    const batch = slugEntries.slice(i, i + FEAT_BATCH);
    detailResults.push(
      ...(await Promise.allSettled(batch.map(([slug]) => fetchFeatDetails(slug))))
    );
  }

  for (let i = 0; i < slugEntries.length; i++) {
    const [slug, fallback] = slugEntries[i];
    const id = slug.toLowerCase();
    const result = detailResults[i];
    if (result.status === 'fulfilled' && result.value) {
      featMap.set(id, result.value);
    } else {
      const desc = fallback.desc;
      featMap.set(id, {
        id: slug,
        name: fallback.name,
        description: Array.isArray(desc) ? desc.join('\n') : desc,
        prerequisites: { race: [], classFeatures: [], abilities: {} },
      });
    }
  }

  // Convert map to array
  const allFeats = Array.from(featMap.values());
  console.debug(
    `Loaded ${allFeats.length} feats (${HARDCODED_FEATS.length} hardcoded SRD + ${allFeats.length - HARDCODED_FEATS.length} from API)`
  );
  return allFeats;
}

/**
 * Fetch details for a specific feat by slug/index
 * Tries Open5e first, then SRD API, falls back to hardcoded list
 * @param {string} featSlug - The feat slug/index
 */
export async function fetchFeatDetails(featSlug) {
  // Try Open5e first
  try {
    const open5eFeat = await fetchFromOpen5e(`/feats/${featSlug}/`);
    if (open5eFeat && open5eFeat.name) {
      return {
        id: open5eFeat.slug || featSlug,
        name: open5eFeat.name || featSlug,
        description: Array.isArray(open5eFeat.desc)
          ? open5eFeat.desc.join('\n')
          : open5eFeat.desc || '',
        prerequisites: {
          race: [],
          classFeatures: [],
          abilities: {},
        },
      };
    }
  } catch (open5eError) {
    // Open5e doesn't have this feat - try SRD
  }

  try {
    // Try SRD API
    const srdFeat = await fetchFromSRD(`/feats/${featSlug}`);
    if (srdFeat) {
      // Transform SRD format to our format
      return {
        id: srdFeat.index || srdFeat.slug || featSlug,
        name: srdFeat.name || featSlug,
        description: Array.isArray(srdFeat.desc) ? srdFeat.desc.join('\n') : srdFeat.desc || '',
        prerequisites: {
          race: srdFeat.prerequisites?.filter((p) => p.type === 'race')?.map((p) => p.name) || [],
          classFeatures:
            srdFeat.prerequisites?.filter((p) => p.type === 'feature')?.map((p) => p.name) || [],
          abilities:
            srdFeat.prerequisites
              ?.filter((p) => p.type === 'ability_score')
              ?.reduce((acc, p) => {
                acc[p.name.toLowerCase()] = p.minimum || 13;
                return acc;
              }, {}) || {},
        },
      };
    }
  } catch (srdError) {
    // SRD doesn't have this feat - try hardcoded fallback
  }

  // Fallback to hardcoded feats
  const normalizedSlug = featSlug.toLowerCase().replace(/\s+/g, '-');
  const hardcodedFeat = HARDCODED_FEATS.find(
    (f) => f.id === normalizedSlug || f.name.toLowerCase().replace(/\s+/g, '-') === normalizedSlug
  );

  return hardcodedFeat || null;
}
