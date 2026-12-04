import { render, screen } from '@testing-library/react';
import { VersionOnboardingState } from '~/utils/version-onboarding-utils';
import VersionOnboardingLabel from '../VersionOnboardingLabel';

describe('VersionOnboardingLabel', () => {
  it.each([
    [VersionOnboardingState.PendingOnboarding, 'Pending onboarding'],
    [VersionOnboardingState.ConfigPrRequested, 'Config PR requested'],
    [VersionOnboardingState.AwaitingPrMerge, 'Awaiting PR merge'],
    [VersionOnboardingState.Onboarded, 'Onboarded'],
    [VersionOnboardingState.PrClosedWithoutMerge, 'PR closed without merge'],
    [VersionOnboardingState.SetupFailed, 'Setup failed'],
    [VersionOnboardingState.ConfigurationNotVerified, 'Configuration not verified'],
    [VersionOnboardingState.PrStateUnknown, 'PR state unknown'],
    [VersionOnboardingState.StatusUnavailable, 'Status unavailable'],
  ])('renders the expected text for %s', (state, expectedText) => {
    render(<VersionOnboardingLabel state={state} />);
    expect(screen.getByText(expectedText)).toBeInTheDocument();
  });

  it('uses the green color for a success state', () => {
    render(<VersionOnboardingLabel state={VersionOnboardingState.Onboarded} />);
    const label = screen.getByText('Onboarded').closest('.pf-v6-c-label');
    expect(label).toHaveClass('pf-m-green');
  });

  it('uses no color modifier for a neutral (grey) state', () => {
    render(<VersionOnboardingLabel state={VersionOnboardingState.StatusUnavailable} />);
    const label = screen.getByText('Status unavailable').closest('.pf-v6-c-label');
    // grey is PatternFly's default label color, so it carries no color modifier class;
    // asserted one class at a time because a negated multi-class check passes if ANY is absent
    ['pf-m-green', 'pf-m-blue', 'pf-m-yellow', 'pf-m-red', 'pf-m-orange'].forEach((cls) => {
      expect(label).not.toHaveClass(cls);
    });
  });

  it('renders as an outline label', () => {
    render(<VersionOnboardingLabel state={VersionOnboardingState.Onboarded} />);
    const label = screen.getByText('Onboarded').closest('.pf-v6-c-label');
    expect(label).toHaveClass('pf-m-outline');
  });

  it('prepends prefixText before the state text when given', () => {
    render(<VersionOnboardingLabel state={VersionOnboardingState.Onboarded} prefixText="1" />);
    expect(screen.getByText('1 Onboarded')).toBeInTheDocument();
  });

  it('renders just the state text when prefixText is not given', () => {
    render(<VersionOnboardingLabel state={VersionOnboardingState.Onboarded} />);
    expect(screen.getByText('Onboarded')).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ Onboarded/)).not.toBeInTheDocument();
  });
});
