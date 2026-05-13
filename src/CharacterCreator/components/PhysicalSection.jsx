import React from 'react';
import { FaUser } from 'react-icons/fa';

const PhysicalSection = ({ character, setCharacter }) => {
  return (
    <>
      <div className="sheet-section">
        <h3 className="section-title">
          <FaUser />
          Physical Characteristics
        </h3>
        <div className="form-row">
          <div className="form-group">
            <label>Age:</label>
            <input
              type="text"
              value={character.age}
              onChange={(e) => setCharacter((prev) => ({ ...prev, age: e.target.value }))}
              placeholder="e.g., 25 years"
            />
          </div>
          <div className="form-group">
            <label>Height:</label>
            <input
              type="text"
              value={character.height}
              onChange={(e) => setCharacter((prev) => ({ ...prev, height: e.target.value }))}
              placeholder="e.g., 5 feet 10 inches"
            />
          </div>
          <div className="form-group">
            <label>Weight:</label>
            <input
              type="text"
              value={character.weight}
              onChange={(e) => setCharacter((prev) => ({ ...prev, weight: e.target.value }))}
              placeholder="e.g., 180 lbs"
            />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label>Eyes:</label>
            <input
              type="text"
              value={character.eyes}
              onChange={(e) => setCharacter((prev) => ({ ...prev, eyes: e.target.value }))}
              placeholder="e.g., Green"
            />
          </div>
          <div className="form-group">
            <label>Skin:</label>
            <input
              type="text"
              value={character.skin}
              onChange={(e) => setCharacter((prev) => ({ ...prev, skin: e.target.value }))}
              placeholder="e.g., Fair"
            />
          </div>
          <div className="form-group">
            <label>Hair:</label>
            <input
              type="text"
              value={character.hair}
              onChange={(e) => setCharacter((prev) => ({ ...prev, hair: e.target.value }))}
              placeholder="e.g., Brown"
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default PhysicalSection;
