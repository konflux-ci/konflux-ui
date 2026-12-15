import { renderHook, waitFor } from '@testing-library/react';
import { evaluateConditions } from '../conditions';
import { createConditionsHook } from '../hooks';
import { FeatureFlagsStore } from '../store';

jest.mock('../conditions', () => {
  const actual = jest.requireActual('../conditions');
  return {
    ...actual,
    evaluateConditions: jest.fn(),
  };
});

const mockEvaluateConditions = evaluateConditions as jest.MockedFunction<typeof evaluateConditions>;

describe('createConditionsHook', () => {
  beforeEach(() => {
    localStorage.clear();
    history.replaceState(null, '', '/');
    FeatureFlagsStore.refresh();
    mockEvaluateConditions.mockReset();
  });

  it('re-renders when ensureConditions publishes a new conditions snapshot', async () => {
    mockEvaluateConditions.mockResolvedValue({
      isKiteServiceEnabled: false,
    });

    const useKite = createConditionsHook(['isKiteServiceEnabled']);
    const { result } = renderHook(() => useKite());

    await waitFor(() => {
      expect(result.current.isKiteServiceEnabled).toBe(false);
    });

    mockEvaluateConditions.mockResolvedValue({
      isKiteServiceEnabled: true,
    });

    await waitFor(async () => {
      await FeatureFlagsStore.ensureConditions(['isKiteServiceEnabled']);
      expect(result.current.isKiteServiceEnabled).toBe(true);
    });
  });
});
