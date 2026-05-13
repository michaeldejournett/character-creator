import React from 'react';
import { FaShieldAlt } from 'react-icons/fa';
import {
  hasArmorProficiency,
  hasShieldProficiency,
  meetsStrengthRequirement,
  getStrengthRequirement,
} from '../utils/proficiencies';
import { classArmorProficiencies } from '../data/classData';

const CombatStatsSection = ({ character, setCharacter, armors, currentAC }) => {
  return (
    <>
      <div className="sheet-section">
        <h3 className="section-title">
          <FaShieldAlt />
          Combat Stats
        </h3>
        <div className="form-row">
          <div className="form-group">
            <label>Armor:</label>
            <select
              value={character.armor}
              onChange={(e) => {
                const newArmor = e.target.value;
                const isProficient = hasArmorProficiency(
                  newArmor,
                  character.class,
                  classArmorProficiencies,
                  armors
                );
                const meetsStrReq = meetsStrengthRequirement(
                  newArmor,
                  character.stats.strength,
                  armors
                );
                const strReq = getStrengthRequirement(newArmor, armors);

                // Build warning message
                let warningMsg = '';
                if (!isProficient && character.class) {
                  warningMsg += `${character.class} is not proficient with this armor type. You will have disadvantage on ability checks, saving throws, and attack rolls.`;
                }
                if (!meetsStrReq && strReq) {
                  if (warningMsg) warningMsg += '\n\n';
                  warningMsg += `This armor requires Strength ${strReq}. Your Strength is ${character.stats.strength}. Your speed is reduced by 10 feet.`;
                }

                // Show warning if needed, but always allow selection
                if (warningMsg && (!isProficient || !meetsStrReq)) {
                  if (window.confirm(`Warning:\n\n${warningMsg}\n\nContinue?`)) {
                    setCharacter((prev) => ({ ...prev, armor: newArmor }));
                  }
                } else {
                  setCharacter((prev) => ({ ...prev, armor: newArmor }));
                }
              }}
            >
              {armors.map((armor) => {
                const isProficient =
                  !armor.type ||
                  hasArmorProficiency(
                    armor.value,
                    character.class,
                    classArmorProficiencies,
                    armors
                  );
                const meetsStrReq =
                  !armor.strengthReq ||
                  meetsStrengthRequirement(armor.value, character.stats.strength, armors);
                const warnings = [];
                if (character.class && armor.type && !isProficient) {
                  warnings.push('Not Proficient');
                }
                if (armor.strengthReq && !meetsStrReq) {
                  warnings.push(`STR ${armor.strengthReq}+ required`);
                }
                return (
                  <option key={armor.value} value={armor.value}>
                    {armor.label}
                    {warnings.length > 0 ? ` ⚠️ (${warnings.join(', ')})` : ''}
                  </option>
                );
              })}
            </select>
            {character.armor && character.armor !== 'None' && character.armor !== '' && (
              <div style={{ marginTop: '0.5rem' }}>
                {!hasArmorProficiency(
                  character.armor,
                  character.class,
                  classArmorProficiencies,
                  armors
                ) && (
                  <div className="info-warning">
                    ⚠️ Not proficient - disadvantage on checks, saves, and attacks
                  </div>
                )}
                {!meetsStrengthRequirement(character.armor, character.stats.strength, armors) && (
                  <div
                    className="info-warning"
                    style={{
                      marginTop: !hasArmorProficiency(
                        character.armor,
                        character.class,
                        classArmorProficiencies,
                        armors
                      )
                        ? '0.25rem'
                        : '0',
                    }}
                  >
                    ⚠️ Strength {getStrengthRequirement(character.armor, armors)} required (you have{' '}
                    {character.stats.strength}) - speed reduced by 10 ft
                  </div>
                )}
                {hasArmorProficiency(
                  character.armor,
                  character.class,
                  classArmorProficiencies,
                  armors
                ) &&
                  meetsStrengthRequirement(character.armor, character.stats.strength, armors) && (
                    <div className="info-text" style={{ color: '#22c55e', fontWeight: 500 }}>
                      ✓ Proficient
                    </div>
                  )}
              </div>
            )}
          </div>
          <div className="form-group">
            <label>
              <input
                type="checkbox"
                checked={character.shield}
                disabled={
                  character.class && !hasShieldProficiency(character.class, classArmorProficiencies)
                }
                onChange={(e) => {
                  if (
                    hasShieldProficiency(character.class, classArmorProficiencies) ||
                    !e.target.checked
                  ) {
                    setCharacter((prev) => ({ ...prev, shield: e.target.checked }));
                  } else {
                    if (
                      window.confirm(
                        `Warning: ${character.class} is not proficient with shields. You will have disadvantage on ability checks, saving throws, and attack rolls. Continue?`
                      )
                    ) {
                      setCharacter((prev) => ({ ...prev, shield: e.target.checked }));
                    }
                  }
                }}
              />{' '}
              Shield (+2 AC)
              {character.class &&
                !hasShieldProficiency(character.class, classArmorProficiencies) && (
                  <span style={{ marginLeft: '0.5rem', color: '#f59e0b', fontSize: '0.85rem' }}>
                    (Not Proficient)
                  </span>
                )}
              {character.class &&
                hasShieldProficiency(character.class, classArmorProficiencies) && (
                  <span style={{ marginLeft: '0.5rem', color: '#22c55e', fontSize: '0.85rem' }}>
                    ✓ Proficient
                  </span>
                )}
            </label>
            {character.shield &&
              !hasShieldProficiency(character.class, classArmorProficiencies) && (
                <div className="info-warning" style={{ marginTop: '0.5rem' }}>
                  ⚠️ Not proficient - disadvantage on checks, saves, and attacks
                </div>
              )}
          </div>
          <div className="form-group">
            <label>AC: {currentAC}</label>
            <div className="info-text">
              {character.class === 'Monk' &&
              (!character.armor || character.armor === '' || character.armor === 'None')
                ? 'Unarmored Defense: 10 + DEX + WIS'
                : character.class === 'Barbarian' &&
                    (!character.armor || character.armor === '' || character.armor === 'None')
                  ? 'Unarmored Defense: 10 + DEX + CON'
                  : 'Calculated from armor and DEX'}
            </div>
          </div>
          <div className="form-group">
            <label>Speed (ft):</label>
            <input
              type="number"
              min="0"
              value={character.speed}
              onChange={(e) =>
                setCharacter((prev) => ({ ...prev, speed: parseInt(e.target.value) || 30 }))
              }
            />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>HP Max:</label>
            <input
              type="number"
              min="0"
              value={character.hp.max || ''}
              onChange={(e) =>
                setCharacter((prev) => ({
                  ...prev,
                  hp: { ...prev.hp, max: parseInt(e.target.value) || 0 },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>HP Current:</label>
            <input
              type="number"
              min="0"
              value={character.hp.current || ''}
              onChange={(e) =>
                setCharacter((prev) => ({
                  ...prev,
                  hp: { ...prev.hp, current: parseInt(e.target.value) || 0 },
                }))
              }
            />
          </div>
          <div className="form-group">
            <label>HP Temp:</label>
            <input
              type="number"
              min="0"
              value={character.hp.temp || ''}
              onChange={(e) =>
                setCharacter((prev) => ({
                  ...prev,
                  hp: { ...prev.hp, temp: parseInt(e.target.value) || 0 },
                }))
              }
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default CombatStatsSection;
