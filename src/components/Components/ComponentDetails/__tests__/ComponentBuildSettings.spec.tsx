import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useModalLauncher } from '~/components/modal/ModalProvider';
import usePACState, { PACState } from '~/hooks/usePACState';
import { mockUseNamespaceHook, renderWithQueryClientAndRouter } from '~/unit-test-utils';
import { TrackEvents, useTrackEvent } from '~/utils/analytics';
import { mockComponent } from '../__data__/mockComponentDetails';
import ComponentBuildSettings, {
  getHelpPopoverText,
  getBuildTriggerText,
} from '../tabs/ComponentBuildSettings';

jest.mock('~/hooks/usePACState', () => ({
  ...jest.requireActual('~/hooks/usePACState'),
  __esModule: true,
  default: jest.fn(),
}));

jest.mock('~/components/modal/ModalProvider', () => ({
  ...jest.requireActual('~/components/modal/ModalProvider'),
  useModalLauncher: jest.fn(),
}));

jest.mock('~/utils/analytics', () => ({
  ...jest.requireActual('~/utils/analytics'),
  useTrackEvent: jest.fn(),
}));

const usePACStateMock = usePACState as jest.Mock;
const useModalLauncherMock = useModalLauncher as jest.Mock;
const useTrackEventMock = useTrackEvent as jest.Mock;

describe('getHelpPopoverText', () => {
  it('renders the correct help popover text for enabled PACState', () => {
    expect(getHelpPopoverText(PACState.ready)).toBe(
      'A new build pipeline run is automatically triggered with every commit to the source code.',
    );
  });

  it('renders the correct help popover text for disabled PACState', () => {
    expect(getHelpPopoverText(PACState.disabled)).toBe(
      'Trigger a new build manually from the component’s action menu. To enable an automatic trigger with every commit, upgrade to the Custom build pipeline plan.',
    );
  });
});

describe('getBuildTriggerText', () => {
  it('renders the correct build trigger text based on PACState value', () => {
    expect(getBuildTriggerText(PACState.disabled)).toBe('Manual');
    expect(getBuildTriggerText(PACState.ready)).toBe('Automatic');
  });
});

describe('ComponentBuildSettings', () => {
  const showModal = jest.fn();
  const track = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseNamespaceHook('test-ns');
    usePACStateMock.mockReturnValue(PACState.ready);
    useModalLauncherMock.mockReturnValue(showModal);
    useTrackEventMock.mockReturnValue(track);
  });

  it('should render the build pipeline plan label and the build trigger', () => {
    renderWithQueryClientAndRouter(<ComponentBuildSettings component={mockComponent} />);

    expect(screen.getByText('Build pipeline plan')).toBeInTheDocument();
    expect(screen.getByText('Custom')).toBeInTheDocument();
    expect(screen.getByText('Build trigger')).toBeInTheDocument();
    expect(screen.getByText('Automatic')).toBeInTheDocument();
  });

  it('should render the manual build trigger when pipeline as code is disabled', () => {
    usePACStateMock.mockReturnValue(PACState.disabled);
    renderWithQueryClientAndRouter(<ComponentBuildSettings component={mockComponent} />);

    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.queryByText('Automatic')).not.toBeInTheDocument();
  });

  it('should render the edit action next to the build pipeline plan label', () => {
    renderWithQueryClientAndRouter(<ComponentBuildSettings component={mockComponent} />);

    const buildPipeline = screen.getByTestId('edit-build-pipeline');
    expect(
      within(buildPipeline).getByRole('button', { name: 'Edit build pipeline plan' }),
    ).toBeInTheDocument();
  });

  it('should open the customize pipeline modal when the edit action is clicked', async () => {
    const user = userEvent.setup();
    renderWithQueryClientAndRouter(<ComponentBuildSettings component={mockComponent} />);

    await user.click(screen.getByRole('button', { name: 'Edit build pipeline plan' }));

    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('should track the edit action click', async () => {
    const user = userEvent.setup();
    renderWithQueryClientAndRouter(<ComponentBuildSettings component={mockComponent} />);

    await user.click(screen.getByRole('button', { name: 'Edit build pipeline plan' }));

    expect(track).toHaveBeenCalledWith(TrackEvents.ButtonClicked, {
      link_name: 'manage-build-pipeline',
      link_location: 'component-list-label',
      component_name: 'human-resources',
      app_name: 'test-application',
      namespace: 'test-ns',
    });
  });
});
