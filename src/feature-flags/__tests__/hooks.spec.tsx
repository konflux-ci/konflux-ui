import { act, renderHook, waitFor } from '@testing-library/react';
import { createConditionsHook } from '../hooks';
import { FeatureFlagsStore } from '../store';

jest.mock('../store', () => ({
  FeatureFlagsStore: {
    ensureConditions: jest.fn(),
    subscribe: jest.fn(() => () => undefined),
    conditions: {} as Record<string, boolean>,
  },
}));

type MockedFeatureFlagsStore = {
  ensureConditions: jest.Mock;
  subscribe: jest.Mock;
  conditions: Record<string, boolean>;
};

const mockStore = FeatureFlagsStore as unknown as MockedFeatureFlagsStore;

describe('createConditionsHook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.conditions = {
      isKiteServiceEnabled: true,
    };
    mockStore.subscribe.mockImplementation(() => () => undefined);
  });

  it('returns false until ensureConditions settles, even when a persisted condition is true', async () => {
    let resolveEnsure: () => void = () => undefined;
    mockStore.ensureConditions.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveEnsure = resolve;
        }),
    );

    const useKite = createConditionsHook(['isKiteServiceEnabled']);
    const { result } = renderHook(() => useKite());

    expect(result.current.isKiteServiceEnabled).toBe(false);
    expect(mockStore.ensureConditions).toHaveBeenCalledWith(['isKiteServiceEnabled']);

    act(() => {
      resolveEnsure();
    });

    await waitFor(() => {
      expect(result.current.isKiteServiceEnabled).toBe(true);
    });
  });

  it('stays false after the check when the live condition is false', async () => {
    mockStore.conditions = {
      isKiteServiceEnabled: false,
    };
    mockStore.ensureConditions.mockResolvedValue(undefined);

    const useKite = createConditionsHook(['isKiteServiceEnabled']);
    const { result } = renderHook(() => useKite());

    await waitFor(() => {
      expect(mockStore.ensureConditions).toHaveBeenCalled();
    });
    expect(result.current.isKiteServiceEnabled).toBe(false);
  });
});
