import React from 'react';
import { FaShieldAlt } from 'react-icons/fa';
import { getModifier, getProficiencyBonus } from '../utils/calculations';
import {
  getAutomaticProficiencies,
  canToggleSkill,
  getSkillChoicesAllowed,
  countSelectedSkills,
  canToggleSavingThrow,
} from '../utils/proficiencies';
import { classProficiencies } from '../data/classData';
import { backgroundProficiencies } from '../data/backgroundData';

const SkillsSection = ({ character, setCharacter }) => {
  const auto = getAutomaticProficiencies(character, classProficiencies, backgroundProficiencies);
  return (
    <>
      <div className="sheet-section">
        <h3 className="section-title">
          <FaShieldAlt />
          Skills & Proficiencies
          <span className="proficiency-badge">
            Proficiency Bonus: +{getProficiencyBonus(character.level)}
          </span>
        </h3>
        {character.class && (
          <div className="proficiency-info">
            <div className="skill-choice-info">
              Skill Choices: {countSelectedSkills(character, auto, classProficiencies)} /{' '}
              {getSkillChoicesAllowed(character.class, classProficiencies)} remaining
              {auto.skills.length > 0 && (
                <span className="auto-proficiencies">
                  {' '}
                  (+
                  {auto.skills.length} from background)
                </span>
              )}
            </div>
            {countSelectedSkills(character, auto, classProficiencies) >=
              getSkillChoicesAllowed(character.class, classProficiencies) && (
              <div className="info-warning">
                Maximum skill proficiencies reached. Uncheck a skill to choose another.
              </div>
            )}
          </div>
        )}
        <div className="skills-container">
          <div className="skill-group">
            <h4 className="skill-group-title">Strength</h4>
            {['Athletics'].map((skillKey) => {
              const canToggle = canToggleSkill(skillKey, character, auto, classProficiencies);
              const isAuto = auto.skills.includes(skillKey);
              return (
                <label
                  key={skillKey}
                  className={`skill-checkbox ${!canToggle ? 'disabled' : ''} ${isAuto ? 'auto-proficient' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.skillProficiencies[skillKey]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle || !e.target.checked) {
                        setCharacter((prev) => ({
                          ...prev,
                          skillProficiencies: {
                            ...prev.skillProficiencies,
                            [skillKey]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    Athletics{isAuto && <span className="auto-badge"> (Background)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats.strength);
                      const totalMod =
                        baseMod +
                        (character.skillProficiencies[skillKey]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="skill-group">
            <h4 className="skill-group-title">Dexterity</h4>
            {[
              { key: 'Acrobatics', label: 'Acrobatics', stat: 'dexterity' },
              { key: 'SleightofHand', label: 'Sleight of Hand', stat: 'dexterity' },
              { key: 'Stealth', label: 'Stealth', stat: 'dexterity' },
            ].map((skill) => {
              const canToggle = canToggleSkill(skill.key, character, auto, classProficiencies);
              const isAuto = auto.skills.includes(skill.key);
              return (
                <label
                  key={skill.key}
                  className={`skill-checkbox ${!canToggle ? 'disabled' : ''} ${isAuto ? 'auto-proficient' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.skillProficiencies[skill.key]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle || !e.target.checked) {
                        setCharacter((prev) => ({
                          ...prev,
                          skillProficiencies: {
                            ...prev.skillProficiencies,
                            [skill.key]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    {skill.label}
                    {isAuto && <span className="auto-badge"> (Background)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats[skill.stat]);
                      const totalMod =
                        baseMod +
                        (character.skillProficiencies[skill.key]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="skill-group">
            <h4 className="skill-group-title">Intelligence</h4>
            {[
              { key: 'Arcana', label: 'Arcana', stat: 'intelligence' },
              { key: 'History', label: 'History', stat: 'intelligence' },
              { key: 'Investigation', label: 'Investigation', stat: 'intelligence' },
              { key: 'Nature', label: 'Nature', stat: 'intelligence' },
              { key: 'Religion', label: 'Religion', stat: 'intelligence' },
            ].map((skill) => {
              const canToggle = canToggleSkill(skill.key, character, auto, classProficiencies);
              const isAuto = auto.skills.includes(skill.key);
              return (
                <label
                  key={skill.key}
                  className={`skill-checkbox ${!canToggle ? 'disabled' : ''} ${isAuto ? 'auto-proficient' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.skillProficiencies[skill.key]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle || !e.target.checked) {
                        setCharacter((prev) => ({
                          ...prev,
                          skillProficiencies: {
                            ...prev.skillProficiencies,
                            [skill.key]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    {skill.label}
                    {isAuto && <span className="auto-badge"> (Background)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats[skill.stat]);
                      const totalMod =
                        baseMod +
                        (character.skillProficiencies[skill.key]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="skill-group">
            <h4 className="skill-group-title">Wisdom</h4>
            {[
              { key: 'Animal', label: 'Animal Handling', stat: 'wisdom' },
              { key: 'Insight', label: 'Insight', stat: 'wisdom' },
              { key: 'Medicine', label: 'Medicine', stat: 'wisdom' },
              { key: 'Perception', label: 'Perception', stat: 'wisdom' },
              { key: 'Survival', label: 'Survival', stat: 'wisdom' },
            ].map((skill) => {
              const canToggle = canToggleSkill(skill.key, character, auto, classProficiencies);
              const isAuto = auto.skills.includes(skill.key);
              return (
                <label
                  key={skill.key}
                  className={`skill-checkbox ${!canToggle ? 'disabled' : ''} ${isAuto ? 'auto-proficient' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.skillProficiencies[skill.key]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle || !e.target.checked) {
                        setCharacter((prev) => ({
                          ...prev,
                          skillProficiencies: {
                            ...prev.skillProficiencies,
                            [skill.key]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    {skill.label}
                    {isAuto && <span className="auto-badge"> (Background)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats[skill.stat]);
                      const totalMod =
                        baseMod +
                        (character.skillProficiencies[skill.key]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="skill-group">
            <h4 className="skill-group-title">Charisma</h4>
            {[
              { key: 'Deception', label: 'Deception', stat: 'charisma' },
              { key: 'Intimidation', label: 'Intimidation', stat: 'charisma' },
              { key: 'Performance', label: 'Performance', stat: 'charisma' },
              { key: 'Persuasion', label: 'Persuasion', stat: 'charisma' },
            ].map((skill) => {
              const canToggle = canToggleSkill(skill.key, character, auto, classProficiencies);
              const isAuto = auto.skills.includes(skill.key);
              return (
                <label
                  key={skill.key}
                  className={`skill-checkbox ${!canToggle ? 'disabled' : ''} ${isAuto ? 'auto-proficient' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.skillProficiencies[skill.key]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle || !e.target.checked) {
                        setCharacter((prev) => ({
                          ...prev,
                          skillProficiencies: {
                            ...prev.skillProficiencies,
                            [skill.key]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    {skill.label}
                    {isAuto && <span className="auto-badge"> (Background)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats[skill.stat]);
                      const totalMod =
                        baseMod +
                        (character.skillProficiencies[skill.key]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="saving-throws-section">
          <h4 className="skill-group-title">Saving Throw Proficiencies</h4>
          {character.class && (
            <div className="proficiency-info">
              <div className="skill-choice-info">
                Saving throws are automatically granted by your class
                {auto.savingThrows.length > 0 && (
                  <span className="auto-proficiencies"> ({auto.savingThrows.join(', ')})</span>
                )}
              </div>
            </div>
          )}
          <div className="saving-throws-grid">
            {Object.entries({
              Strength: 'strength',
              Dexterity: 'dexterity',
              Constitution: 'constitution',
              Intelligence: 'intelligence',
              Wisdom: 'wisdom',
              Charisma: 'charisma',
            }).map(([saveName, statKey]) => {
              const isAuto = auto.savingThrows.includes(saveName);
              const canToggle = canToggleSavingThrow(saveName, auto);
              return (
                <label
                  key={saveName}
                  className={`skill-checkbox ${isAuto ? 'auto-proficient' : ''} ${!canToggle ? 'disabled' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={character.savingThrowProficiencies[saveName]}
                    disabled={!canToggle}
                    onChange={(e) => {
                      if (canToggle) {
                        setCharacter((prev) => ({
                          ...prev,
                          savingThrowProficiencies: {
                            ...prev.savingThrowProficiencies,
                            [saveName]: e.target.checked,
                          },
                        }));
                      }
                    }}
                  />
                  <span>
                    {saveName}
                    {isAuto && <span className="auto-badge"> (Class)</span>}
                  </span>
                  <span className="skill-modifier">
                    {(() => {
                      const baseMod = getModifier(character.stats[statKey]);
                      const totalMod =
                        baseMod +
                        (character.savingThrowProficiencies[saveName]
                          ? getProficiencyBonus(character.level)
                          : 0);
                      return totalMod >= 0 ? `+${totalMod}` : `${totalMod}`;
                    })()}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};

export default SkillsSection;
