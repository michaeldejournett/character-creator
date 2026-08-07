import { FaShieldAlt } from 'react-icons/fa';
import {
  createEmptyWeapon,
  getWeaponAbilityMod,
  calculateAttackBonus,
  calculateDamage,
} from '../utils/weaponHelpers';
import { hasWeaponProficiency } from '../utils/proficiencies';
import { getProficiencyBonus } from '../utils/calculations';
import { classWeaponProficiencies, specificWeaponProficiencies } from '../data/classData';

const WeaponsSection = ({ character, setCharacter, weaponsData }) => {
  return (
    <>
      <div className="sheet-section">
        <h3 className="section-title">
          <FaShieldAlt />
          Weapons
          <button
            className="add-button"
            onClick={() => {
              if (character.weapons.length < 3) {
                const newWeapon = createEmptyWeapon();
                setCharacter((prev) => ({
                  ...prev,
                  weapons: [...prev.weapons, newWeapon],
                }));
              }
            }}
            disabled={character.weapons.length >= 3}
            style={{
              marginLeft: '1rem',
              padding: '0.5rem 1rem',
              fontSize: '0.9rem',
              opacity: character.weapons.length >= 3 ? 0.5 : 1,
              cursor: character.weapons.length >= 3 ? 'not-allowed' : 'pointer',
            }}
          >
            + Add Weapon {character.weapons.length >= 3 ? '(Max 3)' : ''}
          </button>
        </h3>
        {character.class && (
          <div className="proficiency-info" style={{ marginBottom: '1rem' }}>
            <div className="skill-choice-info">
              Weapon Proficiencies:{' '}
              {(() => {
                const profs = classWeaponProficiencies[character.class];
                const specific = specificWeaponProficiencies[character.class] || [];
                let text = '';

                if (profs?.simple && profs?.martial) {
                  text = 'Simple, Martial';
                } else if (profs?.simple) {
                  text = 'Simple';
                } else if (profs?.martial) {
                  text = 'Martial';
                } else {
                  text = 'None';
                }

                if (specific.length > 0) {
                  if (character.class === 'Wizard' || character.class === 'Sorcerer') {
                    text = `Specific weapons only: ${specific.map((w) => (w === 'light-crossbow' ? 'Light Crossbow' : w === 'hand-crossbow' ? 'Hand Crossbow' : w.charAt(0).toUpperCase() + w.slice(1).replace(/-/g, ' '))).join(', ')}`;
                  } else {
                    text += ` (plus ${specific.map((w) => (w === 'hand-crossbow' ? 'Hand Crossbow' : w === 'light-crossbow' ? 'Light Crossbow' : w.charAt(0).toUpperCase() + w.slice(1).replace(/-/g, ' '))).join(', ')})`;
                  }
                }

                return text;
              })()}
            </div>
            <div className="info-text" style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
              Attack Bonus = Ability Modifier (STR or DEX)
              {classWeaponProficiencies[character.class]?.simple ||
              classWeaponProficiencies[character.class]?.martial
                ? ' + Proficiency Bonus'
                : ' (when proficient)'}
            </div>
          </div>
        )}
        {character.weapons.length === 0 && (
          <div className="info-text" style={{ marginTop: '1rem', fontStyle: 'italic' }}>
            No weapons added yet. Click &quot;Add Weapon&quot; to get started. (Maximum 3 weapons)
          </div>
        )}
        {character.weapons.length >= 3 && (
          <div
            className="info-text"
            style={{ marginTop: '1rem', color: '#6b7280', fontSize: '0.85rem' }}
          >
            Maximum of 3 weapons reached. Remove a weapon to add another.
          </div>
        )}
        {character.weapons.map((weapon, index) => {
          const weaponData =
            weapon.weaponId && weapon.weaponId !== 'custom'
              ? weaponsData.find((w) => w.id === weapon.weaponId)
              : null;
          const effectiveWeapon = weaponData || weapon;
          const isProficient = character.class
            ? hasWeaponProficiency(
                effectiveWeapon,
                character.class,
                classWeaponProficiencies,
                specificWeaponProficiencies
              )
            : false;
          const attackBonus = calculateAttackBonus(effectiveWeapon, character);
          const damage = calculateDamage(effectiveWeapon, character);

          return (
            <div
              key={`weapon-${index}-${weapon.weaponId || 'empty'}`}
              className="weapon-entry"
              style={{
                marginBottom: '1.5rem',
                padding: '1rem',
                border: '1px solid #ddd',
                borderRadius: '4px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.5rem',
                }}
              >
                <h4 style={{ margin: 0 }}>Weapon {index + 1}</h4>
                <button
                  onClick={() => {
                    const newWeapons = character.weapons.filter((_, i) => i !== index);
                    setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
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
              <div className="form-row">
                <div className="form-group" style={{ flex: '2' }}>
                  <label>Weapon:</label>
                  <select
                    value={weapon.weaponId || ''}
                    onChange={(e) => {
                      const selectedId = e.target.value;
                      if (selectedId === 'custom') {
                        const newWeapons = [...character.weapons];
                        newWeapons[index] = {
                          ...createEmptyWeapon(),
                          weaponId: 'custom',
                          isCustom: true,
                        };
                        setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                      } else if (selectedId) {
                        const selectedWeapon = weaponsData.find((w) => w.id === selectedId);
                        if (selectedWeapon) {
                          const newWeapons = [...character.weapons];
                          newWeapons[index] = {
                            ...selectedWeapon,
                            weaponId: selectedId, // Ensure weaponId is set
                            attackBonus: calculateAttackBonus(selectedWeapon, character),
                            damage: calculateDamage(selectedWeapon, character),
                          };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }
                      } else {
                        // Reset weapon if empty selection
                        const newWeapons = [...character.weapons];
                        newWeapons[index] = createEmptyWeapon();
                        setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                      }
                    }}
                  >
                    <option value="">Select Weapon</option>
                    <optgroup label="Simple Melee">
                      {weaponsData
                        .filter((w) => w.category === 'simple' && !w.properties.ranged)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.damageDice} {w.damageType})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Simple Ranged">
                      {weaponsData
                        .filter((w) => w.category === 'simple' && w.properties.ranged)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.damageDice} {w.damageType})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Martial Melee">
                      {weaponsData
                        .filter((w) => w.category === 'martial' && !w.properties.ranged)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.damageDice} {w.damageType})
                          </option>
                        ))}
                    </optgroup>
                    <optgroup label="Martial Ranged">
                      {weaponsData
                        .filter((w) => w.category === 'martial' && w.properties.ranged)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.damageDice} {w.damageType})
                          </option>
                        ))}
                    </optgroup>
                    <option value="custom">Custom Weapon</option>
                  </select>
                  {weapon.weaponId && weapon.weaponId !== 'custom' && (
                    <div style={{ marginTop: '0.5rem' }}>
                      {character.class ? (
                        <>
                          {isProficient ? (
                            <div
                              className="info-text"
                              style={{
                                fontSize: '0.85rem',
                                color: '#22c55e',
                                fontWeight: 500,
                                padding: '0.5rem',
                                background: '#f0fdf4',
                                borderRadius: '4px',
                                border: '1px solid #86efac',
                              }}
                            >
                              ✓ Proficient with this weapon ({effectiveWeapon.category})
                              <div
                                style={{
                                  fontSize: '0.75rem',
                                  marginTop: '0.25rem',
                                  color: '#166534',
                                }}
                              >
                                You add your proficiency bonus to attack rolls with this weapon.
                              </div>
                            </div>
                          ) : (
                            <div
                              className="info-warning"
                              style={{
                                fontSize: '0.85rem',
                                padding: '0.5rem',
                                borderRadius: '4px',
                                border: '1px solid #fbbf24',
                              }}
                            >
                              ⚠️ NOT Proficient with this weapon ({effectiveWeapon.category})
                              <div
                                style={{
                                  fontSize: '0.75rem',
                                  marginTop: '0.25rem',
                                  color: '#92400e',
                                }}
                              >
                                You do NOT add your proficiency bonus to attack rolls. You can still
                                use the weapon, but with a lower attack bonus.
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="info-text" style={{ fontSize: '0.8rem', color: '#6b7280' }}>
                          Select a class to see proficiency status
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label>Attack Bonus:</label>
                  <input
                    type="text"
                    value={attackBonus >= 0 ? `+${attackBonus}` : `${attackBonus}`}
                    readOnly
                    style={{ background: '#f5f5f5', cursor: 'not-allowed' }}
                  />
                  {character.class && effectiveWeapon && effectiveWeapon.category && (
                    <div
                      className="info-text"
                      style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}
                    >
                      {(() => {
                        const abilityMod = getWeaponAbilityMod(effectiveWeapon, character.stats);
                        const profBonus = isProficient ? getProficiencyBonus(character.level) : 0;
                        const abilityName =
                          effectiveWeapon.properties?.finesse ||
                          effectiveWeapon.abilityMod === 'either'
                            ? 'STR or DEX (higher)'
                            : effectiveWeapon.properties?.ranged ||
                                effectiveWeapon.abilityMod === 'DEX'
                              ? 'DEX'
                              : 'STR';
                        return `Ability Mod (${abilityName}): ${abilityMod >= 0 ? '+' : ''}${abilityMod}${profBonus > 0 ? ` + Proficiency: +${profBonus}` : ' (not proficient)'} = ${attackBonus >= 0 ? '+' : ''}${attackBonus}`;
                      })()}
                    </div>
                  )}
                </div>
                <div className="form-group">
                  <label>Damage:</label>
                  <input
                    type="text"
                    value={damage}
                    readOnly
                    style={{ background: '#f5f5f5', cursor: 'not-allowed' }}
                  />
                  <div className="info-text" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                    Auto-calculated
                  </div>
                </div>
              </div>
              {weapon.weaponId === 'custom' || weapon.isCustom ? (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '1rem',
                    background: '#f9f9f9',
                    borderRadius: '4px',
                  }}
                >
                  <h5 style={{ marginTop: 0, marginBottom: '0.5rem' }}>Custom Weapon Details</h5>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Weapon Name:</label>
                      <input
                        type="text"
                        value={weapon.name || ''}
                        onChange={(e) => {
                          const newWeapons = [...character.weapons];
                          newWeapons[index] = { ...newWeapons[index], name: e.target.value };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }}
                        placeholder="e.g., Flame Sword"
                      />
                    </div>
                    <div className="form-group">
                      <label>Category:</label>
                      <select
                        value={weapon.category || ''}
                        onChange={(e) => {
                          const newWeapons = [...character.weapons];
                          newWeapons[index] = {
                            ...newWeapons[index],
                            category: e.target.value,
                          };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }}
                      >
                        <option value="">Select Category</option>
                        <option value="simple">Simple</option>
                        <option value="martial">Martial</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Damage Dice:</label>
                      <input
                        type="text"
                        value={weapon.damageDice || ''}
                        onChange={(e) => {
                          const newWeapons = [...character.weapons];
                          newWeapons[index] = {
                            ...newWeapons[index],
                            damageDice: e.target.value,
                          };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }}
                        placeholder="e.g., 1d8"
                      />
                    </div>
                    <div className="form-group">
                      <label>Damage Type:</label>
                      <select
                        value={weapon.damageType || ''}
                        onChange={(e) => {
                          const newWeapons = [...character.weapons];
                          newWeapons[index] = {
                            ...newWeapons[index],
                            damageType: e.target.value,
                          };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }}
                      >
                        <option value="">Select Type</option>
                        <option value="slashing">Slashing</option>
                        <option value="piercing">Piercing</option>
                        <option value="bludgeoning">Bludgeoning</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Ability Modifier:</label>
                      <select
                        value={weapon.abilityMod || 'STR'}
                        onChange={(e) => {
                          const newWeapons = [...character.weapons];
                          const props = { ...(weapon.properties || {}) };
                          if (e.target.value === 'either') {
                            props.finesse = true;
                          } else {
                            props.finesse = false;
                            if (e.target.value === 'DEX') {
                              props.ranged = true;
                            }
                          }
                          newWeapons[index] = {
                            ...newWeapons[index],
                            abilityMod: e.target.value,
                            properties: props,
                          };
                          setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                        }}
                      >
                        <option value="STR">Strength</option>
                        <option value="DEX">Dexterity</option>
                        <option value="either">Finesse (STR or DEX)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label style={{ display: 'block', marginBottom: '0.5rem' }}>
                        Properties:
                      </label>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {[
                          'finesse',
                          'ranged',
                          'thrown',
                          'versatile',
                          'light',
                          'heavy',
                          'twoHanded',
                        ].map((prop) => (
                          <label
                            key={prop}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                          >
                            <input
                              type="checkbox"
                              checked={(weapon.properties && weapon.properties[prop]) || false}
                              onChange={(e) => {
                                const newWeapons = [...character.weapons];
                                const props = { ...(weapon.properties || {}) };
                                props[prop] = e.target.checked;
                                newWeapons[index] = {
                                  ...newWeapons[index],
                                  properties: props,
                                };
                                setCharacter((prev) => ({ ...prev, weapons: newWeapons }));
                              }}
                            />
                            <span style={{ fontSize: '0.85rem', textTransform: 'capitalize' }}>
                              {prop === 'twoHanded' ? 'Two-Handed' : prop}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  {weapon.category && character.class && (
                    <div style={{ marginTop: '0.5rem' }}>
                      {hasWeaponProficiency(weapon, character.class) ? (
                        <div
                          className="info-text"
                          style={{
                            fontSize: '0.85rem',
                            color: '#22c55e',
                            fontWeight: 500,
                            padding: '0.5rem',
                            background: '#f0fdf4',
                            borderRadius: '4px',
                            border: '1px solid #86efac',
                          }}
                        >
                          ✓ Proficient with this weapon ({weapon.category})
                          <div
                            style={{
                              fontSize: '0.75rem',
                              marginTop: '0.25rem',
                              color: '#166534',
                            }}
                          >
                            You add your proficiency bonus to attack rolls with this weapon.
                          </div>
                        </div>
                      ) : (
                        <div
                          className="info-warning"
                          style={{
                            fontSize: '0.85rem',
                            padding: '0.5rem',
                            borderRadius: '4px',
                            border: '1px solid #fbbf24',
                          }}
                        >
                          ⚠️ NOT Proficient with this weapon ({weapon.category})
                          <div
                            style={{
                              fontSize: '0.75rem',
                              marginTop: '0.25rem',
                              color: '#92400e',
                            }}
                          >
                            You do NOT add your proficiency bonus to attack rolls. You can still use
                            the weapon, but with a lower attack bonus.
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                weaponData && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: '#666' }}>
                    <div>
                      Type: {effectiveWeapon.damageType} |{' '}
                      {effectiveWeapon.properties.finesse ? 'Finesse' : ''}{' '}
                      {effectiveWeapon.properties.ranged ? 'Ranged' : 'Melee'}{' '}
                      {effectiveWeapon.properties.thrown ? 'Thrown' : ''}{' '}
                      {effectiveWeapon.properties.versatile ? 'Versatile' : ''}{' '}
                      {effectiveWeapon.properties.light ? 'Light' : ''}{' '}
                      {effectiveWeapon.properties.heavy ? 'Heavy' : ''}{' '}
                      {effectiveWeapon.properties.twoHanded ? 'Two-Handed' : ''}
                    </div>
                    {effectiveWeapon.versatileDamage && (
                      <div style={{ marginTop: '0.25rem' }}>
                        Versatile: {effectiveWeapon.versatileDamage}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default WeaponsSection;
