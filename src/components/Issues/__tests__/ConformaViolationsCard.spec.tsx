import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TrackEvents } from '~/analytics';
import { renderWithQueryClientAndRouter } from '~/unit-test-utils/rendering-utils';
import { ConformaViolationsCard } from '../ConformaViolationsCard';
import { useWorkspaceConformaViolations } from '../useWorkspaceConformaViolations';

jest.mock('~/shared/providers/Namespace', () => ({
  useNamespace: () => 'test-ns',
}));

jest.mock('~/analytics/hooks', () => ({
  useTrackAnalyticsEvent: jest.fn(),
}));

const useTrackAnalyticsEventMock = jest.requireMock('~/analytics/hooks')
  .useTrackAnalyticsEvent as jest.Mock;

jest.mock('../useWorkspaceConformaViolations');

const mockHook = jest.mocked(useWorkspaceConformaViolations);

let trackEventMock: jest.Mock;

const renderCard = () => renderWithQueryClientAndRouter(<ConformaViolationsCard />);

describe('ConformaViolationsCard', () => {
  it('shows a discovery error instead of an indefinite skeleton', () => {
    mockHook.mockReturnValue({
      applications: [],
      exceptions: [],
      totalWarnings: 0,
      totalViolations: 0,
      loaded: true,
      settling: true,
      error: new Error('Discovery failed'),
    });
    renderWithQueryClientAndRouter(<ConformaViolationsCard />);
    expect(screen.getByText('Unable to load policy results')).toBeInTheDocument();
  });

  it('does not claim all applications passed when some reports failed', () => {
    mockHook.mockReturnValue({
      applications: [{ applicationName: 'acs', violationCount: 0, warningCount: 0 }],
      exceptions: [],
      totalWarnings: 0,
      totalViolations: 0,
      loaded: true,
      settling: false,
      partialError: new Error('Log failed'),
    });
    renderWithQueryClientAndRouter(<ConformaViolationsCard />);
    expect(screen.queryByText('All applications passed')).not.toBeInTheDocument();
    expect(screen.getByText('Some policy results could not be loaded')).toBeInTheDocument();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    trackEventMock = jest.fn();
    useTrackAnalyticsEventMock.mockReturnValue(trackEventMock);
  });

  it('shows a loading skeleton while data is not loaded', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [],
      exceptions: [],
      loaded: false,
      settling: false,
    });

    renderCard();
    expect(screen.getAllByText('Loading content').length).toBeGreaterThan(0);
    expect(screen.queryByText(/policy violation/)).not.toBeInTheDocument();
  });

  it('shows an all-passed message when there are no violations or warnings', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [{ applicationName: 'clean-app', violationCount: 0, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText('All applications passed')).toBeInTheDocument();
    expect(screen.queryByText(/policy violation/)).not.toBeInTheDocument();
  });

  it('shows an error state when a fatal error occurs', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [],
      exceptions: [],
      loaded: true,
      settling: false,
      error: new Error('fetch failed'),
    });

    renderCard();
    expect(screen.queryByText('All applications passed')).not.toBeInTheDocument();
    expect(screen.queryByText(/policy violation/)).not.toBeInTheDocument();
  });

  it('shows a partial error alert when some results could not be loaded', () => {
    mockHook.mockReturnValue({
      totalViolations: 1,
      totalWarnings: 0,
      applications: [{ applicationName: 'my-app', violationCount: 1, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
      partialError: new Error('log fetch failed'),
    });

    renderCard();
    expect(screen.getByText('Some policy results could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('log fetch failed')).toBeInTheDocument();
    expect(screen.getByText(/policy violation/)).toBeInTheDocument();
  });

  it('shows a generic partial error message when the error has no message', () => {
    mockHook.mockReturnValue({
      totalViolations: 1,
      totalWarnings: 0,
      applications: [{ applicationName: 'my-app', violationCount: 1, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
      partialError: new Error(),
    });

    renderCard();
    expect(
      screen.getByText(
        'One or more policy result fetches failed. Results shown may be incomplete.',
      ),
    ).toBeInTheDocument();
  });

  it('shows a no-data message when there are no evaluated applications', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText(/No policy evaluations found/)).toBeInTheDocument();
    expect(screen.queryByText('All applications passed')).not.toBeInTheDocument();
  });

  it('displays total policy violations count', () => {
    mockHook.mockReturnValue({
      totalViolations: 3,
      totalWarnings: 0,
      applications: [{ applicationName: 'my-app', violationCount: 3, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText('3', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/policy violations/)).toBeInTheDocument();
  });

  it('uses singular form for exactly 1 violation', () => {
    mockHook.mockReturnValue({
      totalViolations: 1,
      totalWarnings: 0,
      applications: [{ applicationName: 'my-app', violationCount: 1, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText(/policy violation$/)).toBeInTheDocument();
  });

  it('displays combined violations and warnings count when both are present', () => {
    mockHook.mockReturnValue({
      totalViolations: 2,
      totalWarnings: 3,
      applications: [{ applicationName: 'my-app', violationCount: 2, warningCount: 3 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText('2', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('3', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/policy violations/)).toBeInTheDocument();
    expect(screen.getAllByText(/warnings/).length).toBeGreaterThan(0);
  });

  it('shows a loading skeleton while results are still settling with no partial data', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [],
      exceptions: [],
      loaded: true,
      settling: true,
    });

    renderCard();
    expect(screen.getAllByText('Loading content').length).toBeGreaterThan(0);
    expect(screen.queryByText(/warning/)).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('shows a loading skeleton while settling even when applications are listed with zero counts', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 0,
      applications: [{ applicationName: 'clean-app', violationCount: 0, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: true,
    });

    renderCard();
    expect(screen.getAllByText('Loading content').length).toBeGreaterThan(0);
    expect(screen.queryByText(/warning/)).not.toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('displays total warnings count when there are no violations', () => {
    mockHook.mockReturnValue({
      totalViolations: 0,
      totalWarnings: 2,
      applications: [{ applicationName: 'app-b', violationCount: 0, warningCount: 2 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByText('2', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getAllByText(/warnings/).length).toBeGreaterThan(0);
  });

  it('renders per-application breakdown links', () => {
    mockHook.mockReturnValue({
      totalViolations: 5,
      totalWarnings: 0,
      applications: [
        { applicationName: 'app-one', violationCount: 3, warningCount: 0 },
        { applicationName: 'app-two', violationCount: 2, warningCount: 0 },
      ],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    expect(screen.getByRole('link', { name: 'app-one' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'app-two' })).toBeInTheDocument();
  });

  it('each app link points to the conforma-results tab', () => {
    mockHook.mockReturnValue({
      totalViolations: 1,
      totalWarnings: 0,
      applications: [{ applicationName: 'my-app', violationCount: 1, warningCount: 0 }],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    const link = screen.getByRole('link', { name: 'my-app' });
    expect(link).toHaveAttribute('href', expect.stringContaining('/conforma-results'));
  });

  it('tracks a conforma_violations_link_clicked event when an app link is clicked', async () => {
    const user = userEvent.setup();
    mockHook.mockReturnValue({
      totalViolations: 2,
      totalWarnings: 0,
      applications: [
        { applicationName: 'app-one', violationCount: 1, warningCount: 0 },
        { applicationName: 'app-two', violationCount: 1, warningCount: 0 },
      ],
      exceptions: [],
      loaded: true,
      settling: false,
    });

    renderCard();
    await user.click(screen.getByRole('link', { name: 'app-one' }));

    expect(trackEventMock).toHaveBeenCalledTimes(1);
    expect(trackEventMock).toHaveBeenCalledWith(
      TrackEvents.conforma_violations_link_clicked_event,
      {},
    );
  });
});
