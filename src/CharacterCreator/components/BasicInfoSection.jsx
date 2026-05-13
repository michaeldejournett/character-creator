import React from 'react';
import { FaUser } from 'react-icons/fa';

const BasicInfoSection = ({
  character,
  setCharacter,
  races,
  classes,
  backgrounds,
  availableSubclasses,
  loadingSubclasses,
}) => {
  return (
    <div className="sheet-section">
      <h3 className="section-title">
        <FaUser />
        Basic Information
      </h3>
      <div className="form-group">
        <label>Character Name:</label>
        <input
          type="text"
          value={character.name}
          onChange={(e) => setCharacter((prev) => ({ ...prev, name: e.target.value }))}
          placeholder="Enter character name"
        />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>Race:</label>
          <select
            value={character.race}
            onChange={(e) => setCharacter((prev) => ({ ...prev, race: e.target.value }))}
          >
            <option value="">Select Race</option>
            {races.map((race) => (
              <option key={race} value={race}>
                {race}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Class:</label>
          <select
            value={character.class}
            onChange={(e) => setCharacter((prev) => ({ ...prev, class: e.target.value }))}
          >
            <option value="">Select Class</option>
            {classes.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Level:</label>
          <input
            type="number"
            min="1"
            max="20"
            value={character.level}
            onChange={(e) => {
              const level = parseInt(e.target.value) || 1;
              const clampedLevel = Math.min(Math.max(level, 1), 20);
              setCharacter((prev) => ({ ...prev, level: clampedLevel }));
            }}
          />
        </div>
      </div>
      <div className="form-group">
        <label>Background:</label>
        <select
          value={character.background}
          onChange={(e) => setCharacter((prev) => ({ ...prev, background: e.target.value }))}
        >
          <option value="">Select Background</option>
          {backgrounds.map((bg) => (
            <option key={bg} value={bg}>
              {bg}
            </option>
          ))}
        </select>
      </div>
      {character.class && (
        <div className="form-group">
          <label>Subclass:</label>
          <select
            value={character.subclass}
            onChange={(e) => setCharacter((prev) => ({ ...prev, subclass: e.target.value }))}
            disabled={loadingSubclasses}
          >
            <option value="">Select Subclass</option>
            {availableSubclasses.map((subclass) => (
              <option key={subclass} value={subclass}>
                {subclass}
              </option>
            ))}
          </select>
          {loadingSubclasses && (
            <span style={{ fontSize: '0.9em', color: '#666', marginLeft: '0.5rem' }}>
              Loading...
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default BasicInfoSection;
