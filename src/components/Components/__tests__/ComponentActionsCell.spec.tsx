import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useVersionOnboardingState } from '~/hooks/useVersionOnboardingState';
import { COMPONENT_LINKED_SECRETS_V2_PATH } from '~/routes/paths';
import { ComponentKind } from '~/types';
import { renderWithQueryClientAndRouter } from '~/unit-test-utils/rendering-utils';
import { startNewBuildV2 } from '~/utils/component-utils';
import { useAccessReviewForModel } from '~/utils/rbac';
import { requestConfigPr, VersionOnboardingState } from '~/utils/version-onboarding-utils';
import ComponentActionsCell from '../ComponentActionsCell';

const showModalMock = jest.fn();
const component = {
  metadata: { name: 'comp', namespace: 'test-namespace' },
  spec: {},
} as ComponentKind;

jest.mock('~/shared/providers/Namespace/useNamespaceInfo', () => ({
  useNamespace: () => 'test-namespace',
}));

jest.mock('~/utils/rbac', () => ({
  useAccessReviewForModel: jest.fn(),
}));

jest.mock('~/utils/component-utils', () => ({
  startNewBuildV2: jest.fn(),
}));

jest.mock('~/shared/components/modal/ModalProvider', () => ({
  useModalLauncher: () => showModalMock,
}));

jest.mock('~/utils/version-onboarding-utils', () => ({
  ...jest.requireActual('~/utils/version-onboarding-utils'),
  requestConfigPr: jest.fn(),
}));

jest.mock('~/hooks/useVersionOnboardingState', () => ({
  useVersionOnboardingState: jest.fn(() => [{ state: 'pending-onboarding' }, true, undefined]),
}));

const mockAddToast = jest.fn();
jest.mock('~/shared/components/toast/ToastProvider', () => ({
  useToast: () => ({ addToast: mockAddToast }),
}));

