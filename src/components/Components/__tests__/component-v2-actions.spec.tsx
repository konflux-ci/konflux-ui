import { renderHook } from '@testing-library/react';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { mockUseNamespaceHook } from '~/unit-test-utils/mock-namespace';
import { useAccessReviewForModel } from '~/utils/rbac';
import { requestConfigPr, VersionOnboardingState } from '~/utils/version-onboarding-utils';
import { componentCRMocks } from '../__data__/mock-data';
import { useComponentV2Actions } from '../component-v2-actions';

jest.mock('~/utils/rbac', () => ({
  useAccessReviewForModel: jest.fn(() => [true, true]),
}));

jest.mock('~/shared/components/modal/ModalProvider', () => ({
  useModalLauncher: jest.fn(() => jest.fn()),
}));

jest.mock('~/utils/version-onboarding-utils', () => ({
  ...jest.requireActual('~/utils/version-onboarding-utils'),
  requestConfigPr: jest.fn(),
}));

jest.mock('~/hooks/useVersionOnboardingState', () => ({
  useVersionOnboardingState: jest.fn(() => [{ state: 'pending-onboarding' }, true, undefined]),
}));

jest.mock('~/shared/components/toast/ToastProvider', () => ({
  useToast: () => ({ addToast: jest.fn() }),
}));

const useAccessReviewForModelMock = useAccessReviewForModel as jest.Mock;
const mockedComponent = componentCRMocks[0];

describe('useComponentV2Actions', () => {
  beforeEach(() => {
    mockUseNamespaceHook(mockedComponent.metadata?.namespace ?? '');
    useAccessReviewForModelMock.mockReturnValue([true, true]);
  });

  const findRequestConfigPrAction = (actions: ReturnType<typeof useComponentV2Actions>) =>
    actions.find((a) => a.label === 'Request config PR');

  it('should include the Request config PR action only when a version and the flag are given', () => {
    const withBoth = renderHook(() => useComponentV2Actions(mockedComponent, 'main', true)).result
      .current;
    expect(findRequestConfigPrAction(withBoth)).toBeDefined();

    const withoutFlag = renderHook(() => useComponentV2Actions(mockedComponent, 'main')).result
      .current;
    expect(findRequestConfigPrAction(withoutFlag)).toBeUndefined();

    const withoutVersion = renderHook(() => useComponentV2Actions(mockedComponent, undefined, true))
      .result.current;
    expect(findRequestConfigPrAction(withoutVersion)).toBeUndefined();
  });

  it('should call requestConfigPr with the component and version when the action fires', () => {
    const { result } = renderHook(() => useComponentV2Actions(mockedComponent, 'main', true));

    (findRequestConfigPrAction(result.current)?.cta as () => void)();

    expect(requestConfigPr).toHaveBeenCalledWith(mockedComponent, 'main');
  });

  it('should disable the Request config PR action while a request is already active', () => {
    (useVersionOnboardingState as jest.Mock).mockReturnValue([
      { state: VersionOnboardingState.ConfigPrRequested },
      true,
      undefined,
    ]);
    const { result } = renderHook(() => useComponentV2Actions(mockedComponent, 'main', true));

    const action = findRequestConfigPrAction(result.current);
    expect(action?.disabled).toBe(true);
    expect(action?.disabledTooltip).toMatch(/already/i);
  });

  it('should disable the Request config PR action without component patch permission', () => {
    useAccessReviewForModelMock.mockReturnValue([false, true]);
    const { result } = renderHook(() => useComponentV2Actions(mockedComponent, 'main', true));

    expect(findRequestConfigPrAction(result.current)?.disabled).toBe(true);
  });

  it('should return an empty array when the component is undefined', () => {
    const { result } = renderHook(() => useComponentV2Actions(undefined, 'main', true));
    expect(result.current).toEqual([]);
  });
});
