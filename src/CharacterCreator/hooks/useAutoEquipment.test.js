import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAutoEquipment } from './useAutoEquipment';

describe('useAutoEquipment', () => {
  const mockFetchClassDetails = vi.fn();
  const mockFetchBackgroundDetails = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updates equipment when class changes', async () => {
    const mockClassDetails = {
      starting_equipment: [{ equipment: { index: 'chain-mail', name: 'Chain Mail' }, quantity: 1 }],
    };
    mockFetchClassDetails.mockResolvedValue(mockClassDetails);
    mockFetchBackgroundDetails.mockResolvedValue({ starting_equipment: [] });

    const setCharacter = vi.fn();
    let character = {
      class: '',
      background: '',
      equipment: [],
      currency: { gp: 0 },
    };

    const { rerender } = renderHook(
      (props) =>
        useAutoEquipment(
          props.character,
          setCharacter,
          mockFetchClassDetails,
          mockFetchBackgroundDetails
        ),
      { initialProps: { character } }
    );

    character = { ...character, class: 'Fighter' };
    rerender({ character });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(mockFetchClassDetails).toHaveBeenCalledWith('Fighter');
  });

  it('does not update when class and background unchanged', () => {
    const setCharacter = vi.fn();
    const character = {
      class: 'Fighter',
      background: 'Soldier',
      equipment: [],
      currency: { gp: 0 },
    };

    renderHook(() =>
      useAutoEquipment(character, setCharacter, mockFetchClassDetails, mockFetchBackgroundDetails)
    );

    expect(mockFetchClassDetails).not.toHaveBeenCalled();
  });
});
