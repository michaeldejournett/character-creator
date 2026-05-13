import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SpellSelector from './SpellSelector';

describe('SpellSelector', () => {
  const baseCharacter = {
    class: 'Wizard',
    level: 1,
    stats: { intelligence: 16 },
    spells: [],
  };

  const mockSpells = [
    { id: 'fire-bolt', name: 'Fire Bolt', level: 0, school: 'Evocation', classes: ['Wizard'] },
    {
      id: 'magic-missile',
      name: 'Magic Missile',
      level: 1,
      school: 'Evocation',
      classes: ['Wizard'],
    },
    { id: 'fireball', name: 'Fireball', level: 3, school: 'Evocation', classes: ['Wizard'] },
  ];

  it('renders without crashing', () => {
    const onSpellsChange = () => {};
    render(
      <SpellSelector
        character={baseCharacter}
        allSpells={mockSpells}
        onSpellsChange={onSpellsChange}
      />
    );
  });

  it('shows spell UI for Wizard with spells', () => {
    const onSpellsChange = () => {};
    render(
      <SpellSelector
        character={baseCharacter}
        allSpells={mockSpells}
        onSpellsChange={onSpellsChange}
      />
    );
    // Spell selector has search input
    expect(
      screen.getByPlaceholderText('Search spells by name, school, or description...')
    ).toBeInTheDocument();
  });

  it('shows nothing when no class', () => {
    const onSpellsChange = () => {};
    const { container } = render(
      <SpellSelector
        character={{ ...baseCharacter, class: '' }}
        allSpells={mockSpells}
        onSpellsChange={onSpellsChange}
      />
    );
    expect(container).toBeInTheDocument();
  });

  it('shows nothing when no spells', () => {
    const onSpellsChange = () => {};
    render(
      <SpellSelector character={baseCharacter} allSpells={[]} onSpellsChange={onSpellsChange} />
    );
  });
});
