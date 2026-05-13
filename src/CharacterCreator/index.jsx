import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { FaDice, FaUser, FaShieldAlt, FaMagic, FaArrowLeft, FaDownload } from 'react-icons/fa';
import './CharacterCreator.css';

// API hook import
import { useDnd5eData } from './hooks/useDnd5eData';

// Alignments are static (not in SRD API)
const alignments = [
  '',
  'Lawful Good',
  'Neutral Good',
  'Chaotic Good',
  'Lawful Neutral',
  'True Neutral',
  'Chaotic Neutral',
  'Lawful Evil',
  'Neutral Evil',
  'Chaotic Evil',
];

// Utility imports
import {
  getModifier,
  getModifierString,
  getProficiencyBonus,
  calculateAC,
  getSpellSlots,
} from './utils/calculations';
import {
  hasArmorProficiency,
  hasShieldProficiency,
  meetsStrengthRequirement,
  getStrengthRequirement,
  getAvailableArmors,
  hasWeaponProficiency,
  getAutomaticProficiencies,
  getAvailableSkills,
  getSkillChoicesAllowed,
  countSelectedSkills,
  canToggleSkill,
  canToggleSavingThrow,
} from './utils/proficiencies';
import {
  getWeaponAbilityMod,
  calculateAttackBonus,
  calculateDamage,
  createEmptyWeapon,
} from './utils/weaponHelpers';
import {
  getClassStartingEquipment,
  getBackgroundStartingEquipment,
  createEmptyEquipmentItem,
} from './utils/equipmentHelpers';
import { generatePDF as generatePDFExport } from './utils/pdfExport';
import {
  meetsFeatPrerequisites,
  getAvailableFeats,
  getASIOpportunities,
  canSelectFeat,
  getFeatUnavailableReason,
} from './utils/featHelpers';
// Hook imports
import { useAutoEquipment } from './hooks/useAutoEquipment';
import { useAutoProficiencies } from './hooks/useAutoProficiencies';
import { useAutoFeatures } from './hooks/useAutoFeatures';
import { useAutoSpells } from './hooks/useAutoSpells';

