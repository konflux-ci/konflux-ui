import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  VERSION_ONBOARDING_STATUS_REGISTRY,
  VersionOnboardingState,
} from '~/utils/version-onboarding-utils';
import VersionOnboardingStatusLegend from '../VersionOnboardingStatusLegend';

describe('VersionOnboardingStatusLegend', () => {
  it('renders a help trigger', () => {
    render(<VersionOnboardingStatusLegend />);
    expect(
      screen.getByRole('button', { name: 'Version onboarding statuses explained' }),
    ).toBeInTheDocument();
  });

  it('lists every status and its meaning when opened', async () => {
    const user = userEvent.setup();
    render(<VersionOnboardingStatusLegend />);
    await user.click(screen.getByRole('button', { name: 'Version onboarding statuses explained' }));

    Object.values(VersionOnboardingState).forEach((state) => {
      expect(
        screen.getByText(VERSION_ONBOARDING_STATUS_REGISTRY.getLabel(state)),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/fully onboarded/)).toBeInTheDocument();
    expect(screen.getByText(/could not confirm the config PR was merged/)).toBeInTheDocument();
    expect(screen.getByText('Onboarded').closest('.pf-v6-c-label')).toHaveClass('pf-m-green');
    expect(screen.getByText('Onboarded').closest('.pf-v6-c-label')).toHaveClass('pf-m-outline');
    // grey is PatternFly's default label color, so a neutral state carries no color modifier
    const neutral = screen.getByText('Status unavailable').closest('.pf-v6-c-label');
    ['pf-m-green', 'pf-m-blue', 'pf-m-yellow', 'pf-m-red', 'pf-m-orange'].forEach((cls) => {
      expect(neutral).not.toHaveClass(cls);
    });
  });
});
