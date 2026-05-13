import React from 'react';
import { FaShieldAlt, FaDice } from 'react-icons/fa';
import { getModifierString } from '../utils/calculations';

const AbilityScoresSection = ({ character, setCharacter, rollStats }) => {
  return (
    <div className="sheet-section">
      <h3 className="section-title">
        <FaShieldAlt />
        Ability Scores
        <button className="roll-button" onClick={rollStats}>
          <FaDice />
          Roll Stats
        </button>
      </h3>
      <div className="stats-grid">
        {Object.entries(character.stats).map(([stat, value]) => (
          <div key={stat} className="stat-item">
            <label className="stat-name">{stat.charAt(0).toUpperCase() + stat.slice(1)}</label>
            <div className="stat-controls">
              <button
                className="stat-button"
                onClick={() => {
                  if (value > 1) {
                    setCharacter((prev) => ({
                      ...prev,
                      stats: { ...prev.stats, [stat]: value - 1 },
                    }));
                  }
                }}
                disabled={value <= 1}
                title="Decrease"
              >
                -
              </button>
              <div className="stat-value">{value}</div>
              <button
                className="stat-button"
                onClick={() => {
                  if (value < 30) {
                    setCharacter((prev) => ({
                      ...prev,
                      stats: { ...prev.stats, [stat]: value + 1 },
                    }));
                  }
                }}
                disabled={value >= 30}
                title="Increase"
              >
                +
              </button>
            </div>
            <div className="stat-modifier">{getModifierString(value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AbilityScoresSection;
