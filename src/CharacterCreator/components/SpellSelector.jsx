// Spell Selector Component for D&D 5e Character Creator

import React, { useState, useMemo, useEffect } from 'react';
import {
  getAvailableSpells,
  getSpellsKnownLimit,
  getSpellsPreparedLimit,
  getCantripsKnownLimit,
  getRequiredCantrips,
  canAccessSpellLevel,
} from '../utils/spellHelpers';
import { getModifier, getProficiencyBonus } from '../utils/calculations';
import { PREPARED_CASTERS, KNOWN_CASTERS } from '../data/constants';

const SpellSelector = ({ character, allSpells, onSpellsChange }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLevel, setSelectedLevel] = useState(null); // null = all levels
  const [selectedSchool, setSelectedSchool] = useState(''); // Filter by school

  // Determine if this is a prepared caster or known caster
  // Note: Wizard is technically a prepared caster, but we track known spells (spellbook) for character creation
  const isPreparedCaster = PREPARED_CASTERS.includes(character.class);
  const isKnownCaster = KNOWN_CASTERS.includes(character.class);

  // Get available spells for this character
  const availableSpells = useMemo(() => {
    if (!character.class || !allSpells || allSpells.length === 0) {
      return [];
    }
    const available = getAvailableSpells(character, allSpells);
    return available;
  }, [character.class, character.level, allSpells]);

  // Get unique schools from available spells
  const availableSchools = useMemo(() => {
    const schools = new Set();
    availableSpells.forEach((spell) => {
      if (spell.school) schools.add(spell.school);
    });
    return Array.from(schools).sort();
  }, [availableSpells]);

  // Filter by search, level, and school
  const filteredSpells = useMemo(() => {
    let filtered = availableSpells;

    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (spell) =>
          spell.name.toLowerCase().includes(searchLower) ||
          spell.school?.toLowerCase().includes(searchLower) ||
          spell.description?.toLowerCase().includes(searchLower)
      );
    }

    if (selectedLevel !== null) {
      filtered = filtered.filter((spell) => spell.level === selectedLevel);
    }

    if (selectedSchool) {
      filtered = filtered.filter((spell) => spell.school === selectedSchool);
    }

    return filtered.sort((a, b) => {
      // Sort by level first, then name
      if (a.level !== b.level) return a.level - b.level;
      return a.name.localeCompare(b.name);
    });
  }, [availableSpells, searchTerm, selectedLevel, selectedSchool]);

  // Group spells by level
  const spellsByLevel = useMemo(() => {
    const grouped = {};
    filteredSpells.forEach((spell) => {
      const level = spell.level || 0;
      const levelKey = level === 0 ? 'cantrips' : `level${level}`;
      if (!grouped[levelKey]) grouped[levelKey] = [];
      grouped[levelKey].push(spell);
    });
    return grouped;
  }, [filteredSpells]);

  // Get current spells
  const currentSpells = character.spells || [];

  // Calculate spell limits - must be before useEffect that uses them
  const abilityMod = character.class
    ? getModifier(character.stats[getSpellcastingAbility(character.class).toLowerCase()])
    : 0;

  const spellsKnownLimit = isKnownCaster
    ? getSpellsKnownLimit(character.class, character.level)
    : null;
  const spellsPreparedLimit = isPreparedCaster
    ? getSpellsPreparedLimit(character.class, character.level, abilityMod)
    : null;
  const cantripsLimit = getCantripsKnownLimit(character.class, character.level);
  const requiredCantrips = getRequiredCantrips(character.class);

  // Auto-add required cantrips if missing
  useEffect(() => {
    const requiredCantripIds = requiredCantrips || [];
    if (requiredCantripIds.length === 0 || !allSpells || allSpells.length === 0 || !character.class)
      return;

    const currentSpells = character.spells || [];
    const missingRequired = requiredCantripIds.filter(
      (id) => !currentSpells.some((s) => s.id === id)
    );

    if (missingRequired.length === 0) return;

    // Add missing required cantrips
    const requiredSpells = missingRequired
      .map((id) => {
        // Try multiple ID formats to find the spell
        const spell = allSpells.find(
          (s) => s.id === id || s.slug === id || s.name?.toLowerCase().replace(/\s+/g, '-') === id
        );
        if (spell) {
          return {
            ...spell,
            source: 'class',
            alwaysPrepared: false,
            required: true, // Mark as required so it can't be removed
          };
        }
        console.warn(`Could not find required cantrip: ${id}`);
        return null;
      })
      .filter(Boolean);

    if (requiredSpells.length > 0) {
      onSpellsChange([...currentSpells, ...requiredSpells]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.class, requiredCantrips, allSpells.length]);

  // Count current spells by level
  const spellsCounts = useMemo(() => {
    const counts = {
      cantrips: 0,
      level1: 0,
      level2: 0,
      level3: 0,
      level4: 0,
      level5: 0,
      level6: 0,
      level7: 0,
      level8: 0,
      level9: 0,
    };
    currentSpells.forEach((spell) => {
      if (spell.level === 0) {
        counts.cantrips++;
      } else if (spell.level >= 1 && spell.level <= 9) {
        counts[`level${spell.level}`]++;
      }
    });
    return counts;
  }, [currentSpells]);

  // Get prepared count (only for prepared casters)
  const preparedCount = useMemo(() => {
    if (!isPreparedCaster) return null;
    return currentSpells.filter((s) => s.prepared && !s.alwaysPrepared).length;
  }, [currentSpells, isPreparedCaster]);

  // Handle spell toggle (for prepared casters) or add/remove (for known casters)
  const handleSpellToggle = (spell) => {
    const spellWithDefaults = {
      ...spell,
      source: spell.source || 'class',
      alwaysPrepared: spell.alwaysPrepared || false,
      prepared: false,
    };

    if (isPreparedCaster) {
      // Toggle prepared status
      const existingIndex = currentSpells.findIndex((s) => s.id === spell.id);
      if (existingIndex >= 0) {
        // Toggle prepared
        const updatedSpells = [...currentSpells];
        updatedSpells[existingIndex] = {
          ...updatedSpells[existingIndex],
          prepared: !updatedSpells[existingIndex].prepared,
        };
        onSpellsChange(updatedSpells);
      } else {
        // Add as prepared
        if (spellsPreparedLimit === null || preparedCount < spellsPreparedLimit) {
          onSpellsChange([...currentSpells, { ...spellWithDefaults, prepared: true }]);
        }
      }
    } else if (isKnownCaster) {
      // Add or remove from known spells
      const existingIndex = currentSpells.findIndex((s) => s.id === spell.id);
      if (existingIndex >= 0) {
        // Check if it's a required cantrip - can't remove
        const isRequiredCantrip = spell.level === 0 && requiredCantrips.includes(spell.id);
        if (isRequiredCantrip) {
          return; // Can't remove required cantrips
        }
        // Remove spell
        const updatedSpells = currentSpells.filter((s) => s.id !== spell.id);
        onSpellsChange(updatedSpells);
      } else {
        // Check cantrip limit first
        if (spell.level === 0) {
          const currentCantrips = spellsCounts.cantrips || 0;
          if (currentCantrips >= cantripsLimit) {
            return; // Can't add more cantrips
          }
        }

        // Check overall spells known limit
        if (!spellsKnownLimit || currentSpells.length < spellsKnownLimit) {
          onSpellsChange([...currentSpells, spellWithDefaults]);
        }
      }
    }
  };

  // Check if spell is selected/prepared
  const isSpellSelected = (spellId) => {
    return currentSpells.some((s) => s.id === spellId);
  };

  const isSpellPrepared = (spellId) => {
    const spell = currentSpells.find((s) => s.id === spellId);
    return spell ? spell.prepared || spell.alwaysPrepared : false;
  };

  if (!character.class || (!isPreparedCaster && !isKnownCaster)) {
    return (
      <div className="spells-section" style={{ marginTop: '2rem' }}>
        <h4>Spells:</h4>
        <p style={{ color: '#666', fontStyle: 'italic' }}>
          {character.class} does not have spellcasting abilities.
        </p>
      </div>
    );
  }

  return (
    <div className="spells-section" style={{ marginTop: '2rem' }}>
      <h4>Spells:</h4>

      {/* Spell limits display */}
      <div style={{ marginBottom: '1rem' }}>
        {isPreparedCaster && spellsPreparedLimit !== null && (
          <div
            style={{
              marginBottom: '0.5rem',
              padding: '0.5rem',
              background: '#e5e7eb',
              borderRadius: '4px',
            }}
          >
            <strong>
              Prepared Spells: {preparedCount || 0} / {spellsPreparedLimit}
            </strong>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85em', color: '#666' }}>
              You can prepare a number of spells equal to your {character.class} level + your
              spellcasting ability modifier. Subclass spells are always prepared and don't count
              toward this limit.
            </p>
          </div>
        )}

        {isKnownCaster && spellsKnownLimit !== null && (
          <div
            style={{
              marginBottom: '0.5rem',
              padding: '0.5rem',
              background: '#e5e7eb',
              borderRadius: '4px',
            }}
          >
            <strong>
              Spells Known: {currentSpells.length} / {spellsKnownLimit}
            </strong>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85em', color: '#666' }}>
              {character.class === 'Wizard'
                ? "Spells in your spellbook. You can add more by copying spells. You'll prepare spells when you play."
                : 'You know a fixed number of spells. Subclass spells count toward this limit.'}
            </p>
          </div>
        )}

        {cantripsLimit > 0 && (
          <div style={{ padding: '0.5rem', background: '#e5e7eb', borderRadius: '4px' }}>
            <strong>
              Cantrips Known: {spellsCounts.cantrips} / {cantripsLimit}
            </strong>
            {requiredCantrips.length > 0 && (
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85em', color: '#dc2626' }}>
                Required:{' '}
                {requiredCantrips
                  .map((id) => {
                    const spell = allSpells.find((s) => s.id === id);
                    return spell?.name || id;
                  })
                  .join(', ')}{' '}
                {requiredCantrips.length === 1 ? 'is' : 'are'} automatically known.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Search and filter */}
      <div style={{ marginBottom: '1rem' }}>
        <input
          type="text"
          placeholder="Search spells by name, school, or description..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ width: '100%', padding: '0.5rem', marginBottom: '0.5rem', fontSize: '1em' }}
        />
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <select
            value={selectedLevel ?? ''}
            onChange={(e) =>
              setSelectedLevel(e.target.value === '' ? null : parseInt(e.target.value))
            }
            style={{ padding: '0.5rem', minWidth: '120px' }}
          >
            <option value="">All Levels</option>
            <option value="0">Cantrips</option>
            <option value="1">1st Level</option>
            <option value="2">2nd Level</option>
            <option value="3">3rd Level</option>
            <option value="4">4th Level</option>
            <option value="5">5th Level</option>
            <option value="6">6th Level</option>
            <option value="7">7th Level</option>
            <option value="8">8th Level</option>
            <option value="9">9th Level</option>
          </select>
          {availableSchools.length > 0 && (
            <select
              value={selectedSchool}
              onChange={(e) => setSelectedSchool(e.target.value)}
              style={{ padding: '0.5rem', minWidth: '150px' }}
            >
              <option value="">All Schools</option>
              {availableSchools.map((school) => (
                <option key={school} value={school}>
                  {school}
                </option>
              ))}
            </select>
          )}
          {(searchTerm || selectedLevel !== null || selectedSchool) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedLevel(null);
                setSelectedSchool('');
              }}
              style={{
                padding: '0.5rem 1rem',
                background: '#ef4444',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </div>

      {/* Spell lists by level - in scrollable container */}
      <div
        style={{
          maxHeight: '600px',
          overflowY: 'auto',
          border: '1px solid #d1d5db',
          borderRadius: '4px',
          padding: '1rem',
        }}
      >
        {Object.entries(spellsByLevel)
          .sort(([a], [b]) => {
            const aLevel = a === 'cantrips' ? 0 : parseInt(a.replace('level', ''));
            const bLevel = b === 'cantrips' ? 0 : parseInt(b.replace('level', ''));
            return aLevel - bLevel;
          })
          .map(([levelKey, spells]) => {
            const level = levelKey === 'cantrips' ? 0 : parseInt(levelKey.replace('level', ''));
            const levelLabel =
              level === 0
                ? 'Cantrips'
                : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'} Level`;

            return (
              <div key={levelKey} style={{ marginBottom: '1.5rem' }}>
                <h5 style={{ marginBottom: '0.5rem', color: '#374151' }}>
                  {levelLabel} {spells.length > 0 && `(${spells.length} available)`}
                </h5>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: '0.5rem',
                  }}
                >
                  {spells.map((spell) => {
                    const selected = isSpellSelected(spell.id);
                    const prepared = isSpellPrepared(spell.id);
                    const spellInCurrentList = currentSpells.find((s) => s.id === spell.id);
                    const isSubclassSpell =
                      spell.source === 'subclass' || spellInCurrentList?.source === 'subclass';
                    const isRequiredCantripCheck =
                      spell.level === 0 && requiredCantrips.includes(spell.id);
                    const cantripsAtLimit =
                      spell.level === 0 && spellsCounts.cantrips >= cantripsLimit;
                    const canRemove = !isRequiredCantripCheck;

                    // Check if spells known limit is reached (for known casters)
                    const spellsAtLimit =
                      isKnownCaster &&
                      spellsKnownLimit !== null &&
                      currentSpells.length >= spellsKnownLimit;

                    // Determine if this spell should be greyed out (disabled)
                    const isDisabled =
                      !selected &&
                      ((spell.level === 0 && cantripsAtLimit) || // Cantrip at limit
                        (spell.level > 0 && spellsAtLimit) || // Spells known at limit (for non-cantrips)
                        (isPreparedCaster &&
                          spellsPreparedLimit !== null &&
                          preparedCount >= spellsPreparedLimit &&
                          !spell.alwaysPrepared)); // Prepared limit reached

                    return (
                      <div
                        key={spell.id}
                        style={{
                          padding: '0.75rem',
                          border: selected ? '2px solid #3b82f6' : '1px solid #d1d5db',
                          borderRadius: '4px',
                          background: isSubclassSpell
                            ? '#fef3c7'
                            : prepared
                              ? '#dbeafe'
                              : isRequiredCantripCheck
                                ? '#fee2e2'
                                : '#ffffff',
                          cursor: isDisabled ? 'not-allowed' : 'pointer',
                          opacity: isDisabled ? 0.5 : 1,
                          filter: isDisabled ? 'grayscale(30%)' : 'none',
                        }}
                        onClick={() => {
                          if (!isDisabled) {
                            handleSpellToggle(spell);
                          }
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <strong>{spell.name}</strong>
                            {spell.school && (
                              <span
                                style={{ fontSize: '0.85em', color: '#666', marginLeft: '0.5rem' }}
                              >
                                ({spell.school})
                              </span>
                            )}
                            {isSubclassSpell && (
                              <span
                                style={{
                                  fontSize: '0.75em',
                                  color: '#92400e',
                                  marginLeft: '0.5rem',
                                }}
                              >
                                [Subclass]
                              </span>
                            )}
                          </div>
                          <div>
                            {isPreparedCaster && (
                              <input
                                type="checkbox"
                                checked={prepared}
                                onChange={() => handleSpellToggle(spell)}
                                onClick={(e) => e.stopPropagation()}
                              />
                            )}
                            {isKnownCaster && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if ((canRemove || !selected) && !isDisabled) {
                                    handleSpellToggle(spell);
                                  }
                                }}
                                disabled={(!canRemove && selected) || isDisabled}
                                style={{
                                  padding: '0.25rem 0.5rem',
                                  fontSize: '0.85em',
                                  opacity: (!canRemove && selected) || isDisabled ? 0.5 : 1,
                                  cursor:
                                    (!canRemove && selected) || isDisabled
                                      ? 'not-allowed'
                                      : 'pointer',
                                }}
                              >
                                {selected
                                  ? isRequiredCantripCheck
                                    ? 'Required'
                                    : 'Remove'
                                  : 'Add'}
                              </button>
                            )}
                          </div>
                        </div>
                        {spell.description && (
                          <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.85em', color: '#666' }}>
                            {spell.description.substring(0, 100)}...
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

        {filteredSpells.length === 0 && (
          <p style={{ color: '#666', fontStyle: 'italic' }}>
            {searchTerm
              ? 'No spells found matching your search.'
              : 'No spells available for this class at your level.'}
          </p>
        )}
      </div>
    </div>
  );
};

// Helper to get spellcasting ability for a class
function getSpellcastingAbility(className) {
  const abilities = {
    Wizard: 'intelligence',
    Cleric: 'wisdom',
    Druid: 'wisdom',
    Paladin: 'charisma',
    Ranger: 'wisdom',
    Bard: 'charisma',
    Sorcerer: 'charisma',
    Warlock: 'charisma',
  };
  return abilities[className] || 'intelligence';
}

export default SpellSelector;
