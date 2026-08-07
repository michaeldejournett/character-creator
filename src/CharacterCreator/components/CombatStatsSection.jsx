import { useMemo } from 'react';
import { FaShieldAlt, FaDice } from 'react-icons/fa';
import {
  hasArmorProficiency,
  hasShieldProficiency,
  meetsStrengthRequirement,
  getStrengthRequirement,
} from '../utils/proficiencies';
import { getModifier } from '../utils/calculations';
import { classArmorProficiencies, classHitDice } from '../data/classData';

function rollDie(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

const CombatStatsSection = ({ character, setCharacter, armors, currentAC }) => {
  const hitDie = classHitDice[character.class] || null;
  const conMod = getModifier(character.stats?.constitution ?? 10);
  const level = character.level || 1;

  const rolledLevels = useMemo(() => (character.hpRolls || []).length, [character.hpRolls]);
  const nextLevel = rolledLevels + 1;

  function rollForLevel(lvl) {
    // Level 1 always gets max hit die
    const roll = lvl === 1 ? hitDie : rollDie(hitDie);
    const total = Math.max(1, roll + conMod);
    return { level: lvl, roll, conMod, total };
  }

  function handleRollNext() {
    if (!hitDie || nextLevel > level) return;
    const entry = rollForLevel(nextLevel);
    const newRolls = [...(character.hpRolls || []), entry];
    const newMax = newRolls.reduce((sum, r) => sum + r.total, 0);
    setCharacter((prev) => ({
      ...prev,
      hpRolls: newRolls,
      hp: { ...prev.hp, max: newMax, current: newMax },
    }));
  }

  function handleRollAll() {
    if (!hitDie) return;
    const newRolls = [];
    for (let lvl = 1; lvl <= level; lvl++) {
      newRolls.push(rollForLevel(lvl));
    }
    const newMax = newRolls.reduce((sum, r) => sum + r.total, 0);
    setCharacter((prev) => ({
      ...prev,
      hpRolls: newRolls,
      hp: { ...prev.hp, max: newMax, current: newMax },
    }));
  }

  function handleClearRolls() {
    setCharacter((prev) => ({
      ...prev,
      hpRolls: [],
      hp: { ...prev.hp, max: 0, current: 0 },
    }));
  }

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

                let warningMsg = '';
                if (!isProficient && character.class) {
                  warningMsg += `${character.class} is not proficient with this armor type. You will have disadvantage on ability checks, saving throws, and attack rolls.`;
                }
                if (!meetsStrReq && strReq) {
                  if (warningMsg) warningMsg += '\n\n';
                  warningMsg += `This armor requires Strength ${strReq}. Your Strength is ${character.stats.strength}. Your speed is reduced by 10 feet.`;
                }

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

        {/* HP Section */}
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

        {/* HP Rolling */}
        {hitDie && (
          <div
            style={{
              marginTop: '0.75rem',
              padding: '0.75rem',
              background: '#f3f4f6',
              borderRadius: '6px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                flexWrap: 'wrap',
                marginBottom: rolledLevels > 0 ? '0.5rem' : 0,
              }}
            >
              <FaDice style={{ color: '#6b7280' }} />
              <span style={{ fontSize: '0.85em', color: '#374151', fontWeight: 500 }}>
                Hit Die: d{hitDie}
                {conMod !== 0 && (
                  <span style={{ color: '#6b7280', fontWeight: 400 }}>
                    {' '}
                    (CON {conMod >= 0 ? '+' : ''}
                    {conMod} per level)
                  </span>
                )}
              </span>
              {rolledLevels < level && (
                <button
                  onClick={handleRollNext}
                  style={rollBtn}
                  title={`Roll HP for level ${nextLevel}`}
                >
                  Roll Level {nextLevel}
                </button>
              )}
              <button onClick={handleRollAll} style={rollBtn} title="Re-roll HP for all levels">
                Roll All ({level} {level === 1 ? 'level' : 'levels'})
              </button>
              {rolledLevels > 0 && (
                <button onClick={handleClearRolls} style={clearBtn}>
                  Clear
                </button>
              )}
            </div>

            {rolledLevels > 0 && (
              <div style={{ fontSize: '0.8em', color: '#4b5563' }}>
                {character.hpRolls.map((r) => (
                  <span
                    key={r.level}
                    style={{
                      display: 'inline-block',
                      marginRight: '0.5rem',
                      background: '#e5e7eb',
                      borderRadius: '3px',
                      padding: '1px 5px',
                    }}
                    title={
                      r.level === 1
                        ? `Level 1: max (${r.roll}) + CON ${r.conMod >= 0 ? '+' : ''}${r.conMod} = ${r.total}`
                        : `Level ${r.level}: rolled ${r.roll} + CON ${r.conMod >= 0 ? '+' : ''}${r.conMod} = ${r.total}`
                    }
                  >
                    Lv{r.level}: {r.total}
                    {r.level === 1 && (
                      <span style={{ color: '#9ca3af', fontSize: '0.85em' }}> (max)</span>
                    )}
                  </span>
                ))}
                {rolledLevels < level && (
                  <span style={{ color: '#9ca3af' }}>
                    + {level - rolledLevels} level{level - rolledLevels !== 1 ? 's' : ''} not yet
                    rolled
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

const rollBtn = {
  padding: '2px 10px',
  fontSize: '0.8em',
  background: '#2563eb',
  color: '#fff',
  border: 'none',
  borderRadius: '4px',
  cursor: 'pointer',
};

const clearBtn = {
  padding: '2px 8px',
  fontSize: '0.8em',
  background: 'none',
  color: '#6b7280',
  border: '1px solid #d1d5db',
  borderRadius: '4px',
  cursor: 'pointer',
};

export default CombatStatsSection;