describe('ComponentActionsCell', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useAccessReviewForModel as jest.Mock).mockImplementation(() => [true, true]);
    // clearAllMocks does not remove mockReturnValue overrides set by earlier tests
    (useVersionOnboardingState as jest.Mock).mockReturnValue([
      { state: 'pending-onboarding' },
      true,
      undefined,
    ]);
  });

  const openMenuAndClick = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(screen.getByTestId('kebab-button'));
    await user.click(await screen.findByText(label));
  };

  it('should start a build for the single version when a version is given', async () => {
    (startNewBuildV2 as jest.Mock).mockResolvedValue(undefined);
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} version="v1" />);

    await openMenuAndClick(userEvent.setup(), 'Start new build');

    expect(startNewBuildV2).toHaveBeenCalledWith(component, ['v1']);
    expect(showModalMock).not.toHaveBeenCalled();
  });

  it('should show an error modal when the direct build fails', async () => {
    (startNewBuildV2 as jest.Mock).mockRejectedValue(new Error('boom'));
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} version="v1" />);

    await openMenuAndClick(userEvent.setup(), 'Start new build');

    expect(showModalMock).toHaveBeenCalledTimes(1);
    const errorModal = (
      showModalMock.mock.calls[0][0] as () => { props: { errorMessage?: string } }
    )();
    expect(errorModal.props.errorMessage).toBe('boom');
  });

  it('should open the version picker modal when no version is given', async () => {
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} />);

    await openMenuAndClick(userEvent.setup(), 'Start new build');

    expect(showModalMock).toHaveBeenCalledTimes(1);
    expect(startNewBuildV2).not.toHaveBeenCalled();
  });

  it('should disable the start build action without patch permission', async () => {
    (useAccessReviewForModel as jest.Mock).mockImplementation(() => [false, true]);
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} version="v1" />);

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));
    const item = await screen.findByText('Start new build');

    expect(item.closest('button')).toHaveAttribute('aria-disabled', 'true');
    await user.click(item);
    expect(startNewBuildV2).not.toHaveBeenCalled();
  });

  it('should render no actions when componentName is undefined', async () => {
    renderWithQueryClientAndRouter(<ComponentActionsCell />);

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));
    await waitFor(() => expect(screen.getByTestId('action-menu')).toBeInTheDocument());

    expect(screen.queryByText('Start new build')).not.toBeInTheDocument();
    expect(screen.queryByText('Manage linked secrets')).not.toBeInTheDocument();
  });

  it('should navigate to linked secrets when manage linked secrets is clicked', async () => {
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} />);

    await openMenuAndClick(userEvent.setup(), 'Manage linked secrets');

    expect(window.location.pathname).toBe(
      COMPONENT_LINKED_SECRETS_V2_PATH.createPath({
        workspaceName: 'test-namespace',
        componentName: 'comp',
      }),
    );
  });

  it('should use the provided label for the actions menu, falling back to the component name', () => {
    const { unmount } = renderWithQueryClientAndRouter(
      <ComponentActionsCell component={component} version="v1" label="Actions for v1" />,
    );
    expect(screen.getByTestId('kebab-button')).toHaveAttribute('aria-label', 'Actions for v1');
    unmount();

    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} version="v1" />);
    expect(screen.getByTestId('kebab-button')).toHaveAttribute('aria-label', 'Actions for comp');
  });

  it('should disable the manage linked secrets action without service account patch permission', async () => {
    (useAccessReviewForModel as jest.Mock)
      .mockReturnValueOnce([false, true]) // ServiceAccountModel patch
      .mockReturnValueOnce([true, true]); // ComponentModelV2 patch
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} />);

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));
    const item = await screen.findByText('Manage linked secrets');

    expect(item.closest('button')).toHaveAttribute('aria-disabled', 'true');
  });

  it('should render the Request config PR action when a version and the flag are given', async () => {
    renderWithQueryClientAndRouter(
      <ComponentActionsCell component={component} version="v1" showRequestConfigPrAction />,
    );

    await openMenuAndClick(userEvent.setup(), 'Request config PR');

    expect(requestConfigPr).toHaveBeenCalledWith(component, 'v1');
  });

  it('should show a danger toast when the config PR request fails', async () => {
    (requestConfigPr as jest.Mock).mockRejectedValue(new Error('nope'));
    renderWithQueryClientAndRouter(
      <ComponentActionsCell component={component} version="v1" showRequestConfigPrAction />,
    );

    await openMenuAndClick(userEvent.setup(), 'Request config PR');

    await waitFor(() =>
      expect(mockAddToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to request config PR', variant: 'danger' }),
      ),
    );
  });

  it('should not render the Request config PR action when the flag is not given', async () => {
    renderWithQueryClientAndRouter(<ComponentActionsCell component={component} version="v1" />);

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));

    expect(screen.queryByText('Request config PR')).not.toBeInTheDocument();
  });

  it('should disable the Request config PR action when a request is already in progress', async () => {
    (useVersionOnboardingState as jest.Mock).mockReturnValue([
      { state: VersionOnboardingState.ConfigPrRequested },
      true,
      undefined,
    ]);
    renderWithQueryClientAndRouter(
      <ComponentActionsCell component={component} version="v1" showRequestConfigPrAction />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));
    const item = await screen.findByText('Request config PR');

    expect(item.closest('button')).toHaveAttribute('aria-disabled', 'true');
    await user.click(item);
    expect(requestConfigPr).not.toHaveBeenCalled();
  });

  it('should disable the Request config PR action without component patch permission', async () => {
    (useAccessReviewForModel as jest.Mock).mockImplementation(() => [false, true]);
    renderWithQueryClientAndRouter(
      <ComponentActionsCell component={component} version="v1" showRequestConfigPrAction />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByTestId('kebab-button'));
    const item = await screen.findByText('Request config PR');

    expect(item.closest('button')).toHaveAttribute('aria-disabled', 'true');
  });
});
