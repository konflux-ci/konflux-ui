import { render, screen } from '@testing-library/react';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { ComponentKind } from '~/types';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingCell from '../VersionOnboardingCell';

jest.mock('~/hooks/useVersionOnboardingState');

const useVersionOnboardingStateMock = useVersionOnboardingState as jest.Mock;

const mockComponent = { metadata: { name: 'frontend', namespace: 'test-ns' } } as ComponentKind;

describe('VersionOnboardingCell', () => {
  beforeEach(() => jest.clearAllMocks());

  it('passes the component and group row version to the hook', () => {
    useVersionOnboardingStateMock.mockReturnValue([
      { state: VersionOnboardingState.Onboarded },
      true,
    ]);
    render(<VersionOnboardingCell component={mockComponent} version="main" />);
    expect(useVersionOnboardingStateMock).toHaveBeenCalledWith(mockComponent, 'main');
  });

  it('renders the resulting state label', () => {
    useVersionOnboardingStateMock.mockReturnValue([
      {
        state: VersionOnboardingState.AwaitingPrMerge,
        prUrl: 'https://github.com/org/repo/pull/3',
      },
      true,
    ]);
    render(<VersionOnboardingCell component={mockComponent} version="main" />);
    expect(screen.getByText('Awaiting PR merge')).toBeInTheDocument();
    expect(screen.getByText('View PR').closest('a')).toHaveAttribute(
      'href',
      'https://github.com/org/repo/pull/3',
    );
  });

  it('still calls the hook (with an undefined version) when the group row has no resolvable version, and shows Status unavailable', () => {
    useVersionOnboardingStateMock.mockReturnValue([
      { state: VersionOnboardingState.StatusUnavailable },
      true,
    ]);
    render(<VersionOnboardingCell component={mockComponent} version={undefined} />);
    expect(useVersionOnboardingStateMock).toHaveBeenCalledWith(mockComponent, undefined);
    expect(screen.getByText('Status unavailable')).toBeInTheDocument();
  });

  it('shows a loading skeleton while the onboarding status is not yet loaded', () => {
    useVersionOnboardingStateMock.mockReturnValue([
      { state: VersionOnboardingState.PendingOnboarding },
      false,
    ]);
    render(<VersionOnboardingCell component={mockComponent} version="main" />);
    expect(screen.getByText('Loading version onboarding status')).toBeInTheDocument();
    expect(screen.queryByText('Pending onboarding')).not.toBeInTheDocument();
  });

  it('shows Status unavailable when the merge-check query errors', () => {
    useVersionOnboardingStateMock.mockReturnValue([
      {
        state: VersionOnboardingState.AwaitingPrMerge,
        prUrl: 'https://github.com/org/repo/pull/3',
      },
      true,
      new Error('network request failed'),
    ]);
    render(<VersionOnboardingCell component={mockComponent} version="main" />);
    expect(screen.getByText('Status unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Awaiting PR merge')).not.toBeInTheDocument();
  });
});
