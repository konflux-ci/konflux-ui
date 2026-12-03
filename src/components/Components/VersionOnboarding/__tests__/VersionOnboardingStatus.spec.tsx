import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingStatus from '../VersionOnboardingStatus';

describe('VersionOnboardingStatus', () => {
  it('renders the label for the given state', () => {
    render(<VersionOnboardingStatus info={{ state: VersionOnboardingState.Onboarded }} />);
    expect(screen.getByText('Onboarded')).toBeInTheDocument();
  });

  it('renders a View PR link when a PR url is present for a non-failed state', () => {
    render(
      <VersionOnboardingStatus
        info={{
          state: VersionOnboardingState.AwaitingPrMerge,
          prUrl: 'https://github.com/org/repo/pull/5',
        }}
      />,
    );
    expect(screen.getByText('View PR').closest('a')).toHaveAttribute(
      'href',
      'https://github.com/org/repo/pull/5',
    );
  });

  it('does not render a PR link when there is no PR url', () => {
    render(<VersionOnboardingStatus info={{ state: VersionOnboardingState.PendingOnboarding }} />);
    expect(screen.queryByText(/View/)).not.toBeInTheDocument();
  });

  it('labels the PR link "View last PR" when setup failed with a retained PR url', () => {
    render(
      <VersionOnboardingStatus
        info={{
          state: VersionOnboardingState.SetupFailed,
          prUrl: 'https://github.com/org/repo/pull/9',
        }}
      />,
    );
    expect(screen.getByText('View last PR').closest('a')).toHaveAttribute(
      'href',
      'https://github.com/org/repo/pull/9',
    );
    expect(screen.queryByText('View PR')).not.toBeInTheDocument();
  });

  it('shows the failure message in a tooltip when present', async () => {
    const user = userEvent.setup();
    render(
      <VersionOnboardingStatus
        info={{ state: VersionOnboardingState.SetupFailed, message: 'pipeline missing' }}
      />,
    );
    await user.hover(screen.getByText('Setup failed'));
    expect(await screen.findByText('pipeline missing')).toBeInTheDocument();
  });

  it('shows the failure message in a tooltip on keyboard focus', async () => {
    const user = userEvent.setup();
    render(
      <VersionOnboardingStatus
        info={{ state: VersionOnboardingState.SetupFailed, message: 'pipeline missing' }}
      />,
    );
    await user.tab();
    expect(screen.getByText('Setup failed').closest('[tabindex="0"]')).toHaveFocus();
    expect(await screen.findByText('pipeline missing')).toBeInTheDocument();
  });

  it('includes the version in the PR link accessible name', () => {
    render(
      <VersionOnboardingStatus
        info={{
          state: VersionOnboardingState.AwaitingPrMerge,
          prUrl: 'https://github.com/org/repo/pull/5',
        }}
        versionName="main"
      />,
    );
    expect(screen.getByRole('link', { name: 'View PR for main' })).toBeInTheDocument();
  });
});
