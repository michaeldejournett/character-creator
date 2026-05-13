import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutoProficiencies } from './useAutoProficiencies';
import { classProficiencies } from '../data/classData';
import { backgroundProficiencies } from '../data/backgroundData';

describe('useAutoProficiencies', () => {
  const getInitialCharacter = () => ({
    class: '',
    background: '',
    skillProficiencies: {},
    savingThrowProficiencies: {},
  });

  it('sets saving throw proficiencies when class changes', () => {
    const setCharacter = vi.fn();
    let character = getInitialCharacter();

    const { rerender } = renderHook(
      (props) =>
        useAutoProficiencies(
          props.character,
          setCharacter,
          classProficiencies,
          backgroundProficiencies
        ),
      { initialProps: { character } }
    );

    act(() => {
      character = {
        ...character,
        class: 'Fighter',
        skillProficiencies: {},
        savingThrowProficiencies: {},
      };
      rerender({ character });
    });

    expect(setCharacter).toHaveBeenCalled();
    const updateFn = setCharacter.mock.calls[0][0];
    const prevState = { ...character, savingThrowProficiencies: {}, skillProficiencies: {} };
    const result = updateFn(prevState);
    expect(result.savingThrowProficiencies.Strength).toBe(true);
    expect(result.savingThrowProficiencies.Constitution).toBe(true);
  });

  it('does not update when class and background unchanged', () => {
    const setCharacter = vi.fn();
    const character = {
      ...getInitialCharacter(),
      class: 'Fighter',
      background: 'Soldier',
    };

    renderHook(() =>
      useAutoProficiencies(character, setCharacter, classProficiencies, backgroundProficiencies)
    );

    expect(setCharacter).not.toHaveBeenCalled();
  });
});
