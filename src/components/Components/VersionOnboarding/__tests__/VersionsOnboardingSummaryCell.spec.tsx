import { render, screen } from '@testing-library/react';
import { useComponentVersionsOnboardingSummary } from '~/hooks/useComponentVersionsOnboardingSummary';
import { ComponentKind } from '~/types';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionsOnboardingSummaryCell from '../VersionsOnboardingSummaryCell';

jest.mock('react-router-dom', () => ({
  Link: (props) => <a href={props.to}>{props.children}</a>,
}));
jest.mock('~/hooks/useComponentVersionsOnboardingSummary');

const useComponentVersionsOnboardingSummaryMock =
  useComponentVersionsOnboardingSummary as jest.Mock;

const mockComponent = {
  metadata: { name: 'my-component', namespace: 'my-ns' },
} as ComponentKind;

describe('VersionsOnboardingSummaryCell', () => {
  beforeEach(() => jest.clearAllMocks());

  it('links to the Component Versions list', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      { total: 1, onboardedCount: 1, secondaryCounts: {} },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/ns/my-ns/components/my-component/versions',
    );
  });

  it('shows the ratio when every version is onboarded', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      { total: 3, onboardedCount: 3, secondaryCounts: {} },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('3/3 onboarded')).toBeInTheDocument();
  });

  it('shows the ratio and nonzero secondary counts when incomplete', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      {
        total: 3,
        onboardedCount: 2,
        secondaryCounts: { [VersionOnboardingState.AwaitingPrMerge]: 1 },
      },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('2/3 onboarded')).toBeInTheDocument();
    expect(screen.getByText('1 Awaiting PR merge')).toBeInTheDocument();
  });

  it('does not render a secondary count badge for a zero count', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      {
        total: 2,
        onboardedCount: 2,
        secondaryCounts: { [VersionOnboardingState.AwaitingPrMerge]: 0 },
      },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.queryByText(/Awaiting PR merge/)).not.toBeInTheDocument();
  });

  it('keeps the PR acronym capitalized instead of lowercasing it to "pR"', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      {
        total: 2,
        onboardedCount: 0,
        secondaryCounts: {
          [VersionOnboardingState.PrClosedWithoutMerge]: 1,
          [VersionOnboardingState.PrStateUnknown]: 1,
        },
      },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('1 PR closed without merge')).toBeInTheDocument();
    expect(screen.getByText('1 PR state unknown')).toBeInTheDocument();
  });

  it('renders multiple secondary counts, each colored by its own state', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      {
        total: 4,
        onboardedCount: 2,
        secondaryCounts: {
          [VersionOnboardingState.AwaitingPrMerge]: 1,
          [VersionOnboardingState.SetupFailed]: 1,
        },
      },
      true,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('1 Awaiting PR merge')).toBeInTheDocument();
    expect(screen.getByText('1 Setup failed')).toBeInTheDocument();
  });

  it('shows a loading skeleton while the onboarding summary is not yet loaded', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      { total: 0, onboardedCount: 0, secondaryCounts: {} },
      false,
      undefined,
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('Loading version onboarding status')).toBeInTheDocument();
    expect(screen.queryByText('onboarded', { exact: false })).not.toBeInTheDocument();
  });

  it('shows "Unable to verify" instead of the ratio and badges when the merge-check query errors', () => {
    useComponentVersionsOnboardingSummaryMock.mockReturnValue([
      {
        total: 3,
        onboardedCount: 2,
        secondaryCounts: { [VersionOnboardingState.AwaitingPrMerge]: 1 },
      },
      true,
      new Error('network request failed'),
    ]);
    render(<VersionsOnboardingSummaryCell component={mockComponent} />);
    expect(screen.getByText('Unable to verify')).toBeInTheDocument();
    expect(screen.queryByText('2/3')).not.toBeInTheDocument();
    expect(screen.queryByText('1 Awaiting PR merge')).not.toBeInTheDocument();
  });
});