// Component imports
import SpellSelector from './components/SpellSelector';
import BasicInfoSection from './components/BasicInfoSection';
import AbilityScoresSection from './components/AbilityScoresSection';
import SkillsSection from './components/SkillsSection';
import CombatStatsSection from './components/CombatStatsSection';
import WeaponsSection from './components/WeaponsSection';
import PhysicalSection from './components/PhysicalSection';
const CharacterCreator = () => {
  // Fetch all D&D 5e data from API
  const {
    loading: dataLoading,
    error: dataError,
    data: apiData,
    fetchClassDetails,
    fetchBackgroundDetails,
    fetchRaceDetails,
    getClassSubclasses,
    fetchSubclassDetails,
  } = useDnd5eData();

  const [character, setCharacter] = useState({
    name: '',
    race: '',
    class: '',
    subclass: '',
    level: 1,
    stats: {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    background: '',
    equipment: [], // Array of equipment items: { id: '', name: '', quantity: 1, source: 'class' | 'background' | 'custom', custom: false }
    spells: [], // Array of spell objects: { id, name, level, school, prepared, source: 'class' | 'subclass' | 'custom', alwaysPrepared }
    skillProficiencies: {
      Athletics: false,
      Acrobatics: false,
      SleightofHand: false,
      Stealth: false,
      Arcana: false,
      History: false,
      Investigation: false,
      Nature: false,
      Religion: false,
      Animal: false,
      Insight: false,
      Medicine: false,
      Perception: false,
      Survival: false,
      Deception: false,
      Intimidation: false,
      Performance: false,
      Persuasion: false,
    },
    savingThrowProficiencies: {
      Strength: false,
      Dexterity: false,
      Constitution: false,
      Intelligence: false,
      Wisdom: false,
      Charisma: false,
    },
    // Combat stats
    hp: {
      max: 0,
      current: 0,
      temp: 0,
    },
    ac: 10,
    speed: 30,
    armor: '',
    shield: false,
    // Weapons (dynamic array)
    weapons: [],
    // Currency
    currency: {
      cp: 0,
      sp: 0,
      ep: 0,
      gp: 0,
      pp: 0,
    },
    // Personality
    personalityTraits: '',
    ideals: '',
    bonds: '',
    flaws: '',
    // Physical characteristics
    age: '',
    height: '',
    weight: '',
    eyes: '',
    skin: '',
    hair: '',
    // Other
    alignment: '',
    languages: '',
    featuresAndTraits: '', // Manual/custom traits and features
    raceTraits: [], // Auto-populated from race: [{ name, description, level }]
    classFeatures: [], // Auto-populated from class: [{ name, description, level }]
    subclassFeatures: [], // Auto-populated from subclass: [{ name, description, level }]
    feats: [], // Array of feat objects: { id, name, description, prerequisites: { race, classFeatures, abilities } }
    backstory: '',
    xp: 0,
    inspiration: false,
  });

  // Get data from API or use defaults - memoized to prevent recreation on every render
  // MUST be declared FIRST - before any functions that use them (hasArmorProficiency, calculateAttackBonus, etc.)
  const races = useMemo(() => {
    const raw = apiData?.races || [];
    return [...new Set(raw.filter((r) => r && String(r).trim()))];
  }, [apiData?.races]);
  const classes = useMemo(() => apiData?.classes || [], [apiData?.classes]);
  const backgrounds = useMemo(() => apiData?.backgrounds || [], [apiData?.backgrounds]);
  const weaponsData = useMemo(() => apiData?.weapons || [], [apiData?.weapons]);
  const armors = useMemo(() => {
    if (!apiData?.armor) return [];
    return [
      { value: '', label: 'Select Armor' },
      { value: 'None', label: 'None' },
      ...apiData.armor,
    ];
  }, [apiData?.armor]);
  const allSpells = useMemo(() => apiData?.spells || [], [apiData?.spells]);
  const allFeats = useMemo(() => apiData?.feats || [], [apiData?.feats]);

  // Use custom hooks for auto-populating equipment, proficiencies, features, and spells
  useAutoEquipment(character, setCharacter, fetchClassDetails, fetchBackgroundDetails);
  useAutoProficiencies(character, setCharacter);
  useAutoFeatures(
    character,
    setCharacter,
    fetchRaceDetails,
    fetchClassDetails,
    fetchSubclassDetails
  );
  useAutoSpells(character, setCharacter, fetchSubclassDetails);

  // Get available subclasses for selected class
  const [availableSubclasses, setAvailableSubclasses] = useState([]);
  const [loadingSubclasses, setLoadingSubclasses] = useState(false);

  useEffect(() => {
    async function loadSubclasses() {
      if (!character.class || !getClassSubclasses) {
        setAvailableSubclasses([]);
        setCharacter((prev) => {
          if (prev.subclass && prev.subclass !== '') {
            return { ...prev, subclass: '' };
          }
          return prev;
        });
        return;
      }

      setLoadingSubclasses(true);
      try {
        const subclasses = await getClassSubclasses(character.class);
        // Extract names from subclass objects
        const subclassNames = subclasses.map(
          (s) =>
            s.name || s.index?.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()) || ''
        );
        setAvailableSubclasses(subclassNames);

        // Clear subclass if it's no longer valid
        setCharacter((prev) => {
          if (prev.subclass && prev.subclass !== '' && !subclassNames.includes(prev.subclass)) {
            return { ...prev, subclass: '' };
          }
          return prev;
        });
      } catch (error) {
        console.error(`Error loading subclasses for ${character.class}:`, error);
        setAvailableSubclasses([]);
        setCharacter((prev) => {
          if (prev.subclass && prev.subclass !== '') {
            return { ...prev, subclass: '' };
          }
          return prev;
        });
      } finally {
        setLoadingSubclasses(false);
      }
    }

    loadSubclasses();
  }, [character.class, getClassSubclasses, setCharacter]);

  // Calculate AC based on armor and DEX modifier - memoized
  const currentAC = useMemo(() => {
    // Monks have Unarmored Defense: 10 + DEX modifier + WIS modifier (when unarmored)
    if (
      character.class === 'Monk' &&
      (!character.armor || character.armor === '' || character.armor === 'None')
    ) {
      const dexMod = getModifier(character.stats.dexterity);
      const wisMod = getModifier(character.stats.wisdom);
      return 10 + dexMod + wisMod;
    }

    // Barbarians have Unarmored Defense: 10 + DEX modifier + CON modifier (when unarmored)
    if (
      character.class === 'Barbarian' &&
      (!character.armor || character.armor === '' || character.armor === 'None')
    ) {
      const dexMod = getModifier(character.stats.dexterity);
      const conMod = getModifier(character.stats.constitution);
      return 10 + dexMod + conMod;
    }

    // Default unarmored AC
    let baseAC = 10 + getModifier(character.stats.dexterity);

    // If wearing armor, calculate based on armor type
    if (character.armor && character.armor !== '' && character.armor !== 'None') {
      const armorData = armors.find((a) => a.value === character.armor);
      if (armorData && armorData.value.includes('(')) {
        const armorMatch = armorData.value.match(/\((\d+)\)/);
        if (armorMatch) {
          const armorAC = parseInt(armorMatch[1]);
          if (armorData.type === 'heavy') {
            // Heavy armor - no DEX modifier
            baseAC = armorAC;
          } else if (armorData.type === 'medium') {
            // Medium armor - max +2 DEX modifier
            const dexMod = Math.min(getModifier(character.stats.dexterity), 2);
            baseAC = armorAC + dexMod;
          } else if (armorData.type === 'light') {
            // Light armor - full DEX modifier
            baseAC = armorAC + getModifier(character.stats.dexterity);
          }
        }
      }
    }

    // Shield adds +2 AC (in addition to armor)
    if (character.shield) {
      baseAC = baseAC + 2;
    }

    return baseAC;
  }, [
    character.class,
    character.armor,
    character.shield,
    character.stats.dexterity,
    character.stats.wisdom,
    character.stats.constitution,
    armors,
  ]);

  const rollStats = () => {
    const newStats = {};
    Object.keys(character.stats).forEach((stat) => {
      // Roll 4d6, drop lowest
      const rolls = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
      rolls.sort((a, b) => b - a);
      newStats[stat] = rolls[0] + rolls[1] + rolls[2];
    });
    setCharacter((prev) => ({ ...prev, stats: newStats }));
  };

  // Note: getModifier, getModifierString, getProficiencyBonus, and getSpellSlots
  // are imported from './utils/calculations' - no need to redefine them

  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const generatePDF = async () => {
    setIsGeneratingPDF(true);
    try {
      await generatePDFExport(
        character,
        currentAC,
        getModifier,
        getProficiencyBonus,
        getSpellSlots,
        calculateAttackBonus,
        calculateDamage,
        weaponsData
      );
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Old PDF generation code removed - now using extracted function in pdfExport.js
  // Show loading state while API data is being fetched
  if (dataLoading) {
    return (
      <div className="character-creator">
        <div className="creator-container" style={{ padding: '2rem', textAlign: 'center' }}>
          <h2>Loading D&D 5e Data...</h2>
          <p>Fetching character data from the SRD API...</p>
        </div>
      </div>
    );
  }

  // Show error state if API failed
  if (dataError) {
    return (
      <div className="character-creator">
        <div className="creator-container" style={{ padding: '2rem', textAlign: 'center' }}>
          <h2>Error Loading Data</h2>
          <p>Failed to load D&D 5e data from the API: {dataError.message}</p>
          <p style={{ marginTop: '1rem', color: '#666' }}>
            Please check your internet connection and try again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="character-creator">
      <div className="creator-container">
        <div className="creator-header">
          <a href="https://michaeldejournett.github.io/playground" className="back-to-playground-btn">
            <FaArrowLeft /> Back to Playground
          </a>
          <div className="header-buttons">
            <button className="download-button" onClick={generatePDF} disabled={isGeneratingPDF}>
              <FaDownload />
              {isGeneratingPDF ? 'Generating PDF...' : 'Download PDF'}
            </button>
          </div>
          <h1 className="creator-title">
            <FaDice />
            D&D Character Creator
          </h1>
          <p className="creator-subtitle">Create and customize your Dungeons & Dragons character</p>
        </div>

        <div className="creator-content">
          <div className="character-sheet">
            <BasicInfoSection
              character={character}
              setCharacter={setCharacter}
              races={races}
              classes={classes}
              backgrounds={backgrounds}
              availableSubclasses={availableSubclasses}
              loadingSubclasses={loadingSubclasses}
            />
            <AbilityScoresSection
              character={character}
              setCharacter={setCharacter}
              rollStats={rollStats}
            />
            <SkillsSection character={character} setCharacter={setCharacter} />
            <CombatStatsSection
              character={character}
              setCharacter={setCharacter}
              armors={armors}
              currentAC={currentAC}
            />
            <WeaponsSection
              character={character}
              setCharacter={setCharacter}
              weaponsData={weaponsData}
            />
            <div className="sheet-section">
              <h3 className="section-title">
                <FaMagic />
                Personality & Background
              </h3>
              <div className="form-group">
                <label>Alignment:</label>
                <select
                  value={character.alignment}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, alignment: e.target.value }))}
                >
                  {alignments.map((align) => (
                    <option key={align} value={align}>
                      {align || 'Select Alignment'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Personality Traits:</label>
                <textarea
                  placeholder="Describe your character's personality traits..."
                  rows="3"
                  value={character.personalityTraits}
                  onChange={(e) =>
                    setCharacter((prev) => ({ ...prev, personalityTraits: e.target.value }))
                  }
                />
              </div>
              <div className="form-group">
                <label>Ideals:</label>
                <textarea
                  placeholder="What are your character's ideals?"
                  rows="2"
                  value={character.ideals}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, ideals: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Bonds:</label>
                <textarea
                  placeholder="What connections does your character have?"
                  rows="2"
                  value={character.bonds}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, bonds: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Flaws:</label>
                <textarea
                  placeholder="What are your character's flaws or weaknesses?"
                  rows="2"
                  value={character.flaws}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, flaws: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Languages & Proficiencies:</label>
                <textarea
                  placeholder="List languages and tool proficiencies..."
                  rows="2"
                  value={character.languages}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, languages: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Features and Traits:</label>

                {/* Race Traits */}
                {character.raceTraits && character.raceTraits.length > 0 && (
                  <div
                    style={{
                      marginBottom: '1rem',
                      padding: '0.75rem',
                      background: '#f3f4f6',
                      borderRadius: '4px',
                    }}
                  >
                    <h5
                      style={{
                        margin: '0 0 0.5rem 0',
                        color: '#059669',
                        fontSize: '0.9em',
                        fontWeight: 600,
                      }}
                    >
                      Race Traits
                    </h5>
                    {character.raceTraits.filter(Boolean).map((trait, index) => (
                      <div key={trait?.index ?? index} style={{ marginBottom: '0.5rem' }}>
                        <strong style={{ color: '#111827' }}>{trait?.name ?? 'Trait'}</strong>
                        {trait?.description && (
                          <p
                            style={{
                              margin: '0.25rem 0 0 0',
                              fontSize: '0.85em',
                              color: '#374151',
                            }}
                          >
                            {trait.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Class Features */}
                {character.classFeatures && character.classFeatures.length > 0 && (
                  <div
                    style={{
                      marginBottom: '1rem',
                      padding: '0.75rem',
                      background: '#f3f4f6',
                      borderRadius: '4px',
                    }}
                  >
                    <h5
                      style={{
                        margin: '0 0 0.5rem 0',
                        color: '#2563eb',
                        fontSize: '0.9em',
                        fontWeight: 600,
                      }}
                    >
                      Class Features
                    </h5>
                    {character.classFeatures.map((feature, index) => (
                      <div key={index} style={{ marginBottom: '0.5rem' }}>
                        <strong style={{ color: '#111827' }}>{feature.name}</strong>
                        {feature.level && (
                          <span
                            style={{ fontSize: '0.8em', color: '#6b7280', marginLeft: '0.5rem' }}
                          >
                            (Level {feature.level})
                          </span>
                        )}
                        {feature.description && (
                          <p
                            style={{
                              margin: '0.25rem 0 0 0',
                              fontSize: '0.85em',
                              color: '#374151',
                            }}
                          >
                            {feature.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Subclass Features */}
                {character.subclassFeatures && character.subclassFeatures.length > 0 && (
                  <div
                    style={{
                      marginBottom: '1rem',
                      padding: '0.75rem',
                      background: '#f3f4f6',
                      borderRadius: '4px',
                    }}
                  >
                    <h5
                      style={{
                        margin: '0 0 0.5rem 0',
                        color: '#7c3aed',
                        fontSize: '0.9em',
                        fontWeight: 600,
                      }}
                    >
                      Subclass Features
                    </h5>
                    {character.subclassFeatures.map((feature, index) => (
                      <div key={index} style={{ marginBottom: '0.5rem' }}>
                        <strong style={{ color: '#111827' }}>{feature.name}</strong>
                        {feature.level && (
                          <span
                            style={{ fontSize: '0.8em', color: '#6b7280', marginLeft: '0.5rem' }}
                          >
                            (Level {feature.level})
                          </span>
                        )}
                        {feature.description && (
                          <p
                            style={{
                              margin: '0.25rem 0 0 0',
                              fontSize: '0.85em',
                              color: '#374151',
                            }}
                          >
                            {feature.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Feats */}
                {character.feats && character.feats.length > 0 && (
                  <div
                    style={{
                      marginBottom: '1rem',
                      padding: '0.75rem',
                      background: '#f3f4f6',
                      borderRadius: '4px',
                    }}
                  >
                    <h5
                      style={{
                        margin: '0 0 0.5rem 0',
                        color: '#ea580c',
                        fontSize: '0.9em',
                        fontWeight: 600,
                      }}
                    >
                      Feats
                    </h5>
                    {character.feats.map((feat, index) => (
                      <div key={index} style={{ marginBottom: '0.5rem' }}>
                        <strong style={{ color: '#111827' }}>{feat.name}</strong>
                        {feat.description && (
                          <p
                            style={{
                              margin: '0.25rem 0 0 0',
                              fontSize: '0.85em',
                              color: '#374151',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {feat.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Custom/Manual Traits */}
                <div>
                  <label
                    style={{
                      fontSize: '0.9em',
                      fontWeight: 500,
                      color: '#374151',
                      marginBottom: '0.25rem',
                      display: 'block',
                    }}
                  >
                    Custom Traits & Features:
                  </label>
                  <textarea
                    placeholder="Additional features, feats, homebrew traits, or custom notes..."
                    rows="3"
                    value={character.featuresAndTraits}
                    onChange={(e) =>
                      setCharacter((prev) => ({ ...prev, featuresAndTraits: e.target.value }))
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Backstory:</label>
                <textarea
                  placeholder="Your character's backstory..."
                  rows="4"
                  value={character.backstory}
                  onChange={(e) => setCharacter((prev) => ({ ...prev, backstory: e.target.value }))}
                />
              </div>
            </div>

            <PhysicalSection character={character} setCharacter={setCharacter} />
            <div className="sheet-section">
              <h3 className="section-title">
                <FaMagic />
                Currency & Experience
              </h3>
              <div className="form-row">
                <div className="form-group">
                  <label>Copper (CP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.currency.cp || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({
                        ...prev,
                        currency: { ...prev.currency, cp: parseInt(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Silver (SP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.currency.sp || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({
                        ...prev,
                        currency: { ...prev.currency, sp: parseInt(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Electrum (EP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.currency.ep || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({
                        ...prev,
                        currency: { ...prev.currency, ep: parseInt(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Gold (GP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.currency.gp || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({
                        ...prev,
                        currency: { ...prev.currency, gp: parseInt(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
                <div className="form-group">
                  <label>Platinum (PP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.currency.pp || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({
                        ...prev,
                        currency: { ...prev.currency, pp: parseInt(e.target.value) || 0 },
                      }))
                    }
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Experience Points (XP):</label>
                  <input
                    type="number"
                    min="0"
                    value={character.xp || ''}
                    onChange={(e) =>
                      setCharacter((prev) => ({ ...prev, xp: parseInt(e.target.value) || 0 }))
                    }
                  />
                </div>
                <div className="form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={character.inspiration}
                      onChange={(e) =>
                        setCharacter((prev) => ({ ...prev, inspiration: e.target.checked }))
                      }
                    />{' '}
                    Has Inspiration
                  </label>
                </div>
              </div>
            </div>

            <div className="sheet-section">
              <h3 className="section-title">
                <FaMagic />
                Equipment & Spells
              </h3>
              <div className="equipment-section">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '1rem',
                  }}
                >
                  <h4 style={{ margin: 0 }}>Equipment:</h4>
                  <button
                    onClick={() => {
                      const newItem = createEmptyEquipmentItem();
                      setCharacter((prev) => ({
                        ...prev,
                        equipment: [...prev.equipment, newItem],
                      }));
                    }}
                    style={{
                      padding: '0.5rem 1rem',
                      fontSize: '0.9rem',
                      background: '#3b82f6',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                    }}
                  >
                    + Add Equipment
                  </button>
                </div>

                {character.equipment.length === 0 && (
                  <div className="info-text" style={{ marginTop: '1rem', fontStyle: 'italic' }}>
                    No equipment added yet. Standard equipment will be added automatically when you
                    select a class and background.
                  </div>
                )}

                {/* Group equipment by source */}
                {(() => {
                  // Filter out Gold Pieces - they go to currency, not equipment
                  const equipmentWithoutGold = character.equipment.filter(
                    (eq) => eq.name !== 'Gold Pieces'
                  );

                  const classEquipment = equipmentWithoutGold.filter((eq) => eq.source === 'class');
                  const backgroundEquipment = equipmentWithoutGold.filter(
                    (eq) => eq.source === 'background'
                  );
                  const customEquipment = equipmentWithoutGold.filter(
                    (eq) => eq.source === 'custom'
                  );

                  return (
                    <div>
                      {classEquipment.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                          <h5 style={{ marginBottom: '0.5rem', color: '#3b82f6' }}>
                            Class Equipment
                          </h5>
                          {classEquipment.map((item, index) => {
                            const actualIndex = character.equipment.findIndex((eq) => eq === item);
                            return (
                              <div
                                key={`class-${actualIndex}`}
                                style={{
                                  marginBottom: '0.5rem',
                                  padding: '0.5rem',
                                  background: '#f3f4f6',
                                  borderRadius: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                }}
                              >
                                <div style={{ flex: 1, fontWeight: 500 }}>{item.name}</div>
                                <label
                                  style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                                >
                                  Qty:
                                  <input
                                    type="number"
                                    min="0"
                                    value={item.quantity}
                                    onChange={(e) => {
                                      const qty = parseInt(e.target.value) || 0;
                                      const newEquipment = [...character.equipment];
                                      if (qty <= 0) {
                                        newEquipment.splice(actualIndex, 1);
                                      } else {
                                        newEquipment[actualIndex] = {
                                          ...newEquipment[actualIndex],
                                          quantity: qty,
                                        };
                                      }
                                      setCharacter((prev) => ({
                                        ...prev,
                                        equipment: newEquipment,
                                      }));
                                    }}
                                    style={{ width: '60px', padding: '0.25rem' }}
                                  />
                                </label>
                                <button
                                  onClick={() => {
                                    const newEquipment = character.equipment.filter(
                                      (_, i) => i !== actualIndex
                                    );
                                    setCharacter((prev) => ({ ...prev, equipment: newEquipment }));
                                  }}
                                  style={{
                                    padding: '0.25rem 0.5rem',
                                    fontSize: '0.8rem',
                                    background: '#ef4444',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {backgroundEquipment.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                          <h5 style={{ marginBottom: '0.5rem', color: '#10b981' }}>
                            Background Equipment
                          </h5>
                          {backgroundEquipment.map((item, index) => {
                            const actualIndex = character.equipment.findIndex((eq) => eq === item);
                            return (
                              <div
                                key={`background-${actualIndex}`}
                                style={{
                                  marginBottom: '0.5rem',
                                  padding: '0.5rem',
                                  background: '#f3f4f6',
                                  borderRadius: '4px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.5rem',
                                }}
                              >
                                <div style={{ flex: 1, fontWeight: 500 }}>{item.name}</div>
                                <label
                                  style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                                >
                                  Qty:
                                  <input
                                    type="number"
                                    min="0"
                                    value={item.quantity}
                                    onChange={(e) => {
                                      const qty = parseInt(e.target.value) || 0;
                                      const newEquipment = [...character.equipment];
                                      if (qty <= 0) {
                                        newEquipment.splice(actualIndex, 1);
                                      } else {
                                        newEquipment[actualIndex] = {
                                          ...newEquipment[actualIndex],
                                          quantity: qty,
                                        };
                                      }
                                      setCharacter((prev) => ({
                                        ...prev,
                                        equipment: newEquipment,
                                      }));
                                    }}
                                    style={{ width: '60px', padding: '0.25rem' }}
                                  />
                                </label>
                                <button
                                  onClick={() => {
                                    const newEquipment = character.equipment.filter(
                                      (_, i) => i !== actualIndex
                                    );
                                    setCharacter((prev) => ({ ...prev, equipment: newEquipment }));
                                  }}
                                  style={{
                                    padding: '0.25rem 0.5rem',
                                    fontSize: '0.8rem',
                                    background: '#ef4444',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {customEquipment.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                          <h5 style={{ marginBottom: '0.5rem', color: '#8b5cf6' }}>
                            Custom Equipment
                          </h5>
                          {customEquipment.map((item, index) => {
                            const actualIndex = character.equipment.findIndex((eq) => eq === item);
                            return (
                              <div
                                key={`custom-${actualIndex}`}
                                style={{
                                  marginBottom: '0.5rem',
                                  padding: '0.5rem',
                                  background: '#f3f4f6',
                                  borderRadius: '4px',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    marginBottom: '0.5rem',
                                  }}
                                >
                                  <input
                                    type="text"
                                    value={item.name || ''}
                                    onChange={(e) => {
                                      const newEquipment = [...character.equipment];
                                      newEquipment[actualIndex] = {
                                        ...newEquipment[actualIndex],
                                        name: e.target.value,
                                      };
                                      setCharacter((prev) => ({
                                        ...prev,
                                        equipment: newEquipment,
                                      }));
                                    }}
                                    placeholder="Item name"
                                    style={{ flex: 1, padding: '0.5rem' }}
                                  />
                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.25rem',
                                    }}
                                  >
                                    Qty:
                                    <input
                                      type="number"
                                      min="1"
                                      value={item.quantity}
                                      onChange={(e) => {
                                        const qty = parseInt(e.target.value) || 1;
                                        const newEquipment = [...character.equipment];
                                        newEquipment[actualIndex] = {
                                          ...newEquipment[actualIndex],
                                          quantity: qty,
                                        };
                                        setCharacter((prev) => ({
                                          ...prev,
                                          equipment: newEquipment,
                                        }));
                                      }}
                                      style={{ width: '60px', padding: '0.25rem' }}
                                    />
                                  </label>
                                  <button
                                    onClick={() => {
                                      const newEquipment = character.equipment.filter(
                                        (_, i) => i !== actualIndex
                                      );
                                      setCharacter((prev) => ({
                                        ...prev,
                                        equipment: newEquipment,
                                      }));
                                    }}
                                    style={{
                                      padding: '0.25rem 0.5rem',
                                      fontSize: '0.8rem',
                                      background: '#ef4444',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Feats Section */}
              <div
                className="feats-section"
                style={{ marginTop: '2rem', paddingTop: '2rem', borderTop: '1px solid #ddd' }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '1rem',
                  }}
                >
                  <h4 style={{ margin: 0 }}>Feats:</h4>
                </div>
                {character.class && (
                  <div className="proficiency-info" style={{ marginBottom: '1rem' }}>
                    <div className="skill-choice-info">
                      Feats selected: {character.feats?.length || 0} /{' '}
                      {getASIOpportunities(character)} ASI opportunities available
                    </div>
                    {character.feats &&
                      character.feats.length >= getASIOpportunities(character) && (
                        <div className="info-warning" style={{ marginTop: '0.5rem' }}>
                          Maximum feats reached for your level. Gain more levels to unlock
                          additional ASI opportunities.
                        </div>
                      )}
                  </div>
                )}

                <div className="form-group">
                  <label>Select Feat:</label>
                  <select
                    value=""
                    onChange={async (e) => {
                      const selectedFeatId = e.target.value;
                      if (selectedFeatId) {
                        const selectedFeat = allFeats.find((f) => f.id === selectedFeatId);
                        if (
                          selectedFeat &&
                          canSelectFeat(character) &&
                          meetsFeatPrerequisites(character, selectedFeat)
                        ) {
                          setCharacter((prev) => ({
                            ...prev,
                            feats: [...(prev.feats || []), { ...selectedFeat }],
                          }));
                        }
                      }
                    }}
                    disabled={!canSelectFeat(character)}
                  >
                    <option value="">
                      {canSelectFeat(character)
                        ? 'Select a Feat'
                        : 'No ASI opportunities available'}
                    </option>
                    {allFeats
                      .filter((feat) => {
                        // Don't show already selected feats
                        if (character.feats?.some((f) => f.id === feat.id)) return false;
                        return true;
                      })
                      .map((feat) => {
                        const isAvailable = meetsFeatPrerequisites(character, feat);
                        const reason = !isAvailable
                          ? getFeatUnavailableReason(character, feat)
                          : null;
                        return (
                          <option key={feat.id} value={feat.id} disabled={!isAvailable}>
                            {feat.name}
                            {reason ? ` ⚠️ (${reason})` : ''}
                          </option>
                        );
                      })}
                  </select>
                </div>

                {character.feats && character.feats.length > 0 && (
                  <div style={{ marginTop: '1rem' }}>
                    <h5 style={{ marginBottom: '0.5rem' }}>Selected Feats:</h5>
                    {character.feats.map((feat, index) => (
                      <div
                        key={`feat-${feat.id}-${index}`}
                        style={{
                          marginBottom: '0.5rem',
                          padding: '0.75rem',
                          background: '#f3f4f6',
                          borderRadius: '4px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            marginBottom: '0.5rem',
                          }}
                        >
                          <div style={{ flex: 1 }}>
                            <strong style={{ fontSize: '1em', color: '#111827' }}>
                              {feat.name}
                            </strong>
                          </div>
                          <button
                            onClick={() => {
                              const newFeats = character.feats.filter((_, i) => i !== index);
                              setCharacter((prev) => ({ ...prev, feats: newFeats }));
                            }}
                            style={{
                              padding: '0.25rem 0.5rem',
                              fontSize: '0.8rem',
                              background: '#ef4444',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              marginLeft: '0.5rem',
                            }}
                          >
                            Remove
                          </button>
                        </div>
                        {feat.description && (
                          <p
                            style={{
                              margin: '0.25rem 0 0 0',
                              fontSize: '0.85em',
                              color: '#374151',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {feat.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <SpellSelector
                character={character}
                allSpells={allSpells}
                setCharacter={setCharacter}
                onSpellsChange={(spells) => setCharacter((prev) => ({ ...prev, spells }))}
              />
            </div>
          </div>

          <div className="character-preview">
            <h3>Character Preview</h3>
            <div className="preview-card">
              <div className="preview-name">{character.name || 'Unnamed Character'}</div>
              <div className="preview-details">
                <div className="preview-race-class">
                  {character.race && character.class
                    ? `${character.race} ${character.class}`
                    : 'Select Race and Class'}
                </div>
                <div className="preview-level">Level {character.level}</div>
                {character.background && (
                  <div className="preview-background">{character.background}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CharacterCreator;
