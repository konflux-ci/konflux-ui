import { act, screen, fireEvent } from '@testing-library/react';
import { mockedValidBannerConfig } from '~/components/KonfluxBanner/__data__/banner-data';
import { IssueSeverity } from '~/kite/issue-type';
import { useCriticalAndMajorIssues } from '~/kite/kite-hooks';
import { useActiveRouteChecker } from '../../hooks/useActiveRouteChecker';
import { createK8sUtilMock, routerRenderer } from '../../utils/test-utils';
import { AppRoot } from '../AppRoot';

jest.mock('../../hooks/useActiveRouteChecker', () => ({
  useActiveRouteChecker: jest.fn(),
}));

jest.mock('~/analytics/hooks', () => ({
  useJourneyTracker: jest.fn(),
  useTrackAnalyticsEvent: jest.fn(() => jest.fn()),
}));

jest.mock('../../hooks/useKonfluxPublicInfo', () => ({
  useKonfluxPublicInfo: jest.fn(() => [{ visibility: 'private' }]),
}));

// This mock ensures different features have different status
jest.mock('~/feature-flags/hooks', () => {
  const mockFn = jest.fn();
  return {
    useIsOnFeatureFlag: mockFn,
    IfFeature: ({ flag, children }: { flag: string; children: React.ReactNode }) => {
      const isEnabled = mockFn(flag);
      return isEnabled ? children : null;
    },
    createConditionsHook: jest.fn(),
  };
});
jest.mock('../../shared/providers/Namespace/NamespaceSwitcher', () => ({
  NamespaceSwitcher: jest.fn(() => <div data-test="namespace-switcher" />),
}));

jest.mock('~/kite/kite-hooks', () => ({
  useIssues: jest.fn(() => ({
    data: { data: [], total: 0, limit: 20, offset: 0 },
    isLoading: false,
    error: null,
  })),
  useInfiniteIssues: jest.fn(() => ({
    data: undefined,
    isLoading: false,
    error: null,
    fetchNextPage: jest.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
  })),
  useCriticalAndMajorIssues: jest.fn(),
}));

// Mock shared hooks since KonfluxBanner now uses them
jest.mock('../../shared/hooks', () => ({
  useResizeObserver: jest.fn((callback, element) => {
    // Call the callback immediately if element exists to simulate resize observer
    if (element && callback) {
      setTimeout(() => callback(), 0);
    }
  }),
  useForceRender: jest.fn(() => jest.fn()),
  useQueryParams: jest.fn(),
  useScrollContainer: jest.fn(),
  useScrollShadows: jest.fn(),
  useDeepCompareMemoize: jest.fn(),
  useMutationObserver: jest.fn(),
}));

const k8sWatchMock = createK8sUtilMock('useK8sWatchResource');
const mockUseCriticalAndMajorIssues = useCriticalAndMajorIssues as jest.Mock;

// Mock window.matchMedia for PatternFly components to fix:
// TypeError: window.matchMedia is not a function
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(), // deprecated
    removeListener: jest.fn(), // deprecated
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

describe('AppRoot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    k8sWatchMock.mockReturnValue({ data: null, isLoading: false, error: null });
    // Default mock - no issues
    mockUseCriticalAndMajorIssues.mockReturnValue({
      data: [
        {
          severity: IssueSeverity.CRITICAL,
          issues: [],
          total: 0,
          isLoading: false,
          error: null,
        },
        {
          severity: IssueSeverity.MAJOR,
          issues: [],
          total: 0,
          isLoading: false,
          error: null,
        },
      ],
      isLoaded: true,
      hasError: false,
    });
  });

  it('should render banner when useBanner returns a banner', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue(() => false);
    k8sWatchMock.mockReturnValue({ data: mockedValidBannerConfig, isLoading: false, error: null });
    routerRenderer(<AppRoot />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('should set CSS custom property when banner is present', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue(() => false);
    k8sWatchMock.mockReturnValue({ data: mockedValidBannerConfig, isLoading: false, error: null });

    // Mock document.documentElement.style.setProperty
    const mockSetProperty = jest.spyOn(document.documentElement.style, 'setProperty');

    // Create a mock element with offsetHeight before rendering
    const mockElement = document.createElement('div');
    mockElement.id = 'konflux-banner';
    Object.defineProperty(mockElement, 'offsetHeight', {
      configurable: true,
      value: 60,
    });

    // Mock getElementById to return our mock element
    const mockGetElementById = jest.spyOn(document, 'getElementById').mockReturnValue(mockElement);

    jest.useFakeTimers();
    try {
      routerRenderer(<AppRoot />);

      // Run the resize observer callback and the banner's 100 ms debounce.
      act(() => {
        jest.advanceTimersByTime(100);
      });
      expect(mockSetProperty).toHaveBeenCalledWith('--konflux-banner-height', '60px');
    } finally {
      jest.useRealTimers();
      mockSetProperty.mockRestore();
      mockGetElementById.mockRestore();
    }
  });

  it('should render AppRoot with header and sidebar', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue(() => false);

    routerRenderer(<AppRoot />);

    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('sidebar-toggle')).toBeInTheDocument();
  });

  it('should toggle sidebar when header button is clicked', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue(() => false);

    routerRenderer(<AppRoot />);

    expect(screen.getByTestId('sidebar-toggle')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('sidebar-toggle'));
    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
  });

  it('should show NamespaceSwitcher when route is not restricted', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue((route: string) => {
      return route === '/some-other-route';
    });

    routerRenderer(<AppRoot />);

    expect(screen.getByTestId('namespace-switcher')).toBeInTheDocument();
  });

  it('should not show NamespaceSwitcher on restricted routes', () => {
    (useActiveRouteChecker as jest.Mock).mockReturnValue((route: string) => {
      return route === '/' || route === '/namespaces';
    });

    routerRenderer(<AppRoot />);

    expect(screen.queryByTestId('namespace-switcher')).not.toBeInTheDocument();
  });
});
